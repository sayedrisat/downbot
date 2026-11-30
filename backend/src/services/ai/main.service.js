import { ChatOpenAI } from '@langchain/openai';
import { env } from '../../config/env.js';

/**
 * Main chat model. Cohere's Command A is reached through its OpenAI-compatible
 * endpoint, so LangChain's ChatOpenAI client handles streaming and tool calls.
 */
const model = new ChatOpenAI({
    model: 'command-a-plus-05-2026',
    apiKey: env.COHERE_API_KEY,
    configuration: {
        baseURL: 'https://api.cohere.ai/compatibility/v1'
    }
});

export default model;
