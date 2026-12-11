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
