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
    if (githubActions) stdout.write(`${formatAnnotation(item)}\n`);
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

module.exports = { escapeData, escapeProperty, formatAnnotation, main, printGraph };
