import { AppError } from '../utils/AppError.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { generateTitle } from '../services/ai/ai-title.service.js';
import { createConversation, findConversationByIdAndUser, findConversationsByUser } from '../DAO/conversation.dao.js';
import { findMessagesByConversation, createMessage } from '../DAO/message.dao.js';
import model from '../services/ai/main.service.js';
import { getAgentTools } from '../services/ai/tools.service.js';
import { HumanMessage, AIMessage, SystemMessage, AIMessageChunk, createAgent } from 'langchain';


/**
 * LangChain message content is usually a string but can be an array of content parts.
 * @param {unknown} content
 * @returns {string}
 */
function contentToText(content) {
    if (typeof content === 'string') return content;
    if (Array.isArray(content)) {
        return content.map((part) => (typeof part === 'string' ? part : part?.text ?? '')).join('');
    }
    return '';
}


/**
 * @param {import('express').Response} res
 * @param {Record<string, unknown>} payload
 */
function writeEvent(res, payload) {
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
}


/**
 * @POST
 * @route /api/v1/conversation
 * @desc handle the user message
 * req.body should contain the user message and conversation ID (conversationId is optional)
 */
export async function handleMessage(req, res, next) {

    const { content, conversation: conversationId } = req.body;
    const user = req.user;

    let conversation = null

    if (!conversationId) {

        const { title } = await generateTitle(content);

        conversation = await createConversation({ user: user.id, title });

    } else {
        conversation = await findConversationByIdAndUser(conversationId, user.id);
        if (!conversation) {
            return next(new AppError(404, 'Conversation not found'));
        }
    }


    const messages = (await findMessagesByConversation(conversation.id))
        .map(msg => {
            if (msg.role === "user") {
                return new HumanMessage(msg.content);
            } else if (msg.role === "assistant") {
                return new AIMessage(msg.content);
            }
            return null;
        }).filter(Boolean)

    messages.push(new HumanMessage(content));

    await createMessage({
        role: "user",
        content: content,
        conversation: conversation._id
    })

    const agent = createAgent({
        model,
        tools: await getAgentTools(),
    })

    // ––––––––––––––––––––– stop the model if the browser disconnects ––––––––––––––––––––––
    const controller = new AbortController();
    res.on('close', () => {
        if (!res.writableEnded) controller.abort();
    });

    // ––––––––––––––––––––– set headers for SSE ––––––––––––––––––––––
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    // ––––––––––––––––––––– send conversation details via SSE –––––––––––––––––––––
    writeEvent(res, {
        conversationId: conversation.id,
        title: conversation.title
    });

    // Headers are already sent, so failures from here on are reported as an SSE
    // event instead of going to the JSON error middleware.
    let reply = '';
    try {
        const stream = await agent.stream(
            {
                messages: [
                    new SystemMessage(`
            - Your name is downbot.
            - Current Date:- ${new Date().toISOString()}
            - The user can upload PDFs. When a question could be answered from them, call
              searchDocuments first and answer from the passages it returns.
            - When you use a passage, cite it inline as (file name, p. N).
            - If the passages do not contain the answer, say so instead of guessing.
            `),
                    ...messages
                ]
            }, {
            streamMode: "messages",
            configurable: {
                userId: user.id
            },
            signal: controller.signal
        });

        for await (const [ chunk ] of stream) {
            if (!(chunk instanceof AIMessageChunk)) continue;
            // Tell the UI which tool the agent is calling ("Searching your documents...").
            for (const call of chunk.tool_call_chunks ?? []) {
                if (call.name) writeEvent(res, { tool: call.name });
            }
            const text = contentToText(chunk.content);
            if (!text) continue;
            reply += text;
            writeEvent(res, { chunk: text });
        }
    } catch (error) {
        if (!controller.signal.aborted) {
            console.error('AI reply failed:', error);
            writeEvent(res, { error: 'Downbot could not finish this reply. Please try again.' });
        }
    } finally {
        // Keep whatever the model produced, even if the stream stopped early.
        if (reply.trim()) {
            try {
                await createMessage({
                    role: "assistant",
                    content: reply,
                    conversation: conversation._id
                });
            } catch (error) {
                console.error('Could not save the assistant reply:', error);
            }
        }
        if (!res.writableEnded) res.end();
    }

}


/**
 * @GET
 * @route /api/v1/conversation/
 * @desc get all the conversation of the user
 */
export async function getAllConversations(req, res) {
    const user = req.user;
    const conversations = await findConversationsByUser(user.id);
    return sendSuccess(res, 200, 'Conversations fetched successfully', { conversations });
}


/**
 * @GET
 * @route /api/v1/conversation/messages/:conversationId
 * @desc get all messages of a specific conversation
 */
export async function getMessagesByConversation(req, res, next) {
    const { conversationId } = req.params;
    const user = req.user;

    //––––––––––––––––––––– check ownership of the conversation –––––––––––––––––––––
    const conversation = await findConversationByIdAndUser(conversationId, user.id);

    if (!conversation) {
        return next(new AppError(404, 'Conversation not found'));
    }

    const messages = await findMessagesByConversation(conversation.id);

    return sendSuccess(res, 200, 'Messages fetched successfully', { messages });
}
