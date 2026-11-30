import { DocumentModel } from '../models/document.model.js';
import { DocumentChunkModel } from '../models/documentChunk.model.js';

/**
 * @param {{user: string, name: string, size: number, pageCount: number, chunkCount: number, embeddingModel: string}} input
 */
export async function createDocument(input) {
  return DocumentModel.create(input);
}

/**
 * @param {Array<{user: string, document: unknown, index: number, page: number, content: string, embedding: number[], embeddingModel: string}>} chunks
 */
export async function insertChunks(chunks) {
  return DocumentChunkModel.insertMany(chunks, { ordered: true });
}

/** @param {string} userId */
export async function findDocumentsByUser(userId) {
  return DocumentModel.find({ user: userId }).sort({ createdAt: -1 });
}

/** @param {string} userId */
export async function countDocumentsByUser(userId) {
  return DocumentModel.countDocuments({ user: userId });
}

/**
 * @param {string} id
 * @param {string} userId
 */
export async function findDocumentByIdAndUser(id, userId) {
  return DocumentModel.findOne({ _id: id, user: userId });
}

/**
 * Deletes a document and all of its chunks. The caller must check ownership first.
 * @param {unknown} documentId
 */
export async function deleteDocumentWithChunks(documentId) {
  await DocumentChunkModel.deleteMany({ document: documentId });
  await DocumentModel.deleteOne({ _id: documentId });
}

/**
 * Loads every chunk a user can search, with the fields needed to rank and cite them.
 * @param {string} userId
 * @param {string} embeddingModel
 */
export async function findSearchableChunks(userId, embeddingModel) {
  return DocumentChunkModel.find(
    { user: userId, embeddingModel },
    { document: 1, index: 1, page: 1, content: 1, embedding: 1 }
  ).populate('document', 'name').lean();
}
