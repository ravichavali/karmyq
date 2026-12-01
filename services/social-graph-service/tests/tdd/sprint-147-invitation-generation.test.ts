/**
 * Sprint 147 (BUG-109) — invitation generation requires live, locked membership in the selected community.
 *
 * POST /invitations/generate runs through the real router; generateInvitation is exercised at its client
 * boundary. The pool is the in-memory fake (tests/helpers/fakeInvitationDb.ts): it honours BEGIN/ROLLBACK
 * and throws on any statement it does not know, so a refusal can be checked as "nothing persisted". It
 * proves wiring, ordering, the error contract and the client lifecycle only. Real row locks, removal
 * interleavings and SQL effects are proven in tests/integration/sprint-147-admission-consent.integration.test.ts.
 *
 * Transport note (verified with an isolated node:http probe on Node 24): the HTTP parser trims a header
 * value's surrounding whitespace, so a whitespace-only X-Community-ID arrives as '' (absent), and duplicate
 * headers arrive as one comma-separated string, never an array. The array and whitespace-only shapes are
 * therefore proven on the resolver with synthetic input, not over HTTP.
 */
import express from 'express';
import request from 'supertest';
import {
  createFakeDb, DB_NOW, pgError,
  type FakeDb, type FakeDbOptions, type FakeMember, type FakeState,
} from '../helpers/fakeInvitationDb';

const mockDb: { current?: FakeDb } = {};
jest.mock('../../src/config/database', () => ({
  pool: {
    query: (...a: any[]) => (mockDb.current!.pool.query as any)(...a),
    connect: (...a: any[]) => (mockDb.current!.pool.connect as any)(...a),
  },
}));
const mockLogger = { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() };
jest.mock('../../src/config/logger', () => ({ logger: mockLogger }));

import invitationsRouter from '../../src/routes/invitations';

// Loaded lazily: before Sprint 147 the module does not exist, and the route cases must still run (and fail on
// behaviour) against the old handler.
const generation = (): any => require('../../src/services/invitationGeneration');

const C = 'c1470000-0000-4000-8000-00000000000c';
const OTHER_C = 'c1470000-0000-4000-8000-0000000000ff';
const CALLER = 'a1470000-0000-4000-8000-00000000000a';
const OTHER_USER = 'b1470000-0000-4000-8000-00000000000b';
const CODE_1 = 'KARMYQ-ALICE-2026-0001';
const CODE_2 = 'KARMYQ-ALICE-2026-0002';
const CODE_3 = 'KARMYQ-ALICE-2026-0003';
const CODE_4 = 'KARMYQ-ALICE-2026-0004';
const BASE_URL = 'https://app.sprint147.test.invalid';
const OLD = new Date('2025-01-02T03:04:05.000Z');

const UNAUTHORIZED = { status: 401, error: 'UNAUTHORIZED', message: 'Authentication required' };
const MALFORMED = { status: 400, error: 'VALIDATION_ERROR', message: 'X-Community-ID must be a valid UUID' };
const MISSING = { status: 400, error: 'VALIDATION_ERROR', message: 'Choose a community to invite people to' };
const FORBIDDEN = { status: 403, error: 'FORBIDDEN', message: 'Only active members of this community can create invitations' };
const RETRY = {
  status: 503, error: 'ADMISSION_RETRY',
  message: 'The invitation could not be created because of a concurrent change; please try again',
};
const INTERNAL = { status: 500, error: 'INTERNAL_ERROR', message: 'Failed to generate invitation code' };

const memberRow = (user_id: string, over: Partial<FakeMember> = {}): FakeMember => ({
  community_id: C, user_id, status: 'active', role: 'member', joined_at: OLD, join_request_message: null, ...over,
});

/** An active ordinary member CALLER in public community C (cap 150) and private community OTHER_C. */
function scenario(over: {
  members?: FakeMember[];
  access?: 'public' | 'private';
  current?: number;
  max?: number;
  invitations?: FakeState['invitations'];
  names?: Record<string, string>;
  sent?: Record<string, number>;
} = {}): FakeState {
  const members = over.members ?? [memberRow(CALLER)];
  return {
    invitations: over.invitations ?? [],
    communities: [
      { id: C, status: 'active', access_type: over.access ?? 'public', current_members: over.current ?? 1, max_members: over.max ?? 150 },
      { id: OTHER_C, status: 'active', access_type: 'private', current_members: 1, max_members: 150 },
    ],
    members,
    users: {},
    acceptedStats: {},
    names: over.names ?? { [CALLER]: 'Alice Example', [OTHER_USER]: 'Bob Example' },
    sentStats: over.sent ?? {},
  };
}

