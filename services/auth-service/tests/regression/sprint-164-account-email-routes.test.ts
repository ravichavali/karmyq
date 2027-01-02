/**
 * Sprint 164: the pages about email must not spend the ten requests that sign-in, sign-up and refresh share, or opening
 * a few pages would sign a household out. The real app runs here with its limits on; only the database is a stand-in.
 */
import express from 'express';
import jwt from 'jsonwebtoken';
import request from 'supertest';

const ME = '11111111-1111-4111-8111-111111111111';
const ready = { value: true };
const room = { value: true };
const mockQuery = jest.fn();
const mockAnswer = async (sql: string, params: any[] = []) => {
  mockQuery(sql, params);
  if (/can_mail\(\$1\) AS ready/.test(sql)) return { rows: [{ ready: mockReady() }] };
  if (/queue_resets/.test(sql)) return { rows: [{ queued: room.value }] };
  if (/queue_email/.test(sql)) return { rows: [{ queued: true }] };
  if (/SELECT email, email_confirmed_at IS NOT NULL/.test(sql)) return { rows: [{ email: 'me@people.local', confirmed: false, password_hash: 'x' }] };
  if (/sessions_valid_from/.test(sql)) return { rows: [{ valid_from: null }] };
  return { rows: [] };
};
const mockReady = () => ready.value;
jest.mock('pg', () => ({
  Pool: jest.fn().mockImplementation(() => ({ query: mockAnswer, connect: async () => ({ query: mockAnswer, release: () => undefined }) })),
}));
jest.mock('../../src/events/publisher', () => ({ initEventPublisher: async () => undefined, publishEvent: jest.fn() }));
jest.mock('bull', () => jest.fn().mockImplementation(() => ({ add: jest.fn(), on: jest.fn() })));

let app: express.Express;
const member = () => ({ Authorization: `Bearer ${jwt.sign({ userId: ME, email: 'me@people.local', communities: [] }, process.env.JWT_SECRET!)}` });
const times = async (n: number, send: () => request.Test) => {
  const statuses: number[] = [];
  for (let i = 0; i < n; i += 1) statuses.push((await send()).status);
  return statuses;
};
const limited = (statuses: number[]) => statuses.filter((status) => status === 429).length;

beforeAll(async () => {
  delete process.env.RATE_LIMIT_DISABLED;
  const booted = new Promise<express.Express>((resolve) => {
    jest.spyOn(express.application, 'listen').mockImplementation(function (this: express.Express) { resolve(this); return {} as any; } as any);
  });
  require('../../src/index');
  app = await booted;
});
beforeEach(() => { ready.value = true; mockQuery.mockReset(); });

it('looks at no address while email does not work', async () => {
  ready.value = false;
  const res = await request(app).post('/auth/password-reset/request').send({ email: 'me@people.local' });
  expect([res.status, res.body.error]).toEqual([503, 'EMAIL_UNAVAILABLE']);
  expect(mockQuery.mock.calls.every(([, params]) => !JSON.stringify(params ?? []).includes('me@people.local'))).toBe(true);
});

it('promises no link when the last place was taken after it had looked', async () => {
  room.value = false;
  const res = await request(app).post('/auth/password-reset/request').send({ email: 'me@people.local' });
  room.value = true;
  expect([res.status, res.body.error]).toEqual([503, 'EMAIL_UNAVAILABLE']);
});

it('eleven page loads, ten links and five resends leave every sign-in request of this network untouched', async () => {
  expect(limited(await times(11, () => request(app).get('/auth/capabilities')))).toBe(0);
  expect(limited(await times(11, () => request(app).get('/auth/email').set(member())))).toBe(0);
  expect(limited(await times(12, () => request(app).post('/auth/email/confirm').send({ token: 'x' })))).toBe(4); // their own ten, two of them spent above
  expect(limited(await times(7, () => request(app).post('/auth/email/resend').set(member())))).toBe(2);

  expect(limited(await times(10, () => request(app).post('/auth/refresh').send({ refreshToken: 'x' })))).toBe(0);
  expect(limited(await times(1, () => request(app).post('/auth/refresh').send({ refreshToken: 'x' })))).toBe(1); // and sign-in's still holds
});

it('a demo session changes nothing, and a visitor cannot ask about an address', async () => {
  const demo = { Authorization: `Bearer ${jwt.sign({ userId: ME, email: 'maria.reyes@test.karmyq.com', communities: [], sessionMode: 'demo_read_only' }, process.env.JWT_SECRET!)}` };
  expect((await request(app).post('/auth/email/resend').set(demo)).status).toBe(403);
  expect((await request(app).put('/auth/email').set(demo).send({ email: 'a@b.local', password: 'x' })).status).toBe(403);
  expect((await request(app).get('/auth/email')).status).toBe(401);
});

it('refuses what is no address, and a very long one at once', async () => {
  const someone = { Authorization: `Bearer ${jwt.sign({ userId: '22222222-2222-4222-8222-222222222222', email: 'me@people.local', communities: [] }, process.env.JWT_SECRET!)}` };
  const change = async (email: string) => (await request(app).put('/auth/email').set(someone).send({ email, password: 'x' })).status;
  expect([await change('a@b'), await change('a@b..local')]).toEqual([400, 400]);
  expect(await change('a@mail.people.local')).toBe(403); // an address, so the password is what it looks at next
  const from = performance.now();
  expect(await change(`!@!.${'!.'.repeat(45_000)}`)).toBe(400);
  expect(performance.now() - from).toBeLessThan(500);
});
