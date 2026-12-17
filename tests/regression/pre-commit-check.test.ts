import { execFileSync, spawnSync } from 'child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { ROOT, posixShell, scratchDirs } from './helpers/workspaces';

// Root regression: this enforces repo-wide process, not one service's behavior.
// Real Git index + real npm subprocess; no recursive invocation of this repo's test suite.
// Removing a gate, reading the worktree instead of the index, or losing npm's status breaks it.
const dirs = scratchDirs();
afterAll(dirs.cleanup);

function fixture(testBody = "console.log('successful test output');") {
  const cwd = dirs.make('karmyq-precommit-');
  const git = (...args: string[]) => execFileSync('git', args, { cwd, stdio: 'pipe' });
  const put = (file: string, body = '// fixture\n') => {
    mkdirSync(dirname(join(cwd, file)), { recursive: true });
    writeFileSync(join(cwd, file), body);
  };
  git('init', '-q');
  git('config', 'user.name', 'test');
  git('config', 'user.email', 'test@example.invalid');
  git('config', 'core.hooksPath', '.git/hooks');
  git('config', 'core.autocrlf', 'false'); // byte-exact worktree checks on Windows hosts too
  git('config', 'core.excludesFile', join(cwd, '.git/info/exclude').replace(/\\/g, '/'));
  put('package.json', JSON.stringify({ private: true, scripts: { test: 'node test-run.js' } }));
  put('test-run.js', testBody);
  put('scripts/kg-build.js', `require('fs').appendFileSync(process.env.KG_FIXTURE_LOG, process.argv.slice(2).join(' ') + '\\n');
    if (process.env.KG_FIXTURE_STDOUT) console.log(process.env.KG_FIXTURE_STDOUT);
    if (process.env.KG_FIXTURE_STDERR) console.error(process.env.KG_FIXTURE_STDERR);
    process.exit(Number(process.env.KG_FIXTURE_STATUS || 0));`);
  const kgLog = join(dirs.make('karmyq-precommit-kg-log-'), 'invocations');
  put('services/example/CONTEXT.md');
  put('services/example/src/existing.ts');
  git('add', '.');
  git('commit', '-qm', 'fixture');
  git('update-ref', 'refs/remotes/origin/master', 'HEAD');
  // The script keeps its scratch files and full npm log under TMPDIR; give each fixture its own, removed with
  // the scratch dirs.
  const tmp = dirs.make('karmyq-precommit-tmp-').replace(/\\/g, '/');
  const run = (environment: NodeJS.ProcessEnv = {}) => {
    // Supply POSIX utilities when launched from PowerShell; bare bash there can resolve to WSL.
    const r = spawnSync(posixShell(), ['-c', 'export PATH="/usr/bin:$PATH"; exec "${BASH:-bash}" "$1"', 'precommit', join(ROOT, 'scripts/pre-commit-check.sh').replace(/\\/g, '/')], {
      cwd, encoding: 'utf8', env: {
        ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', KG_FIXTURE_LOG: kgLog, TMPDIR: tmp, ...environment,
      },
    });
    if (r.error) throw r.error;
    return { status: r.status, output: r.stdout + r.stderr };
  };
  let revision = 0;
  const context = () => { put('services/example/CONTEXT.md', `updated ${++revision}\n`); git('add', 'services/example/CONTEXT.md'); };
  return { cwd, git, put, run, context, kgLog, tmp };
}

// ADR-104: the script is silent on success, so graph warnings are captured, not printed. They stay readable through
// `npm run kg -- check`; a graph failure replays everything the check wrote, stdout and stderr alike.
it('runs the knowledge graph check once, silently, before npm tests when it passes with warnings', () => {
  const f = fixture("require('fs').appendFileSync(process.env.KG_FIXTURE_NPM_LOG, 'ran\\n');");
  const r = f.run({
    KG_FIXTURE_STDOUT: 'WARNING SERVICE_DEPENDENCY_UNKNOWN one -> two',
    KG_FIXTURE_STDERR: 'kg stderr on success',
    KG_FIXTURE_NPM_LOG: `${f.kgLog}.npm`,
  });
  expect(r).toEqual({ status: 0, output: '' });
  expect(readFileSync(`${f.kgLog}.npm`, 'utf8')).toBe('ran\n');
  expect(readFileSync(f.kgLog, 'utf8')).toBe('check\n');
});