function install(state: FakeState, options: FakeDbOptions = {}): FakeDb {
  mockDb.current = createFakeDb(state, { generatedCodes: [CODE_1, CODE_2, CODE_3, CODE_4], ...options });
  return mockDb.current;
}

function app(user: Record<string, unknown>) {
  const a = express();
  a.use(express.json());
  a.use((req: any, _res, next) => { req.user = { email: 'x@test.invalid', communities: [], ...user }; next(); });
  a.use('/invitations', invitationsRouter);
  return a;
}
function generate(opts: { user?: Record<string, unknown>; header?: string | string[] } = {}) {
  let r = request(app({ userId: CALLER, ...opts.user })).post('/invitations/generate');
  if (opts.header !== undefined) r = r.set('X-Community-ID', opts.header as any);
  return r.send({});
}

const sent = (db: FakeDb, user = CALLER, community = C) => db.state().sentStats?.[`${user}:${community}`] ?? 0;
const newInvitations = (db: FakeDb, before: FakeState) =>
  db.state().invitations.filter((i) => !before.invitations.some((b) => b.invitation_code === i.invitation_code));
const generatorCalls = (db: FakeDb) => db.sql().filter((s) => /auth\.generate_invitation_code/i.test(s)).length;

function expectError(res: request.Response, expected: { status: number; error: string; message: string }) {
  expect({ status: res.status, success: res.body.success, error: res.body.error, message: res.body.message })
    .toEqual({ status: expected.status, success: false, error: expected.error, message: expected.message });
}
/** Nothing persisted: no invitation row and no sent-stat change; membership untouched. */
function expectNothingPersisted(db: FakeDb, before: FakeState) {
  expect(db.state().invitations).toEqual(before.invitations);
  expect(db.state().sentStats).toEqual(before.sentStats);
  expect(db.state().members).toEqual(before.members);
}
function expectGenerated(res: request.Response, db: FakeDb, before: FakeState, code: string, community = C) {
  expect(res.status).toBe(200);
  expect(res.body.success).toBe(true);
  expect(res.body.data).toEqual({ code, url: `${BASE_URL}/invite/${code}`, created_at: DB_NOW.toISOString(), expires_at: null });
  expect(newInvitations(db, before)).toEqual([expect.objectContaining({
    invitation_code: code, inviter_id: CALLER, invitee_id: null, community_id: community, invitation_accepted_at: null,
  })]);
  expect(sent(db, CALLER, community)).toBe((before.sentStats?.[`${CALLER}:${community}`] ?? 0) + 1);
}

const previousBaseUrl = process.env.FRONTEND_URL;
beforeAll(() => { process.env.FRONTEND_URL = BASE_URL; });
afterAll(() => {
  if (previousBaseUrl === undefined) delete process.env.FRONTEND_URL;
  else process.env.FRONTEND_URL = previousBaseUrl;
});
beforeEach(() => {
  for (const fn of Object.values(mockLogger)) fn.mockReset();
});

