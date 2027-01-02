/**
 * Sprint 131 — BUG-051 regression gate: the internal push route must fail CLOSED.
 *
 * `POST /notifications/push/send` is mounted ahead of `authMiddleware` and is reachable from the
 * public internet through nginx (`location ~ ^/api/notifications(/.*)?$`). Its only credential is
 * the internal-secret header, so an unconfigured server must REFUSE the request rather than wave
 * it through. The original guard read `if (secret && supplied !== secret)`, which passed every
 * request when `INTERNAL_SECRET` was unset — and no Compose file ever set it for this service.
 *
 * These assertions drive the REAL Express app with the REAL guard. Only the push transport
 * (`sendPush`), the database and the Bull subscriber are mocked, so no assertion here can
 * pass because a stub said so. Every rejection additionally asserts the transport was never
 * invoked: a status code alone would not prove the guard ran BEFORE the handler, and mount order
 * is the half of BUG-051 that a status-only check cannot see.
 */

jest.mock('../../src/database/db', () => {
  const pool = { query: jest.fn(), end: jest.fn(), on: jest.fn() };
  return { __esModule: true, default: pool, query: jest.fn(), getClient: jest.fn() };
});

jest.mock('../../src/events/subscriber', () => ({
  __esModule: true,
  default: { process: jest.fn(), on: jest.fn(), close: jest.fn() },
  initEventSubscriber: jest.fn(),
}));

jest.mock('../../src/lib/expoPush', () => ({
  __esModule: true,
  sendPush: jest.fn(),
}));

jest.mock('../../src/services/notificationService', () => {
  const actual = jest.requireActual('../../src/services/notificationService');
  return {
    ...actual,
    getUserNotifications: jest.fn(),
    getUnreadCount: jest.fn(),
    getUserPreferences: jest.fn(),
  };
});

import jwt from 'jsonwebtoken';
import request from 'supertest';
import app from '../../src/index';
import { sendPush as realSendPush } from '../../src/lib/expoPush';
import {
  getUserNotifications,
  getUnreadCount,
  getUserPreferences,
} from '../../src/services/notificationService';

const sendPush = realSendPush as jest.MockedFunction<typeof realSendPush>;
const listNotifications = getUserNotifications as jest.MockedFunction<typeof getUserNotifications>;
const unreadCount = getUnreadCount as jest.MockedFunction<typeof getUnreadCount>;
const userPreferences = getUserPreferences as jest.MockedFunction<typeof getUserPreferences>;

const SECRET = 'bug-051-internal-secret-value';
const JWT_SECRET = 'bug-051-jwt-secret';
const USER_ID = '11111111-1111-1111-1111-111111111111';
const OTHER_ID = '22222222-2222-2222-2222-222222222222';
const PAYLOAD = { user_ids: [USER_ID], title: 'Community update', body: 'A neighbour replied' };

function bearer(): string {
  return `Bearer ${jwt.sign({ userId: USER_ID, email: 'asha@example.com', communities: [] }, JWT_SECRET)}`;
}

// Root jest config sets resetMocks, which wipes module-scope implementations before each test.
beforeEach(() => {
  process.env.INTERNAL_SECRET = SECRET;
  sendPush.mockResolvedValue(true);
});

afterEach(() => {
  delete process.env.INTERNAL_SECRET;
});

