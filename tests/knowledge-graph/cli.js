'use strict';

const fs = require('fs');
const path = require('path');
const { isOverdue, parseAsOf } = require('../../scripts/lib/describes');
const { buildGraph, collectInputs } = require('./build');
const { adrReport, renderAdrReport } = require('./adrs');
const { formatOperationalError, fsType, kgError } = require('./errors');
const { TargetError, impactOf, parseTargets, renderImpact, splitStdin } = require('./impact');
const { GRAPH_PATH, trackedSources, writeGraph } = require('./io');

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

// Sprint 151 B3: overdue `describes` reviews, against an explicit as-of date. Never part of graph.json, so the graph
// stays independent of the calendar; a warning, never a failure.
function overdueReviews(graph, asOf) {
  return graph.nodes
    .filter(node => node.type === 'PublicPage' && typeof node.attributes.review_by === 'string' && isOverdue(node.attributes, asOf))
    .map(node => ({
      code: 'DESCRIBES_REVIEW_OVERDUE',
      message: `${node.label} was due for review by ${node.attributes.review_by}`,
      evidence: [{ path: node.attributes.source.replace(/\.md$/, '.describes.json'), line: 1 }],
    }));
}

function printWarning(item, stdout) {
  const first = item.evidence[0];
  const location = first ? ` (${singleLine(first.path)}:${first.line})` : '';
  stdout.write(`WARNING ${item.code} ${singleLine(item.message)}${location}\n`);
}

// `asOf` is `{ date, text }` from parseAsOf; without it (unit tests of the log format) no review section prints.
function printGraph(graph, stdout, githubActions, asOf = null) {
  stdout.write(`Knowledge graph: ${graph.nodes.length} nodes, ${graph.edges.length} edges, ${graph.diagnostics.length} warnings\n`);
  for (const item of graph.coverage) {
    stdout.write(`${item.family}: ${item.records} records, ${item.files.length} files, ${item.complete ? 'complete' : 'incomplete'}\n`);
  }
  const complete = graph.coverage.filter(item => item.complete).length;
  stdout.write(`Completeness: ${complete}/${graph.coverage.length} families complete\n`);
  for (const item of graph.diagnostics) printWarning(item, stdout);
  const overdue = asOf ? overdueReviews(graph, asOf.date) : [];
  if (asOf) {
    stdout.write(`Describes reviews as of ${asOf.text}: ${overdue.length} overdue\n`);
    for (const item of overdue) printWarning(item, stdout);
  }
  if (githubActions) {
    for (const line of groupedAnnotations([...graph.diagnostics, ...overdue])) stdout.write(`${line}\n`);
  }
}

const USAGE = [
  'Usage: node scripts/kg-build.js <build|check> [--as-of YYYY-MM-DD]',
  '       node scripts/kg-build.js impact [--json] [--stdin [-z]] [--] <target>...',
  '       node scripts/kg-build.js adrs [--json]',
].join('\n');

// `<build|check>` with at most one `--as-of YYYY-MM-DD`. Returns the as-of date, or null for any other invocation.
function parseGraphArgs(argv) {
  if (!Array.isArray(argv) || !['build', 'check'].includes(argv[0])) return null;
  if (argv.length === 1) return parseAsOf(undefined);
  if (argv.length === 3 && argv[1] === '--as-of') return parseAsOf(argv[2]);
  return null;
}

// `impact [--json] [--stdin [-z]] [--] <target>...`. Targets come from the arguments or from stdin, never both; `-z`
// only with `--stdin`. After `--`, every argument is a target (a path may start with `-`). Null for anything else.
function parseImpactArgs(args) {
  const options = { json: false, stdin: false, nul: false, targets: [] };
  let positional = false;
  for (const arg of args) {
    if (!positional && arg === '--') positional = true;
    else if (!positional && ['--json', '--stdin', '-z'].includes(arg)) {
      const key = { '--json': 'json', '--stdin': 'stdin', '-z': 'nul' }[arg];
      if (options[key]) return null;
      options[key] = true;
    } else if (!positional && arg.startsWith('-')) return null;
    else options.targets.push(arg);
  }
  if (options.nul && !options.stdin) return null;
  if (options.stdin && options.targets.length) return null;
  return options;
}

