/**
 * Sprint 147 — admission authority and consent against the REAL database (CI only).
 *
 * 1. Fixture enrollment (BUG-107) through the running compose services (tests/docker-compose.test.yml) and real
 *    JWTs from auth-service: with staff direct-add retired, `CommunityFactory.addMember` enrolls a test user the way
 *    a person joins (the admin generates a real code, the target accepts it with their own token, then a staff PUT
 *    sets a moderator/admin role). A failure is `false`, never a member that does not exist. Provenance changes:
 *    an enrolled target has an accepted admin invitation, `auth.users.invited_by`, and moved inviter statistics.
 * 2. Invitation generation (BUG-109) and the direct-add tombstone (BUG-107) through in-process routes with real JWT
 *    verification, the real service pools, real SQL and real triggers (as the Sprint 144/145 files drive them).
 *    Fault and barrier triggers are test-only, created in a disposable per-case schema scoped to one fixture user,
 *    and dropped in `finally`. Never point them at demo data.
 *
 * CI runs as a superuser that bypasses RLS (role evidence below), so every query names its community explicitly and
 * no case credits RLS with isolation. Every prerequisite THROWS so a broken setup cannot pass as green.
 */
import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { Pool } from 'pg';
import { randomUUID } from 'crypto';
import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { CommunityFactory, UserFactory, type TestCommunity, type TestUser } from '../fixtures';
import servicePool from '../../services/community-service/src/database/db';
import membersRouter from '../../services/community-service/src/routes/members';
import invitationsRouter from '../../services/social-graph-service/src/routes/invitations';
import { pool as socialGraphPool } from '../../services/social-graph-service/src/config/database';
import { logger as socialGraphLogger } from '../../services/social-graph-service/src/config/logger';
import { publishEvent } from '../../services/community-service/src/events/publisher';
import { authMiddleware } from '../../packages/shared/middleware/auth';

jest.mock('../../services/community-service/src/events/publisher', () => ({
  publishEvent: jest.fn(),
  initEventPublisher: jest.fn(),
}));

const DATABASE_URL = process.env.DATABASE_URL || 'postgresql://karmyq_test:test_password@localhost:5433/karmyq_test';
const OLD_JOIN = '2025-01-02T03:04:05';

function must<T>(value: T | null | undefined, what: string): T {
  if (value === null || value === undefined) throw new Error(`Sprint 147 setup failed: ${what}`);
  return value;
}

let pool: Pool;
const createdUsers: string[] = [];
const createdCommunities: string[] = [];

beforeAll(async () => {
  pool = new Pool({ connectionString: DATABASE_URL, max: 8 });
  await pool.query('SELECT 1'); // fail loudly, not skip, when the database is unreachable
});

afterAll(async () => {
  if (createdUsers.length || createdCommunities.length) {
    await pool.query(`DELETE FROM auth.user_invitations
      WHERE inviter_id = ANY($1::uuid[]) OR invitee_id = ANY($1::uuid[]) OR community_id = ANY($2::uuid[])`,
    [createdUsers, createdCommunities]);
    await pool.query(`DELETE FROM auth.inviter_stats WHERE user_id = ANY($1::uuid[]) OR community_id = ANY($2::uuid[])`,
      [createdUsers, createdCommunities]);
  }
  if (createdCommunities.length) await pool.query(`DELETE FROM communities.communities WHERE id = ANY($1::uuid[])`, [createdCommunities]);
  if (createdUsers.length) await pool.query(`DELETE FROM auth.users WHERE id = ANY($1::uuid[])`, [createdUsers]);
  await servicePool.end();
  await socialGraphPool.end();
  await pool?.end();
});

// ─── Shared reads ──────────────────────────────────────────────────────────────────────────────────────────

const memberRow = async (c: string, u: string) => (await pool.query(
  `SELECT status, role FROM communities.members WHERE community_id = $1 AND user_id = $2`, [c, u])).rows[0];
const acceptedInvitations = async (c: string, invitee: string) => (await pool.query(
  `SELECT inviter_id, (invitation_accepted_at IS NOT NULL) AS accepted FROM auth.user_invitations
   WHERE community_id = $1 AND invitee_id = $2`, [c, invitee])).rows;
