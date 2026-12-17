/**
 * Sprint 156: the guard for the destructive Sprint 117 reset suite and the services' DB-WIP suites.
 *
 * Dependency-light on purpose (only `pg`): it runs from Jest `setupFiles`, before any service
 * import. The reset suite truncates every managed schema and the DB-WIP suites read and write
 * through service pools, so they run only against a database that was provisioned for them.
 * Two inputs, both explicit, neither derived from the generic dev config:
 *   KARMYQ_RESET_TEST_DATABASE_URL  the target
 *   KARMYQ_RESET_TEST_NONCE         proof it was provisioned: it must equal the single row of the
 *                                   runtime-only marker table, which scripts/lib/disposable-db-marker.sh
 *                                   creates through the disposable Compose Postgres service for
 *                                   scripts/run-destructive-reset-test.sh and scripts/run-db-wip-tests.sh
 * `DATABASE_URL` and `DB_*` are never read here. The check is one read-only SELECT; a missing
 * table, row or match, or any read error, throws. Nothing here creates the marker.
 */
import { Client } from 'pg';

export const RESET_TEST_URL_ENV = 'KARMYQ_RESET_TEST_DATABASE_URL';
export const RESET_TEST_NONCE_ENV = 'KARMYQ_RESET_TEST_NONCE';

/** Outside MANAGED_SCHEMAS, migrations, init.sql and TABLE_POLICY: created at run time only. */
export const MARKER_SCHEMA = 'karmyq_reset_test';
export const MARKER_TABLE = 'provisioning_marker';
export const MARKER_SELECT = `SELECT nonce FROM ${MARKER_SCHEMA}.${MARKER_TABLE}`;

/** The connection overrides a service pool would otherwise honour. */
export const DB_OVERRIDE_ENV = ['DB_HOST', 'DB_PORT', 'DB_NAME', 'DB_USER', 'DB_PASSWORD'] as const;

export interface ResetProofClient {
  connect(): Promise<unknown>;
  query(sql: string): Promise<{ rows: Array<{ nonce?: unknown }> }>;
  end(): Promise<unknown>;
}
type ResetProofClientFactory = (connectionString: string) => ResetProofClient;

const defaultFactory: ResetProofClientFactory = (connectionString) =>
  new Client({
    connectionString,
    options: '-c default_transaction_read_only=on',
    connectionTimeoutMillis: 10_000,
  });

export async function validateResetTarget(
  env: NodeJS.ProcessEnv,
  clientFactory: ResetProofClientFactory = defaultFactory,
): Promise<string> {
  const url = (env[RESET_TEST_URL_ENV] ?? '').trim();
  const nonce = (env[RESET_TEST_NONCE_ENV] ?? '').trim();
  if (!url || !nonce) {
    throw new Error(
      `This suite needs ${RESET_TEST_URL_ENV} and ${RESET_TEST_NONCE_ENV}; run it through its runner ` +
      '(`npm run test:destructive` in tests/, or `npm run test:db-wip` in a service), which provisions ' +
      'the disposable Compose database. DATABASE_URL and DB_* are never used as a target.',
    );
  }
  const client = clientFactory(url);
  try {
    await client.connect();
    let rows: Array<{ nonce?: unknown }>;
    try {
      rows = (await client.query(MARKER_SELECT)).rows;
    } catch (err) {
      const e = err as { code?: string; message?: string };
      throw new Error(
        e.code === '42P01'
          ? `Provisioning marker table ${MARKER_SCHEMA}.${MARKER_TABLE} is missing: this database was not provisioned for the destructive reset suite. Refusing to run.`
          : `Could not read the provisioning marker (${e.message ?? String(err)}). Refusing to run.`,
      );
    }
    if (rows.length !== 1) {
      throw new Error(`Provisioning marker must hold exactly one row, found ${rows.length}. Refusing to run.`);
    }
    if (rows[0].nonce !== nonce) {
      throw new Error('Provisioning marker does not match the supplied nonce: not the database this run provisioned. Refusing to run.');
    }
    return url;
  } finally {
    try { await client.end(); } catch { /* the validation outcome is already decided */ }
  }
}

/** Point every reachable pool at the validated URL: DATABASE_URL is output only, never a target source. */
export function applyResetTarget(validatedUrl: string, env: NodeJS.ProcessEnv): void {
  env.DATABASE_URL = validatedUrl;
  for (const name of DB_OVERRIDE_ENV) delete env[name];
}
