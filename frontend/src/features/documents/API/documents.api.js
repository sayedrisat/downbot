import { createAuthorizedRequest } from '../../conversation/API/conversation.api.js';

const BASE_URL = '/api/v1/documents';
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export function normalizeDocument(document) {
  return {
    id: String(document.id ?? document._id),
    name: document.name,
    size: document.size,
    pageCount: document.pageCount,
    chunkCount: document.chunkCount,
    createdAt: document.createdAt ?? null,
  };
}

export function createDocumentsApi({ getAccessToken, refresh, onExpired, fetchImpl = (...args) => fetch(...args) }) {
  const request = createAuthorizedRequest({ baseUrl: BASE_URL, getAccessToken, refresh, onExpired, fetchImpl });

  return {
    async list() {
      const { data } = await (await request('/')).json();
      return data.documents.map(normalizeDocument);
    },
    /** Uploads one PDF; the server chunks and embeds it before responding. */
    async upload(file) {
      const body = new FormData();
      body.append('file', file);
      // No Content-Type header: the browser sets the multipart boundary itself.
      const { data } = await (await request('/', { method: 'POST', body })).json();
      return normalizeDocument(data.document);
    },
    async remove(documentId) {
      await request(`/${encodeURIComponent(documentId)}`, { method: 'DELETE' });
    },
  };
}
