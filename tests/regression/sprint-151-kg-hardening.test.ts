import { mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'fs';
import { join } from 'path';
import { kgFixture, put, stage, subprocessIt } from './helpers/kg-cli';
import { scratchDirs } from './helpers/workspaces';

/* eslint-disable @typescript-eslint/no-var-requires */
const { main } = require('../knowledge-graph/cli');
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

  it('reports a tracked link that escapes the repository as an unsafe path, without its target', () => {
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
    symlinkSync(outside, join(root, 'docs/generated/knowledge-graph'));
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
