/** Real PostgreSQL function/CHECK/rollback proof. Every DDL case stays on one client and outer-rolls back.
 * Real apply-migrations.sh/ledger rehearsal is host-only evidence; never launch it against CI's shared DB.
 */
import { Pool, type PoolClient } from 'pg';
import { randomUUID } from 'crypto';
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';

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
afterAll(async () => pool.end());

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
