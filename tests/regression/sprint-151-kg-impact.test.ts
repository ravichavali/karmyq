/**
 * Sprint 151 B1: `kg impact` (spec "B1 contract"). An impact result lists only relationships with evidence, and
 * always says what it could not see. Targets and exit codes, the walk and edge-evidence start tables on a synthetic
 * graph, resolution on a fixture repository, the output shape, and coverage.
 */
export {}; // a module, so its top-level names do not collide with other suites'

/* eslint-disable @typescript-eslint/no-var-requires */
const { execFileSync } = require('child_process');
const { buildGraph, collectInputs } = require('../knowledge-graph/build');
const { GROUPS, impactOf, parseTargets, renderImpact, splitStdin } = require('../knowledge-graph/impact');
const { main } = require('../knowledge-graph/cli');
const { NEWLINE_FILE_NAMES, itWhen, kgFixture, put, stage } = require('./helpers/kg-cli');
const { scratchDirs } = require('./helpers/workspaces');
/* eslint-enable @typescript-eslint/no-var-requires */

type Evidence = { path: string; line: number };
type Edge = { from: string; type: string; to: string; evidence: Evidence[] };
type Hop = { edge: Edge; direction: 'forward' | 'reverse' };
type Route = { kind: 'direct'; target: string; via: string; evidence: Evidence[] } | { kind: 'walk'; start: string; path: Hop[] };
type Entry = { node: string; routes: Route[] };
type Resolved = { node: string; via: string[]; start: boolean; evidence: Evidence[] };
type Target = { target: string; kind: string; resolved: Resolved[]; coverage: string[] };
type Result = { targets: Target[]; groups: Record<string, Entry[]>; gaps: { incompleteFamilies: { family: string; records: number }[]; knownLimits: string[] } };

const GROUP_ORDER = ['services', 'events', 'schemas', 'endpoints', 'adrs', 'concepts', 'publicPages', 'gotchas', 'paths', 'bugs', 'fixingPrs', 'demoStories'];
const ids = (result: Result, group: string) => result.groups[group].map(entry => entry.node);
const entry = (result: Result, group: string, node: string) => result.groups[group].find(item => item.node === node);
const walks = (item: Entry | undefined) => (item ? item.routes.filter(route => route.kind === 'walk') : []) as Extract<Route, { kind: 'walk' }>[];
const directs = (item: Entry | undefined) => (item ? item.routes.filter(route => route.kind === 'direct') : []) as Extract<Route, { kind: 'direct' }>[];

const scratch = scratchDirs();
afterAll(() => scratch.cleanup());

function capture() {
  let text = '';
  return { stream: { write: (chunk: string) => { text += chunk; return true; } }, read: () => text };
}

function run(root: string, args: string[], { stdin = '', collect, listTracked }: { stdin?: string | (() => string); collect?: unknown; listTracked?: unknown } = {}) {
  const stdout = capture();
  const stderr = capture();
  let builds = 0;
  const counting = (rootDir: string) => {
    builds += 1;
    return (collect as typeof collectInputs || collectInputs)(rootDir);
  };
  const status = main(args, {
    rootDir: root, env: {}, stdout: stdout.stream, stderr: stderr.stream, collect: counting,
    readStdin: typeof stdin === 'function' ? stdin : () => stdin,
    ...(listTracked ? { listTracked } : {}),
  });
  return { status, stdout: stdout.read(), stderr: stderr.read(), builds };
}

// ---------------------------------------------------------------------------------------------------------------
// Synthetic graph: at least one edge of every EDGE_TYPES entry (build.js), including realized-by, which no producer
// emits (Sprint 152 B5 added realized-in and governs producers and rows; B7 added the demonstrates producer and rows). Every edge carries its own evidence file, so a file names one edge.
// ---------------------------------------------------------------------------------------------------------------

const NODE_TYPES: Record<string, string> = {
  'service:s1': 'Service', 'service:s2': 'Service', 'service:s3': 'Service', 'service:s4': 'Service',
  'event:e1': 'Event', 'event:e2': 'Event', 'schema:x': 'Schema', 'endpoint:s1:GET:/x': 'Endpoint',
  'adr:001': 'ADR', 'adr:002': 'ADR', 'adr:003': 'ADR', 'concept:c1': 'Concept', 'page:/docs/concepts/p': 'PublicPage',
  'gotcha:g1': 'Gotcha', 'gotcha:g2': 'Gotcha', 'path:p/': 'Path', 'bug:BUG-001': 'Bug', 'pr:1': 'PR',
  'demo-story:d1': 'DemoStory',
};
const SIDECAR = 'docs/concepts/p.describes.json';
const PAGE_SOURCE = 'docs/concepts/c1.md';

