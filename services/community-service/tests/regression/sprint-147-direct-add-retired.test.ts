/**
 * Sprint 147 (BUG-107) — POST /communities/:communityId/members is retired: an authenticated tombstone.
 *
 * Staff direct-add activated a person without their action (ADR-106 decision 10, a documented consent
 * exception). People now enter only through their own join request or invitation acceptance. Every
 * authenticated UUID caller, whatever their role and whatever the path or body, gets 410
 * MEMBER_DIRECT_ADD_RETIRED, and the handler runs no SQL, opens no transaction and publishes no event. A
 * missing or non-UUID caller is 401.
 *
 * The database and publisher are mocks: this proves the handler's own behaviour. The production
 * authentication stack and the real database (no membership, count, attribution or event change) are
 * exercised in tests/integration/sprint-147-admission-consent.integration.test.ts.
 */
process.env.JWT_SECRET = 'test-secret';

import express from 'express';
import request from 'supertest';

const mockQuery = jest.fn();
const mockTxQuery = jest.fn();
const tx = { opened: 0 };
jest.mock('../../src/database/db', () => ({
  __esModule: true,
  default: { query: jest.fn(), connect: jest.fn() },
  query: (...args: any[]) => mockQuery(...args),
  withTransaction: async (fn: any) => {
    tx.opened++;
    return fn((...args: any[]) => mockTxQuery(...args));
  },
}));
const mockPublish = jest.fn().mockResolvedValue(undefined);
jest.mock('../../src/events/publisher', () => ({
  initEventPublisher: jest.fn().mockResolvedValue(undefined),
  publishEvent: (...args: any[]) => mockPublish(...args),
}));
jest.mock('../../src/routes/fusions', () => ({
  getActiveFusionProposalForCommunityRoute: jest.fn().mockResolvedValue(null),
}));

import membersRouter from '../../src/routes/members';

const COMMUNITY = 'cccccccc-1470-4000-8000-00000000000c';
const ADMIN = 'aaaaaaaa-1470-4000-8000-00000000000a';
const MODERATOR = 'dddddddd-1470-4000-8000-00000000000d';
const MEMBER = 'eeeeeeee-1470-4000-8000-00000000000e';
const OUTSIDER = 'ffffffff-1470-4000-8000-00000000000f';
const TARGET = 'bbbbbbbb-1470-4000-8000-00000000000b';

const RETIRED = {
  status: 410,
  success: false,
  error: 'MEMBER_DIRECT_ADD_RETIRED',
  message: 'Direct member addition is retired. Ask the person to join or accept an invitation.',
};

const roles: Record<string, string> = { [ADMIN]: 'admin', [MODERATOR]: 'moderator', [MEMBER]: 'member' };
const rows = (r: any[]) => ({ rows: r, rowCount: r.length });

/**
 * Answers the statements the pre-Sprint-147 handler ran, so it would admit TARGET (201) for an admin and refuse
 * others with 403: today's behaviour fails these tests on the response and the recorded SQL, not on a mock error.
 */
function installDb() {
  mockQuery.mockImplementation(async (sql: string, params: any[] = []) => {
    if (/SELECT role FROM communities\.members/i.test(sql)) return rows(roles[params[1]] ? [{ role: roles[params[1]] }] : []);
    if (/FROM communities\.communities\s+WHERE id = \$1/i.test(sql)) {
      return rows([{ id: COMMUNITY, max_members: 150, current_members: 3, status: 'active' }]);
    }
    if (/SELECT id, status FROM communities\.members/i.test(sql)) return rows([]);
    return rows([]);
  });
  mockTxQuery.mockImplementation(async (sql: string) => {
    if (/INSERT INTO communities\.members/i.test(sql)) return rows([{ community_id: COMMUNITY, user_id: TARGET, status: 'active' }]);
    if (/current_members, max_members/i.test(sql)) return rows([{ current_members: 4, max_members: 150 }]);
    return rows([]);
  });
}

function app(user: Record<string, unknown> | undefined) {
  const a = express();
  a.use(express.json());
  a.use((req: any, _res, next) => { if (user) req.user = { email: 'x@test.invalid', communities: [], ...user }; next(); });
  a.use('/communities', membersRouter);
  return a;
}
const post = (user: Record<string, unknown> | undefined, body: unknown = { user_id: TARGET }, community = COMMUNITY) =>
  request(app(user)).post(`/communities/${community}/members`).send(body as object);

const outcome = (res: request.Response) =>
  ({ status: res.status, success: res.body.success, error: res.body.error, message: res.body.message });

function expectNoHandlerEffects() {
  expect(mockQuery).not.toHaveBeenCalled();
  expect(mockTxQuery).not.toHaveBeenCalled();
  expect(tx.opened).toBe(0);
  expect(mockPublish).not.toHaveBeenCalled();
}

beforeEach(() => {
  mockQuery.mockReset();
  mockTxQuery.mockReset();
  mockPublish.mockClear();
  tx.opened = 0;
  installDb();
});

describe('Sprint 147 POST /communities/:communityId/members — retired (BUG-107)', () => {
  it.each([
    ['an active admin', ADMIN],
    ['a moderator', MODERATOR],
    ['an ordinary member', MEMBER],
    ['an outsider', OUTSIDER],
  ])('%s gets 410 MEMBER_DIRECT_ADD_RETIRED with no SQL, transaction or event', async (_label, caller) => {
    expect(outcome(await post({ userId: caller }))).toEqual(RETIRED);
    expectNoHandlerEffects();
  });

  it('an upper-case caller id is still an authenticated UUID caller (410)', async () => {
    expect(outcome(await post({ userId: ADMIN.toUpperCase() }))).toEqual(RETIRED);
    expectNoHandlerEffects();
  });

  it.each([
    ['admin role and active status for the target', { user_id: TARGET, role: 'admin', status: 'active', invited_by: OUTSIDER }],
    ['an empty body', {}],
    ['a JSON array body', [TARGET]],
    ['a malformed user_id', { user_id: 'not-a-uuid', role: 'owner' }],
  ])('%s cannot trigger SQL (410)', async (_label, body) => {
    expect(outcome(await post({ userId: ADMIN }, body))).toEqual(RETIRED);
    expectNoHandlerEffects();
  });

  it.each(['not-a-uuid', 'platform', COMMUNITY.toUpperCase()])('a community path of %p is 410 with no SQL', async (community) => {
    expect(outcome(await post({ userId: ADMIN }, { user_id: TARGET }, community))).toEqual(RETIRED);
    expectNoHandlerEffects();
  });

  it.each([
    ['no user on the request', undefined],
    ['a user without an id', {}],
    ['a non-UUID caller id', { userId: 'admin' }],
    ['a numeric caller id', { userId: 42 }],
  ])('%s is 401 with no SQL', async (_label, user) => {
    expect(outcome(await post(user as Record<string, unknown> | undefined))).toEqual({
      status: 401, success: false, error: 'UNAUTHORIZED', message: 'Authentication required',
    });
    expectNoHandlerEffects();
  });
});
