import { execFileSync, spawnSync } from 'child_process';
import {
  copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync,
  symlinkSync, writeFileSync,
} from 'fs';
import { delimiter, dirname, join } from 'path';
import * as ts from 'typescript';
import { parse as parseYaml } from 'yaml';
import { ROOT, scratchDirs } from './helpers/workspaces';

const scratch = scratchDirs();
afterAll(() => scratch.cleanup());

const TOOL_MODULES = [
  'scripts/kg-build.js',
  'scripts/generate-service-context.js',
  'scripts/gotcha-registry.js',
  'scripts/generate-docs.ts',
  'scripts/lib/adr-files.js',
  'scripts/lib/exemption-registry.js',
  'tests/knowledge-graph/cli.js',
  'tests/knowledge-graph/build.js',
  'tests/knowledge-graph/io.js',
  'tests/knowledge-graph/events.js',
  'tests/knowledge-graph/documents.js',
  'tests/regression/helpers/workspaces.ts',
];

function put(root: string, relativePath: string, text: string): void {
  const target = join(root, ...relativePath.split('/'));
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, text);
}

function stage(root: string, ...paths: string[]): void {
  execFileSync('git', ['add', '--', ...paths], { cwd: root });
}

function fixture({ git = true } = {}): string {
  const root = scratch.make('kg-cli-');
  if (git) {
    execFileSync('git', ['init', '--quiet'], { cwd: root });
    execFileSync('git', ['config', 'core.protectNTFS', 'false'], { cwd: root });
  }
  for (const relativePath of TOOL_MODULES) {
    if (relativePath === 'scripts/kg-build.js' && !existsSync(join(ROOT, relativePath))) continue;
    const target = join(root, ...relativePath.split('/'));
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(join(ROOT, relativePath), target);
  }
  put(root, 'docs/ontology.yaml', readFileSync(join(ROOT, 'docs/ontology.yaml'), 'utf8'));
  put(root, 'services/registry.json', JSON.stringify({ services: {
    'one-service': {
      path: 'services/one-service', dependencies: { services: [] },
      apis: { provides: ['/bare'] }, database_schemas: [],
    },
  } }, null, 2));
  put(root, '.gitignore', '/docs/generated/knowledge-graph/\n');
  if (git) stage(root, 'docs/ontology.yaml', 'services/registry.json', '.gitignore');
  return root;
}

function run(root: string, args: string[], env: NodeJS.ProcessEnv = {}, cwd = root) {
  return spawnSync(process.execPath, [join(root, 'scripts/kg-build.js'), ...args], {
    cwd, encoding: 'utf8', timeout: 30000,
    env: {
      ...process.env,
      NODE_PATH: [join(ROOT, 'node_modules'), join(ROOT, 'tests/node_modules')].join(delimiter),
      GITHUB_ACTIONS: '',
      ...env,
    },
  });
}

function files(root: string, prefix = ''): string[] {
  return readdirSync(root, { withFileTypes: true }).flatMap(entry => {
    if (entry.name === '.git') return [];
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) return files(join(root, entry.name), relative);
    return [relative];
  }).sort();
}