function synthetic() {
  const raw: [string, string, string, string?][] = [
    ['service:s4', 'depends-on', 'service:s1'], ['service:s1', 'depends-on', 'service:s2'],
    ['service:s1', 'publishes', 'event:e1'], ['service:s3', 'publishes', 'event:e1'], ['service:s2', 'subscribes', 'event:e1'],
    ['service:s1', 'subscribes', 'event:e2'], ['service:s4', 'publishes', 'event:e2'],
    ['service:s1', 'owns', 'schema:x'], ['service:s1', 'provides', 'endpoint:s1:GET:/x'],
    ['adr:001', 'related-to', 'adr:002'], ['adr:003', 'related-to', 'adr:001'],
    ['adr:001', 'supersedes', 'adr:003'], ['adr:002', 'supersedes', 'adr:001'],
    ['adr:001', 'governs', 'service:s1'], ['adr:001', 'governs', 'concept:c1'], ['adr:001', 'realized-in', 'path:p/'],
    ['page:/docs/concepts/p', 'describes', 'adr:001', SIDECAR], ['page:/docs/concepts/p', 'describes', 'concept:c1', PAGE_SOURCE],
    ['gotcha:g1', 'scoped-to', 'path:p/'], ['gotcha:g1', 'see-also', 'gotcha:g2'],
    ['bug:BUG-001', 'fixed-by', 'pr:1'], ['concept:c1', 'realized-by', 'endpoint:s1:GET:/x'],
    ['demo-story:d1', 'demonstrates', 'concept:c1'], ['demo-story:d1', 'demonstrates', 'adr:001'],
  ];
  const edges: Edge[] = raw.map(([from, type, to, file]) => ({ from, type, to, evidence: [{ path: file || `ev/${from}-${type}-${to}`, line: 7 }] }));
  const nodes = Object.entries(NODE_TYPES).map(([id, type]) => ({
    id, type, label: id, attributes: type === 'Path' ? { path: 'p/' } : {}, evidence: [{ path: `nodes/${id}`, line: 1 }],
  }));
  return { graph: { formatVersion: 1, nodes, edges, diagnostics: [], coverage: [] }, edges };
}

describe('Sprint 151 B1: targets', () => {
  it.each([
    ['adr:'], ['service:'], ['demo-story:'], ['/etc/passwd'], ['C:\\repo\\x.ts'], ['../outside.md'], ['docs/../../x'],
    ['a\0b'], [''], ['.'], ['./'],
  ])('refuses %j', target => {
    expect(() => parseTargets([target])).toThrow();
  });

  it('refuses no targets', () => {
    expect(() => parseTargets([])).toThrow('no targets');
  });

  it('classifies node IDs by prefix and normalizes paths like sourcePath', () => {
    expect(parseTargets(['adr:054', 'path:docs/concepts/', 'demo-story:activity.pma', './docs\\x.md', 'docs/a/../b.md', 'docs/concepts/']))
      .toEqual([
        { kind: 'node', value: 'adr:054' }, { kind: 'node', value: 'path:docs/concepts/' },
        { kind: 'node', value: 'demo-story:activity.pma' }, { kind: 'path', value: 'docs/x.md' },
        { kind: 'path', value: 'docs/b.md' }, { kind: 'directory', value: 'docs/concepts/' },
      ]);
  });

  it('splits stdin on newlines, or on NUL with -z, keeping a newline inside a -z path', () => {
    expect(splitStdin('a.md\nb.md\r\n\n', false)).toEqual(['a.md', 'b.md']);
    expect(splitStdin('a\nb.md\0c.md\0', true)).toEqual(['a\nb.md', 'c.md']);
    expect(() => parseTargets(splitStdin('a\0b.md\n', false))).toThrow('NUL');
  });

  it('answers a well-formed node ID with no such node, and reads PR, Path and DemoStory node IDs as direct only', () => {
    const { graph } = synthetic();
    const result: Result = impactOf(graph, ['adr:999', 'path:p/', 'demo-story:d1', 'pr:1']);
    expect(result.targets.map(t => [t.target, t.coverage, t.resolved.map(r => [r.node, r.start])])).toEqual([
      ['adr:999', ['no such node'], []],
      ['path:p/', [], [['path:p/', false]]],
      ['demo-story:d1', [], [['demo-story:d1', false]]],
      ['pr:1', [], [['pr:1', false]]],
    ]);
    expect(ids(result, 'paths')).toEqual(['path:p/']);
    expect(ids(result, 'demoStories')).toEqual(['demo-story:d1']);
    expect(ids(result, 'fixingPrs')).toEqual(['pr:1']);
    expect(GROUP_ORDER.filter(key => !['paths', 'demoStories', 'fixingPrs'].includes(key)).every(key => result.groups[key].length === 0)).toBe(true);
  });
});

