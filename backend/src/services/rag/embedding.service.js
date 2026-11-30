import { env } from '../../config/env.js';

/**
 * @typedef {object} Embedder
 * @property {string} id Stable model identifier stored with every vector.
 * @property {(texts: string[]) => Promise<number[][]>} embedDocuments
 * @property {(text: string) => Promise<number[]>} embedQuery
 */

const LOCAL_MODEL = 'Xenova/all-MiniLM-L6-v2';
const COHERE_MODEL = 'embed-v5.0-fast';
const LOCAL_BATCH_SIZE = 32;

/**
 * Runs a small sentence-embedding model on the server's CPU (no API key needed).
 * The model (about 23 MB) downloads on first use and is cached afterwards.
 * @returns {Embedder}
 */
function createLocalEmbedder() {
  /** @type {Promise<any> | null} */
  let extractorPromise = null;
  const getExtractor = () => {
    extractorPromise ??= import('@huggingface/transformers')
      .then(({ pipeline }) => pipeline('feature-extraction', LOCAL_MODEL, { dtype: 'q8' }))
      .catch((error) => {
        extractorPromise = null;
        throw error;
      });
    return extractorPromise;
  };
  /** @param {string[]} texts */
  const embed = async (texts) => {
    const extractor = await getExtractor();
    const vectors = [];
    for (let start = 0; start < texts.length; start += LOCAL_BATCH_SIZE) {
      const output = await extractor(texts.slice(start, start + LOCAL_BATCH_SIZE), { pooling: 'mean', normalize: true });
      vectors.push(...output.tolist());
    }
    return vectors;
  };
  return {
    id: `local:${LOCAL_MODEL}`,
    embedDocuments: embed,
    embedQuery: async (text) => (await embed([ text ]))[ 0 ],
  };
}

/** @returns {Promise<Embedder>} */
async function createCohereEmbedder() {
  const { CohereEmbeddings } = await import('@langchain/cohere');
  const embeddings = new CohereEmbeddings({ model: COHERE_MODEL, apiKey: env.COHERE_API_KEY });
  return {
    id: `cohere:${COHERE_MODEL}`,
    embedDocuments: (texts) => embeddings.embedDocuments(texts),
    embedQuery: (text) => embeddings.embedQuery(text),
  };
}

/** @type {Promise<Embedder> | null} */
let embedderPromise = null;

/** @returns {Promise<Embedder>} The configured embedder (created once). */
export function getEmbedder() {
  embedderPromise ??= env.embeddingProvider === 'cohere'
    ? createCohereEmbedder()
    : Promise.resolve(createLocalEmbedder());
  return embedderPromise;
}

/**
 * Replaces the embedder, e.g. with a deterministic fake in tests.
 * @param {Embedder | null} embedder Pass null to go back to the configured one.
 */
export function setEmbedder(embedder) {
  embedderPromise = embedder ? Promise.resolve(embedder) : null;
}
