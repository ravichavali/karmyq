import { readFileSync } from 'fs';
import { join } from 'path';

const {
  OntologyInputError,
  parseOntology,
  validateOntology,
} = require('../knowledge-graph/build.js');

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