describe('Sprint 151 B1: the walk table and the edge-evidence start table', () => {
  const signatureOf = (route: Extract<Route, { kind: 'walk' }>) =>
    `${NODE_TYPES[route.start]}: ${route.path.map(hop => `${hop.edge.type} ${hop.direction}`).join(' / ')}`;

  it('walks exactly the listed (start type, edge, direction) rows from node-ID starts', () => {
    const { graph } = synthetic();
    const seen = new Set<string>();
    for (const id of Object.keys(NODE_TYPES)) {
      const result: Result = impactOf(graph, [id]);
      for (const key of GROUP_ORDER) for (const item of result.groups[key]) for (const route of walks(item)) seen.add(signatureOf(route));
    }
    expect([...seen].sort()).toEqual([
      'ADR: demonstrates reverse', 'ADR: describes reverse', 'ADR: governs forward', 'ADR: related-to forward', 'ADR: related-to reverse',
      'ADR: supersedes forward', 'ADR: supersedes reverse', 'Bug: fixed-by forward', 'Concept: demonstrates reverse',
      'Concept: describes reverse', 'Concept: governs reverse', 'Endpoint: provides reverse',
      'Event: publishes reverse', 'Event: subscribes reverse', 'Gotcha: see-also forward', 'PublicPage: describes forward',
      'Schema: owns reverse', 'Service: depends-on reverse', 'Service: governs reverse', 'Service: owns forward', 'Service: publishes forward',
      'Service: publishes forward / subscribes reverse', 'Service: subscribes forward',
    ]);
  });

  it('never reaches a co-publisher or a dependency from a service; its governing ADR only via governs (Sprint 152 B5)', () => {
    const { graph } = synthetic();
    const result: Result = impactOf(graph, ['service:s1']);
    expect(ids(result, 'services')).toEqual(['service:s1', 'service:s2', 'service:s4']);
    expect(ids(result, 'events')).toEqual(['event:e1', 'event:e2']);
    expect(ids(result, 'adrs')).toEqual(['adr:001']);
    expect(walks(entry(result, 'adrs', 'adr:001')).map(signatureOf)).toEqual(['Service: governs reverse']);
    // s2 is reached as a consumer of e1, never as s1's own dependency.
    expect(walks(entry(result, 'services', 'service:s2')).map(signatureOf)).toEqual(['Service: publishes forward / subscribes reverse']);
    // s4 depends on s1; it also publishes e2, which s1 consumes, and that never makes s4 a consumer.
    expect(walks(entry(result, 'services', 'service:s4')).map(signatureOf)).toEqual(['Service: depends-on reverse']);
  });

  it('lists every publisher and subscriber from an event node ID', () => {
    const { graph } = synthetic();
    expect(ids(impactOf(graph, ['event:e1']), 'services')).toEqual(['service:s1', 'service:s2', 'service:s3']);
  });

  it('starts at the endpoint the edge-evidence table names, and nowhere for an edge with no row', () => {
    const { graph, edges } = synthetic();
    const files = edges.map(edge => edge.evidence[0].path);
    const expected: Record<string, 'from' | 'to' | null> = {
      'depends-on': 'from', provides: 'from', owns: 'from', 'related-to': 'from', 'fixed-by': 'from', 'scoped-to': 'from',
      'see-also': 'from', publishes: 'from', subscribes: 'from', supersedes: 'to', governs: 'from', 'realized-in': 'from', 'realized-by': null,
      demonstrates: 'to',
    };
    for (const edge of edges) {
      const file = edge.evidence[0].path;
      const result: Result = impactOf(graph, [file], { tracked: files, sources: files });
      const starts = result.targets[0].resolved.filter(item => item.via.includes('edge-evidence'));
      let endpoint: string | null;
      if (edge.type === 'describes') endpoint = file === SIDECAR ? edge.from : edge.to;
      else endpoint = expected[edge.type] ? edge[expected[edge.type] as 'from' | 'to'] : null;
      expect([edge.type, starts.map(item => [item.node, item.start])]).toEqual([edge.type, endpoint ? [[endpoint, true]] : []]);
    }
  });

  it('a sidecar starts at its page and walks to its targets; a page source starts at its concept, not its page', () => {
    const { graph, edges } = synthetic();
    const files = edges.map(edge => edge.evidence[0].path);
    const sidecar: Result = impactOf(graph, [SIDECAR], { tracked: files, sources: files });
    expect(ids(sidecar, 'adrs')).toEqual(['adr:001']);
    expect(ids(sidecar, 'concepts')).toEqual(['concept:c1']);
    const source: Result = impactOf(graph, [PAGE_SOURCE], { tracked: files, sources: files });
    expect(source.targets[0].resolved.map(item => [item.node, item.start])).toEqual([['concept:c1', true]]);
    // Sprint 152 B5: the concept reaches adr:001 only through governs, never through the page's describes edge.
    expect(ids(source, 'adrs')).toEqual(['adr:001']);
    expect(walks(entry(source, 'adrs', 'adr:001')).map(signatureOf)).toEqual(['Concept: governs reverse']);
  });
});

// ---------------------------------------------------------------------------------------------------------------
// Fixture repository: two publishers and one subscriber of an event; a dependent; a schema and an endpoint; two ADRs,
// one superseded; two concept pages, one with a sidecar; BUGS.md with a fixing PR; two gotchas.
// ---------------------------------------------------------------------------------------------------------------

const PUBLISH = "import { publishEvent } from '../events/publisher';\nawait publishEvent('request_created', {});\n";
const SUBSCRIBE = "const register = (name: string, handler: unknown) => {};\nregister('request_created', async () => {});\n";
const text = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;
const service = (name: string, extra: Record<string, unknown> = {}) => ({
  path: `services/${name}`, dependencies: { services: [] }, apis: { provides: [] }, database_schemas: [], ...extra,
});

function page(root: string, source: string, slug: string, body: string) {
  const output = `apps/landing/src/data/docs/concepts/${slug}.json`;
  put(root, source, body);
  put(root, output, JSON.stringify({ slug, title: slug, content: body }, null, 2));
  stage(root, source, output);
}

