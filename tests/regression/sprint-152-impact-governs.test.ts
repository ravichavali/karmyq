// Sprint 152 PR B, Task B5 (spec "Impact (B3)"; AC4, AC5): `kg impact` through link files. A path inside a
// `realized-in` scope resolves to its ADR, an ADR walks to what it governs, and a governed service or concept walks back
// to its ADRs. Nothing chains beyond one row (ADR-109), and Path and DemoStory nodes stay non-starts.
export {}; // a module, so its top-level names do not collide with other suites'

/* eslint-disable @typescript-eslint/no-var-requires */
const { buildGraph, collectInputs } = require('../knowledge-graph/build');
const { EDGE_STARTS, KNOWN_LIMITS, WALKS, impactOf, renderImpact } = require('../knowledge-graph/impact');
const { kgFixture, put, stage } = require('./helpers/kg-cli');
const { scratchDirs } = require('./helpers/workspaces');
/* eslint-enable @typescript-eslint/no-var-requires */

type Hop = { edge: { from: string; type: string; to: string; evidence: { path: string; line: number }[] }; direction: string };
type Route = { kind: 'direct'; target: string; via: string; evidence: { path: string; line: number }[] } |
  { kind: 'walk'; start: string; path: Hop[] };
type Result = {
  targets: { target: string; resolved: { node: string; via: string[]; start: boolean; evidence: { path: string; line: number }[] }[]; coverage: string[] }[];
  groups: Record<string, { node: string; routes: Route[] }[]>;
  gaps: { knownLimits: string[] };
};

const scratch = scratchDirs();
afterAll(() => scratch.cleanup());

const LINK = 'docs/adr/ADR-001-request-parser.realizes.json';
const PARSER = 'apps/frontend/src/lib/requestParser.ts';
const service = (name: string) => ({ path: `services/${name}`, dependencies: { services: [] }, apis: { provides: [] }, database_schemas: [] });

function fixture(): string {
  const root = kgFixture(scratch.make);
  const files: Record<string, string> = {
    'services/registry.json': JSON.stringify({ services: { 'one-service': service('one-service'), 'two-service': service('two-service') } }, null, 2),
    'docs/adr/ADR-001-request-parser.md': '# ADR-001: Request parser\n\n**Status**: Accepted\n',
    'docs/adr/ADR-002-other.md': '# ADR-002: Other\n\n**Status**: Accepted\n',
    // Line 3: the path; line 6 and 7: the governed services.
    [LINK]: `${JSON.stringify({
      paths: ['apps/frontend/src/lib/'],
      governs: ['service:one-service', 'service:two-service'],
      owner: 'ravichavali', checked: '2026-12-11', review_by: '2027-06-11',
    }, null, 2)}\n`,
    'docs/adr/ADR-002-other.realizes.json': `${JSON.stringify({
      paths: [], governs: ['service:one-service'], owner: 'ravichavali', checked: '2026-12-11', review_by: '2027-06-11',
    }, null, 2)}\n`,
    [PARSER]: 'export function parseRequestDescription(text: string) { return text; }\n',
  };
  for (const [path, body] of Object.entries(files)) put(root, path, body);
  stage(root, ...Object.keys(files));
  return root;
}

let root: string;
beforeAll(() => { root = fixture(); });

function impact(targets: string[]): Result {
  const inputs = collectInputs(root);
  return impactOf(buildGraph(inputs), targets, { tracked: inputs.tracked, sources: inputs.paths });
}
const ids = (result: Result, key: string) => result.groups[key].map(item => item.node);
const walkSignatures = (result: Result, key: string, node: string) => result.groups[key].find(item => item.node === node)!.routes
  .filter((route): route is Extract<Route, { kind: 'walk' }> => route.kind === 'walk')
  .map(route => `${route.start}: ${route.path.map(hop => `${hop.edge.type} ${hop.direction}`).join(' / ')}`);

