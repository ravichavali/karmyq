import { execFileSync } from 'child_process';
import { mkdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { ROOT, scratchDirs, tracked, trackedAt } from './helpers/workspaces';

const { listSources, readSource, writeGraph } = require('../knowledge-graph/io') as {
  listSources(rootDir: string): string[];
  readSource(rootDir: string, relativePath: string): string;
  writeGraph(rootDir: string, graph: unknown): void;
};

const { listAdrFiles } = require('../../scripts/lib/adr-files');
const { buildDocRoutes } = require('../../scripts/generate-docs');
const { parseRoutePolicy, scanEvents } = require('../knowledge-graph/events');
const { normalizeAdrStatus, parseAdrIndex, scanDocuments } = require('../knowledge-graph/documents');
const { buildGraph, collectInputs } = require('../knowledge-graph/build');
const serviceContext = require('../../scripts/generate-service-context');
const gotchas = require('../../scripts/gotcha-registry');

const scratch = scratchDirs();
afterAll(() => scratch.cleanup());

function repository(): string {
  const root = scratch.make('kg-sources-');
  execFileSync('git', ['init', '--quiet'], { cwd: root });
  execFileSync('git', ['config', 'user.email', 'kg@example.invalid'], { cwd: root });
  execFileSync('git', ['config', 'user.name', 'KG fixture'], { cwd: root });
  execFileSync('git', ['config', 'core.protectNTFS', 'false'], { cwd: root });
  return root;
}

function put(root: string, relativePath: string, text = 'fixture\n'): void {
  const absolute = join(root, ...relativePath.split('/'));
  mkdirSync(dirname(absolute), { recursive: true });
  writeFileSync(absolute, text);
}

function stage(root: string, ...paths: string[]): void {
  execFileSync('git', ['add', '--', ...paths], { cwd: root });
}

function stageVirtual(root: string, relativePath: string): void {
  const hash = execFileSync('git', ['hash-object', '-w', '--stdin'], {
    cwd: root, input: 'newline path fixture\n', encoding: 'utf8',
  }).trim();
  execFileSync('git', ['update-index', '--add', '--cacheinfo', '100644', hash, relativePath], { cwd: root });
}

function minimalGraphRepository(lineEnding = '\n'): string {
  const root = repository();
  const ontology = readFileSync(join(ROOT, 'docs/ontology.yaml'), 'utf8').replace(/\r\n?/g, '\n').replace(/\n/g, lineEnding);
  const registry = JSON.stringify({ services: {
    'one-service': { path: 'services/one-service', dependencies: { services: [] }, apis: { provides: [] }, database_schemas: [] },
  } }, null, 2).replace(/\n/g, lineEnding);
  put(root, 'docs/ontology.yaml', ontology);
  put(root, 'services/registry.json', registry);
  stage(root, 'docs/ontology.yaml', 'services/registry.json');
  return root;
}

function broadInventory(root: string): string[] {
  return execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' })
    .split('\0')
    .filter(Boolean)
    .sort();
}

function link(target: string, path: string, type: 'file' | 'junction'): void {
  symlinkSync(target, path, type);
}

describe('Sprint 150 indexed source inventory', () => {
  it('uses the one trackedAt helper and preserves complete path identities', () => {
    const root = repository();
    const paths = [
      'docs/ontology.yaml',
      'docs/BUGS.md',
      'docs/adr/ADR-not-numeric.md',
      'docs/concepts/trust.md',
      'docs/guides/guide.md',
      'docs/gotchas/example.json',
      'docs/gotchas/example.md',
      'services/registry.json',
      'packages/shared/events/routes.ts',
      'services/example/src/direct.js',
      'services/example/src/routes/nested.ts',
      'services/example/src/a file.ts',
      'services/example/tests/ignored.ts',
      'services/example/src/ignored.test.ts',
      'services/example/node_modules/ignored.js',
      'services/example/dist/ignored.js',
      'apps/landing/src/data/docs/concepts.json',
      'infrastructure/postgres/migrations/001.sql',
      'docs/generated/knowledge-graph/graph.json',
    ];
    for (const p of paths) put(root, p);
    stage(root, ...paths);
    stageVirtual(root, 'services/example/src/a\nfile.ts');

    const expected = broadInventory(root).filter(p =>
      p === 'docs/ontology.yaml' ||
      p === 'docs/BUGS.md' ||
      /^docs\/(adr|concepts|guides)\/[^/]+\.md$/.test(p) ||
      /^docs\/gotchas\/[^/]+\.(json|md)$/.test(p) ||
      p === 'services/registry.json' ||
      /^packages\/shared\/events\/[^/]+\.[jt]s$/.test(p) ||
      (/^services\/[^/]+\/src\/.+\.[jt]s$/.test(p) && !/\.(test|spec)\.[jt]s$/.test(p)) ||
      /^apps\/landing\/src\/data\/docs\/.+\.json$/.test(p) ||
      /^infrastructure\/postgres\/.+\.sql$/.test(p)
    );

    expect(listSources(root)).toEqual(expected);
    expect(trackedAt(root, 'services/example/src')).toEqual(broadInventory(root).filter(p => p.startsWith('services/example/src/')));
    expect(tracked('services/registry.json')).toEqual(['services/registry.json']);
    expect(ROOT).not.toBe(root);
  });

  it('builds document routes from the supplied root instead of the enclosing checkout', () => {
    const root = repository();
    put(root, 'docs/adr/ADR-fixture.md');
    put(root, 'docs/concepts/fixture.md');
    put(root, 'services/example/CONTEXT.md');
    put(root, 'services/registry.json', JSON.stringify({ services: {
      example: { path: 'services/example' },
      wrong: { path: 'services/example' },
    } }));
    const routes = buildDocRoutes(root);
    expect(Array.from(routes.adrs)).toEqual(['ADR-fixture']);
    expect(Array.from(routes.concepts)).toEqual(['fixture']);
    expect(Array.from(routes.services)).toEqual(['example']);
  });

  it('uses supplied indexed ADR paths, while omitted paths retain broad disk discovery', () => {
    const root = repository();
    put(root, 'docs/adr/ADR-one.md');
    put(root, 'docs/adr/ADR-001-two.md');
    put(root, 'docs/adr/adr-ignored.md');
    put(root, 'docs/adr/README.md');
    expect(listAdrFiles(root)).toEqual(['ADR-001-two.md', 'ADR-one.md']);
    expect(listAdrFiles(root, { paths: [
      'docs/adr/ADR-index-only.md',
      'docs/adr/nested/ADR-nested.md',
      'services/example/ADR-wrong-directory.md',
    ] })).toEqual(['ADR-index-only.md']);
  });

  it('loads a registry through the safe reader without running the generator on import', () => {
    const root = repository();
    put(root, 'services/registry.json', '{"services":{"example":{"path":"services/example"}}}\n');
    const reads: string[] = [];
    const registry = serviceContext.loadRegistry(root, {
      readSource: (rootDir: string, p: string) => {
        reads.push(p);
        return readSource(rootDir, p);
      },
    });
    expect(registry.services.example.path).toBe('services/example');
    expect(reads).toEqual(['services/registry.json']);
    expect(serviceContext.loadRegistry(ROOT).services['auth-service']).toBeDefined();
  });
});

describe('Sprint 150 safe reads and writes', () => {
  it.each([
    '/outside.txt',
    'C:/outside.txt',
    '../outside.txt',
    'docs/../../outside.txt',
    'docs\\..\\..\\outside.txt',
    '.git/config',
    'docs/.git/config',
  ])('refuses unsafe source path %s before opening it', p => {
    const root = repository();
    expect(() => readSource(root, p)).toThrow(expect.objectContaining({ code: 'UNSAFE_SOURCE_PATH' }));
  });

  it('reads a contained source and rejects a real directory junction escape without exposing contents', () => {
    const root = repository();
    const outside = scratch.make('kg-outside-');
    const secret = 'directory-secret-not-for-output';
    put(root, 'docs/inside.md', 'safe\n');
    writeFileSync(join(outside, 'escape.md'), secret);
    link(outside, join(root, 'docs', 'linked'), 'junction');
    expect(readSource(root, 'docs/inside.md')).toBe('safe\n');
    expect(() => readSource(root, 'docs/linked/escape.md')).toThrow(expect.objectContaining({ code: 'UNSAFE_SOURCE_PATH' }));
    try {
      readSource(root, 'docs/linked/escape.md');
    } catch (error: any) {
      expect(error.message).not.toContain(secret);
    }
  });

  it('writes only the fixed graph destination and refuses output and ancestor links', () => {
    const root = repository();
    const outside = scratch.make('kg-output-outside-');
    writeGraph(root, { nodes: [], edges: [] });
    expect(readFileSync(join(root, 'docs', 'generated', 'knowledge-graph', 'graph.json'), 'utf8')).toBe(
      '{\n  "nodes": [],\n  "edges": []\n}\n'
    );
    expect(broadInventory(root)).toEqual([]);

    const linkedOutput = repository();
    mkdirSync(join(linkedOutput, 'docs', 'generated', 'knowledge-graph'), { recursive: true });
    link(outside, join(linkedOutput, 'docs', 'generated', 'knowledge-graph', 'graph.json'), 'junction');
    expect(() => writeGraph(linkedOutput, { nodes: [] })).toThrow(expect.objectContaining({ code: 'UNSAFE_GRAPH_OUTPUT' }));

    const danglingOutput = repository();
    mkdirSync(join(danglingOutput, 'docs', 'generated', 'knowledge-graph'), { recursive: true });
    link(join(outside, 'missing'), join(danglingOutput, 'docs', 'generated', 'knowledge-graph', 'graph.json'), 'junction');
    expect(() => writeGraph(danglingOutput, { nodes: [] })).toThrow(expect.objectContaining({ code: 'UNSAFE_GRAPH_OUTPUT' }));

    const second = repository();
    put(second, 'docs/placeholder', 'x');
    link(outside, join(second, 'docs', 'generated'), 'junction');
    expect(() => writeGraph(second, { nodes: [] })).toThrow(expect.objectContaining({ code: 'UNSAFE_GRAPH_OUTPUT' }));
  });
});

describe('Sprint 150 indexed gotcha reader adapter', () => {
  function validEntry(root: string, slug = 'example'): void {
    put(root, `docs/gotchas/${slug}.json`, JSON.stringify({
      title: 'Example', owner: 'tests', created: '2026-12-08', scope: ['docs/'], expires: '2027-12-08',
    }));
    put(root, `docs/gotchas/${slug}.md`, '# Example\n');
  }

  it('reads only indexed sidecars and bodies through the supplied safe reader', () => {
    const root = repository();
    validEntry(root);
    put(root, 'docs/gotchas/unindexed.json', '{not json and not read');
    const reads: string[] = [];
    const result = gotchas.loadRegistry(root, {
      paths: ['docs/gotchas/example.json', 'docs/gotchas/example.md'],
      readSource: (rootDir: string, p: string) => {
        reads.push(p);
        return readSource(rootDir, p);
      },
    });
    expect(result.errors).toEqual([]);
    expect(result.entries).toHaveLength(1);
    expect(result.entries[0].body).toBe('# Example\n');
    expect(reads.sort()).toEqual(['docs/gotchas/example.json', 'docs/gotchas/example.md']);
    expect(gotchas.validateSchema(result.entries[0])).toEqual([]);
  });

  it('sanitizes malformed JSON to a stable code, path and line without leaking input', () => {
    const root = repository();
    put(root, 'docs/gotchas/bad.json', '{\n  "title": "secret-value",\n  broken\n}\n');
    const result = gotchas.loadRegistry(root, {
      paths: ['docs/gotchas/bad.json'],
      readSource,
    });
    expect(result.entries).toEqual([]);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]).toMatch(/^KG_GOTCHA_JSON_INVALID docs\/gotchas\/bad\.json:3$/);
    expect(result.errors[0]).not.toContain('secret-value');
    expect(result.errors[0]).not.toContain('Unexpected');
  });

  it.each(['escape.json', 'escape.md'])('rejects an %s link escape through the real adapter (Windows uses a containing-directory junction because file symlinks need privilege)', name => {
    const root = repository();
    const outside = scratch.make('kg-gotcha-outside-');
    const secret = `sidecar-body-secret-${name}`;
    writeFileSync(join(outside, name), secret);
    if (name.endsWith('.md')) {
      writeFileSync(join(outside, 'escape.json'), JSON.stringify({
        title: 'Example', owner: 'tests', created: '2026-12-08', scope: ['docs/'], expires: '2027-12-08',
      }));
    }
    mkdirSync(join(root, 'docs'), { recursive: true });
    if (process.platform === 'win32') {
      link(outside, join(root, 'docs', 'gotchas'), 'junction');
    } else {
      mkdirSync(join(root, 'docs', 'gotchas'), { recursive: true });
      link(join(outside, name), join(root, 'docs', 'gotchas', name), 'file');
    }
    const paths = ['docs/gotchas/escape.json', 'docs/gotchas/escape.md'];
    expect(() => gotchas.loadRegistry(root, { paths, readSource })).toThrow(
      expect.objectContaining({ code: 'UNSAFE_SOURCE_PATH' })
    );
    try {
      gotchas.loadRegistry(root, { paths, readSource });
    } catch (error: any) {
      expect(error.message).not.toContain(secret);
    }
  });

  it('keeps the legacy disk loader and validation behavior available', () => {
    const root = repository();
    validEntry(root);
    const loaded = gotchas.loadRegistry(root);
    expect(loaded.errors).toEqual([]);
    expect(loaded.entries).toHaveLength(1);
    expect(gotchas.validateSchema(loaded.entries[0])).toEqual([]);
  });
});