function repo({ duplicateAdr = false } = {}): string {
  const root = kgFixture(scratch.make);
  put(root, 'services/registry.json', JSON.stringify({ services: {
    'a-service': service('a-service', { apis: { provides: [{ method: 'GET', path: '/thing' }] }, database_schemas: ['alpha'] }),
    'a-service-x': service('a-service-x'),
    'b-service': service('b-service'),
    'c-service': service('c-service', { dependencies: { services: ['a-service'] } }),
  } }, null, 2));
  const files: Record<string, string> = {
    'services/a-service/src/pub.ts': PUBLISH,
    'services/b-service/src/pub.ts': PUBLISH,
    'services/c-service/src/sub.ts': SUBSCRIBE,
    'services/a-service-x/src/index.ts': 'export const x = 1;\n',
    'services/a-service/README.md': '# A service\n',
    'packages/shared/events/types.ts': 'export type EventName = string;\n',
    'infrastructure/postgres/init.sql': 'CREATE SCHEMA alpha;\n',
    'infrastructure/postgres/migrations/20260101-index.sql': 'CREATE INDEX t_id ON alpha.t (id);\n',
    'docs/BUGS.md': '# Bugs\n\n## BUG-001 · [2026-01-01] · fixed\n\nIt broke.\n\n**Fixed:** in PR #12.\n',
    'docs/gotchas/g-one.json': text({ title: 'One', owner: 'ravichavali', created: '2026-12-01', expires: '2027-03-01', scope: ['docs/concepts/'], see_also: ['g-two'] }),
    'docs/gotchas/g-one.md': '# One\n\nWords.\n',
    'docs/gotchas/g-two.json': text({ title: 'Two', owner: 'ravichavali', created: '2026-12-01', expires: '2027-03-01', scope: ['services/a-service/src/pub.ts'] }),
    'docs/gotchas/g-two.md': '# Two\n\nWords.\n',
    'docs/concepts/overview.describes.json': text({ describes: ['adr:002', 'concept:trust'], owner: 'ravichavali', checked: '2026-12-01', review_by: '2027-06-01' }),
    // Windows refuses a newline in a file name; see NEWLINE_FILE_NAMES.
    ...(NEWLINE_FILE_NAMES ? { 'docs/notes/a\nb.md': 'A newline in the name.\n' } : {}),
  };
  for (const [file, body] of Object.entries(files)) put(root, file, body);
  stage(root, 'services/registry.json', ...Object.keys(files));
  page(root, 'docs/adr/ADR-001-old.md', 'adr-001-old', '# ADR-001: Old\n\n**Status**: Superseded by ADR-002\n');
  page(root, 'docs/adr/ADR-002-new.md', 'adr-002-new', '# ADR-002: New\n\n**Status**: Accepted\n');
  page(root, 'docs/concepts/trust.md', 'trust', '# Trust\n\nPlain words.\n');
  page(root, 'docs/concepts/overview.md', 'overview', '# Overview\n\nMore words.\n');
  if (duplicateAdr) page(root, 'docs/adr/ADR-002-again.md', 'adr-002-again', '# ADR-002: Again\n\n**Status**: Accepted\n');
  return root;
}

