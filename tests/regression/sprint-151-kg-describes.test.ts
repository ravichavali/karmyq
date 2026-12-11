/**
 * Sprint 151 B3 (spec D6, ADR-109): `docs/concepts/<slug>.describes.json` sidecars declare which ADRs and concepts a
 * concept page describes. Task 6 pins the dependency-free reader and its date arithmetic; Task 7 adds the graph.
 */
export {}; // a module, so its top-level names do not collide with other suites'

/* eslint-disable @typescript-eslint/no-var-requires */
const describes = require('../../scripts/lib/describes');
const { generateDescribesReport } = require('../../scripts/feedback-loop');
const { FILE_SYMLINKS, itWhen } = require('./helpers/kg-cli');
/* eslint-enable @typescript-eslint/no-var-requires */

const {
  REVIEW_WINDOW_MONTHS, addMonthsClamped, isOverdue, isSidecarPath, latestReviewBy, pagePathFor, parseAsOf,
  parseDescribes,
} = describes;

const VALID = { describes: ['adr:054', 'concept:trust-score'], owner: 'ravichavali', checked: '2026-12-01', review_by: '2027-06-01' };
const text = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;
const iso = (date: Date) => date.toISOString().slice(0, 10);
const codes = (result: { problems: { code: string }[] }) => result.problems.map(problem => problem.code);

describe('Sprint 151 B3: the describes sidecar reader', () => {
  it('reads a valid sidecar', () => {
    const result = parseDescribes(text(VALID));
    expect(result.problems).toEqual([]);
    expect(result.sidecar).toEqual(VALID);
  });

  it('names the sidecar paths and their pages', () => {
    expect(isSidecarPath('docs/concepts/trust-score.describes.json')).toBe(true);
    expect(isSidecarPath('docs/concepts/nested/trust-score.describes.json')).toBe(false);
    expect(isSidecarPath('docs/concepts/trust-score.json')).toBe(false);
    expect(isSidecarPath('docs/guides/trust-score.describes.json')).toBe(false);
    expect(isSidecarPath('docs/concepts/.describes.json')).toBe(false);
    expect(pagePathFor('docs/concepts/trust-score.describes.json')).toBe('docs/concepts/trust-score.md');
  });

  it('rejects malformed JSON with the line of the first error, and nothing else', () => {
    const result = parseDescribes('{\n  "describes": [,\n}\n');
    expect(result.sidecar).toBeNull();
    expect(result.problems).toEqual([{ code: 'KG_DESCRIBES_JSON_INVALID', type: 'json.SYNTAX', line: 2, field: null }]);
  });

  it.each([
    ['an array', '[]\n'],
    ['null', 'null\n'],
    ['a string', '"adr:054"\n'],
  ])('rejects %s at the top level', (_label, body) => {
    expect(codes(parseDescribes(body))).toEqual(['KG_DESCRIBES_INVALID']);
    expect(parseDescribes(body).problems[0]).toMatchObject({ type: 'schema.DESCRIBES', field: null, line: null });
  });

  it('rejects unknown keys and missing keys by name', () => {
    expect(parseDescribes(text({ ...VALID, governs: ['adr:054'] })).problems)
      .toEqual([{ code: 'KG_DESCRIBES_INVALID', type: 'schema.DESCRIBES', line: null, field: 'unknown-key' }]);
    const { owner: _owner, ...noOwner } = VALID;
    expect(parseDescribes(text(noOwner)).problems)
      .toEqual([{ code: 'KG_DESCRIBES_INVALID', type: 'schema.DESCRIBES', line: null, field: 'owner' }]);
    expect(parseDescribes(text({ ...VALID, owner: '' })).problems.map((p: { field: string }) => p.field)).toEqual(['owner']);
  });

  it.each([['an ordinary key name', 'secret_token'], ['an unusual key', 'SECRET-token\nforged line']])('never echoes an unknown key: %s', (_label, planted) => {
    const { problems } = parseDescribes(text({ ...VALID, [planted]: true }));
    expect(problems).toEqual([{ code: 'KG_DESCRIBES_INVALID', type: 'schema.DESCRIBES', line: null, field: 'unknown-key' }]);
    expect(JSON.stringify(problems).toLowerCase()).not.toContain('secret');
    const report = generateDescribesReport({ stale: [], unreadable: [{ sidecar: 'docs/concepts/x.describes.json', code: problems[0].code, line: null, field: problems[0].field }] });
    expect(report).toContain('KG_DESCRIBES_INVALID (unknown-key)');
    expect(report.toLowerCase()).not.toContain('secret');
  });

  it.each([
    ['an empty list', []],
    ['a non-list', 'adr:054'],
    ['a duplicate target', ['adr:054', 'adr:054']],
    ['a Service target (outside PublicPage → Concept, ADR)', ['service:request-service']],
    ['an Event target', ['event:dibs_expired']],
    ['a page target', ['page:/docs/concepts/trust-score']],
    ['an ADR number with fewer than three digits', ['adr:54']],
    ['an upper-case concept slug', ['concept:Trust-Score']],
    ['a non-string', [54]],
  ])('rejects %s in describes', (_label, value) => {
    expect(parseDescribes(text({ ...VALID, describes: value })).problems.map((p: { field: string }) => p.field)).toEqual(['describes']);
  });

  it.each([
    ['a slash date', '2026/12/01'],
    ['an impossible date', '2026-02-31'],
    ['a timestamp', '2026-12-01T00:00:00Z'],
    ['a number', 20261201],
  ])('rejects %s in checked and review_by', (_label, value) => {
    expect(parseDescribes(text({ ...VALID, checked: value })).problems.map((p: { field: string }) => p.field)).toEqual(['checked']);
    expect(parseDescribes(text({ ...VALID, review_by: value })).problems.map((p: { field: string }) => p.field)).toEqual(['review_by']);
  });

  it('reports every problem, in key order', () => {
    expect(parseDescribes(text({ describes: [], owner: 1, checked: 'x', review_by: 'y', extra: true })).problems
      .map((p: { field: string }) => p.field)).toEqual(['describes', 'owner', 'checked', 'review_by', 'unknown-key']);
  });
});

