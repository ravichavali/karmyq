// Sprint 152 PR B (ADR-110): the `realized-in` edge and the link-file error vocabulary. The link-file reader (B3), its
// graph edges (B4) and impact (B5) add their cases to this file.
import { readFileSync } from 'fs';
import { resolve } from 'path';

const ROOT = resolve(__dirname, '../..');
const { parseOntology, validateOntology } = require('../knowledge-graph/build') as {
  parseOntology(text: string): Record<string, unknown>;
  validateOntology(value: unknown): string[];
};
const { formatOperationalError, isAllowedType, kgError } = require('../knowledge-graph/errors') as {
  formatOperationalError(error: unknown): string;
  isAllowedType(type: unknown): boolean;
  kgError(code: string, fields: Record<string, unknown>): Error;
};

function ontologyWith(edgeTypes: Record<string, unknown>) {
  return {
    formatVersion: 1,
    nodeTypes: ['ADR', 'Path', 'Gotcha', 'Service'],
    edgeTypes,
    vocabularies: {
      adrStatuses: ['proposed', 'accepted', 'implemented', 'superseded', 'deprecated'],
      eventNamePattern: '^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$',
      legacyEventNames: [],
      bugSeverities: ['critical', 'high', 'medium', 'low', 'unknown'],
      bugAreas: ['security', 'unknown'],
    },
    internalWorkQueues: [],
  };
}

describe('Sprint 152 realized-in edge', () => {
  test('the validator accepts realized-in from ADR to Path', () => {
    expect(validateOntology(ontologyWith({ 'realized-in': { from: ['ADR'], to: ['Path'] } }))).toEqual([]);
  });

  test.each([
    ['from a Gotcha', { from: ['Gotcha'], to: ['Path'] }, 'edgeTypes.realized-in.from does not match format version 1'],
    ['to a Service', { from: ['ADR'], to: ['Service'] }, 'edgeTypes.realized-in.to does not match format version 1'],
  ])('the validator rejects realized-in %s', (_name, edge, message) => {
    expect(validateOntology(ontologyWith({ 'realized-in': edge }))).toEqual([message]);
  });

  test('the live ontology declares realized-in and still validates', () => {
    const live = parseOntology(readFileSync(resolve(ROOT, 'docs/ontology.yaml'), 'utf8'));
    expect((live.edgeTypes as Record<string, unknown>)['realized-in']).toEqual({ from: ['ADR'], to: ['Path'] });
    expect(validateOntology(live)).toEqual([]);
  });
});

describe('Sprint 152 link-file error types (Codex R3-5)', () => {
  test.each(['schema.REALIZES', 'schema.DEMONSTRATES'])('%s is an allowed type', type => {
    expect(isAllowedType(type)).toBe(true);
  });

  test('a link-file input error prints in the D7 grammar with its type', () => {
    const error = kgError('KG_REALIZES_INVALID', {
      path: 'docs/adr/ADR-001-x.realizes.json', line: 3, type: 'schema.REALIZES', message: 'unknown-key',
    });
    expect(formatOperationalError(error)).toBe('KG_REALIZES_INVALID docs/adr/ADR-001-x.realizes.json:3 (schema.REALIZES)');
  });
});

// Task B3: the dependency-free link-file reader (spec B1 contract). Problems carry a code, a type, a line and a fixed
// field label, never input text.
const { adrPathFor, parseRealizes } = require('../../scripts/lib/realizes') as {
  adrPathFor(linkPath: string): string | null;
  parseRealizes(text: string): {
    link: null | {
      paths: { value: string; line: number }[];
      symbols: { path: string; name: string; line: number }[];
      governs: { value: string; line: number }[];
      owner: string; checked: string; review_by: string;
    };
    problems: { code: string; type: string; line: number | null; field: string | null }[];
  };
};

const VALID = {
  paths: ['apps/frontend/src/lib/', 'services/request-service/src/routes/requests.ts'],
  symbols: [{ path: 'apps/frontend/src/lib/requestParser.ts', name: 'parseRequestDescription' }],
  governs: ['service:request-service', 'concept:help-requests'],
  owner: 'ravichavali',
  checked: '2026-12-11',
  review_by: '2027-06-11',
};
const text = (value: unknown) => JSON.stringify(value, null, 2);
const withValue = (overrides: Record<string, unknown>) => text({ ...VALID, ...overrides });
const fields = (source: string) => parseRealizes(source).problems.map(p => p.field);

