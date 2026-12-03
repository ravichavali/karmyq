/** Real PostgreSQL function/CHECK/rollback proof. Every DDL case stays on one client and outer-rolls back.
 * Real apply-migrations.sh/ledger rehearsal is host-only evidence; never launch it against CI's shared DB.
 */
import { Pool, type PoolClient } from 'pg';
import { randomUUID } from 'crypto';
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import request from 'supertest';
import jwt from 'jsonwebtoken';
// Keep real JWT, routing, SQL and triggers; queue delivery is outside this proof.
jest.mock('../../services/social-graph-service/src/events/subscriber', () => ({ initEventSubscriber: jest.fn() }));
// Unrelated path-search router has pre-existing strict-null diagnostics in the root ts-jest config.
// Its behavior is not exercised here; the actual index preview/admission wiring remains loaded.
jest.mock('../../services/social-graph-service/src/routes/paths', () => ({ __esModule: true, default: require('express').Router() }));
jest.mock('../../services/social-graph-service/src/routes/trustCard', () => ({ __esModule: true, default: require('express').Router() }));
jest.mock('../../services/social-graph-service/src/routes/trustGraph', () => ({ __esModule: true, default: require('express').Router() }));
jest.mock('../../services/social-graph-service/src/routes/network', () => ({ __esModule: true, default: require('express').Router() }));
jest.mock('../../services/social-graph-service/src/routes/trustDecayConfig', () => ({ __esModule: true, default: require('express').Router() }));
jest.mock('../../services/social-graph-service/src/routes/internalRelationshipContext', () => ({ __esModule: true, default: require('express').Router() }));
process.env.RATE_LIMIT_DISABLED = 'true';
const app = require('../../services/social-graph-service/src/index').default;
const socialPool = require('../../services/social-graph-service/src/config/database').pool as Pool;

const migrationPath = join(__dirname, '../../infrastructure/postgres/migrations/20261202-invitation-code-hardening.sql');
const migration = () => {
  expect(existsSync(migrationPath)).toBe(true);
  return readFileSync(migrationPath, 'utf8');
};
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
let db: PoolClient;
let inviter: string;
let community: string;
beforeAll(async () => {
  const row = (await pool.query(`SELECT current_database() AS db, current_user AS role, rolsuper, rolbypassrls
    FROM pg_roles WHERE rolname=current_user`)).rows[0];
  expect(['karmyq_test', 'karmyq_s148_test']).toContain(row.db);
  console.info('Sprint 148 isolated DB role evidence', row); // RLS is not credited with isolation.
});
afterAll(async () => { await socialPool.end(); await pool.end(); });

