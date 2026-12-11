'use strict';

const path = require('path');
const { buildGraph, collectInputs } = require('./build');
const { formatOperationalError } = require('./errors');
const { GRAPH_PATH, writeGraph } = require('./io');

function escapeData(value) {
  return String(value).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A').replace(/::/g, '%3A%3A');
}

function escapeProperty(value) {
  return escapeData(value).replace(/:/g, '%3A').replace(/,/g, '%2C');
}

function formatAnnotation(item) {
  const first = item.evidence[0];
  const location = first ? ` file=${escapeProperty(first.path)},line=${first.line}` : '';
  return `::warning${location}::${escapeData(`${item.code} ${item.message}`)}`;
}

// Sprint 151 H4: GitHub shows at most 10 warning annotations per step (actions/toolkit docs/problem-matchers.md,
// "Limitations"; GitHub's own limits page names none). One annotation per diagnostic code, with its count and first
// diagnostic, most frequent first; past the cap, the last annotation counts what the log holds beyond it.
const ANNOTATION_CAP = 10;

function groupedAnnotations(diagnostics, cap = ANNOTATION_CAP) {
  const groups = new Map();
  for (const item of diagnostics) {
    if (!groups.has(item.code)) groups.set(item.code, { first: item, count: 0 });
    groups.get(item.code).count += 1;
  }
  const ordered = [...groups.entries()]
    .sort(([a, x], [b, y]) => y.count - x.count || (a < b ? -1 : a > b ? 1 : 0));
  const shown = ordered.length > cap ? ordered.slice(0, cap - 1) : ordered;
  const lines = shown.map(([code, { first, count }]) => formatAnnotation({
    ...first, code, message: `(${count} warning${count === 1 ? '' : 's'}; first: ${first.message})`,
  }));
  if (ordered.length > cap) {
    const rest = ordered.slice(cap - 1);
    const warnings = rest.reduce((sum, [, group]) => sum + group.count, 0);
    lines.push(`::warning::${escapeData(`${rest.length} more warning codes (${warnings} warnings) are in the step log`)}`);
  }
  return lines;
}

function singleLine(value) {
  return String(value).replace(/\r/g, '\\r').replace(/\n/g, '\\n').replace(/::/g, '%3A%3A');
}

function printGraph(graph, stdout, githubActions) {
  stdout.write(`Knowledge graph: ${graph.nodes.length} nodes, ${graph.edges.length} edges, ${graph.diagnostics.length} warnings\n`);
  for (const item of graph.coverage) {
    stdout.write(`${item.family}: ${item.records} records, ${item.files.length} files, ${item.complete ? 'complete' : 'incomplete'}\n`);
  }
  const complete = graph.coverage.filter(item => item.complete).length;
  stdout.write(`Completeness: ${complete}/${graph.coverage.length} families complete\n`);
  for (const item of graph.diagnostics) {
    const first = item.evidence[0];
    const location = first ? ` (${singleLine(first.path)}:${first.line})` : '';
    stdout.write(`WARNING ${item.code} ${singleLine(item.message)}${location}\n`);
  }
  if (githubActions) {
    for (const line of groupedAnnotations(graph.diagnostics)) stdout.write(`${line}\n`);
  }
}

// `env` and `collect` are injectable so tests can run the CLI in-process (Sprint 151 H2).
function main(argv, {
  rootDir = path.resolve(__dirname, '..', '..'),
  stdout = process.stdout,
  stderr = process.stderr,
  env = process.env,
  collect = collectInputs,
} = {}) {
  if (!Array.isArray(argv) || argv.length !== 1 || !['build', 'check'].includes(argv[0])) {
    stderr.write('Usage: node scripts/kg-build.js <build|check>\n');
    return 2;
  }
  try {
    const graph = buildGraph(collect(rootDir));
    if (argv[0] === 'build') writeGraph(rootDir, graph);
    printGraph(graph, stdout, env.GITHUB_ACTIONS === 'true');
    if (argv[0] === 'build') stdout.write(`Wrote ${GRAPH_PATH}\n`);
    return 0;
  } catch (error) {
    stderr.write(`Knowledge graph failed: ${formatOperationalError(error)}\n`);
    return 1;
  }
}

module.exports = { ANNOTATION_CAP, escapeData, escapeProperty, formatAnnotation, groupedAnnotations, main, printGraph };
