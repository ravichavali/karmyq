/**
 * Sprint 156: the destructive Sprint 117 reset suite can never run by accident.
 *
 * The reset truncates every managed schema. It used to live in the routine `tdd/` tier and read
 * `DATABASE_URL` (which tests/setup.ts defaults to the DEVELOPER database), so a routine
 * verification run could wipe a developer's data. These gates prove, without a database:
 *  1. default Jest (direct, watch, coverage, the TDD pattern) never discovers `destructive/`;
 *  2. only the dedicated config selects it, and that run fails closed with no dedicated target;
 *  3. the guard reads the dedicated URL + nonce, checks the marker read-only, and writes nothing;
 *  4. after validation every reachable pool (including social-graph's import-time one) uses the
 *     validated URL even with an inherited dev configuration;
 *  5. the marker lives outside the managed schemas, migrations and init.sql;
 *  6. DB-dependent WIP suites live in `tests/db-wip/`, which no routine script discovers, and their
 *     explicit config runs the same guard first, so an unprovisioned target is refused there too.
 * The positive proof (real reset assertions against the marked database) is CI's disposable Postgres.
 *
 * Every spawned Jest run points DATABASE_URL and DB_* at an unreachable address so a bug in the
 * isolation cannot reach a real database.
 */
import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

import { JEST_BIN, ROOT, TEST_FILE_RE, posixShell, scratchDirs } from './helpers/workspaces';
import {
  MARKER_SCHEMA,
  MARKER_TABLE,
  RESET_TEST_NONCE_ENV,
  RESET_TEST_URL_ENV,
  applyResetTarget,
  validateResetTarget,
  type ResetProofClient,
} from '../destructive/resetTarget';
import { MANAGED_SCHEMAS, TABLE_POLICY } from '../../services/simulation-service/src/fixtures/curatedDemo/tablePolicy';

const TESTS_DIR = path.resolve(__dirname, '..');
const REPO = ROOT;
const RESET_REL = 'destructive/sprint-117-demo-reset.integration.test.ts';
const UNREACHABLE = 'postgresql://nobody:nothing@127.0.0.1:1/unreachable';
const DEV_URL = 'postgresql://karmyq_user:karmyq_password_dev@localhost:5432/karmyq_db';
const DISPOSABLE_URL = 'postgresql://karmyq_test:test_password@localhost:5433/karmyq_test';
const NONCE = 'nonce-0123456789abcdef';
const norm = (p: string) => p.replace(/\\/g, '/');

/** A child environment that cannot reach any real database and carries no dedicated target. */
function safeEnv(extra: Record<string, string> = {}): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env };
  for (const k of [RESET_TEST_URL_ENV, RESET_TEST_NONCE_ENV, 'JEST_WORKER_ID', 'DB_HOST', 'DB_PORT', 'DB_NAME', 'DB_USER', 'DB_PASSWORD']) {
    delete env[k];
  }
  env.DATABASE_URL = UNREACHABLE;
  env.DB_HOST = '127.0.0.1';
  env.DB_PORT = '1';
  env.DB_NAME = 'unreachable';
  env.DB_USER = 'nobody';
  env.DB_PASSWORD = 'nothing';
  return { ...env, ...extra };
}

function runJest(cwd: string, args: string[], env: NodeJS.ProcessEnv) {
  const r = spawnSync(process.execPath, [JEST_BIN, ...args], { cwd, env, encoding: 'utf8', timeout: 240_000 });
  return { status: r.status, output: `${r.stdout ?? ''}${r.stderr ?? ''}` };
}

function listTests(cwd: string, args: string[]): string[] {
  const r = runJest(cwd, [...args, '--listTests'], safeEnv());
  expect(r.status).toBe(0);
  return r.output.split(/\r?\n/).map(l => norm(l.trim())).filter(l => TEST_FILE_RE.test(l));
}

/** The default `tests/` listing is identical for every caller, so spawn Jest for it once. */
let defaultListing: string[] | undefined;
const defaultTestsListing = () => (defaultListing ??= listTests(TESTS_DIR, []));