const invitedBy = async (u: string) => (await pool.query(`SELECT invited_by FROM auth.users WHERE id = $1`, [u])).rows[0]?.invited_by;
const stats = async (inviter: string, c: string) => {
  const row = (await pool.query(
    `SELECT total_invitations_sent AS sent, total_invitations_accepted AS accepted FROM auth.inviter_stats
     WHERE user_id = $1 AND community_id = $2`, [inviter, c])).rows[0];
  return { sent: Number(row?.sent ?? 0), accepted: Number(row?.accepted ?? 0) };
};
const unusedCodes = async (inviter: string, c: string) => Number((await pool.query(
  `SELECT count(*) FROM auth.user_invitations WHERE inviter_id = $1 AND community_id = $2 AND invitation_accepted_at IS NULL`,
  [inviter, c])).rows[0].count);

// ─── Part 1: fixture enrollment through the running services ──────────────────────────────────────────────

async function newUser(prefix: string): Promise<TestUser> {
  const user = must(await UserFactory.create({ prefix }), `create user ${prefix}`);
  createdUsers.push(user.id);
  return user;
}
async function newCommunity(admin: TestUser): Promise<TestCommunity> {
  const community = must(await CommunityFactory.create({ creatorToken: admin.token, creatorId: admin.id }), 'create community');
  createdCommunities.push(community.id);
  return community;
}