describe('Sprint 152 B5 impact through realized-in and governs', () => {
  test('a path inside a realized-in scope resolves to the ADR via realizes, with the link file\'s line (AC4)', () => {
    const result = impact([PARSER]);
    const [target] = result.targets;
    expect(target.resolved.find(item => item.node === 'adr:001')).toEqual({
      node: 'adr:001', via: ['realizes'], start: true, evidence: [{ path: LINK, line: 3 }],
    });
    // A product file is still not a graph source; the scope is how it reaches the ADR.
    expect(target.coverage).toEqual(['not a graph source']);
  });

  test('the ADR\'s governed services are listed, with direction and evidence per hop (AC4)', () => {
    const result = impact([PARSER]);
    expect(ids(result, 'services')).toEqual(['service:one-service', 'service:two-service']);
    expect(walkSignatures(result, 'services', 'service:one-service')).toEqual(['adr:001: governs forward']);
    expect(renderImpact(result)).toContain(`adr:001 → governs → service:one-service (${LINK}:6)`);
  });

  test('a governed service lists its governing ADRs via governs reverse, and nothing beyond them (AC5)', () => {
    const result = impact(['service:one-service']);
    expect(ids(result, 'adrs')).toEqual(['adr:001', 'adr:002']);
    expect(walkSignatures(result, 'adrs', 'adr:001')).toEqual(['service:one-service: governs reverse']);
    expect(renderImpact(result)).toContain(`service:one-service ← governs ← adr:001 (${LINK}:6)`);
    // No chaining: ADR-001's other governed service is not reached from one-service.
    expect(ids(result, 'services')).toEqual(['service:one-service']);
  });

  test('the link file itself resolves to its ADR through edge evidence', () => {
    const result = impact([LINK]);
    expect(result.targets[0].resolved.map(item => [item.node, item.via, item.start]))
      .toEqual([['adr:001', ['edge-evidence'], true], ['path:apps/frontend/src/lib/', ['node-evidence'], false]]);
    expect(ids(result, 'services')).toEqual(['service:one-service', 'service:two-service']);
  });

  test('a Path node is never a start, so its ADR is not reached from it', () => {
    const result = impact(['path:apps/frontend/src/lib/']);
    expect(result.targets[0].resolved.map(item => [item.node, item.start])).toEqual([['path:apps/frontend/src/lib/', false]]);
    expect(ids(result, 'adrs')).toEqual([]);
  });

  test('a path outside every scope resolves to no ADR', () => {
    put(root, 'apps/frontend/src/libs/x.ts', 'export const x = 1;\n');
    stage(root, 'apps/frontend/src/libs/x.ts');
    expect(ids(impact(['apps/frontend/src/libs/x.ts']), 'adrs')).toEqual([]);
  });

  test('the walk and edge-start tables carry the new rows, and nothing else', () => {
    expect(EDGE_STARTS['realized-in']).toBe('from');
    expect(EDGE_STARTS.governs).toBe('from');
    const rows = (type: string) => WALKS[type].map((row: { type: string; direction: string }[]) =>
      row.map(hop => `${hop.type} ${hop.direction}`).join(' / '));
    expect(rows('ADR')).toContain('governs forward');
    expect(rows('Service')).toContain('governs reverse');
    expect(rows('Concept')).toContain('governs reverse');
    expect(WALKS.Path).toBeUndefined();
    expect(WALKS.DemoStory).toBeUndefined();
  });

  test('the known limit names the remaining gap precisely', () => {
    expect(KNOWN_LIMITS.slice(0, 2)).toEqual([
      'ADRs without a link file are not shown as governing anything',
      'demo stories missing from the demo link file are not shown as demonstrating anything',
    ]);
    expect(impact([PARSER]).gaps.knownLimits).toContain('ADRs without a link file are not shown as governing anything');
  });
});

// Step 5e (sprint-planning) for the rule this PR changes: before Sprint 152, current docs said impact never names a
// governing ADR because nothing produces `governs`. ADR-110 gives `governs` a producer, so no current doc may say that
// again. Dated history (planning records, archived handoffs, IDEAS log entries) keeps what was true at the time.
describe('Sprint 152 Step 5e: no current doc says `governs` has no producer', () => {
  const { execFileSync } = require('child_process');
  const fsModule = require('fs');
  const pathModule = require('path');
  const ROOT = pathModule.resolve(__dirname, '..', '..');
  const STALE = [/no\s+`?governs`?\s+producer/i, /no producer exists for `governs`/i, /governs a service, because no record states/i];
  const ADR_109 = 'docs/adr/ADR-109-knowledge-graph-impact-and-page-freshness.md';
  const POINTER = /No producer exists for `governs`[^\n]*?ADR-108 decision 2\. \[ADR-110\]\(ADR-110-adr-and-demo-links-to-code\.md\) \(Sprint 152\) gives `governs` and `demonstrates` their first producers/;
  const HISTORY = /^(docs\/superpowers\/|\.claude\/handoff\/|docs\/IDEAS\.md$|docs\/claude-sessions\/)/;
  const current = () => String(execFileSync('git', ['ls-files', '-z', '--', '*.md'], { cwd: ROOT, encoding: 'utf8' }))
    .split('\0').filter(Boolean).filter((file: string) => !HISTORY.test(file));

  it('has teeth: each pattern matches the sentence it replaced', () => {
    expect(STALE[0].test('There is no `governs` producer, so the query never names an ADR')).toBe(true);
    expect(STALE[1].test('No producer exists for `governs`, `realized-by` or `demonstrates` edges')).toBe(true);
    expect(STALE[2].test('It never decides which decision governs a service, because no record states that')).toBe(true);
  });

  it('finds none of the old sentences in current Markdown', () => {
    const files = current();
    expect(files.length).toBeGreaterThan(100);
    const hits = files.flatMap((file: string) => {
      const text = fsModule.readFileSync(pathModule.join(ROOT, file), 'utf8').replace(/\s+/g, ' ');
      // An ADR keeps its published decision text (ADR-107: numbers and decisions never change); ADR-109 decision 9 is
      // amended by a pointer sentence instead, so it passes only while that pointer follows the old sentence.
      if (file === ADR_109 && POINTER.test(text)) return [];
      return STALE.filter(pattern => pattern.test(text)).map(pattern => `${file}: ${pattern}`);
    });
    expect(hits).toEqual([]);
  });

  it('keeps the ADR-110 pointer right after ADR-109 decision 9\'s old sentence', () => {
    const text = fsModule.readFileSync(pathModule.join(ROOT, ADR_109), 'utf8').replace(/\s+/g, ' ');
    expect(POINTER.test(text)).toBe(true);
  });
});
