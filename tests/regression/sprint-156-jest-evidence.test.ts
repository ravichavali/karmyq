/**
 * Sprint 156: a named CI suite that did not execute must turn the check red.
 *
 * scripts/check-jest-suite-evidence.js proves each EXPLICITLY requested path executed at least one
 * test, from fresh Jest JSON. Expectations are the requested paths written once at the call site -
 * never Jest discovery. Covered here (DB-free):
 *  1. the pure checker over synthetic Jest JSON (missing sibling, skipped-only, load failure, wrong
 *     file, duplicates, malformed/stale input, Windows vs POSIX path spellings, drive letters,
 *     root-relative and UNC paths, and `..` and joins checked against path.win32.resolve);
 *  2. real Jest in a temp directory outside the repo: a deleted suite beside a passing one;
 *  3. the call sites (ci.yml landing step and scripts/run-destructive-reset-test.sh) pass one
 *     declared path array to BOTH `--runTestsByPath` and the checker, and the reset step is bounded.
 */
import { spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { JEST_BIN, ROOT, scratchDirs } from './helpers/workspaces';

const CHECKER = path.join(ROOT, 'scripts', 'check-jest-suite-evidence.js');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { checkEvidence } = require('../../scripts/check-jest-suite-evidence.js') as {
  checkEvidence: (a: {
    jsonText: string | null;
    since: number;
    cwd: string;
    requested: string[];
    platform?: string;
  }) => { ok: boolean; problems: string[] };
};

const CWD = '/repo/tests';
const A = 'regression/a.test.ts';
const B = 'regression/b.test.ts';

type Assertion = { status: string };
function suite(name: string, statuses: string[]) {
  return { name, assertionResults: statuses.map((status): Assertion => ({ status })) };
}
function results(startTime: number, ...suites: ReturnType<typeof suite>[]) {
  return JSON.stringify({ startTime, success: true, testResults: suites });
}
// `platform` is pinned (default 'linux') so every case means the same on a Windows host and on Linux CI.
function check(jsonText: string | null, requested: string[], since = 1000, cwd = CWD, platform = 'linux') {
  return checkEvidence({ jsonText, since, cwd, requested, platform });
}

describe('checkEvidence (pure)', () => {
  it('passes when every requested path executed at least one test', () => {
    const r = check(
      results(2000, suite('/repo/tests/regression/a.test.ts', ['passed']),
        suite('/repo/tests/regression/b.test.ts', ['failed', 'pending'])),
      [A, B]);
    expect(r).toEqual({ ok: true, problems: [] });
  });

  it('fails naming a requested path that has no result while its sibling passed', () => {
    const r = check(results(2000, suite('/repo/tests/regression/a.test.ts', ['passed'])), [A, B]);
    expect(r.ok).toBe(false);
    expect(r.problems).toEqual([`requested suite has no result (missing, deleted or not run): ${B}`]);
  });

  it('fails a suite whose tests were all skipped, pending or todo', () => {
    const r = check(
      results(2000, suite('/repo/tests/regression/a.test.ts', ['passed']),
        suite('/repo/tests/regression/b.test.ts', ['pending', 'todo', 'skipped'])),
      [A, B]);
    expect(r.ok).toBe(false);
    expect(r.problems).toEqual([`requested suite executed zero tests (skipped-only or failed to load): ${B}`]);
  });

  it('fails a suite that failed to load (no assertion results)', () => {
    const r = check(
      results(2000, suite('/repo/tests/regression/a.test.ts', ['passed']),
        suite('/repo/tests/regression/b.test.ts', [])),
      [A, B]);
    expect(r.ok).toBe(false);
    expect(r.problems).toEqual([`requested suite executed zero tests (skipped-only or failed to load): ${B}`]);
  });

  it('fails when the results hold a suite that was not requested (wrong file)', () => {
    const r = check(
      results(2000, suite('/repo/tests/regression/a.test.ts', ['passed']),
        suite('/repo/tests/regression/other.test.ts', ['passed'])),
      [A]);
    expect(r.ok).toBe(false);
    expect(r.problems).toEqual([
      'results contain a suite that was not requested: /repo/tests/regression/other.test.ts',
    ]);
  });

  it('fails a duplicated requested path', () => {
    const r = check(results(2000, suite('/repo/tests/regression/a.test.ts', ['passed'])), [A, `./${A}`]);
    expect(r.ok).toBe(false);
    expect(r.problems).toEqual([`requested path is duplicated: ./${A}`]);
  });

  it('fails when no paths are requested', () => {
    const r = check(results(2000, suite('/repo/tests/regression/a.test.ts', ['passed'])), []);
    expect(r.ok).toBe(false);
    expect(r.problems[0]).toBe('no suite paths were requested; nothing can be proven');
  });

  it('fails a missing, empty, malformed or non-Jest results file', () => {
    expect(check(null, [A]).problems).toEqual(['Jest results file is missing (Jest did not write it)']);
    expect(check('  \n', [A]).problems).toEqual(['Jest results file is empty']);
    expect(check('{not json', [A]).problems[0]).toMatch(/^Jest results file is not valid JSON: /);
    expect(check('{"hello":1}', [A]).problems[0]).toMatch(/^Jest results file is not Jest JSON output/);
    expect(check('[]', [A]).ok).toBe(false);
  });

  it('fails results older than the freshness bound', () => {
    const r = check(results(1500, suite('/repo/tests/regression/a.test.ts', ['passed'])), [A], 2000);
    expect(r.ok).toBe(false);
    expect(r.problems).toEqual([
      'Jest results are stale: startTime 1500 is before the freshness bound 2000',
    ]);
  });

  it('matches Windows-style absolute names against POSIX-style requested paths', () => {
    const winNames = results(2000,
      suite('C:\\repo\\tests\\regression\\a.test.ts', ['passed']),
      suite('c:\\repo\\tests\\regression\\b.test.ts', ['passed']));
    // Windows Jest output, relative request, Windows cwd.
    expect(check(winNames, [A, B], 1000, 'C:\\repo\\tests').ok).toBe(true);
    // Windows Jest output, relative request, POSIX-spelled cwd without a drive.
    expect(check(winNames, [A, B], 1000, '/repo/tests').ok).toBe(true);
    // POSIX Jest output, backslash request (relative to a drive-less cwd).
    const posix = results(2000, suite('/repo/tests/regression/a.test.ts', ['passed']));
    expect(check(posix, ['regression\\a.test.ts'], 1000, '/repo/tests').ok).toBe(true);
    // Absolute request spelled either way.
    expect(check(posix, ['C:\\repo\\tests\\regression\\a.test.ts'], 1000, '/x').ok).toBe(true);
    // Different file stays different.
    expect(check(posix, ['regression\\z.test.ts'], 1000, '/repo/tests').ok).toBe(false);
  });

  it('keeps POSIX paths case-sensitive', () => {
    const r = check(results(2000, suite('/repo/tests/regression/a.test.ts', ['passed'])),
      ['regression/A.test.ts']);
    expect(r.ok).toBe(false);
  });

  it('on win32 a drive-less cwd request matches a C:\\ Jest name that differs in case', () => {
    const names = results(2000, suite('C:\\Users\\X\\Tests\\Regression\\a.test.ts', ['passed']));
    expect(check(names, ['Regression/a.test.ts'], 1000, '/Users/x/tests', 'win32'))
      .toEqual({ ok: true, problems: [] });
    // Windows is case-insensitive, POSIX is not: the same spellings fail when the platform is linux.
    expect(check(names, ['Regression/a.test.ts'], 1000, '/Users/x/tests', 'linux').ok).toBe(false);
    // A genuinely different file still fails on win32.
    expect(check(names, ['Regression/b.test.ts'], 1000, '/Users/x/tests', 'win32').ok).toBe(false);
  });

  it('does not report POSIX paths that differ only in case as duplicates', () => {
    const r = check(results(2000, suite('/repo/tests/regression/a.test.ts', ['passed']),
      suite('/repo/tests/regression/A.test.ts', ['passed'])),
    [A, 'regression/A.test.ts']);
    expect(r).toEqual({ ok: true, problems: [] });
  });

  it('keeps the drive when both sides name one: a suite on another drive is a different file', () => {
    const onD = results(2000, suite('D:\\repo\\tests\\regression\\a.test.ts', ['passed']));
    // A relative request on a C: cwd (PR #360 round 1, P1-3: this used to pass).
    for (const platform of ['win32', 'linux']) {
      expect(check(onD, [A], 1000, 'C:/repo/tests', platform)).toEqual({
        ok: false,
        problems: [
          `requested suite has no result (missing, deleted or not run): ${A}`,
          'results contain a suite that was not requested: D:/repo/tests/regression/a.test.ts',
        ],
      });
    }
    // An absolute request on C: against a D: result.
    expect(check(onD, ['C:\\repo\\tests\\regression\\a.test.ts'], 1000, '/x', 'win32').ok).toBe(false);
    // The same drive in another case is still the same file, and a drive-less side still matches.
    expect(check(onD, [A], 1000, 'd:/repo/tests', 'win32')).toEqual({ ok: true, problems: [] });
    expect(check(onD, [A], 1000, '/repo/tests', 'win32')).toEqual({ ok: true, problems: [] });
    // Two requests on different drives are not duplicates.
    expect(check(onD, ['C:\\repo\\tests\\regression\\a.test.ts', 'D:\\repo\\tests\\regression\\a.test.ts'],
      1000, '/x', 'win32').problems).toEqual([
      'requested suite has no result (missing, deleted or not run): C:/repo/tests/regression/a.test.ts',
    ]);
  });

  // PR #360 round 2, P1-2: a root-relative path used to stay drive-less, so it matched evidence on any drive.
  it('puts a root-relative path on the cwd\'s drive: evidence on another drive is a different file', () => {
    const onD = results(2000, suite('D:/repo/tests/a.test.ts', ['passed']));
    for (const platform of ['win32', 'linux']) {
      for (const requested of ['/repo/tests/a.test.ts', '\\repo\\tests\\a.test.ts']) {
        expect(check(onD, [requested], 1000, 'C:/repo/tests', platform)).toEqual({
          ok: false,
          problems: [
            'requested suite has no result (missing, deleted or not run): /repo/tests/a.test.ts',
            'results contain a suite that was not requested: D:/repo/tests/a.test.ts',
          ],
        });
      }
    }
    // A root-relative result name is on the cwd's drive too.
    expect(check(results(2000, suite('/repo/tests/a.test.ts', ['passed'])), ['D:/repo/tests/a.test.ts'], 1000,
      'C:/repo/tests', 'win32').ok).toBe(false);
    // On the cwd's own drive it is the same file, so naming it both ways is a duplicate; on another drive it is not.
    const onC = results(2000, suite('C:\\repo\\tests\\a.test.ts', ['passed']));
    expect(check(onC, ['/repo/tests/a.test.ts'], 1000, 'C:/repo/tests', 'win32')).toEqual({ ok: true, problems: [] });
    expect(check(onC, ['/repo/tests/a.test.ts', 'c:/repo/tests/a.test.ts'], 1000, 'C:/repo/tests', 'win32').problems)
      .toEqual(['requested path is duplicated: c:/repo/tests/a.test.ts']);
    expect(check(onD, ['/repo/tests/a.test.ts', 'D:/repo/tests/a.test.ts'], 1000, 'C:/repo/tests', 'win32').problems)
      .toEqual(['requested suite has no result (missing, deleted or not run): /repo/tests/a.test.ts']);
    // A drive-less cwd names no drive, so the one-sided rule still applies, as for a relative path.
    expect(check(onD, ['/repo/tests/a.test.ts'], 1000, '/repo/tests', 'win32')).toEqual({ ok: true, problems: [] });
  });

  it('keeps a UNC path apart from a root-relative path on a drive', () => {
    const unc = results(2000, suite('\\\\server\\share\\repo\\a.test.ts', ['passed']));
    // A UNC request is not C:\server\share\..., nor a drive-less /server/share/...
    expect(check(results(2000, suite('C:\\server\\share\\repo\\a.test.ts', ['passed'])),
      ['\\\\server\\share\\repo\\a.test.ts'], 1000, 'C:/x', 'win32').ok).toBe(false);
    expect(check(unc, ['/server/share/repo/a.test.ts'], 1000, 'C:/x', 'win32').ok).toBe(false);
    expect(check(unc, ['/server/share/repo/a.test.ts'], 1000, '/x', 'win32').ok).toBe(false);
    // The same UNC path matches in either slash and case; on a UNC cwd, relative and root-relative requests land
    // under its share.
    expect(check(unc, ['//SERVER/share/repo/a.test.ts'], 1000, 'C:/x', 'win32')).toEqual({ ok: true, problems: [] });
    expect(check(unc, ['a.test.ts'], 1000, '\\\\server\\share\\repo', 'win32')).toEqual({ ok: true, problems: [] });
    expect(check(unc, ['/repo/a.test.ts'], 1000, '\\\\server\\share\\other', 'win32')).toEqual({ ok: true, problems: [] });
    expect(check(unc, ['/repo/a.test.ts'], 1000, '\\\\server\\other\\repo', 'win32').ok).toBe(false);
  });

  // PR #360 round 3, P1-1: `..` removed a UNC path's server or share, so `../../other` from //server/share/dir
  // accepted //server/other (another share) and rejected the right file. Siblings of the same class: a join onto a
  // drive root (`C:\` + `server/share/x`) read as UNC `//server/share/x`, and `\\server` with no share read as UNC.
  it('keeps a UNC path\'s server and share against `..`, as Windows does', () => {
    const one = (name: string) => results(2000, suite(name, ['passed']));
    expect(check(one('//server/share/other/a.test.ts'), ['../../other/a.test.ts'], 1000, '//server/share/dir', 'win32'))
      .toEqual({ ok: true, problems: [] });
    expect(check(one('//server/other/a.test.ts'), ['../../other/a.test.ts'], 1000, '//server/share/dir', 'win32').ok)
      .toBe(false);
    // The same on the result side and for an absolute request.
    expect(check(one('\\\\server\\share\\dir\\..\\..\\other\\a.test.ts'), ['//server/share/other/a.test.ts'], 1000,
      'C:/x', 'win32')).toEqual({ ok: true, problems: [] });
    expect(check(one('//server/other/a.test.ts'), ['//server/share/../other/a.test.ts'], 1000, 'C:/x', 'win32').ok)
      .toBe(false);
    // A relative request joined onto a root stays on that root.
    expect(check(one('\\\\server\\share\\a.test.ts'), ['server/share/a.test.ts'], 1000, 'C:\\', 'win32').ok).toBe(false);
    expect(check(one('C:\\server\\share\\a.test.ts'), ['server/share/a.test.ts'], 1000, 'C:\\', 'win32'))
      .toEqual({ ok: true, problems: [] });
    expect(check(one('/a.test.ts'), ['a.test.ts'], 1000, '/')).toEqual({ ok: true, problems: [] });
  });

  it('accepts exactly the file path.win32.resolve names, and no sibling on another share, server or drive', () => {
    // Only cwds that name a drive or a UNC share: Node fills a drive-less cwd from the host's own cwd.
    const cwds = ['C:/repo/tests', 'C:\\repo', 'C:/', '//server/share/dir', '\\\\server\\share',
      '//server//share/a/b', '//SERVER/Share/dir'];
    const requests = ['a.test.ts', '../a.test.ts', '../../x/a.test.ts', '../../../../a.test.ts', './b/../a.test.ts',
      'server/share/a.test.ts', '/a.test.ts', '/../a.test.ts', '\\x\\..\\..\\a.test.ts', '//server', '//server/',
      '///server/share/a.test.ts', '//server/share/a.test.ts', '//server/share/../a.test.ts',
      '//server/share/../../other/a.test.ts', '\\\\server\\share\\d\\..\\..\\a.test.ts', '//host/a.test.ts',
      'D:/a.test.ts', 'D:/../../a.test.ts', 'C:\\x\\..\\..\\a.test.ts'];
    const mismatches: string[] = [];
    for (const platform of ['win32', 'linux']) {
      for (const cwd of cwds) {
        for (const requested of requests) {
          const truth = path.win32.resolve(cwd, requested);
          const unc = /^\\\\([^\\]+)\\([^\\]+)(.*)$/.exec(truth);
          const drive = /^([A-Za-z]):(.*)$/.exec(truth);
          const siblings = unc
            ? [`\\\\${unc[1]}\\elsewhere${unc[3]}`, `\\\\elsewhere\\${unc[2]}${unc[3]}`, `\\\\${unc[1]}${unc[3]}`,
              `C:\\${unc[1]}\\${unc[2]}${unc[3]}`]
            : [`${drive![1].toUpperCase() === 'Y' ? 'Z' : 'Y'}:${drive![2]}`, `\\\\server\\share${drive![2]}`];
          const run = (name: string) => check(results(2000, suite(name, ['passed'])), [requested], 1000, cwd, platform).ok;
          if (!run(truth)) mismatches.push(`${platform} ${cwd} + ${requested}: rejects ${truth}`);
          for (const s of siblings.filter(run)) mismatches.push(`${platform} ${cwd} + ${requested}: accepts ${s}`);
        }
      }
    }
    expect(mismatches).toEqual([]);
  });

  it('treats Windows-style paths that differ only in case as the same file (a duplicate)', () => {
    const r = check(results(2000, suite('C:\\repo\\tests\\regression\\a.test.ts', ['passed'])),
      ['C:\\repo\\tests\\regression\\a.test.ts', 'c:\\REPO\\tests\\regression\\A.test.ts']);
    expect(r.ok).toBe(false);
    expect(r.problems).toEqual(['requested path is duplicated: c:/REPO/tests/regression/A.test.ts']);
  });
});

describe('real Jest in a temp directory (end to end)', () => {
  const scratch = scratchDirs();
  let dir: string;

  beforeAll(() => {
    dir = scratch.make('karmyq-jest-evidence-');
    fs.writeFileSync(path.join(dir, 'jest.config.js'),
      "module.exports = { rootDir: __dirname, testEnvironment: 'node', testMatch: ['**/*.spec.js'] };\n");
    fs.writeFileSync(path.join(dir, 'one.spec.js'), "test('one', () => { expect(1).toBe(1); });\n");
    fs.writeFileSync(path.join(dir, 'two.spec.js'), "test('two', () => { expect(2).toBe(2); });\n");
    fs.writeFileSync(path.join(dir, 'skipped.spec.js'), "test.skip('skipped', () => {});\n");
  });
  afterAll(() => scratch.cleanup());

  function runJest(requested: string[], outName: string) {
    const out = path.join(dir, outName);
    fs.rmSync(out, { force: true });
    const since = Date.now();
    const jest = spawnSync(process.execPath,
      [JEST_BIN, '--config', path.join(dir, 'jest.config.js'), '--runTestsByPath', ...requested,
        '--json', '--outputFile', out],
      { cwd: dir, encoding: 'utf8', timeout: 120000 });
    const checker = spawnSync(process.execPath,
      [CHECKER, '--results', out, '--since', String(since), '--', ...requested],
      { cwd: dir, encoding: 'utf8' });
    return { jest, checker, out };
  }

  it('passes when every requested file is present and runs', () => {
    const { jest, checker } = runJest(['one.spec.js', 'two.spec.js'], 'ok.json');
    expect(jest.status).toBe(0);
    expect(checker.stderr).toBe('');
    expect(checker.status).toBe(0);
    expect(checker.stdout).toContain('OK 2 requested suite(s)');
  });

  it('fails naming a deleted suite even though Jest passes on the sibling', () => {
    const { jest, checker } = runJest(['one.spec.js', 'deleted.spec.js'], 'missing.json');
    // Jest alone is NOT the safety net here: Jest reports a deleted path as a zero-assertion suite result.
    expect(typeof jest.status).toBe('number');
    expect(checker.status).toBe(1);
    expect(checker.stderr).toContain(
      'requested suite executed zero tests (skipped-only or failed to load): deleted.spec.js');
  });

  it('fails a skipped-only suite that Jest itself reports as passing', () => {
    const { jest, checker } = runJest(['one.spec.js', 'skipped.spec.js'], 'skipped.json');
    expect(jest.status).toBe(0);
    expect(checker.status).toBe(1);
    expect(checker.stderr).toContain(
      'requested suite executed zero tests (skipped-only or failed to load): skipped.spec.js');
  });

  it('fails stale results left by an earlier run', () => {
    const { out } = runJest(['one.spec.js'], 'stale.json');
    const later = Date.now() + 60000;
    const checker = spawnSync(process.execPath,
      [CHECKER, '--results', out, '--since', String(later), '--', 'one.spec.js'],
      { cwd: dir, encoding: 'utf8' });
    expect(checker.status).toBe(1);
    expect(checker.stderr).toContain('Jest results are stale');
  });

  it('reports an unreadable results file by its error code, not as empty', () => {
    // A directory is readable as a path but not as a file: EISDIR on every platform.
    const checker = spawnSync(process.execPath,
      [CHECKER, '--results', dir, '--since', '0', '--', 'one.spec.js'], { cwd: dir, encoding: 'utf8' });
    expect(checker.status).toBe(1);
    expect(checker.stderr).toContain('FAIL Jest results file is unreadable (EISDIR)');
    expect(checker.stderr).not.toContain('is empty');
  });

  it('resolves a relative --cwd against the process cwd', () => {
    const { out } = runJest(['one.spec.js'], 'rel.json');
    const since = String(Date.now() - 600000);
    const checker = spawnSync(process.execPath,
      [CHECKER, '--results', out, '--since', since, '--cwd', '.', '--', 'one.spec.js'],
      { cwd: dir, encoding: 'utf8' });
    expect(checker.stderr).toBe('');
    expect(checker.status).toBe(0);
  });

  it('exits 2 on an invalid invocation', () => {
    const checker = spawnSync(process.execPath, [CHECKER, '--', 'one.spec.js'], { encoding: 'utf8' });
    expect(checker.status).toBe(2);
  });
});

describe('named-suite call sites bind one declared path array to Jest and the checker', () => {
  const ci = fs.readFileSync(path.join(ROOT, '.github/workflows/ci.yml'), 'utf8');
  const resetScript = fs.readFileSync(path.join(ROOT, 'scripts/run-destructive-reset-test.sh'), 'utf8');

  function declaredSuites(text: string): string[] {
    const decls = [...text.matchAll(/^\s*SUITES=\(([^)]*)\)/gm)];
    expect(decls).toHaveLength(1); // declared ONCE per call site
    return decls[0][1].trim().split(/\s+/);
  }
  function expectBound(text: string) {
    expect(text).toMatch(/--runTestsByPath\s+"\$\{SUITES\[@\]\}"/);
    expect(text).toMatch(/check-jest-suite-evidence\.js[^\n]*--\s+"\$\{SUITES\[@\]\}"/);
    expect(text).toMatch(/--json\s+--outputFile/);
    expect(text).toMatch(/--since\s+"\$SINCE"/);
    expect(text).not.toMatch(/--listTests/);
    expect(text).not.toMatch(/--testPathPatterns/);
  }

  it('landing step names the exact suites', () => {
    const start = ci.indexOf('- name: Verify landing production CSS and ADR display gate');
    expect(start).toBeGreaterThan(-1);
    const step = ci.slice(start, ci.indexOf('\n  # Integration tests', start));
    expect(declaredSuites(step)).toEqual([
      'regression/landing-production-css.test.ts',
      'regression/sprint-149-adr-plain-display.test.ts',
      'regression/sprint-162-landing-rendered.test.ts',
    ]);
    expect(step).toMatch(/REQUIRE_LANDING_BUILD: '1'/);
    expect(step).toContain('--verbose');
    expectBound(step);
    for (const p of declaredSuites(step)) {
      expect(fs.existsSync(path.join(ROOT, 'tests', p))).toBe(true);
    }
  });

  it('reset script names the exact destructive suite', () => {
    expect(declaredSuites(resetScript)).toEqual(['destructive/sprint-117-demo-reset.integration.test.ts']);
    expect(resetScript).toMatch(/--config jest\.destructive\.config\.js/);
    expectBound(resetScript);
    expect(fs.existsSync(path.join(ROOT, 'tests', 'destructive/sprint-117-demo-reset.integration.test.ts')))
      .toBe(true);
  });

  it('reset CI step runs the script, bounded by timeout-minutes: 20, with the job teardown intact', () => {
    const start = ci.indexOf('- name: Sprint 117 curated reset integration');
    expect(start).toBeGreaterThan(-1);
    const step = ci.slice(start, ci.indexOf('- name: Upload test results', start));
    expect(step).toMatch(/timeout-minutes: 20\b/);
    expect(step).toContain('bash scripts/run-destructive-reset-test.sh');
    expect(ci).toMatch(/down -v/);
  });

  it('fails the step on either the Jest status or the checker status', () => {
    for (const text of [resetScript, ci.slice(ci.indexOf('- name: Verify landing production CSS'))]) {
      expect(text).toMatch(/\|\|\s*jest_status=\$\?/);
      expect(text).toMatch(/\|\|\s*evidence_status=\$\?/);
      // The Jest status must still fail the step (the checker counts failed tests as executed), then the checker's.
      expect(text).toMatch(/\[ "\$jest_status" -eq 0 \] \|\| exit "\$jest_status"\s*\n\s*exit "\$evidence_status"/);
    }
  });
});
