'use strict';

const fs = require('fs');
const path = require('path');
const { isOverdue, parseAsOf } = require('../../scripts/lib/describes');
const { buildGraph, collectInputs } = require('./build');
const { adrReport, renderAdrReport } = require('./adrs');
const { demoReport, renderDemoReport } = require('./demos');
const { formatOperationalError, fsType, kgError, oneLine } = require('./errors');
const { TargetError, impactOf, parseTargets, renderImpact, splitStdin } = require('./impact');
const { GRAPH_PATH, readSource, trackedSources, writeGraph } = require('./io');
const { adrStatusVocabulary } = require('./adr-status');
const { readFirstParentLog, statusLeads } = require('./status-merge');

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

// Sprint 152 B8 (AC7): ADR link files past review_by, the same rule as describes sidecars, outside graph.json.
function overdueLinkFiles(graph, asOf) {
  return graph.nodes
    .filter(node => node.type === 'ADR' && node.attributes.realizes && isOverdue(node.attributes.realizes, asOf))
    .map(node => ({
      code: 'ADR_REALIZES_REVIEW_OVERDUE',
      message: `ADR-${node.attributes.number}'s link file was due for review by ${node.attributes.realizes.review_by}`,
      evidence: [{ path: node.attributes.realizes.source, line: 1 }],
    }));
}

// Sprint 154 (D1): the only findings that make `kg check` exit 1. Every other diagnostic stays advisory.
const BLOCKING_CODES = Object.freeze(['ADR_STATUS_HEADER_MISSING', 'ADR_STATUS_UNKNOWN']);

// One stderr line per blocking finding (and, under GitHub Actions, one `::error` annotation). Returns the count.
function reportBlocking(diagnostics, stdout, stderr, githubActions) {
  const found = diagnostics.filter(item => BLOCKING_CODES.includes(item.code));
  for (const item of found) {
    // Both blocking codes come from `adrHeaderDiagnostic`, which always carries exactly one located evidence.
    const [first] = item.evidence;
    stderr.write(`Knowledge graph check failed: ${item.code} ${singleLine(first.path)}:${first.line}\n`);
    if (githubActions) {
      stdout.write(`::error file=${escapeProperty(first.path)},line=${first.line}::${escapeData(`${item.code} ${item.message}`)}\n`);
    }
  }
  return found.length;
}

function printWarning(item, stdout) {
  const first = item.evidence[0];
  const location = first ? ` (${singleLine(first.path)}:${first.line})` : '';
  stdout.write(`WARNING ${item.code} ${singleLine(item.message)}${location}\n`);
}

// Sprint 152 B6: ADR status leads for `kg check` only, read from HEAD's first-parent history. Returns `{ gap, leads }`.
// The ADR texts are the ones the graph build already read through its contained reader (`inputs.files`), so no second
// read of the working tree; an ADR with no text simply has no sprint numbers.
function adrStatusLeads(graph, files, rootDir, asOf, readHistory = readFirstParentLog) {
  const history = readHistory(rootDir);
  if (history.gap) return { gap: history.gap, leads: [] };
  return statusLeads(graph, new Map(files.map(file => [file.path, file.text])), history, asOf.date);
}

// `asOf` is `{ date, text }` from parseAsOf; without it (unit tests of the log format) no review section prints.
// `status` is adrStatusLeads' result, for `kg check`; without it no status-lead section prints.
function printGraph(graph, stdout, githubActions, asOf = null, status = null) {
  stdout.write(`Knowledge graph: ${graph.nodes.length} nodes, ${graph.edges.length} edges, ${graph.diagnostics.length} warnings\n`);
  for (const item of graph.coverage) {
    stdout.write(`${item.family}: ${item.records} records, ${item.files.length} files, ${item.complete ? 'complete' : 'incomplete'}\n`);
  }
  const complete = graph.coverage.filter(item => item.complete).length;
  stdout.write(`Completeness: ${complete}/${graph.coverage.length} families complete\n`);
  for (const item of graph.diagnostics) printWarning(item, stdout);
  const overdue = asOf ? overdueReviews(graph, asOf.date) : [];
  const overdueLinks = asOf ? overdueLinkFiles(graph, asOf.date) : [];
  if (asOf) {
    stdout.write(`Describes reviews as of ${asOf.text}: ${overdue.length} overdue\n`);
    for (const item of overdue) printWarning(item, stdout);
    stdout.write(`ADR link file reviews as of ${asOf.text}: ${overdueLinks.length} overdue\n`);
    for (const item of overdueLinks) printWarning(item, stdout);
  }
  const leads = status && asOf ? status.leads : [];
  if (status && asOf) {
    if (status.gap) stdout.write(`ADR status leads as of ${asOf.text}: coverage gap, ${status.gap}\n`);
    else stdout.write(`ADR status leads as of ${asOf.text}: ${leads.length} lead${leads.length === 1 ? '' : 's'}\n`);
    for (const item of leads) printWarning(item, stdout);
  }
  if (githubActions) {
    for (const line of groupedAnnotations([...graph.diagnostics, ...overdue, ...overdueLinks, ...leads])) stdout.write(`${line}\n`);
  }
}