describe('Sprint 150 shared binding-aware event facts', () => {
  const dedicated = {
    match_completed: { queue: 'karmyq-completion-dispatch', consumers: ['reputation', 'notification', 'social-graph'] },
    skill_endorsement_changed: { queue: 'karmyq-skill-endorsement-social-graph', consumers: ['social-graph'] },
  };
  const policy = {
    internalWorkQueues: [],
    eventRoutes: { request_created: 'notification' },
    dedicatedEvents: dedicated,
    unconsumedEvents: ['match_accepted'],
  };
  const file = (path: string, text: string) => ({ path, text });

  it('counts only bound transports and retains exact observation evidence', () => {
    const facts = scanEvents([
      file('services/request-service/src/routes/x.ts', [
        "import { publishEvent } from '../events/publisher';",
        "const local = { add(name: string) {}, process(name: string) {} };",
        "local.add('not_an_event'); local.process('not_an_event');",
        "function publishEventLocally(name: string) { return name; }",
        "publishEventLocally('not_an_event');",
        "await publishEvent('request_created', {});",
        "const union: 'match_completed' | 'request_created' = 'request_created';",
      ].join('\n')),
      file('services/request-service/src/routes/local.ts', [
        "function publishEvent(name: string) { return name; }",
        "publishEvent('not_an_event');",
      ].join('\n')),
    ], policy);
    expect(facts.published.map((p: any) => p.name)).toEqual(['request_created']);
    expect(facts.subscribed).toEqual([]);
    expect(facts.published[0].evidence).toEqual({ path: 'services/request-service/src/routes/x.ts', line: 6 });
    expect(facts.dynamic).toEqual([]);
    expect(facts.unclassifiedQueueSites).toEqual([]);
  });

  it('resolves an imported queue constant through a wrapper to producer and consumer facts', () => {
    const facts = scanEvents([
      file('services/auth-service/src/events/constants.ts', "export const ENDORSEMENT_QUEUE = 'karmyq-skill-endorsement-social-graph';"),
      file('services/auth-service/src/events/publish.ts', [
        "import Queue from 'bull';",
        "import { ENDORSEMENT_QUEUE } from './constants';",
        'let queue;',
        'function endorsementQueue() {',
        '  if (!queue) queue = new Queue(ENDORSEMENT_QUEUE, REDIS);',
        '  return queue;',
        '}',
        "endorsementQueue().add('skill_endorsement_changed', {});",
      ].join('\n')),
      file('services/social-graph-service/src/events/subscriber.ts', [
        "import Queue from 'bull';",
        "import { ENDORSEMENT_QUEUE } from '../../../auth-service/src/events/constants';",
        'const q = new Queue(ENDORSEMENT_QUEUE, REDIS);',
        "q.process('skill_endorsement_changed', handler);",
      ].join('\n')),
    ], policy);
    expect(facts.published.map((p: any) => [p.service, p.name, p.via])).toEqual([
      ['auth-service', 'skill_endorsement_changed', 'direct'],
    ]);
    expect(facts.subscribed.map((s: any) => [s.service, s.name, s.transport])).toEqual([
      ['social-graph-service', 'skill_endorsement_changed', 'karmyq-skill-endorsement-social-graph'],
    ]);
    expect(facts.unclassifiedQueueSites).toEqual([]);
    expect(facts.classifications.find((c: any) => c.name === 'skill_endorsement_changed')).toMatchObject({
      kind: 'dedicated', consumers: ['social-graph'],
    });
  });

  it('resolves completion dispatcher fanout without inventing a request-service subscription', () => {
    const facts = scanEvents([
      file('services/request-service/src/events/completionEvents.ts', [
        "import Queue from 'bull';",
        "const TARGETS = ['reputation', 'notification', 'social-graph'] as const;",
        'let dispatch;',
        "dispatch = new Queue('karmyq-completion-dispatch', REDIS);",
        'const targets = TARGETS.map(name => new Queue(`karmyq-completion-${name}`, REDIS));',
        "dispatch.process('match_completed', async job => {",
        "  await Promise.all(targets.map(queue => queue.add('match_completed', job.data)));",
        '});',
        "dispatch.add('match_completed', {});",
      ].join('\n')),
      file('services/reputation-service/src/events/subscriber.ts', [
        "import Queue from 'bull';",
        "const q = new Queue('karmyq-completion-reputation', REDIS);",
        "q.process('match_completed', handler);",
      ].join('\n')),
    ], policy);
    expect(facts.published.map((p: any) => p.name)).toEqual(['match_completed', 'match_completed', 'match_completed', 'match_completed']);
    expect(facts.subscribed.map((s: any) => [s.service, s.name, s.transport])).toEqual([
      ['reputation-service', 'match_completed', 'karmyq-completion-reputation'],
    ]);
    expect(facts.unclassifiedQueueSites).toEqual([]);
    expect(facts.internalQueues).toEqual([]);
  });

  it('censuses a verified same-service unnamed internal queue without minting event facts', () => {
    const internalWorkQueues = [{ name: 'karmyq-community-evolution', service: 'reputation-service' }];
    const facts = scanEvents([
      file('services/reputation-service/src/services/trust.ts', [
        "import Queue from 'bull';",
        'let queue;',
        "function getQueue() { if (!queue) queue = new Queue('karmyq-community-evolution', REDIS); return queue; }",
        'getQueue().add({ communityId }, options);',
      ].join('\n')),
      file('services/reputation-service/src/events/subscriber.ts', [
        "import Queue from 'bull';",
        "const q = new Queue('karmyq-community-evolution', REDIS);",
        'q.process(async job => {});',
      ].join('\n')),
    ], { ...policy, internalWorkQueues });
    expect(facts.published).toEqual([]);
    expect(facts.subscribed).toEqual([]);
    expect(facts.unclassifiedQueueSites).toEqual([]);
    expect(facts.internalQueues).toHaveLength(1);
    expect(facts.internalQueues[0]).toMatchObject({ name: 'karmyq-community-evolution', service: 'reputation-service' });
    expect(facts.internalQueues[0].producers).toHaveLength(1);
    expect(facts.internalQueues[0].consumers).toHaveLength(1);
  });

  it.each([
    ['cross-service producer', [
      "import Queue from 'bull';",
      "const q = new Queue('karmyq-community-evolution', REDIS);",
      'q.add({ communityId });',
    ].join('\n'), 'services/auth-service/src/x.ts'],
    ['unresolved handler', [
      "import Queue from 'bull';",
      "const q = new Queue('karmyq-unreviewed', REDIS);",
      'q.process(handler);',
    ].join('\n'), 'services/reputation-service/src/x.ts'],
  ])('rejects a %s as UNCLASSIFIED_QUEUE_SITE', (_label, text, path) => {
    const facts = scanEvents([file(path, text)], {
      ...policy,
      internalWorkQueues: [{ name: 'karmyq-community-evolution', service: 'reputation-service' }],
    });
    expect(facts.unclassifiedQueueSites.length).toBeGreaterThan(0);
    expect(facts.unclassifiedQueueSites.every((s: any) => s.code === 'UNCLASSIFIED_QUEUE_SITE')).toBe(true);
  });

  it('rejects stale and event-transport-overlapping internal declarations', () => {
    const stale = scanEvents([], {
      ...policy,
      internalWorkQueues: [{ name: 'karmyq-stale', service: 'reputation-service' }],
    });
    expect(stale.internalQueueViolations.join('\n')).toContain('stale');
    const overlap = scanEvents([
      file('services/request-service/src/events/directed.ts', [
        "import Queue from 'bull';",
        "const q = new Queue('karmyq-directed-notifications', REDIS);",
        "q.add('match_completed', {}); q.process('match_completed', handler);",
      ].join('\n')),
    ], {
      ...policy,
      internalWorkQueues: [{ name: 'karmyq-directed-notifications', service: 'request-service' }],
    });
    expect(overlap.internalQueueViolations.join('\n')).toContain('event transport');
    expect(overlap.subscribed).toHaveLength(1);
  });

  it('does not mistake a same-queue retry for dispatcher fanout', () => {
    const facts = scanEvents([
      file('services/notification-service/src/events/subscriber.ts', [
        "import Queue from 'bull';",
        "const q = new Queue('karmyq-completion-notification', REDIS);",
        "q.process('match_completed', async job => { await q.add('match_completed', job.data); });",
      ].join('\n')),
    ], policy);
    expect(facts.subscribed.map((s: any) => s.name)).toEqual(['match_completed']);
  });

  it('parses shared route declarations statically instead of importing them', () => {
    const routes = parseRoutePolicy([file('packages/shared/events/routes.ts', [
      "export const EVENT_ROUTES = Object.freeze({ request_created: 'notification' } as const);",
      "export const DEDICATED_EVENTS = Object.freeze({ match_completed: { queue: 'karmyq-completion-dispatch', consumers: ['reputation', 'notification'] } });",
      "export const UNCONSUMED_EVENTS = new Set(['match_accepted']);",
    ].join('\n'))]);
    expect(routes).toEqual({
      eventRoutes: { request_created: 'notification' },
      dedicatedEvents: { match_completed: { queue: 'karmyq-completion-dispatch', consumers: ['reputation', 'notification'] } },
      unconsumedEvents: ['match_accepted'],
    });
  });
});