describe('Sprint 151 B1: resolution on a fixture repository', () => {
  let root: string;
  let graph: ReturnType<typeof buildGraph>;
  let inputs: ReturnType<typeof collectInputs>;
  beforeAll(() => {
    root = repo();
    inputs = collectInputs(root);
    graph = buildGraph(inputs);
  });
  const impact = (...targets: string[]): Result => impactOf(graph, targets, { tracked: inputs.tracked, sources: inputs.paths });

  it('builds the fixture it describes', () => {
    const edges = graph.edges.map((edge: Edge) => `${edge.from} ${edge.type} ${edge.to}`);
    expect(edges).toEqual(expect.arrayContaining([
      'service:a-service publishes event:request_created', 'service:b-service publishes event:request_created',
      'service:c-service subscribes event:request_created', 'service:c-service depends-on service:a-service',
      'service:a-service owns schema:alpha', 'service:a-service provides endpoint:a-service:GET:/thing',
      'adr:002 supersedes adr:001', 'page:/docs/concepts/overview describes adr:002',
      'page:/docs/concepts/overview describes concept:trust', 'page:/docs/concepts/overview describes concept:overview',
      'bug:BUG-001 fixed-by pr:12', 'gotcha:g-one see-also gotcha:g-two', 'gotcha:g-one scoped-to path:docs/concepts/',
    ]));
    expect(inputs.tracked.includes('docs/notes/a\nb.md')).toBe(NEWLINE_FILE_NAMES);
  });

  it.each([['service:a-service'], ['services/a-service/src/pub.ts']])('%s reaches the subscriber and never the co-publisher', target => {
    const result = impact(target);
    expect(ids(result, 'services')).toEqual(['service:a-service', 'service:c-service']);
    expect(ids(result, 'schemas')).toEqual(['schema:alpha']);
    expect(ids(result, 'events')).toEqual(['event:request_created']);
    expect(walks(entry(result, 'services', 'service:c-service')).map(route => route.path.map(hop => hop.edge.type))).toEqual([
      ['publishes', 'subscribes'], ['depends-on'],
    ]);
  });

  it('resolves a publication file by evidence, owner and scope, with the event as a direct resolution only', () => {
    const [target] = impact('services/a-service/src/pub.ts').targets;
    expect(target.coverage).toEqual([]);
    expect(target.resolved.map(item => [item.node, item.via, item.start])).toEqual([
      ['event:request_created', ['node-evidence'], false],
      ['gotcha:g-two', ['scope'], true],
      ['service:a-service', ['edge-evidence', 'owner'], true],
    ]);
  });

  it('lists both publishers and the subscriber from event:<name>', () => {
    expect(ids(impact('event:request_created'), 'services')).toEqual(['service:a-service', 'service:b-service', 'service:c-service']);
  });

  it('resolves no event from an event definition file and says how to ask', () => {
    const [target] = impact('packages/shared/events/types.ts').targets;
    expect(target.resolved).toEqual([]);
    expect(target.coverage).toEqual(['event definition file: no event resolves from it; ask with kg impact event:<name>', 'graph source, no evidence here']);
  });

  it('starts a superseded ADR file at that ADR, reaching its successor through supersedes', () => {
    const result = impact('docs/adr/ADR-001-old.md');
    const start = result.targets[0].resolved.find(item => item.node === 'adr:001');
    expect(start).toMatchObject({ via: ['edge-evidence', 'node-evidence'], start: true });
    expect(walks(entry(result, 'adrs', 'adr:002')).map(route => [route.start, route.path.map(hop => [hop.edge.type, hop.direction])]))
      .toEqual([['adr:001', [['supersedes', 'reverse']]]]);
  });

  it('starts a generated page source at its concept and lists the page directly, without walking its sidecar', () => {
    const result = impact('docs/concepts/overview.md');
    const page = result.targets[0].resolved.find(item => item.node === 'page:/docs/concepts/overview');
    expect(page).toMatchObject({ via: ['node-evidence'], start: false });
    expect(ids(result, 'concepts')).toEqual(['concept:overview']);
    expect(ids(result, 'adrs')).toEqual([]);
  });

  it('starts a sidecar-only change at the page and walks to its targets', () => {
    const result = impact('docs/concepts/overview.describes.json');
    expect(result.targets[0].resolved.find(item => item.node === 'page:/docs/concepts/overview'))
      .toMatchObject({ via: ['edge-evidence'], start: true });
    expect(ids(result, 'adrs')).toEqual(['adr:002']);
    expect(ids(result, 'concepts')).toEqual(['concept:overview', 'concept:trust']);
  });

  it('fills the fixing-PRs group from docs/BUGS.md and from bug:<id>, with the fixed-by evidence', () => {
    for (const target of ['docs/BUGS.md', 'bug:BUG-001']) {
      const result = impact(target);
      expect(ids(result, 'bugs')).toEqual(['bug:BUG-001']);
      const route = walks(entry(result, 'fixingPrs', 'pr:12'))[0];
      expect(route.path).toEqual([{ edge: { from: 'bug:BUG-001', type: 'fixed-by', to: 'pr:12', evidence: [{ path: 'docs/BUGS.md', line: 7 }] }, direction: 'forward' }]);
    }
  });

  it('matches an owner on whole path segments', () => {
    expect(impact('services/a-service-x/src/index.ts').targets[0].resolved.map(item => [item.node, item.via]))
      .toEqual([['service:a-service-x', ['owner']]]);
    const readme = impact('services/a-service/README.md').targets[0];
    expect(readme.resolved.map(item => [item.node, item.via])).toEqual([['service:a-service', ['owner']]]);
    expect(readme.coverage).toEqual(['not a graph source']);
  });

  it('matches a gotcha scope through scopeMatches, and resolves a gotcha .md to its paired gotcha', () => {
    const concept = impact('docs/concepts/trust.md');
    expect(concept.targets[0].resolved.find(item => item.node === 'gotcha:g-one')).toMatchObject({ via: ['scope'], start: true });
    expect(ids(concept, 'gotchas')).toEqual(['gotcha:g-one', 'gotcha:g-two']);
    const prose = impact('docs/gotchas/g-one.md');
    expect(prose.targets[0].resolved.map(item => [item.node, item.via, item.start])).toEqual([['gotcha:g-one', ['node-evidence'], true]]);
    expect(ids(prose, 'gotchas')).toEqual(['gotcha:g-one', 'gotcha:g-two']);
  });

  it('never lists an unrelated existing node', () => {
    const result = impact('services/c-service/src/sub.ts');
    const all = GROUP_ORDER.flatMap(key => ids(result, key));
    expect(all).not.toContain('service:b-service');
    expect(all).not.toContain('adr:001');
    expect(all).not.toContain('bug:BUG-001');
  });

  it('puts every resolved node in its type group', () => {
    const result = impact('services/registry.json', 'endpoint:a-service:GET:/thing', 'bug:BUG-001', 'path:docs/concepts/');
    for (const target of result.targets) {
      for (const item of target.resolved) {
        const type = graph.nodes.find((node: { id: string }) => node.id === item.node).type;
        const key = GROUPS.find((group: { type: string }) => group.type === type).key;
        expect(ids(result, key)).toContain(item.node);
      }
    }
    expect(ids(result, 'endpoints')).toContain('endpoint:a-service:GET:/thing');
    expect(ids(result, 'bugs')).toContain('bug:BUG-001');
    expect(ids(result, 'paths')).toContain('path:docs/concepts/');
  });

  it('expands a trailing-slash directory to the tracked files beneath it', () => {
    expect(impact('docs/gotchas/').targets.map(t => t.target)).toEqual([
      'docs/gotchas/g-one.json', 'docs/gotchas/g-one.md', 'docs/gotchas/g-two.json', 'docs/gotchas/g-two.md',
    ]);
  });

  it('resolves an untracked path by owner and scope only', () => {
    const [target] = impact('services/a-service/src/gone.ts').targets;
    expect(target.coverage).toEqual(['not tracked']);
    expect(target.resolved.map(item => [item.node, item.via])).toEqual([['service:a-service', ['owner']]]);
  });
});