describe('atomic catalog migration', () => {
beforeEach(async () => {
  db = await pool.connect(); await db.query('BEGIN');
  inviter = randomUUID(); community = randomUUID();
  await db.query(`INSERT INTO auth.users (id,email,name,password_hash) VALUES ($1,$2,'李明','fixture-only')`,
    [inviter, `${inviter}@s148.test.invalid`]);
  await db.query(`INSERT INTO communities.communities (id,name,creator_id) VALUES ($1,'S148 isolated fixture',$2)`, [community, inviter]);
  await db.query(`INSERT INTO auth.user_invitations (inviter_id,community_id,invitation_code)
    VALUES ($1,$2,'KARMYQ-LEGACY-2026-Z9QX')`, [inviter, community]);
});
afterEach(async () => { if (db) { try { await db.query('ROLLBACK'); } finally { db.release(); } } });

async function generated(name: string | null) {
  return (await db.query(`SELECT auth.generate_invitation_code($1,2026) AS code`, [name])).rows[0].code as string;
}
async function snapshot() {
  return {
    routines: (await db.query(`SELECT p.oid::text,p.proargnames,p.proacl::text,p.proowner::text,pg_get_functiondef(p.oid) AS body
      FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
      WHERE n.nspname='auth' AND p.proname='generate_invitation_code' ORDER BY p.oid`)).rows,
    checks: (await db.query(`SELECT conname,convalidated,pg_get_constraintdef(oid) AS definition
      FROM pg_constraint WHERE conrelid='auth.user_invitations'::regclass ORDER BY conname`)).rows,
    rows: (await db.query(`SELECT * FROM auth.user_invitations WHERE community_id=$1 ORDER BY id`, [community])).rows,
    stats: (await db.query(`SELECT * FROM auth.inviter_stats WHERE community_id=$1 ORDER BY user_id`, [community])).rows,
  };
}
async function expectGuard(reason: string) {
  const before = await snapshot(); await db.query('SAVEPOINT before_migration');
  await expect(db.query(migration())).rejects.toMatchObject({ message: `S148_INVITATION_GUARD:${reason}` });
  await db.query('ROLLBACK TO SAVEPOINT before_migration');
  expect(await snapshot()).toEqual(before);
}

it.each([
  ['Mike Chen', 'MIKECHEN'], ['José', 'JOS'], ['李明', 'MEMBER'], ['😀', 'MEMBER'], ['', 'MEMBER'], [null, 'MEMBER'],
])('generates an exact safe segment and full random UUID suffix for %j', async (name, segment) => {
  const code = await generated(name);
  expect(code).toMatch(new RegExp(`^KARMYQ-${segment}-2026-[A-F0-9]{32}$`));
  const suffix = code.split('-')[3]; expect(suffix[12]).toBe('4'); expect(suffix[16]).toMatch(/[89AB]/);
});
it('accepts the legacy alphanumeric branch and the new long-hex branch', async () => {
  const code = 'KARMYQ-MEMBER-2026-00000000000040008000000000000001';
  await db.query(`INSERT INTO auth.user_invitations (inviter_id,community_id,invitation_code) VALUES ($1,$2,$3)`, [inviter, community, code]);
  const rows = (await db.query(`SELECT invitation_code FROM auth.user_invitations WHERE community_id=$1 ORDER BY invitation_code`, [community])).rows;
  expect(rows.map(row => row.invitation_code)).toEqual(['KARMYQ-LEGACY-2026-Z9QX', code]);
});
it.each(['KARMYQ--2026-Z9QX', 'KARMYQ-MEMBER-2026-ABCDE', 'KARMYQ-MEMBER-2026-ZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZ'])(
  'rejects malformed code %s through the actual CHECK', async code => {
    await db.query('SAVEPOINT bad_code');
    await expect(db.query(`INSERT INTO auth.user_invitations (inviter_id,community_id,invitation_code)
      VALUES ($1,$2,$3)`, [inviter, community, code])).rejects.toMatchObject({ code: '23514', constraint: 'invitation_code_format' });
    await db.query('ROLLBACK TO SAVEPOINT bad_code');
  });
it('replays the migration twice without changing issued rows or schema definitions', async () => {
  const before = await snapshot(); await db.query(migration()); const first = await snapshot();
  expect(first.rows).toEqual(before.rows); expect(first.stats).toEqual(before.stats);
  await db.query(migration()); const second = await snapshot();
  // DROP/CREATE changes the routine OID; definition, ownership/ACL and issued rows must stay equal.
  expect(second.routines.map(({ oid: _oid, ...rest }) => rest)).toEqual(first.routines.map(({ oid: _oid, ...rest }) => rest));
  expect(second.checks).toEqual(first.checks); expect(second.rows).toEqual(first.rows); expect(second.stats).toEqual(first.stats);
});
it('replaces stale parameter names without renaming them through CREATE OR REPLACE', async () => {
  await db.query(`DROP FUNCTION auth.generate_invitation_code(text,integer)`);
  await db.query(`CREATE FUNCTION auth.generate_invitation_code(user_name text, year integer DEFAULT 2026)
    RETURNS text LANGUAGE sql AS $$ SELECT 'KARMYQ-STALE-2026-Z9QX'::text $$`);
  const before = (await snapshot()).rows; await db.query(migration());
  expect(await generated('李明')).toMatch(/^KARMYQ-MEMBER-2026-[A-F0-9]{32}$/);
  expect((await snapshot()).rows).toEqual(before);
});
it('fails closed and rolls back a renamed legacy CHECK', async () => {
  await db.query(`ALTER TABLE auth.user_invitations RENAME CONSTRAINT invitation_code_format TO s148_old_code_guard`);
  await expectGuard('E_CHECK_COUNT');
});
it('fails closed and rolls back an additional code CHECK', async () => {
  await db.query(`ALTER TABLE auth.user_invitations ADD CONSTRAINT s148_extra_code_guard CHECK (length(invitation_code)>0)`);
  await expectGuard('E_CHECK_COUNT');
});
it('fails closed and rolls back an unexpected same-name overload', async () => {
  await db.query(`CREATE FUNCTION auth.generate_invitation_code(integer) RETURNS text LANGUAGE sql AS $$ SELECT 'extra'::text $$`);
  await expectGuard('E_ROUTINE_COUNT');
});
it('preserves custom ACL by refusing to discard it', async () => {
  await db.query(`REVOKE EXECUTE ON FUNCTION auth.generate_invitation_code(text,integer) FROM PUBLIC`);
  await expectGuard('E_ACL');
});
it('refuses changed creator defaults that would silently alter the recreated function ACL', async () => {
  await db.query(`ALTER DEFAULT PRIVILEGES REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC`);
  await expectGuard('E_ACL');
});
it('refuses a different function owner and restores all case state', async () => {
  const role = `s148_owner_${randomUUID().replace(/-/g, '')}`;
  await db.query(`CREATE ROLE ${role}`);
  await db.query(`ALTER FUNCTION auth.generate_invitation_code(text,integer) OWNER TO ${role}`);
  await expectGuard('E_OWNER');
});
it('converts native dependency errors to a fixed message the CI filter retains', async () => {
  await db.query(`CREATE TEMP VIEW s148_dependency AS SELECT auth.generate_invitation_code('Dependent',2026) AS code`);
  await expectGuard('E_DDL');
});
it('fails the row preflight without repairing or deleting the bad row', async () => {
  await db.query(`ALTER TABLE auth.user_invitations DROP CONSTRAINT invitation_code_format`);
  await db.query(`UPDATE auth.user_invitations SET invitation_code='BROKEN' WHERE community_id=$1`, [community]);
  await expectGuard('E_ROWS');
});
});

