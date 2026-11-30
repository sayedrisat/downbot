import { ChatGroq } from "@langchain/groq"
import { env } from "../../config/env.js";
import { SystemMessage, HumanMessage } from "langchain"
import * as z from "zod";



const model = new ChatGroq({
    model: "qwen/qwen3.8-27b",
    apiKey: env.GROQ_API_KEY
})


const structureModel = model.withStructuredOutput(z.object({
    title: z.string().min(1).max(60).describe("The title of the conversation on the basis of the user's message")
}))


/**
 * Builds a title from the first words of the message.
 * @param {string} message
 * @returns {string}
 */
export function fallbackTitle(message) {
    const text = message.trim().replace(/\s+/g, ' ')
    return text.length > 60 ? `${text.slice(0, 57)}...` : text || 'New conversation'
}


/**
 * @function generateTitle
 * @param {string} message - The user's message to generate a title for
 * @returns {Promise<{ title: string }>} The generated title
 */
export async function generateTitle(message) {

    const systemMessage = new SystemMessage(`
        You are an AI assistant that generates a concise and relevant title for a conversation based on the user's message.

        ## Follow these guidelines:
        - The title should be concise and relevant to the user's message.
        - The title should be no longer than 60 characters.
        - Avoid using generic titles like "Chat" or "Conversation".
        - Focus on the main topic or intent of the user's message.
        
        `)

    const humanMessage = new HumanMessage(message)

    try {
        const { title } = await structureModel.invoke([ systemMessage, humanMessage ])
        return { title: title.trim() || fallbackTitle(message) }
    } catch (error) {
        // A failed title call should never block the user's message.
        console.warn('Title generation failed; using a fallback title.', error.message)
        return { title: fallbackTitle(message) }
    }

}