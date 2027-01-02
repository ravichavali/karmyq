import { execFileSync } from 'child_process';
import { readFileSync } from 'fs';
import { join } from 'path';

const {
  OntologyInputError,
  buildGraph,
  collectInputs,
  parseOntology,
  validateOntology,
} = require('../knowledge-graph/build.js');
const { scanEvents } = require('../knowledge-graph/events');

const ROOT = join(__dirname, '../..');

function ontologyWith(overrides: Record<string, unknown> = {}) {
  return {
    formatVersion: 1,
    nodeTypes: ['Service', 'Event'],
    edgeTypes: {
      publishes: { from: ['Service'], to: ['Event'] },
    },
    vocabularies: {
      adrStatuses: ['proposed', 'accepted', 'implemented', 'superseded', 'deprecated'],
      eventNamePattern: '^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$',
      legacyEventNames: ['community.config.created', 'community.config.updated'],
      bugSeverities: ['critical', 'high', 'medium', 'low', 'unknown'],
      bugAreas: ['security', 'unknown'],
    },
    internalWorkQueues: [],
    ...overrides,
  };
}

function expectInputError(yaml: string, code?: string) {
  try {
    parseOntology(yaml);
    throw new Error('parseOntology unexpectedly accepted invalid input');
  } catch (error) {
    expect(error).toBeInstanceOf(OntologyInputError);
    expect((error as Error).name).toBe('OntologyInputError');
    expect((error as { code?: string }).code).toBe(code ?? 'ONTOLOGY_INPUT_ERROR');
  }
}

describe('Sprint 150 ontology source', () => {
  const ontology = parseOntology(readFileSync(join(ROOT, 'docs/ontology.yaml'), 'utf8'));

  test('pins the controlled ADR, bug and event vocabularies exactly', () => {
    expect(ontology.vocabularies.adrStatuses).toEqual([
      'proposed',
      'accepted',
      'implemented',
      'superseded',
      'deprecated',
    ]);
    expect(ontology.vocabularies.bugSeverities).toEqual([
      'critical',
      'high',
      'medium',
      'low',
      'unknown',
    ]);
    expect(ontology.vocabularies.bugAreas).toEqual([
      'security',
      'auth',
      'community',
      'request',
      'reputation',
      'notification',
      'messaging',
      'social-graph',
      'cleanup',
      'geocoding',
      'simulation',
      'frontend',
      'mobile',
      'landing',
      'infrastructure',
      'ci',
      'docs',
      'unknown',
    ]);
    expect(ontology.vocabularies.eventNamePattern).toBe('^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$');
    expect(new RegExp(ontology.vocabularies.eventNamePattern).test('match_completed')).toBe(true);
    expect(new RegExp(ontology.vocabularies.eventNamePattern).test('community.config.created')).toBe(false);
    expect(ontology.vocabularies.legacyEventNames).toEqual([
      'community.config.created',
      'community.config.updated',
    ]);
  });

  test('pins every allowed edge and endpoint type', () => {
    expect(ontology.edgeTypes).toEqual({
      'depends-on': { from: ['Service'], to: ['Service'] },
      publishes: { from: ['Service'], to: ['Event'] },
      subscribes: { from: ['Service'], to: ['Event'] },
      owns: { from: ['Service'], to: ['Schema'] },
      provides: { from: ['Service'], to: ['Endpoint'] },
      'related-to': { from: ['ADR'], to: ['ADR'] },
      governs: { from: ['ADR'], to: ['Service', 'Concept'] },
      supersedes: { from: ['ADR'], to: ['ADR'] },
      'fixed-by': { from: ['Bug'], to: ['PR'] },
      'scoped-to': { from: ['Gotcha'], to: ['Path'] },
      'see-also': { from: ['Gotcha'], to: ['Gotcha'] },
      'realized-by': { from: ['Concept'], to: ['Endpoint'] },
      describes: { from: ['PublicPage'], to: ['Concept', 'ADR'] },
      // Sprint 152 B2 (ADR-110): an ADR's link file names the paths its decision lives in.
      'realized-in': { from: ['ADR'], to: ['Path'] },
      demonstrates: { from: ['DemoStory'], to: ['Concept', 'ADR'] },
    });
  });

  test('declares only the reviewed same-service internal work queue', () => {
    expect(ontology.internalWorkQueues).toEqual([
      { name: 'karmyq-community-evolution', service: 'reputation-service' },
    ]);
  });
});

