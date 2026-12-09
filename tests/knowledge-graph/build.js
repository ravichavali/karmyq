'use strict';

const { parseDocument } = require('yaml');

const NODE_TYPES = [
  'Service',
  'Event',
  'Schema',
  'ADR',
  'Bug',
  'Gotcha',
  'Path',
  'Concept',
  'Endpoint',
  'PublicPage',
  'DemoStory',
  'PR',
];

const EDGE_TYPES = {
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
};

const ADR_STATUSES = ['proposed', 'accepted', 'implemented', 'superseded', 'deprecated'];
const BUG_SEVERITIES = ['critical', 'high', 'medium', 'low', 'unknown'];
const BUG_AREAS = [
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
];
const TOP_LEVEL_KEYS = new Set([
  'formatVersion',
  'nodeTypes',
  'edgeTypes',
  'vocabularies',
  'internalWorkQueues',
]);
const QUEUE_NAME_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

class OntologyInputError extends Error {
  constructor(message, parserCode) {
    super(message);
    this.name = 'OntologyInputError';
    this.code = 'ONTOLOGY_INPUT_ERROR';
    if (parserCode) this.parserCode = parserCode;
  }
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function validateStringArray(value, path, errors, { allowed, nonEmpty = true } = {}) {
  if (!Array.isArray(value) || (nonEmpty && value.length === 0)) {
    errors.push(`${path} must be a non-empty array of strings`);
    return;
  }
  if (value.some((entry) => typeof entry !== 'string' || entry.length === 0)) {
    errors.push(`${path} must contain only non-empty strings`);
    return;
  }
  if (new Set(value).size !== value.length) errors.push(`${path} entries must be unique`);
  if (allowed) {
    for (const entry of value) {
      if (!allowed.includes(entry)) errors.push(`${path} contains an unknown vocabulary entry`);
    }
  }
}

function validateOntology(value) {
  if (!isObject(value)) return ['ontology must be an object'];
  const errors = [];

  for (const key of Object.keys(value)) {
    if (!TOP_LEVEL_KEYS.has(key)) errors.push(`unknown ontology key: ${key}`);
  }
  if (value.formatVersion !== 1) errors.push('formatVersion must be 1');
  validateStringArray(value.nodeTypes, 'nodeTypes', errors, { allowed: NODE_TYPES });

  if (!isObject(value.edgeTypes)) {
    errors.push('edgeTypes must be an object');
  } else {
    for (const [name, edge] of Object.entries(value.edgeTypes)) {
      const expected = EDGE_TYPES[name];
      if (!expected) {
        errors.push(`unknown edge type: ${name}`);
        continue;
      }
      if (!isObject(edge) || Object.keys(edge).some((key) => !['from', 'to'].includes(key))) {
        errors.push(`edgeTypes.${name} must contain only from/to arrays`);
        continue;
      }
      validateStringArray(edge.from, `edgeTypes.${name}.from`, errors, { allowed: NODE_TYPES });
      validateStringArray(edge.to, `edgeTypes.${name}.to`, errors, { allowed: NODE_TYPES });
      if (JSON.stringify(edge.from) !== JSON.stringify(expected.from)) {
        errors.push(`edgeTypes.${name}.from does not match format version 1`);
      }
      if (JSON.stringify(edge.to) !== JSON.stringify(expected.to)) {
        errors.push(`edgeTypes.${name}.to does not match format version 1`);
      }
    }
  }

  if (!isObject(value.vocabularies)) {
    errors.push('vocabularies must be an object');
  } else {
    const vocab = value.vocabularies;
    validateStringArray(vocab.adrStatuses, 'vocabularies.adrStatuses', errors, { allowed: ADR_STATUSES });
    validateStringArray(vocab.bugSeverities, 'vocabularies.bugSeverities', errors, { allowed: BUG_SEVERITIES });
    validateStringArray(vocab.bugAreas, 'vocabularies.bugAreas', errors, { allowed: BUG_AREAS });
    if (typeof vocab.eventNamePattern !== 'string' || vocab.eventNamePattern.length === 0) {
      errors.push('vocabularies.eventNamePattern must be a non-empty string');
    } else {
      try {
        new RegExp(vocab.eventNamePattern);
      } catch {
        errors.push('vocabularies.eventNamePattern must be a valid regular expression');
      }
    }
    validateStringArray(vocab.legacyEventNames, 'vocabularies.legacyEventNames', errors, { nonEmpty: false });
  }

  if (!Array.isArray(value.internalWorkQueues)) {
    errors.push('internalWorkQueues must be an array');
  } else {
    const names = new Set();
    let duplicate = false;
    value.internalWorkQueues.forEach((queue, index) => {
      if (!isObject(queue) || Object.keys(queue).some((key) => !['name', 'service'].includes(key))) {
        errors.push(`internalWorkQueues[${index}] must contain only name/service`);
        return;
      }
      if (typeof queue.name !== 'string' || !QUEUE_NAME_PATTERN.test(queue.name)) {
        errors.push(`internalWorkQueues[${index}].name must be an exact queue name`);
      }
      if (typeof queue.service !== 'string' || queue.service.length === 0 || queue.service === 'all') {
        errors.push(`internalWorkQueues[${index}].service must be a non-empty service string`);
      }
      if (names.has(queue.name)) duplicate = true;
      names.add(queue.name);
    });
    if (duplicate) errors.push('internalWorkQueues names must be unique');
  }

  return errors;
}

function parseOntology(text) {
  if (typeof text !== 'string') throw new OntologyInputError('Ontology source must be text');
  let document;
  try {
    document = parseDocument(text, { uniqueKeys: true });
  } catch {
    throw new OntologyInputError('Invalid ontology YAML (YAML_PARSE_FAILED)');
  }

  const issue = [...document.errors, ...document.warnings][0];
  if (issue) {
    throw new OntologyInputError(`Invalid ontology YAML (${issue.code || 'YAML_PARSE_FAILED'})`, issue.code);
  }

  let value;
  try {
    value = document.toJS();
  } catch {
    throw new OntologyInputError('Invalid ontology YAML (YAML_CONVERSION_FAILED)');
  }
  const errors = validateOntology(value);
  if (errors.length > 0) {
    throw new OntologyInputError(`Ontology validation failed: ${errors.join('; ')}`);
  }
  return value;
}

module.exports = {
  OntologyInputError,
  parseOntology,
  validateOntology,
};
