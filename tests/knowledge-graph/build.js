'use strict';

const fs = require('fs');
const path = require('path');
const { parseDocument } = require('yaml');
const { isEventSource, isProductSource, isResolutionConfig, isScannerInput, listSources, readSource, trackedSources } = require('./io');
const { scanSymbols } = require('./symbols');
const { attach, fsType, kgError } = require('./errors');
const { scanEvents } = require('./events');
const { scanDocuments } = require('./documents');
const { ADR_LIFECYCLE } = require('./adr-status');
const { loadRegistry: loadServiceRegistry } = require('../../scripts/generate-service-context');
const { loadRegistry: loadGotchas, validateSchema: validateGotchaSchema } = require('../../scripts/gotcha-registry');
const { buildDocRoutes } = require('../../scripts/lib/doc-routes');
const { jsonErrorLine } = require('../../scripts/lib/json-error-line');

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
  'realized-in': { from: ['ADR'], to: ['Path'] },
  demonstrates: { from: ['DemoStory'], to: ['Concept', 'ADR'] },
};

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

const ONTOLOGY_PATH = 'docs/ontology.yaml';

// H1: `type` is `yaml.<parser code>` or `ontology.*`, `line` the parser's own line when it gives one. The message is
// developer text and is never printed.
class OntologyInputError extends Error {
  constructor(message, parserCode, { line = null, type } = {}) {
    super(message);
    this.name = 'OntologyInputError';
    attach(this, {
      code: 'ONTOLOGY_INPUT_ERROR',
      path: ONTOLOGY_PATH,
      line,
      type: type || (parserCode ? `yaml.${parserCode}` : 'ontology.VALIDATION'),
    });
    if (parserCode) this.parserCode = parserCode;
  }
}

function yamlLine(issue) {
  const position = issue && Array.isArray(issue.linePos) ? issue.linePos[0] : null;
  return position && Number.isInteger(position.line) ? position.line : null;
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
    validateStringArray(vocab.adrStatuses, 'vocabularies.adrStatuses', errors, { allowed: ADR_LIFECYCLE });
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
  if (typeof text !== 'string') throw new OntologyInputError('Ontology source must be text', undefined, { type: 'ontology.NOT_TEXT' });
  let document;
  try {
    document = parseDocument(text, { uniqueKeys: true });
  } catch {
    throw new OntologyInputError('Invalid ontology YAML (YAML_PARSE_FAILED)', undefined, { type: 'yaml.PARSE_FAILED' });
  }

  const issue = [...document.errors, ...document.warnings][0];
  if (issue) {
    throw new OntologyInputError(`Invalid ontology YAML (${issue.code || 'YAML_PARSE_FAILED'})`, issue.code,
      { line: yamlLine(issue), type: issue.code ? undefined : 'yaml.PARSE_FAILED' });
  }

  let value;
  try {
    value = document.toJS();
  } catch {
    throw new OntologyInputError('Invalid ontology YAML (YAML_CONVERSION_FAILED)', undefined, { type: 'yaml.CONVERSION_FAILED' });
  }
  const errors = validateOntology(value);
  if (errors.length > 0) {
    throw new OntologyInputError(`Ontology validation failed: ${errors.join('; ')}`);
  }
  return value;
}

function compareText(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

function compareEvidence(a, b) {
  return compareText(a.path, b.path) || a.line - b.line;
}

function uniqueEvidence(items) {
  const byIdentity = new Map();
  for (const item of items) {
    if (!item || typeof item.path !== 'string' || !Number.isInteger(item.line) || item.line < 1 ||
      item.path.includes('\0') || item.path.includes('\\') || item.path.startsWith('/') ||
      pathIsAbsolute(item.path) || item.path.split('/').includes('..')) {
      throw kgError('KG_GRAPH_EVIDENCE_INVALID', { type: 'graph.EVIDENCE' });
    }
    byIdentity.set(`${item.path}\0${item.line}`, { path: item.path, line: item.line });
  }
  return Array.from(byIdentity.values()).sort(compareEvidence);
}

function pathIsAbsolute(value) {
  return /^(?:[a-z]:[\/]|\/)/i.test(value);
}

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));
  }
  return value;
}