describe('Sprint 147 fixture enrollment goes through the target\'s own invitation acceptance', () => {
  it('enrolls a member: admin-generated code accepted by the target, with invitation provenance', async () => {
    const admin = await newUser('s147-fx-admin');
    const community = await newCommunity(admin);
    const target = await newUser('s147-fx-member');
    const before = await stats(admin.id, community.id);

    expect(await CommunityFactory.addMember(community.id, target, admin.token)).toBe(true);

    expect(await memberRow(community.id, target.id)).toEqual({ status: 'active', role: 'member' });
    expect(await acceptedInvitations(community.id, target.id)).toEqual([{ inviter_id: admin.id, accepted: true }]);
    expect(await invitedBy(target.id)).toBe(admin.id);
    expect(await stats(admin.id, community.id)).toEqual({ sent: before.sent + 1, accepted: before.accepted + 1 });
  });

  it.each(['moderator', 'admin'] as const)('sets the %s role only after a successful acceptance', async (role) => {
    const admin = await newUser('s147-fx-admin');
    const community = await newCommunity(admin);
    const target = await newUser(`s147-fx-${role}`);

    expect(await CommunityFactory.addMember(community.id, target, admin.token, role)).toBe(true);

    expect(await memberRow(community.id, target.id)).toEqual({ status: 'active', role });
    expect(await acceptedInvitations(community.id, target.id)).toEqual([{ inviter_id: admin.id, accepted: true }]);
  });

  it('createAdmin enrolls an admin through acceptance and reports the role', async () => {
    const admin = await newUser('s147-fx-admin');
    const community = await newCommunity(admin);

    const created = must(await UserFactory.createAdmin(community.id, admin.token), 'createAdmin');
    createdUsers.push(created.id);

    expect(created.role).toBe('admin');
    expect(await memberRow(community.id, created.id)).toEqual({ status: 'active', role: 'admin' });
    expect(await invitedBy(created.id)).toBe(admin.id);
  });

  it('reports failure, with no membership, when the "admin" token cannot generate (an outsider, BUG-109)', async () => {
    const admin = await newUser('s147-fx-admin');
    const community = await newCommunity(admin);
    const outsider = await newUser('s147-fx-outsider');
    const target = await newUser('s147-fx-target');

    expect(await CommunityFactory.addMember(community.id, target, outsider.token)).toBe(false);

    expect(await memberRow(community.id, target.id)).toBeUndefined();
    expect(await stats(outsider.id, community.id)).toEqual({ sent: 0, accepted: 0 });
  });

  it('reports failure when the target\'s acceptance fails, leaving the code unused and no membership', async () => {
    const admin = await newUser('s147-fx-admin');
    const community = await newCommunity(admin);
    const target = await newUser('s147-fx-target');

    expect(await CommunityFactory.addMember(community.id, { ...target, token: 'not-a-valid-jwt' }, admin.token)).toBe(false);

    expect(await memberRow(community.id, target.id)).toBeUndefined();
    expect(await unusedCodes(admin.id, community.id)).toBe(1);
  });

  it('reports failure when the role PUT is refused, and undoes the admission (the target leaves)', async () => {
    const admin = await newUser('s147-fx-admin');
    const community = await newCommunity(admin);
    const ordinary = await newUser('s147-fx-ordinary');
    expect(await CommunityFactory.addMember(community.id, ordinary, admin.token)).toBe(true);
    const target = await newUser('s147-fx-target');
    const countBefore = Number((await pool.query(
      `SELECT current_members FROM communities.communities WHERE id = $1`, [community.id])).rows[0].current_members);

    // An ordinary member may invite (D3) but may not grant a staff role.
    expect(await CommunityFactory.addMember(community.id, target, ordinary.token, 'moderator')).toBe(false);

    // `false` means "not a member": the admitted target left again, so the count is back where it was.
    expect(await memberRow(community.id, target.id)).toEqual({ status: 'left', role: 'member' });
    expect(Number((await pool.query(
      `SELECT current_members FROM communities.communities WHERE id = $1`, [community.id])).rows[0].current_members)).toBe(countBefore);
  });

  it('refuses self-enrollment (inviter = target) and never changes the creator\'s role', async () => {
    const admin = await newUser('s147-fx-admin');
    const community = await newCommunity(admin);

    // Acceptance refuses one's own invitation (400); a re-enrollment as moderator must not demote the admin.
    expect(await CommunityFactory.addMember(community.id, admin, admin.token, 'moderator')).toBe(false);

    expect(await memberRow(community.id, admin.id)).toEqual({ status: 'active', role: 'admin' });
  });

  it('reports an already-active target as not enrolled (already_member, no write) and never PUTs a role', async () => {
    const admin = await newUser('s147-fx-admin');
    const community = await newCommunity(admin);
    const member = await newUser('s147-fx-member');
    expect(await CommunityFactory.addMember(community.id, member, admin.token)).toBe(true);
    const before = await stats(admin.id, community.id);

    // Acceptance answers 200 already_member with accepted_at null: the fixture reports false and sets no role.
    expect(await CommunityFactory.addMember(community.id, member, admin.token, 'moderator')).toBe(false);

    expect(await memberRow(community.id, member.id)).toEqual({ status: 'active', role: 'member' });
    expect(await acceptedInvitations(community.id, member.id)).toEqual([{ inviter_id: admin.id, accepted: true }]);
    // The second code was generated (sent +1) but never consumed (accepted unchanged).
    expect(await stats(admin.id, community.id)).toEqual({ sent: before.sent + 1, accepted: before.accepted });
    expect(await unusedCodes(admin.id, community.id)).toBe(1);
  });

  it('rejects "outsider" as an enrollment role without generating a code', async () => {
    const admin = await newUser('s147-fx-admin');
    const community = await newCommunity(admin);
    const target = await newUser('s147-fx-target');
    const before = await stats(admin.id, community.id);

    expect(await CommunityFactory.addMember(community.id, target, admin.token, 'outsider')).toBe(false);

    expect(await memberRow(community.id, target.id)).toBeUndefined();
    expect(await stats(admin.id, community.id)).toEqual(before);
  });
});

// ─── Part 2: in-process routes, real JWT, real SQL and triggers ────────────────────────────────────────────

describe('Sprint 147 database role evidence', () => {
  it('records the DB role flags used to exercise explicit community predicates', async () => {
    const result = await pool.query(`SELECT current_user, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user`);
    console.warn('Sprint 147 DB role evidence', result.rows[0]);
    expect(result.rows).toHaveLength(1);
  });
});

async function users(n: number): Promise<string[]> {
  const ids = Array.from({ length: n }, () => randomUUID());
  await pool.query(`INSERT INTO auth.users(id, email, name, password_hash)
    SELECT id, id::text || '@s147.invalid', 'S147 Person', 'unused' FROM unnest($1::uuid[]) id`, [ids]);
  createdUsers.push(...ids);
  return ids;
}
async function community(opts: { access?: 'public' | 'private'; max?: number; creator?: string } = {}): Promise<string> {
  const id = randomUUID();
  const creator = opts.creator ?? (await users(1))[0];
  await pool.query(`INSERT INTO communities.communities(id, name, location, creator_id, access_type, max_members, status)
    VALUES ($1, $2, $3, $4, $5, $6, 'active')`,
  [id, `S147 ${id}`, `S147 place ${id}`, creator, opts.access ?? 'public', opts.max ?? 150]);
  createdCommunities.push(id);
  return id;
}
const addMember = (c: string, u: string, status: string | null = 'active', role: string | null = 'member') =>
  pool.query(`INSERT INTO communities.members(community_id, user_id, role, status, joined_at) VALUES ($1, $2, $3, $4, $5)`,
    [c, u, role, status, OLD_JOIN]);