describe('POST /notifications/push/send — internal guard', () => {
  it('fails closed with 503 when the server has no INTERNAL_SECRET configured', async () => {
    delete process.env.INTERNAL_SECRET;

    const response = await request(app)
      .post('/notifications/push/send')
      .set('x-internal-secret', SECRET)
      .send(PAYLOAD);

    expect(response.status).toBe(503);
    expect(response.body).toEqual({
      success: false,
      message: 'Internal route unavailable',
      error: 'SERVICE_UNAVAILABLE',
    });
    expect(sendPush).not.toHaveBeenCalled();
  });

  it('fails closed with 503 when INTERNAL_SECRET is configured but empty', async () => {
    process.env.INTERNAL_SECRET = '';

    const response = await request(app)
      .post('/notifications/push/send')
      .set('x-internal-secret', '')
      .send(PAYLOAD);

    expect(response.status).toBe(503);
    expect(sendPush).not.toHaveBeenCalled();
  });

  it('rejects an anonymous caller with 403 when the secret IS configured', async () => {
    const response = await request(app).post('/notifications/push/send').send(PAYLOAD);

    expect(response.status).toBe(403);
    expect(response.body).toEqual({
      success: false,
      message: 'Forbidden',
      error: 'FORBIDDEN',
    });
    expect(sendPush).not.toHaveBeenCalled();
  });

  it('rejects a wrong secret of identical length, exercising the digest comparison', async () => {
    const wrong = 'x'.repeat(SECRET.length);
    expect(wrong).toHaveLength(SECRET.length);

    const response = await request(app)
      .post('/notifications/push/send')
      .set('x-internal-secret', wrong)
      .send(PAYLOAD);

    expect(response.status).toBe(403);
    expect(sendPush).not.toHaveBeenCalled();
  });

  it('rejects a wrong secret of different length without throwing', async () => {
    const response = await request(app)
      .post('/notifications/push/send')
      .set('x-internal-secret', 'short')
      .send(PAYLOAD);

    expect(response.status).toBe(403);
    expect(sendPush).not.toHaveBeenCalled();
  });

  it('never leaks the configured secret in a rejection body', async () => {
    const response = await request(app)
      .post('/notifications/push/send')
      .set('x-internal-secret', 'wrong')
      .send(PAYLOAD);

    expect(JSON.stringify(response.body)).not.toContain(SECRET);
  });

  // Sprint 164: each person goes through the delivery gate on their own, with the person the words name.
  it.each([[undefined, null], [OTHER_ID, OTHER_ID]])('admits the correct secret and forwards the exact payload to the transport (actor_id %s)', async (actor_id, actor) => {
    const data = { requestId: 'abc' };

    const response = await request(app)
      .post('/notifications/push/send')
      .set('x-internal-secret', SECRET)
      .send({ ...PAYLOAD, data, user_ids: [USER_ID, OTHER_ID], actor_id });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ success: true, data: {} });
    expect(sendPush.mock.calls.map(([push]) => push)).toEqual([USER_ID, OTHER_ID].map((recipient) => (
      { recipient, actor, title: PAYLOAD.title, body: PAYLOAD.body, data }
    )));
  });

  it('still validates the body AFTER the guard admits the caller', async () => {
    const response = await request(app)
      .post('/notifications/push/send')
      .set('x-internal-secret', SECRET)
      .send({ user_ids: [], title: '', body: '' });

    expect(response.status).toBe(400);
    expect(response.body.error).toBe('MISSING_FIELDS');
    expect(sendPush).not.toHaveBeenCalled();
  });

  it('guards the route ahead of JWT auth, so no Authorization header can bypass it', async () => {
    // The push router is mounted before authMiddleware; a bearer token must not change the verdict.
    const response = await request(app)
      .post('/notifications/push/send')
      .set('Authorization', 'Bearer not-a-real-token')
      .send(PAYLOAD);

    expect(response.status).toBe(403);
    expect(sendPush).not.toHaveBeenCalled();
  });
});

/**
 * Blast radius. The push router is mounted at `/notifications`, NOT at `/notifications/push`, so a
 * `router.use(internalAuth)` would gate every sibling route under that prefix — the authenticated
 * list, unread-count and preferences routes that are meant to fall through to the next mount.
 *
 * That mistake is invisible while INTERNAL_SECRET is unset, because the guard's 403 branch is
 * unreachable; wiring the secret in (the other half of BUG-051) is exactly what arms it. It would
 * have answered 403 to every notifications read on the platform. The guard is therefore attached
 * to the single route, and these assertions hold the line.
 */
describe('the internal guard does not leak onto sibling /notifications routes', () => {
  // The REAL mounted paths. `/notifications/preferences` is not a route: it would be swallowed by
  // `router.get('/:userId')` as userId="preferences", so asserting on it proves nothing about the
  // preferences endpoint.
  const SIBLINGS = [
    `/notifications/${USER_ID}`,
    `/notifications/${USER_ID}/unread-count`,
    `/notifications/${USER_ID}/preferences`,
  ];

  beforeEach(() => {
    process.env.JWT_SECRET = JWT_SECRET;
    listNotifications.mockResolvedValue([]);
    unreadCount.mockResolvedValue(0);
    userPreferences.mockResolvedValue({ in_app_enabled: true, email_enabled: false } as never);
  });

  afterEach(() => {
    delete process.env.JWT_SECRET;
  });

  describe.each([
    ['configured', SECRET],
    ['unset', undefined],
  ])('with INTERNAL_SECRET %s', (_label, secretValue) => {
    beforeEach(() => {
      if (secretValue === undefined) delete process.env.INTERNAL_SECRET;
      else process.env.INTERNAL_SECRET = secretValue;
    });

    it.each(SIBLINGS)('GET %s answers exactly 401 to an anonymous caller', async (path) => {
      const response = await request(app).get(path);

      // Exactly authMiddleware's verdict — not 403/503 from the internal guard, and not a 404
      // or 500 that would mean the request never reached the authenticated router at all.
      expect(response.status).toBe(401);
      expect(response.body.error).toBe('UNAUTHORIZED');
    });

    it.each(SIBLINGS)('GET %s answers exactly 200 to an authenticated caller', async (path) => {
      const response = await request(app).get(path).set('Authorization', bearer());

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
    });
  });
});
