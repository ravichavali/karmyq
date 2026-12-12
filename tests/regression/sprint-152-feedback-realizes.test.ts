// Sprint 152 PR B, Task B8 (spec B4; AC6, AC7, AC7a; Codex R1-9, R5-3, R6-4): `feedback:check` reads ADR link files
// with the dependency-free reader. A staged change inside a declared scope or to a declared symbol's file prints the
// ADR line; link files past review_by are listed as overdue; nothing is a failure, and the graph is never built.
export {}; // a module, so its top-level names do not collide with other suites'

/* eslint-disable @typescript-eslint/no-var-requires */
const fs = require('fs');
const pathModule = require('path');
const feedback = require('../../scripts/feedback-loop');
const { parseAsOf } = require('../../scripts/lib/describes');
const { put, stage } = require('./helpers/kg-cli');
const { FEEDBACK_MODULES, feedbackRepository, runFeedback } = require('./helpers/feedback-cli');
const { ROOT, scratchDirs } = require('./helpers/workspaces');
/* eslint-enable @typescript-eslint/no-var-requires */

const scratch = scratchDirs();
afterAll(() => scratch.cleanup());

const LINK = 'docs/adr/ADR-001-request-parser.realizes.json';
const OTHER = 'docs/adr/ADR-002-requests-route.realizes.json';
const BROKEN = 'docs/adr/ADR-003-broken.realizes.json';
const PARSER = 'apps/frontend/src/lib/requestParser.ts';
const ROUTE = 'services/request-service/src/routes/requests.ts';
const review = { owner: 'ravichavali', checked: '2026-12-11', review_by: '2027-06-11' };
const text = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;
const files: Record<string, string> = {
  [LINK]: text({ paths: ['apps/frontend/src/lib/'], symbols: [{ path: PARSER, name: 'parseRequestDescription' }], ...review }),
  [OTHER]: text({ paths: [ROUTE], ...review, checked: '2026-11-01', review_by: '2027-05-01' }),
  [BROKEN]: '{ "paths": ["do-not-print-this-text"\n',
};
// Each link file's ADR is tracked, as in the repository; a link file without one is an orphan (code review, PR B).
const ADR_FILES = ['docs/adr/ADR-001-request-parser.md', 'docs/adr/ADR-002-requests-route.md', 'docs/adr/ADR-003-broken.md'];
const tracked = [...Object.keys(files), ...ADR_FILES];
const read = (file: string) => {
  if (!(file in files)) throw new Error('missing');
  return files[file];
};
const links = () => feedback.readLinkFiles(tracked, read);

function runMain(argv: string[], changes: { status: string; path: string; from?: string }[]) {
  const out: string[] = [];
  const err: string[] = [];
  const status = feedback.main(argv, {
    log: (line: string) => out.push(line), error: (line: string) => err.push(line),
    changes: () => changes, tracked: () => tracked, readFile: read, now: new Date('2026-12-11T12:00:00Z'),
  });
  return { status, stdout: out.join('\n'), stderr: err.join('\n') };
}

