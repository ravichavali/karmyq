import { execFileSync, spawnSync } from 'child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { delimiter, dirname, join } from 'path';
import { ROOT } from './workspaces';

/**
 * Plain JavaScript only (Sprint 151 H5): the graph loads without TypeScript, so the scratch copy holds no `.ts` file.
 *
 * Scratch Git repositories for the knowledge-graph CLI suites (Sprint 150, moved here in Sprint 151 so the hardening
 * suite builds the same fixture). Not a `*.test.ts` file, so jest never collects it as a suite.
 */
export const TOOL_MODULES = [
  'scripts/kg-build.js',
  'scripts/generate-service-context.js',
  'scripts/gotcha-registry.js',
  'scripts/lib/adr-files.js',
  'scripts/lib/adr-nav.js',
  'scripts/lib/demonstrates.js',
  'scripts/lib/describes.js',
  'scripts/lib/doc-links.js',
  'scripts/lib/doc-routes.js',
  'scripts/lib/exemption-registry.js',
  'scripts/lib/json-error-line.js',
  'scripts/lib/realizes.js',
  'scripts/lib/tracked-files.js',
  'tests/knowledge-graph/cli.js',
  'tests/knowledge-graph/build.js',
  'tests/knowledge-graph/errors.js',
  'tests/knowledge-graph/io.js',
  'tests/knowledge-graph/events.js',
  'tests/knowledge-graph/documents.js',
  'tests/knowledge-graph/impact.js',
  'tests/knowledge-graph/adr-status.js',
  'tests/knowledge-graph/adrs.js',
  'tests/knowledge-graph/symbols.js',
  'tests/knowledge-graph/status-merge.js',
  'tests/knowledge-graph/demos.js',
];

/**
 * Host capabilities that a few fixtures need, decided once per run (Codex round 1, finding 4). Windows refuses a
 * newline in a file name, and creates a file symlink only with the symlink privilege (Developer Mode or an elevated
 * shell). A test that needs one runs where the host allows it and is reported as skipped, under its own name, where it
 * does not; Linux CI runs every one. A directory link needs no privilege: use `symlinkSync(target, path, 'junction')`,
 * which Windows makes as a junction and every other platform ignores.
 */
export const NEWLINE_FILE_NAMES = process.platform !== 'win32';
export const FILE_SYMLINKS = (() => {
  const dir = mkdtempSync(join(tmpdir(), 'kg-symlink-probe-'));
  try {
    writeFileSync(join(dir, 'target'), '');
    symlinkSync(join(dir, 'target'), join(dir, 'link'));
    return true;
  } catch {
    return false;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
})();
/** `it` where `supported`, else `it.skip`: the platform handling is explicit in the test's own line. */
export const itWhen = (supported: boolean): jest.It => (supported ? it : it.skip);

/** Child timeout for one CLI run; every Jest test that spawns the CLI must allow more than this. */
export const CLI_TIMEOUT_MS = 30000;

export function put(root: string, relativePath: string, text: string): void {
  const target = join(root, ...relativePath.split('/'));
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, text);
}

export function stage(root: string, ...paths: string[]): void {
  execFileSync('git', ['add', '--', ...paths], { cwd: root });
}

/** One ADR file's text: a header with `status` (no Status line when null), then a plain-words section and `extra`. */
export const adrText = (number: string, status: string | null, extra = ''): string =>
  `# ADR-${number}: Title ${number}\n\n${status === null ? '' : `**Status**: ${status}\n`}**Date**: 2026-12-14\n\n## In plain words\n\nText.\n${extra}`;

/**
 * A scratch repository holding `files` (name to text) as tracked `docs/adr/` files, and `untracked` ones written but not
 * staged. It has no commit: staged files only, so nothing built from it can read Git history.
 */
export function adrFixture(
  make: (prefix: string) => string,
  files: Record<string, string>,
  untracked: Record<string, string> = {},
): string {
  const root = kgFixture(make);
  for (const [name, text] of Object.entries(files)) {
    put(root, `docs/adr/${name}`, text);
    stage(root, `docs/adr/${name}`);
  }
  for (const [name, text] of Object.entries(untracked)) put(root, `docs/adr/${name}`, text);
  return root;
}