describe('Sprint 147 POST /invitations/generate — caller and community context', () => {
  it.each([undefined, 'not-a-uuid', 42])('a caller id of %p is 401 before any database work', async (userId) => {
    const db = install(scenario());
    expectError(await generate({ user: { userId }, header: 'also-not-a-uuid' }), UNAUTHORIZED);
    expect(db.calls).toEqual([]);
  });

  it('an explicit header wins over a different valid JWT hint', async () => {
    const before = scenario({ members: [memberRow(CALLER), memberRow(CALLER, { community_id: OTHER_C })] });
    const db = install(before);
    const res = await generate({ header: C, user: { currentCommunityId: OTHER_C } });
    expectGenerated(res, db, before, CODE_1, C);
    expect(sent(db, CALLER, OTHER_C)).toBe(0);
  });

  it('does not fall back to the JWT hint when the header names a community the caller is not in', async () => {
    const before = scenario({ members: [memberRow(CALLER)] });
    const db = install(before);
    expectError(await generate({ header: OTHER_C, user: { currentCommunityId: C } }), FORBIDDEN);
    expectNothingPersisted(db, before);
  });

  it.each([
    ['absent', undefined],
    ['exactly empty', ''],
  ])('an %s header uses a valid JWT hint', async (_label, header) => {
    const before = scenario();
    const db = install(before);
    expectGenerated(await generate({ header, user: { currentCommunityId: C } }), db, before, CODE_1);
  });

  it.each([
    ['absent header, no hint', undefined, undefined],
    ['empty header, no hint', '', undefined],
    ['absent header, malformed hint', undefined, 'platform'],
    ['empty header, malformed hint', '', 'not-a-uuid'],
  ])('%s is 400 with no database work (no platform fallback)', async (_label, header, hint) => {
    const db = install(scenario());
    expectError(await generate({ header, user: { currentCommunityId: hint } }), MISSING);
    expect(db.calls).toEqual([]);
  });

  it.each([
    ['malformed', 'not-a-uuid'],
    ['interior whitespace', 'c1470000 0000-4000-8000-00000000000c'],
    ['duplicate headers (arrive comma-joined)', [C, C]],
  ])('a non-empty %s header is 400 even with a valid hint, with no database work', async (_label, header) => {
    const db = install(scenario());
    expectError(await generate({ header, user: { currentCommunityId: C } }), MALFORMED);
    expect(db.calls).toEqual([]);
  });

  it('canonicalizes an upper-case header and caller id before any query', async () => {
    const before = scenario();
    const db = install(before);
    const res = await generate({ header: C.toUpperCase(), user: { userId: CALLER.toUpperCase() } });
    expectGenerated(res, db, before, CODE_1, C);
  });
});

describe('Sprint 147 resolveGenerationCommunity — synthetic shapes HTTP cannot deliver', () => {
  it.each([
    ['an array', [C], C],
    ['whitespace only', '   ', C],
    ['a padded UUID', ` ${C} `, C],
  ])('rejects %s header as malformed even with a valid hint', (_label, header, hint) => {
    const { resolveGenerationCommunity, InvitationGenerationError } = generation();
    let thrown: unknown;
    try { resolveGenerationCommunity(header, hint); } catch (e) { thrown = e; }
    expect(thrown).toBeInstanceOf(InvitationGenerationError);
    expect(thrown).toMatchObject({ status: 400, code: 'VALIDATION_ERROR', message: MALFORMED.message });
  });

  it('returns the canonical (lower-case) header, or the hint when the header is absent or empty', () => {
    const { resolveGenerationCommunity } = generation();
    expect(resolveGenerationCommunity(C.toUpperCase(), OTHER_C)).toBe(C);
    expect(resolveGenerationCommunity(undefined, OTHER_C.toUpperCase())).toBe(OTHER_C);
    expect(resolveGenerationCommunity('', OTHER_C)).toBe(OTHER_C);
  });
});

describe('Sprint 147 POST /invitations/generate — live membership authority', () => {
  it.each([
    ['member', 'public'],
    ['moderator', 'private'],
    ['admin', 'public'],
    [null, 'private'],
  ] as const)('an active %p in a %s community generates one code and one sent increment', async (role, access) => {
    const before = scenario({ access, members: [memberRow(CALLER, { role })], sent: { [`${CALLER}:${C}`]: 4 } });
    const db = install(before);
    const res = await generate({ header: C });
    expectGenerated(res, db, before, CODE_1);
    expect(sent(db)).toBe(5);
  });

  it('a full community still generates (generation reserves no place)', async () => {
    const before = scenario({ current: 150, max: 150 });
    const db = install(before);
    expectGenerated(await generate({ header: C }), db, before, CODE_1);
  });

  it('an outsider is 403 and nothing is written', async () => {
    const before = scenario({ members: [memberRow(OTHER_USER)] });
    const db = install(before);
    expectError(await generate({ header: C }), FORBIDDEN);
    expectNothingPersisted(db, before);
  });

  it('a forged admin claim and current-community hint confer nothing', async () => {
    const before = scenario({ members: [memberRow(OTHER_USER)] });
    const db = install(before);
    const res = await generate({ user: { currentCommunityId: C, communities: [{ id: C, name: 'Forged', role: 'admin' }] } });
    expectError(res, FORBIDDEN);
    expectNothingPersisted(db, before);
  });

  it.each(['pending', 'left', 'blocked'])('a %s membership (stale claim) is 403 and nothing is written', async (status) => {
    const before = scenario({ members: [memberRow(CALLER, { status, role: 'admin' })] });
    const db = install(before);
    const res = await generate({ header: C, user: { communities: [{ id: C, name: 'Stale', role: 'admin' }] } });
    expectError(res, FORBIDDEN);
    expectNothingPersisted(db, before);
  });

  it('active membership in another community does not authorize this one', async () => {
    const before = scenario({ members: [memberRow(CALLER, { community_id: OTHER_C })] });
    const db = install(before);
    expectError(await generate({ header: C }), FORBIDDEN);
    expectNothingPersisted(db, before);
  });

  it('a deleted or nonexistent caller is 403 at the membership gate, not a missing-user 404', async () => {
    const before = scenario({ members: [], names: {} });
    const db = install(before);
    expectError(await generate({ header: C }), FORBIDDEN);
    expectNothingPersisted(db, before);
  });
});