it('replays the captured knowledge graph output and keeps its status on failure, without running npm tests', () => {
  const f = fixture();
  const r = f.run({
    KG_FIXTURE_STATUS: '7',
    KG_FIXTURE_STDOUT: 'WARNING SERVICE_DEPENDENCY_UNKNOWN one -> two',
    KG_FIXTURE_STDERR: 'Knowledge graph failed: KG_OPERATIONAL_ERROR',
  });
  expect(r.status).toBe(7);
  expect(r.output).toContain('FAIL: knowledge graph check exited 7.');
  expect(r.output).toContain('WARNING SERVICE_DEPENDENCY_UNKNOWN one -> two');
  expect(r.output).toContain('Knowledge graph failed: KG_OPERATIONAL_ERROR');
  expect(r.output).not.toContain('successful test output');
  expect(readFileSync(f.kgLog, 'utf8')).toBe('check\n');
});

it('rejects an untracked file before invoking the knowledge graph check', () => {
  const f = fixture();
  f.put('services/example/src/helper.ts');
  const r = f.run();
  expect(r.status).toBe(1);
  expect(existsSync(f.kgLog)).toBe(false);
});

// The script's own TMPDIR entries: its scratch directory (karmyq-precommit-check.*) and the failure log
// (karmyq-precommit-npm-test.*). Other tools share the directory (Linux CI's npm left node-compile-cache
// there, PR #360 round 1), so only these count.
const ownEntries = (dir: string) => readdirSync(dir).filter((name) => name.startsWith('karmyq-precommit-'));

it('is silent when npm passes and leaves no full log behind', () => {
  // The test run drops a foreign cache into TMPDIR, as npm does on Linux, on every host.
  const f = fixture("require('fs').mkdirSync(require('path').join(process.env.TMPDIR, 'foreign-tool-cache'));");
  expect(f.run()).toEqual({ status: 0, output: '' });
  expect(readdirSync(f.tmp)).toContain('foreign-tool-cache');
  // The full npm log exists only on failure (scripts/claude.md, ADR-104), and the exit trap removes the
  // scratch directory: a pass leaves none of the script's own entries in TMPDIR.
  expect(ownEntries(f.tmp)).toEqual([]);
});