describe('parseOntology', () => {
  test('accepts a real YAML document and returns no validation errors', () => {
    const parsed = parseOntology(`
formatVersion: 1
nodeTypes: [Service, Event]
edgeTypes:
  publishes:
    from: [Service]
    to: [Event]
vocabularies:
  adrStatuses: [proposed, accepted, implemented, superseded, deprecated]
  eventNamePattern: '^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$'
  legacyEventNames: [community.config.created, community.config.updated]
  bugSeverities: [critical, high, medium, low, unknown]
  bugAreas: [security, unknown]
internalWorkQueues: []
`);
    expect(parsed.formatVersion).toBe(1);
    expect(validateOntology(parsed)).toEqual([]);
  });

  test.each([
    ['duplicate keys', 'formatVersion: 1\nformatVersion: 2', 'DUPLICATE_KEY'],
    ['an unresolved custom tag', 'a: !custom x', 'TAG_RESOLVE_FAILED'],
    ['an unsupported explicit global tag', 'a: !<tag:example.com,2026:exec> x', 'TAG_RESOLVE_FAILED'],
  ])('rejects %s with a typed sanitized error', (_name, yaml, parserCode) => {
    try {
      parseOntology(yaml);
      throw new Error('parseOntology unexpectedly accepted invalid YAML');
    } catch (error) {
      expect(error).toBeInstanceOf(OntologyInputError);
      expect((error as { code?: string }).code).toBe('ONTOLOGY_INPUT_ERROR');
      expect((error as Error).message).toContain(parserCode);
      expect((error as Error).message).not.toContain('tag:example.com,2026:exec');
      expect((error as Error).message).not.toContain('!custom x');
    }
  });

  test.each([
    ['a scalar document', '42'],
    ['an array document', '[]'],
    ['the wrong format version', 'formatVersion: 2'],
    ['a non-array node type declaration', 'nodeTypes: Service'],
    ['an unknown node type', 'nodeTypes: [Service, Mystery]'],
    ['an invalid edge declaration', 'edgeTypes: []'],
    ['a non-array internal queue declaration', 'internalWorkQueues: {}'],
    ['a non-object internal queue entry', 'internalWorkQueues: [queue]'],
    ['an empty internal queue name', 'internalWorkQueues: [{name: "", service: reputation-service}]'],
    ['an empty internal queue service', 'internalWorkQueues: [{name: queue, service: ""}]'],
    ['duplicate internal queue names', 'internalWorkQueues: [{name: queue, service: one}, {name: queue, service: two}]'],
  ])('rejects %s', (_name, yaml) => {
    expectInputError(yaml);
  });

  test('validateOntology reports exact structural errors instead of throwing', () => {
    expect(validateOntology(ontologyWith({ formatVersion: 2 }))).toEqual([
      'formatVersion must be 1',
    ]);
    expect(validateOntology(ontologyWith({
      internalWorkQueues: [
        { name: 'queue', service: 'one' },
        { name: 'queue', service: 'two' },
      ],
    }))).toEqual(['internalWorkQueues names must be unique']);
  });
});