describe('Sprint 147 POST /invitations/generate — collisions and failures', () => {
  const taken = (code: string): FakeState['invitations'][number] => ({
    id: `e147${code.slice(-4)}-0000-4000-8000-00000000000e`, invitation_code: code, inviter_id: OTHER_USER,
    invitee_id: CALLER, community_id: OTHER_C, invitation_accepted_at: OLD,
  });

  it('one collision then success: exactly one new invitation and one sent increment, the old code untouched', async () => {
    const before = scenario({ invitations: [taken(CODE_1)] });
    const db = install(before);
    const res = await generate({ header: C });
    expectGenerated(res, db, before, CODE_2);
    expect(db.state().invitations.find((i) => i.invitation_code === CODE_1)).toEqual(taken(CODE_1));
    expect(sent(db, OTHER_USER, OTHER_C)).toBe(0);
    expect(generatorCalls(db)).toBe(2);
  });

  it('three collisions exhaust the attempts: 503 ADMISSION_RETRY, rolled back, no fourth attempt', async () => {
    const before = scenario({ invitations: [taken(CODE_1), taken(CODE_2), taken(CODE_3)] });
    const db = install(before);
    expectError(await generate({ header: C }), RETRY);
    expectNothingPersisted(db, before);
    expect(generatorCalls(db)).toBe(3);
    expect(db.sql()).toContain('ROLLBACK');
  });

  it.each(['40P01', '40001'])('PostgreSQL %s is a retryable 503 with nothing persisted', async (code) => {
    const before = scenario();
    const db = install(before, { failOn: { match: /INSERT INTO auth\.inviter_stats/i, error: pgError('concurrent', { code }) } });
    expectError(await generate({ header: C }), RETRY);
    expectNothingPersisted(db, before);
  });

  it('an unexpected stats failure is an opaque 500; the invitation is rolled back; the operator gets the cause', async () => {
    const boom = new Error('stats table exploded: secret detail');
    const before = scenario();
    const db = install(before, { failOn: { match: /INSERT INTO auth\.inviter_stats/i, error: boom } });
    const res = await generate({ header: C });
    expectError(res, INTERNAL);
    expect(JSON.stringify(res.body)).not.toContain('secret detail');
    expectNothingPersisted(db, before);
    expect(mockLogger.error).toHaveBeenCalledWith('Error generating invitation code', boom,
      { route: 'POST /invitations/generate', userId: CALLER, communityId: C });
  });

  it('a missing name after a successful membership lock is an opaque 500 invariant failure, not a 404', async () => {
    const before = scenario({ names: {} });
    const db = install(before);
    expectError(await generate({ header: C }), INTERNAL);
    expectNothingPersisted(db, before);
    expect(mockLogger.error).toHaveBeenCalledTimes(1);
  });

  it('a pool connect failure is an opaque 500 with no statement run', async () => {
    const boom = new Error('connect ECONNREFUSED');
    const db = install(scenario(), { connectError: boom });
    expectError(await generate({ header: C }), INTERNAL);
    expect(db.calls).toEqual([]);
    expect(mockLogger.error).toHaveBeenCalledWith('Error generating invitation code', boom,
      { route: 'POST /invitations/generate', userId: CALLER, communityId: C });
  });

  it('logs success without the bearer code', async () => {
    install(scenario());
    await generate({ header: C });
    expect(mockLogger.info).toHaveBeenCalledWith('Invitation code generated', { userId: CALLER, communityId: C });
    expect(JSON.stringify(mockLogger.info.mock.calls)).not.toContain(CODE_1);
  });
});

