import { describe, expect, it, vi } from 'vitest';
import { createDocumentsApi } from './documents.api.js';

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const doc = { id: 'd1', name: 'story.pdf', size: 2048, pageCount: 4, chunkCount: 6, createdAt: '2026-11-30T00:00:00Z' };

describe('documents API', () => {
  it('uploads the file as multipart form data with the bearer token', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(json(201, { success: true, data: { document: doc } }));
    const api = createDocumentsApi({ getAccessToken: () => 't', refresh: vi.fn(), onExpired: vi.fn(), fetchImpl });
    const file = new File(['%PDF-1.4'], 'story.pdf', { type: 'application/pdf' });

    expect(await api.upload(file)).toEqual(doc);
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe('/api/v1/documents/');
    expect(init.method).toBe('POST');
    expect(init.body).toBeInstanceOf(FormData);
    expect(init.body.get('file').name).toBe('story.pdf');
    expect(init.headers.Authorization).toBe('Bearer t');
    expect(init.headers['Content-Type']).toBeUndefined();
  });

  it('lists and deletes documents, surfacing server error messages', async () => {
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(json(200, { success: true, data: { documents: [{ ...doc, id: undefined, _id: 'd9' }] } }))
      .mockResolvedValueOnce(json(200, { success: true, data: {} }))
      .mockResolvedValueOnce(json(415, { success: false, message: 'Only PDF files are supported.' }));
    const api = createDocumentsApi({ getAccessToken: () => 't', refresh: vi.fn(), onExpired: vi.fn(), fetchImpl });

    expect((await api.list())[0].id).toBe('d9');
    await api.remove('d1');
    expect(fetchImpl.mock.calls[1][0]).toBe('/api/v1/documents/d1');
    expect(fetchImpl.mock.calls[1][1].method).toBe('DELETE');
    await expect(api.upload(new File(['x'], 'x.pdf'))).rejects.toThrow('Only PDF files are supported.');
  });
});