describe('Sprint 150 deterministic graph assembly', () => {
  const ontology = parseOntology(readFileSync(join(ROOT, 'docs/ontology.yaml'), 'utf8'));
  const ev = (path: string, line = 1) => ({ path, line });
  const node = (id: string, type: string, attributes: Record<string, unknown>, evidence = [ev('fixture.md')]) => ({
    id, type, label: id, attributes, evidence,
  });
  const edge = (from: string, type: string, to: string, evidence = [ev('fixture.md')]) => ({ from, type, to, evidence });

  function compactInputs() {
    return {
      ontology,
      documents: {
        nodes: [
          node('service:a', 'Service', { path: 'services/a' }, [ev('services/registry.json', 2)]),
          node('schema:auth', 'Schema', { reserved: false }, [ev('infrastructure/postgres/init.sql', 4)]),
          node('adr:002', 'ADR', { status: 'accepted' }, [ev('docs/adr/ADR-002-two.md', 3)]),
          node('adr:001', 'ADR', { status: 'implemented' }, [ev('docs/adr/ADR-001-one.md', 3)]),
          node('bug:BUG-001', 'Bug', { severity: 'high', area: 'auth' }, [ev('docs/BUGS.md', 8)]),
          node('pr:1', 'PR', { number: 1 }, [ev('docs/BUGS.md', 10)]),
          node('gotcha:safe', 'Gotcha', { owner: 'tests' }, [ev('docs/gotchas/safe.json')]),
          node('path:docs/', 'Path', { path: 'docs/' }, [ev('docs/gotchas/safe.json')]),
          node('concept:trust', 'Concept', { source: 'docs/concepts/trust.md' }, [ev('docs/concepts/trust.md')]),
          node('page:/docs/concepts/trust', 'PublicPage', { route: '/docs/concepts/trust' }, [ev('docs/concepts/trust.md')]),
          node('endpoint:a:GET:/thing', 'Endpoint', { method: 'GET', path: '/thing' }, [ev('services/registry.json', 5)]),
          node('demo-story:onehop.maria', 'DemoStory', { kind: 'one-hop-floor', description: 'Maria shows ≥4 one-hop neighbors.' }, [ev('services/simulation-service/src/fixtures/curatedDemo/manifest.ts', 503)]),
        ],
        edges: [
          edge('service:a', 'owns', 'schema:auth', [ev('services/registry.json', 7)]),
          edge('service:a', 'provides', 'endpoint:a:GET:/thing', [ev('services/registry.json', 5)]),
          edge('adr:002', 'related-to', 'adr:001', [ev('docs/adr/ADR-002-two.md', 6)]),
          edge('bug:BUG-001', 'fixed-by', 'pr:1', [ev('docs/BUGS.md', 10)]),
          edge('gotcha:safe', 'scoped-to', 'path:docs/', [ev('docs/gotchas/safe.json')]),
          edge('page:/docs/concepts/trust', 'describes', 'concept:trust', [ev('docs/concepts/trust.md')]),
        ],
        diagnostics: [],
        coverage: [
          { family: 'services', files: ['services/registry.json'], records: 1, complete: true },
          { family: 'endpoints', files: ['services/registry.json'], records: 1, complete: true },
          { family: 'adrs', files: ['docs/adr/ADR-001-one.md', 'docs/adr/ADR-002-two.md'], records: 2, complete: true },
          { family: 'bugs', files: ['docs/BUGS.md'], records: 1, complete: true },
          { family: 'gotchas', files: ['docs/gotchas/safe.json'], records: 1, complete: true },
          { family: 'schemas', files: ['infrastructure/postgres/init.sql'], records: 1, complete: true },
          { family: 'publicPages', files: ['docs/concepts/trust.md'], records: 1, complete: true },
          { family: 'demoStories', files: ['services/simulation-service/src/fixtures/curatedDemo/manifest.ts'], records: 1, complete: true },
        ],
      },
      eventFacts: {
        published: [
          { service: 'a', name: 'request_created', evidence: ev('services/a/src/publisher.ts', 5) },
          { service: 'a', name: 'request_created', evidence: ev('services/a/src/publisher.ts', 3) },
        ],
        subscribed: [{ service: 'a', name: 'request_created', evidence: ev('services/a/src/subscriber.ts', 8) }],
        classifications: [{ name: 'request_created', kind: 'routed', consumers: ['notification'], evidence: [ev('services/a/src/publisher.ts', 5)] }],
        dynamic: [], internalQueueViolations: [], unclassifiedQueueSites: [], foreignConsumerQueues: [],
      },
      eventFiles: ['services/a/src/publisher.ts', 'services/a/src/subscriber.ts'],
    };
  }

  test('pins the exact sorted all-family graph and merges duplicate event evidence', () => {
    expect(buildGraph(compactInputs())).toEqual({
      formatVersion: 1,
      nodes: [
        node('adr:001', 'ADR', { status: 'implemented' }, [ev('docs/adr/ADR-001-one.md', 3)]),
        node('adr:002', 'ADR', { status: 'accepted' }, [ev('docs/adr/ADR-002-two.md', 3)]),
        node('bug:BUG-001', 'Bug', { severity: 'high', area: 'auth' }, [ev('docs/BUGS.md', 8)]),
        node('concept:trust', 'Concept', { source: 'docs/concepts/trust.md' }, [ev('docs/concepts/trust.md')]),
        node('demo-story:onehop.maria', 'DemoStory', { kind: 'one-hop-floor', description: 'Maria shows ≥4 one-hop neighbors.' }, [ev('services/simulation-service/src/fixtures/curatedDemo/manifest.ts', 503)]),
        node('endpoint:a:GET:/thing', 'Endpoint', { method: 'GET', path: '/thing' }, [ev('services/registry.json', 5)]),
        {
          ...node('event:request_created', 'Event', { name: 'request_created', classification: 'routed', consumers: ['notification'] }),
          label: 'request_created',
          evidence: [ev('services/a/src/publisher.ts', 3), ev('services/a/src/publisher.ts', 5), ev('services/a/src/subscriber.ts', 8)],
        },
        node('gotcha:safe', 'Gotcha', { owner: 'tests' }, [ev('docs/gotchas/safe.json')]),
        node('page:/docs/concepts/trust', 'PublicPage', { route: '/docs/concepts/trust' }, [ev('docs/concepts/trust.md')]),
        node('path:docs/', 'Path', { path: 'docs/' }, [ev('docs/gotchas/safe.json')]),
        node('pr:1', 'PR', { number: 1 }, [ev('docs/BUGS.md', 10)]),
        node('schema:auth', 'Schema', { reserved: false }, [ev('infrastructure/postgres/init.sql', 4)]),
        node('service:a', 'Service', { path: 'services/a' }, [ev('services/registry.json', 2)]),
      ],
      edges: [
        edge('adr:002', 'related-to', 'adr:001', [ev('docs/adr/ADR-002-two.md', 6)]),
        edge('bug:BUG-001', 'fixed-by', 'pr:1', [ev('docs/BUGS.md', 10)]),
        edge('gotcha:safe', 'scoped-to', 'path:docs/', [ev('docs/gotchas/safe.json')]),
        edge('page:/docs/concepts/trust', 'describes', 'concept:trust', [ev('docs/concepts/trust.md')]),
        edge('service:a', 'owns', 'schema:auth', [ev('services/registry.json', 7)]),
        edge('service:a', 'provides', 'endpoint:a:GET:/thing', [ev('services/registry.json', 5)]),
        edge('service:a', 'publishes', 'event:request_created', [ev('services/a/src/publisher.ts', 3), ev('services/a/src/publisher.ts', 5)]),
        edge('service:a', 'subscribes', 'event:request_created', [ev('services/a/src/subscriber.ts', 8)]),
      ],
      diagnostics: [],
      coverage: [
        { family: 'adrs', files: ['docs/adr/ADR-001-one.md', 'docs/adr/ADR-002-two.md'], records: 2, complete: true },
        { family: 'bugs', files: ['docs/BUGS.md'], records: 1, complete: true },
        { family: 'demoStories', files: ['services/simulation-service/src/fixtures/curatedDemo/manifest.ts'], records: 1, complete: true },
        { family: 'endpoints', files: ['services/registry.json'], records: 1, complete: true },
        { family: 'events', files: ['services/a/src/publisher.ts', 'services/a/src/subscriber.ts'], records: 1, complete: true },
        { family: 'gotchas', files: ['docs/gotchas/safe.json'], records: 1, complete: true },
        { family: 'publicPages', files: ['docs/concepts/trust.md'], records: 1, complete: true },
        { family: 'schemas', files: ['infrastructure/postgres/init.sql'], records: 1, complete: true },
        { family: 'services', files: ['services/registry.json'], records: 1, complete: true },
      ],
    });
  });

  test('is byte-identical under shuffled observations and CRLF evidence inputs', () => {
    const first = buildGraph(compactInputs());
    const shuffled = compactInputs();
    shuffled.documents.nodes.reverse();
    shuffled.documents.edges.reverse();
    shuffled.documents.coverage.reverse();
    shuffled.eventFacts.published.reverse();
    expect(JSON.stringify(buildGraph(shuffled), null, 2)).toBe(JSON.stringify(first, null, 2));
    expect(JSON.stringify(first)).not.toMatch(/generatedAt|absolutePath|headSha|EXECUTABLE_SENTINEL/);
  });

  test('diagnoses incompatible identities and drops unresolved edges without synthetic nodes', () => {
    const input: any = compactInputs();
    input.eventFacts = { published: [], subscribed: [], classifications: [], dynamic: [], internalQueueViolations: [], unclassifiedQueueSites: [], foreignConsumerQueues: [] };
    input.documents.nodes.push(node('service:a', 'Service', { path: 'services/other' }, [ev('other.md', 9)]));
    input.documents.edges.push(edge('adr:001', 'related-to', 'adr:999', [ev('docs/adr/ADR-001-one.md', 6)]));
    const graph: any = buildGraph(input);
    expect(graph.nodes.filter((n: any) => n.id === 'adr:999')).toEqual([]);
    expect(graph.edges.filter((e: any) => e.to === 'adr:999')).toEqual([]);
    expect(graph.diagnostics).toEqual(expect.arrayContaining([
      expect.objectContaining({ code: 'GRAPH_ID_CONFLICT' }),
      expect.objectContaining({ code: 'GRAPH_EDGE_TARGET_MISSING', evidence: [ev('docs/adr/ADR-001-one.md', 6)] }),
    ]));
  });

  test('projects dedicated transport facts without a registry comparison', () => {
    const eventFacts = scanEvents([
      { path: 'packages/shared/events/routes.ts', text: "export const DEDICATED_EVENTS = Object.freeze({ match_completed: { queue: 'karmyq-completion-dispatch', consumers: ['social-graph'] } });" },
      { path: 'services/social-graph-service/src/events/subscriber.ts', text: [
        "import Queue from 'bull';", "const q = new Queue('karmyq-completion-social-graph', REDIS);",
        "q.add('match_completed', {});", "q.process('match_completed', handler);",
      ].join('\n') },
    ], {});
    const graph: any = buildGraph({ ontology, documents: { nodes: [
      node('service:social-graph-service', 'Service', { path: 'services/social-graph-service' }),
    ], edges: [], diagnostics: [], coverage: [] }, eventFacts, eventFiles: ['services/social-graph-service/src/events/subscriber.ts'] });
    expect(graph.edges).toEqual([
      edge('service:social-graph-service', 'publishes', 'event:match_completed', [ev('services/social-graph-service/src/events/subscriber.ts', 3)]),
      edge('service:social-graph-service', 'subscribes', 'event:match_completed', [ev('services/social-graph-service/src/events/subscriber.ts', 4)]),
    ]);
    expect(graph.nodes.find((n: any) => n.id === 'event:match_completed').attributes).toMatchObject({ classification: 'dedicated' });
  });

  test('emits named taxonomy and extraction-coverage warnings', () => {
    const input: any = compactInputs();
    // Sprint 154: the ADR header diagnostics come from documents.js (before deduplication), not from the ADR node.
    input.documents.nodes.find((n: any) => n.id === 'adr:001').attributes.status = 'unknown';
    input.documents.nodes.find((n: any) => n.id === 'bug:BUG-001').attributes.severity = 'unknown';
    input.documents.nodes.find((n: any) => n.id === 'bug:BUG-001').attributes.area = 'unknown';
    input.eventFacts.published[0].name = 'Bad.Name';
    input.eventFacts.dynamic = ['services/a/src/dynamic.ts'];
    input.eventFacts.unclassifiedQueueSites = [{ code: 'UNCLASSIFIED_QUEUE_SITE', path: 'services/a/src/q.ts', line: 7, queue: 'unknown' }];
    input.eventFacts.unresolvedPublishes = [{ path: 'services/a/src/p.ts', line: 3, form: 'member call' }];
    const graph: any = buildGraph(input);
    expect(graph.diagnostics.map((d: any) => d.code)).toEqual(expect.arrayContaining([
      'BUG_AREA_UNKNOWN', 'BUG_SEVERITY_UNKNOWN', 'EVENT_NAME_DYNAMIC',
      'EVENT_NAME_INVALID', 'EVENT_PUBLISH_UNRESOLVED', 'UNCLASSIFIED_QUEUE_SITE',
    ]));
    expect(graph.diagnostics.map((d: any) => d.code)).not.toContain('ADR_STATUS_UNKNOWN');
    expect(graph.diagnostics.find((d: any) => d.code === 'EVENT_PUBLISH_UNRESOLVED').evidence).toEqual([ev('services/a/src/p.ts', 3)]);
    expect(graph.coverage.find((c: any) => c.family === 'events').complete).toBe(false);
  });

  test('an unresolved publishEvent alone leaves event coverage incomplete', () => {
    const input: any = compactInputs();
    const complete: any = buildGraph(compactInputs());
    input.eventFacts.unresolvedPublishes = [{ path: 'services/a/src/p.ts', line: 3, form: 'call' }];
    const graph: any = buildGraph(input);
    expect(graph.coverage.find((c: any) => c.family === 'events').complete).toBe(false);
    expect(complete.coverage.find((c: any) => c.family === 'events').complete).toBe(true);
  });

  test('live collection preserves independently enumerated ADR identities and structural integrity', () => {
    const graph: any = buildGraph(collectInputs(ROOT));
    const expectedAdrs = execFileSync('git', ['ls-files', '-z', '--', 'docs/adr'], { cwd: ROOT, encoding: 'utf8' })
      .split('\0').filter(Boolean).filter(path => /^docs\/adr\/ADR-[^/]+\.md$/.test(path)).sort();
    expect(graph.coverage.find((c: any) => c.family === 'adrs').files).toEqual(expectedAdrs);
    const ids = new Set(graph.nodes.map((n: any) => n.id));
    expect(ids.size).toBe(graph.nodes.length);
    for (const item of [...graph.nodes, ...graph.edges]) expect(item.evidence.length).toBeGreaterThan(0);
    for (const item of graph.edges) {
      expect(ids.has(item.from)).toBe(true);
      expect(ids.has(item.to)).toBe(true);
    }
    // Sprint 152 PR A reconciled every ADR Status line with its README row, so the live record has no mismatch left
    // (it was ADR-032's until then). The detector itself stays covered by sprint-150-kg-sources on synthetic input.
    expect(graph.diagnostics.filter((d: any) => d.code === 'ADR_STATUS_INDEX_MISMATCH')).toEqual([]);
    expect(graph.nodes.find((n: any) => n.id === 'event:match_accepted').attributes.classification).toBe('routed'); // dropped until Sprint 164
    expect(graph.nodes.find((n: any) => n.id === 'demo-story:onehop.maria').attributes.description).toContain('≥4');
  });
});