describe('Sprint 152 B8 changed code an ADR describes (AC6)', () => {
  test('a change inside a declared scope, and to an exact-file entry, names the ADR and its link file', () => {
    const { changed } = feedback.detectRealizedChanges([PARSER, ROUTE], [], links());
    expect(changed).toEqual([
      { adr: 'ADR-001', link: LINK, file: PARSER, deleted: false },
      { adr: 'ADR-002', link: OTHER, file: ROUTE, deleted: false },
    ]);
  });

  test.each([
    ['a sibling directory sharing the prefix', 'apps/frontend/src/library/requestParser.ts'],
    ['the scope directory\'s parent', 'apps/frontend/src/main.ts'],
    ['a file beside an exact-file entry', 'services/request-service/src/routes/requests.test.ts'],
    ['a longer name beside an exact-file entry', 'services/request-service/src/routes/requests.tsx'],
  ])('%s prints nothing', (_label, file) => {
    expect(feedback.detectRealizedChanges([file], [], links()).changed).toEqual([]);
  });

  test('a deletion is reported as deleted', () => {
    expect(feedback.detectRealizedChanges([], [ROUTE], links()).changed)
      .toEqual([{ adr: 'ADR-002', link: OTHER, file: ROUTE, deleted: true }]);
  });

  test('the report says the ADR describes the code, and lists a link file that does not parse by code and line only', () => {
    const report = feedback.generateRealizesReport(feedback.detectRealizedChanges([PARSER], [ROUTE], links()));
    expect(report).toBe(
      '🧭 ADRs That Describe Changed Code (advisory):\n' +
      `  ADR-001 describes this code; check it still holds: ${PARSER} changed (${LINK})\n` +
      `  ADR-002 describes this code; check it still holds: ${ROUTE} is deleted (${OTHER})\n` +
      '\n' +
      '⚠️  ADR Link Files That Do Not Parse (advisory here; kg check fails on them):\n' +
      `  ${BROKEN}:2  KG_REALIZES_JSON_INVALID\n` +
      '\n');
    expect(report).not.toContain('do-not-print-this-text');
  });

  test('a path holding a control character is escaped and cannot forge a line', () => {
    const odd = 'apps/frontend/src/lib/odd\nFORGED.ts';
    const report = feedback.generateRealizesReport(feedback.detectRealizedChanges([odd], [], links()));
    expect(report).toContain('apps/frontend/src/lib/odd\\x0aFORGED.ts changed');
    expect(report.split('\n').some((line: string) => line.startsWith('FORGED'))).toBe(false);
  });

  test('no match and no broken file: no section', () => {
    const clean = feedback.readLinkFiles([LINK, ADR_FILES[0]], read);
    expect(feedback.generateRealizesReport(feedback.detectRealizedChanges(['README.md'], [], clean))).toBe('');
  });
});

describe('Sprint 152 B8 link file reviews (AC7)', () => {
  const asOf = (value: string) => parseAsOf(value);
  test('a link file past review_by is listed with the date used; one due on the date is not', () => {
    expect(feedback.generateLinkReviewReport(links(), asOf('2027-05-01'))).toBe('📅 ADR link file reviews as of 2027-05-01: 0 overdue\n');
    expect(feedback.generateLinkReviewReport(links(), asOf('2027-05-02'))).toBe(
      '📅 ADR link file reviews as of 2027-05-02: 1 overdue\n' +
      `  ADR-002's link file was due for review by 2027-05-01 (${OTHER})\n`);
    expect(feedback.generateLinkReviewReport(links(), asOf('2027-06-12'))).toContain(': 2 overdue\n');
  });
});

