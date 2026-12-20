import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { PoolClient } from 'pg';
import { createPool } from '../fixtures';

/**
 * Sprint 158: the emergency radio policy migration on a disposable integration database.
 *
 * Every test runs inside BEGIN … ROLLBACK, so nothing persists. The migration has no top-level
 * transaction control (static contract in community-service), so running its text inside this
 * transaction does not commit it.
 */
const migration = readFileSync(
  path.resolve(__dirname, '../../infrastructure/postgres/migrations/20261219-emergency-radio-policy.sql'),
  'utf8',
);

const EMERGENCY_TABLES = [
  'emergency_policies',
  'emergency_admin_keys',
  'emergency_enrollment_requests',
  'emergency_enrollments',
  'emergency_gateways',
];

describe('Sprint 158 emergency policy migration on disposable PostgreSQL', () => {
  const pool = createPool();
  let client: PoolClient;

  beforeAll(async () => {
    client = await pool.connect();
    const { rows } = await client.query(
      'SELECT current_user, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user',
    );
    // Evidence only: the CI role bypasses RLS, so isolation here is proved by SQL predicates and keys.
    console.log('sprint-158 integration role', rows[0]);
  });
  afterAll(async () => {
    client?.release();
    await pool.end();
  });
  beforeEach(async () => { await client.query('BEGIN'); });
  afterEach(async () => { await client.query('ROLLBACK'); });

  const user = async () => {
    const id = randomUUID();
    await client.query('INSERT INTO auth.users(id, name, email, password_hash) VALUES ($1,$2,$3,$4)',
      [id, 'Sprint 158 fixture', `${id}@test.example`, 'not-a-login']);
    return id;
  };
  const community = async (creator: string) => {
    const id = randomUUID();
    await client.query('INSERT INTO communities.communities(id, name, description, creator_id) VALUES ($1,$2,$3,$4)',
      [id, `Sprint 158 ${id}`, 'Fixture', creator]);
    return id;
  };
  const member = async (communityId: string, userId: string, role = 'member') => {
    await client.query(`INSERT INTO communities.members(community_id, user_id, role, status)
      VALUES ($1,$2,$3,'active')`, [communityId, userId, role]);
  };
  const key = () => randomBytes(33);

  /** Catalog definitions of every emergency object, for a byte-level reapply comparison. */
  const snapshot = async () => {
    const { rows } = await client.query(`
      SELECT 'col' AS kind, table_name || '.' || column_name || ' ' || data_type || ' ' || is_nullable || ' ' ||
             coalesce(column_default, '') AS def
        FROM information_schema.columns WHERE table_schema = 'communities' AND table_name = ANY($1)
      UNION ALL
      SELECT 'con', conrelid::regclass::text || ' ' || conname || ' ' || pg_get_constraintdef(oid)
        FROM pg_constraint WHERE conrelid::regclass::text = ANY($2)
      UNION ALL
      SELECT 'idx', indexdef FROM pg_indexes WHERE schemaname = 'communities' AND tablename = ANY($1)
      UNION ALL
      SELECT 'trg', pg_get_triggerdef(oid) FROM pg_trigger WHERE tgname IN ('members_emergency_revoke', 'communities_emergency_revoke')
      UNION ALL
      SELECT 'fn', p.proname || ' ' || md5(p.prosrc) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'communities' AND p.proname LIKE 'emergency_revoke_%'
      ORDER BY 1, 2`, [EMERGENCY_TABLES, EMERGENCY_TABLES.map((t) => `communities.${t}`)]);
    return rows.map((r) => `${r.kind} ${r.def}`);
  };

  const dropMigrationObjects = async () => {
    await client.query(`
      DROP TRIGGER IF EXISTS members_emergency_revoke ON communities.members;
      DROP TRIGGER IF EXISTS communities_emergency_revoke ON communities.communities;
      DROP FUNCTION IF EXISTS communities.emergency_revoke_member();
      DROP FUNCTION IF EXISTS communities.emergency_revoke_community();
      DROP TABLE IF EXISTS communities.emergency_gateways, communities.emergency_enrollments,
        communities.emergency_enrollment_requests, communities.emergency_admin_keys,
        communities.emergency_policies CASCADE;`);
  };

  it('keeps a legacy community off and a second apply changes no object or row', async () => {
    const applied = await snapshot();
    expect(applied.length).toBeGreaterThan(0);

    // A community that predates the migration, with members.
    await dropMigrationObjects();
    const owner = await user();
    const legacy = await community(owner);
    await member(legacy, owner, 'admin');
    await member(legacy, await user());
    const before = await client.query(`SELECT c.*, (SELECT json_agg(m ORDER BY m.user_id) FROM communities.members m
      WHERE m.community_id = c.id) AS members FROM communities.communities c WHERE c.id = $1`, [legacy]);

    await client.query(migration);
    expect(await snapshot()).toEqual(applied);
    const policies = await client.query('SELECT count(*)::int AS n FROM communities.emergency_policies');
    expect(policies.rows[0].n).toBe(0);
    const after = await client.query(`SELECT c.*, (SELECT json_agg(m ORDER BY m.user_id) FROM communities.members m
      WHERE m.community_id = c.id) AS members FROM communities.communities c WHERE c.id = $1`, [legacy]);
    expect(after.rows).toEqual(before.rows);

    await client.query(migration);
    expect(await snapshot()).toEqual(applied);
  });

  it('defaults a new policy row to disabled and refuses a credential longer than 30 days', async () => {
    const owner = await user();
    const c = await community(owner);
    await client.query('INSERT INTO communities.emergency_policies(community_id) VALUES ($1)', [c]);
    const { rows } = await client.query('SELECT enabled, rotation_required, epoch FROM communities.emergency_policies WHERE community_id = $1', [c]);
    expect(rows[0]).toEqual({ enabled: false, rotation_required: false, epoch: 0 });
    await client.query('SAVEPOINT ttl');
    await expect(client.query('UPDATE communities.emergency_policies SET credential_ttl_days = 31 WHERE community_id = $1', [c]))
      .rejects.toThrow(/credential_ttl_days/);
    await client.query('ROLLBACK TO SAVEPOINT ttl');
  });

  /** Two live admins with distinct devices, one consenting member, and helpers to enroll. */
  const enrolledCommunity = async () => {
    const [adminA, adminB, memberUser] = [await user(), await user(), await user()];
    const c = await community(adminA);
    await member(c, adminA, 'admin');
    await member(c, adminB, 'admin');
    await member(c, memberUser);
    await client.query('INSERT INTO communities.emergency_policies(community_id, epoch) VALUES ($1, 1)', [c]);
    const adminKey = async (u: string, device = randomUUID()) => {
      const id = randomUUID();
      await client.query(`INSERT INTO communities.emergency_admin_keys(id, community_id, user_id, device_id,
        signing_public_key, possession_signature) VALUES ($1,$2,$3,$4,$5,$6)`, [id, c, u, device, key(), randomBytes(64)]);
      return id;
    };
    const keyA = await adminKey(adminA);
    await adminKey(adminB);
    const request = async (u: string, device: string, epoch: number) => {
      const id = randomUUID();
      await client.query(`INSERT INTO communities.emergency_enrollment_requests(id, community_id, user_id, device_id,
        epoch, signing_public_key, encryption_public_key, consented_at, member_consent_signature)
        VALUES ($1,$2,$3,$4,$5,$6,$7,now(),$8)`, [id, c, u, device, epoch, key(), key(), randomBytes(64)]);
      return id;
    };
    const enroll = (requestId: string, u: string, device: string, epoch: number) => client.query(`
      INSERT INTO communities.emergency_enrollments(id, request_id, community_id, user_id, device_id, epoch,
        signing_public_key, encryption_public_key, consented_at, member_consent_signature, approved_by_admin_key_id,
        encrypted_channel_key, signed_credential, credential_expires_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,now(),$9,$10,$11,$12, now() + interval '30 days')`,
    [randomUUID(), requestId, c, u, device, epoch, key(), key(), randomBytes(64), keyA, randomBytes(60), randomBytes(150)]);
    return { c, adminA, adminB, memberUser, adminKey, request, enroll };
  };

  it('stores pending consent and refuses an old-epoch request for a new-epoch enrollment', async () => {
    const { c, memberUser, request, enroll } = await enrolledCommunity();
    const device = randomUUID();
    const epoch1 = await request(memberUser, device, 1);
    const pending = await client.query('SELECT state FROM communities.emergency_enrollment_requests WHERE id = $1', [epoch1]);
    expect(pending.rows[0].state).toBe('pending');

    await client.query('SAVEPOINT stale');
    await expect(enroll(epoch1, memberUser, device, 2)).rejects.toThrow(/emergency_enrollments_request_same_epoch/);
    await client.query('ROLLBACK TO SAVEPOINT stale');

    await enroll(epoch1, memberUser, device, 1);
    const { rows } = await client.query('SELECT count(*)::int AS n FROM communities.emergency_enrollments WHERE community_id = $1', [c]);
    expect(rows[0].n).toBe(1);
  });

  it('keeps the revoked row when the same device rotates, and allows only one active row', async () => {
    const f = await enrolledCommunity();
    const d = randomUUID();
    const first = await f.request(f.memberUser, d, 1);
    await f.enroll(first, f.memberUser, d, 1);

    // One pending request per member and epoch.
    await client.query('SAVEPOINT pending');
    await expect(f.request(f.memberUser, d, 1)).rejects.toThrow(/emergency_request_pending_member/);
    await client.query('ROLLBACK TO SAVEPOINT pending');

    await client.query("UPDATE communities.emergency_enrollment_requests SET state = 'approved' WHERE id = $1", [first]);
    const replacement = await f.request(f.memberUser, d, 1);
    await client.query('SAVEPOINT dup');
    await expect(f.enroll(replacement, f.memberUser, d, 1)).rejects.toThrow(/emergency_enrollment_active_(member|device)/);
    await client.query('ROLLBACK TO SAVEPOINT dup');

    await client.query('UPDATE communities.emergency_enrollments SET revoked_at = now() WHERE community_id = $1', [f.c]);
    await f.enroll(replacement, f.memberUser, d, 1);
    const { rows } = await client.query(`SELECT count(*) FILTER (WHERE revoked_at IS NULL)::int AS active,
      count(*) FILTER (WHERE revoked_at IS NOT NULL)::int AS revoked
      FROM communities.emergency_enrollments WHERE community_id = $1 AND device_id = $2`, [f.c, d]);
    expect(rows[0]).toEqual({ active: 1, revoked: 1 });
  });

  it('refuses one device or one admin standing in for two recovery admins', async () => {
    const { c, adminA, adminB, adminKey } = await enrolledCommunity();
    const shared = (await client.query('SELECT device_id FROM communities.emergency_admin_keys WHERE community_id = $1 AND user_id = $2', [c, adminA])).rows[0].device_id;
    await client.query('SAVEPOINT device');
    await client.query('UPDATE communities.emergency_admin_keys SET revoked_at = now() WHERE community_id = $1 AND user_id = $2', [c, adminB]);
    await expect(adminKey(adminB, shared)).rejects.toThrow(/emergency_admin_active_device/);
    await client.query('ROLLBACK TO SAVEPOINT device');
    await client.query('SAVEPOINT same_user');
    await expect(adminKey(adminA)).rejects.toThrow(/emergency_admin_active_user/);
    await client.query('ROLLBACK TO SAVEPOINT same_user');
  });

  it('revokes keys and requires rotation when a member leaves or an admin is demoted, and never re-enrolls on rejoin', async () => {
    const { c, adminB, memberUser, request, enroll } = await enrolledCommunity();
    const device = randomUUID();
    await enroll(await request(memberUser, device, 1), memberUser, device, 1);
    const pendingOther = await user();
    await member(c, pendingOther);
    await request(pendingOther, randomUUID(), 1);

    await client.query("UPDATE communities.members SET status = 'left' WHERE community_id = $1 AND user_id = $2", [c, memberUser]);
    let state = await client.query(`SELECT p.rotation_required,
      (SELECT count(*)::int FROM communities.emergency_enrollments e WHERE e.community_id = $1 AND e.user_id = $2 AND e.revoked_at IS NULL) AS active
      FROM communities.emergency_policies p WHERE p.community_id = $1`, [c, memberUser]);
    expect(state.rows[0]).toEqual({ rotation_required: true, active: 0 });

    await client.query("UPDATE communities.members SET status = 'active' WHERE community_id = $1 AND user_id = $2", [c, memberUser]);
    state = await client.query('SELECT count(*)::int AS active FROM communities.emergency_enrollments WHERE community_id = $1 AND user_id = $2 AND revoked_at IS NULL', [c, memberUser]);
    expect(state.rows[0].active).toBe(0);

    // A member who held no key leaving does not force a rotation; their pending request is closed.
    await client.query('UPDATE communities.emergency_policies SET rotation_required = FALSE WHERE community_id = $1', [c]);
    await client.query("UPDATE communities.members SET status = 'removed' WHERE community_id = $1 AND user_id = $2", [c, pendingOther]);
    state = await client.query(`SELECT p.rotation_required, (SELECT state FROM communities.emergency_enrollment_requests r
      WHERE r.community_id = $1 AND r.user_id = $2) AS request FROM communities.emergency_policies p WHERE p.community_id = $1`, [c, pendingOther]);
    expect(state.rows[0]).toEqual({ rotation_required: false, request: 'superseded' });

    await client.query("UPDATE communities.members SET role = 'member' WHERE community_id = $1 AND user_id = $2", [c, adminB]);
    state = await client.query(`SELECT p.rotation_required, (SELECT count(*)::int FROM communities.emergency_admin_keys k
      WHERE k.community_id = $1 AND k.user_id = $2 AND k.revoked_at IS NULL) AS active,
      (SELECT count(*)::int FROM communities.emergency_admin_keys k WHERE k.community_id = $1 AND k.user_id = $2) AS kept
      FROM communities.emergency_policies p WHERE p.community_id = $1`, [c, adminB]);
    expect(state.rows[0]).toEqual({ rotation_required: true, active: 0, kept: 1 });
  });

  it('closes emergency mode when a community is archived, and isolates one community from another', async () => {
    const one = await enrolledCommunity();
    const two = await enrolledCommunity();
    await client.query('UPDATE communities.emergency_policies SET enabled = TRUE WHERE community_id = ANY($1)', [[one.c, two.c]]);
    await client.query("UPDATE communities.communities SET status = 'archived' WHERE id = $1", [one.c]);
    const { rows } = await client.query(`SELECT p.community_id = $1 AS archived, p.enabled, p.rotation_required,
      (SELECT count(*)::int FROM communities.emergency_admin_keys k WHERE k.community_id = p.community_id AND k.revoked_at IS NULL) AS active_admins
      FROM communities.emergency_policies p WHERE p.community_id = ANY($2) ORDER BY 1 DESC`, [one.c, [one.c, two.c]]);
    expect(rows).toEqual([
      { archived: true, enabled: false, rotation_required: true, active_admins: 0 },
      { archived: false, enabled: true, rotation_required: false, active_admins: 2 },
    ]);

    // A request from community two cannot back an enrollment in community one.
    const device = randomUUID();
    const foreign = await two.request(two.memberUser, device, 1);
    await client.query('SAVEPOINT other_community');
    await expect(one.enroll(foreign, two.memberUser, device, 1)).rejects.toThrow(/emergency_enrollments_request_same_epoch/);
    await client.query('ROLLBACK TO SAVEPOINT other_community');

    await client.query('DELETE FROM communities.communities WHERE id = $1', [two.c]);
    const left = await client.query(`SELECT (SELECT count(*) FROM communities.emergency_policies WHERE community_id = $1)
      + (SELECT count(*) FROM communities.emergency_admin_keys WHERE community_id = $1)
      + (SELECT count(*) FROM communities.emergency_enrollment_requests WHERE community_id = $1) AS n`, [two.c]);
    expect(Number(left.rows[0].n)).toBe(0);
  });
});