describe('Sprint 151 D6: the review window is 6 calendar months, clamped to month end', () => {
  const at = (value: string) => new Date(`${value}T00:00:00Z`);

  it('is 6 months', () => {
    expect(REVIEW_WINDOW_MONTHS).toBe(6);
  });

  it.each([
    ['2026-12-01', '2027-06-01'],
    ['2026-08-31', '2027-02-28'],
    ['2027-08-31', '2028-02-29'],
    ['2026-03-31', '2026-09-30'],
    ['2026-07-31', '2027-01-31'],
    ['2026-01-29', '2026-07-29'],
  ])('allows %s up to %s', (checked, latest) => {
    expect(iso(latestReviewBy(at(checked)))).toBe(latest);
    expect(codes(parseDescribes(text({ ...VALID, checked, review_by: latest })))).toEqual([]);
    const dayAfter = iso(new Date(at(latest).getTime() + 86400000));
    expect(parseDescribes(text({ ...VALID, checked, review_by: dayAfter })).problems)
      .toEqual([{ code: 'KG_DESCRIBES_INVALID', type: 'schema.DESCRIBES', line: null, field: 'review_by' }]);
  });

  it('adds months in UTC, whatever the local time zone', () => {
    expect(iso(addMonthsClamped(at('2026-12-31'), 2))).toBe('2027-02-28');
    expect(iso(addMonthsClamped(at('2026-12-31'), 0))).toBe('2026-12-31');
  });

  it('rejects review_by before checked, and allows the same day', () => {
    expect(parseDescribes(text({ ...VALID, checked: '2026-12-01', review_by: '2026-11-30' })).problems
      .map((p: { field: string }) => p.field)).toEqual(['review_by']);
    expect(codes(parseDescribes(text({ ...VALID, checked: '2026-12-01', review_by: '2026-12-01' })))).toEqual([]);
  });

  it('is overdue only after review_by: not the day before, not the day itself', () => {
    const sidecar = { ...VALID, review_by: '2027-06-01' };
    expect(isOverdue(sidecar, at('2027-05-31'))).toBe(false);
    expect(isOverdue(sidecar, at('2027-06-01'))).toBe(false);
    expect(isOverdue(sidecar, at('2027-06-02'))).toBe(true);
  });

  it('parses --as-of as a UTC date and defaults to today in UTC', () => {
    expect(parseAsOf('2027-06-02')).toEqual({ date: at('2027-06-02'), text: '2027-06-02' });
    expect(parseAsOf(undefined, new Date('2027-06-02T23:59:59-08:00'))).toEqual({ date: at('2027-06-03'), text: '2027-06-03' });
    expect(parseAsOf('2027-02-30')).toBeNull();
    expect(parseAsOf('tomorrow')).toBeNull();
  });
});

