import { execFileSync } from 'child_process';
import { mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'fs';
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
