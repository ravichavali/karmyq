// Sprint 152 PR B (ADR-110): the demo link file `docs/demo/curated-stories.demonstrates.json`. Task B3 tests the reader;
// Task B7 adds the graph edges, the DEMONSTRATES_* warnings and `kg demos`.
const { parseDemonstrates } = require('../../scripts/lib/demonstrates') as {
  parseDemonstrates(text: string): {
    links: null | { stories: { key: string; line: number; targets: { value: string; line: number }[] }[]; owner: string; checked: string; review_by: string };
    problems: { code: string; type: string; line: number | null; field: string | null }[];
  };
};

const VALID = {
  stories: {
    'onehop.maria': ['concept:trust-network', 'adr:035'],
    'privacy.ordinary': ['concept:privacy'],
  },
  owner: 'ravichavali',
  checked: '2026-12-11',
  review_by: '2027-06-11',
};
const text = (value: unknown) => JSON.stringify(value, null, 2);
const fields = (overrides: Record<string, unknown>) => parseDemonstrates(text({ ...VALID, ...overrides })).problems.map(p => p.field);

describe('Sprint 152 B3 demo link reader', () => {
  test('a valid file parses with a line for each story and target', () => {
    const { links, problems } = parseDemonstrates(text(VALID));
    expect(problems).toEqual([]);
    expect(links!.stories).toEqual([
      { key: 'onehop.maria', line: 3, targets: [{ value: 'concept:trust-network', line: 4 }, { value: 'adr:035', line: 5 }] },
      { key: 'privacy.ordinary', line: 7, targets: [{ value: 'concept:privacy', line: 8 }] },
    ]);
  });

  test.each([
    ['an empty target list', { 'onehop.maria': [] }],
    ['a duplicate target', { 'onehop.maria': ['adr:035', 'adr:035'] }],
    ['a target of the wrong type', { 'onehop.maria': ['service:request-service'] }],
    ['a malformed story key', { 'One Hop': ['adr:035'] }],
    ['a non-array value', { 'onehop.maria': 'adr:035' }],
  ])('stories with %s are rejected', (_name, stories) => {
    expect(fields({ stories })).toEqual(['stories']);
  });

  test('an empty stories map is rejected; one story is enough', () => {
    expect(fields({ stories: {} })).toEqual(['stories']);
    expect(fields({ stories: { 'skills.visible': ['adr:035'] } })).toEqual([]);
  });

  test('owner and the review window are checked as in a link file', () => {
    expect(fields({ owner: '' })).toEqual(['owner']);
    expect(fields({ review_by: '2027-06-12' })).toEqual(['review_by']);
  });

  test('an unknown key is the fixed label only; invalid JSON reports its line', () => {
    const result = parseDemonstrates(text({ ...VALID, private_note: 'x' }));
    expect(result.problems).toEqual([{ code: 'KG_DEMONSTRATES_INVALID', type: 'schema.DEMONSTRATES', line: 14, field: 'unknown-key' }]);
    expect(JSON.stringify(result)).not.toContain('private_note');
    expect(parseDemonstrates('{\n  "stories": {,\n}').problems)
      .toEqual([{ code: 'KG_DEMONSTRATES_JSON_INVALID', type: 'json.SYNTAX', line: 2, field: null }]);
  });
});

