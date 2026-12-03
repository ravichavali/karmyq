/** Actual index/auth/router/shared limiter wiring. Only SQL and external queue/logging effects are mocked. */
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createFakeDb, DB_NOW } from '../helpers/fakeInvitationDb';
const mockPool = { query: jest.fn(async () => ({ rows: [] })),
  connect: jest.fn(async () => ({ query: jest.fn(async () => ({ rows: [] })), release: jest.fn() })) };
jest.mock('../../src/config/database', () => ({ pool: mockPool }));
jest.mock('../../src/config/logger', () => ({ logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() } }));
jest.mock('../../src/events/subscriber', () => ({ initEventSubscriber: jest.fn() }));
const ORIGINAL_ENV = { ...process.env };
const uid = (n: number) => `b1480000-0000-4000-8000-${String(n).padStart(12, '0')}`;
function setup(over: Record<string, string | undefined> = {}) {
  jest.resetModules();
  process.env.RATE_LIMIT_DISABLED = 'false'; process.env.RATE_LIMIT_MULTIPLIER = '1';
  for (const [key, value] of Object.entries(over)) {
    if (value === undefined) delete process.env[key]; else process.env[key] = value;
  }
  return require('../../src/index').default;
}
function hit(app: any, n = 1, ip = '203.0.113.1', authenticated = true) {
  const req = request(app).post('/invitations/accept').set('X-Forwarded-For', ip).send({ invitation_code: '' });
  return authenticated ? req.set('Authorization', `Bearer ${jwt.sign({ userId: uid(n), communities: [] }, process.env.JWT_SECRET!)}`) : req;
}
afterEach(() => { process.env = { ...ORIGINAL_ENV }; jest.useRealTimers(); });

it('counts invalid attempts for one verified user across different IPs and blocks the eleventh', async () => {
  const app = setup();
  for (let i = 0; i < 10; i++) expect((await hit(app, 1, `203.0.113.${i + 1}`)).status).toBe(400);
  const blocked = await hit(app, 1, '198.51.100.10');
  expect(blocked.status).toBe(429); expect(blocked.body.error).toBe('RATE_LIMIT_EXCEEDED');
  expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);
  expect((await hit(app, 2, '198.51.100.11')).status).toBe(400);
});
it('shares the IP bucket across accounts and blocks the thirty-first before SQL', async () => {
  const app = setup();
  for (let i = 0; i < 30; i++) expect((await hit(app, 1 + Math.floor(i / 10))).status).toBe(400);
  const before = mockPool.connect.mock.calls.length;
  const blocked = await hit(app, 4);
  expect(blocked.status).toBe(429); expect(blocked.body.error).toBe('RATE_LIMIT_EXCEEDED');
  const { invitationAcceptanceIpLimiter } = require('../../src/middleware/invitationRateLimits');
  expect((await invitationAcceptanceIpLimiter.getKey('203.0.113.1'))?.totalHits).toBe(31);
  expect(mockPool.connect.mock.calls.length).toBe(before);
  expect((await hit(app, 4, '203.0.113.2')).status).toBe(400);
});
it('counts anonymous acceptance attempts in the pre-auth IP quota', async () => {
  const app = setup();
  for (let i = 0; i < 30; i++) expect((await hit(app, 1, '203.0.113.9', false)).status).toBe(401);
  expect((await hit(app, 1, '203.0.113.9', false)).status).toBe(429);
});
it('normalizes IPv6 addresses in one /56 into the same IP bucket', async () => {
  const app = setup();
  for (let i = 0; i < 30; i++) {
    expect((await hit(app, 1 + Math.floor(i / 10), `2001:db8:abcd:1200::${i + 1}`)).status).toBe(400);
  }
  expect((await hit(app, 4, '2001:db8:abcd:12ff::1')).status).toBe(429);
  expect((await hit(app, 4, '2001:db8:abcd:1300::1')).status).toBe(400);
});
it('honors explicit disabling and multiplier values', async () => {
  let app = setup({ RATE_LIMIT_DISABLED: 'true' });
  for (let i = 0; i < 12; i++) expect((await hit(app)).status).toBe(400);
  app = setup({ RATE_LIMIT_MULTIPLIER: '2' });
  for (let i = 0; i < 20; i++) expect((await hit(app)).status).toBe(400);
  expect((await hit(app)).status).toBe(429);
});
it('uses actual default multiplier 1 in test mode, despite the old comment', async () => {
  const app = setup({ RATE_LIMIT_MULTIPLIER: undefined });
  for (let i = 0; i < 10; i++) expect((await hit(app)).status).toBe(400);
  expect((await hit(app)).status).toBe(429);
});
it('resets the dedicated user window after 15 minutes', async () => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'clearImmediate', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance', 'hrtime', 'queueMicrotask'] });
  const now = Date.now(); const app = setup();
  for (let i = 0; i < 10; i++) await hit(app);
  expect((await hit(app)).status).toBe(429);
  jest.setSystemTime(now + 900001);
  expect((await hit(app)).status).toBe(400);
});
it('does not let history or generation calls consume the dedicated acceptance quota', async () => {
  const app = setup(); const token = jwt.sign({ userId: uid(1), communities: [] }, process.env.JWT_SECRET!);
  for (let i = 0; i < 10; i++) await request(app).get('/invitations/stats').set('Authorization', `Bearer ${token}`);
  for (let i = 0; i < 10; i++) await request(app).post('/invitations/generate').set('Authorization', `Bearer ${token}`).send({});
  for (let i = 0; i < 10; i++) expect((await hit(app)).status).toBe(400);
  expect((await hit(app)).status).toBe(429);
});
it('counts a committed success as well as subsequent refused attempts', async () => {
  const app = setup(); const C = 'c1480000-0000-4000-8000-00000000000c';
  const A = 'a1480000-0000-4000-8000-00000000000a'; const CODE = 'KARMYQ-S148-2026-Z9QX';
  const db = createFakeDb({ invitations: [{ id: 'e1480000-0000-4000-8000-00000000000e', invitation_code: CODE,
    inviter_id: A, invitee_id: null, community_id: C, invitation_accepted_at: null }],
    communities: [{ id: C, status: 'active', access_type: 'public', current_members: 1, max_members: 150 }],
    members: [{ user_id: A, community_id: C, status: 'active', role: 'member', joined_at: DB_NOW, join_request_message: null }],
    users: { [uid(1)]: { invited_by: null, invitation_accepted_at: null } }, acceptedStats: {} });
  mockPool.connect.mockImplementation(async () => db.client as any);
  const token = jwt.sign({ userId: uid(1), communities: [] }, process.env.JWT_SECRET!);
  const send = () => request(app).post('/invitations/accept').set('X-Forwarded-For', '203.0.113.44')
    .set('Authorization', `Bearer ${token}`).send({ invitation_code: CODE });
  expect((await send()).status).toBe(200);
  for (let i = 0; i < 9; i++) expect((await send()).status).toBe(400);
  expect((await send()).status).toBe(429);
});
it('preserves the tighter anonymous preview quota for a shared network', async () => {
  const app = setup();
  for (let i = 0; i < 10; i++) {
    expect((await request(app).get('/invitations/validate/UNKNOWN').set('X-Forwarded-For', '198.51.100.44')).status).not.toBe(429);
  }
  expect((await request(app).get('/invitations/validate/UNKNOWN').set('X-Forwarded-For', '198.51.100.44')).status).toBe(429);
});
