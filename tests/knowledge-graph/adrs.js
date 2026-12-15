'use strict';

const { oneLine } = require('./errors');

// Sprint 151 B6: the ADR number report. It reads tracked `docs/adr/ADR-*.md` filenames, never the graph's ADR nodes:
// the graph drops duplicate-numbered ADRs from its nodes, which would make an occupied number look free. Every tracked
// number counts as occupied; allocation stays with the maintainer.

const { listAdrFiles } = require('../../scripts/lib/adr-files');
const { ADR_LIFECYCLE, adrFileNumber, normalizeAdrStatus, readAdrHeaderStatus, resolveSuccessors } = require('./adr-status');

const CAVEAT = 'Only this checkout is visible: a number free here may already be taken on an open branch. ' +
  'The maintainer allocates ADR numbers.';

function pad(number) {
  return String(number).padStart(3, '0');
}

function ranges(numbers) {
  const parts = [];
  for (let i = 0; i < numbers.length; i += 1) {
    let j = i;
    while (j + 1 < numbers.length && numbers[j + 1] === numbers[j] + 1) j += 1;
    parts.push(i === j ? pad(numbers[i]) : `${pad(numbers[i])}–${pad(numbers[j])}`);
    i = j;
  }
  return parts;
}

// Sprint 154: one record per tracked ADR file whose text was supplied, still per FILE so a duplicate number stays visible.
// `texts` maps a repository path to its text; `statuses` is the ontology's ADR status vocabulary. A successor is
// resolved only against a tracked number that has exactly one file. A file with no number has `number: null`: `kg check`
// validates its header and the landing index publishes it, so it is reported too.
function adrRecords(byNumber, unnumbered, texts, statuses) {
  const records = [];
  const countOf = number => (byNumber.get(number) || []).length;
  const files = unnumbered.map(file => [null, file]);
  for (const [number, group] of byNumber) for (const file of group) files.push([number, file]);
  for (const [number, file] of files) {
    if (!texts.has(file)) continue;
    const header = readAdrHeaderStatus(texts.get(file));
    const status = normalizeAdrStatus(header.raw, statuses);
    records.push({
      path: file, number, line: header.line, status: status.base, statusRaw: header.raw, statusDetail: status.detail,
      statusPartial: status.partial,
      statusSuccessors: resolveSuccessors(status.successors, number, countOf),
    });
  }
  return records.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}

// `tracked` is the full `git ls-files` list. `source` ({ readText, statuses }) adds `records`: `readText(repoPath)` returns an
// ADR file's text, or null when the file is not on disk (it is then skipped). Without `source` the report is the
// number report alone.
function adrReport(tracked, source = null) {
  const byNumber = new Map();
  const unnumbered = [];
  const texts = new Map();
  for (const file of listAdrFiles('.', { paths: tracked })) {
    const number = adrFileNumber(file);
    const repoPath = `docs/adr/${file}`;
    if (number === null) unnumbered.push(repoPath);
    else {
      if (!byNumber.has(number)) byNumber.set(number, []);
      byNumber.get(number).push(repoPath);
    }
    const text = source ? source.readText(repoPath) : null;
    if (text !== null && text !== undefined) texts.set(repoPath, text);
  }
  const numbers = [...byNumber.keys()].sort((a, b) => a - b);
  const highest = numbers.length ? numbers[numbers.length - 1] : null;
  const gaps = [];
  for (let number = 1; highest !== null && number < highest; number += 1) {
    if (!byNumber.has(number)) gaps.push(number);
  }
  const duplicates = numbers.filter(number => byNumber.get(number).length > 1)
    .map(number => ({ number, files: [...byNumber.get(number)].sort() }));
  const report = { numbers, highest, gaps, duplicates, unnumbered: unnumbered.sort(), caveat: CAVEAT };
  if (source) report.records = adrRecords(byNumber, unnumbered, texts, source.statuses || ADR_LIFECYCLE);
  return report;
}

function renderAdrReport(report) {
  const lines = [
    `ADR numbers in use: ${report.numbers.length}${report.numbers.length ? ` (${ranges(report.numbers).join(', ')})` : ''}`,
    `Highest: ${report.highest === null ? 'none' : pad(report.highest)}`,
    `Gaps: ${report.gaps.length ? report.gaps.map(pad).join(', ') : 'none'}`,
  ];
  if (!report.duplicates.length) lines.push('Duplicates: none');
  else {
    lines.push(`Duplicates: ${report.duplicates.length}`);
    for (const item of report.duplicates) lines.push(`  ADR-${pad(item.number)}: ${item.files.map(oneLine).join(', ')}`);
  }
  if (report.unnumbered.length) lines.push(`Unnumbered ADR files: ${report.unnumbered.map(oneLine).join(', ')}`);
  if (report.records) {
    const counts = new Map();
    for (const record of report.records) counts.set(record.status, (counts.get(record.status) || 0) + 1);
    const parts = [...ADR_LIFECYCLE, 'unknown'].filter(status => counts.has(status)).map(status => `${status} ${counts.get(status)}`);
    lines.push(`Statuses: ${parts.length ? parts.join(', ') : 'none'}`);
  }
  lines.push(report.caveat);
  return `${lines.join('\n')}\n`;
}

module.exports = { CAVEAT, adrReport, renderAdrReport };