const newCode = () => {
  const hex = randomUUID().replace(/-/g, '').toUpperCase();
  return `KARMYQ-S147${hex.slice(0, 8)}-2026-${hex.slice(8, 12)}`;
};

const app = express();
app.use(express.json());
app.use('/communities', authMiddleware, membersRouter);
app.use('/invitations', authMiddleware, invitationsRouter);
const tokenFor = (userId: string, claims: Record<string, unknown> = {}) =>
  jwt.sign({ userId, email: `${userId}@s147.invalid`, communities: [], ...claims }, process.env.JWT_SECRET!);
function generate(userId: string, opts: { header?: string | string[]; claims?: Record<string, unknown> } = {}) {
  let r = request(app).post('/invitations/generate').auth(tokenFor(userId, opts.claims), { type: 'bearer' });
  if (opts.header !== undefined) r = r.set('X-Community-ID', opts.header as string);
  return r.send({});
}
const outcome = (r: request.Response) => `${r.status} ${r.body?.error ?? ''}`.trim();

/** Everything generation could write for this caller, plus the community it names (count and xmin). */
async function generationSnapshot(c: string, caller: string) {
  return {
    invitations: (await pool.query(`SELECT invitation_code, community_id, invitee_id, invitation_accepted_at
      FROM auth.user_invitations WHERE inviter_id = $1 ORDER BY invitation_code`, [caller])).rows,
    stats: (await pool.query(`SELECT community_id, total_invitations_sent, total_invitations_accepted
      FROM auth.inviter_stats WHERE user_id = $1 ORDER BY community_id`, [caller])).rows,
    members: (await pool.query(`SELECT user_id, role, status FROM communities.members WHERE community_id = $1 ORDER BY user_id`, [c])).rows,
    community: (await pool.query(`SELECT current_members, xmin::text AS xmin FROM communities.communities WHERE id = $1`, [c])).rows[0],
  };
}
const newInvitations = async (caller: string, c: string) => (await pool.query(
  `SELECT invitation_code, invitee_id, invitation_accepted_at FROM auth.user_invitations
   WHERE inviter_id = $1 AND community_id = $2 ORDER BY invitation_code`, [caller, c])).rows;

/** Lock-waiting backends whose current statement matches `pattern` (ILIKE). */
async function lockWaiters(pattern: string): Promise<number> {
  return (await pool.query(`SELECT count(*)::int AS n FROM pg_stat_activity
    WHERE datname = current_database() AND wait_event_type = 'Lock' AND query ILIKE $1`, [pattern])).rows[0].n;
}
async function waitFor(check: () => Promise<boolean>, what: string, timeoutMs = 15000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!(await check())) {
    if (Date.now() > deadline) throw new Error(`Sprint 147 barrier: timed out waiting for ${what}`);
    await new Promise((r) => setTimeout(r, 50));
  }
}

/**
 * A disposable BEFORE INSERT OR UPDATE trigger on `table`, created in a fresh schema and dropped (CASCADE) in
 * `finally`. `body(schema)` is the PL/pgSQL statement list; it must scope itself to the fixture user. The schema
 * also holds a one-row `hits` counter for bodies that act on the Nth call.
 */
