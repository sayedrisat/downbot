import { AppError } from '../utils/AppError.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { ingestPdf } from '../services/rag/document.service.js';
import {
  countDocumentsByUser, deleteDocumentWithChunks, findDocumentByIdAndUser, findDocumentsByUser,
} from '../DAO/document.dao.js';

export const MAX_DOCUMENTS_PER_USER = 20;

/** @param {import('mongoose').Document & Record<string, any>} document */
function toPublicDocument(document) {
  return {
    id: String(document._id),
    name: document.name,
    size: document.size,
    pageCount: document.pageCount,
    chunkCount: document.chunkCount,
    createdAt: document.createdAt,
  };
}

/**
 * @POST
 * @route /api/v1/documents
 * @desc upload a PDF (multipart field "file"), then chunk, embed and store it for search
 */
export async function uploadDocument(req, res) {
  if (!req.file) throw new AppError(422, 'Choose a PDF file to upload.', [ { field: 'file', message: 'A PDF file is required' } ]);
  if (await countDocumentsByUser(req.user.id) >= MAX_DOCUMENTS_PER_USER) {
    throw new AppError(409, `You can keep up to ${MAX_DOCUMENTS_PER_USER} documents. Delete one to upload another.`);
  }
  const document = await ingestPdf({
    userId: req.user.id,
    name: req.file.originalname.slice(0, 200),
    buffer: req.file.buffer,
  });
  return sendSuccess(res, 201, 'Document uploaded', { document: toPublicDocument(document) });
}

/**
 * @GET
 * @route /api/v1/documents
 * @desc list the user's documents, newest first
 */
export async function listDocuments(req, res) {
  const documents = await findDocumentsByUser(req.user.id);
  return sendSuccess(res, 200, 'Documents fetched successfully', { documents: documents.map(toPublicDocument) });
}

/**
 * @DELETE
 * @route /api/v1/documents/:documentId
 * @desc delete one of the user's documents and its chunks
 */
export async function deleteDocument(req, res) {
  const document = await findDocumentByIdAndUser(req.params.documentId, req.user.id);
  if (!document) throw new AppError(404, 'Document not found');
  await deleteDocumentWithChunks(document._id);
  return sendSuccess(res, 200, 'Document deleted', {});
}