function warning(code, message, evidence = []) {
  return { code, severity: 'warning', message, evidence: uniqueEvidence(evidence) };
}

function buildGraph(inputs) {
  if (!inputs || !inputs.ontology || !inputs.documents || !inputs.eventFacts) {
    throw new TypeError('buildGraph requires ontology, documents, and eventFacts');
  }
  const ontology = inputs.ontology;
  const validationErrors = validateOntology(ontology);
  if (validationErrors.length) throw new OntologyInputError(`Ontology validation failed: ${validationErrors.join('; ')}`);
  const documents = inputs.documents;
  const facts = inputs.eventFacts;
  const diagnostics = [...(documents.diagnostics || []), ...((inputs.symbolScan && inputs.symbolScan.diagnostics) || [])];
  const observations = [
    ...(facts.published || []).map(item => ({ ...item, operation: 'publishes' })),
    ...(facts.subscribed || []).map(item => ({ ...item, operation: 'subscribes' })),
  ];
  const classifications = new Map((facts.classifications || []).map(item => [item.name, item]));
  const observationsByName = new Map();
  for (const observation of observations) {
    const group = observationsByName.get(observation.name) || [];
    group.push(observation);
    observationsByName.set(observation.name, group);
  }
  const eventNodes = Array.from(observationsByName.entries()).map(([name, group]) => {
    const classification = classifications.get(name);
    if (!classification) {
      diagnostics.push(warning('EVENT_CLASSIFICATION_MISSING', `Observed event ${name} has no static route classification`, group.map(item => item.evidence)));
    }
    return {
      id: `event:${name}`,
      type: 'Event',
      label: name,
      attributes: {
        name,
        classification: classification ? classification.kind : 'unclassified',
        consumers: classification ? [...classification.consumers].sort() : [],
      },
      evidence: group.map(item => item.evidence),
    };
  });

  const candidateNodes = [...(documents.nodes || []), ...eventNodes]
    .map(node => ({ ...node, attributes: canonical(node.attributes || {}) }))
    .sort((a, b) => compareText(a.id, b.id) || compareText(JSON.stringify(canonical(a)), JSON.stringify(canonical(b))));
  const nodeGroups = new Map();
  for (const node of candidateNodes) {
    const group = nodeGroups.get(node.id) || [];
    group.push(node);
    nodeGroups.set(node.id, group);
  }
  const nodes = [];
  for (const [id, group] of nodeGroups) {
    const first = group[0];
    if (!ontology.nodeTypes.includes(first.type)) {
      diagnostics.push(warning('GRAPH_NODE_TYPE_INVALID', `Graph node ${id} has unsupported type ${first.type}`, first.evidence));
      continue;
    }
    if (group.some(node => node.type !== first.type || node.label !== first.label || JSON.stringify(node.attributes) !== JSON.stringify(first.attributes))) {
      diagnostics.push(warning('GRAPH_ID_CONFLICT', `Incompatible observations share graph identity ${id}`, group.flatMap(node => node.evidence)));
    }
    nodes.push({ ...first, evidence: uniqueEvidence(group.flatMap(node => node.evidence)) });
  }
  const nodeById = new Map(nodes.map(node => [node.id, node]));
  const pattern = new RegExp(ontology.vocabularies.eventNamePattern);
  for (const node of nodes) {
    if (node.type === 'Event' && !pattern.test(node.attributes.name) && !ontology.vocabularies.legacyEventNames.includes(node.attributes.name)) {
      diagnostics.push(warning('EVENT_NAME_INVALID', `Event name ${node.attributes.name} is outside the controlled vocabulary`, node.evidence));
    }
    if (node.type === 'ADR' && node.attributes.status === 'unknown') {
      diagnostics.push(warning('ADR_STATUS_UNKNOWN', `ADR ${node.attributes.number || node.id} has an unknown or missing header status`, node.evidence));
    }
    if (node.type === 'Bug' && node.attributes.severity === 'unknown') {
      diagnostics.push(warning('BUG_SEVERITY_UNKNOWN', `${node.id} has no normalized severity`, node.evidence));
    }
    if (node.type === 'Bug' && node.attributes.area === 'unknown') {
      diagnostics.push(warning('BUG_AREA_UNKNOWN', `${node.id} has no normalized area`, node.evidence));
    }
  }

  const candidateEdges = [...(documents.edges || [])];
  const observationEdges = new Map();
  for (const observation of observations) {
    const key = `${observation.service}\0${observation.operation}\0${observation.name}`;
    const group = observationEdges.get(key) || [];
    group.push(observation.evidence);
    observationEdges.set(key, group);
  }
  for (const [key, evidence] of observationEdges) {
    const [service, type, name] = key.split('\0');
    candidateEdges.push({ from: `service:${service}`, type, to: `event:${name}`, evidence });
  }
  const edgeGroups = new Map();
  for (const edge of candidateEdges) {
    const key = `${edge.from}\0${edge.type}\0${edge.to}`;
    const group = edgeGroups.get(key) || [];
    group.push(edge);
    edgeGroups.set(key, group);
  }
  const edges = [];
  for (const [key, group] of edgeGroups) {
    const edge = group[0];
    const rule = ontology.edgeTypes[edge.type];
    if (!rule || !nodeById.has(edge.from) || !nodeById.has(edge.to) ||
      !rule.from.includes(nodeById.get(edge.from).type) || !rule.to.includes(nodeById.get(edge.to).type)) {
      diagnostics.push(warning('GRAPH_EDGE_TARGET_MISSING', `Unresolved or invalid graph edge ${edge.from} ${edge.type} ${edge.to}`, group.flatMap(item => item.evidence)));
      continue;
    }
    edges.push({ from: edge.from, type: edge.type, to: edge.to, evidence: uniqueEvidence(group.flatMap(item => item.evidence)) });
  }

  for (const filePath of facts.dynamic || []) {
    diagnostics.push(warning('EVENT_NAME_DYNAMIC', `Dynamic event publication requires manual review in ${filePath}`, [{ path: filePath, line: 1 }]));
  }
  for (const site of facts.unresolvedPublishes || []) {
    diagnostics.push(warning('EVENT_PUBLISH_UNRESOLVED', `publishEvent reached by an unrecognized ${site.form} requires manual review`, [{ path: site.path, line: site.line }]));
  }
  for (const site of facts.unclassifiedQueueSites || []) {
    diagnostics.push(warning('UNCLASSIFIED_QUEUE_SITE', `Unresolved Bull queue site ${site.queue || 'dynamic'} (${site.operation || 'unknown'})`, [{ path: site.path, line: site.line }]));
  }
  for (const message of facts.internalQueueViolations || []) {
    diagnostics.push(warning('INTERNAL_QUEUE_INVALID', message, [{ path: 'docs/ontology.yaml', line: 1 }]));
  }
  for (const site of facts.foreignConsumerQueues || []) {
    diagnostics.push(warning('EVENT_CONSUMER_FOREIGN', `Consumer ${site.consumer} is used outside its owning service`, [site.evidence]));
  }

  const eventFiles = inputs.eventFiles || observations.map(item => item.evidence.path);
  const eventsComplete = (facts.dynamic || []).length === 0 && (facts.unclassifiedQueueSites || []).length === 0 &&
    (facts.unresolvedPublishes || []).length === 0 &&
    (facts.internalQueueViolations || []).length === 0 && eventNodes.every(node => node.attributes.classification !== 'unclassified');
  const coverageGroups = new Map();
  const allCoverage = [...(documents.coverage || []), {
    family: 'events', files: eventFiles, records: eventNodes.length, complete: eventsComplete,
  }];
  for (const entry of allCoverage) {
    const existing = coverageGroups.get(entry.family);
    if (existing) {
      existing.files = Array.from(new Set([...existing.files, ...entry.files])).sort();
      existing.records = Math.max(existing.records, entry.records);
      existing.complete = existing.complete && entry.complete;
    } else {
      coverageGroups.set(entry.family, {
        family: entry.family,
        files: Array.from(new Set(entry.files)).sort(),
        records: entry.records,
        complete: Boolean(entry.complete),
      });
    }
  }

  const diagnosticMap = new Map();
  for (const item of diagnostics) {
    const normalized = {
      code: item.code,
      severity: 'warning',
      message: item.message,
      evidence: uniqueEvidence(item.evidence || []),
    };
    const key = `${normalized.code}\0${normalized.message}\0${normalized.evidence.map(item => `${item.path}:${item.line}`).join('\0')}`;
    diagnosticMap.set(key, normalized);
  }
  return {
    formatVersion: 1,
    nodes: nodes.sort((a, b) => compareText(a.id, b.id)),
    edges: edges.sort((a, b) => compareText(a.from, b.from) || compareText(a.type, b.type) || compareText(a.to, b.to)),
    diagnostics: Array.from(diagnosticMap.values()).sort((a, b) => compareText(a.code, b.code) ||
      compareEvidence(a.evidence[0] || { path: '', line: 0 }, b.evidence[0] || { path: '', line: 0 }) || compareText(a.message, b.message)),
    coverage: Array.from(coverageGroups.values()).sort((a, b) => compareText(a.family, b.family)),
  };
}