// TMPDIR must resolve outside the checkout, or the scratch files and the log would dirty the tree under test.
// Every case refuses before the graph check and npm run (exit 9 would mean npm ran) and creates nothing.
describe('rejects a TMPDIR that is not a directory outside the checkout', () => {
  const refused = (f: ReturnType<typeof fixture>, tmpdir: string, message: string) => {
    const r = f.run({ TMPDIR: tmpdir });
    expect(r.status).toBe(1);
    expect(r.output).toContain(message);
    expect(existsSync(f.kgLog)).toBe(false);
    expect(f.git('status', '--porcelain').toString()).toBe('');
  };

  it('inside the checkout', () => {
    const f = fixture('process.exit(9);');
    const inside = join(f.cwd, 'scratch');
    mkdirSync(inside);
    refused(f, inside, 'is inside this checkout');
    expect(readdirSync(inside)).toEqual([]);
  });

  it('a link outside the checkout that resolves inside it', () => {
    const f = fixture('process.exit(9);');
    const inside = join(f.cwd, 'scratch');
    mkdirSync(inside);
    // A directory link (a junction on Windows) needs no symlink privilege.
    const link = join(dirs.make('karmyq-precommit-link-'), 'tmp');
    symlinkSync(inside, link, 'junction');
    refused(f, link, 'is inside this checkout');
    expect(readdirSync(inside)).toEqual([]);
  });

  const caseInsensitive = existsSync(ROOT.toUpperCase()) && existsSync(ROOT.toLowerCase());
  // Skipped by name on case-sensitive hosts (Linux CI): there the other spelling names a different directory.
  (caseInsensitive ? it : it.skip)('inside the checkout, spelled in another case (case-insensitive hosts only)', () => {
    const f = fixture('process.exit(9);');
    const inside = join(f.cwd, 'scratch');
    mkdirSync(inside);
    refused(f, inside.toUpperCase(), 'is inside this checkout');
  });

  it('missing', () => {
    const f = fixture('process.exit(9);');
    refused(f, join(f.tmp, 'missing'), 'is not a directory');
  });

  // PR #360 round 3 (Step 5e sibling of P1-1): a checkout at a root (a `subst K:` drive, or `/`) resolves to a path
  // ending in `/`, so `$checkout_real/` was `K://` and matched no TMPDIR inside it. Shims make the checkout resolve
  // to the root and TMPDIR to a folder under it, on any host; both are set as for the mktemp shim below.
  it.each([['a drive root', 'K:/', 'K:/tmp'], ['the POSIX root', '/', '/tmp']])(
    'inside a checkout at %s', (_label, root, inside) => {
      const f = fixture('process.exit(9);');
      const pwd = `pwd() { case "$(builtin pwd)" in *karmyq-precommit-tmp-*) printf '%s\\n' '${inside}';; *) printf '%s\\n' '${root}';; esac; }`;
      const cygpath = `cygpath() { printf '%s\\n' "$2"; }`;
      const shimFile = join(dirs.make('karmyq-precommit-shim-'), 'shim.sh');
      writeFileSync(shimFile, `${pwd}\n${cygpath}\n`);
      const r = f.run({
        BASH_ENV: shimFile.replace(/\\/g, '/'),
        'BASH_FUNC_pwd%%': pwd.replace(/^pwd\(\) /, '() '),
        'BASH_FUNC_cygpath%%': cygpath.replace(/^cygpath\(\) /, '() '),
      });
      expect(r.status).toBe(1);
      expect(r.output).toContain('is inside this checkout');
      expect(existsSync(f.kgLog)).toBe(false);
      expect(ownEntries(f.tmp)).toEqual([]);
    });
});

it('reports an unwritable full log as unavailable, never as a path, and keeps the npm status', () => {
  // Make the log's mktemp return a path whose directory does not exist, so only the write fails. Bash picks
  // up the function from BASH_ENV when started as bash (Linux), or as an exported function when the launch
  // shell is Git Bash's sh, which ignores BASH_ENV; dash drops BASH_FUNC_ variables, so both are set.
  const f = fixture("console.log('FAIL tests/x.test.ts'); process.exit(7);");
  const shim = `mktemp() { case "$*" in *karmyq-precommit-npm-test.*) printf '%s\\n' "$TMPDIR/no-such-dir/karmyq-precommit-npm-test.x";; *) command mktemp "$@";; esac; }`;
  const shimFile = join(dirs.make('karmyq-precommit-shim-'), 'shim.sh');
  writeFileSync(shimFile, `${shim}\n`);
  const r = f.run({ BASH_ENV: shimFile.replace(/\\/g, '/'), 'BASH_FUNC_mktemp%%': shim.replace(/^mktemp\(\) /, '() ') });
  expect(r.status).toBe(7);
  expect(r.output).toContain('FAIL tests/x.test.ts');
  expect(r.output).toContain('Full log: unavailable (write failed)');
  expect(r.output.match(/^Full log: .*$/gm)).toEqual(['Full log: unavailable (write failed)']);
  expect(ownEntries(f.tmp)).toEqual([]);
});