describe('Sprint 151 B1: deletions and incomplete families', () => {
  it('adds each DESCRIBES_TARGET_UNKNOWN page to the coverage of an untracked target', () => {
    const root = repo();
    execFileSync('git', ['rm', '-f', '--quiet', 'docs/adr/ADR-002-new.md', 'apps/landing/src/data/docs/concepts/adr-002-new.json'], { cwd: root });
    const inputs = collectInputs(root);
    const result: Result = impactOf(buildGraph(inputs), ['docs/adr/ADR-002-new.md'], { tracked: inputs.tracked, sources: inputs.paths });
    expect(result.targets[0].coverage).toEqual([
      'not tracked',
      'DESCRIBES_TARGET_UNKNOWN /docs/concepts/overview declares adr:002, which names no graph node (docs/concepts/overview.describes.json:3)',
    ]);
  });

  it('derives incomplete families from the build coverage: a duplicate ADR number makes adrs incomplete', () => {
    const inputs = collectInputs(repo({ duplicateAdr: true }));
    const result: Result = impactOf(buildGraph(inputs), ['adr:001'], { tracked: inputs.tracked, sources: inputs.paths });
    expect(result.gaps.incompleteFamilies.map(item => item.family)).toContain('adrs');
    expect(result.gaps.incompleteFamilies.every(item => typeof item.records === 'number')).toBe(true);
  });
});