async function withTestTrigger<T>(table: string, body: (schema: string) => string, run: () => Promise<T>): Promise<T> {
  const schema = `s147_fault_${randomUUID().replace(/-/g, '').slice(0, 8)}`;
  await pool.query(`CREATE SCHEMA ${schema}`);
  try {
    await pool.query(`CREATE TABLE ${schema}.hits (n integer NOT NULL)`);
    await pool.query(`INSERT INTO ${schema}.hits VALUES (0)`);
    await pool.query(`GRANT USAGE ON SCHEMA ${schema} TO PUBLIC`);
    await pool.query(`GRANT SELECT, UPDATE ON ${schema}.hits TO PUBLIC`);
    await pool.query(`CREATE FUNCTION ${schema}.fire() RETURNS trigger LANGUAGE plpgsql AS $t$
      BEGIN
        ${body(schema)}
        RETURN NEW;
      END $t$`);
    await pool.query(`CREATE TRIGGER ${schema} BEFORE INSERT OR UPDATE ON ${table} FOR EACH ROW EXECUTE FUNCTION ${schema}.fire()`);
    return await run();
  } finally {
    await pool.query(`DROP SCHEMA ${schema} CASCADE`);
  }
}

describe('Sprint 147 POST /invitations/generate — context and caller (real routes and DB)', () => {
  it('no caller is 401', async () => {
    const res = await request(app).post('/invitations/generate').send({});
    expect(res.status).toBe(401);
  });

  it.each([
    ['an absent header', undefined],
    ['an exactly empty header', ''],
  ])('%s uses a valid JWT hint (200) and writes one code for the hinted community', async (_label, header) => {
    const [caller] = await users(1);
    const c = await community();
    await addMember(c, caller);
    const res = await generate(caller, { header, claims: { currentCommunityId: c } });
    expect(outcome(res)).toBe('200');
    expect(await newInvitations(caller, c)).toEqual([{ invitation_code: res.body.data.code, invitee_id: null, invitation_accepted_at: null }]);
    expect(await stats(caller, c)).toEqual({ sent: 1, accepted: 0 });
  });

  it.each([
    ['absent header, no hint', undefined, undefined],
    ['empty header, no hint', '', undefined],
    ['absent header, malformed hint', undefined, 'not-a-uuid'],
  ])('%s is 400 VALIDATION_ERROR with no write', async (_label, header, hint) => {
    const [caller] = await users(1);
    const c = await community();
    await addMember(c, caller);
    const before = await generationSnapshot(c, caller);
    const res = await generate(caller, { header, claims: hint === undefined ? {} : { currentCommunityId: hint } });
    expect(outcome(res)).toBe('400 VALIDATION_ERROR');
    expect(await generationSnapshot(c, caller)).toEqual(before);
  });

  it('a non-empty malformed, interior-whitespace or duplicated X-Community-ID is 400 even with a valid hint', async () => {
    const [caller] = await users(1);
    const c = await community();
    await addMember(c, caller);
    const before = await generationSnapshot(c, caller);
    const interior = `${c.slice(0, 8)} ${c.slice(9)}`;
    for (const header of ['not-a-uuid', interior]) {
      expect(outcome(await generate(caller, { header, claims: { currentCommunityId: c } }))).toBe('400 VALIDATION_ERROR');
    }
    // Two header lines: Node's HTTP parser joins custom duplicates with ", " into ONE string (not an array).
    const duplicated = await request(app).post('/invitations/generate')
      .auth(tokenFor(caller, { currentCommunityId: c }), { type: 'bearer' })
      .set('X-Community-ID', [c, c] as unknown as string)
      .send({});
    expect(outcome(duplicated)).toBe('400 VALIDATION_ERROR');
    expect(await generationSnapshot(c, caller)).toEqual(before);
  });
});