it('fails closed when origin/master is unavailable', () => {
  const f = fixture();
  f.git('update-ref', '-d', 'refs/remotes/origin/master');
  const r = f.run();
  expect(r.status).not.toBe(0);
  expect(r.output).toContain('origin/master');
});

it('checks source changes committed earlier on the branch, even with an empty staged diff', () => {
  const f = fixture();
  f.put('services/example/src/existing.ts', 'earlier branch change\n');
  f.git('add', '.');
  f.git('commit', '-qm', 'earlier task without context');
  const r = f.run();
  expect(r.status).not.toBe(0);
  expect(r.output).toContain('services/example/CONTEXT.md');
  f.context();
  f.git('commit', '-qm', 'context in an earlier task too');
  expect(f.run()).toEqual({ status: 0, output: '' });
});

it.each(['ts', 'tsx'])('accepts a sprint-named tracked test importing new .%s source', (extension) => {
  const f = fixture();
  f.put('tests/sprint-335-contract.test.ts', "import '../services/example/src/logic';\n");
  f.git('add', '.');
  f.git('commit', '-qm', 'tracked sprint test');
  f.put(`services/example/src/logic.${extension}`);
  f.git('add', '.');
  f.context();
  expect(f.run()).toEqual({ status: 0, output: '' });
});

it('reads staged import content, not an unstaged import in a tracked test', () => {
  const f = fixture();
  f.put('tests/sprint-335-contract.spec.tsx');
  f.git('add', '.');
  f.git('commit', '-qm', 'tracked test without the import');
  f.put('services/example/src/new.logic.ts');
  f.git('add', '.');
  f.context();
  f.put('tests/sprint-335-contract.spec.tsx', 'import "../services/example/src/new.logic";\n');
  const r = f.run();
  expect(r.status).not.toBe(0);
  expect(r.output).toContain('new.logic.ts');
  f.git('add', 'tests/sprint-335-contract.spec.tsx');
  expect(f.run()).toEqual({ status: 0, output: '' });
});

it('rejects a source modification whose CONTEXT update is only in the worktree', () => {
  const f = fixture();
  f.put('services/example/src/existing.ts', 'changed\n');
  f.git('add', 'services/example/src/existing.ts');
  f.put('services/example/CONTEXT.md', 'unstaged\n');
  const r = f.run();
  expect(r.status).not.toBe(0);
  expect(r.output).toContain('services/example/CONTEXT.md');
  f.git('add', 'services/example/CONTEXT.md');
  expect(f.run()).toEqual({ status: 0, output: '' });
});

it('requires context for source deletions too, and rejects a staged context deletion', () => {
  const f = fixture();
  f.git('rm', 'services/example/src/existing.ts', 'services/example/CONTEXT.md');
  expect(f.run().output).toContain('services/example/CONTEXT.md');
  expect(f.run().status).not.toBe(0);
});

it('rejects a new source file with no test or only an untracked test', () => {
  const f = fixture();
  f.put('services/example/src/new logic.tsx');
  f.git('add', 'services/example/src/new logic.tsx');
  f.context();
  const missing = f.run();
  expect(missing.status).not.toBe(0);
  expect(missing.output).toContain('new logic.tsx');
  f.put('tests/new logic.spec.tsx');
  expect(f.run().status).not.toBe(0);
  f.git('add', 'tests/new logic.spec.tsx');
  expect(f.run()).toEqual({ status: 0, output: '' });
});

it('does not count a staged-deleted matching test for new source', () => {
  const f = fixture();
  f.put('tests/another.spec.tsx');
  f.git('add', '.');
  f.git('commit', '-qm', 'existing matching test');
  f.git('rm', 'tests/another.spec.tsx');
  f.put('services/example/src/another.ts');
  f.git('add', 'services/example/src/another.ts');
  f.context();
  const r = f.run();
  expect(r.status).not.toBe(0);
  expect(r.output).toContain('another.ts');
});

