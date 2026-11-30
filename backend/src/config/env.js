import 'dotenv/config';



// COHERE_API_KEY and TAVILY_URL are optional: chat falls back to Groq, and the
// agent runs without web search.
const required = [ 'MONGODB_URI', 'ACCESS_TOKEN_SECRET', 'REFRESH_TOKEN_SECRET', 'GROQ_API_KEY' ];
for (const key of required) {
  if (!process.env[ key ]?.trim()) throw new Error(`Missing required environment variable: ${key}`);
}

const nodeEnv = process.env.NODE_ENV || 'development';
if (![ 'development', 'test', 'production' ].includes(nodeEnv)) {
  throw new Error('NODE_ENV must be development, test, or production');
}
const port = Number(process.env.PORT || 5001);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be 1-65535');
if (!/^mongodb(\+srv)?:\/\/\S+$/.test(process.env.MONGODB_URI)) {
  throw new Error('MONGODB_URI must be a MongoDB connection string');
}
for (const key of [ 'ACCESS_TOKEN_SECRET', 'REFRESH_TOKEN_SECRET' ]) {
  if (process.env[ key ].length < 32) throw new Error(`${key} must contain at least 32 characters`);
}
if (process.env.ACCESS_TOKEN_SECRET === process.env.REFRESH_TOKEN_SECRET) {
  throw new Error('Access and refresh token secrets must be different');
}

export const CHAT_PROVIDERS = Object.freeze([ 'groq', 'cohere' ]);

/**
 * Picks the chat model provider. CHAT_PROVIDER wins when set; otherwise Cohere
 * is used when its key exists, and Groq (always configured) is the fallback.
 * @param {Record<string, string | undefined>} source Environment variables.
 * @returns {'groq' | 'cohere'}
 */
export function resolveChatProvider(source) {
  const requested = source.CHAT_PROVIDER?.trim().toLowerCase();
  const hasCohereKey = Boolean(source.COHERE_API_KEY?.trim());
  if (requested) {
    if (!CHAT_PROVIDERS.includes(requested)) {
      throw new Error(`CHAT_PROVIDER must be one of: ${CHAT_PROVIDERS.join(', ')}`);
    }
    if (requested === 'cohere' && !hasCohereKey) {
      throw new Error('CHAT_PROVIDER=cohere requires COHERE_API_KEY');
    }
    return /** @type {'groq' | 'cohere'} */ (requested);
  }
  return hasCohereKey ? 'cohere' : 'groq';
}

export const EMBEDDING_PROVIDERS = Object.freeze([ 'local', 'cohere' ]);

/**
 * Picks the embedding provider for document search. EMBEDDING_PROVIDER wins
 * when set; otherwise Cohere is used when its key exists, else a local model.
 * @param {Record<string, string | undefined>} source Environment variables.
 * @returns {'local' | 'cohere'}
 */
export function resolveEmbeddingProvider(source) {
  const requested = source.EMBEDDING_PROVIDER?.trim().toLowerCase();
  const hasCohereKey = Boolean(source.COHERE_API_KEY?.trim());
  if (requested) {
    if (!EMBEDDING_PROVIDERS.includes(requested)) {
      throw new Error(`EMBEDDING_PROVIDER must be one of: ${EMBEDDING_PROVIDERS.join(', ')}`);
    }
    if (requested === 'cohere' && !hasCohereKey) {
      throw new Error('EMBEDDING_PROVIDER=cohere requires COHERE_API_KEY');
    }
    return /** @type {'local' | 'cohere'} */ (requested);
  }
  return hasCohereKey ? 'cohere' : 'local';
}

export const env = Object.freeze({
  nodeEnv,
  port,
  mongoUri: process.env.MONGODB_URI,
  accessTokenSecret: process.env.ACCESS_TOKEN_SECRET,
  refreshTokenSecret: process.env.REFRESH_TOKEN_SECRET,
  GROQ_API_KEY: process.env.GROQ_API_KEY,
  TAVILY_URL: process.env.TAVILY_URL?.trim() || null,
  COHERE_API_KEY: process.env.COHERE_API_KEY?.trim() || null,
  chatProvider: resolveChatProvider(process.env),
  embeddingProvider: resolveEmbeddingProvider(process.env),
});