describe('Sprint 147 POST /invitations/generate — live locked authority (real routes and DB)', () => {
  it.each([
    ['member', 'public'],
    ['moderator', 'private'],
    ['admin', 'public'],
    [null, 'private'],
  ] as const)('an active %p in a %s community gets 200, one stored code and one sent increment; no member change', async (role, access) => {
    const [caller] = await users(1);
    const c = await community({ access });
    await addMember(c, caller, 'active', role);
    const before = await generationSnapshot(c, caller);
    const res = await generate(caller, { header: c });
    expect(outcome(res)).toBe('200');
    expect(res.body.data).toMatchObject({ code: expect.any(String), expires_at: null });
    expect(await newInvitations(caller, c)).toEqual([{ invitation_code: res.body.data.code, invitee_id: null, invitation_accepted_at: null }]);
    expect(await stats(caller, c)).toEqual({ sent: 1, accepted: 0 });
    const after = await generationSnapshot(c, caller);
    expect({ members: after.members, community: after.community }).toEqual({ members: before.members, community: before.community });
  });

  it('a full community still generates, reserving no place and changing no count', async () => {
    const [caller, other] = await users(2);
    const c = await community({ max: 2 });
    await addMember(c, caller);
    await addMember(c, other);
    const before = await generationSnapshot(c, caller);
    expect(outcome(await generate(caller, { header: c }))).toBe('200');
    expect((await generationSnapshot(c, caller)).community).toEqual(before.community);
  });

  it.each([
    ['an outsider with a forged admin claim and hint', async (c: string, caller: string) => {
      void c; void caller; // no membership at all
    }, (c: string) => ({ claims: { currentCommunityId: c, communities: [{ id: c, name: 'Forged', role: 'admin' }] } })],
    ['a member of a different community only', async (_c: string, caller: string) => {
      const elsewhere = await community();
      await addMember(elsewhere, caller, 'active', 'admin');
    }, (c: string) => ({ header: c })],
  ])('%s is 403 with no write', async (_label, setup, opts) => {
    const [caller] = await users(1);
    const c = await community();
    await setup(c, caller);
    const before = await generationSnapshot(c, caller);
    expect(outcome(await generate(caller, opts(c)))).toBe('403 FORBIDDEN');
    expect(await generationSnapshot(c, caller)).toEqual(before);
  });

  it.each(['pending', 'left', 'inactive', null, 'invited'])('a %p (stale claim) member row is 403 with no write', async (status) => {
    const [caller] = await users(1);
    const c = await community();
    await addMember(c, caller, status, 'admin');
    const before = await generationSnapshot(c, caller);
    const res = await generate(caller, { header: c, claims: { communities: [{ id: c, name: 'Stale', role: 'admin' }] } });
    expect(outcome(res)).toBe('403 FORBIDDEN');
    expect(await generationSnapshot(c, caller)).toEqual(before);
  });

  it('an unknown community is 403, and a deleted caller is 403 (no missing-user 404)', async () => {
    const [caller, deleted] = await users(2);
    expect(outcome(await generate(caller, { header: randomUUID() }))).toBe('403 FORBIDDEN');
    const c = await community();
    await addMember(c, deleted);
    await pool.query(`DELETE FROM auth.users WHERE id = $1`, [deleted]); // membership cascades away
    expect(outcome(await generate(deleted, { header: c }))).toBe('403 FORBIDDEN');
    expect(await newInvitations(deleted, c)).toEqual([]);
  });

  it('two concurrent generations by one caller store two distinct codes and a sent delta of 2', async () => {
    const [caller] = await users(1);
    const c = await community();
    await addMember(c, caller);
    const [r1, r2] = await Promise.all([generate(caller, { header: c }), generate(caller, { header: c })]);
    expect([outcome(r1), outcome(r2)]).toEqual(['200', '200']);
    expect(r1.body.data.code).not.toBe(r2.body.data.code);
    expect((await newInvitations(caller, c)).map((i) => i.invitation_code).sort())
      .toEqual([r1.body.data.code, r2.body.data.code].sort());
    expect(await stats(caller, c)).toEqual({ sent: 2, accepted: 0 });
  });
});