describe('generated and preserved links across actual routes', () => {
  let sender: string, target: string, c: string;
  const token = (userId: string) => jwt.sign({ userId, communities: [] }, process.env.JWT_SECRET!);
  const accept = (code: string) => request(app).post('/invitations/accept')
    .auth(token(target), { type: 'bearer' }).send({ invitation_code: `\u00a0 ${code}\t` });
  beforeEach(async () => {
    [sender, target, c] = [randomUUID(), randomUUID(), randomUUID()];
    await pool.query(`INSERT INTO auth.users(id,email,name,password_hash)
      VALUES ($1::uuid,$1::text||'@s148.invalid','李明','unused'),($2::uuid,$2::text||'@s148.invalid','Target','unused')`, [sender, target]);
    await pool.query(`INSERT INTO communities.communities(id,name,creator_id) VALUES ($1,'S148 roundtrip',$2)`, [c, sender]);
    // NULL role is still an active inviter, just as the operation's live eligibility contract permits.
    await pool.query(`INSERT INTO communities.members(community_id,user_id,status,role) VALUES ($1,$2,'active',NULL)`, [c, sender]);
  });
  afterEach(async () => {
    await pool.query(`DELETE FROM auth.user_invitations WHERE community_id=$1`, [c]);
    await pool.query(`DELETE FROM communities.communities WHERE id=$1`, [c]);
    await pool.query(`DELETE FROM auth.users WHERE id=ANY($1::uuid[])`, [[sender, target]]);
  });
  async function state() {
    return {
      members: (await pool.query(`SELECT * FROM communities.members WHERE community_id=$1 ORDER BY user_id`, [c])).rows,
      community: (await pool.query(`SELECT current_members,xmin::text FROM communities.communities WHERE id=$1`, [c])).rows,
      invitations: (await pool.query(`SELECT * FROM auth.user_invitations WHERE community_id=$1 ORDER BY id`, [c])).rows,
      attribution: (await pool.query(`SELECT invited_by,invitation_accepted_at FROM auth.users WHERE id=$1`, [target])).rows,
      stats: (await pool.query(`SELECT * FROM auth.inviter_stats WHERE community_id=$1 ORDER BY user_id`, [c])).rows,
    };
  }
  async function issue(legacy: boolean) {
    if (legacy) {
      const code = `KARMYQ-LEGACY${sender.replace(/-/g, '').toUpperCase()}-2026-Z9QX`;
      await pool.query(`INSERT INTO auth.user_invitations(inviter_id,community_id,invitation_code) VALUES ($1,$2,$3)`, [sender, c, code]);
      await pool.query(`INSERT INTO auth.inviter_stats(user_id,community_id,total_invitations_sent) VALUES ($1,$2,1)`, [sender, c]);
      return code;
    }
    const generated = await request(app).post('/invitations/generate').auth(token(sender), { type: 'bearer' }).set('X-Community-ID', c).send({});
    expect(generated.status).toBe(200);
    const code = generated.body.data.code;
    expect(code).toMatch(/^KARMYQ-MEMBER-[0-9]{4}-[A-F0-9]{32}$/);
    return code as string;
  }
  it.each([false, true])('previews and accepts %s legacy, preserving counts, consumption, attribution and stats', async legacy => {
    const code = await issue(legacy);
    const preview = await request(app).get(`/invitations/validate/${encodeURIComponent(`\u00a0 ${code}\t`)}`);
    expect(preview.status).toBe(200);
    expect(preview.body.data).toEqual({ inviter_name: '李明', community_id: c, community_name: 'S148 roundtrip' });
    const response = await accept(code); expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ community_id: c, inviter_id: sender });
    const after = await state();
    expect(after.community[0].current_members).toBe(2);
    expect(after.members.filter(row => row.status === 'active')).toHaveLength(2);
    expect(after.invitations).toHaveLength(1);
    expect(after.invitations[0]).toMatchObject({ invitation_code: code, invitee_id: target });
    expect(after.invitations[0].invitation_accepted_at).toBeInstanceOf(Date);
    expect(after.attribution[0]).toMatchObject({ invited_by: sender, invitation_accepted_at: expect.any(Date) });
    expect(after.stats).toHaveLength(1);
    expect(after.stats[0]).toMatchObject({ total_invitations_sent: 1, total_invitations_accepted: 1 });
    expect((await accept(code)).body).toMatchObject({ success: false, error: 'INVITATION_UNAVAILABLE' });
    expect(await state()).toEqual(after);
  });
  it.each(['community', 'inviter'])('refuses %s ineligibility at preview/acceptance without any admission writes', async inactive => {
    const code = await issue(false);
    if (inactive === 'community') await pool.query(`UPDATE communities.communities SET status='archived' WHERE id=$1`, [c]);
    else await pool.query(`UPDATE communities.members SET status='inactive' WHERE community_id=$1 AND user_id=$2`, [c, sender]);
    const before = await state();
    const preview = await request(app).get(`/invitations/validate/${code}`);
    expect(preview.status).toBe(400); expect(preview.body.error).toBe('INVITATION_UNAVAILABLE');
    const response = await accept(code);
    expect(response.status).toBe(400); expect(response.body.error).toBe('INVITATION_UNAVAILABLE');
    expect(await state()).toEqual(before);
  });
});