function isAbsentAdr(rootDir, relativePath) {
  if (!/^docs\/adr\/ADR-[^/]+\.md$/.test(relativePath)) return false;
  const target = path.resolve(rootDir, ...relativePath.split('/'));
  try {
    fs.lstatSync(target);
    return false;
  } catch (error) {
    if (error.code !== 'ENOENT') return false;
  }
  let parent = path.dirname(target);
  try {
    while (!fs.existsSync(parent)) {
      const next = path.dirname(parent);
      if (next === parent) return false;
      parent = next;
    }
    const relative = path.relative(fs.realpathSync.native(rootDir), fs.realpathSync.native(parent));
    return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
  } catch {
    return false;
  }
}

// Sprint 151 H3: routes come from the full tracked list (not listSources, which omits services/*/CONTEXT.md), so an
// untracked page never counts as published.
function docRoutesFor(rootDir, tracked) {
  try {
    return buildDocRoutes(rootDir, { paths: tracked });
  } catch (cause) {
    if (cause && typeof cause.code === 'string' && cause.code.startsWith('KG_')) throw cause;
    throw kgError('KG_DOC_ROUTES_FAILED', {
      type: cause instanceof SyntaxError ? 'json.SYNTAX' : fsType(cause, 'unclassified'),
    });
  }
}