export function kgFixture(make: (prefix: string) => string, { git = true } = {}): string {
  const root = make('kg-cli-');
  if (git) {
    execFileSync('git', ['init', '--quiet'], { cwd: root });
    execFileSync('git', ['config', 'core.protectNTFS', 'false'], { cwd: root });
  }
  for (const relativePath of TOOL_MODULES) {
    if (relativePath === 'scripts/kg-build.js' && !existsSync(join(ROOT, relativePath))) continue;
    const target = join(root, ...relativePath.split('/'));
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(join(ROOT, relativePath), target);
  }
  put(root, 'docs/ontology.yaml', readFileSync(join(ROOT, 'docs/ontology.yaml'), 'utf8'));
  put(root, 'services/registry.json', JSON.stringify({ services: {
    'one-service': {
      path: 'services/one-service', dependencies: { services: [] },
      apis: { provides: ['/bare'] }, database_schemas: [],
    },
  } }, null, 2));
  put(root, '.gitignore', '/docs/generated/knowledge-graph/\n');
  if (git) stage(root, 'docs/ontology.yaml', 'services/registry.json', '.gitignore');
  return root;
}

export function runKg(root: string, args: string[], env: NodeJS.ProcessEnv = {}, cwd = root) {
  return spawnSync(process.execPath, [join(root, 'scripts/kg-build.js'), ...args], {
    cwd, encoding: 'utf8', timeout: CLI_TIMEOUT_MS,
    env: {
      ...process.env,
      NODE_PATH: [join(ROOT, 'node_modules'), join(ROOT, 'tests/node_modules')].join(delimiter),
      GITHUB_ACTIONS: '',
      ...env,
    },
  });
}

export function listFiles(root: string, prefix = ''): string[] {
  return readdirSync(root, { withFileTypes: true }).flatMap(entry => {
    if (entry.name === '.git') return [];
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) return listFiles(join(root, entry.name), relative);
    return [relative];
  }).sort();
}

export type KgResult = { status: number | null; stdout: string; stderr: string };

/**
 * Sprint 151 H2: run the CLI in-process with injected streams and environment. `cli.js` reads GITHUB_ACTIONS, which
 * is `true` in CI, so an in-process run that used process.env would print annotations only in CI.
 */
export function runKgInProcess(root: string, args: string[], env: NodeJS.ProcessEnv = {}): KgResult {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { main } = require('../../knowledge-graph/cli');
  let stdout = '';
  let stderr = '';
  const status = main(args, {
    rootDir: root,
    env,
    stdout: { write: (chunk: string) => { stdout += chunk; return true; } },
    stderr: { write: (chunk: string) => { stderr += chunk; return true; } },
  });
  return { status, stdout, stderr };
}

/**
 * Runs once with GITHUB_ACTIONS unset and once with it `true`, and checks that the two differ only by annotation
 * lines. Returns the plain run. Both runs see the same tree, so `build` writes identical bytes twice.
 */
export function runKgBothEnvironments(root: string, args: string[]): KgResult {
  const plain = runKgInProcess(root, args, {});
  const ci = runKgInProcess(root, args, { GITHUB_ACTIONS: 'true' });
  expect(plain.stdout).not.toMatch(/^::/m);
  expect(ci.status).toBe(plain.status);
  expect(ci.stderr).toBe(plain.stderr);
  // Annotation lines are `::<command> file=…::…`, or `::<command>::…` with no location (an evidence-less diagnostic, the H4 summary line).
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { ANNOTATION_CAP } = require('../../knowledge-graph/cli');
  const annotation = /^::[a-z]+[ :]/;
  const lines = ci.stdout.split('\n');
  expect(lines.filter(line => /^::warning[ :]/.test(line)).length).toBeLessThanOrEqual(ANNOTATION_CAP);
  expect(lines.filter(line => !annotation.test(line)).join('\n')).toBe(plain.stdout);
  return plain;
}

/** Margin for fixture setup (git init, copies) on top of the child timeouts inside one subprocess test. */
export const SUBPROCESS_SETUP_MS = 15000;
export const subprocessTests: { name: string; runs: number; timeout: number }[] = [];

/**
 * The named set of real-subprocess wiring tests (Sprint 151 H2). Each declares how many CLI processes it starts; its
 * Jest timeout is above that many child timeouts, and it fails if it starts a different number.
 */
export function subprocessIt(name: string, runs: number, body: (run: typeof runKg) => void): void {
  const timeout = runs * CLI_TIMEOUT_MS + SUBPROCESS_SETUP_MS;
  subprocessTests.push({ name, runs, timeout });
  it(name, () => {
    let used = 0;
    const run: typeof runKg = (...args) => {
      used += 1;
      if (used > runs) throw new Error(`${name}: started more than ${runs} CLI processes`);
      return runKg(...args);
    };
    body(run);
    expect(used).toBe(runs);
  }, timeout);
}
