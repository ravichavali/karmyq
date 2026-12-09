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