describe('Sprint 151 B1: output', () => {
  let root: string;
  beforeAll(() => { root = repo(); });

  it('stores each hop edge unchanged, and replaying a walk from its start ends at its node', () => {
    const inputs = collectInputs(root);
    const graph = buildGraph(inputs);
    const stored = new Set(graph.edges.map((edge: Edge) => JSON.stringify(edge)));
    const result: Result = impactOf(graph, ['service:a-service', 'adr:002', 'docs/concepts/overview.describes.json'], { tracked: inputs.tracked, sources: inputs.paths });
    let count = 0;
    for (const key of GROUP_ORDER) {
      for (const item of result.groups[key]) {
        for (const route of walks(item)) {
          let at = route.start;
          for (const hop of route.path) {
            expect(stored.has(JSON.stringify(hop.edge))).toBe(true);
            expect(hop.direction === 'forward' ? hop.edge.from : hop.edge.to).toBe(at);
            at = hop.direction === 'forward' ? hop.edge.to : hop.edge.from;
          }
          expect(at).toBe(item.node);
          count += 1;
        }
      }
    }
    expect(count).toBeGreaterThan(4);
  });

  it('sorts routes: direct before walk, direct by target, via and evidence, walks by start then signature', () => {
    const inputs = collectInputs(root);
    const result: Result = impactOf(buildGraph(inputs), ['services/a-service/src/pub.ts', 'service:a-service'], { tracked: inputs.tracked, sources: inputs.paths });
    const routes = entry(result, 'services', 'service:a-service')!.routes;
    expect(routes.map(route => (route.kind === 'direct' ? `${route.target} ${route.via}` : route.kind))).toEqual([
      'service:a-service node-id', 'services/a-service/src/pub.ts edge-evidence', 'services/a-service/src/pub.ts owner',
    ]);
    const c = entry(result, 'services', 'service:c-service')!.routes;
    expect(c.map(route => (route.kind === 'walk' ? route.path.map(hop => hop.edge.type).join('/') : 'direct'))).toEqual(['publishes/subscribes', 'depends-on']); // by first hop: service:a-service before service:c-service
    expect(directs(entry(result, 'services', 'service:c-service'))).toEqual([]);
  });

  it('keeps all twelve groups, in order, and sorts entries by node ID', () => {
    const inputs = collectInputs(root);
    const result: Result = impactOf(buildGraph(inputs), ['services/a-service/src/pub.ts'], { tracked: inputs.tracked, sources: inputs.paths });
    expect(Object.keys(result.groups)).toEqual(GROUP_ORDER);
    for (const key of GROUP_ORDER) expect(ids(result, key)).toEqual([...ids(result, key)].sort());
    expect(Object.keys(result)).toEqual(['targets', 'groups', 'gaps']);
    expect(Object.keys(result.targets[0])).toEqual(['target', 'kind', 'resolved', 'coverage']);
  });

  it('prints counts per group first, and renders a reverse describes hop with left arrows', () => {
    const inputs = collectInputs(root);
    const output: string = renderImpact(impactOf(buildGraph(inputs), ['adr:002'], { tracked: inputs.tracked, sources: inputs.paths }));
    const lines = output.split('\n');
    expect(lines[0]).toMatch(/^Impact: 1 target, \d+ nodes$/);
    expect(lines.slice(1, 13).map(line => line.split(':')[0])).toEqual(GROUP_ORDER);
    expect(output).toContain('adr:002 ← describes ← page:/docs/concepts/overview (docs/concepts/overview.describes.json:');
    expect(output).toContain('adr:002 → supersedes → adr:001 (docs/adr/ADR-001-old.md:3)');
    expect(output).toContain('known limit: ADRs without a link file are not shown as governing anything');
  });

  it('prints the stored file and line evidence after every hop of every walk (B1: every route carries evidence)', () => {
    const inputs = collectInputs(root);
    const result: Result = impactOf(buildGraph(inputs), ['service:a-service', 'adr:002'], { tracked: inputs.tracked, sources: inputs.paths });
    const output: string = renderImpact(result);
    const walks = Object.values(result.groups).flat()
      .flatMap((entry: Entry) => entry.routes.filter((route): route is Extract<Route, { kind: 'walk' }> => route.kind === 'walk'));
    expect(walks.length).toBeGreaterThan(0);
    for (const route of walks) {
      let line = `    ${route.start}`;
      for (const hop of route.path) {
        const arrow = hop.direction === 'forward' ? ` → ${hop.edge.type} → ${hop.edge.to}` : ` ← ${hop.edge.type} ← ${hop.edge.from}`;
        const proof = hop.edge.evidence.map(item => `${item.path}:${item.line}`).join(', ');
        expect(proof).not.toBe('');
        line += `${arrow} (${proof})`;
      }
      expect(output.split('\n')).toContain(line);
    }
    expect(output).toMatch(/service:a-service → publishes → event:request_created \(services\/a-service\/src\/pub\.ts:\d+\) ← subscribes ← service:c-service \(/);
  });

  it('writes identical --json bytes on two runs, and builds the graph once per run', () => {
    const first = run(root, ['impact', '--json', 'services/a-service/src/pub.ts', 'adr:002']);
    const second = run(root, ['impact', '--json', 'services/a-service/src/pub.ts', 'adr:002']);
    expect(first.status).toBe(0);
    expect(first.stderr).toBe('');
    expect(first.builds).toBe(1);
    expect(second.stdout).toBe(first.stdout);
    expect(JSON.parse(first.stdout).targets.map((t: Target) => t.target)).toEqual(['services/a-service/src/pub.ts', 'adr:002']);
  });
});

describe('Sprint 151 B1: the impact command', () => {
  let root: string;
  beforeAll(() => { root = repo(); });

  it.each([
    [['impact']], [['impact', 'adr:']], [['impact', '/etc/passwd']], [['impact', '../x.md']], [['impact', '-z', 'adr:002']],
    [['impact', '--stdin', 'adr:002']], [['impact', '--json', '--json', 'adr:002']], [['impact', '--unknown']],
  ])('refuses %j with exit 2, before any graph build', args => {
    const result = run(root, args);
    expect(result.status).toBe(2);
    expect(result.stderr).toMatch(/^Usage: /);
    expect(result.stdout).toBe('');
    expect(result.builds).toBe(0);
  });

  it.each([
    [['impact', '../secret_token'], 'target 1: path escapes the repository'],
    [['impact', 'adr:002', '/secret_token/x.md'], 'target 2: absolute path'],
    [['impact', 'C:\\secret_token'], 'target 1: absolute path'],
    [['impact', 'secret_token/..'], 'target 1: empty path'],
    [['impact', 'event:'], 'target 1: node ID prefix with nothing after it'],
  ])('refuses %j with a fixed reason that never echoes the target', (args, reason) => {
    const result = run(root, args);
    expect(result.status).toBe(2);
    expect(result.stderr.trimEnd().split('\n').pop()).toBe(`kg impact: ${reason}`);
    expect(result.stderr).not.toContain('secret_token');
  });

  it('refuses a stdin target without echoing it', () => {
    const result = run(root, ['impact', '--stdin'], { stdin: 'adr:002\nsecret_token\0x\n' });
    expect(result.status).toBe(2);
    expect(result.stderr.trimEnd().split('\n').pop()).toBe('kg impact: target 2: NUL inside a target');
    expect(result.stderr).not.toContain('secret_token');
  });

  it('refuses a NUL inside a target from newline stdin, and empty stdin, with exit 2', () => {
    expect(run(root, ['impact', '--stdin'], { stdin: 'adr:002\0x\n' }).status).toBe(2);
    expect(run(root, ['impact', '--stdin'], { stdin: '\n' }).status).toBe(2);
  });

  it('answers a missing node with exit 0 and no such node', () => {
    const result = run(root, ['impact', 'adr:999']);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('coverage: no such node');
  });

  it('gives --stdin the same result as arguments', () => {
    const args = run(root, ['impact', '--json', 'services/a-service/src/pub.ts', 'docs/BUGS.md']);
    const stdin = run(root, ['impact', '--json', '--stdin'], { stdin: 'services/a-service/src/pub.ts\ndocs/BUGS.md\n' });
    expect(stdin.status).toBe(0);
    expect(stdin.stdout).toBe(args.stdout);
  });

  itWhen(NEWLINE_FILE_NAMES)('keeps a path containing a newline with --stdin -z', () => {
    const result = run(root, ['impact', '--json', '--stdin', '-z'], { stdin: 'docs/notes/a\nb.md\0' });
    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout).targets).toEqual([{ target: 'docs/notes/a\nb.md', kind: 'path', resolved: [], coverage: ['not a graph source'] }]);
    const split = run(root, ['impact', '--json', '--stdin'], { stdin: 'docs/notes/a\nb.md\n' });
    expect(JSON.parse(split.stdout).targets.map((t: Target) => [t.target, t.coverage])).toEqual([
      ['docs/notes/a', ['not tracked']], ['b.md', ['not tracked']],
    ]);
  });

  it('accepts a path that starts with a dash after --', () => {
    const result = run(root, ['impact', '--json', '--', '-odd.md']);
    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout).targets[0]).toMatchObject({ target: '-odd.md', coverage: ['not tracked'] });
  });

  it('exits 1 in the H1 format when stdin cannot be read or the build fails', () => {
    const stdinFailure = run(root, ['impact', '--stdin'], { stdin: () => { throw Object.assign(new Error('secret-detail'), { code: 'EIO' }); } });
    expect(stdinFailure.status).toBe(1);
    expect(stdinFailure.stderr).toBe('Knowledge graph failed: KG_IMPACT_STDIN_FAILED -:- (fs.EIO)\n');
    const buildFailure = run(root, ['impact', 'adr:002'], { collect: () => { throw Object.assign(new Error('secret-detail'), { code: 'KG_SOURCE_LIST_FAILED', type: 'git.LS_FILES' }); } });
    expect(buildFailure.status).toBe(1);
    expect(buildFailure.stderr).toBe('Knowledge graph failed: KG_SOURCE_LIST_FAILED -:- (git.LS_FILES)\n');
    expect(buildFailure.stderr).not.toContain('secret-detail');
  });

  it('writes nothing to the repository', () => {
    const before = execFileSync('git', ['status', '--porcelain', '--untracked-files=all'], { cwd: root, encoding: 'utf8' });
    expect(run(root, ['impact', 'docs/concepts/']).status).toBe(0);
    expect(execFileSync('git', ['status', '--porcelain', '--untracked-files=all'], { cwd: root, encoding: 'utf8' })).toBe(before);
  });
});