describe('Sprint 152 B3 link-file reader', () => {
  test('a valid link file parses with a line for every entry', () => {
    const { link, problems } = parseRealizes(text(VALID));
    expect(problems).toEqual([]);
    expect(link).not.toBeNull();
    expect(link!.paths).toEqual([
      { value: 'apps/frontend/src/lib/', line: 3 },
      { value: 'services/request-service/src/routes/requests.ts', line: 4 },
    ]);
    expect(link!.symbols).toEqual([{ path: 'apps/frontend/src/lib/requestParser.ts', name: 'parseRequestDescription', line: 9 }]);
    expect(link!.governs).toEqual([
      { value: 'service:request-service', line: 13 },
      { value: 'concept:help-requests', line: 14 },
    ]);
  });

  test('symbols and governs are optional', () => {
    const { symbols, governs, ...rest } = VALID;
    expect(parseRealizes(text(rest)).problems).toEqual([]);
    expect(parseRealizes(text(rest)).link!.symbols).toEqual([]);
  });

  test('paths may be empty only when governs is not', () => {
    expect(fields(withValue({ paths: [], symbols: [] }))).toEqual([]);
    expect(fields(withValue({ paths: [], symbols: [], governs: [] }))).toEqual(['paths']);
  });

  test.each([
    ['a parent segment', 'apps/../secrets.ts'],
    ['an absolute path', '/etc/passwd'],
    ['a Windows drive path', 'C:/Users/example/private.ts'],
    ['a lowercase drive path', 'c:/Users/example/private.ts'],
    ['a drive-relative path', 'C:apps/frontend/src/x.ts'],
    ['a NUL byte', 'apps/frontend/src/x\0.ts'],
    ['a backslash', 'apps\\frontend\\src\\x.ts'],
    ['an empty segment', 'apps//frontend/x.ts'],
    ['a current-directory segment', './apps/x.ts'],
    ['an empty string', ''],
    ['a non-string', 42],
  ])('a path with %s is rejected; its valid pair is accepted', (_name, bad) => {
    expect(fields(withValue({ paths: [bad, 'apps/frontend/src/lib/'] }))).toEqual(['paths']);
    expect(fields(withValue({ paths: ['apps/frontend/src/lib/'] }))).toEqual([]);
  });

  test('a duplicate path, symbol or governs entry is rejected', () => {
    expect(fields(withValue({ paths: ['apps/frontend/src/lib/', 'apps/frontend/src/lib/'] }))).toEqual(['paths']);
    expect(fields(withValue({ symbols: [VALID.symbols[0], VALID.symbols[0]] }))).toEqual(['symbols']);
    expect(fields(withValue({ governs: ['service:request-service', 'service:request-service'] }))).toEqual(['governs']);
  });

  test('a symbol must sit under one of the paths, name an exact file and a valid identifier', () => {
    const symbol = (overrides: Record<string, unknown>) => withValue({ symbols: [{ ...VALID.symbols[0], ...overrides }] });
    expect(fields(symbol({ path: 'apps/mobile/app/index.tsx' }))).toEqual(['symbols']);
    expect(fields(symbol({ path: 'apps/frontend/src/lib/' }))).toEqual(['symbols']);
    expect(fields(symbol({ name: 'not-an-identifier' }))).toEqual(['symbols']);
    expect(fields(symbol({ name: '$ok_Name1' }))).toEqual([]);
    expect(fields(symbol({ extra: true }))).toEqual(['symbols']);
    // A drive-qualified symbol path is rejected even under a drive-qualified scope (Codex PR B round 1, P1-3).
    const driveSymbol = { path: 'C:/Users/example/private.ts', name: 'target' };
    expect(fields(withValue({ paths: ['C:/Users/'], symbols: [driveSymbol] }))).toEqual(['paths', 'symbols']);
    expect(fields(withValue({ paths: ['apps/frontend/src/lib/', 'C:/Users/'], symbols: [driveSymbol] }))).toEqual(['paths', 'symbols']);
    // An exact-file path entry covers only that file.
    expect(fields(withValue({ paths: ['apps/frontend/src/lib/requestParser.ts'] }))).toEqual([]);
    expect(fields(withValue({ paths: ['apps/frontend/src/lib/requestParser.tsx'] }))).toEqual(['symbols']);
  });

  test.each([
    ['an unknown prefix', 'adr:003'],
    ['an uppercase service', 'service:Request'],
    ['a bare name', 'request-service'],
  ])('a governs id with %s is rejected', (_name, bad) => {
    expect(fields(withValue({ governs: [bad] }))).toEqual(['governs']);
  });

  test('owner, checked and review_by follow the review window, clamped to month end', () => {
    expect(fields(withValue({ owner: ' ' }))).toEqual(['owner']);
    expect(fields(withValue({ checked: '2026-02-30' }))).toEqual(['checked']);
    expect(fields(withValue({ review_by: '2026-12-10' }))).toEqual(['review_by']);
    expect(fields(withValue({ review_by: '2027-06-12' }))).toEqual(['review_by']);
    expect(fields(withValue({ checked: '2026-08-31', review_by: '2027-02-28' }))).toEqual([]);
    expect(fields(withValue({ checked: '2026-08-31', review_by: '2027-03-01' }))).toEqual(['review_by']);
  });

  test('a missing required key is named; an unknown key is reported as the fixed label only', () => {
    const { owner, ...noOwner } = VALID;
    expect(fields(text(noOwner))).toEqual(['owner']);
    const secretKey = 'sk_live_do_not_print';
    const result = parseRealizes(text({ ...VALID, [secretKey]: 1 }));
    expect(result.problems).toEqual([{ code: 'KG_REALIZES_INVALID', type: 'schema.REALIZES', line: 19, field: 'unknown-key' }]);
    expect(JSON.stringify(result)).not.toContain(secretKey);
  });

  test('invalid JSON reports its line and no parser text', () => {
    const result = parseRealizes('{\n  "paths": ["a/"],\n  "owner": oops\n}');
    expect(result).toEqual({ link: null, problems: [{ code: 'KG_REALIZES_JSON_INVALID', type: 'json.SYNTAX', line: 3, field: null }] });
  });

  test('a non-object document is invalid at line 1', () => {
    expect(parseRealizes('[]').problems).toEqual([{ code: 'KG_REALIZES_INVALID', type: 'schema.REALIZES', line: 1, field: null }]);
  });

  test('a link file names its ADR beside it', () => {
    expect(adrPathFor('docs/adr/ADR-001-request-parser.realizes.json')).toBe('docs/adr/ADR-001-request-parser.md');
    expect(adrPathFor('docs/concepts/x.realizes.json')).toBeNull();
  });
});