describe('Sprint 150 document, schema, page and story extraction', () => {
  const source = (path: string, text: string) => ({ path, text });
  const ids = (result: any, type?: string) => result.nodes
    .filter((node: any) => !type || node.type === type)
    .map((node: any) => node.id);
  const validGotcha = {
    slug: 'safe', jsonPath: 'docs/gotchas/safe.json', bodyPath: 'docs/gotchas/safe.md',
    data: { title: 'Safe', owner: 'tests', created: '2026-12-08', scope: ['docs/guides/'], expires: '2027-12-08' },
    body: '# Safe\n',
  };
  const emptyRegistry = { services: {} };

  it('normalizes only canonical header statuses and preserves qualifiers', () => {
    expect(normalizeAdrStatus('✅ **Accepted** — phase 1 of 2')).toEqual({
      base: 'accepted', detail: 'phase 1 of 2', raw: '✅ **Accepted** — phase 1 of 2',
    });
    expect(normalizeAdrStatus('**Partially Implemented** (phase 2 pending)')).toMatchObject({ base: 'implemented' });
    expect(normalizeAdrStatus('something-new')).toMatchObject({ base: 'unknown', raw: 'something-new' });
    const parsed = parseAdrIndex('- [ADR-032: UI](ADR-032-ui.md) — **Implemented** (phases 1/2)\n');
    expect(parsed.get('032')).toMatchObject({ path: 'ADR-032-ui.md', status: 'Implemented', line: 1 });
  });

  it('uses header status, not a later amendment, and retains a visible ADR-032-style index mismatch', () => {
    const root = repository();
    const adr = [
      '# ADR-032: Server UI', '', '**Status**: Accepted', '**Date**: 2026-01-01', '',
      '## In plain words', '', 'Accepted means accepted.', '',
      '## For builders', '', '### Amendment', '', '**Status**: Implemented after later deployment.',
    ].join('\n');
    put(root, 'docs/adr/ADR-032-server-ui.md', adr);
    const result = scanDocuments({
      rootDir: root,
      files: [source('docs/adr/ADR-032-server-ui.md', adr), source('docs/adr/README.md', '- [ADR-032: Server UI](ADR-032-server-ui.md) — Implemented\n')],
      registry: emptyRegistry,
      gotchas: { entries: [], errors: [] },
      docRoutes: buildDocRoutes(root),
    });
    expect(result.nodes.find((n: any) => n.id === 'adr:032').attributes).toMatchObject({
      status: 'accepted', statusRaw: 'Accepted',
    });
    expect(result.diagnostics).toEqual(expect.arrayContaining([
      expect.objectContaining({ code: 'ADR_STATUS_INDEX_MISMATCH', evidence: [{ path: 'docs/adr/ADR-032-server-ui.md', line: 3 }] }),
    ]));
    expect(result.nodes.find((n: any) => n.id === 'adr:032').attributes.status).not.toBe('implemented');
  });

  it('distinguishes UNKNOWN, GET and POST endpoint identities and preserves shared schema owners', () => {
    const root = repository();
    put(root, 'infrastructure/postgres/migrations/001.sql', 'CREATE SCHEMA shared;\nCREATE TABLE shared.items (id int);\n');
    const registry = { services: {
      'one-service': {
        path: 'services/one-service', database_schemas: ['shared'], dependencies: { services: ['two-service'] },
        apis: { provides: ['/thing', 'GET /thing', { method: 'POST', path: '/thing', description: 'create' }] },
      },
      'two-service': { path: 'services/two-service', database_schemas: ['shared', 'all'] },
    } };
    const result = scanDocuments({
      rootDir: root,
      files: [source('infrastructure/postgres/migrations/001.sql', 'CREATE SCHEMA shared;\nCREATE TABLE shared.items (id int);\n')],
      registry, gotchas: { entries: [], errors: [] }, docRoutes: buildDocRoutes(root),
    });
    expect(ids(result, 'Endpoint')).toEqual([
      'endpoint:one-service:GET:/thing',
      'endpoint:one-service:POST:/thing',
      'endpoint:one-service:UNKNOWN:/thing',
    ]);
    expect(result.nodes.filter((n: any) => n.type === 'Endpoint').map((n: any) => n.attributes.method)).toEqual(['GET', 'POST', null]);
    expect(result.diagnostics.filter((d: any) => d.code === 'ENDPOINT_METHOD_UNKNOWN')).toHaveLength(1);
    expect(ids(result, 'Schema')).toEqual(['schema:shared']);
    expect(result.edges.filter((e: any) => e.type === 'owns').map((e: any) => e.from)).toEqual(['service:one-service', 'service:two-service']);
    expect(result.edges).toContainEqual(expect.objectContaining({ from: 'service:one-service', type: 'depends-on', to: 'service:two-service' }));
  });

  it('reports duplicate, missing, case-wrong, fragment-wrong and label-wrong ADR references without dangling edges', () => {
    const root = repository();
    const docs: Record<string, string> = {
      'ADR-001-one.md': '# ADR-001: One\n\n**Status**: Accepted\n**Related**: ADR-002, ADR-999, [ADR-002](adr-002-two.md)\n',
      'ADR-002-two.md': '# ADR-002: Correct title\n\n**Status**: Accepted\n',
      'ADR-002-duplicate.md': '# ADR-002: Duplicate\n\n**Status**: Accepted\n',
      'ADR-003-three.md': '# ADR-003: Three\n\n**Status**: Accepted\n**Related**: [ADR-002: Wrong label](ADR-002-two.md#absent-fragment)\n',
    };
    for (const [name, text] of Object.entries(docs)) put(root, `docs/adr/${name}`, text);
    const files = Object.entries(docs).map(([name, text]) => source(`docs/adr/${name}`, text));
    const result = scanDocuments({ rootDir: root, files, registry: emptyRegistry,
      gotchas: { entries: [], errors: [] }, docRoutes: buildDocRoutes(root) });
    expect(result.diagnostics.map((d: any) => d.code)).toEqual(expect.arrayContaining([
      'ADR_NUMBER_DUPLICATE', 'ADR_RELATED_TARGET_MISSING', 'ADR_RELATED_FRAGMENT_MISSING', 'ADR_RELATED_LABEL_MISMATCH',
    ]));
    expect(result.edges.filter((e: any) => e.type === 'related-to')).toEqual([]);
    const missing = result.diagnostics.find((d: any) => d.code === 'ADR_RELATED_TARGET_MISSING');
    expect(missing.evidence[0]).toEqual({ path: 'docs/adr/ADR-001-one.md', line: 4 });
  });

  it('keeps indexed graph facts separate from disk routes and reports missing or stale secondary output', () => {
    const root = repository();
    const one = '# ADR-001: One\n\n**Status**: Accepted\n';
    const two = '# ADR-002: Two\n\n**Status**: Accepted\n';
    put(root, 'docs/adr/ADR-001-one.md', one);
    put(root, 'docs/adr/ADR-003-disk.md', '# ADR-003: Disk\n');
    const files = [
      source('docs/adr/ADR-001-one.md', one),
      source('docs/adr/ADR-002-index.md', two),
      source('apps/landing/src/data/docs/concepts/adr-001-one.json', '{"slug":"adr-001-one","content":"stale"}'),
    ];
    const result = scanDocuments({ rootDir: root, files, registry: emptyRegistry,
      gotchas: { entries: [], errors: [] }, docRoutes: buildDocRoutes(root) });
    expect(result.sourceDifferences).toEqual({ diskOnly: ['ADR-003-disk.md'], indexOnly: ['ADR-002-index.md'] });
    expect(ids(result, 'ADR')).toEqual(['adr:001']);
    expect(result.diagnostics.map((d: any) => d.code)).toEqual(expect.arrayContaining([
      'ADR_DISK_ONLY', 'ADR_INDEX_ONLY', 'PUBLIC_OUTPUT_STALE', 'PUBLIC_OUTPUT_MISSING',
    ]));
    expect(ids(result, 'PublicPage')).toEqual(['page:/docs/concepts/adr-001-one']);
    expect(result.coverage.find((c: any) => c.family === 'publicPages').complete).toBe(false);
  });

  it('extracts gotchas, explicit bug fix evidence, pages and static stories without executing or linking semantics', () => {
    const root = repository();
    put(root, 'docs/concepts/trust.md', '# Trust\n');
    put(root, 'docs/adr/ADR-093-federation-schema-reserved.md', '# ADR-093: Federation reserved\n\n**Status**: Implemented\n');
    const bugs = [
      '## BUG-001 · [2026-12-08] · fixed · **HIGH** · **security**',
      '',
      '**Area:** auth',
      '**Fixed:** shipped in [PR #347](https://github.com/ravichavali/karmyq/pull/347).',
      '',
      '## BUG-002 · [2026-12-08] · open',
      'A severity is not stated.',
    ].join('\n');
    const manifest = [
      "throw new Error('EXECUTABLE_SENTINEL');",
      'const CURATED_EXPECTATIONS = [',
      "  { key: 'reciprocal.maria-helper', description: 'Maria and Elena see a reciprocal ≤2-degree path.', kind: 'reciprocal-topology', subjects: ['person.maria'] },",
      "  { key: 'onehop.maria', description: 'Maria shows ≥4 one-hop neighbors.', kind: 'one-hop-floor', value: 4 },",
      '];',
      'export const CURATED_DEMO_MANIFEST = { expectedBehaviors: CURATED_EXPECTATIONS };',
      "const fixturePerson = { email: 'maria@example.invalid', id: '00000000-0000-0000-0000-000000000000' };",
    ].join('\n');
    const files = [
      source('docs/BUGS.md', bugs),
      source('docs/concepts/trust.md', '# Trust\n'),
      source('docs/adr/ADR-093-federation-schema-reserved.md', '# ADR-093: Federation reserved\n\n**Status**: Implemented\n'),
      source('infrastructure/postgres/init.sql', 'CREATE SCHEMA federation;\n'),
      source('services/simulation-service/src/fixtures/curatedDemo/manifest.ts', manifest),
    ];
    const result = scanDocuments({ rootDir: root, files, registry: emptyRegistry,
      gotchas: { entries: [validGotcha], errors: [] }, docRoutes: buildDocRoutes(root) });
    expect(ids(result)).toEqual(expect.arrayContaining([
      'bug:BUG-001', 'bug:BUG-002', 'pr:347', 'gotcha:safe', 'path:docs/guides/',
      'concept:trust', 'page:/docs/concepts/trust', 'schema:federation',
      'demo-story:reciprocal.maria-helper', 'demo-story:onehop.maria',
    ]));
    expect(result.nodes.find((n: any) => n.id === 'bug:BUG-001').attributes).toMatchObject({
      severity: 'high', area: 'auth', rawSeverity: 'HIGH',
    });
    expect(result.nodes.find((n: any) => n.id === 'bug:BUG-002').attributes).toMatchObject({ severity: 'unknown', area: 'unknown' });
    expect(result.nodes.find((n: any) => n.id === 'schema:federation').attributes.reserved).toBe(true);
    expect(result.nodes.find((n: any) => n.id === 'demo-story:reciprocal.maria-helper').attributes).toEqual({
      kind: 'reciprocal-topology', description: 'Maria and Elena see a reciprocal ≤2-degree path.',
    });
    expect(result.edges).toContainEqual(expect.objectContaining({ from: 'bug:BUG-001', type: 'fixed-by', to: 'pr:347' }));
    expect(result.edges).toContainEqual(expect.objectContaining({ from: 'gotcha:safe', type: 'scoped-to', to: 'path:docs/guides/' }));
    expect(result.edges).toContainEqual(expect.objectContaining({ from: 'page:/docs/concepts/trust', type: 'describes', to: 'concept:trust' }));
    expect(result.edges.filter((e: any) => e.type === 'demonstrates')).toEqual([]);
    expect(JSON.stringify(result)).not.toContain('EXECUTABLE_SENTINEL');
    expect(JSON.stringify(result.nodes.filter((n: any) => n.type === 'DemoStory'))).not.toContain('subjects');
    expect(JSON.stringify(result.nodes.filter((n: any) => n.type === 'DemoStory'))).not.toContain('maria@example.invalid');
  });

  it('accepts both ADR metadata colon spellings without requiring a plain-words section', () => {
    const root = repository();
    const text = '# ADR-001: Legacy\n\n**Status:** ✅ **Implemented** (v1)\n';
    put(root, 'docs/adr/ADR-001-legacy.md', text);
    const result = scanDocuments({ rootDir: root, files: [source('docs/adr/ADR-001-legacy.md', text)],
      registry: emptyRegistry, gotchas: { entries: [], errors: [] }, docRoutes: buildDocRoutes(root) });
    expect(result.nodes.find((n: any) => n.id === 'adr:001').attributes).toMatchObject({
      status: 'implemented', statusRaw: '✅ **Implemented** (v1)', statusDetail: '(v1)',
    });
  });

  it('points supersedes from the replacing ADR to the superseded ADR', () => {
    const root = repository();
    const oldText = '# ADR-008: Old\n\n**Status**: Superseded by ADR-005\n';
    const newText = '# ADR-005: Replacement\n\n**Status**: Accepted\n';
    put(root, 'docs/adr/ADR-008-old.md', oldText);
    put(root, 'docs/adr/ADR-005-replacement.md', newText);
    const result = scanDocuments({ rootDir: root, files: [
      source('docs/adr/ADR-008-old.md', oldText), source('docs/adr/ADR-005-replacement.md', newText),
    ], registry: emptyRegistry, gotchas: { entries: [], errors: [] }, docRoutes: buildDocRoutes(root) });
    expect(result.edges.filter((e: any) => e.type === 'supersedes')).toEqual([
      expect.objectContaining({ from: 'adr:005', to: 'adr:008' }),
    ]);
  });

  it('uses the dependency declaration line rather than the target service declaration as evidence', () => {
    const root = repository();
    const registryText = [
      '{', '  "services": {', '    "two-service": { "dependencies": { "services": [] } },',
      '    "one-service": {', '      "dependencies": { "services": [', '        "two-service"', '      ] } }',
      '  }', '}',
    ].join('\n');
    const result = scanDocuments({ rootDir: root,
      files: [source('services/registry.json', registryText)], registry: JSON.parse(registryText),
      gotchas: { entries: [], errors: [] }, docRoutes: buildDocRoutes(root) });
    expect(result.edges.find((e: any) => e.type === 'depends-on').evidence).toEqual([
      { path: 'services/registry.json', line: 6 },
    ]);
  });
});