describe('Sprint 156: reset suite selection', () => {
  jest.setTimeout(300_000);

  it('default config, coverage and the TDD pattern never discover destructive/, and a direct path selects nothing', () => {
    const resetAbs = norm(path.join(TESTS_DIR, RESET_REL));
    const all = defaultTestsListing();
    expect(all.length).toBeGreaterThan(10); // the listing itself works
    expect(all.filter(f => f.includes('/tests/destructive/'))).toEqual([]);
    expect(all).not.toContain(resetAbs);

    const coverage = listTests(TESTS_DIR, ['--coverage']);
    expect(coverage.filter(f => f.includes('/tests/destructive/'))).toEqual([]);

    const tdd = listTests(TESTS_DIR, ['--testPathPatterns=tdd/']);
    expect(tdd.length).toBeGreaterThan(0);
    expect(tdd.filter(f => f.includes('/destructive/'))).toEqual([]);
    expect(tdd.filter(f => f.includes('sprint-117-demo-reset'))).toEqual([]);

    expect(listTests(TESTS_DIR, ['--runTestsByPath', RESET_REL])).toEqual([]);
  });

  it('the dedicated config lists exactly the reset suite', () => {
    const listed = listTests(TESTS_DIR, ['--config', 'jest.destructive.config.js']);
    expect(listed).toEqual([norm(path.join(TESTS_DIR, RESET_REL))]);
  });

  it('the dedicated config keeps the fail-closed setup file wired in', () => {
    expect(fs.readFileSync(path.join(TESTS_DIR, 'jest.destructive.config.js'), 'utf8'))
      .toMatch(/setupFiles:\s*\[\s*'<rootDir>\/destructive\/setup\.ts'\s*\]/);
  });

  it('a real dedicated run with no dedicated target fails closed before the suite loads', () => {
    const args = ['--config', 'jest.destructive.config.js', '--runTestsByPath', RESET_REL, '--runInBand'];
    for (const env of [safeEnv(), safeEnv({ KARMYQ_RESET_TEST_NONCE: NONCE }), safeEnv({ KARMYQ_RESET_TEST_DATABASE_URL: DISPOSABLE_URL })]) {
      const r = runJest(TESTS_DIR, args, env);
      expect(r.status).not.toBe(0);
      expect(r.output).toContain('KARMYQ_RESET_TEST_');
      expect(r.output).toContain('Test suite failed to run'); // a setup-file failure, not the suite's own beforeAll
      expect(r.output).not.toMatch(/Tests:\s+\d+ passed/);
    }
  });
});