it('requires context for each changed service, even after one service passes', () => {
  const f = fixture();
  f.put('services/example/src/existing.ts', 'changed\n');
  f.put('services/other/src/index.ts');
  f.git('add', '.');
  f.context();
  const r = f.run();
  expect(r.status).not.toBe(0);
  expect(r.output).toContain('services/other/CONTEXT.md');
  f.put('services/other/CONTEXT.md');
  f.git('add', '.');
  expect(f.run()).toEqual({ status: 0, output: '' });
});

it.each(['test.ts', 'spec.ts', 'test.tsx', 'spec.tsx'])('accepts a tracked matching .%s anywhere', (suffix) => {
  const f = fixture();
  f.put(`elsewhere/existing.${suffix}`);
  f.git('add', '.');
  f.git('commit', '-qm', 'tracked test');
  f.put('services/example/src/nested/existing.ts');
  f.git('add', '.');
  f.context();
  expect(f.run()).toEqual({ status: 0, output: '' });
});

it('exempts tests, specs, declarations and index.ts, but not index.tsx', () => {
  const f = fixture();
  for (const name of ['one.test.ts', 'two.spec.tsx', 'types.d.ts', 'index.ts']) {
    f.put(`services/example/src/${name}`);
  }
  f.git('add', '.');
  f.context();
  expect(f.run()).toEqual({ status: 0, output: '' });
  f.put('services/example/src/index.tsx');
  f.git('add', '.');
  expect(f.run().status).not.toBe(0);
  expect(f.run().output).toContain('index.tsx');
});

it('refuses a partially staged worktree before testing different contents', () => {
  const f = fixture();
  f.put('test-run.js', '// unstaged change\n');
  expect(f.run().status).not.toBe(0);
  expect(f.run().output).toMatch(/unstaged/i);
});

it('refuses an untracked file that npm would test but the commit would omit, before running npm', () => {
  const f = fixture('process.exit(9);'); // exit 9 would mean npm ran
  f.put('services/example/src/helper.ts');
  const r = f.run();
  expect(r.status).toBe(1);
  expect(r.output).toContain('untracked: services/example/src/helper.ts');
});

// Staging leaves worktree == index, so only an index snapshot sees it; the CONTEXT/test checks
// above ran on the index before npm, so new source staged by npm would skip them entirely.
const write = (file: string) => `require('fs').writeFileSync('${file}', '// regenerated\\n');`;
const stage = (file: string) => `${write(file)} require('child_process').execFileSync('git', ['add', '${file}']);`;
it.each([
  [write('services/example/CONTEXT.md'), 'modified: services/example/CONTEXT.md'],
  [write('generated.json'), 'untracked: generated.json'],
  [stage('services/example/CONTEXT.md'), 'staged: services/example/CONTEXT.md'],
  [stage('services/example/src/unchecked.ts'), 'staged: services/example/src/unchecked.ts'],
])('fails a passing npm run that changes the index or tree (case %#)', (body, listed) => {
  const r = fixture(body).run();
  expect(r.status).toBe(1);
  expect(r.output).toContain('npm test passed but changed the index or working tree');
  expect(r.output).toContain(listed);
});

// Run the recovery command the script prints, exactly as a user would, and prove it undoes only
// npm's change: work staged before the run must survive in both the index and the worktree.
it.each([
  ['rewrites a pre-staged file', write('notes.txt'), 'modified: notes.txt'],
  ['rewrites and stages a pre-staged file', stage('notes.txt'), 'staged: notes.txt'],
  ['stages new source', stage('services/example/src/unchecked.ts'), 'staged: services/example/src/unchecked.ts'],
])('printed recovery keeps work staged before the run when npm %s', (_case, body, listed) => {
  const f = fixture(body);
  f.put('notes.txt', 'HEAD bytes\n');
  f.git('add', 'notes.txt');
  f.git('commit', '-qm', 'notes at HEAD');
  f.put('notes.txt', 'USER STAGED WORK\n');
  f.git('add', 'notes.txt');
  const r = f.run();
  expect(r.status).toBe(1);
  expect(r.output).toContain(listed);
  const advice = r.output.match(/git restore ([^<\n]*)<(?:file|path)>/);
  expect(advice).not.toBeNull();
  const path = listed.split(': ')[1];
  f.git('restore', ...advice![1].trim().split(/\s+/), path);
  expect(f.git('show', ':notes.txt').toString()).toBe('USER STAGED WORK\n');
  expect(readFileSync(join(f.cwd, 'notes.txt'), 'utf8')).toBe('USER STAGED WORK\n');
  expect(f.git('status', '--porcelain').toString()).toBe('M  notes.txt\n');
});