// Sprint 152 B4 (ADR-110, P1): the symbols that link files name, checked against product code. Product files are read
// only when some link file names a symbol, so a tree without symbols parses nothing. Service sources are already graph
// files (event sources); the other product files and the resolution config are read here, through readSource.
function scanLinkedSymbols(rootDir, { documents, files, scannerPaths, tracked }) {
  const symbols = (documents.realizes || []).flatMap(record => record.symbols.map(symbol => ({
    adr: record.label, path: symbol.path, name: symbol.name, evidence: { path: record.source, line: symbol.line },
  })));
  if (!symbols.length) return scanSymbols({ symbols });
  // A scanner-only input that cannot be read (a tracked file deleted in the working tree, a symlink) is skipped with an
  // `unreadable-source` coverage note, so one bad product file never stops the graph (Sprint 152 PR B code review).
  // Skipping only adds warnings: a missing declaring file reads as ADR_SYMBOL_MISSING, a missing importer as
  // ADR_SYMBOL_UNREFERENCED. Graph sources still fail closed.
  const scanned = [];
  const unreadable = [];
  for (const relativePath of scannerPaths) {
    try {
      scanned.push({ path: relativePath, text: readSource(rootDir, relativePath) });
    } catch (error) {
      if (error.code !== 'SOURCE_READ_ERROR' && error.code !== 'UNSAFE_SOURCE_PATH') throw error;
      unreadable.push(relativePath);
    }
  }
  return scanSymbols({
    symbols,
    productFiles: [...files, ...scanned].filter(file => isProductSource(file.path)),
    configFiles: scanned.filter(file => isResolutionConfig(file.path)),
    tracked,
    unreadable,
  });
}