describe('Sprint 156: reset target guard', () => {
  interface Recorder {
    factory: jest.Mock;
    queries: string[];
    ended: number;
    connected: number;
  }
  function recorder(behavior: { rows?: Array<{ nonce: string }>; error?: Error & { code?: string } }): Recorder {
    const rec: Recorder = { factory: jest.fn(), queries: [], ended: 0, connected: 0 };
    rec.factory.mockImplementation((): ResetProofClient => ({
      connect: async () => { rec.connected++; },
      query: async (sql: string) => {
        rec.queries.push(sql);
        if (behavior.error) throw behavior.error;
        return { rows: behavior.rows ?? [] };
      },
      end: async () => { rec.ended++; },
    }));
    return rec;
  }
  const validEnv = () => ({ [RESET_TEST_URL_ENV]: DISPOSABLE_URL, [RESET_TEST_NONCE_ENV]: NONCE });
  const expectReadOnly = (rec: Recorder) => {
    for (const q of rec.queries) expect(q.trim()).toMatch(/^select\b/i);
  };

  it.each([
    ['no variables', {}],
    ['only the generic DATABASE_URL', { DATABASE_URL: DEV_URL, DB_HOST: 'localhost' }],
    ['url without nonce', { [RESET_TEST_URL_ENV]: DISPOSABLE_URL }],
    ['nonce without url', { [RESET_TEST_NONCE_ENV]: NONCE }],
    ['blank url', { [RESET_TEST_URL_ENV]: '   ', [RESET_TEST_NONCE_ENV]: NONCE }],
    ['blank nonce', { [RESET_TEST_URL_ENV]: DISPOSABLE_URL, [RESET_TEST_NONCE_ENV]: '' }],
  ])('%s: throws before any client is constructed', async (_name, env) => {
    const rec = recorder({ rows: [{ nonce: NONCE }] });
    await expect(validateResetTarget(env as NodeJS.ProcessEnv, rec.factory)).rejects.toThrow(/KARMYQ_RESET_TEST_/);
    expect(rec.factory).not.toHaveBeenCalled();
  });

  it('an absent marker table throws after exactly one SELECT and closes the connection', async () => {
    const rec = recorder({ error: Object.assign(new Error('relation does not exist'), { code: '42P01' }) });
    await expect(validateResetTarget(validEnv(), rec.factory)).rejects.toThrow(/marker/i);
    expect(rec.queries).toHaveLength(1);
    expect(rec.queries[0]).toContain(`${MARKER_SCHEMA}.${MARKER_TABLE}`);
    expectReadOnly(rec);
    expect(rec.ended).toBe(1);
  });

  it('an empty marker table throws and closes the connection', async () => {
    const rec = recorder({ rows: [] });
    await expect(validateResetTarget(validEnv(), rec.factory)).rejects.toThrow(/marker/i);
    expect(rec.queries).toHaveLength(1);
    expectReadOnly(rec);
    expect(rec.ended).toBe(1);
  });

  it('a wrong nonce throws and closes the connection', async () => {
    const rec = recorder({ rows: [{ nonce: 'someone-elses-nonce' }] });
    await expect(validateResetTarget(validEnv(), rec.factory)).rejects.toThrow(/does not match/i);
    expect(rec.queries).toHaveLength(1);
    expectReadOnly(rec);
    expect(rec.ended).toBe(1);
  });

  it('a read error throws and closes the connection', async () => {
    const rec = recorder({ error: new Error('connection terminated') });
    await expect(validateResetTarget(validEnv(), rec.factory)).rejects.toThrow(/connection terminated/);
    expectReadOnly(rec);
    expect(rec.ended).toBe(1);
  });

  it('a valid marker returns the validated URL, with one read-only SELECT and a closed connection', async () => {
    const rec = recorder({ rows: [{ nonce: NONCE }] });
    await expect(validateResetTarget(validEnv(), rec.factory)).resolves.toBe(DISPOSABLE_URL);
    expect(rec.factory).toHaveBeenCalledTimes(1);
    expect(rec.factory).toHaveBeenCalledWith(DISPOSABLE_URL);
    expect(rec.queries).toHaveLength(1);
    expectReadOnly(rec);
    expect(rec.ended).toBe(1);
  });
});

describe('Sprint 156: setup releases the suite and routes every pool to the validated URL', () => {
  const inherited = (): NodeJS.ProcessEnv => ({
    DATABASE_URL: DEV_URL,
    DB_HOST: 'devhost',
    DB_PORT: '5432',
    DB_NAME: 'karmyq_db',
    DB_USER: 'karmyq_user',
    DB_PASSWORD: 'karmyq_password_dev',
    [RESET_TEST_URL_ENV]: DISPOSABLE_URL,
    [RESET_TEST_NONCE_ENV]: NONCE,
  });

  it('applyResetTarget points DATABASE_URL at the validated URL and clears the five DB_* overrides', () => {
    const env = inherited();
    applyResetTarget(DISPOSABLE_URL, env);
    expect(env.DATABASE_URL).toBe(DISPOSABLE_URL);
    for (const k of ['DB_HOST', 'DB_PORT', 'DB_NAME', 'DB_USER', 'DB_PASSWORD']) expect(env[k]).toBeUndefined();
  });

  it('the setup module is a CommonJS function (Jest awaits setupFiles only when module.exports is a function)', () => {
    const setup = require('../destructive/setup');
    expect(typeof setup).toBe('function');
  });

  it('the setup validates against a mocked pg then social-graph\'s import-time pool is built from the validated URL', async () => {
    const saved = { ...process.env };
    const constructed: Array<Record<string, unknown>> = [];
    const queries: string[] = [];
    try {
      Object.assign(process.env, inherited());
      await new Promise<void>((resolve, reject) => {
        jest.isolateModules(() => {
          jest.doMock('pg', () => ({
            Client: class {
              constructor(public cfg: Record<string, unknown>) {}
              async connect() {}
              async query(sql: string) { queries.push(sql); return { rows: [{ nonce: NONCE }] }; }
              async end() {}
            },
            Pool: class {
              constructor(cfg: Record<string, unknown>) { constructed.push(cfg); }
            },
          }));
          const setup = require('../destructive/setup');
          Promise.resolve(setup()).then(() => {
            require('../../services/social-graph-service/src/config/database');
            resolve();
          }, reject);
        });
      });
      expect(queries).toHaveLength(1);
      expect(queries[0].trim()).toMatch(/^select\b/i);
      expect(process.env.DATABASE_URL).toBe(DISPOSABLE_URL);
      expect(process.env.DB_HOST).toBeUndefined();
      expect(constructed).toHaveLength(1);
      expect(constructed[0].connectionString).toBe(DISPOSABLE_URL);
      expect(constructed[0].host).toBeUndefined();
    } finally {
      jest.dontMock('pg');
      for (const k of Object.keys(process.env)) if (!(k in saved)) delete process.env[k];
      Object.assign(process.env, saved);
    }
  });
});