it('reports staged and unstaged churn from one passing run together', () => {
  const r = fixture(`${stage('services/example/src/unchecked.ts')} ${write('generated.json')}`).run();
  expect(r.status).toBe(1);
  expect(r.output).toContain('staged: services/example/src/unchecked.ts');
  expect(r.output).toContain('untracked: generated.json');
});

it('preserves npm failure status and bounds noisy diagnostics', () => {
  const f = fixture(`for (let i=0;i<100;i++) console.log('FAIL case-' + i);
    for (let i=0;i<20;i++) console.log('tail-' + i);
    process.exit(7);`);
  const r = f.run();
  expect(r.status).toBe(7);
  expect(r.output).toContain('FAIL case-0');
  expect(r.output).not.toContain('FAIL case-25');
  expect(r.output).not.toContain('tail-0\n');
  expect(r.output).toContain('tail-19');
  expect(r.output.trim().split(/\r?\n/).length).toBeLessThanOrEqual(43);
});

it('fails on npm errors even without a matching diagnostic line', () => {
  const f = fixture("console.log('unexpected termination'); process.exit(3);");
  const r = f.run();
  expect(r.status).toBe(3);
  expect(r.output).toContain('unexpected termination');
});

const logPathOf = (output: string) => {
  const m = output.match(/^Full log: (.+)$/m);
  expect(m).not.toBeNull();
  return m![1].trim();
};

it('shows real failing Jest suites and blocks after abundant passing output that says "failed"', () => {
  const f = fixture(`const p = [];
    for (let i=0;i<60;i++) p.push('PASS tests/ok-' + i + '.test.ts');
    for (let i=0;i<60;i++) p.push('    ✓ reports failed jobs ' + i + ' (3 ms)');
    p.push('Tests: 0 failed, 60 passed');
    p.push('@karmyq/tests:test: FAIL regression/real.test.ts (1.2 s)');
    p.push('  ● Real suite › does the thing');
    p.push('    expect(received).toBe(expected)');
    for (let i=0;i<20;i++) p.push('padding-' + i);
    p.push('Tests: 1 failed, 60 passed');
    console.log(p.join('\\n'));
    process.exit(5);`);
  const r = f.run();
  expect(r.status).toBe(5);
  expect(r.output).toContain('FAIL regression/real.test.ts');
  expect(r.output).toContain('● Real suite › does the thing');
  expect(r.output).not.toContain('reports failed jobs 0');
  expect(r.output).not.toContain('PASS tests/ok-0');
  expect(r.output).not.toContain('Tests: 0 failed');
  expect(r.output).toContain('Tests: 1 failed, 60 passed');
});

it('does not treat Jest console blocks as failures and skips passing lines', () => {
  const f = fixture(`console.log(['  ● Console', '    console.log failed to connect', 'PASS tests/a.test.ts', 'FAIL tests/b.test.ts'].join('\\n'));
    for (let i=0;i<30;i++) console.log('tail-' + i);
    process.exit(1);`);
  const r = f.run();
  const head = r.output.split('Full log:')[0];
  expect(head).toContain('FAIL tests/b.test.ts');
  expect(head).not.toContain('● Console');
});

