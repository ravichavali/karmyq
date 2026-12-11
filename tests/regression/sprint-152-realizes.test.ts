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