describe('Sprint 156: marker placement and provisioning', () => {
  it('the marker schema is outside MANAGED_SCHEMAS, TABLE_POLICY, migrations and init.sql', () => {
    expect((MANAGED_SCHEMAS as readonly string[])).not.toContain(MARKER_SCHEMA);
    for (const key of Object.keys(TABLE_POLICY)) expect(key.startsWith(`${MARKER_SCHEMA}.`)).toBe(false);
    const migrations = path.join(REPO, 'infrastructure/postgres/migrations');
    for (const f of fs.readdirSync(migrations).filter(n => n.endsWith('.sql'))) {
      expect(fs.readFileSync(path.join(migrations, f), 'utf8')).not.toContain(MARKER_SCHEMA);
    }
    expect(fs.readFileSync(path.join(REPO, 'infrastructure/postgres/init.sql'), 'utf8')).not.toContain(MARKER_SCHEMA);
  });

  it('the shared provisioner writes the same schema/table through the Compose service, and fails on error', () => {
    const lib = fs.readFileSync(path.join(REPO, 'scripts/lib/disposable-db-marker.sh'), 'utf8');
    expect(lib).toContain(`${MARKER_SCHEMA}.${MARKER_TABLE}`);
    // Sprint 161 moved the SQL into one shared writer; the runner test below pins the real docker argv.
    expect(lib).toContain('_write_reset_marker "$1/tests/docker-compose.test.yml" postgres-test karmyq_test karmyq_test');
    expect(lib).toContain('exec -T "$service"');
    expect(lib).toContain('ON_ERROR_STOP=1');
    expect(lib).toMatch(/<<'SQL' \|\| return 1/); // a failed psql fails the runner's NONCE assignment
    expect(lib).toContain('DISPOSABLE_DB_URL="postgresql://karmyq_test:test_password@localhost:5433/karmyq_test"');
  });

  it.each([
    ['scripts/run-destructive-reset-test.sh', 'jest.destructive.config.js'],
    ['scripts/run-db-wip-tests.sh', 'jest.db-wip.config.js'],
  ])('%s provisions through the shared helper and passes only the provisioned target to %s', (rel, config) => {
    const script = fs.readFileSync(path.join(REPO, rel), 'utf8');
    const code = script.split('\n').filter(l => !l.trim().startsWith('#')).join('\n');
    expect(code).toContain('set -euo pipefail');
    expect(code).toContain('. "$ROOT/scripts/lib/disposable-db-marker.sh"');
    expect(code).toContain('NONCE="$(provision_disposable_db_marker "$ROOT")"');
    expect(code).toContain(`--config ${config}`);
    expect(code).toContain(`${RESET_TEST_URL_ENV}="$DISPOSABLE_DB_URL"`);
    expect(code).toContain(`${RESET_TEST_NONCE_ENV}="$NONCE"`);
    // The shell's target never reaches Jest: it is unset before provisioning, and no other line names a bare
    // DATABASE_URL (the dedicated name contains it).
    const unset = 'unset DATABASE_URL DB_HOST DB_PORT DB_NAME DB_USER DB_PASSWORD';
    expect(code).toContain(unset);
    expect(code.indexOf(unset)).toBeLessThan(code.indexOf('provision_disposable_db_marker "$ROOT"'));
    expect(code.replace(unset, '').match(/(^|[^A-Z_])DATABASE_URL/g)).toBeNull();
  });

  it('CI runs the reset only through the script, last, with a timeout and no DATABASE_URL on that step', () => {
    const ci = fs.readFileSync(path.join(REPO, '.github/workflows/ci.yml'), 'utf8');
    expect(ci).not.toContain('tdd/sprint-117-demo-reset');
    const start = ci.indexOf('- name: Sprint 117 curated reset integration');
    expect(start).toBeGreaterThan(0);
    const next = ci.indexOf('\n      - name:', start + 1);
    const step = ci.slice(start, next);
    expect(step).toContain('run-destructive-reset-test.sh');
    expect(step).toContain('timeout-minutes: 20');
    expect(step).not.toContain('DATABASE_URL');
    expect(ci.indexOf('- name: Run integration tests')).toBeLessThan(start);
  });
});

