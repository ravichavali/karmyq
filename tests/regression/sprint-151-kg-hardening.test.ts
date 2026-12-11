import { existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'fs';
import { dirname, join, relative, sep } from 'path';
import { FILE_SYMLINKS, TOOL_MODULES, itWhen, kgFixture, put, stage, subprocessIt } from './helpers/kg-cli';
import { ROOT } from './helpers/workspaces';
import { scratchDirs } from './helpers/workspaces';

/* eslint-disable @typescript-eslint/no-var-requires */
const { ANNOTATION_CAP, formatAnnotation, groupedAnnotations, main, printGraph } = require('../knowledge-graph/cli');
const { formatOperationalError, kgError } = require('../knowledge-graph/errors');
const { jsonErrorLine } = require('../../scripts/lib/json-error-line');
/* eslint-enable @typescript-eslint/no-var-requires */

const scratch = scratchDirs();
afterAll(() => scratch.cleanup());

const SECRET = 'DO_NOT_DISCLOSE_sk_live_51Hx';
// Sprint 151 H1 (spec D7): one grammar, `<CODE> <path>:<line> (<type>)`, after the CLI's fixed prefix.
const GRAMMAR = /^Knowledge graph failed: [A-Z][A-Z0-9_]* (?:-|[^\s:][^\n]*?):(?:-|[1-9]\d*) \((?:unclassified|[a-z]+\.[A-Z0-9_]+)\)\n$/;

function sink() {
  let text = '';
  return { stream: { write: (chunk: string) => { text += chunk; return true; } }, text: () => text };
}

function check(root: string, options: Record<string, unknown> = {}) {
  const stdout = sink();
  const stderr = sink();
  const status = main(['check'], { rootDir: root, stdout: stdout.stream, stderr: stderr.stream, env: {}, ...options });
  return { status, stdout: stdout.text(), stderr: stderr.text() };
}

function expectFailure(result: { status: number | null; stdout: string; stderr: string }, line: string) {
  expect(result.status).toBe(1);
  expect(result.stderr).toBe(`Knowledge graph failed: ${line}\n`);
  expect(result.stderr).toMatch(GRAMMAR);
  expect(result.stdout).not.toContain('Knowledge graph:');
  expect(`${result.stdout}${result.stderr}`).not.toContain(SECRET);
}

describe('Sprint 151 H1: operational errors name code, path, line and an allow-listed type', () => {
  it('reports a YAML duplicate key at its line without the key or value', () => {
    const root = kgFixture(scratch.make);
    put(root, 'docs/ontology.yaml', `formatVersion: 1\nformatVersion: ${SECRET}\n`);
    stage(root, 'docs/ontology.yaml');
    expectFailure(check(root), 'ONTOLOGY_INPUT_ERROR docs/ontology.yaml:2 (yaml.DUPLICATE_KEY)');
  });

  it('reports an unsupported YAML tag at its line without the tag', () => {
    const root = kgFixture(scratch.make);
    put(root, 'docs/ontology.yaml', `# header\nformatVersion: !custom ${SECRET}\n`);
    stage(root, 'docs/ontology.yaml');
    expectFailure(check(root), 'ONTOLOGY_INPUT_ERROR docs/ontology.yaml:2 (yaml.TAG_RESOLVE_FAILED)');
  });

  it('reports ontology validation failure without the validator text', () => {
    const root = kgFixture(scratch.make);
    put(root, 'docs/ontology.yaml', `formatVersion: 1\n${SECRET}: true\n`);
    stage(root, 'docs/ontology.yaml');
    expectFailure(check(root), 'ONTOLOGY_INPUT_ERROR docs/ontology.yaml:- (ontology.VALIDATION)');
  });

  it('reports registry JSON syntax at its line', () => {
    const root = kgFixture(scratch.make);
    put(root, 'services/registry.json', `{\n  "services": {},\n  "${SECRET}": broken\n}\n`);
    stage(root, 'services/registry.json');
    expectFailure(check(root), 'KG_REGISTRY_JSON_INVALID services/registry.json:3 (json.SYNTAX)');
  });

  it('reports gotcha JSON syntax and a non-object gotcha from structured registry problems', () => {
    const syntax = kgFixture(scratch.make);
    put(syntax, 'docs/gotchas/bad.json', `{\n "secret": "${SECRET}", broken }\n`);
    stage(syntax, 'docs/gotchas/bad.json');
    expectFailure(check(syntax), 'KG_GOTCHA_JSON_INVALID docs/gotchas/bad.json:2 (json.SYNTAX)');

    const shape = kgFixture(scratch.make);
    put(shape, 'docs/gotchas/list.json', `["${SECRET}"]\n`);
    stage(shape, 'docs/gotchas/list.json');
    expectFailure(check(shape), 'KG_GOTCHA_INPUT_INVALID docs/gotchas/list.json:- (json.SHAPE)');
  });

  it('reports a TypeScript parse error at its line without the source', () => {
    const root = kgFixture(scratch.make);
    put(root, 'services/one-service/src/broken.ts', `// ok\nconst ${SECRET} = ;\n`);
    stage(root, 'services/one-service/src/broken.ts');
    expectFailure(check(root), 'KG_EVENT_SOURCE_INVALID services/one-service/src/broken.ts:2 (typescript.PARSE)');
  });

  // A file symlink needs the symlink privilege on Windows; see FILE_SYMLINKS.
  itWhen(FILE_SYMLINKS)('reports a tracked link that escapes the repository as an unsafe path, without its target', () => {
    const root = kgFixture(scratch.make);
    const outside = scratch.make('kg-h1-outside-');
    writeFileSync(join(outside, 'leak.md'), `# ${SECRET}\n`);
    mkdirSync(join(root, 'docs/concepts'), { recursive: true });
    symlinkSync(join(outside, 'leak.md'), join(root, 'docs/concepts/leak.md'));
    stage(root, 'docs/concepts/leak.md');
    const result = check(root);
    expectFailure(result, 'UNSAFE_SOURCE_PATH docs/concepts/leak.md:- (path.UNSAFE)');
    expect(result.stderr).not.toContain(outside);
  });

  it('reports a tracked file missing from disk with its file-system code', () => {
    const root = kgFixture(scratch.make);
    put(root, 'docs/concepts/gone.md', `# ${SECRET}\n`);
    stage(root, 'docs/concepts/gone.md');
    rmSync(join(root, 'docs/concepts/gone.md'));
    expectFailure(check(root), 'SOURCE_READ_ERROR docs/concepts/gone.md:- (fs.ENOENT)');
  });

  it('reports an unsafe graph output path on build without writing through it', () => {
    const root = kgFixture(scratch.make);
    const outside = scratch.make('kg-h1-output-');
    mkdirSync(join(root, 'docs/generated'), { recursive: true });
    symlinkSync(outside, join(root, 'docs/generated/knowledge-graph'), 'junction'); // a junction on Windows, no privilege needed
    const stdout = sink();
    const stderr = sink();
    const status = main(['build'], { rootDir: root, stdout: stdout.stream, stderr: stderr.stream, env: {} });
    expectFailure({ status, stdout: stdout.text(), stderr: stderr.text() },
      'UNSAFE_GRAPH_OUTPUT docs/generated/knowledge-graph/graph.json:- (path.UNSAFE_OUTPUT)');
  });

  it('reports failed Git enumeration without Git output', () => {
    const root = kgFixture(scratch.make, { git: false });
    expectFailure(check(root), 'KG_SOURCE_LIST_FAILED -:- (git.LS_FILES)');
  });

  it('prints an unlocated foreign error as KG_OPERATIONAL_ERROR -:- (unclassified)', () => {
    const root = kgFixture(scratch.make);
    const foreign = Object.assign(new Error(`${SECRET} /etc/passwd:3`), { path: '/etc/passwd', line: 3 });
    expectFailure(check(root, { collect: () => { throw foreign; } }), 'KG_OPERATIONAL_ERROR -:- (unclassified)');
    const fsLike = Object.assign(new Error(SECRET), { code: 'ENOENT', path: `/tmp/${SECRET}` });
    expectFailure(check(root, { collect: () => { throw fsLike; } }), 'KG_OPERATIONAL_ERROR -:- (unclassified)');
    expectFailure(check(root, { collect: () => { throw SECRET; } }), 'KG_OPERATIONAL_ERROR -:- (unclassified)');
  });

  subprocessIt('reports a module that fails to load as KG_LOADER_ERROR, apart from CLI failures', 1, run => {
    const root = kgFixture(scratch.make);
    const events = join(root, 'tests/knowledge-graph/events.js');
    writeFileSync(events, `require('./${SECRET}');\n${readFileSync(events, 'utf8')}`);
    const result = run(root, ['check']);
    expectFailure(result, 'KG_LOADER_ERROR tests/knowledge-graph/events.js:- (loader.MODULE_NOT_FOUND)');
  });

  it('formats only safe fields: unsafe paths, bad lines and unknown types degrade, control characters escape', () => {
    expect(formatOperationalError(kgError('KG_X', { path: 'docs/a\nb.md', line: 2, type: 'json.SYNTAX' })))
      .toBe('KG_X docs/a\\x0ab.md:2 (json.SYNTAX)');
    expect(formatOperationalError(kgError('KG_X', { path: '../outside.md', line: 0, type: `yaml.${SECRET}` })))
      .toBe('KG_X -:- (unclassified)');
    expect(formatOperationalError(kgError('KG_X', { path: 'C:/x.md', line: 1.5, type: 'json.SYNTAX' })))
      .toBe('KG_X -:- (json.SYNTAX)');
    expect(formatOperationalError({ code: `KG_X ${SECRET}` })).toBe('KG_OPERATIONAL_ERROR -:- (unclassified)');
    expect(formatOperationalError(null)).toBe('KG_OPERATIONAL_ERROR -:- (unclassified)');
    const thrown = kgError('KG_X', { path: 'docs/a.md', line: 4, type: 'json.SYNTAX', message: SECRET });
    expect(thrown.message).toBe(SECRET);
    expect(formatOperationalError(thrown)).not.toContain(SECRET);
  });

  it.each([
    ['a bare word inside an object', '{\n  "services": {},\n  "x": broken\n}\n', 3],
    ['a trailing comma in an object', '{\n "a": 1,\n}', 3],
    ['a trailing comma in an array', '[\n1,\n]', 3],
    ['text after the value', '{"a":1}\n\nx', 3],
    ['an unterminated document', '{\n"a":\n', 3],
    ['a control character in a string', '{\n"a": "x\ty"}', 2],
    ['a bad escape', '{"a": "\\q"}', 1],
    ['a byte-order mark JSON.parse rejects', '\ufeff{"a":1}', 1],
    ['CRLF line endings', '{\r\n"a": 1,\r\n}', 3],
  ])('locates JSON syntax errors from the text, never a parser message: %s', (_name, text, line) => {
    expect(() => JSON.parse(text)).toThrow();
    expect(jsonErrorLine(text)).toBe(line);
  });

  it('returns null for valid JSON and for input it cannot place', () => {
    expect(jsonErrorLine('{"a":[1,2.5e3,true,false,null,"\\u00e9"]}')).toBeNull();
    expect(jsonErrorLine(42)).toBeNull();
    expect(jsonErrorLine('['.repeat(200000))).toBeNull();
  });
});

describe('Sprint 151 H3: the graph builds doc routes from tracked files only', () => {
  const PAGE = 'docs/concepts/linking-page.md';
  const OUTPUT = 'apps/landing/src/data/docs/concepts/linking-page.json';
  const TEXT = '# Linking page\n\nSee [the decision](../adr/ADR-001-untracked.md).\n';

  function linkingFixture(): string {
    const root = kgFixture(scratch.make);
    put(root, PAGE, TEXT);
    // Generated as the disk-reading generator would: the untracked ADR counts as a published route.
    const content = TEXT.replace('../adr/ADR-001-untracked.md', '/docs/concepts/adr-001-untracked');
    put(root, OUTPUT, JSON.stringify({ slug: 'linking-page', title: 'Linking page', content }, null, 2));
    stage(root, PAGE, OUTPUT);
    put(root, 'docs/adr/ADR-001-untracked.md', '# ADR-001: Untracked\n\n**Status**: Accepted\n');
    return root;
  }

  it('reports a tracked page as stale when its link resolves only through an untracked file', () => {
    const result = check(linkingFixture());
    expect(result.status).toBe(0);
    expect(result.stdout).toContain(`WARNING PUBLIC_OUTPUT_STALE Generated public output does not match /docs/concepts/linking-page (${OUTPUT}:1)`);
  });

  it('keeps the generator default: without a tracked list, routes still come from disk', () => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { buildDocRoutes } = require('../../scripts/generate-docs');
    const root = linkingFixture();
    expect(buildDocRoutes(root).adrs.has('ADR-001-untracked')).toBe(true);
  });
});