// Task B4: link files in the graph (spec B1 contract "Edges"; AC2, AC11). Scratch repositories, so every input comes
// from the tracked list.
describe('Sprint 152 B4 link files in the graph', () => {
  /* eslint-disable @typescript-eslint/no-var-requires */
  const { buildGraph, collectInputs } = require('../knowledge-graph/build');
  const { kgFixture, put, runKgInProcess, stage } = require('./helpers/kg-cli');
  const { scratchDirs } = require('./helpers/workspaces');
  /* eslint-enable @typescript-eslint/no-var-requires */
  type Edge = { from: string; type: string; to: string; evidence: { path: string; line: number }[] };
  type Graph = {
    nodes: { id: string; type: string; attributes: Record<string, unknown> }[];
    edges: Edge[];
    diagnostics: { code: string; message: string; evidence: { path: string; line: number }[] }[];
    coverage: { family: string; files: string[]; records: number; complete: boolean }[];
  };

  const scratch = scratchDirs();
  afterAll(() => scratch.cleanup());

  const ADR = 'docs/adr/ADR-001-request-parser.md';
  const LINK_PATH = 'docs/adr/ADR-001-request-parser.realizes.json';
  const PARSER = 'apps/frontend/src/lib/requestParser.ts';
  const LINK = {
    paths: ['apps/frontend/src/lib/', 'apps/frontend/src/app/page.tsx'],
    symbols: [{ path: PARSER, name: 'parseRequestDescription' }],
    governs: ['service:one-service'],
    owner: 'ravichavali',
    checked: '2026-12-11',
    review_by: '2027-06-11',
  };

  function fixture(link: unknown = LINK, { linkText, adr = true }: { linkText?: string; adr?: boolean } = {}): string {
    const root = kgFixture(scratch.make);
    const files: Record<string, string> = {
      [PARSER]: 'export function parseRequestDescription(text: string) { return text; }\n',
      'apps/frontend/src/app/page.tsx': "import { parseRequestDescription } from '../lib/requestParser';\nexport default parseRequestDescription;\n",
      'apps/frontend/tsconfig.json': JSON.stringify({ compilerOptions: { paths: { '@/*': ['./src/*'] } } }),
      // A gotcha scoped to the same directory: the Path node is shared, never a GRAPH_ID_CONFLICT.
      'docs/gotchas/parser.json': text({ title: 'Parser', owner: 'ravichavali', created: '2026-12-01', expires: '2027-03-01', scope: ['apps/frontend/src/lib/'] }),
      'docs/gotchas/parser.md': '# Parser\n\nWords.\n',
    };
    if (adr) files[ADR] = '# ADR-001: Request parser\n\n**Status**: Accepted\n';
    if (link !== null) files[LINK_PATH] = linkText === undefined ? text(link) : linkText;
    for (const [path, body] of Object.entries(files)) put(root, path, body);
    stage(root, ...Object.keys(files));
    return root;
  }
  const graphOf = (root: string): Graph => buildGraph(collectInputs(root));
  const linkEdges = (graph: Graph) => graph.edges.filter(edge => edge.evidence.some(item => item.path === LINK_PATH));
  const codesOf = (graph: Graph, prefix: string) => graph.diagnostics.filter(item => item.code.startsWith(prefix));

  test('adds realized-in and governs edges, evidenced at each entry\'s line in the link file', () => {
    const graph = graphOf(fixture());
    expect(linkEdges(graph)).toEqual([
      { from: 'adr:001', type: 'governs', to: 'service:one-service', evidence: [{ path: LINK_PATH, line: 13 }] },
      { from: 'adr:001', type: 'realized-in', to: 'path:apps/frontend/src/app/page.tsx', evidence: [{ path: LINK_PATH, line: 4 }] },
      { from: 'adr:001', type: 'realized-in', to: 'path:apps/frontend/src/lib/', evidence: [{ path: LINK_PATH, line: 3 }] },
    ]);
  });

  test('shares the Path node with a gotcha scope, with no GRAPH_ID_CONFLICT', () => {
    const graph = graphOf(fixture());
    expect(graph.nodes.filter(node => node.id === 'path:apps/frontend/src/lib/')).toEqual([expect.objectContaining({
      type: 'Path', attributes: { path: 'apps/frontend/src/lib/' },
    })]);
    expect(graph.edges.some(edge => edge.type === 'scoped-to' && edge.to === 'path:apps/frontend/src/lib/')).toBe(true);
    expect(codesOf(graph, 'GRAPH_ID_CONFLICT')).toEqual([]);
  });

  test('stores the link record on the ADR node, symbols included, and never makes a product file a node', () => {
    const graph = graphOf(fixture());
    expect(graph.nodes.find(node => node.id === 'adr:001')!.attributes.realizes).toEqual({
      source: LINK_PATH, owner: 'ravichavali', checked: '2026-12-11', review_by: '2027-06-11',
      symbols: [{ path: PARSER, name: 'parseRequestDescription' }],
    });
    expect(graph.nodes.some(node => JSON.stringify(node).includes('page.tsx') && node.type !== 'Path')).toBe(false);
    expect(codesOf(graph, 'ADR_')).toEqual([]);
  });

  test('an ADR without a link file has no realizes attribute', () => {
    expect(graphOf(fixture(null)).nodes.find(node => node.id === 'adr:001')!.attributes).not.toHaveProperty('realizes');
  });

  test('counts link files in a realizes coverage family', () => {
    expect(graphOf(fixture()).coverage.find(item => item.family === 'realizes'))
      .toEqual({ family: 'realizes', files: [LINK_PATH], records: 1, complete: true });
    expect(graphOf(fixture(null)).coverage.find(item => item.family === 'realizes'))
      .toEqual({ family: 'realizes', files: [], records: 0, complete: true });
  });

  test('ADR_REALIZES_PATH_UNKNOWN for a path that matches no tracked file; its edge stays', () => {
    const graph = graphOf(fixture({ ...LINK, paths: [...LINK.paths, 'apps/frontend/src/gone/'] }));
    expect(codesOf(graph, 'ADR_REALIZES')).toEqual([{
      code: 'ADR_REALIZES_PATH_UNKNOWN', severity: 'warning',
      message: 'ADR-001 declares apps/frontend/src/gone/, which matches no tracked file',
      evidence: [{ path: LINK_PATH, line: 5 }],
    }]);
    expect(graph.coverage.find(item => item.family === 'realizes')!.complete).toBe(false);
  });

  test('REALIZES_TARGET_UNKNOWN for a governs id that names no node; no edge', () => {
    const graph = graphOf(fixture({ ...LINK, governs: ['service:one-service', 'concept:ghost'] }));
    expect(codesOf(graph, 'REALIZES')).toEqual([{
      code: 'REALIZES_TARGET_UNKNOWN', severity: 'warning',
      message: 'ADR-001 governs concept:ghost, which names no graph node',
      evidence: [{ path: LINK_PATH, line: 14 }],
    }]);
    expect(linkEdges(graph).filter(edge => edge.type === 'governs').map(edge => edge.to)).toEqual(['service:one-service']);
  });

  test('a symbol the declaring file does not declare is ADR_SYMBOL_MISSING at the symbol\'s line', () => {
    const graph = graphOf(fixture({ ...LINK, symbols: [{ path: PARSER, name: 'parseSomethingElse' }] }));
    expect(codesOf(graph, 'ADR_SYMBOL')).toEqual([{
      code: 'ADR_SYMBOL_MISSING', severity: 'warning',
      message: `ADR-001 names parseSomethingElse, which ${PARSER} does not declare`,
      evidence: [{ path: LINK_PATH, line: 9 }],
    }]);
  });

  const SECRET = 'SECRET-planted-value';
  test.each([
    ['malformed JSON', `{\n  "paths": [${SECRET}\n}\n`, `KG_REALIZES_JSON_INVALID ${LINK_PATH}:2 (json.SYNTAX)`],
    ['an unknown key', text({ ...LINK, [SECRET]: true }), `KG_REALIZES_INVALID ${LINK_PATH}:18 (schema.REALIZES)`],
  ])('%s fails the build with the D7 line and no input text (AC11)', (_label, body, line) => {
    const result = runKgInProcess(fixture(LINK, { linkText: body }), ['build']);
    expect(result.status).toBe(1);
    expect(result.stdout).toBe('');
    expect(result.stderr).toBe(`Knowledge graph failed: ${line}\n`);
    expect(result.stderr).not.toContain('SECRET');
  });

  // Code review, PR B: a link file is never skipped without a word. One whose stem names no ADR record fails like a
  // link file whose ADR is not tracked.
  test.each([
    ['the ADR index itself', 'docs/adr/README.realizes.json'],
    ['a dot-file stem', 'docs/adr/.ADR-001-request-parser.realizes.json'],
    ['an empty stem (Codex PR B round 2)', 'docs/adr/.realizes.json'],
  ])('a link file beside %s is KG_REALIZES_ORPHAN', (_label, linkPath) => {
    const root = fixture();
    put(root, linkPath, text(LINK));
    stage(root, linkPath);
    const result = runKgInProcess(root, ['check']);
    expect(result.status).toBe(1);
    expect(result.stderr).toBe(`Knowledge graph failed: KG_REALIZES_ORPHAN ${linkPath}:1 (schema.REALIZES)\n`);
  });

  test('a link file whose tracked ADR is deleted in the working tree is KG_REALIZES_ORPHAN', () => {
    const root = fixture();
    require('fs').rmSync(require('path').join(root, ADR));
    const result = runKgInProcess(root, ['check']);
    expect(result.status).toBe(1);
    expect(result.stderr).toBe(`Knowledge graph failed: KG_REALIZES_ORPHAN ${LINK_PATH}:1 (schema.REALIZES)\n`);
  });

  test('a link file whose ADR is not tracked is KG_REALIZES_ORPHAN (AC11)', () => {
    const result = runKgInProcess(fixture(LINK, { adr: false }), ['check']);
    expect(result.status).toBe(1);
    expect(result.stderr).toBe(`Knowledge graph failed: KG_REALIZES_ORPHAN ${LINK_PATH}:1 (schema.REALIZES)\n`);
  });
});
