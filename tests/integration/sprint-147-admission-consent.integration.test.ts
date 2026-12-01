/**
 * Sprint 147 — admission authority and consent against the REAL services and database (CI only).
 *
 * Fixture enrollment (BUG-107): with staff direct-add retired, `CommunityFactory.addMember` enrolls a test
 * user the way a person joins: the community admin generates a real invitation code, the target accepts it
 * with their own token, and only then is a moderator/admin role set through the staff PUT. Every step is
 * validated; a failure is reported as `false`, never as a member that does not exist. This changes fixture
 * provenance: an enrolled target now has an accepted invitation from the admin, `auth.users.invited_by`, and
 * the admin's sent/accepted statistics move. The cases below assert those effects.
 *
 * Runs through the running compose services (tests/docker-compose.test.yml), with real JWTs from
 * auth-service. Every prerequisite THROWS so a broken setup cannot pass as green.
 */
import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { Pool } from 'pg';
import { CommunityFactory, UserFactory, type TestCommunity, type TestUser } from '../fixtures';

const DATABASE_URL = process.env.DATABASE_URL || 'postgresql://karmyq_test:test_password@localhost:5433/karmyq_test';

function must<T>(value: T | null | undefined, what: string): T {
  if (value === null || value === undefined) throw new Error(`Sprint 147 setup failed: ${what}`);
  return value;
}

let pool: Pool;
const createdUsers: string[] = [];
const createdCommunities: string[] = [];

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

beforeAll(async () => {
  pool = new Pool({ connectionString: DATABASE_URL });
  await pool.query('SELECT 1'); // fail loudly, not skip, when the database is unreachable
});

afterAll(async () => {
  if (createdUsers.length) {
    await pool.query(`DELETE FROM auth.user_invitations WHERE inviter_id = ANY($1::uuid[]) OR invitee_id = ANY($1::uuid[])`, [createdUsers]);
    await pool.query(`DELETE FROM auth.inviter_stats WHERE user_id = ANY($1::uuid[])`, [createdUsers]);
  }
  if (createdCommunities.length) await pool.query(`DELETE FROM communities.communities WHERE id = ANY($1::uuid[])`, [createdCommunities]);
  if (createdUsers.length) await pool.query(`DELETE FROM auth.users WHERE id = ANY($1::uuid[])`, [createdUsers]);
  await pool?.end();
});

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

  it('reports failure when the role PUT is refused; the target stays an ordinary member', async () => {
    const admin = await newUser('s147-fx-admin');
    const community = await newCommunity(admin);
    const ordinary = await newUser('s147-fx-ordinary');
    expect(await CommunityFactory.addMember(community.id, ordinary, admin.token)).toBe(true);
    const target = await newUser('s147-fx-target');

    // An ordinary member may invite (D3) but may not grant a staff role.
    expect(await CommunityFactory.addMember(community.id, target, ordinary.token, 'moderator')).toBe(false);

    expect(await memberRow(community.id, target.id)).toEqual({ status: 'active', role: 'member' });
  });

  it('reports an already-active target as not enrolled and never changes its role', async () => {
    const admin = await newUser('s147-fx-admin');
    const community = await newCommunity(admin);

    // The creator is already the active admin; a re-enrollment as moderator must not demote them.
    expect(await CommunityFactory.addMember(community.id, admin, admin.token, 'moderator')).toBe(false);

    expect(await memberRow(community.id, admin.id)).toEqual({ status: 'active', role: 'admin' });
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
