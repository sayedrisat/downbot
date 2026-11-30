import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { after, before, test } from 'node:test';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { fakeEmbedder, makePdf } from './helpers/pdf.js';

let database;
let app;
let disconnectDB;
let rag;
let documentTool;
let ChunkModel;
let sequence = 0;
const path = '/api/v1/documents';

const storyPdf = makePdf([
  'Arav started his first job as a junior developer at a busy tech company',
  'Meera planted tomatoes and basil in her rooftop garden every spring',
]);

before(async () => {
  database = await MongoMemoryServer.create();
  process.env.NODE_ENV = 'test';
  process.env.MONGODB_URI = database.getUri('downbot_documents_test');
  process.env.ACCESS_TOKEN_SECRET = randomBytes(48).toString('hex');
  process.env.REFRESH_TOKEN_SECRET = randomBytes(48).toString('hex');
  process.env.GROQ_API_KEY = 'test-groq-key';
  delete process.env.COHERE_API_KEY;
  delete process.env.TAVILY_URL;
  ({ default: app } = await import('../src/app.js'));
  const db = await import('../src/config/db.js');
  disconnectDB = db.disconnectDB;
  await db.connectDB();
  rag = await import('../src/services/rag/document.service.js');
  documentTool = await import('../src/services/ai/document.tool.js');
  ({ DocumentChunkModel: ChunkModel } = await import('../src/models/documentChunk.model.js'));
  const { setEmbedder } = await import('../src/services/rag/embedding.service.js');
  setEmbedder(fakeEmbedder);
});

after(async () => {
  if (disconnectDB) await disconnectDB();
  if (database) await database.stop();
});

async function signUp() {
  const response = await request(app).post('/api/v1/auth/register')
    .send({ name: 'Doc Reader', email: `reader${++sequence}@example.com`, password: 'a-valid-password1' })
    .expect(201);
  return { token: response.body.data.accessToken, id: response.body.data.user.id };
}

function upload(token, buffer, filename = 'story.pdf', contentType = 'application/pdf') {
  return request(app).post(path).auth(token, { type: 'bearer' }).attach('file', buffer, { filename, contentType });
}

test('uploads a PDF, stores one chunk per short page, and lists it', async () => {
  const { token } = await signUp();
  const response = await upload(token, storyPdf).expect(201);
  const { document } = response.body.data;
  assert.equal(document.name, 'story.pdf');
  assert.equal(document.pageCount, 2);
  assert.equal(document.chunkCount, 2);
  assert.deepEqual(Object.keys(document).sort(), [ 'chunkCount', 'createdAt', 'id', 'name', 'pageCount', 'size' ]);

  const list = await request(app).get(path).auth(token, { type: 'bearer' }).expect(200);
  assert.deepEqual(list.body.data.documents.map((item) => item.id), [ document.id ]);
});

test('rejects missing auth, missing files, non-PDFs, and oversized files', async () => {
  const { token } = await signUp();
  await request(app).get(path).expect(401);
  const missing = await request(app).post(path).auth(token, { type: 'bearer' }).expect(422);
  assert.equal(missing.body.errors[ 0 ].field, 'file');
  const wrongType = await upload(token, Buffer.from('# notes'), 'notes.md', 'text/markdown').expect(415);
  assert.equal(wrongType.body.message, 'Only PDF files are supported.');
  const notAPdf = await upload(token, Buffer.from('definitely not a pdf')).expect(422);
  assert.equal(notAPdf.body.message, 'This file could not be read as a PDF.');
  const tooBig = await upload(token, Buffer.alloc(10 * 1024 * 1024 + 1)).expect(413);
  assert.equal(tooBig.body.message, 'The file is larger than 10 MB.');
});

test('search returns the matching page and never another user\'s documents', async () => {
  const owner = await signUp();
  const stranger = await signUp();
  await upload(owner.token, storyPdf).expect(201);

  const { hasDocuments, results } = await rag.searchUserDocuments({ userId: owner.id, query: 'Arav first job developer' });
  assert.equal(hasDocuments, true);
  assert.equal(results[ 0 ].page, 1);
  assert.equal(results[ 0 ].source, 'story.pdf');
  assert.match(results[ 0 ].text, /junior developer/);

  const strangerSearch = await rag.searchUserDocuments({ userId: stranger.id, query: 'Arav first job developer' });
  assert.deepEqual(strangerSearch, { hasDocuments: false, results: [] });
});

test('the searchDocuments tool explains empty results to the agent', async () => {
  const user = await signUp();
  const config = { configurable: { userId: user.id } };
  assert.equal(await documentTool.searchDocuments.invoke({ query: 'anything' }, config), 'The user has not uploaded any documents.');

  await upload(user.token, storyPdf).expect(201);
  const hits = JSON.parse(await documentTool.searchDocuments.invoke({ query: 'rooftop garden basil' }, config));
  assert.equal(hits[ 0 ].page, 2);
  assert.equal(await documentTool.searchDocuments.invoke({ query: 'quantum zebra' }, config),
    'No relevant passages were found in the user\'s documents.');
});

test('only the owner can delete a document, and deleting removes its chunks', async () => {
  const owner = await signUp();
  const stranger = await signUp();
  const { document } = (await upload(owner.token, storyPdf).expect(201)).body.data;

  await request(app).delete(`${path}/${document.id}`).auth(stranger.token, { type: 'bearer' }).expect(404);
  await request(app).delete(`${path}/not-an-id`).auth(owner.token, { type: 'bearer' }).expect(422);
  await request(app).delete(`${path}/${document.id}`).auth(owner.token, { type: 'bearer' }).expect(200);

  assert.equal(await ChunkModel.countDocuments({ document: document.id }), 0);
  const list = await request(app).get(path).auth(owner.token, { type: 'bearer' }).expect(200);
  assert.deepEqual(list.body.data.documents, []);
});

test('splitPages keeps page numbers and skips blank pages; cosine similarity is bounded', async () => {
  const chunks = await rag.splitPages([ { page: 1, text: '  Hello   world ' }, { page: 2, text: '   ' }, { page: 3, text: 'x'.repeat(2500) } ]);
  assert.deepEqual(chunks[ 0 ], { page: 1, content: 'Hello world' });
  assert.ok(chunks.slice(1).every((chunk) => chunk.page === 3 && chunk.content.length <= rag.CHUNK_SIZE));

  assert.equal(rag.cosineSimilarity([ 1, 0 ], [ 1, 0 ]), 1);
  assert.equal(rag.cosineSimilarity([ 1, 0 ], [ 0, 1 ]), 0);
  assert.equal(rag.cosineSimilarity([ 0, 0 ], [ 1, 1 ]), 0);
});

test('resolveEmbeddingProvider prefers Cohere when keyed and validates EMBEDDING_PROVIDER', async () => {
  const { resolveEmbeddingProvider } = await import('../src/config/env.js');
  assert.equal(resolveEmbeddingProvider({}), 'local');
  assert.equal(resolveEmbeddingProvider({ COHERE_API_KEY: 'key' }), 'cohere');
  assert.equal(resolveEmbeddingProvider({ COHERE_API_KEY: 'key', EMBEDDING_PROVIDER: 'local' }), 'local');
  assert.throws(() => resolveEmbeddingProvider({ EMBEDDING_PROVIDER: 'cohere' }), /requires COHERE_API_KEY/);
  assert.throws(() => resolveEmbeddingProvider({ EMBEDDING_PROVIDER: 'openai' }), /must be one of/);
});