describe('Sprint 150 real knowledge graph CLI', () => {
  it('checks semantic warnings with exit 0 and writes no artifact', () => {
    const root = fixture();
    const before = files(root);
    const result = run(root, ['check']);
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
    expect(result.stdout).toContain('Knowledge graph:');
    expect(result.stdout).toContain('ENDPOINT_METHOD_UNKNOWN');
    expect(result.stdout).toMatch(/demoStories: .*incomplete/);
    expect(files(root)).toEqual(before);
    expect(existsSync(join(root, 'docs/generated/knowledge-graph/graph.json'))).toBe(false);
  });

  it('reports a named unknown service dependency without writing an artifact', () => {
    const root = fixture();
    put(root, 'services/registry.json', JSON.stringify({ services: {
      'one-service': {
        path: 'services/one-service', dependencies: { services: ['missing-service'] },
        apis: { provides: ['/bare'] }, database_schemas: [],
      },
    } }, null, 2));
    stage(root, 'services/registry.json');
    const before = files(root);
    const result = run(root, ['check']);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('SERVICE_DEPENDENCY_UNKNOWN one-service declares invalid service dependency missing-service');
    expect(files(root)).toEqual(before);
    expect(existsSync(join(root, 'docs/generated/knowledge-graph/graph.json'))).toBe(false);
  });

  it('builds only the fixed graph, is byte-deterministic, and works from another cwd', () => {
    const root = fixture();
    const elsewhere = scratch.make('kg-cli-cwd-');
    const before = files(root);
    const first = run(root, ['build'], {}, elsewhere);
    expect(first.status).toBe(0);
    expect(files(root)).toEqual([...before, 'docs/generated/knowledge-graph/graph.json'].sort());
    const output = join(root, 'docs/generated/knowledge-graph/graph.json');
    const bytes = readFileSync(output, 'utf8');
    const second = run(root, ['build']);
    expect(second.status).toBe(0);
    expect(readFileSync(output, 'utf8')).toBe(bytes);
    expect(bytes).not.toMatch(/generatedAt|absolutePath|headSha/);
  });

  it.each([
    { args: ['impact'] }, { args: ['build', 'extra'] },
    { args: ['build', '--out', 'other.json'] }, { args: ['check;echo injected'] },
  ])('rejects unsupported invocation $args with exit 2 and no output', ({ args }) => {
    const root = fixture();
    const result = run(root, args);
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('Usage:');
    expect(existsSync(join(root, 'docs/generated/knowledge-graph/graph.json'))).toBe(false);
  });

  it('maps failed Git enumeration to a sanitized operational failure', () => {
    const root = fixture({ git: false });
    const result = run(root, ['check']);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('KG_OPERATIONAL_ERROR');
    expect(result.stdout).not.toContain('Knowledge graph:');
  });

  it('rejects a custom ontology tag without echoing the tag or writing an artifact', () => {
    const root = fixture();
    put(root, 'docs/ontology.yaml', 'formatVersion: !custom DO_NOT_DISCLOSE\n');
    stage(root, 'docs/ontology.yaml');
    const result = run(root, ['build']);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('TAG_RESOLVE_FAILED');
    expect(result.stderr).not.toContain('DO_NOT_DISCLOSE');
    expect(result.stderr).not.toContain('!custom');
    expect(existsSync(join(root, 'docs/generated/knowledge-graph/graph.json'))).toBe(false);
  });

  it('rejects malformed event source without a success summary, artifact, or source disclosure', () => {
    const root = fixture();
    put(root, 'services/one-service/src/broken.ts', 'const broken = ; // DO_NOT_DISCLOSE\n');
    stage(root, 'services/one-service/src/broken.ts');
    const before = files(root);
    const result = run(root, ['build']);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('KG_EVENT_SOURCE_INVALID services/one-service/src/broken.ts:1');
    expect(result.stderr).not.toContain('DO_NOT_DISCLOSE');
    expect(result.stdout).not.toContain('Knowledge graph:');
    expect(files(root)).toEqual(before);
    expect(existsSync(join(root, 'docs/generated/knowledge-graph/graph.json'))).toBe(false);
  });

  it('rejects malformed gotcha JSON without exposing contents', () => {
    const root = fixture();
    put(root, 'docs/gotchas/bad.json', '{ "secret": "DO_NOT_DISCLOSE", broken }\n');
    stage(root, 'docs/gotchas/bad.json');
    const result = run(root, ['check']);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('KG_GOTCHA_JSON_INVALID docs/gotchas/bad.json:1');
    expect(result.stderr).not.toContain('DO_NOT_DISCLOSE');
    expect(result.stderr).not.toContain('broken');
  });

  it('rejects gotcha schema violations without executing checks or exposing validation details', () => {
    const root = fixture();
    put(root, 'docs/gotchas/bad.json', '{"scope":["docs/"],"secret":"DO_NOT_DISCLOSE"}\n');
    stage(root, 'docs/gotchas/bad.json');
    const before = files(root);
    const result = run(root, ['check']);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('KG_GOTCHA_SCHEMA_INVALID docs/gotchas/bad.json:1');
    expect(result.stderr).not.toContain('DO_NOT_DISCLOSE');
    expect(result.stderr).not.toContain('missing required field');
    expect(result.stdout).not.toContain('Knowledge graph:');
    expect(files(root)).toEqual(before);
  });

  it('rejects a real gotcha-directory junction through the actual launcher without disclosure', () => {
    const root = fixture();
    put(root, 'docs/gotchas/escape.json', '{"title":"indexed","owner":"tests","created":"2026-12-08","scope":["docs/"],"expires":"2027-12-08"}');
    stage(root, 'docs/gotchas/escape.json');
    const outside = scratch.make('kg-cli-outside-');
    put(outside, 'escape.json', '{"title":"DO_NOT_DISCLOSE","owner":"outside","created":"2026-12-08","scope":["docs/"],"expires":"2027-12-08"}');
    renameSync(join(root, 'docs/gotchas'), join(root, 'docs/gotchas-original'));
    symlinkSync(outside, join(root, 'docs/gotchas'), 'junction');
    const result = run(root, ['check']);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('UNSAFE_SOURCE_PATH');
    expect(result.stderr).not.toContain('DO_NOT_DISCLOSE');
  });

  it('keeps both ADR presence differences advisory and reports incomplete coverage', () => {
    const root = fixture();
    put(root, 'docs/adr/ADR-001-present.md', '# ADR-001: Present\n\n**Status**: Accepted\n');
    put(root, 'docs/adr/ADR-002-index.md', '# ADR-002: Index only\n\n**Status**: Accepted\n');
    stage(root, 'docs/adr/ADR-001-present.md', 'docs/adr/ADR-002-index.md');
    rmSync(join(root, 'docs/adr/ADR-002-index.md'));
    put(root, 'docs/adr/ADR-003-disk.md', '# ADR-003: Disk only\n');
    const result = run(root, ['check']);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('ADR_DISK_ONLY');
    expect(result.stdout).toContain('ADR_INDEX_ONLY');
    expect(result.stdout).toMatch(/adrs: .*incomplete/);
  });

  it('walks valid, advisory-drift, fatal-input and restored states through the real CLI', () => {
    const root = fixture();
    const registry = readFileSync(join(root, 'services/registry.json'), 'utf8');
    const ontology = readFileSync(join(root, 'docs/ontology.yaml'), 'utf8');
    const baseline = run(root, ['check']);
    expect(baseline.status).toBe(0);
    expect(baseline.stdout).not.toMatch(/ADR_RELATED_TARGET_MISSING|ADR_STATUS_INDEX_MISMATCH|SERVICE_DEPENDENCY_UNKNOWN|ADR_DISK_ONLY|ADR_INDEX_ONLY/);

    put(root, 'services/registry.json', JSON.stringify({ services: {
      'one-service': {
        path: 'services/one-service', dependencies: { services: ['missing-service'] },
        apis: { provides: ['/bare'] }, database_schemas: [],
      },
    } }, null, 2));
    put(root, 'docs/adr/README.md', '- [ADR-009: Wrong status](ADR-009-present.md) — **Implemented**\n');
    put(root, 'docs/adr/ADR-009-present.md', '# ADR-009: Present\n\n**Status**: Accepted\n**Related**: [Missing](ADR-999-missing.md)\n');
    put(root, 'docs/adr/ADR-002-index.md', '# ADR-002: Index only\n\n**Status**: Accepted\n');
    stage(root, 'services/registry.json', 'docs/adr/README.md', 'docs/adr/ADR-009-present.md', 'docs/adr/ADR-002-index.md');
    rmSync(join(root, 'docs/adr/ADR-002-index.md'));
    put(root, 'docs/adr/ADR-003-disk.md', '# ADR-003: Disk only\n');
    const drift = run(root, ['check']);
    expect(drift.status).toBe(0);
    for (const code of [
      'ADR_RELATED_TARGET_MISSING', 'ADR_STATUS_INDEX_MISMATCH', 'SERVICE_DEPENDENCY_UNKNOWN',
      'ADR_DISK_ONLY', 'ADR_INDEX_ONLY',
    ]) expect(drift.stdout).toContain(`WARNING ${code}`);
    expect(existsSync(join(root, 'docs/generated/knowledge-graph/graph.json'))).toBe(false);

    put(root, 'docs/ontology.yaml', 'formatVersion: !custom DO_NOT_DISCLOSE\n');
    stage(root, 'docs/ontology.yaml');
    const fatal = run(root, ['check']);
    expect(fatal.status).toBe(1);
    expect(fatal.stderr).toContain('TAG_RESOLVE_FAILED');
    expect(fatal.stderr).not.toContain('DO_NOT_DISCLOSE');

    put(root, 'docs/ontology.yaml', ontology);
    put(root, 'services/registry.json', registry);
    rmSync(join(root, 'docs/adr/README.md'));
    rmSync(join(root, 'docs/adr/ADR-009-present.md'));
    rmSync(join(root, 'docs/adr/ADR-003-disk.md'));
    stage(root, 'docs/ontology.yaml', 'services/registry.json', 'docs/adr/README.md',
      'docs/adr/ADR-009-present.md', 'docs/adr/ADR-002-index.md');
    const restored = run(root, ['check']);
    expect(restored.status).toBe(0);
    expect(restored.stdout).toBe(baseline.stdout);
    expect(restored.stderr).toBe(baseline.stderr);
    expect(existsSync(join(root, 'docs/generated/knowledge-graph/graph.json'))).toBe(false);
  });

  it('escapes real GitHub annotation data and properties without command injection', () => {
    const root = fixture();
    const weirdPath = 'docs/adr/ADR-004-x%,:\r\n::error.md';
    const hash = execFileSync('git', ['hash-object', '-w', '--stdin'], {
      cwd: root, input: '# ADR-004: Weird\n', encoding: 'utf8',
    }).trim();
    execFileSync('git', ['update-index', '--add', '--cacheinfo', '100644', hash, weirdPath], { cwd: root });
    const result = run(root, ['check'], { GITHUB_ACTIONS: 'true' });
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('file=docs/adr/ADR-004-x%25%2C%3A%0D%0A%3A%3Aerror.md,line=1::');
    expect(result.stdout).not.toContain('\r\n::error');
    expect(result.stdout.split('\n').filter(line => line.includes('::error'))).toEqual([]);
  });
});