it('prints every failing suite header even when one suite has 30 failure blocks first, and skips the Next.js legend', () => {
  const f = fixture(`const p = ['karmyq-landing:build: ● (SSG) prerendered as static content', 'FAIL tests/first.test.ts'];
    for (let i=0;i<30;i++) p.push('  ● First suite › case ' + i);
    p.push('FAIL tests/second.test.ts');
    p.push('  ● Second suite › case');
    for (let i=0;i<20;i++) p.push('tail-' + i);
    console.log(p.join('\\n'));
    process.exit(2);`);
  const r = f.run();
  expect(r.status).toBe(2);
  const head = r.output.split('Full log:')[0];
  expect(head).toContain('FAIL tests/first.test.ts');
  expect(head).toContain('FAIL tests/second.test.ts');
  expect(head).not.toContain('(SSG)');
  expect(head).toContain('● First suite › case 0');
  expect(head).not.toContain('● First suite › case 29');
  expect(r.output.trim().split(/\r?\n/).length).toBeLessThanOrEqual(43);
});

it('shows npm 7+ "npm error" and Turbo " ERROR  run failed" lines that sit before the last 15 lines', () => {
  const f = fixture(`console.log('npm error Missing script: "nope"');
    console.log(' ERROR  run failed: command  exited (1)');
    console.log('karmyq-x:test: npm error code ELIFECYCLE');
    console.log('PASS tests/passing line');
    for (let i=0;i<40;i++) console.log('tail-' + i);
    process.exit(1);`);
  const r = f.run();
  expect(r.status).toBe(1);
  const head = r.output.split('Full log:')[0];
  expect(head.split(/\r?\n/).filter((l) => l.startsWith('tail-')).length).toBe(15);
  expect(head).toContain('npm error Missing script: "nope"');
  expect(head).toContain(' ERROR  run failed: command  exited (1)');
  expect(head).toContain('npm error code ELIFECYCLE'); // Turbo prefix stripped before matching
  expect(head).not.toContain('PASS tests/passing line');
});

it('falls back to the last 15 lines when nothing matches and keeps the console bounded', () => {
  const f = fixture(`for (let i=0;i<200;i++) console.log('line-' + i);
    process.exit(4);`);
  const r = f.run();
  expect(r.status).toBe(4);
  expect(r.output).toContain('line-199');
  expect(r.output).toContain('line-185');
  expect(r.output).not.toMatch(/line-184\r?\n/);
  expect(r.output.trim().split(/\r?\n/).length).toBeLessThanOrEqual(43);
});

it('saves the complete log outside the checkout and prints its path', () => {
  const f = fixture(`console.log('first-line');
    for (let i=0;i<100;i++) console.log('FAIL case-' + i);
    for (let i=0;i<20;i++) console.log('tail-' + i);
    console.log('last-line');
    process.exit(7);`);
  const r = f.run();
  expect(r.status).toBe(7);
  const lines = r.output.trim().split(/\r?\n/);
  expect(lines.length).toBeLessThanOrEqual(43);
  const log = logPathOf(r.output);
  expect(log.replace(/\\/g, '/').startsWith(f.cwd.replace(/\\/g, '/'))).toBe(false);
  expect(log.replace(/\\/g, '/').startsWith(f.tmp)).toBe(true);
  expect(existsSync(log)).toBe(true);
  const saved = readFileSync(log, 'utf8').split(/\r?\n/).filter((l, i, a) => i < a.length - 1 || l !== '');
  expect(saved.indexOf('first-line')).toBeGreaterThanOrEqual(0); // npm prints its own banner above it
  expect(saved.indexOf('first-line')).toBeLessThan(5);
  expect(saved[saved.length - 1]).toBe('last-line');
  expect(saved.length).toBeGreaterThanOrEqual(122);
  expect(saved.filter((l) => l.startsWith('FAIL case-')).length).toBe(100);
  expect(f.git('status', '--porcelain').toString()).toBe('');
});
