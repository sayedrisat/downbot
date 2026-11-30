import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

let database;
let memory;
let titles;

before(async () => {
  process.env.NODE_ENV = 'test';
  process.env.MONGODB_URI ??= 'mongodb://127.0.0.1:27017/unused';
  process.env.ACCESS_TOKEN_SECRET ??= 'a'.repeat(48);
  process.env.REFRESH_TOKEN_SECRET ??= 'b'.repeat(48);
  process.env.GROQ_API_KEY ??= 'test-groq-key';

  database = await MongoMemoryServer.create();
  await mongoose.connect(database.getUri('ai_tools_test'));
  memory = await import('../src/services/ai/memory.tool.js');
  titles = await import('../src/services/ai/ai-title.service.js');
});

after(async () => {
  await mongoose.disconnect();
  if (database) await database.stop();
});

test('getUserContext works for a user with no saved context', async () => {
  const userId = String(new mongoose.Types.ObjectId());
  const result = await memory.getUserContext.invoke({}, { configurable: { userId } });
  assert.equal(result, 'No saved context for this user yet.');
});

test('setUserContext saves context that getUserContext returns', async () => {
  const userId = String(new mongoose.Types.ObjectId());
  const config = { configurable: { userId } };
  await memory.setUserContext.invoke({ context: 'Prefers short answers.' }, config);
  assert.equal(await memory.getUserContext.invoke({}, config), 'Prefers short answers.');

  await memory.setUserContext.invoke({ context: 'Prefers detailed answers.' }, config);
  assert.equal(await memory.getUserContext.invoke({}, config), 'Prefers detailed answers.');
});

test('fallbackTitle trims whitespace and caps the title at 60 characters', () => {
  assert.equal(titles.fallbackTitle('  How   do I   learn RAG? '), 'How do I learn RAG?');
  const long = titles.fallbackTitle('word '.repeat(40));
  assert.equal(long.length, 60);
  assert.ok(long.endsWith('...'));
  assert.equal(titles.fallbackTitle('   '), 'New conversation');
});

test('resolveChatProvider prefers Cohere when keyed, falls back to Groq, and honors CHAT_PROVIDER', async () => {
  const { resolveChatProvider } = await import('../src/config/env.js');
  assert.equal(resolveChatProvider({}), 'groq');
  assert.equal(resolveChatProvider({ COHERE_API_KEY: '  ' }), 'groq');
  assert.equal(resolveChatProvider({ COHERE_API_KEY: 'key' }), 'cohere');
  assert.equal(resolveChatProvider({ COHERE_API_KEY: 'key', CHAT_PROVIDER: 'Groq' }), 'groq');
  assert.throws(() => resolveChatProvider({ CHAT_PROVIDER: 'cohere' }), /requires COHERE_API_KEY/);
  assert.throws(() => resolveChatProvider({ CHAT_PROVIDER: 'gpt' }), /must be one of/);
});