const ROUTINE_SCRIPTS = ['test', 'test:unit', 'test:regression', 'test:tdd', 'test:integration', 'test:coverage', 'test:watch'];
const SELECTION_FLAGS = ['db-wip', '--config', '--testPathIgnorePatterns', '--rootDir', '--roots', '--testMatch',
  '--testRegex', '--selectProjects', '--projects'];
/** Jest's yargs accepts kebab aliases (--test-path-ignore-patterns): compare flags with hyphens dropped, case-insensitively. */
const flagName = (t: string) => t.split('=')[0].replace(/-/g, '').toLowerCase();
const SELECTION_FLAG_NAMES = new Set(SELECTION_FLAGS.filter(t => t.startsWith('--')).map(flagName));

/** null when a routine script keeps the default config's selection; otherwise why it does not. */
function routineScriptProblem(cmd: string): string | null {
  const chain = cmd.split('&&').map(p => p.trim());
  if (chain.every(p => /^npm run \S+$/.test(p))) {
    const bad = chain.map(p => p.slice('npm run '.length)).filter(n => !ROUTINE_SCRIPTS.includes(n));
    return bad.length ? `chains to a non-routine script: ${bad.join(', ')}` : null;
  }
  if (!/^jest(\s|$)/.test(cmd)) return 'is neither a routine npm chain nor a jest call';
  const hit = (cmd.includes('db-wip') ? 'db-wip' : undefined) ??
    cmd.split(/\s+/).find(t => t.startsWith('--') && SELECTION_FLAG_NAMES.has(flagName(t))) ??
    (/(^|\s)-c(\s|=|$)/.test(cmd) ? '-c' : undefined);
  return hit ? `carries selection token ${hit}` : null;
}