// Sprint 152 PR B, Task B7 (spec B6; AC9, AC10): demonstrates edges, the DEMONSTRATES_* warnings, `kg demos`, and
// impact from an ADR or concept to the stories that show it.
describe('Sprint 152 B7 demo links in the graph', () => {
  /* eslint-disable @typescript-eslint/no-var-requires */
  const { buildGraph, collectInputs } = require('../knowledge-graph/build');
  const { impactOf, renderImpact } = require('../knowledge-graph/impact');
  const { kgFixture, put, runKgInProcess, stage } = require('./helpers/kg-cli');
  const { scratchDirs } = require('./helpers/workspaces');
  /* eslint-enable @typescript-eslint/no-var-requires */
  type Evidence = { path: string; line: number };
  type Graph = {
    edges: { from: string; type: string; to: string; evidence: Evidence[] }[];
    diagnostics: { code: string; message: string; evidence: Evidence[] }[];
    coverage: { family: string; files: string[]; records: number; complete: boolean }[];
  };

  const scratch = scratchDirs();
  afterAll(() => scratch.cleanup());

  const DEMO = 'docs/demo/curated-stories.demonstrates.json';
  const MANIFEST = 'services/simulation-service/src/fixtures/curatedDemo/manifest.ts';
  const manifest = [
    'const CURATED_EXPECTATIONS = [',
    "  { key: 'onehop.maria', description: 'Maria shows one-hop neighbors.', kind: 'one-hop-floor', value: 4 },",
    "  { key: 'privacy.ordinary', description: 'Ordinary requests stay private.', kind: 'privacy', value: 1 },",
    "  { key: 'reciprocal.maria-helper', description: 'Maria and Elena see a path.', kind: 'reciprocal-topology' },",
    '];',
    'export const CURATED_DEMO_MANIFEST = { expectedBehaviors: CURATED_EXPECTATIONS };',
  ].join('\n');
  const review = { owner: 'ravichavali', checked: '2026-12-11', review_by: '2027-06-11' };
  // Lines: 3 onehop.maria (4 concept:trust, 5 adr:035); 7 privacy.ordinary (8 concept:ghost, 9 adr:020);
  // 11 ghost.story (12 concept:trust).
  const MESSY = {
    stories: {
      'onehop.maria': ['concept:trust', 'adr:035'],
      'privacy.ordinary': ['concept:ghost', 'adr:020'],
      'ghost.story': ['concept:trust'],
    },
    ...review,
  };
  const CLEAN = { stories: { 'onehop.maria': ['concept:trust', 'adr:035'] }, ...review };

  function fixture(links: unknown | null, adr020 = 'Superseded by ADR-035'): string {
    const root = kgFixture(scratch.make);
    const files: Record<string, string> = {
      [MANIFEST]: manifest,
      'docs/concepts/trust.md': '# Trust\n',
      'docs/concepts/privacy.md': '# Privacy\n',
      'docs/concepts/mesh.md': '# Mesh\n',
      'docs/adr/ADR-035-trust.md': '# ADR-035: Trust\n\n**Status**: Accepted\n',
      'docs/adr/ADR-020-old.md': `# ADR-020: Old\n\n**Status**: ${adr020}\n`,
      ...(links === null ? {} : { [DEMO]: `${JSON.stringify(links, null, 2)}\n` }),
    };
    for (const [path, body] of Object.entries(files)) put(root, path, body);
    stage(root, ...Object.keys(files));
    return root;
  }
  const graphOf = (root: string): Graph => buildGraph(collectInputs(root));
  const demoEdges = (graph: Graph) => graph.edges.filter(edge => edge.type === 'demonstrates')
    .map(edge => [edge.from, edge.to, edge.evidence]);
  const demoWarnings = (graph: Graph) => graph.diagnostics.filter(item => item.code.startsWith('DEMONSTRATES_'))
    .map(item => [item.code, item.message, item.evidence]);

  test('a clean demo link file gives one demonstrates edge per target, at the target\'s line, and no warning', () => {
    const graph = graphOf(fixture(CLEAN));
    expect(demoEdges(graph)).toEqual([
      ['demo-story:onehop.maria', 'adr:035', [{ path: DEMO, line: 5 }]],
      ['demo-story:onehop.maria', 'concept:trust', [{ path: DEMO, line: 4 }]],
    ]);
    expect(demoWarnings(graph)).toEqual([]);
    expect(graph.coverage.find(item => item.family === 'demonstrates'))
      .toEqual({ family: 'demonstrates', files: [DEMO], records: 1, complete: true });
  });

  test('an unknown story, an unknown target and a superseded ADR each warn at their own line (AC9)', () => {
    const graph = graphOf(fixture(MESSY));
    expect(demoWarnings(graph)).toEqual([
      ['DEMONSTRATES_STORY_UNKNOWN', 'The demo link file names ghost.story, which is not a curated demo story', [{ path: DEMO, line: 11 }]],
      ['DEMONSTRATES_TARGET_SUPERSEDED', 'privacy.ordinary demonstrates ADR-020, which is Superseded', [{ path: DEMO, line: 9 }]],
      ['DEMONSTRATES_TARGET_UNKNOWN', 'privacy.ordinary demonstrates concept:ghost, which names no graph node', [{ path: DEMO, line: 8 }]],
    ]);
    // The superseded ADR keeps its edge, so the stale link stays visible; the unknown ones get none.
    expect(demoEdges(graph)).toEqual([
      ['demo-story:onehop.maria', 'adr:035', [{ path: DEMO, line: 5 }]],
      ['demo-story:onehop.maria', 'concept:trust', [{ path: DEMO, line: 4 }]],
      ['demo-story:privacy.ordinary', 'adr:020', [{ path: DEMO, line: 9 }]],
    ]);
    expect(graph.coverage.find(item => item.family === 'demonstrates'))
      .toEqual({ family: 'demonstrates', files: [DEMO], records: 3, complete: false });
  });

  test('a Deprecated ADR target warns the same way; an Accepted one does not', () => {
    const deprecated = graphOf(fixture({ stories: { 'onehop.maria': ['adr:020'] }, ...review }, 'Deprecated'));
    expect(demoWarnings(deprecated).map(([code, message]) => [code, message]))
      .toEqual([['DEMONSTRATES_TARGET_SUPERSEDED', 'onehop.maria demonstrates ADR-020, which is Deprecated']]);
    const accepted = graphOf(fixture({ stories: { 'onehop.maria': ['adr:020'] }, ...review }, 'Accepted'));
    expect(demoWarnings(accepted)).toEqual([]);
  });

  test('no demo link file: no edge, no warning, an empty complete family', () => {
    const graph = graphOf(fixture(null));
    expect(demoEdges(graph)).toEqual([]);
    expect(demoWarnings(graph)).toEqual([]);
    expect(graph.coverage.find(item => item.family === 'demonstrates'))
      .toEqual({ family: 'demonstrates', files: [], records: 0, complete: true });
  });

  test('a malformed tracked demo link file fails the build with the D7 line', () => {
    const root = fixture(null);
    put(root, DEMO, '{\n  "stories": {,\n}\n');
    stage(root, DEMO);
    const result = runKgInProcess(root, ['build', '--as-of', '2026-12-11']);
    expect(result.status).toBe(1);
    expect(result.stderr).toBe(`Knowledge graph failed: KG_DEMONSTRATES_JSON_INVALID ${DEMO}:2 (json.SYNTAX)\n`);
  });

  test('kg demos lists every story with its targets, sorted, and every concept page no story shows (AC10)', () => {
    const root = fixture(MESSY);
    const text = runKgInProcess(root, ['demos']);
    expect(text.status).toBe(0);
    expect(text.stderr).toBe('');
    expect(text.stdout).toBe([
      'Demo stories: 3, 1 with no link',
      '  onehop.maria: adr:035, concept:trust',
      '  privacy.ordinary: adr:020',
      '  reciprocal.maria-helper: no link',
      'Concept pages no story demonstrates: 2',
      '  concept:mesh',
      '  concept:privacy',
      'Demo link warnings: 3 (kg check lists them)',
      '',
    ].join('\n'));
    const json = runKgInProcess(root, ['demos', '--json']);
    expect(json.status).toBe(0);
    expect(JSON.parse(json.stdout)).toEqual({
      stories: [
        { key: 'onehop.maria', targets: ['adr:035', 'concept:trust'] },
        { key: 'privacy.ordinary', targets: ['adr:020'] },
        { key: 'reciprocal.maria-helper', targets: [] },
      ],
      undemonstratedConcepts: ['concept:mesh', 'concept:privacy'],
      warnings: 3,
    });
  });

  test('kg demos with no link file shows every story unlinked; other arguments are a usage error', () => {
    const root = fixture(null);
    expect(runKgInProcess(root, ['demos']).stdout).toContain('Demo stories: 3, 3 with no link\n');
    expect(runKgInProcess(root, ['demos']).stdout).not.toContain('Demo link warnings');
    for (const args of [['demos', '--verbose'], ['demos', '--json', '--json'], ['demos', 'x']]) {
      const result = runKgInProcess(root, args);
      expect(result.status).toBe(2);
      expect(result.stderr).toContain('kg-build.js demos [--json]');
    }
  });

  test('impact from an ADR or a concept lists the stories that demonstrate it; an edit to the link file starts at its targets', () => {
    const root = fixture(CLEAN);
    const impact = (targets: string[]) => {
      const inputs = collectInputs(root);
      return impactOf(buildGraph(inputs), targets, { tracked: inputs.tracked, sources: inputs.paths });
    };
    const fromAdr = impact(['adr:035']);
    expect(fromAdr.groups.demoStories.map((item: { node: string }) => item.node)).toEqual(['demo-story:onehop.maria']);
    expect(renderImpact(fromAdr)).toContain(`adr:035 ← demonstrates ← demo-story:onehop.maria (${DEMO}:5)`);
    const fromConcept = impact(['concept:trust']);
    expect(fromConcept.groups.demoStories.map((item: { node: string }) => item.node)).toEqual(['demo-story:onehop.maria']);
    const fromFile = impact([DEMO]);
    expect(fromFile.targets[0].resolved.filter((item: { start: boolean }) => item.start).map((item: { node: string }) => item.node))
      .toEqual(['adr:035', 'concept:trust']);
    // A DemoStory is never a start, so nothing chains past the story.
    expect(impact(['demo-story:onehop.maria']).targets[0].resolved).toEqual([
      expect.objectContaining({ node: 'demo-story:onehop.maria', start: false }),
    ]);
  });
});