describe('Sprint 151 B3: sidecars in the graph', () => {
  /* eslint-disable @typescript-eslint/no-var-requires */
  const { listSources } = require('../knowledge-graph/io');
  const { buildGraph, collectInputs } = require('../knowledge-graph/build');
  const { main } = require('../knowledge-graph/cli');
  const { kgFixture, put, stage } = require('./helpers/kg-cli');
  const { scratchDirs } = require('./helpers/workspaces');
  const fs = require('fs');
  const pathModule = require('path');
  /* eslint-enable @typescript-eslint/no-var-requires */

  const scratch = scratchDirs();
  afterAll(() => scratch.cleanup());

  const SIDECAR = 'docs/concepts/trust-score.describes.json';
  const SIDECAR_TEXT = text({ describes: ['adr:054', 'concept:reputation'], owner: 'ravichavali', checked: '2026-12-01', review_by: '2027-06-01' });

  // A concept page whose generated output is current, so the fixture has no unrelated PUBLIC_OUTPUT warnings.
  function page(root: string, sourcePath: string, outputPath: string, slug: string, body: string) {
    put(root, sourcePath, body);
    put(root, outputPath, JSON.stringify({ slug, title: slug, content: body }, null, 2));
    stage(root, sourcePath, outputPath);
  }

  function fixture(sidecar: string | null = SIDECAR_TEXT, { tracked = true } = {}): string {
    const root = kgFixture(scratch.make);
    page(root, 'docs/concepts/trust-score.md', 'apps/landing/src/data/docs/concepts/trust-score.json', 'trust-score', '# Trust score\n\nPlain words.\n');
    page(root, 'docs/concepts/reputation.md', 'apps/landing/src/data/docs/concepts/reputation.json', 'reputation', '# Reputation\n\nMore words.\n');
    page(root, 'docs/adr/ADR-054-trust.md', 'apps/landing/src/data/docs/concepts/adr-054-trust.json', 'adr-054-trust', '# ADR-054: Trust\n\n**Status**: Accepted\n');
    if (sidecar !== null) {
      put(root, SIDECAR, sidecar);
      if (tracked) stage(root, SIDECAR);
    }
    return root;
  }

  const graphOf = (root: string) => buildGraph(collectInputs(root));
  const sidecarEdges = (graph: { edges: { from: string; type: string; to: string; evidence: { path: string }[] }[] }) =>
    graph.edges.filter(edge => edge.type === 'describes' && edge.evidence.some(item => item.path.endsWith('.describes.json')));

  function run(root: string, args: string[]) {
    let stdout = '';
    let stderr = '';
    const status = main(args, {
      rootDir: root, env: {},
      stdout: { write: (chunk: string) => { stdout += chunk; return true; } },
      stderr: { write: (chunk: string) => { stderr += chunk; return true; } },
    });
    return { status, stdout, stderr };
  }

  it('lists exactly the tracked docs/concepts/*.describes.json files as sources', () => {
    expect(listSources('.', [
      SIDECAR, 'docs/concepts/trust-score.md', 'docs/concepts/trust-score.json', 'docs/concepts/nested/x.describes.json',
      'docs/guides/testing-guide.describes.json', 'docs/adr/ADR-054.describes.json', 'docs/concepts/.describes.json',
    ])).toEqual(['docs/concepts/trust-score.describes.json', 'docs/concepts/trust-score.md']);
  });

  it('adds describes edges from the page, evidenced at each target in the sidecar', () => {
    expect(sidecarEdges(graphOf(fixture()))).toEqual([
      { from: 'page:/docs/concepts/trust-score', type: 'describes', to: 'adr:054', evidence: [{ path: SIDECAR, line: 3 }] },
      { from: 'page:/docs/concepts/trust-score', type: 'describes', to: 'concept:reputation', evidence: [{ path: SIDECAR, line: 4 }] },
    ]);
  });

  it('stores checked and review_by as page attributes, and nothing date-dependent', () => {
    const graph = graphOf(fixture());
    const node = graph.nodes.find((n: { id: string }) => n.id === 'page:/docs/concepts/trust-score');
    expect(node.attributes).toEqual({ route: '/docs/concepts/trust-score', source: 'docs/concepts/trust-score.md', checked: '2026-12-01', review_by: '2027-06-01' });
    expect(graph.nodes.find((n: { id: string }) => n.id === 'page:/docs/concepts/reputation').attributes)
      .toEqual({ route: '/docs/concepts/reputation', source: 'docs/concepts/reputation.md' });
    expect(graph.diagnostics.filter((d: { code: string }) => d.code.startsWith('DESCRIBES'))).toEqual([]);
  });

  it('ignores an untracked sidecar', () => {
    const graph = graphOf(fixture(SIDECAR_TEXT, { tracked: false }));
    expect(sidecarEdges(graph)).toEqual([]);
    expect(graph.coverage.find((c: { family: string }) => c.family === 'describes')).toEqual({ family: 'describes', files: [], records: 0, complete: true });
  });

  it('reports coverage for the describes family', () => {
    expect(graphOf(fixture()).coverage.find((c: { family: string }) => c.family === 'describes'))
      .toEqual({ family: 'describes', files: [SIDECAR], records: 1, complete: true });
  });

  it('names an unknown target with the page and the target, and marks the family incomplete', () => {
    const graph = graphOf(fixture(text({ describes: ['adr:054', 'adr:999'], owner: 'o', checked: '2026-12-01', review_by: '2027-06-01' })));
    expect(graph.diagnostics.filter((d: { code: string }) => d.code.startsWith('DESCRIBES'))).toEqual([{
      code: 'DESCRIBES_TARGET_UNKNOWN',
      message: '/docs/concepts/trust-score declares adr:999, which names no graph node',
      evidence: [{ path: SIDECAR, line: 4 }],
      severity: 'warning',
    }]);
    expect(sidecarEdges(graph).map(edge => edge.to)).toEqual(['adr:054']);
    expect(graph.coverage.find((c: { family: string }) => c.family === 'describes').complete).toBe(false);
  });

  it('names a sidecar whose page has no node', () => {
    const root = fixture(null);
    put(root, 'docs/concepts/orphan.describes.json', SIDECAR_TEXT);
    stage(root, 'docs/concepts/orphan.describes.json');
    const graph = graphOf(root);
    expect(graph.diagnostics.filter((d: { code: string }) => d.code.startsWith('DESCRIBES'))).toEqual([{
      code: 'DESCRIBES_PAGE_MISSING',
      message: 'docs/concepts/orphan.describes.json declares targets for docs/concepts/orphan.md, which is not a published concept page',
      evidence: [{ path: 'docs/concepts/orphan.describes.json', line: 1 }],
      severity: 'warning',
    }]);
    expect(sidecarEdges(graph)).toEqual([]);
  });

  it.each([
    ['malformed JSON', '{\n  "describes": [,\n  "owner": "DO_NOT_DISCLOSE"\n}\n',
      'KG_DESCRIBES_JSON_INVALID docs/concepts/trust-score.describes.json:2 (json.SYNTAX)'],
    ['an invalid field', text({ describes: ['service:x'], owner: 'DO_NOT_DISCLOSE', checked: '2026-12-01', review_by: '2027-06-01' }),
      'KG_DESCRIBES_INVALID docs/concepts/trust-score.describes.json:- (schema.DESCRIBES)'],
  ])('fails kg check with exit 1 on a tracked sidecar with %s', (_label, body, line) => {
    const result = run(fixture(body), ['check']);
    expect(result.status).toBe(1);
    expect(result.stderr).toBe(`Knowledge graph failed: ${line}\n`);
    expect(`${result.stdout}${result.stderr}`).not.toContain('DO_NOT_DISCLOSE');
  });

  // A file symlink needs the symlink privilege on Windows; see FILE_SYMLINKS.
  itWhen(FILE_SYMLINKS)('reads a sidecar only through the source containment check', () => {
    const root = fixture(null);
    const outside = scratch.make('kg-outside-');
    fs.writeFileSync(pathModule.join(outside, 'secret.json'), SIDECAR_TEXT);
    fs.symlinkSync(pathModule.join(outside, 'secret.json'), pathModule.join(root, SIDECAR));
    stage(root, SIDECAR);
    const result = run(root, ['check']);
    expect(result.status).toBe(1);
    expect(result.stderr).toBe(`Knowledge graph failed: UNSAFE_SOURCE_PATH ${SIDECAR}:- (path.UNSAFE)\n`);
  });

  describe('--as-of', () => {
    const OVERDUE = `WARNING DESCRIBES_REVIEW_OVERDUE /docs/concepts/trust-score was due for review by 2027-06-01 (${SIDECAR}:1)`;

    it('writes identical graph bytes for two as-of dates', () => {
      const root = fixture();
      const graphPath = pathModule.join(root, 'docs/generated/knowledge-graph/graph.json');
      expect(run(root, ['build', '--as-of', '2026-12-11']).status).toBe(0);
      const first = fs.readFileSync(graphPath);
      expect(run(root, ['build', '--as-of', '2027-12-11']).status).toBe(0);
      expect(fs.readFileSync(graphPath).equals(first)).toBe(true);
      expect(first.toString()).not.toContain('2027-12-11');
    });

    it.each([
      ['2027-05-31', false],
      ['2027-06-01', false],
      ['2027-06-02', true],
    ])('on %s reports overdue: %s, and prints the date used', (asOf, overdue) => {
      const result = run(fixture(), ['check', '--as-of', asOf]);
      expect(result.status).toBe(0);
      expect(result.stdout).toContain(`Describes reviews as of ${asOf}: ${overdue ? 1 : 0} overdue\n`);
      expect(result.stdout.includes(OVERDUE)).toBe(overdue);
    });

    it('defaults to today in UTC and prints it', () => {
      const before = new Date().toISOString().slice(0, 10);
      const { stdout } = run(fixture(), ['check']);
      const after = new Date().toISOString().slice(0, 10);
      expect([before, after]).toContain(/Describes reviews as of (\d{4}-\d{2}-\d{2}): \d+ overdue\n/.exec(stdout)?.[1]);
    });

    it.each([
      [['check', '--as-of']],
      [['check', '--as-of', '2027-02-30']],
      [['check', '--as-of', 'tomorrow']],
      [['check', '--as-of', '2027-06-01', '--as-of', '2027-06-02']],
      [['check', '--when', '2027-06-01']],
    ])('exits 2 with usage for %j', args => {
      const result = run(fixture(null), args);
      expect(result.status).toBe(2);
      expect(result.stderr).toMatch(/^Usage: /);
      expect(result.stdout).toBe('');
    });
  });
});