function usageError(stderr, reason) {
  stderr.write(`${USAGE}\n`);
  if (reason) stderr.write(`kg impact: ${singleLine(reason).replace(/[\u0000-\u001f\u007f]/g, ch => `\\x${ch.charCodeAt(0).toString(16).padStart(2, '0')}`)}\n`);
  return 2;
}

// Sprint 151 B1: one in-memory graph build, no writes. Exit 2 for a refused invocation or target, before any build.
function runImpact(args, { rootDir, stdout, stderr, collect, readStdin }) {
  const options = parseImpactArgs(args);
  if (!options) return usageError(stderr);
  let targets = options.targets;
  if (options.stdin) {
    let text;
    try {
      text = readStdin();
    } catch (cause) {
      stderr.write(`Knowledge graph failed: ${formatOperationalError(kgError('KG_IMPACT_STDIN_FAILED', { type: fsType(cause) }))}\n`);
      return 1;
    }
    targets = splitStdin(String(text), options.nul);
  }
  try {
    parseTargets(targets);
  } catch (error) {
    if (error instanceof TargetError) return usageError(stderr, error.message);
    throw error;
  }
  try {
    const inputs = collect(rootDir);
    const result = impactOf(buildGraph(inputs), targets, { tracked: inputs.tracked, sources: inputs.paths });
    stdout.write(options.json ? `${JSON.stringify(result, null, 2)}\n` : renderImpact(result));
    return 0;
  } catch (error) {
    stderr.write(`Knowledge graph failed: ${formatOperationalError(error)}\n`);
    return 1;
  }
}

// Sprint 151 B6: ADR numbers from tracked filenames only; no graph build. `listTracked` is injectable for tests.
function runAdrs(args, { rootDir, stdout, stderr, listTracked }) {
  if (!(args.length === 0 || (args.length === 1 && args[0] === '--json'))) {
    stderr.write(`${USAGE}\n`);
    return 2;
  }
  try {
    const report = adrReport(listTracked(rootDir));
    stdout.write(args.length ? `${JSON.stringify(report, null, 2)}\n` : renderAdrReport(report));
    return 0;
  } catch (error) {
    stderr.write(`Knowledge graph failed: ${formatOperationalError(error)}\n`);
    return 1;
  }
}

// `env`, `collect`, `readStdin` and `listTracked` are injectable so tests can run the CLI in-process (Sprint 151 H2).
function main(argv, {
  rootDir = path.resolve(__dirname, '..', '..'),
  stdout = process.stdout,
  stderr = process.stderr,
  env = process.env,
  collect = collectInputs,
  readStdin = () => fs.readFileSync(0, 'utf8'),
  listTracked = trackedSources,
} = {}) {
  if (Array.isArray(argv) && argv[0] === 'adrs') return runAdrs(argv.slice(1), { rootDir, stdout, stderr, listTracked });
  if (Array.isArray(argv) && argv[0] === 'impact') return runImpact(argv.slice(1), { rootDir, stdout, stderr, collect, readStdin });
  const asOf = parseGraphArgs(argv);
  if (!asOf) {
    stderr.write(`${USAGE}\n`);
    return 2;
  }
  try {
    const graph = buildGraph(collect(rootDir));
    if (argv[0] === 'build') writeGraph(rootDir, graph);
    printGraph(graph, stdout, env.GITHUB_ACTIONS === 'true', asOf);
    if (argv[0] === 'build') stdout.write(`Wrote ${GRAPH_PATH}\n`);
    return 0;
  } catch (error) {
    stderr.write(`Knowledge graph failed: ${formatOperationalError(error)}\n`);
    return 1;
  }
}

module.exports = {
  ANNOTATION_CAP, USAGE, escapeData, escapeProperty, formatAnnotation, groupedAnnotations, main, overdueReviews, printGraph,
};