describe('Sprint 151 H5: the graph loads as plain JavaScript', () => {
  /** Local modules reachable from the launcher by `require`, resolved the way Node resolves a `.js` path. */
  function closure(entry: string): string[] {
    const seen = new Set<string>();
    const visit = (relativePath: string): void => {
      if (seen.has(relativePath)) return;
      seen.add(relativePath);
      const text = readFileSync(join(ROOT, relativePath), 'utf8');
      for (const match of text.matchAll(/require\(\s*['"]([^'"]+)['"]\s*\)/g)) {
        if (!match[1].startsWith('.')) continue;
        const base = join(ROOT, dirname(relativePath), match[1]);
        const resolved = [base, `${base}.js`, `${base}.json`, join(base, 'index.js')].find(candidate =>
          existsSync(candidate) && !candidate.endsWith(sep));
        expect(resolved).toBeDefined();
        visit(relative(ROOT, resolved as string).split(sep).join('/'));
      }
    };
    visit(entry);
    return [...seen].sort();
  }

  it('reaches only .js modules from the launcher, and the scratch fixture copies exactly those', () => {
    const reached = closure('scripts/kg-build.js');
    expect(reached.filter(file => !file.endsWith('.js'))).toEqual([]);
    expect(reached).toEqual([...TOOL_MODULES].sort());
  });

  it('keeps the TypeScript entry points as re-exports of the same functions', () => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const generator = require('../../scripts/generate-docs');
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const links = require('../../scripts/lib/doc-links');
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const routes = require('../../scripts/lib/doc-routes');
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const tracked = require('../../scripts/lib/tracked-files');
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const workspaces = require('./helpers/workspaces');
    expect(generator.rewriteDocLinks).toBe(links.rewriteDocLinks);
    expect(workspaces.trackedAt).toBe(tracked.trackedAt);
    const fromGenerator = generator.buildDocRoutes(ROOT);
    const fromLibrary = routes.buildDocRoutes(ROOT);
    expect(fromGenerator).toEqual(fromLibrary);
  });

  it('builds the same routes from the tracked list as from disk on a clean checkout', () => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const routes = require('../../scripts/lib/doc-routes');
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { trackedAt } = require('../../scripts/lib/tracked-files');
    const untracked = execUntracked();
    if (untracked.length) return; // a working tree with untracked docs differs by design (H3)
    expect(routes.buildDocRoutes(ROOT, { paths: trackedAt(ROOT) })).toEqual(routes.buildDocRoutes(ROOT));
  });
});