describe('Sprint 150 root CLI wiring', () => {
  it('runs an unmasked graph check in backend CI between installation and tests', () => {
    const workflow = parseYaml(readFileSync(join(ROOT, '.github/workflows/ci.yml'), 'utf8'));
    const steps = workflow.jobs['test-backend'].steps;
    const graphStep = steps.find((step: { run?: string }) => step.run === 'node scripts/kg-build.js check');
    expect(graphStep).toEqual({
      name: 'Check repository knowledge graph',
      run: 'node scripts/kg-build.js check',
    });
    const graphIndex = steps.indexOf(graphStep);
    const installIndex = steps.findIndex((step: { run?: string }) => step.run === 'npm ci');
    const testIndex = steps.findIndex((step: { run?: string }) => step.run === 'npm test');
    expect(installIndex).toBeGreaterThanOrEqual(0);
    expect(graphIndex).toBe(installIndex + 1);
    expect(testIndex).toBe(graphIndex + 1);
    expect(graphStep).not.toHaveProperty('continue-on-error');
  });

  function parseScript(fileName: string, text: string): ts.SourceFile {
    return ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  }

  /**
   * Every module a script loads, in source order, from its syntax rather than its spelling: any quote style,
   * `import`/`export … from` and `import()`. '<dynamic>' marks a load that names no module: a non-literal
   * specifier, or a `require` reference other than a direct one-literal `require(…)` call.
   */
  function moduleSpecifiers(source: ts.SourceFile): string[] {
    const named = (node: ts.Node | undefined): string => (node && ts.isStringLiteralLike(node) ? node.text : '<dynamic>');
    const found: string[] = [];
    const visit = (node: ts.Node): void => {
      if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) {
        found.push(named(node.moduleSpecifier));
      } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
        found.push(node.arguments.length === 1 ? named(node.arguments[0]) : '<dynamic>');
      } else if (ts.isIdentifier(node) && node.text === 'require') {
        const call = node.parent;
        const direct = ts.isCallExpression(call) && call.expression === node && call.arguments.length === 1;
        found.push(direct ? named(call.arguments[0]) : '<dynamic>');
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
    return found;
  }

  /**
   * Everything a script names, sorted: each identifier, each string JSON-quoted (so a string never passes as an
   * identifier), and '<template>' or '<regex>' for those literals. No list of forbidden names can cover every way
   * to reach a loader (`module['require']`, `module.constructor._load`, the `Function` constructor), but each one
   * names something new, so pinning this closed set fails on all of them.
   */
  function vocabulary(source: ts.SourceFile): string[] {
    const names = new Set<string>();
    const visit = (node: ts.Node): void => {
      if (ts.isIdentifier(node) || ts.isPrivateIdentifier(node)) names.add(node.text);
      else if (ts.isStringLiteralLike(node)) names.add(JSON.stringify(node.text));
      else if (ts.isTemplateExpression(node)) names.add('<template>');
      else if (ts.isRegularExpressionLiteral(node)) names.add('<regex>');
      ts.forEachChild(node, visit);
    };
    visit(source);
    return [...names].sort();
  }

  // Durable wiring only. "Sprint 150 changes no dependency or lockfile" is a branch claim, proven in its PR's
  // evidence ledger: a permanent comparison against origin/master fails every later version bump or dependency PR,
  // and CI's shallow pull-request checkout has no origin/master to read.
  it('wires the kg script and fixed ignore rule, and the launcher loads only path, root-declared tsx and the tests CLI', () => {
    const current = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
    expect(current.scripts.kg).toBe('node scripts/kg-build.js');
    const ignore = readFileSync(join(ROOT, '.gitignore'), 'utf8').split(/\r?\n/);
    expect(ignore.filter(line => line === '/docs/generated/knowledge-graph/')).toHaveLength(1);
    const launcher = parseScript('kg-build.js', readFileSync(join(ROOT, 'scripts/kg-build.js'), 'utf8'));
    expect(moduleSpecifiers(launcher)).toEqual(['path', 'tsx/cjs/api', '../tests/knowledge-graph/cli']);
    // A deliberate launcher change updates this list in the same review.
    expect(vocabulary(launcher)).toEqual([
      '".."', '"../tests/knowledge-graph/cli"', '"Knowledge graph failed: KG_OPERATIONAL_ERROR\\n"', '"path"',
      '"tsx/cjs/api"', '"use strict"', '__dirname', 'argv', 'exitCode', 'main', 'path', 'process', 'register',
      'require', 'resolve', 'rootDir', 'slice', 'stderr', 'unregister', 'write',
    ]);
    expect({ ...current.dependencies, ...current.devDependencies }).toHaveProperty('tsx');
  });
});
