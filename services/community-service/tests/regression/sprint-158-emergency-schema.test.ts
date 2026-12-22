import { mkdtempSync, readFileSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join, resolve } from 'path';

/**
 * Sprint 158 Task 1 (promoted from tests/tdd/ once green): static contract for the emergency radio policy migration.
 *
 * Static only. The disposable-database proof (legacy communities stay off, a second apply changes
 * nothing, history survives rotation) lives in root
 * tests/integration/sprint-158-emergency-policy.integration.test.ts, because routine service Jest has
 * no database (gotcha root-integration-tests-are-type-checked-strictly-in-ci).
 */
const MIGRATION = resolve(
  __dirname,
  '../../../../infrastructure/postgres/migrations/20261219-emergency-radio-policy.sql',
);

/** A statement that writes rows ("AFTER UPDATE OF" in a trigger definition is not one). */
const ROW_WRITE = /\bUPDATE\s+[\w.]+\s+SET\b|\bINSERT\s+INTO\b|\bDELETE\s+FROM\b/i;

const stripComments = (sql: string): string => sql.replace(/--.*$/gm, '');

/** Remove every dollar-quoted body ($fn$ … $fn$, $migration$ … $migration$). */
const outsideDollarBodies = (sql: string): string => sql.replace(/\$(\w*)\$[\s\S]*?\$\1\$/g, ' ');

/** Contract checks, written as a function so each one can be proven to fail on a bad input. */
export function emergencyMigrationIssues(raw: string): string[] {
  const sql = stripComments(raw);
  const top = outsideDollarBodies(sql);
  const issues: string[] = [];

  // Both appliers: no top-level transaction control or lock (migration-appliers-disagree-on-transaction-wrapping).
  if (/\b(BEGIN|COMMIT|ROLLBACK|LOCK\s+TABLE)\b/i.test(top)) issues.push('top-level transaction control or lock');

  // Rerunnable: every created table and index is guarded.
  for (const m of sql.matchAll(/CREATE\s+(UNIQUE\s+)?(TABLE|INDEX)\s+(?!IF\s+NOT\s+EXISTS)(\S+)/gi)) {
    issues.push(`unguarded CREATE ${m[2].toUpperCase()} ${m[3]}`);
  }

  // No existing row is changed by the migration itself (trigger bodies are dollar-quoted, so excluded).
  if (ROW_WRITE.test(top)) issues.push('top-level data write');
  // The DO block may only install triggers; it must not write rows.
  const doBlocks = [...sql.matchAll(/\$migration\$([\s\S]*?)\$migration\$/g)].map((m) => m[1]).join('\n');
  if (ROW_WRITE.test(doBlocks)) issues.push('DO block writes rows');

  const table = (name: string): string | null => {
    const re = new RegExp(`CREATE\\s+TABLE\\s+IF\\s+NOT\\s+EXISTS\\s+communities\\.${name}\\s*\\(([\\s\\S]*?)\\n\\);`, 'i');
    return sql.match(re)?.[1] ?? null;
  };

  const policy = table('emergency_policies');
  if (!policy) issues.push('missing emergency_policies');
  else {
    if (!/\benabled\s+BOOLEAN\s+NOT\s+NULL\s+DEFAULT\s+FALSE\b/i.test(policy)) issues.push('policy not disabled by default');
    if (!/\brotation_required\s+BOOLEAN\s+NOT\s+NULL\s+DEFAULT\s+FALSE\b/i.test(policy)) issues.push('missing rotation_required');
    if (!/credential_ttl_days[\s\S]*BETWEEN\s+1\s+AND\s+30/i.test(policy)) issues.push('credential ttl not capped at 30 days');
    if (!/REFERENCES\s+communities\.communities\s*\(\s*id\s*\)\s+ON\s+DELETE\s+CASCADE/i.test(policy)) issues.push('policy lacks community cascade');
  }

  const requests = table('emergency_enrollment_requests');
  if (!requests) issues.push('missing pending consent storage (emergency_enrollment_requests)');
  else {
    for (const col of ['epoch', 'signing_public_key', 'encryption_public_key', 'member_consent_signature', 'consented_at']) {
      if (!new RegExp(`\\b${col}\\b[^,\\n]*NOT\\s+NULL`, 'i').test(requests)) issues.push(`request.${col} not required`);
    }
    if (!/DEFAULT\s+'pending'/i.test(requests)) issues.push('request does not start pending');
  }

  const historyTables = ['emergency_admin_keys', 'emergency_enrollments', 'emergency_gateways'];
  for (const name of historyTables) {
    const body = table(name);
    if (!body) { issues.push(`missing ${name}`); continue; }
    if (!/\brevoked_at\s+TIMESTAMPTZ\b(?![^,\n]*NOT\s+NULL)/i.test(body)) issues.push(`${name} cannot keep revoked history`);
    if (!/community_id[^,\n]*REFERENCES\s+communities\.communities\s*\(\s*id\s*\)\s+ON\s+DELETE\s+CASCADE/i.test(body)) {
      issues.push(`${name} lacks community cascade`);
    }
    // History-capable: no plain UNIQUE on the device that would forbid a second (revoked + active) row.
    if (/UNIQUE\s*\([^)]*device_id[^)]*\)/i.test(body)) issues.push(`${name} has a plain device unique that destroys history`);
  }

  // Active uniqueness only among unrevoked rows.
  const partial = (index: string, cols: RegExp) => {
    const re = new RegExp(`CREATE\\s+UNIQUE\\s+INDEX\\s+IF\\s+NOT\\s+EXISTS\\s+${index}\\s+ON\\s+communities\\.\\w+\\s*\\(([^)]*)\\)\\s*WHERE\\s+revoked_at\\s+IS\\s+NULL`, 'i');
    const m = sql.match(re);
    if (!m || !cols.test(m[1])) issues.push(`missing partial unique ${index}`);
  };
  partial('emergency_admin_active_user', /community_id\s*,\s*user_id/i);
  partial('emergency_admin_active_device', /community_id\s*,\s*device_id/i);
  partial('emergency_admin_active_key', /community_id\s*,\s*signing_public_key/i);
  partial('emergency_enrollment_active_member', /community_id\s*,\s*user_id\s*,\s*epoch/i);
  partial('emergency_enrollment_active_device', /community_id\s*,\s*device_id\s*,\s*epoch/i);
  partial('emergency_gateway_active_device', /community_id\s*,\s*gateway_device_id\s*,\s*epoch/i);

  // An enrollment must point at a request of the same community, user, device and epoch.
  const enrollments = table('emergency_enrollments') ?? '';
  if (!/FOREIGN\s+KEY\s*\(\s*request_id\s*,\s*community_id\s*,\s*user_id\s*,\s*device_id\s*,\s*epoch\s*\)/i.test(enrollments)) {
    issues.push('enrollment not bound to a same-epoch request');
  }

  const gateways = table('emergency_gateways') ?? '';
  for (const col of ['gateway_device_id', 'signing_public_key', 'encryption_public_key', 'local_link_fingerprint', 'signed_approval', 'encrypted_channel_key']) {
    if (!new RegExp(`\\b${col}\\b[^,\\n]*NOT\\s+NULL`, 'i').test(gateways)) issues.push(`gateway.${col} not required`);
  }

  // No server-readable secret columns.
  if (/\b(plaintext|private_key|channel_key)\s+BYTEA/i.test(sql.replace(/encrypted_channel_key/gi, ''))) {
    issues.push('server-readable secret column');
  }

  // Database backstop for membership and community lifecycle writers.
  if (!/CREATE\s+TRIGGER\s+members_emergency_revoke\b[\s\S]*?ON\s+communities\.members/i.test(sql)) issues.push('missing member backstop trigger');
  if (!/CREATE\s+TRIGGER\s+communities_emergency_revoke\b[\s\S]*?ON\s+communities\.communities/i.test(sql)) issues.push('missing community backstop trigger');

  return issues;
}