function execUntracked(): string[] {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { execFileSync } = require('child_process');
  return execFileSync('git', ['ls-files', '--others', '--exclude-standard', '-z', '--', 'docs', 'services'], {
    cwd: ROOT, encoding: 'utf8',
  }).split('\0').filter(Boolean);
}


describe('Sprint 151 H4: annotations are grouped by code and capped per step', () => {
  // GitHub shows at most 10 warning annotations per step and 50 per job: actions/toolkit docs/problem-matchers.md,
  // "Limitations" (read 2026-12-11). GitHub's own Actions limits page names no annotation limit.
  type Diagnostic = { code: string; message: string; evidence: { path: string; line: number }[] };
  const diagnostic = (code: string, n: number): Diagnostic =>
    ({ code, message: `message ${n}`, evidence: [{ path: `docs/${code.toLowerCase()}/${n}.md`, line: n }] });
  // `count` diagnostics of each code; code C<i> gets 20 - i, so the order by count is C00, C01, ….
  const many = (codes: number): Diagnostic[] => Array.from({ length: codes }, (_unused, i) => {
    const code = `C${String(i).padStart(2, '0')}`;
    return Array.from({ length: 20 - i }, (_x, n) => diagnostic(code, n + 1));
  }).flat();
  const graphOf = (diagnostics: Diagnostic[]) => ({ nodes: [], edges: [], coverage: [], diagnostics });
  const print = (diagnostics: Diagnostic[], githubActions: boolean) => {
    const out = sink();
    printGraph(graphOf(diagnostics), out.stream, githubActions);
    return out.text().split('\n').filter(Boolean);
  };

  it('caps at GitHub\'s 10 warnings per step', () => {
    expect(ANNOTATION_CAP).toBe(10);
  });

  it('prints exactly the cap with more codes than the cap: cap - 1 groups and one summary', () => {
    const lines = groupedAnnotations(many(12));
    expect(lines).toHaveLength(ANNOTATION_CAP);
    expect(lines.slice(0, 9)).toEqual(Array.from({ length: 9 }, (_unused, i) => {
      const code = `C0${i}`;
      return `::warning file=docs/${code.toLowerCase()}/1.md,line=1::${code} (${20 - i} warnings; first: message 1)`;
    }));
    // C09, C10, C11: 11 + 10 + 9 diagnostics.
    expect(lines[9]).toBe('::warning::3 more warning codes (30 warnings) are in the step log');
  });

  it('prints one annotation per code, and no summary, at or under the cap', () => {
    expect(groupedAnnotations(many(10))).toHaveLength(10);
    expect(groupedAnnotations(many(10)).some((line: string) => line.includes('more warning codes'))).toBe(false);
    expect(groupedAnnotations([diagnostic('ONLY', 4)]))
      .toEqual(['::warning file=docs/only/4.md,line=4::ONLY (1 warning; first: message 4)']);
    expect(groupedAnnotations([])).toEqual([]);
  });

  it('orders groups by count, then by code, and keeps each code\'s first diagnostic', () => {
    const lines = groupedAnnotations([diagnostic('B', 5), diagnostic('A', 7), diagnostic('B', 2), diagnostic('A', 1), diagnostic('C', 3), diagnostic('C', 9), diagnostic('C', 4)]);
    expect(lines).toEqual([
      '::warning file=docs/c/3.md,line=3::C (3 warnings; first: message 3)',
      '::warning file=docs/a/7.md,line=7::A (2 warnings; first: message 7)',
      '::warning file=docs/b/5.md,line=5::B (2 warnings; first: message 5)',
    ]);
  });

  it('still prints every diagnostic in the plain log, and annotations only under GitHub Actions', () => {
    const diagnostics = many(12);
    const plain = print(diagnostics, false);
    const ci = print(diagnostics, true);
    const warnings = plain.filter(line => line.startsWith('WARNING '));
    expect(warnings).toHaveLength(diagnostics.length);
    expect(plain.some(line => line.startsWith('::'))).toBe(false);
    expect(ci.filter(line => !line.startsWith('::warning'))).toEqual(plain);
    expect(ci.filter(line => line.startsWith('::warning'))).toEqual(groupedAnnotations(diagnostics));
    // Annotations come after the whole log, so the log reads the same with or without them.
    expect(ci.slice(plain.length)).toEqual(groupedAnnotations(diagnostics));
  });

  it('escapes the grouped message and location as single diagnostics are escaped', () => {
    const item = { code: 'WEIRD', message: '50% done\r\n::error::x', evidence: [{ path: 'docs/a%,:\r\n::error.md', line: 2 }] };
    const [line] = groupedAnnotations([item]);
    expect(line).toBe(formatAnnotation({ ...item, message: `(1 warning; first: ${item.message})` }));
    expect(line).toBe('::warning file=docs/a%25%2C%3A%0D%0A%3A%3Aerror.md,line=2::WEIRD (1 warning; first: 50%25 done%0D%0A%3A%3Aerror%3A%3Ax)');
    expect(line.split('\n')).toHaveLength(1);
  });

  it('prints an evidence-less code without a location', () => {
    expect(groupedAnnotations([{ code: 'BARE', message: 'no file', evidence: [] }]))
      .toEqual(['::warning::BARE (1 warning; first: no file)']);
  });
});