describe('Sprint 152 B8 the feedback:check entry point (AC6, AC7, AC7a)', () => {
  test('in-process: a staged change to the declared path prints the ADR line and exits 0; reviews print every run', () => {
    const result = runMain([], [{ status: 'M', path: PARSER }]);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain(`ADR-001 describes this code; check it still holds: ${PARSER} changed (${LINK})`);
    expect(result.stdout).toContain('📅 ADR link file reviews as of 2026-12-11: 0 overdue');
    expect(runMain(['--as-of', '2027-05-02'], []).stdout).toContain('ADR link file reviews as of 2027-05-02: 1 overdue');
  });

  test('the module list matches the entry point\'s relative require closure, which never reaches the graph builder', () => {
    const seen = new Set<string>();
    const visit = (relativePath: string): void => {
      if (seen.has(relativePath)) return;
      seen.add(relativePath);
      const source = fs.readFileSync(pathModule.join(ROOT, relativePath), 'utf8');
      for (const match of source.matchAll(/require\(\s*['"]([^'"]+)['"]\s*\)/g)) {
        if (!match[1].startsWith('.')) continue;
        const base = pathModule.join(pathModule.dirname(relativePath), match[1]);
        const resolved = [base, `${base}.js`].find(candidate => fs.existsSync(pathModule.join(ROOT, candidate)) &&
          fs.statSync(pathModule.join(ROOT, candidate)).isFile());
        expect(resolved).toBeDefined();
        visit((resolved as string).split(pathModule.sep).join('/'));
      }
    };
    visit('scripts/feedback-loop.js');
    expect([...seen].sort()).toEqual([...FEEDBACK_MODULES].sort());
    expect([...seen].some(file => file.startsWith('tests/knowledge-graph/'))).toBe(false);
  });

  test('a link file that names no tracked ADR is listed as an orphan, never as "null describes this code"', () => {
    const readme = 'docs/adr/README.realizes.json';
    const stray = 'docs/adr/ADR-004-untracked.realizes.json';
    const empty = 'docs/adr/.realizes.json'; // an empty stem (Codex PR B round 2)
    const extra = [readme, stray, empty];
    const body = files[OTHER];
    const entries = feedback.readLinkFiles([...tracked, ...extra], (file: string) => (extra.includes(file) ? body : read(file)));
    const orphans = entries.filter((entry: { problems: { code: string }[] }) => entry.problems.some(p => p.code === 'KG_REALIZES_ORPHAN'));
    expect(orphans.map((entry: { path: string }) => entry.path)).toEqual([empty, stray, readme]);
    const report = feedback.generateRealizesReport(feedback.detectRealizedChanges([ROUTE], [], entries));
    expect(report).not.toContain('null');
    expect(report).toContain(`  ${readme}:1  KG_REALIZES_ORPHAN\n`);
    expect(report).toContain(`  ${empty}:1  KG_REALIZES_ORPHAN\n`);
  });

  test('a rename reports its old path as deleted; a copy keeps its source (code review, PR B)', () => {
    expect(feedback.deletedPaths([
      { status: 'R100', path: 'apps/frontend/src/lib/parser.ts', from: PARSER },
      { status: 'C075', path: 'apps/frontend/src/lib/copy.ts', from: ROUTE },
      { status: 'D', path: 'services/x.ts' },
      { status: 'M', path: 'services/y.ts' },
    ])).toEqual([PARSER, 'services/x.ts']);
    const result = runMain([], [{ status: 'R100', path: 'apps/mobile/parser.ts', from: PARSER }]);
    expect(result.stdout).toContain(`ADR-001 describes this code; check it still holds: ${PARSER} is deleted (${LINK})`);
  });

  test('the CLI in a scratch repo: git mv of a declared file prints the old path as deleted', () => {
    const root = feedbackRepository(scratch.make, {
      [LINK]: files[LINK], [`docs/adr/ADR-001-request-parser.md`]: '# ADR-001: Request parser\n\n**Status**: Accepted\n',
      [PARSER]: 'export function parseRequestDescription(text: string) { return text; }\n',
    });
    require('child_process').execFileSync('git', ['mv', PARSER, 'apps/frontend/src/parser.ts'], { cwd: root });
    const output = runFeedback(root, ['--as-of', '2027-06-12']);
    expect(output).toContain(`ADR-001 describes this code; check it still holds: ${PARSER} is deleted (${LINK})`);
  }, 40000);

  test('the CLI in a scratch repo: a staged change prints the ADR line, exits 0, and writes no graph.json', () => {
    const root = feedbackRepository(scratch.make, {
      [LINK]: files[LINK], [`docs/adr/ADR-001-request-parser.md`]: '# ADR-001: Request parser\n\n**Status**: Accepted\n',
      [PARSER]: 'export function parseRequestDescription(text: string) { return text; }\n',
    });
    put(root, PARSER, 'export function parseRequestDescription(text: string) { return text.trim(); }\n');
    stage(root, PARSER);
    const output = runFeedback(root, ['--as-of', '2027-06-12']); // execFileSync throws on a non-zero exit
    expect(output).toContain(`ADR-001 describes this code; check it still holds: ${PARSER} changed (${LINK})`);
    expect(output).toContain('ADR link file reviews as of 2027-06-12: 1 overdue');
    expect(fs.existsSync(pathModule.join(root, 'docs/generated'))).toBe(false);
    expect(fs.existsSync(pathModule.join(root, 'tests'))).toBe(false);
  }, 40000);
});