const USAGE = [
  'Usage: node scripts/kg-build.js build [--as-of YYYY-MM-DD]',
  '       node scripts/kg-build.js check [--as-of YYYY-MM-DD] [--verbose]',
  '       node scripts/kg-build.js impact [--json] [--stdin [-z]] [--] <target>...',
  '       node scripts/kg-build.js adrs [--json]',
  '       node scripts/kg-build.js demos [--json]',
].join('\n');

// `<build|check>` with at most one `--as-of YYYY-MM-DD`; `check` also takes `--verbose` once, in either order (Sprint
// 152 B4). Returns `{ asOf, verbose }`, or null for any other invocation.
function parseGraphArgs(argv) {
  if (!Array.isArray(argv) || !['build', 'check'].includes(argv[0])) return null;
  let asOfText;
  let verbose = false;
  for (let index = 1; index < argv.length; index += 1) {
    if (argv[index] === '--verbose' && argv[0] === 'check' && !verbose) verbose = true;
    else if (argv[index] === '--as-of' && asOfText === undefined && index + 1 < argv.length) asOfText = argv[++index];
    else return null;
  }
  const asOf = parseAsOf(asOfText);
  return asOf ? { asOf, verbose } : null;
}

// Sprint 152 B4: the symbol scan's coverage notes as a count; under `--verbose`, its cost and each note. Nothing when
// no link file names a symbol and the flag is off, so a tree without symbols prints what it printed before.
function printSymbolScan(scan, stdout, verbose) {
  const notes = scan ? scan.notes : [];
  if (notes.length) {
    stdout.write(`realizes: ${notes.length} coverage note${notes.length === 1 ? '' : 's'} (kg check --verbose lists ${notes.length === 1 ? 'it' : 'them'})\n`);
  }
  if (!verbose) return;
  if (!scan || scan.stats.files === 0) {
    stdout.write('Symbol scan: no link file names a symbol\n');
    return;
  }
  stdout.write(`Symbol scan: ${scan.stats.files} files parsed in ${scan.stats.ms} ms\n`);
  for (const note of notes) stdout.write(`  coverage note: ${note.kind} ${singleLine(note.path)}\n`);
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
  if (reason) stderr.write(`kg impact: ${oneLine(singleLine(reason))}\n`);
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

// Sprint 151 B6: the ADR number report from tracked filenames, plus (Sprint 154) one status record per ADR file, which reads the
// ADR texts and the ontology vocabulary; no graph build. `listTracked` is injectable for tests.
function runAdrs(args, { rootDir, stdout, stderr, listTracked }) {
  if (!(args.length === 0 || (args.length === 1 && args[0] === '--json'))) {
    stderr.write(`${USAGE}\n`);
    return 2;
  }
  try {
    const tracked = listTracked(rootDir);
    // An ADR file the index tracks but the disk lacks has no text, so it gets no record rather than a read error.
    const readText = repoPath => (fs.existsSync(path.join(rootDir, repoPath)) ? readSource(rootDir, repoPath) : null);
    const report = adrReport(tracked, { readText, statuses: adrStatusVocabulary(readSource(rootDir, 'docs/ontology.yaml')) });
    stdout.write(args.length ? `${JSON.stringify(report, null, 2)}\n` : renderAdrReport(report));
    return 0;
  } catch (error) {
    stderr.write(`Knowledge graph failed: ${formatOperationalError(error)}\n`);
    return 1;
  }
}

// Sprint 152 B7: the demo link report, from a built graph.
function runDemos(args, { rootDir, stdout, stderr, collect }) {
  if (!(args.length === 0 || (args.length === 1 && args[0] === '--json'))) {
    stderr.write(`${USAGE}\n`);
    return 2;
  }
  try {
    const report = demoReport(buildGraph(collect(rootDir)));
    stdout.write(args.length ? `${JSON.stringify(report, null, 2)}\n` : renderDemoReport(report));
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
  if (Array.isArray(argv) && argv[0] === 'demos') return runDemos(argv.slice(1), { rootDir, stdout, stderr, collect });
  if (Array.isArray(argv) && argv[0] === 'impact') return runImpact(argv.slice(1), { rootDir, stdout, stderr, collect, readStdin });
  const parsed = parseGraphArgs(argv);
  if (!parsed) {
    stderr.write(`${USAGE}\n`);
    return 2;
  }
  try {
    const inputs = collect(rootDir);
    const graph = buildGraph(inputs);
    if (argv[0] === 'build') writeGraph(rootDir, graph);
    const status = argv[0] === 'check' ? adrStatusLeads(graph, inputs.files, rootDir, parsed.asOf) : null;
    printGraph(graph, stdout, env.GITHUB_ACTIONS === 'true', parsed.asOf, status);
    printSymbolScan(inputs.symbolScan, stdout, parsed.verbose);
    if (argv[0] === 'build') stdout.write(`Wrote ${GRAPH_PATH}\n`);
    if (argv[0] === 'check' && reportBlocking(graph.diagnostics, stdout, stderr, env.GITHUB_ACTIONS === 'true') > 0) return 1;
    return 0;
  } catch (error) {
    stderr.write(`Knowledge graph failed: ${formatOperationalError(error)}\n`);
    return 1;
  }
}

module.exports = {
  ANNOTATION_CAP, BLOCKING_CODES, USAGE, adrStatusLeads, escapeData, escapeProperty, formatAnnotation, groupedAnnotations, main,
  overdueLinkFiles, overdueReviews, parseGraphArgs, printGraph,
};