describe('Sprint 156: DB-WIP suites are not routine', () => {
  jest.setTimeout(300_000);
  const workspaces: Array<{ name: string; moved: string[] }> = [
    {
      name: 'community-service',
      moved: ['sprint-67-governance.test.ts', 'sprint-100-split-reexecute.test.ts'],
    },
    {
      name: 'social-graph-service',
      moved: [
        'sprint-66-trust-graph-visualization.test.ts',
        'sprint-67-ego-network.test.ts',
        'sprint-68-halflife.test.ts',
        'sprint-100-connection-reconcile.test.ts',
      ],
    },
    {
      name: 'request-service',
      moved: [
        'admin-schemas-api.test.ts',
        'sprint-100-pulse-truth.test.ts',
        'sprint-101-actionability-state.test.ts',
        'sprint-107-offered-awaiting-truth.test.ts',
        'sprint-108-admin-proposed-decision.test.ts',
        'sprint-85-unified-feed.test.ts',
        'sprint-89-community-pulse.test.ts',
        'sprint-97-community-pulse.test.ts',
      ],
    },
  ];

  it.each(workspaces)('$name: a bare listing never lists tests/db-wip, the moved files are gone from tests/tdd, and test:db-wip lists exactly them', ({ name, moved }) => {
    const dir = path.join(REPO, 'services', name);
    for (const f of moved) {
      expect(fs.existsSync(path.join(dir, 'tests/tdd', f))).toBe(false);
      expect(fs.existsSync(path.join(dir, 'tests/db-wip', f))).toBe(true);
    }
    const pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
    const expected = moved.map(f => norm(path.join(dir, 'tests/db-wip', f))).sort();

    // (a) the default config's own listing, one spawn: it bounds every routine script (see (c)).
    expect(listTests(dir, []).filter(f => f.includes('/tests/db-wip/'))).toEqual([]);

    // (b) the explicit script runs the guarded runner, whose config lists exactly the moved files, one spawn.
    expect(pkg.scripts['test:db-wip']).toBe('bash ../../scripts/run-db-wip-tests.sh');
    expect(listTests(dir, ['--config', 'jest.db-wip.config.js']).sort()).toEqual(expected);

    // (c) every routine script is statically bound to the default config, so (a) bounds all of them.
    // With the config fixed, positional patterns, --coverage, --watch and --passWithNoTests can only
    // NARROW what the bare listing in (a) returned; nothing here can widen it. What could widen it is
    // naming another config or overriding selection or ignore options, which the check below rejects.
    for (const script of ROUTINE_SCRIPTS) {
      const cmd: string | undefined = pkg.scripts[script];
      if (cmd === undefined) continue;
      expect({ script, problem: routineScriptProblem(cmd) }).toEqual({ script, problem: null });
    }
  });

  // PR #360 round 1, P1-2: the explicit DB-WIP entry point runs the reset guard before any suite or service
  // module loads. A real run with DATABASE_URL set (to an unreachable address) and no provisioned target is
  // refused suite by suite, with zero tests executed: DATABASE_URL alone is never a target.
  it.each(workspaces)('$name: the DB-WIP config runs the guard first and refuses an unprovisioned target', ({ name, moved }) => {
    const dir = path.join(REPO, 'services', name);
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const config = require(path.join(dir, 'jest.db-wip.config.js'));
    expect(norm(config.setupFiles[0])).toBe(norm(path.join(TESTS_DIR, 'destructive/setup.ts')));

    const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'karmyq-db-wip-guard-')), 'results.json');
    try {
      for (const env of [safeEnv(), safeEnv({ [RESET_TEST_URL_ENV]: DISPOSABLE_URL })]) {
        const r = runJest(dir, ['--config', 'jest.db-wip.config.js', '--runInBand', '--json', '--outputFile', out], env);
        expect(r.status).not.toBe(0);
        const results = JSON.parse(fs.readFileSync(out, 'utf8'));
        expect(results.numTotalTests).toBe(0);
        expect(results.testResults.map((t: { name: string }) => path.basename(t.name)).sort()).toEqual([...moved].sort());
        for (const t of results.testResults) {
          expect(t.status).toBe('failed');
          expect(t.message).toContain('KARMYQ_RESET_TEST_');
        }
      }
    } finally {
      fs.rmSync(path.dirname(out), { recursive: true, force: true });
    }
  });

  it('the routine-script check can fail', () => {
    expect(routineScriptProblem('jest tests/unit --passWithNoTests')).toBeNull();
    expect(routineScriptProblem('npm run test:unit && npm run test:regression')).toBeNull();
    for (const bad of [
      'jest tests/db-wip',
      'jest tests/unit --testPathIgnorePatterns=/node_modules/',
      'jest --config jest.db-wip.config.js',
      'jest -c jest.db-wip.config.js',
      'jest --roots tests/db-wip',
      'jest tests/unit --test-path-ignore-patterns=/node_modules/',
      'jest --test-match **/*.test.ts',
      'jest --root-dir services',
      'jest --test-regex wip',
      'jest --select-projects a',
      'jest --testMatch **/*.test.ts',
      'npm run test:db-wip',
      'node scripts/other.js',
    ]) {
      expect(routineScriptProblem(bad)).not.toBeNull();
    }
  });

  it('the root tests workspace and root test script never discover db-wip files', () => {
    const rootPkg = JSON.parse(fs.readFileSync(path.join(REPO, 'tests/package.json'), 'utf8'));
    for (const script of Object.keys(rootPkg.scripts)) expect(rootPkg.scripts[script]).not.toContain('db-wip');
    expect(defaultTestsListing().filter(f => f.includes('/db-wip/'))).toEqual([]);
  });
});