describe('Sprint 150 safe graph collection', () => {
  it('keeps ADR disk/index differences advisory while omitting absent graph facts', () => {
    const root = minimalGraphRepository();
    put(root, 'docs/adr/ADR-001-present.md', '# ADR-001: Present\n\n**Status**: Accepted\n');
    put(root, 'docs/adr/ADR-002-index.md', '# ADR-002: Index only\n\n**Status**: Accepted\n');
    stage(root, 'docs/adr/ADR-001-present.md', 'docs/adr/ADR-002-index.md');
    rmSync(join(root, 'docs/adr/ADR-002-index.md'));
    put(root, 'docs/adr/ADR-003-disk.md', '# ADR-003: Disk only\n');
    const graph = buildGraph(collectInputs(root));
    expect(graph.diagnostics).toEqual(expect.arrayContaining([
      expect.objectContaining({ code: 'ADR_DISK_ONLY', evidence: [{ path: 'docs/adr/ADR-003-disk.md', line: 1 }] }),
      expect.objectContaining({ code: 'ADR_INDEX_ONLY', evidence: [{ path: 'docs/adr/ADR-002-index.md', line: 1 }] }),
    ]));
    expect(graph.nodes.filter((node: any) => node.type === 'ADR').map((node: any) => node.id)).toEqual(['adr:001']);
    expect(graph.coverage.find((item: any) => item.family === 'adrs').complete).toBe(false);
  });

  it('produces identical graph bytes for LF and CRLF source repositories', () => {
    const lf = buildGraph(collectInputs(minimalGraphRepository('\n')));
    const crlf = buildGraph(collectInputs(minimalGraphRepository('\r\n')));
    expect(JSON.stringify(crlf, null, 2)).toBe(JSON.stringify(lf, null, 2));
  });

  it('rejects malformed gotcha JSON without exposing parser details or source contents', () => {
    const root = minimalGraphRepository();
    put(root, 'docs/gotchas/bad.json', '{ "secret": "DO_NOT_DISCLOSE", broken }\n');
    stage(root, 'docs/gotchas/bad.json');
    expect(() => collectInputs(root)).toThrow(/^KG_GOTCHA_JSON_INVALID docs\/gotchas\/bad.json:1$/);
    try {
      collectInputs(root);
    } catch (error) {
      expect(String(error)).not.toContain('DO_NOT_DISCLOSE');
      expect(String(error)).not.toContain('broken');
    }
  });

  it('preflights a real gotcha-directory junction before the reused loader can read it', () => {
    const root = minimalGraphRepository();
    put(root, 'docs/gotchas/escape.json', '{"title":"indexed","owner":"tests","created":"2026-12-08","scope":["docs/"],"expires":"2027-12-08"}');
    stage(root, 'docs/gotchas/escape.json');
    const outside = scratch.make('kg-gotcha-outside-');
    put(outside, 'escape.json', '{"title":"DO_NOT_DISCLOSE","owner":"outside","created":"2026-12-08","scope":["docs/"],"expires":"2027-12-08"}');
    renameSync(join(root, 'docs/gotchas'), join(root, 'docs/gotchas-original'));
    link(outside, join(root, 'docs/gotchas'), 'junction');
    expect(() => collectInputs(root)).toThrow(/UNSAFE_SOURCE_PATH/);
    try {
      collectInputs(root);
    } catch (error) {
      expect(String(error)).not.toContain('DO_NOT_DISCLOSE');
    }
  });
});
