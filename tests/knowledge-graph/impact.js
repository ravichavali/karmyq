'use strict';

// Sprint 151 B1: `kg impact`. Spec: docs/superpowers/specs/2026-12-10-sprint-151-knowledge-graph-b-design.md,
// "B1 contract". An impact result lists only relationships with evidence, and always says what it could not see.

const path = require('path');
const { isSidecarPath } = require('../../scripts/lib/describes');
const { scopeMatches } = require('../../scripts/gotcha-registry');
const { oneLine } = require('./errors');

// Every ontology node type, by its id prefix and its output group, in the spec's fixed group order.
const GROUPS = [
  { key: 'services', type: 'Service', prefix: 'service:' },
  { key: 'events', type: 'Event', prefix: 'event:' },
  { key: 'schemas', type: 'Schema', prefix: 'schema:' },
  { key: 'endpoints', type: 'Endpoint', prefix: 'endpoint:' },
  { key: 'adrs', type: 'ADR', prefix: 'adr:' },
  { key: 'concepts', type: 'Concept', prefix: 'concept:' },
  { key: 'publicPages', type: 'PublicPage', prefix: 'page:' },
  { key: 'gotchas', type: 'Gotcha', prefix: 'gotcha:' },
  { key: 'paths', type: 'Path', prefix: 'path:' },
  { key: 'bugs', type: 'Bug', prefix: 'bug:' },
  { key: 'fixingPrs', type: 'PR', prefix: 'pr:' },
  { key: 'demoStories', type: 'DemoStory', prefix: 'demo-story:' },
];

const F = 'forward';
const R = 'reverse';
const step = (type, direction) => ({ type, direction });

// The walk table. Each row is applied independently from each start; a two-step row's second step begins only from
// what its own first step reached. Nothing else chains, and there is no global visited set. A (start type, edge type,
// direction) not listed here yields nothing; PR, Path and DemoStory have no row, so they are never starts.
const WALKS = {
  Service: [
    [step('publishes', F), step('subscribes', R)], // consumers of what it emits; never a co-publisher
    [step('subscribes', F)],
    [step('depends-on', R)],
    [step('owns', F)],
    [step('governs', R)], // Sprint 152 B5: the ADRs whose link files govern it
  ],
  Event: [[step('publishes', R)], [step('subscribes', R)]], // a start only through its node ID
  Schema: [[step('owns', R)]],
  Endpoint: [[step('provides', R)]],
  ADR: [
    [step('describes', R)],
    [step('governs', F)], // Sprint 152 B5: what its link file says it governs
    [step('demonstrates', R)], // Sprint 152 B7: the curated demo stories that show it
    [step('related-to', F)], [step('related-to', R)],
    [step('supersedes', F)], [step('supersedes', R)],
  ],
  Concept: [[step('describes', R)], [step('governs', R)], [step('demonstrates', R)]],
  PublicPage: [[step('describes', F)]], // a start only through its node ID or a sidecar's edge evidence
  Gotcha: [[step('see-also', F)]],
  Bug: [[step('fixed-by', F)]],
};

// The edge-evidence start table: for an edge evidenced in a file, which endpoint becomes a start. `describes` depends
// on where its evidence is: a sidecar declares it from the page, and a generated page's source markdown evidences the
// page's own ADR or concept. Sprint 152 B5: a link file evidences `realized-in` and `governs` from its ADR. Sprint 152
// B7: the demo link file evidences `demonstrates` at its target, because a DemoStory is never a start.
// `realized-by` has no producer and no row.
const EDGE_STARTS = {
  'depends-on': 'from',
  provides: 'from',
  owns: 'from',
  'related-to': 'from',
  'fixed-by': 'from',
  'scoped-to': 'from',
  'see-also': 'from',
  publishes: 'from',
  subscribes: 'from',
  supersedes: 'to', // the superseded ADR's status line carries the evidence
  describes: { sidecar: 'from', markdown: 'to' },
  'realized-in': 'from',
  governs: 'from',
  demonstrates: 'to',
};