/**
 * `.sql` has no eol rule in .gitattributes, so a Windows checkout with autocrlf reads CRLF. The contract and
 * its mutations are written for LF; normalize once at the read (Sprint 159 Task 1a).
 */
const readMigration = (file: string = MIGRATION): string => readFileSync(file, 'utf8').replace(/\r\n/g, '\n');

const MUTATIONS: Array<[string, (s: string) => string]> = [
  ['an enabled default', (s: string) => s.replace(/enabled BOOLEAN NOT NULL DEFAULT FALSE/i, 'enabled BOOLEAN NOT NULL DEFAULT TRUE')],
  ['a top-level BEGIN', (s: string) => `BEGIN;\n${s}`],
  ['an unguarded table', (s: string) => s.replace(/CREATE TABLE IF NOT EXISTS communities\.emergency_gateways/i, 'CREATE TABLE communities.emergency_gateways')],
  ['a legacy-row update', (s: string) => `${s}\nUPDATE communities.communities SET status = 'active';`],
  ['dropped pending consent storage', (s: string) => s.replace(/emergency_enrollment_requests/g, 'emergency_requests_gone')],
  ['a plain device unique', (s: string) => s.replace(/(CREATE TABLE IF NOT EXISTS communities\.emergency_enrollments \()/i, '$1\n  UNIQUE (community_id, device_id),')],
  ['an active index that also covers revoked rows', (s: string) => s.replace(/(emergency_enrollment_active_device[\s\S]*?)WHERE revoked_at IS NULL/i, '$1')],
  ['a missing member backstop', (s: string) => s.replace(/CREATE TRIGGER members_emergency_revoke/i, 'CREATE TRIGGER members_other')],
  ['a plaintext channel key', (s: string) => s.replace(/encrypted_channel_key BYTEA NOT NULL,\n  signed_credential/i, 'channel_key BYTEA NOT NULL,\n  signed_credential')],
];

describe('Sprint 158 emergency radio policy migration (static contract)', () => {
  const read = () => readMigration();

  it('reads a CRLF checkout exactly as the LF one, so every mutation below still applies there', () => {
    const lf = read();
    const crlf = lf.replace(/\n/g, '\r\n');
    // Red without the normalization: at least one mutation cannot match a CRLF file and changes nothing.
    expect(MUTATIONS.filter(([, mutate]) => mutate(crlf) === crlf).map(([name]) => name)).not.toEqual([]);
    // The CRLF copy goes through the same reader the contract and mutations use (Codex PR round 1), so
    // removing the normalization from that reader turns this test red on an LF checkout too.
    const file = join(mkdtempSync(join(tmpdir(), 'karmyq-crlf-')), 'migration.sql');
    writeFileSync(file, crlf);
    const fromCrlf = readMigration(file);
    expect(fromCrlf).toBe(lf);
    expect(emergencyMigrationIssues(fromCrlf)).toEqual([]);
    for (const [name, mutate] of MUTATIONS) expect([name, mutate(fromCrlf) !== fromCrlf]).toEqual([name, true]);
  });

  it('meets every static contract', () => {
    expect(emergencyMigrationIssues(read())).toEqual([]);
  });

  it.each(MUTATIONS)('fails on %s', (_name, mutate) => {
    const original = read();
    const mutated = mutate(original);
    expect(mutated).not.toBe(original);
    expect(emergencyMigrationIssues(mutated).length).toBeGreaterThan(0);
  });
});
