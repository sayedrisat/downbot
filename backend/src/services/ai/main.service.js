import { ChatGroq } from '@langchain/groq';
import { ChatOpenAI } from '@langchain/openai';
import { env } from '../../config/env.js';

/** Model used for each chat provider. Both support streaming and tool calling. */
export const CHAT_MODELS = Object.freeze({
    cohere: 'command-a-plus-05-2026',
    groq: 'openai/gpt-oss-120b',
});

/**
 * Builds the main chat model for a provider.
 * Cohere's Command A is reached through its OpenAI-compatible endpoint, so
 * LangChain's ChatOpenAI client handles streaming and tool calls.
 * @param {'groq' | 'cohere'} provider
 */
export function createChatModel(provider) {
    if (provider === 'cohere') {
        return new ChatOpenAI({
            model: CHAT_MODELS.cohere,
            apiKey: env.COHERE_API_KEY,
            configuration: {
                baseURL: 'https://api.cohere.ai/compatibility/v1'
            }
        });
    }
    return new ChatGroq({
        model: CHAT_MODELS.groq,
        apiKey: env.GROQ_API_KEY,
    });
}

const model = createChatModel(env.chatProvider);

if (env.nodeEnv !== 'test') {
    console.info(`Chat model: ${env.chatProvider} (${CHAT_MODELS[ env.chatProvider ]})`);
}

export default model;