// Node types that are starts when their own evidence cites the file. Event, PR, PublicPage, Path and DemoStory nodes
// are direct resolutions only: an Event is evidenced at every publication site and a generated page at its source.
const NODE_EVIDENCE_STARTS = new Set(['ADR', 'Concept', 'Service', 'Schema', 'Endpoint', 'Gotcha', 'Bug']);

const KNOWN_LIMITS = [
  'ADRs without a link file are not shown as governing anything',
  'demo stories missing from the demo link file are not shown as demonstrating anything',
  'dynamic event publications in cleanup-service and request-service are not resolved to events',
  'cleanup-service declares database_schemas ["all"] and has no owns edges',
];

const COVERAGE = {
  notSource: 'not a graph source',
  noEvidence: 'graph source, no evidence here',
  notTracked: 'not tracked',
  noNode: 'no such node',
};

const EVENT_DEFINITIONS = 'packages/shared/events/';
const EVENT_DEFINITION_NOTE = 'event definition file: no event resolves from it; ask with kg impact event:<name>';

function compareText(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

function compareEvidence(a, b) {
  return compareText(a.path, b.path) || a.line - b.line;
}

function compareEvidenceLists(a, b) {
  for (let i = 0; i < Math.min(a.length, b.length); i += 1) {
    const order = compareEvidence(a[i], b[i]);
    if (order) return order;
  }
  return a.length - b.length;
}

function uniqueEvidence(items) {
  const byKey = new Map(items.map(item => [`${item.path}\0${item.line}`, { path: item.path, line: item.line }]));
  return [...byKey.values()].sort(compareEvidence);
}

// A refused target. The message is a fixed reason and the target's 1-based position, never the target text: a target
// can hold anything a caller piped in, and exit 2 prints this message.
class TargetError extends Error {
  constructor(position, reason) {
    super(position === null ? reason : `target ${position}: ${reason}`);
  }
}

// A path target, normalized like io.js `sourcePath`: a leading `./` stripped and backslashes made `/`. Absolute paths
// and `..` escapes are refused (exit 2); a trailing `/` is kept, since it asks for the tracked files beneath it.
function normalizePathTarget(raw, position) {
  const slashed = raw.replace(/\\/g, '/');
  if (path.posix.isAbsolute(slashed) || path.win32.isAbsolute(raw) || /^[a-z]:/i.test(slashed)) {
    throw new TargetError(position, 'absolute path');
  }
  const normalized = path.posix.normalize(slashed).replace(/^(?:\.\/)+/, '');
  if (normalized === '..' || normalized.startsWith('../')) throw new TargetError(position, 'path escapes the repository');
  if (normalized === '' || normalized === '.' || normalized === './') throw new TargetError(position, 'empty path');
  return normalized;
}

// Classify raw targets. Throws TargetError for anything the exit table sends to exit 2.
function parseTargets(rawTargets) {
  if (!rawTargets.length) throw new TargetError(null, 'no targets');
  const seen = new Set();
  const targets = [];
  for (const [index, raw] of rawTargets.entries()) {
    const position = index + 1;
    if (typeof raw !== 'string' || raw === '') throw new TargetError(position, 'empty target');
    if (raw.includes('\0')) throw new TargetError(position, 'NUL inside a target');
    const group = GROUPS.find(item => raw.startsWith(item.prefix));
    let target;
    if (group) {
      if (raw.length === group.prefix.length) throw new TargetError(position, 'node ID prefix with nothing after it');
      target = { kind: 'node', value: raw };
    } else {
      const value = normalizePathTarget(raw, position);
      target = { kind: value.endsWith('/') ? 'directory' : 'path', value };
    }
    const key = `${target.kind}\0${target.value}`;
    if (!seen.has(key)) {
      seen.add(key);
      targets.push(target);
    }
  }
  return targets;
}

// Split stdin into targets: newline-separated, or NUL-separated with `-z`. Blank entries (a trailing separator, a CRLF
// line ending's empty remainder) are dropped; a NUL in newline mode stays inside its target and is refused.
function splitStdin(text, nulSeparated) {
  if (nulSeparated) return text.split('\0').filter(item => item !== '');
  return text.split('\n').map(item => item.replace(/\r$/, '')).filter(item => item !== '');
}

function indexGraph(graph) {
  const nodeById = new Map(graph.nodes.map(node => [node.id, node]));
  const outgoing = new Map();
  const incoming = new Map();
  const byEvidencePath = new Map();
  const nodesByEvidencePath = new Map();
  const push = (map, key, value) => {
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(value);
  };
  for (const edge of graph.edges) {
    push(outgoing, edge.from, edge);
    push(incoming, edge.to, edge);
    for (const item of edge.evidence) push(byEvidencePath, item.path, { edge, item });
  }
  for (const node of graph.nodes) {
    for (const item of node.evidence) push(nodesByEvidencePath, item.path, { node, item });
  }
  return { nodeById, outgoing, incoming, byEvidencePath, nodesByEvidencePath };
}

function groupOf(type) {
  return GROUPS.find(item => item.type === type);
}

// One resolution accumulator per target: node id -> { node, vias: Map(via -> evidence[]), start }.
function resolver(index) {
  const entries = new Map();
  return {
    add(nodeId, via, evidence, start) {
      if (!index.nodeById.has(nodeId)) return;
      if (!entries.has(nodeId)) entries.set(nodeId, { node: nodeId, vias: new Map(), start: false });
      const entry = entries.get(nodeId);
      entry.vias.set(via, uniqueEvidence([...(entry.vias.get(via) || []), ...evidence]));
      entry.start = entry.start || Boolean(start);
    },
    entries() {
      return [...entries.values()].sort((a, b) => compareText(a.node, b.node));
    },
  };
}

function walkable(index, nodeId) {
  return Object.prototype.hasOwnProperty.call(WALKS, index.nodeById.get(nodeId).type);
}

function resolveNode(index, value, acc) {
  const node = index.nodeById.get(value);
  if (!node) return [COVERAGE.noNode];
  acc.add(value, 'node-id', [], walkable(index, value));
  return [];
}

function edgeStart(edge, item) {
  const rule = EDGE_STARTS[edge.type];
  if (!rule) return null;
  if (typeof rule === 'string') return edge[rule];
  return edge[isSidecarPath(item.path) ? rule.sidecar : rule.markdown];
}

// Owner, gotcha scope and ADR link-file scope (Sprint 152 B5) apply to every path, tracked or not.
function resolveByOwnerAndScope(index, graph, filePath, acc) {
  for (const node of graph.nodes) {
    if (node.type !== 'Service' || typeof node.attributes.path !== 'string') continue;
    const root = node.attributes.path.replace(/\/+$/, '');
    if (filePath === root || filePath.startsWith(`${root}/`)) acc.add(node.id, 'owner', node.evidence, true);
  }
  for (const edge of graph.edges) {
    if (edge.type !== 'scoped-to') continue;
    const scopeNode = index.nodeById.get(edge.to);
    const scope = scopeNode && scopeNode.attributes ? scopeNode.attributes.path : null;
    if (typeof scope === 'string' && scopeMatches(scope, filePath)) acc.add(edge.from, 'scope', edge.evidence, true);
  }
  for (const edge of graph.edges) {
    if (edge.type !== 'realized-in') continue;
    const scopeNode = index.nodeById.get(edge.to);
    const scope = scopeNode && scopeNode.attributes ? scopeNode.attributes.path : null;
    if (typeof scope === 'string' && scopeMatches(scope, filePath)) acc.add(edge.from, 'realizes', edge.evidence, true);
  }
}

function describesTargetUnknown(graph) {
  return graph.diagnostics
    .filter(item => item.code === 'DESCRIBES_TARGET_UNKNOWN')
    .map(item => {
      const first = item.evidence[0];
      return `DESCRIBES_TARGET_UNKNOWN ${item.message}${first ? ` (${first.path}:${first.line})` : ''}`;
    });
}

function resolvePath(index, graph, filePath, context, acc) {
  resolveByOwnerAndScope(index, graph, filePath, acc);
  if (!context.tracked.has(filePath)) return [COVERAGE.notTracked, ...describesTargetUnknown(graph)];
  const coverage = [];
  const definition = filePath.startsWith(EVENT_DEFINITIONS);
  if (definition) coverage.push(EVENT_DEFINITION_NOTE);
  if (!context.sources.has(filePath)) return [COVERAGE.notSource, ...coverage];
  let evidenced = false;
  for (const { node, item } of index.nodesByEvidencePath.get(filePath) || []) {
    if (definition && node.type === 'Event') continue;
    evidenced = true;
    acc.add(node.id, 'node-evidence', [item], NODE_EVIDENCE_STARTS.has(node.type));
  }
  for (const { edge, item } of index.byEvidencePath.get(filePath) || []) {
    evidenced = true;
    const start = edgeStart(edge, item);
    if (start) acc.add(start, 'edge-evidence', [item], walkable(index, start));
  }
  // A gotcha's prose resolves to its paired entry; the pairing is enforced by the gotcha registry.
  const prose = /^docs\/gotchas\/[^/]+\.md$/.exec(filePath);
  if (prose) {
    const jsonPath = filePath.replace(/\.md$/, '.json');
    for (const { node, item } of index.nodesByEvidencePath.get(jsonPath) || []) {
      if (node.type !== 'Gotcha') continue;
      evidenced = true;
      acc.add(node.id, 'node-evidence', [item], true);
    }
  }
  if (!evidenced) coverage.push(COVERAGE.noEvidence);
  return coverage;
}

function walksFrom(index, start) {
  const rows = WALKS[index.nodeById.get(start).type] || [];
  const reached = [];
  for (const row of rows) {
    let frontier = [{ node: start, path: [] }];
    for (const hop of row) {
      const next = [];
      for (const current of frontier) {
        const edges = hop.direction === F ? index.outgoing.get(current.node) : index.incoming.get(current.node);
        for (const edge of edges || []) {
          if (edge.type !== hop.type) continue;
          const node = hop.direction === F ? edge.to : edge.from;
          const route = [...current.path, { edge, direction: hop.direction }];
          reached.push({ node, route: { kind: 'walk', start, path: route } });
          next.push({ node, path: route });
        }
      }
      frontier = next;
    }
  }
  return reached;
}

function routeKey(route) {
  return JSON.stringify(route);
}

function signature(route) {
  return route.path.map(hop => [hop.edge.from, hop.edge.type, hop.edge.to, hop.direction].join('\0')).join('\u0001');
}

function compareRoutes(a, b) {
  if (a.kind !== b.kind) return a.kind === 'direct' ? -1 : 1;
  if (a.kind === 'direct') {
    return compareText(a.target, b.target) || compareText(a.via, b.via) || compareEvidenceLists(a.evidence, b.evidence);
  }
  return compareText(a.start, b.start) || compareText(signature(a), signature(b));
}

// The impact of `rawTargets` on `graph`. `tracked` is the full `git ls-files` list and `sources` the graph's own
// source list (listSources). Pure: no reads, no writes.
function impactOf(graph, rawTargets, { tracked = [], sources = [] } = {}) {
  const index = indexGraph(graph);
  const context = { tracked: new Set(tracked), sources: new Set(sources) };
  const trackedSorted = [...context.tracked].sort(compareText);
  const expanded = [];
  for (const target of parseTargets(rawTargets)) {
    if (target.kind !== 'directory') {
      expanded.push(target);
      continue;
    }
    const files = trackedSorted.filter(item => item.startsWith(target.value));
    if (files.length) files.forEach(value => expanded.push({ kind: 'path', value }));
    else expanded.push({ kind: 'path', value: target.value });
  }

  const routesByNode = new Map();
  const addRoute = (nodeId, route) => {
    if (!routesByNode.has(nodeId)) routesByNode.set(nodeId, new Map());
    routesByNode.get(nodeId).set(routeKey(route), route);
  };
  const seenTargets = new Set();
  const targets = [];
  for (const target of expanded) {
    if (seenTargets.has(target.value)) continue;
    seenTargets.add(target.value);
    const acc = resolver(index);
    const coverage = target.kind === 'node'
      ? resolveNode(index, target.value, acc)
      : resolvePath(index, graph, target.value, context, acc);
    const resolved = acc.entries().map(entry => ({
      node: entry.node,
      via: [...entry.vias.keys()].sort(compareText),
      start: entry.start,
      evidence: uniqueEvidence([...entry.vias.values()].flat()),
    }));
    for (const entry of acc.entries()) {
      for (const [via, evidence] of entry.vias) {
        addRoute(entry.node, { kind: 'direct', target: target.value, via, evidence });
      }
      if (!entry.start) continue;
      for (const { node, route } of walksFrom(index, entry.node)) addRoute(node, route);
    }
    targets.push({ target: target.value, kind: target.kind, resolved, coverage });
  }

  const groups = Object.fromEntries(GROUPS.map(group => [group.key, []]));
  for (const nodeId of [...routesByNode.keys()].sort(compareText)) {
    const group = groupOf(index.nodeById.get(nodeId).type);
    if (!group) continue;
    groups[group.key].push({ node: nodeId, routes: [...routesByNode.get(nodeId).values()].sort(compareRoutes) });
  }
  return {
    targets,
    groups,
    gaps: {
      incompleteFamilies: graph.coverage.filter(item => !item.complete)
        .map(item => ({ family: item.family, records: item.records })),
      knownLimits: [...KNOWN_LIMITS],
    },
  };
}

function renderEvidence(evidence) {
  return evidence.length ? ` (${evidence.map(item => `${oneLine(item.path)}:${item.line}`).join(', ')})` : '';
}

// Each hop is followed by its stored edge's file and line evidence, as in the JSON route (B1: every route carries
// evidence), so the text output never states a relationship without its proof.
function renderWalk(route) {
  let text = oneLine(route.start);
  for (const hop of route.path) {
    text += hop.direction === F ? ` → ${hop.edge.type} → ${oneLine(hop.edge.to)}` : ` ← ${hop.edge.type} ← ${oneLine(hop.edge.from)}`;
    text += renderEvidence(hop.edge.evidence);
  }
  return text;
}

// Text output: a count per group first, then each target with its coverage, then the entries, then the gaps.
function renderImpact(result) {
  const lines = [];
  const total = GROUPS.reduce((sum, group) => sum + result.groups[group.key].length, 0);
  lines.push(`Impact: ${result.targets.length} target${result.targets.length === 1 ? '' : 's'}, ${total} node${total === 1 ? '' : 's'}`);
  for (const group of GROUPS) lines.push(`${group.key}: ${result.groups[group.key].length}`);
  for (const target of result.targets) {
    lines.push('', `Target ${oneLine(target.target)} (${target.kind}): ${target.resolved.length} resolved`);
    for (const item of target.coverage) lines.push(`  coverage: ${oneLine(item)}`);
    for (const entry of target.resolved) {
      lines.push(`  ${oneLine(entry.node)} via ${entry.via.join(', ')}${entry.start ? ' (start)' : ''}`);
    }
  }
  for (const group of GROUPS) {
    const entries = result.groups[group.key];
    if (!entries.length) continue;
    lines.push('', `${group.key} (${entries.length})`);
    for (const entry of entries) {
      lines.push(`  ${oneLine(entry.node)}`);
      for (const route of entry.routes) {
        lines.push(route.kind === 'direct'
          ? `    ${oneLine(route.target)} via ${route.via}${renderEvidence(route.evidence)}`
          : `    ${renderWalk(route)}`);
      }
    }
  }
  lines.push('', 'Gaps');
  for (const item of result.gaps.incompleteFamilies) lines.push(`  incomplete family: ${item.family} (${item.records} records)`);
  for (const item of result.gaps.knownLimits) lines.push(`  known limit: ${item}`);
  return `${lines.join('\n')}\n`;
}

module.exports = {
  EDGE_STARTS, GROUPS, KNOWN_LIMITS, NODE_EVIDENCE_STARTS, TargetError, WALKS,
  impactOf, parseTargets, renderImpact, splitStdin,
};