function collectInputs(rootDir, { docRoutes } = {}) {
  const tracked = trackedSources(rootDir);
  const discovered = listSources(rootDir, tracked);
  // Sprint 152 B1a: product files that are not event sources, and resolution config, feed only the symbol scanner (an
  // event source is a graph source and stays required, Codex PR B round 3), so they never become a node and
  // are not graph sources for `kg impact` (they keep its "not a graph source" line unless a scope reaches them).
  const paths = discovered.filter(p => !isScannerInput(p));
  const scannerPaths = discovered.filter(isScannerInput);
  const files = paths.map(relativePath => {
    try {
      return { path: relativePath, text: readSource(rootDir, relativePath) };
    } catch (error) {
      if (error.code === 'SOURCE_READ_ERROR' && isAbsentAdr(rootDir, relativePath)) return { path: relativePath, text: '' };
      throw error;
    }
  });
  const fileMap = new Map(files.map(file => [file.path, file.text]));
  const ontologyText = fileMap.get('docs/ontology.yaml');
  if (ontologyText === undefined) {
    throw kgError('KG_ONTOLOGY_MISSING', { path: ONTOLOGY_PATH, type: 'input.MISSING', message: 'KG_ONTOLOGY_MISSING docs/ontology.yaml' });
  }
  const ontology = parseOntology(ontologyText);
  let registry;
  try {
    registry = loadServiceRegistry(rootDir, { readSource });
  } catch (cause) {
    if (cause && cause.code) throw cause;
    const line = jsonErrorLine(fileMap.get('services/registry.json') || '');
    throw kgError('KG_REGISTRY_JSON_INVALID', { path: 'services/registry.json', line, type: 'json.SYNTAX' });
  }
  const gotchas = loadGotchas(rootDir, { paths, readSource });
  if (gotchas.errors.length) {
    // Indexed loading returns one structured problem per error string (scripts/gotcha-registry.js).
    const problem = (gotchas.problems || [])[0] || {};
    const code = problem.code === 'KG_GOTCHA_JSON_INVALID' ? problem.code : 'KG_GOTCHA_INPUT_INVALID';
    const message = code === 'KG_GOTCHA_JSON_INVALID'
      ? gotchas.errors[0] : `KG_GOTCHA_INPUT_INVALID ${gotchas.errors[0].split(':')[0]}`;
    throw kgError(code, {
      path: problem.path || null,
      // Located by scanning the text, never from a parser message (Sprint 151 H1).
      line: code === 'KG_GOTCHA_JSON_INVALID' && problem.path ? jsonErrorLine(fileMap.get(problem.path)) : null,
      type: problem.type || (code === 'KG_GOTCHA_JSON_INVALID' ? 'json.SYNTAX' : 'json.SHAPE'),
      message,
    });
  }
  for (const entry of gotchas.entries) {
    if (validateGotchaSchema(entry).length) {
      // Line 1: the schema applies to the whole entry, which the file starts.
      throw kgError('KG_GOTCHA_SCHEMA_INVALID', { path: entry.jsonPath, line: 1, type: 'schema.GOTCHA' });
    }
  }
  const routes = docRoutes || docRoutesFor(rootDir, tracked);
  const documents = scanDocuments({ rootDir, files, registry, gotchas, docRoutes: routes, tracked, adrStatuses: ontology.vocabularies.adrStatuses });
  const symbolScan = scanLinkedSymbols(rootDir, { documents, files, scannerPaths, tracked });
  const eventFiles = files.filter(file => isEventSource(file.path));
  const eventFacts = scanEvents(eventFiles, ontology);
  return {
    ontology,
    registry,
    tracked,
    paths,
    scannerPaths,
    symbolScan,
    files,
    gotchas,
    docRoutes: routes,
    documents,
    eventFacts,
    eventFiles: eventFiles.map(file => file.path),
  };
}

module.exports = {
  OntologyInputError,
  buildGraph,
  collectInputs,
  parseOntology,
  validateOntology,
};
