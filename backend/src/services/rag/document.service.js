import { PDFParse } from 'pdf-parse';
import { RecursiveCharacterTextSplitter } from '@langchain/textsplitters';
import { AppError } from '../../utils/AppError.js';
import { getEmbedder } from './embedding.service.js';
import {
  createDocument, deleteDocumentWithChunks, findSearchableChunks, insertChunks,
} from '../../DAO/document.dao.js';

export const CHUNK_SIZE = 1000;
export const CHUNK_OVERLAP = 150;
export const MAX_CHUNKS_PER_DOCUMENT = 400;
const MIN_RELEVANCE = 0.25;

const splitter = new RecursiveCharacterTextSplitter({ chunkSize: CHUNK_SIZE, chunkOverlap: CHUNK_OVERLAP });

/**
 * @param {Buffer} buffer PDF bytes.
 * @returns {Promise<Array<{page: number, text: string}>>} Text of each page.
 */
export async function extractPdfPages(buffer) {
  const parser = new PDFParse({ data: new Uint8Array(buffer) });
  try {
    const result = await parser.getText();
    return result.pages.map(({ num, text }) => ({ page: num, text }));
  } catch {
    throw new AppError(422, 'This file could not be read as a PDF.');
  } finally {
    await parser.destroy();
  }
}

/**
 * Splits each page separately so every chunk keeps the page number it came from.
 * @param {Array<{page: number, text: string}>} pages
 * @returns {Promise<Array<{page: number, content: string}>>}
 */
export async function splitPages(pages) {
  const chunks = [];
  for (const { page, text } of pages) {
    const clean = text.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
    if (!clean) continue;
    for (const content of await splitter.splitText(clean)) chunks.push({ page, content });
  }
  return chunks;
}

/**
 * Parses, chunks, embeds and stores a PDF for one user.
 * @param {{userId: string, name: string, buffer: Buffer}} input
 */
export async function ingestPdf({ userId, name, buffer }) {
  const pages = await extractPdfPages(buffer);
  const chunks = await splitPages(pages);
  if (chunks.length === 0) {
    throw new AppError(422, 'No text was found in this PDF. Scanned (image-only) PDFs are not supported.');
  }
  if (chunks.length > MAX_CHUNKS_PER_DOCUMENT) {
    throw new AppError(413, `This PDF has too much text. The limit is about ${MAX_CHUNKS_PER_DOCUMENT} pages of dense text.`);
  }

  const embedder = await getEmbedder();
  const vectors = await embedder.embedDocuments(chunks.map((chunk) => chunk.content));

  const document = await createDocument({
    user: userId,
    name,
    size: buffer.length,
    pageCount: pages.length,
    chunkCount: chunks.length,
    embeddingModel: embedder.id,
  });
  try {
    await insertChunks(chunks.map((chunk, index) => ({
      user: userId,
      document: document._id,
      index,
      page: chunk.page,
      content: chunk.content,
      embedding: vectors[ index ],
      embeddingModel: embedder.id,
    })));
  } catch (error) {
    // Never leave a document listed without its searchable text.
    await deleteDocumentWithChunks(document._id);
    throw error;
  }
  return document;
}

/**
 * @param {number[]} a
 * @param {number[]} b
 * @returns {number} Cosine similarity in [-1, 1].
 */
export function cosineSimilarity(a, b) {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[ i ] * b[ i ];
    normA += a[ i ] * a[ i ];
    normB += b[ i ] * b[ i ];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

/**
 * Finds the passages from a user's own documents most similar to the query.
 * Vectors are compared in Node, which is fine for a personal library of a few
 * thousand chunks; a vector index (Atlas Vector Search, Pinecone) is the next
 * step for larger collections.
 * @param {{userId: string, query: string, limit?: number}} input
 * @returns {Promise<{hasDocuments: boolean, results: Array<{source: string, page: number, score: number, text: string}>}>}
 */
export async function searchUserDocuments({ userId, query, limit = 4 }) {
  const embedder = await getEmbedder();
  const chunks = await findSearchableChunks(userId, embedder.id);
  if (chunks.length === 0) return { hasDocuments: false, results: [] };

  const queryVector = await embedder.embedQuery(query);
  const results = chunks
    .map((chunk) => ({
      source: chunk.document?.name ?? 'Untitled document',
      page: chunk.page,
      score: cosineSimilarity(queryVector, chunk.embedding),
      text: chunk.content,
    }))
    .filter((result) => result.score >= MIN_RELEVANCE)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((result) => ({ ...result, score: Number(result.score.toFixed(3)) }));
  return { hasDocuments: true, results };
}