describe('Sprint 147 POST /invitations/generate — removal in both orders (observed row locks)', () => {
  it('a removal holding the caller\'s row first wins: generation waits, then finds no active row and is refused', async () => {
    const [caller] = await users(1);
    const c = await community();
    await addMember(c, caller);
    const removal = await pool.connect();
    let pending: Promise<request.Response> | undefined;
    try {
      await removal.query('BEGIN');
      await removal.query(`UPDATE communities.members SET status = 'inactive' WHERE community_id = $1 AND user_id = $2`, [c, caller]);
      pending = Promise.resolve().then(() => generate(caller, { header: c }));
      pending.catch(() => undefined);
      // Generation's own lock statement is the only one with an active-status predicate under FOR SHARE.
      await waitFor(async () => (await lockWaiters(`%communities.members%status = 'active'%FOR SHARE%`)) === 1,
        'generation to wait on the member row');
      await removal.query('COMMIT');
    } finally {
      removal.release(await removal.query('ROLLBACK').then(() => undefined, (e: Error) => e));
      await pending?.catch(() => undefined);
    }
    expect(outcome(await pending!)).toBe('403 FORBIDDEN');
    expect(await newInvitations(caller, c)).toEqual([]);
    expect(await stats(caller, c)).toEqual({ sent: 0, accepted: 0 });
  });

  it('a generation holding the share lock first wins: the removal waits until the invitation commits', async () => {
    const [caller] = await users(1);
    const c = await community();
    await addMember(c, caller);
    const GATE_NS = 1470148;
    const gateKey = Math.floor(Math.random() * 2 ** 30) + 1;
    await withTestTrigger('auth.user_invitations',
      () => `IF NEW.inviter_id = '${caller}' THEN PERFORM pg_advisory_xact_lock(${GATE_NS}, ${gateKey}); END IF;`,
      async () => {
        const gate = await pool.connect();
        const removal = await pool.connect();
        let generation: Promise<request.Response> | undefined;
        let removed: Promise<unknown> | undefined;
        let removalDone = false;
        let removalDoneAtRelease: boolean | undefined;
        let gateHeld = false;
        try {
          await gate.query('SELECT pg_advisory_lock($1, $2)', [GATE_NS, gateKey]);
          gateHeld = true;
          generation = Promise.resolve().then(() => generate(caller, { header: c }));
          generation.catch(() => undefined);
          // Parked at its invitation INSERT, i.e. after the member-row FOR SHARE lock.
          await waitFor(async () => (await pool.query(`SELECT count(*)::int AS n FROM pg_locks WHERE locktype = 'advisory'
            AND NOT granted AND classid::bigint = $1 AND objid::bigint = $2`, [GATE_NS, gateKey])).rows[0].n === 1, 'generation to park');
          await removal.query('BEGIN');
          removed = removal.query(`UPDATE communities.members /* s147-removal */ SET status = 'inactive'
            WHERE community_id = $1 AND user_id = $2`, [c, caller]);
          removed.then(() => { removalDone = true; }, () => { removalDone = true; });
          await waitFor(async () => (await lockWaiters('%s147-removal%')) === 1, 'the removal to wait on the share lock');
          removalDoneAtRelease = removalDone;
          await gate.query('SELECT pg_advisory_unlock($1, $2)', [GATE_NS, gateKey]);
          gateHeld = false;
          expect(outcome(await generation)).toBe('200');
          await removed;
          await removal.query('COMMIT');
        } finally {
          // The gate first: a parked generation, and the removal queued behind its share lock, finish only once the
          // gate's session lock is gone. Unlock it, or destroy the client (ending its session) if that fails. Only
          // then settle both requests, and roll the removal back last: its ROLLBACK queues behind its own UPDATE.
          const unlockError = gateHeld
            ? await gate.query('SELECT pg_advisory_unlock($1, $2)', [GATE_NS, gateKey]).then(() => undefined, (e: Error) => e)
            : undefined;
          gate.release(unlockError);
          await generation?.catch(() => undefined);
          await removed?.catch(() => undefined);
          removal.release(await removal.query('ROLLBACK').then(() => undefined, (e: Error) => e));
        }
        // The removal was still blocked on generation's share lock when the invitation was released to commit.
        expect(removalDoneAtRelease).toBe(false);
        expect(await newInvitations(caller, c)).toHaveLength(1);
        expect(await memberRow(c, caller)).toEqual({ status: 'inactive', role: 'member' });
      });
  });
});