describe('Sprint 147 generateInvitation — one client, locked authority, commit before success', () => {
  const run = (communityId = C, userId = CALLER) => generation().generateInvitation({ userId, communityId });
  const idx = (db: FakeDb, re: RegExp) => db.sql().findIndex((s) => re.test(s));

  it('runs every statement on one client in lock → live role → name → code → insert → stat → COMMIT order', async () => {
    const db = install(scenario());
    const result = await run();
    expect(result).toEqual({ code: CODE_1, created_at: DB_NOW });
    expect(db.calls.every((c) => c.via === 'client')).toBe(true);
    const order = [
      /^BEGIN$/,
      /FROM communities\.members WHERE community_id = \$1 AND user_id = \$2 AND status = 'active' FOR SHARE$/,
      /^SELECT role FROM communities\.members/,
      /FROM auth\.users WHERE id = \$1/,
      /auth\.generate_invitation_code/,
      /INSERT INTO auth\.user_invitations .* ON CONFLICT \(invitation_code\) DO NOTHING RETURNING/,
      /INSERT INTO auth\.inviter_stats/,
      /^COMMIT$/,
    ].map((re) => idx(db, re));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(db.sql()[db.sql().length - 1]).toBe('COMMIT');
    expect(db.release).toHaveBeenCalledTimes(1);
    expect(db.release).toHaveBeenCalledWith();
  });

  it('logs success only after COMMIT and after the client is released', async () => {
    const db = install(scenario());
    await run();
    const commitAt = db.client.query.mock.invocationCallOrder[idx(db, /^COMMIT$/)];
    const logged = mockLogger.info.mock.calls.findIndex(([m]) => m === 'Invitation code generated');
    expect(logged).toBeGreaterThanOrEqual(0);
    expect(mockLogger.info.mock.invocationCallOrder[logged]).toBeGreaterThan(commitAt);
    expect(mockLogger.info.mock.invocationCallOrder[logged]).toBeGreaterThan(db.release.mock.invocationCallOrder[0]);
  });

  it('an absent lock result refuses even if a membership appears before the live-role read', async () => {
    const before = scenario({ members: [] });
    const db = install(before, { afterCallerLock: (s) => { s.members.push(memberRow(CALLER)); } });
    const error = await run().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(generation().InvitationGenerationError);
    expect(error).toMatchObject({ status: 403, code: 'FORBIDDEN' });
    expect(db.writes()).toEqual([]);
    expect(db.sql()).toContain('ROLLBACK');
  });

  it('a locked row without a live role (read on the same client) refuses', async () => {
    const before = scenario();
    const db = install(before, { afterCallerLock: (s) => { s.members[0].status = 'left'; } });
    const error = await run().catch((e: unknown) => e);
    expect(error).toMatchObject({ status: 403, code: 'FORBIDDEN' });
    expect(db.calls.every((c) => c.via === 'client')).toBe(true);
    expect(db.writes()).toEqual([]);
  });

  it('rolls back and releases (not destroys) on a refusal', async () => {
    const db = install(scenario({ members: [] }));
    await expect(run()).rejects.toMatchObject({ status: 403, code: 'FORBIDDEN' });
    expect(db.sql()).toContain('ROLLBACK');
    expect(db.sql()).not.toContain('COMMIT');
    expect(db.release).toHaveBeenCalledTimes(1);
    expect(db.release).toHaveBeenCalledWith(undefined);
    expect(mockLogger.info).not.toHaveBeenCalled();
  });

  it('destroys the client when ROLLBACK fails, still surfacing the original refusal', async () => {
    const rollbackFailure = new Error('connection terminated');
    const db = install(scenario({ members: [] }), { rollbackError: rollbackFailure });
    await expect(run()).rejects.toMatchObject({ status: 403, code: 'FORBIDDEN' });
    expect(db.release).toHaveBeenCalledTimes(1);
    expect(db.release).toHaveBeenCalledWith(rollbackFailure);
  });

  it('a COMMIT serialization failure is 503 with no success log and nothing persisted', async () => {
    const before = scenario();
    const db = install(before, { failOn: { match: /^\s*COMMIT\s*$/i, error: pgError('could not serialize', { code: '40001' }) } });
    await expect(run()).rejects.toMatchObject({ status: 503, code: 'ADMISSION_RETRY' });
    expectNothingPersisted(db, before);
    expect(mockLogger.info).not.toHaveBeenCalled();
  });

  it('propagates a connect failure unchanged without running a statement', async () => {
    const boom = new Error('connect ECONNREFUSED');
    const db = install(scenario(), { connectError: boom });
    await expect(run()).rejects.toBe(boom);
    expect(db.calls).toEqual([]);
    expect(db.release).not.toHaveBeenCalled();
  });
});