// PR #360 round 2, P1-1: Jest's CLI can replace the DB-WIP config's setupFiles (and so the guard), the config itself
// or its selection. The real runner, started from a service directory with fake `docker` and `npx` first on PATH,
// refuses any argument off its allowlist before provisioning (neither fake is called), and passes allowed arguments
// to Jest unchanged, with the shell's DATABASE_URL and DB_* unset.
describe('Sprint 156: run-db-wip-tests.sh passes only allowlisted Jest arguments', () => {
  const dirs = scratchDirs();
  afterAll(dirs.cleanup);
  const RUNNER = norm(path.join(REPO, 'scripts/run-db-wip-tests.sh'));
  const SERVICE = path.join(REPO, 'services/community-service');

  function runRunner(args: string[]) {
    const bin = dirs.make('karmyq-db-wip-bin-');
    const calls = path.join(bin, 'calls.log');
    const shim = (body: string) => `#!/usr/bin/env bash\n${body}\n`;
    // docker drains psql's here-document and succeeds; npx records its argv and the target environment.
    fs.writeFileSync(path.join(bin, 'docker'), shim('cat >/dev/null; echo "docker $*" >> "$CALLS"'), { mode: 0o755 });
    fs.writeFileSync(path.join(bin, 'npx'), shim(
      '{ printf "npx"; printf " [%s]" "$@"; echo; ' +
      'echo "DATABASE_URL=${DATABASE_URL-unset} DB_HOST=${DB_HOST-unset} TARGET=$KARMYQ_RESET_TEST_DATABASE_URL"; } >> "$CALLS"'), { mode: 0o755 });
    // A Windows drive path would split PATH at its colon, so Git Bash gets the POSIX form.
    const r = spawnSync(posixShell(), ['-c',
      'b=$(cygpath -u "$1" 2>/dev/null || printf %s "$1"); export PATH="$b:/usr/bin:$PATH"; shift; exec "${BASH:-bash}" "$@"',
      'runner', norm(bin), RUNNER, ...args], { cwd: SERVICE, env: { ...safeEnv(), CALLS: norm(calls) }, encoding: 'utf8' });
    if (r.error) throw r.error;
    const log = fs.existsSync(calls) ? fs.readFileSync(calls, 'utf8').split(/\r?\n/).filter(Boolean) : [];
    return { status: r.status, stderr: r.stderr, calls: log };
  }

  it.each([
    [['--setupFiles', 'x.js']],
    [['--setupFiles=x.js']],
    [['--setup-files', 'x.js']],
    [['--setupFilesAfterEnv', 'x.js']],
    [['-c', 'jest.config.js']],
    [['--config', 'jest.config.js']],
    [['--config=jest.config.js']],
    [['--projects', '.']],
    [['--selectProjects', 'a']],
    [['--rootDir', '.']],
    [['--roots', 'tests']],
    [['--testMatch', '**/*.ts']],
    [['--testPathIgnorePatterns', 'x']],
    [['--moduleNameMapper', '{}']],
    [['--transform', '{}']],
    [['--preset', 'x']],
    [['--runner', 'x']],
    [['--testRunner', 'x']],
    [['--testEnvironment', 'x']],
    [['--globalSetup', 'x']],
    [['--reporters', 'x']],
    [['-it', 'x']], // short-flag group: -i plus -t
    [['-t', '--setupFiles', 'x.js']], // a value flag cannot swallow a flag
    [['--testPathPatterns', 'a', '--setupFiles', 'x.js']],
    [['--outputFile']], // a value flag needs its value
    [['--', '--setupFiles', 'x.js']],
    [['sprint-67', '--verbose=false']],
  ])('refuses %j before provisioning', (args) => {
    const r = runRunner(args);
    expect(r.status).toBe(2);
    expect(r.stderr).toContain('run-db-wip-tests: ');
    expect(r.calls).toEqual([]);
  });

  it('passes allowed filtering and reporting arguments to Jest unchanged, with the shell target unset', () => {
    const args = ['sprint-67', '-t', 'governance', '--testNamePattern=x', '--testPathPatterns', 'db-wip', '--testPathPatterns=y',
      '--runTestsByPath', '--listTests', '-i', '--runInBand', '--forceExit', '--detectOpenHandles', '--verbose', '--silent',
      '--json', '--outputFile', 'out.json', '--outputFile=o.json'];
    const r = runRunner(args);
    expect(r.stderr).not.toContain('run-db-wip-tests: ');
    expect(r.status).toBe(0);
    expect(r.calls).toHaveLength(3);
    expect(r.calls[0]).toMatch(/^docker compose -f \S+\/tests\/docker-compose\.test\.yml exec -T postgres-test psql /);
    expect(r.calls[1]).toBe(`npx ${['jest', '--config', 'jest.db-wip.config.js', ...args].map(a => `[${a}]`).join(' ')}`);
    expect(r.calls[2]).toBe(`DATABASE_URL=unset DB_HOST=unset TARGET=${DISPOSABLE_URL}`);
  });
});
