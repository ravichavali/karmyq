/**
 * Sprint 164: the open notice stream, over HTTP. A stored notice is read again under the delivery gate before it is
 * shown, and a stream ends within a minute of its account signing out everywhere.
 */
const ACCOUNT = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const mockStored: Record<string, any> = {};
const mockAccounts = new Set<string>();
const mockLog: string[] = [];
const mockAnswer = async (sql: string, params: any[] = []) => {
  if (/FOR KEY SHARE/.test(sql)) return { rows: params[0].filter((id: string) => mockAccounts.has(id)).map((id: string) => ({ id })) };
  if (/SELECT \* FROM notifications\.notifications WHERE id/.test(sql)) return { rows: mockStored[params[0]] ? [mockStored[params[0]]] : [] };
  return { rows: [] };
};
jest.mock('../../src/database/db', () => ({
  __esModule: true,
  default: { connect: async () => ({ query: mockAnswer, release: () => { mockLog.push('released'); } }) },
  query: jest.fn(), getClient: jest.fn(),
}));

import express from 'express';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { installLiveAccountCheck } from '@karmyq/shared/middleware';
import { sseHandler } from '../../src/routes/notifications';
import { notificationEmitter } from '../../src/services/notificationService';

let server: http.Server;
let validFrom: number | null;

beforeAll(async () => {
  const app = express();
  app.get('/stream', (req: any, _res, next) => { req.user = { userId: ACCOUNT, iat: 1000, communities: [], email: 'a@b.c' }; next(); }, sseHandler as any);
  server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
});
beforeEach(() => {
  validFrom = null;
  installLiveAccountCheck(async () => ({ rows: [{ valid_from: validFrom }] }));
  for (const id of [ACCOUNT, OTHER]) mockAccounts.add(id);
  for (const id of Object.keys(mockStored)) delete mockStored[id];
  mockLog.length = 0;
  for (const name of ['log', 'error'] as const) jest.spyOn(console, name).mockImplementation(() => undefined);
});
afterEach(async () => {
  jest.useRealTimers();
  await until(() => notificationEmitter.listenerCount('notification') === 0); // the stream's own clean-up is done
  installLiveAccountCheck(undefined);
});
afterAll(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
});

async function open() {
  let text = '';
  let ended = false;
  const req = http.get(`http://127.0.0.1:${(server.address() as AddressInfo).port}/stream`);
  const res = await new Promise<http.IncomingMessage>((resolve) => req.on('response', resolve));
  res.on('data', (chunk) => { text += chunk; });
  res.on('end', () => { ended = true; });
  await until(() => text.includes('connected'));
  return { text: () => text, ended: () => ended, close: () => req.destroy() };
}
async function until(check: () => boolean) {
  for (const end = Date.now() + 5000; !check();) {
    if (Date.now() > end) throw new Error('It never happened');
    await new Promise((resolve) => setImmediate(resolve));
  }
}
const say = (id: string, actor?: string, user = ACCOUNT) => notificationEmitter.emit('notification', { user_id: user, notification: { id, data: { actor_id: actor } } });

it('shows a notice as it is stored now, to its own person only', async () => {
  const stream = await open();
  mockStored.one = { id: 'one', title: 'as it is now' };
  mockStored.theirs = { id: 'theirs', title: 'for someone else' };
  say('theirs', undefined, OTHER);
  say('one', OTHER);
  await until(() => stream.text().includes('as it is now'));
  expect(stream.text()).not.toContain('for someone else');
  stream.close();
});

it('shows nothing when the notice has been taken back, or when the person it names has left', async () => {
  const stream = await open();
  say('gone', OTHER);
  await until(() => mockLog.length === 1);
  mockStored.two = { id: 'two', title: 'about someone who left' };
  mockAccounts.delete(OTHER);
  say('two', OTHER);
  await until(() => mockLog.length === 2);
  mockStored.three = { id: 'three', title: 'the last one' };
  say('three');
  await until(() => stream.text().includes('the last one'));
  expect(stream.text()).not.toContain('about someone who left');
  stream.close();
});

it('ends within a minute after the account signs out everywhere, and stops listening', async () => {
  jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask', 'setTimeout', 'clearTimeout'] });
  const stream = await open();
  expect(notificationEmitter.listenerCount('notification')).toBe(1);
  await jest.advanceTimersByTimeAsync(60_000);
  expect(stream.ended()).toBe(false);
  validFrom = 2000;
  await jest.advanceTimersByTimeAsync(60_000);
  await until(() => stream.ended());
});
