/**
 * Sprint 147 (Codex review of PR #344, finding 3) — CommunityFactory.addMember never reports "not enrolled" while the
 * user is in fact an active member.
 *
 * Once acceptance has admitted the user, a failed role step (refused, or lost in transit) is compensated by the user
 * leaving with their own token, and only then is the result `false`. If that leave also fails, or the acceptance
 * itself is lost in transit (it may have committed), the fixture throws: the state cannot be reported truthfully.
 * The real fixture runs against a local Express fake of both services; the real services are exercised by
 * tests/integration/sprint-147-admission-consent.integration.test.ts (CI).
 */
import express, { type Request, type Response } from 'express';
import type { Server } from 'http';
import type { AddressInfo } from 'net';
import jwt from 'jsonwebtoken';

const C = 'c1470000-0000-4000-8000-0000000000c3';
const ADMIN = 'a1470000-0000-4000-8000-0000000000a3';
const ADMIN_TOKEN = jwt.sign({ userId: ADMIN }, 'fixture-test-secret');
const TARGET = { id: 'b1470000-0000-4000-8000-0000000000b3', email: 't@s147.invalid', name: 'Target', token: 'target-token' };

type Behaviour = 'ok' | 'refuse' | 'fail' | 'drop';
const behaviour: Record<'accept' | 'put' | 'leave', Behaviour> = { accept: 'ok', put: 'ok', leave: 'ok' };
const calls: string[] = [];
let server: Server;
let CommunityFactory: { addMember: (c: string, u: unknown, token: string, role?: string) => Promise<boolean> };
const savedEnv = { sg: process.env.SOCIAL_GRAPH_SERVICE_URL, community: process.env.COMMUNITY_SERVICE_URL };

function act(kind: Behaviour, req: Request, res: Response, okBody: object) {
  if (kind === 'drop') { req.socket.destroy(); return; }
  if (kind === 'refuse') { res.status(403).json({ success: false, error: 'FORBIDDEN', message: 'refused' }); return; }
  if (kind === 'fail') { res.status(500).json({ success: false, error: 'INTERNAL_ERROR', message: 'failed' }); return; }
  res.json(okBody);
}

beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.post('/invitations/generate', (_req, res) => {
    calls.push('generate');
    res.json({ success: true, data: { code: 'KARMYQ-FAKE-2026-0001' } });
  });
  app.post('/invitations/accept', (req, res) => {
    calls.push('accept');
    act(behaviour.accept, req, res, { success: true, data: { accepted_at: '2026-12-02T00:00:00.000Z', community_id: C, inviter_id: ADMIN } });
  });
  app.put('/communities/:c/members/:u', (req, res) => {
    calls.push('put');
    act(behaviour.put, req, res, { success: true, data: {} });
  });
  app.delete('/communities/:c/members/:u', (req, res) => {
    calls.push(`leave as ${req.headers.authorization}`);
    act(behaviour.leave, req, res, { success: true, data: {} });
  });
  server = await new Promise<Server>((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  process.env.SOCIAL_GRAPH_SERVICE_URL = url;
  process.env.COMMUNITY_SERVICE_URL = url;
  jest.isolateModules(() => { CommunityFactory = require('../fixtures').CommunityFactory; });
  jest.spyOn(console, 'log').mockImplementation(() => undefined);
});

afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
  if (savedEnv.sg === undefined) delete process.env.SOCIAL_GRAPH_SERVICE_URL; else process.env.SOCIAL_GRAPH_SERVICE_URL = savedEnv.sg;
  if (savedEnv.community === undefined) delete process.env.COMMUNITY_SERVICE_URL; else process.env.COMMUNITY_SERVICE_URL = savedEnv.community;
});

beforeEach(() => {
  calls.length = 0;
  Object.assign(behaviour, { accept: 'ok', put: 'ok', leave: 'ok' });
});

const enroll = (role = 'moderator') => CommunityFactory.addMember(C, TARGET, ADMIN_TOKEN, role);

describe('Sprint 147 CommunityFactory.addMember compensation', () => {
  it('control: a moderator enrollment is generate → accept → PUT, true, with no leave', async () => {
    expect(await enroll()).toBe(true);
    expect(calls).toEqual(['generate', 'accept', 'put']);
  });

  it('control: a refused acceptance persists nothing, so it is false with no role write and no leave', async () => {
    behaviour.accept = 'refuse';
    expect(await enroll()).toBe(false);
    expect(calls).toEqual(['generate', 'accept']);
  });

  it.each([
    ['refused', 'refuse'],
    ['lost in transit', 'drop'],
  ] as const)('a role PUT %s is undone by the target leaving with its own token, then false', async (_label, kind) => {
    behaviour.put = kind;
    expect(await enroll()).toBe(false);
    expect(calls).toEqual(['generate', 'accept', 'put', 'leave as Bearer target-token']);
  });

  it.each([
    ['refused by the server', 'fail'],
    ['lost in transit', 'drop'],
  ] as const)('a failed role PUT whose undo is %s throws: the target is still an active member', async (_label, kind) => {
    behaviour.put = 'refuse';
    behaviour.leave = kind;
    await expect(enroll()).rejects.toThrow(/still an active member/);
    expect(calls).toEqual(['generate', 'accept', 'put', 'leave as Bearer target-token']);
  });

  it('an acceptance lost in transit throws: it may have committed, so membership is unknown', async () => {
    behaviour.accept = 'drop';
    await expect(enroll()).rejects.toThrow(/membership unknown/);
    expect(calls).toEqual(['generate', 'accept']);
  });
});
