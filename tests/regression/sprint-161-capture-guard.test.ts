/**
 * Sprint 161: the screenshot capture job's destructive fixture load can only run where it was built to.
 *
 * tests/e2e/capture/load-curated-demo.ts runs the curated demo reset, which truncates every managed schema,
 * against the full-stack Compose database. That Compose file also runs on developer machines, so these gates
 * prove, without a database or Docker:
 *  1. the provisioner and the loader both refuse unless capture mode runs on a GitHub-hosted runner, and the
 *     provisioner refuses before it reaches Docker;
 *  2. the loader accepts only one argument and only the fixed job URL, and imports no reset module before
 *     the marker check (docs/gotchas/reset-tests-require-disposable-db-marker.md);
 *  3. the shell and TypeScript copies of the job URL agree;
 *  4. ordinary Playwright runs never discover the capture suite, and the workflow runs the capture job and the
 *     self-hosted E2E job on mutually exclusive dispatch input, with a read-only token and no secrets.
 */
import { spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { ROOT, posixShell, read, scratchDirs } from './helpers/workspaces';
import {
  CAPTURE_DB_URL,
  PASSWORD_ENV,
  assertCaptureRunner,
  parseArgs,
} from '../e2e/capture/load-curated-demo';
import { RESET_TEST_URL_ENV } from '../destructive/resetTarget';
import { API } from '../e2e/capture/journey';
import { ONBOARDING_TOURS } from '../e2e/capture/tours';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { cell } = require('../e2e/capture/write-manifest.js') as { cell: (v: unknown) => string };

const MARKER_LIB = path.join(ROOT, 'scripts/lib/disposable-db-marker.sh').replace(/\\/g, '/');

const CAPTURE_ENV = {
  KARMYQ_CAPTURE: '1',
  GITHUB_ACTIONS: 'true',
  RUNNER_ENVIRONMENT: 'github-hosted',
  [RESET_TEST_URL_ENV]: CAPTURE_DB_URL,
  [PASSWORD_ENV]: 'a-random-job-password-0123456789',
};

const dirs = scratchDirs();
afterAll(dirs.cleanup);

/** Runs the provisioner with a fake `docker` first on PATH; the fake records any call it receives. */
function provision(env: Record<string, string>) {
  const dir = dirs.make('kq-capture-guard-');
  const sentinel = path.join(dir, 'docker-was-called').replace(/\\/g, '/');
  // The fake drains psql's here-document, as the real `docker compose exec -T` would.
  fs.writeFileSync(path.join(dir, 'docker'), `#!/bin/sh\ncat >/dev/null\necho "docker $*" > "${sentinel}"\nexit 0\n`, { mode: 0o755 });
  // A Windows drive path would split PATH at its colon, so Git Bash gets the POSIX form (as in Sprint 156's test).
  const result = spawnSync(posixShell(), ['-c',
    'b=$(cygpath -u "$1" 2>/dev/null || printf %s "$1"); export PATH="$b:$PATH"; . "$2"; provision_capture_db_marker /nonexistent',
    'guard', dir.replace(/\\/g, '/'), MARKER_LIB], {
    encoding: 'utf8',
    env: { PATH: process.env.PATH ?? '', ...env },
  });
  const dockerCall = fs.existsSync(sentinel) ? fs.readFileSync(sentinel, 'utf8').trim() : '';
  return { ...result, dockerCalled: dockerCall !== '', dockerCall };
}

describe('Sprint 161: capture fixture guard', () => {
  it.each([
    ['no capture variables', {}],
    ['capture mode on a self-hosted runner', { KARMYQ_CAPTURE: '1', GITHUB_ACTIONS: 'true', RUNNER_ENVIRONMENT: 'self-hosted' }],
    ['a hosted runner without capture mode', { GITHUB_ACTIONS: 'true', RUNNER_ENVIRONMENT: 'github-hosted' }],
    ['capture mode outside Actions', { KARMYQ_CAPTURE: '1', RUNNER_ENVIRONMENT: 'github-hosted' }],
  ])('the provisioner refuses with %s, before Docker', (_label, env) => {
    const result = provision(env as Record<string, string>);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('Refusing: the capture marker is written only');
    expect(result.stdout).toBe('');
    expect(result.dockerCalled).toBe(false);
  });

  it('the provisioner reaches the fake docker in capture mode, so the refusals above are not vacuous', () => {
    const result = provision({ KARMYQ_CAPTURE: '1', GITHUB_ACTIONS: 'true', RUNNER_ENVIRONMENT: 'github-hosted' });
    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
    expect(result.dockerCalled).toBe(true);
    // The marker goes into the full-stack Compose database that CAPTURE_DB_URL names, not the test stack's.
    expect(result.dockerCall).toMatch(
      /^docker compose -f \/nonexistent\/infrastructure\/docker\/docker-compose\.yml exec -T postgres psql -U karmyq_user -d karmyq_db /);
    expect(result.stdout).toMatch(/^[0-9a-f]{32}$/);
  });

  it.each([
    ['KARMYQ_CAPTURE', undefined],
    ['GITHUB_ACTIONS', 'false'],
    ['RUNNER_ENVIRONMENT', 'self-hosted'],
    [RESET_TEST_URL_ENV, 'postgresql://karmyq_user:karmyq_password_dev@localhost:5433/karmyq_db'],
    [PASSWORD_ENV, 'short'],
  ])('the loader refuses when %s is %s', (name, value) => {
    const env: NodeJS.ProcessEnv = { ...CAPTURE_ENV };
    if (value === undefined) delete env[name];
    else env[name] = value;
    expect(() => assertCaptureRunner(env)).toThrow(/Refusing/);
  });

  it('the loader accepts the capture job environment', () => {
    expect(() => assertCaptureRunner({ ...CAPTURE_ENV })).not.toThrow();
  });

  it.each([
    [[]],
    [['--anchor-days-ago']],
    [['--anchor-days-ago', '401']],
    [['--anchor-days-ago', '-1']],
    [['--anchor-days-ago', '60', '--apply']],
    [['--config', 'x']],
  ])('the loader rejects arguments %j', (argv) => {
    expect(() => parseArgs(argv as string[])).toThrow();
  });

  it('the loader takes only --anchor-days-ago', () => {
    expect(parseArgs(['--anchor-days-ago', '60'])).toEqual({ anchorDaysAgo: 60 });
    expect(parseArgs(['--anchor-days-ago', '0'])).toEqual({ anchorDaysAgo: 0 });
  });

  it('the loader imports no reset module before the marker check, and the job URL matches the shell copy', () => {
    const src = read('tests/e2e/capture/load-curated-demo.ts');
    const code = src.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');
    expect(code).not.toMatch(/^import .*services\//m);
    const validated = code.indexOf('await validateResetTarget(process.env)');
    const dynamicImport = code.indexOf("await import(");
    expect(validated).toBeGreaterThan(0);
    expect(dynamicImport).toBeGreaterThan(validated);
    expect(code.indexOf('assertCaptureRunner(process.env)')).toBeLessThan(validated);
    expect(read('scripts/lib/disposable-db-marker.sh')).toContain(`CAPTURE_DB_URL="${CAPTURE_DB_URL}"`);
  });

  it('ordinary Playwright runs ignore the capture suite', () => {
    const config = read('tests/e2e/playwright.config.ts');
    expect(config).toContain("testIgnore: process.env.KARMYQ_CAPTURE === '1' ? [] : ['**/13-sprint-161-capture.spec.ts']");
  });

  it('the workflow runs exactly one of its two jobs, and the capture job has a read-only token and no secrets', () => {
    const wf = read('.github/workflows/e2e-tests.yml');
    const e2eStart = wf.indexOf('\n  e2e-tests:');
    const captureStart = wf.indexOf('\n  capture:');
    expect(e2eStart).toBeGreaterThan(0);
    expect(captureStart).toBeGreaterThan(e2eStart);
    const e2e = wf.slice(e2eStart, captureStart);
    const capture = wf.slice(captureStart);
    expect(e2e).toContain("if: inputs.mode != 'capture'");
    expect(capture).toContain("if: inputs.mode == 'capture'");
    expect(capture).toContain('runs-on: ubuntu-24.04');
    expect(capture).toMatch(/permissions:\n\s+contents: read\n\s+env:/);
    expect(capture).not.toMatch(/secrets\./);
    expect(capture).toContain('persist-credentials: false');
  });

  it('the journey helpers talk only to the local stack, at fixed addresses', () => {
    for (const base of Object.values(API)) expect(base).toMatch(/^http:\/\/127\.0\.0\.1:\d{4}$/);
    expect(read('tests/e2e/capture/journey.ts')).not.toMatch(/process\.env/);
  });

  it('the manifest writer escapes backslashes before pipes and reads one fixed folder', () => {
    expect(cell('a\\|b\nc')).toBe('a\\\\\\|b c');
    expect(read('tests/e2e/capture/write-manifest.js')).not.toMatch(/argv\[\d\]/);
  });

  it('the capture marks every page tour seen, so no tour covers a screenshot', () => {
    const workflows = read('apps/frontend/src/lib/onboarding/workflows.ts');
    const block = workflows.slice(workflows.indexOf('export const WORKFLOWS'));
    const ids = [...block.matchAll(/^  ([a-z]+): \{/gm)].map((m) => m[1]).sort();
    expect(ids.length).toBeGreaterThan(0);
    expect([...ONBOARDING_TOURS].sort()).toEqual(ids);
  });

  it('Stewardship screens wait for their section content, so a wrong section is recorded as missing', () => {
    // Runs 51680528001 and 51709754157 kept Decisions for Settings (j11) and the split tool (g09) and reported them
    // as captured. Graph-review finding 7 records the deep-link bug; once it is fixed, either route may be used.
    const spec = read('tests/e2e/tests/13-sprint-161-capture.spec.ts');
    expect(spec).toContain("openStewardshipSection(page, 'Settings', 'Community Settings')");
    expect(spec).toContain("openStewardshipSection(page, 'Split', 'Member assignments')");
    // The section's content must appear or the shot is recorded as missing; the button must exist for the viewer.
    expect(spec).toMatch(/throw new Error\(`Stewardship has no \$\{label\} section/);
    expect(read('apps/frontend/src/components/community/tabs/StewardshipTab.tsx')).toContain('aria-label="Stewardship sections"');
  });
});