describe('Sprint 151 B6: the ADR number report', () => {
  /* eslint-disable @typescript-eslint/no-var-requires */
  const { CAVEAT, adrReport, renderAdrReport } = require('../knowledge-graph/adrs');
  /* eslint-enable @typescript-eslint/no-var-requires */

  const TRACKED = [
    'docs/adr/ADR-001-a.md', 'docs/adr/ADR-002-b.md', 'docs/adr/ADR-002-c.md', 'docs/adr/ADR-005-d.md',
    'docs/adr/README.md', 'docs/adr/nav-groups.json', 'docs/adr/sub/ADR-003-x.md', 'docs/guides/ADR-004-y.md',
  ];

  it('reads tracked filenames: a shared number is occupied, never a gap, and listed with both files', () => {
    expect(adrReport(TRACKED)).toEqual({
      numbers: [1, 2, 5], highest: 5, gaps: [3, 4],
      duplicates: [{ number: 2, files: ['docs/adr/ADR-002-b.md', 'docs/adr/ADR-002-c.md'] }],
      unnumbered: [], caveat: CAVEAT,
    });
    expect(CAVEAT).toMatch(/open branch/);
    expect(renderAdrReport(adrReport(TRACKED))).toBe([
      'ADR numbers in use: 3 (001–002, 005)',
      'Highest: 005',
      'Gaps: 003, 004',
      'Duplicates: 1',
      '  ADR-002: docs/adr/ADR-002-b.md, docs/adr/ADR-002-c.md',
      CAVEAT, '',
    ].join('\n'));
  });

  it('reports an empty set plainly', () => {
    expect(renderAdrReport(adrReport([]))).toBe(['ADR numbers in use: 0', 'Highest: none', 'Gaps: none', 'Duplicates: none', CAVEAT, ''].join('\n'));
  });

  it('the CLI reads the tracked list and never the graph, which drops duplicate numbers', () => {
    const root = repo({ duplicateAdr: true });
    put(root, 'docs/adr/ADR-009-untracked.md', '# ADR-009: Not staged\n');
    const result = run(root, ['adrs']);
    expect(result.status).toBe(0);
    expect(result.builds).toBe(0);
    expect(result.stdout).toContain('ADR numbers in use: 2 (001–002)');
    expect(result.stdout).toContain('ADR-002: docs/adr/ADR-002-again.md, docs/adr/ADR-002-new.md');
    expect(result.stdout).not.toContain('009');
    expect(JSON.parse(run(root, ['adrs', '--json']).stdout).duplicates).toEqual([
      { number: 2, files: ['docs/adr/ADR-002-again.md', 'docs/adr/ADR-002-new.md'] },
    ]);
  });

  it.each([[['adrs', 'extra']], [['adrs', '--json', '--json']]])('refuses %j with exit 2', args => {
    const result = run(repo(), args);
    expect(result.status).toBe(2);
    expect(result.stderr).toMatch(/^Usage: /);
  });

  it('exits 1 in the H1 format when the tracked list fails', () => {
    const failing = () => { throw Object.assign(new Error('secret-detail'), { code: 'KG_SOURCE_LIST_FAILED', type: 'git.LS_FILES' }); };
    const result = run(repo(), ['adrs'], { listTracked: failing });
    expect(result.status).toBe(1);
    expect(result.stderr).toBe('Knowledge graph failed: KG_SOURCE_LIST_FAILED -:- (git.LS_FILES)\n');
  });
});
