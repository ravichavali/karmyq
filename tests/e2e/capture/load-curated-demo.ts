/**
 * Sprint 161: load the fictional curated demo fixture into the capture job's database.
 *
 * The graph gallery (docs/design/sprint-161/graph-review.md) is captured from the same curated fixture the
 * demo uses (services/simulation-service/src/fixtures/curatedDemo), loaded through the guarded curated reset
 * itself, never a copy of it. It runs only in the e2e-tests.yml capture job, on a GitHub-hosted runner whose
 * full-stack Compose database exists for that job alone. Before it touches the database it checks:
 *   1. capture mode on a GitHub-hosted runner (KARMYQ_CAPTURE=1, GITHUB_ACTIONS=true,
 *      RUNNER_ENVIRONMENT=github-hosted), the same conditions provision_capture_db_marker checks;
 *   2. the target is exactly CAPTURE_DB_URL (scripts/lib/disposable-db-marker.sh) and holds the nonce that
 *      provision_capture_db_marker just wrote (tests/destructive/resetTarget.ts, one read-only SELECT);
 *   3. only then does it point DATABASE_URL at that target, drop DB_*, and import the reset modules, so no
 *      import-time pool can reach another database (docs/gotchas/reset-tests-require-disposable-db-marker.md).
 * The only argument is --anchor-days-ago <0..400>. 0 loads the fixture as of now; a larger value loads the
 * same facts that many days older, which is the gallery's fading variant (relationships decay with age).
 * The persona password is the job's own random KARMYQ_CAPTURE_PERSONA_PASSWORD and is never printed.
 */
import { Pool } from 'pg';
import { RESET_TEST_NONCE_ENV, RESET_TEST_URL_ENV, DB_OVERRIDE_ENV, validateResetTarget } from '../../destructive/resetTarget';

// Must equal CAPTURE_DB_URL in scripts/lib/disposable-db-marker.sh (pinned by
// tests/regression/sprint-161-capture-guard.test.ts).
export const CAPTURE_DB_URL = 'postgresql://karmyq_user:karmyq_password_dev@localhost:5432/karmyq_db';
export const PASSWORD_ENV = 'KARMYQ_CAPTURE_PERSONA_PASSWORD';
export const MAX_ANCHOR_DAYS = 400;

export function parseArgs(argv: readonly string[]): { anchorDaysAgo: number } {
  if (argv.length !== 2 || argv[0] !== '--anchor-days-ago' || !/^\d{1,3}$/.test(argv[1])) {
    throw new Error('Usage: load-curated-demo.ts --anchor-days-ago <0..400>');
  }
  const anchorDaysAgo = Number(argv[1]);
  if (anchorDaysAgo > MAX_ANCHOR_DAYS) throw new Error(`--anchor-days-ago must be at most ${MAX_ANCHOR_DAYS}`);
  return { anchorDaysAgo };
}

export function assertCaptureRunner(env: NodeJS.ProcessEnv): void {
  if (env.KARMYQ_CAPTURE !== '1' || env.GITHUB_ACTIONS !== 'true' || env.RUNNER_ENVIRONMENT !== 'github-hosted') {
    throw new Error('Refusing: the curated capture fixture loads only in the e2e-tests.yml capture job on a GitHub-hosted runner.');
  }
  if ((env[RESET_TEST_URL_ENV] ?? '').trim() !== CAPTURE_DB_URL) {
    throw new Error(`Refusing: ${RESET_TEST_URL_ENV} must be the capture job's own database.`);
  }
  if ((env[PASSWORD_ENV] ?? '').length < 16) {
    throw new Error(`Refusing: ${PASSWORD_ENV} must hold the job's random persona password (16+ characters).`);
  }
}

async function main(): Promise<void> {
  const { anchorDaysAgo } = parseArgs(process.argv.slice(2));
  assertCaptureRunner(process.env);
  const url = await validateResetTarget(process.env);
  const password = process.env[PASSWORD_ENV] as string;

  process.env.DATABASE_URL = url;
  for (const name of DB_OVERRIDE_ENV) delete process.env[name];
  delete process.env[RESET_TEST_NONCE_ENV];

  const { createResetDependencies, executeReset, DEMO_RESET_MARKER } = await import(
    '../../../services/simulation-service/src/fixtures/curatedDemo/resetCoordinator'
  );

  const pool = new Pool({ connectionString: url });
  try {
    const base = createResetDependencies({
      pool,
      databaseName: 'karmyq_db',
      databaseUrl: url,
      backupDir: '/tmp',
      runProcess: async () => { throw new Error('The capture loader runs no external process.'); },
      // Nothing to pause or disable: the capture job starts no simulator and serves no live demo.
      pauseMutation: async () => undefined,
      disableDemo: async () => undefined,
    });
    const anchor = new Date(Date.now() - anchorDaysAgo * 24 * 60 * 60 * 1000);
    const result = await executeReset({ apply: true, anchor }, {
      ...base,
      // The marker and the runner check above are this database's proof; the demo fingerprint and backup
      // guard a long-lived database and have nothing to protect on a job-scoped one.
      getFingerprint: async () => ({ environment: 'demo', database: 'karmyq_db', marker: DEMO_RESET_MARKER }),
      backup: async () => ({ verified: true, path: 'none: job-scoped capture database' }),
      readSecret: (name: string) => (name === 'DEMO_PERSONA_PASSWORD' ? password : undefined),
    });
    process.stdout.write(`${JSON.stringify({
      mode: result.mode,
      anchor: result.plan.anchor.toISOString(),
      anchorDaysAgo,
      counts: result.plan.counts,
    })}\n`);
  } finally {
    await pool.end();
  }
}

if (require.main === module) {
  main().catch((err: unknown) => {
    process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
    process.exit(1);
  });
}