describe('Sprint 151 B4: feedback:check stale-page warning and describes reviews', () => {
  /* eslint-disable @typescript-eslint/no-var-requires */
  const feedback = require('../../scripts/feedback-loop');
  const { execFileSync } = require('child_process');
  const fs = require('fs');
  const pathModule = require('path');
  const { put, stage } = require('./helpers/kg-cli');
  const { scratchDirs } = require('./helpers/workspaces');
  /* eslint-enable @typescript-eslint/no-var-requires */

  const scratch = scratchDirs();
  afterAll(() => scratch.cleanup());

  const TRUST = 'docs/concepts/trust-score.describes.json';
  const BAD = 'docs/concepts/broken.describes.json';
  const SECRET = 'do-not-print-this-text';
  const files: Record<string, string> = {
    [TRUST]: text(VALID),
    [BAD]: `{ "describes": ["${SECRET}"\n`,
    'docs/concepts/untracked.describes.json': text({ ...VALID, describes: ['adr:099'] }),
  };
  const read = (file: string) => {
    if (!(file in files)) throw new Error(`unexpected read of ${file}`);
    return files[file];
  };
  const tracked = [TRUST, BAD, 'docs/concepts/trust-score.md', 'docs/adr/ADR-054-trust.md'];
  const sidecars = () => feedback.readSidecars(tracked, read);

  it.each([
    ['docs/adr/ADR-054-trust.md', 'adr:054'], ['docs/adr/ADR-9-short.md', 'adr:009'],
    ['docs/concepts/trust-score.md', 'concept:trust-score'], ['docs/guides/profile-guide.md', 'concept:profile-guide'],
    ['docs/adr/README.md', null], [TRUST, null], ['docs/concepts/nested/x.md', null], ['services/a/src/x.ts', null],
  ])('maps %s to %s', (file, id) => {
    expect(feedback.describedNodeId(file)).toBe(id);
  });

  it('reads only the tracked sidecars it is given', () => {
    expect(sidecars().map((entry: { path: string }) => entry.path)).toEqual([BAD, TRUST]);
  });

  it('warns for each page whose declared target changed, from a supplied change set', () => {
    const result = feedback.detectStaleDescribedPages(['docs/adr/ADR-054-trust.md', 'docs/concepts/trust-score.md', 'README.md'], [], sidecars());
    expect(result.stale).toEqual([
      { page: 'docs/concepts/trust-score.md', sidecar: TRUST, target: 'adr:054', file: 'docs/adr/ADR-054-trust.md', deleted: false },
      { page: 'docs/concepts/trust-score.md', sidecar: TRUST, target: 'concept:trust-score', file: 'docs/concepts/trust-score.md', deleted: false },
    ]);
    expect(feedback.detectStaleDescribedPages(['README.md'], [], sidecars()).stale).toEqual([]);
  });

  it('keeps staged deletions for this section: deleting a declared ADR warns for the declaring page', () => {
    const result = feedback.detectStaleDescribedPages([], ['docs/adr/ADR-054-trust.md'], sidecars());
    expect(result.stale).toEqual([
      { page: 'docs/concepts/trust-score.md', sidecar: TRUST, target: 'adr:054', file: 'docs/adr/ADR-054-trust.md', deleted: true },
    ]);
    expect(feedback.generateDescribesReport(result)).toContain('describes adr:054, whose source docs/adr/ADR-054-trust.md is deleted');
  });

  it('reports a malformed sidecar as a warning only, without its text', () => {
    const result = feedback.detectStaleDescribedPages(['docs/adr/ADR-054-trust.md'], [], sidecars());
    expect(result.unreadable).toEqual([{ sidecar: BAD, code: 'KG_DESCRIBES_JSON_INVALID', line: 2, field: null }]);
    const report = feedback.generateDescribesReport(result);
    expect(report).toContain(`${BAD}:2  KG_DESCRIBES_JSON_INVALID`);
    expect(report).not.toContain(SECRET);
  });

  it('keeps each report entry on one line when a tracked path holds a control character', () => {
    const odd = 'docs/concepts/odd\nFORGED.describes.json';
    const report = feedback.generateDescribesReport({ stale: [], unreadable: [{ sidecar: odd, code: 'KG_DESCRIBES_JSON_INVALID', line: 1, field: null }] });
    expect(report).toContain('docs/concepts/odd\\x0aFORGED.describes.json:1  KG_DESCRIBES_JSON_INVALID');
    expect(report.split('\n').some((line: string) => line.startsWith('FORGED'))).toBe(false);
  });

  it('prints the as-of date on every run, and the overdue pages the day after review_by', () => {
    const asOf = (value: string) => parseAsOf(value);
    expect(feedback.generateReviewReport(sidecars(), asOf('2027-06-01'))).toBe('📅 Describes reviews as of 2027-06-01: 0 overdue\n');
    expect(feedback.generateReviewReport(sidecars(), asOf('2027-06-02'))).toBe(
      '📅 Describes reviews as of 2027-06-02: 1 overdue\n' +
      `  docs/concepts/trust-score.md was due for review by 2027-06-01 (${TRUST})\n`);
  });

  function runMain(argv: string[], changes: { status: string; path: string }[]) {
    const out: string[] = [];
    const err: string[] = [];
    const status = feedback.main(argv, {
      log: (line: string) => out.push(line), error: (line: string) => err.push(line),
      changes: () => changes, tracked: () => tracked, readFile: read, now: new Date('2026-12-11T12:00:00Z'),
    });
    return { status, stdout: out.join('\n'), stderr: err.join('\n') };
  }

  it('with nothing staged, still prints the date used and the overdue page; the default date is today in UTC', () => {
    const late = runMain(['--as-of', '2027-06-02'], []);
    expect(late.status).toBe(0);
    expect(late.stdout).toContain('No staged changes detected');
    expect(late.stdout).toContain('Describes reviews as of 2027-06-02: 1 overdue');
    expect(late.stdout).toContain('docs/concepts/trust-score.md was due for review by 2027-06-01');
    expect(late.stdout).not.toContain('May Be Stale');
    expect(runMain([], []).stdout).toContain('Describes reviews as of 2026-12-11: 0 overdue');
  });

  it('keeps the CONTEXT checks dropping deletions while the stale section uses them', () => {
    const result = runMain([], [{ status: 'D', path: 'docs/adr/ADR-054-trust.md' }, { status: 'D', path: 'services/a-service/src/routes/x.ts' }]);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('docs/concepts/trust-score.md describes adr:054, whose source docs/adr/ADR-054-trust.md is deleted');
    expect(result.stdout).not.toContain('API Changes Detected');
    expect(feedback.getChangedFiles([{ status: 'D', path: 'a.ts' }, { status: 'M', path: 'b.ts' }, { status: 'R100', path: 'c.ts' }])).toEqual(['b.ts', 'c.ts']);
  });

  it.each([[['--as-of']], [['--as-of', '2027-02-30']], [['--as-of', '2027-06-01', 'extra']], [['--other']]])('refuses %j with exit 2', argv => {
    const result = runMain(argv, []);
    expect(result.status).toBe(2);
    expect(result.stderr).toMatch(/^Usage: /);
    expect(result.stdout).toBe('');
  });

  const MODULES = [
    'scripts/feedback-loop.js', 'scripts/readability-check.js', 'scripts/lib/markdown-fences.js', 'scripts/lib/describes.js',
    'scripts/lib/exemption-registry.js', 'scripts/lib/json-error-line.js', 'scripts/lib/tracked-files.js',
  ];
  const ROOT = pathModule.resolve(__dirname, '..', '..');
  function repository(): string {
    const root = scratch.make('feedback-');
    execFileSync('git', ['init', '--quiet'], { cwd: root });
    for (const file of MODULES) put(root, file, fs.readFileSync(pathModule.join(ROOT, file), 'utf8'));
    put(root, TRUST, text(VALID));
    put(root, 'docs/concepts/trust-score.md', '# Trust score\n');
    put(root, 'docs/adr/ADR-054-trust.md', '# ADR-054: Trust\n');
    stage(root, ...MODULES, TRUST, 'docs/concepts/trust-score.md', 'docs/adr/ADR-054-trust.md');
    execFileSync('git', ['-c', 'user.name=fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '--quiet', '--no-verify', '-m', 'fixture'], { cwd: root });
    return root;
  }
  const cli = (root: string, args: string[]) => execFileSync(process.execPath, ['scripts/feedback-loop.js', ...args], { cwd: root, encoding: 'utf8', timeout: 30000 });

  it('the CLI, with nothing staged, prints the date used and the overdue page', () => {
    const output = cli(repository(), ['--as-of', '2027-06-02']);
    expect(output).toContain('No staged changes detected');
    expect(output).toContain('Describes reviews as of 2027-06-02: 1 overdue');
    expect(output).toContain(`docs/concepts/trust-score.md was due for review by 2027-06-01 (${TRUST})`);
  }, 40000);

  it('the CLI reads staged deletions from the staged diff for the stale section', () => {
    const root = repository();
    execFileSync('git', ['rm', '--quiet', 'docs/adr/ADR-054-trust.md'], { cwd: root });
    expect(cli(root, ['--as-of', '2027-01-01'])).toContain('describes adr:054, whose source docs/adr/ADR-054-trust.md is deleted');
  }, 40000);
});