describe('Sprint 147 POST /invitations/generate — forced faults roll back (test-only scoped triggers)', () => {
  it('a stats write failure rolls the invitation back, keeps prior state exact, answers an opaque 500 and logs the cause', async () => {
    const [caller] = await users(1);
    const c = await community();
    await addMember(c, caller);
    await pool.query(`INSERT INTO auth.inviter_stats (user_id, community_id, total_invitations_sent) VALUES ($1, $2, 4)`, [caller, c]);
    const before = await generationSnapshot(c, caller);
    const errorSpy = jest.spyOn(socialGraphLogger, 'error');
    try {
      const res = await withTestTrigger('auth.inviter_stats',
        () => `IF NEW.user_id = '${caller}' THEN RAISE EXCEPTION 'S147 forced stats failure'; END IF;`,
        () => generate(caller, { header: c }));
      expect(outcome(res)).toBe('500 INTERNAL_ERROR');
      expect(JSON.stringify(res.body)).not.toContain('S147 forced stats failure');
      expect(errorSpy).toHaveBeenCalledWith('Error generating invitation code',
        expect.objectContaining({ message: expect.stringContaining('S147 forced stats failure') }),
        { route: 'POST /invitations/generate', userId: caller, communityId: c });
    } finally {
      errorSpy.mockRestore();
    }
    expect(await generationSnapshot(c, caller)).toEqual(before);
  });

  it.each([
    ['one forced collision, then success: one new code, one sent increment, the colliding row untouched', 1, '200'],
    ['three forced collisions exhaust the attempts: 503 ADMISSION_RETRY, nothing written', 3, '503 ADMISSION_RETRY'],
  ])('%s', async (_label, collisions, expected) => {
    const [caller, other] = await users(2);
    const c = await community();
    await addMember(c, caller);
    const taken = newCode();
    await pool.query(`INSERT INTO auth.user_invitations (inviter_id, community_id, invitation_code, invitation_method)
      VALUES ($1, $2, $3, 'link')`, [other, c, taken]);
    const takenBefore = (await pool.query(`SELECT * FROM auth.user_invitations WHERE invitation_code = $1`, [taken])).rows;
    const before = await generationSnapshot(c, caller);

    const res = await withTestTrigger('auth.user_invitations', (schema) => `
      IF NEW.inviter_id = '${caller}' THEN
        UPDATE ${schema}.hits SET n = n + 1;
        IF (SELECT n FROM ${schema}.hits) <= ${collisions} THEN NEW.invitation_code := '${taken}'; END IF;
      END IF;`, () => generate(caller, { header: c }));

    expect(outcome(res)).toBe(expected);
    expect((await pool.query(`SELECT * FROM auth.user_invitations WHERE invitation_code = $1`, [taken])).rows).toEqual(takenBefore);
    if (expected === '200') {
      expect(res.body.data.code).not.toBe(taken);
      expect(await newInvitations(caller, c)).toEqual([{ invitation_code: res.body.data.code, invitee_id: null, invitation_accepted_at: null }]);
      expect(await stats(caller, c)).toEqual({ sent: 1, accepted: 0 });
    } else {
      expect(await generationSnapshot(c, caller)).toEqual(before);
    }
  });
});

describe('Sprint 147 POST /communities/:communityId/members — retired (real auth and DB)', () => {
  const mockPublish = publishEvent as unknown as jest.Mock;

  it.each([
    ['an active admin', 'admin'],
    ['an outsider', null],
  ] as const)('%s gets 410 MEMBER_DIRECT_ADD_RETIRED and nothing changes', async (_label, callerRole) => {
    const [caller, target, inviter] = await users(3);
    const c = await community();
    if (callerRole) await addMember(c, caller, 'active', callerRole);
    await addMember(c, inviter);
    await pool.query(`INSERT INTO auth.user_invitations (inviter_id, community_id, invitation_code, invitation_method)
      VALUES ($1, $2, $3, 'link')`, [inviter, c, newCode()]);
    const snapshot = async () => ({
      members: (await pool.query(`SELECT user_id, role, status, joined_at FROM communities.members WHERE community_id = $1 ORDER BY user_id`, [c])).rows,
      community: (await pool.query(`SELECT current_members, xmin::text AS xmin FROM communities.communities WHERE id = $1`, [c])).rows[0],
      invitations: (await pool.query(`SELECT * FROM auth.user_invitations WHERE community_id = $1 ORDER BY invitation_code`, [c])).rows,
      stats: (await pool.query(`SELECT * FROM auth.inviter_stats WHERE community_id = $1 ORDER BY user_id`, [c])).rows,
      attribution: (await pool.query(`SELECT invited_by, invitation_accepted_at FROM auth.users WHERE id = $1`, [target])).rows[0],
    });
    const before = await snapshot();
    mockPublish.mockClear();

    const res = await request(app).post(`/communities/${c}/members`)
      .auth(tokenFor(caller), { type: 'bearer' })
      .send({ user_id: target, role: 'admin', invited_by: inviter });

    expect(outcome(res)).toBe('410 MEMBER_DIRECT_ADD_RETIRED');
    expect(res.body.message).toBe('Direct member addition is retired. Ask the person to join or accept an invitation.');
    expect(await snapshot()).toEqual(before);
    expect(mockPublish).not.toHaveBeenCalled();
  });
});
