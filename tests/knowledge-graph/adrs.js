'use strict';

// Sprint 151 B6: the ADR number report. It reads tracked `docs/adr/ADR-*.md` filenames, never the graph's ADR nodes:
// the graph drops duplicate-numbered ADRs from its nodes, which would make an occupied number look free. Every tracked
// number counts as occupied; allocation stays with the maintainer.

const { listAdrFiles } = require('../../scripts/lib/adr-files');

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

// `tracked` is the full `git ls-files` list. Pure.
function adrReport(tracked) {
  const byNumber = new Map();
  const unnumbered = [];
  for (const file of listAdrFiles('.', { paths: tracked })) {
    const match = /^ADR-(\d+)(?=[-.])/.exec(file);
    if (!match) {
      unnumbered.push(`docs/adr/${file}`);
      continue;
    }
    const number = Number(match[1]);
    if (!byNumber.has(number)) byNumber.set(number, []);
    byNumber.get(number).push(`docs/adr/${file}`);
  }
  const numbers = [...byNumber.keys()].sort((a, b) => a - b);
  const highest = numbers.length ? numbers[numbers.length - 1] : null;
  const gaps = [];
  for (let number = 1; highest !== null && number < highest; number += 1) {
    if (!byNumber.has(number)) gaps.push(number);
  }
  const duplicates = numbers.filter(number => byNumber.get(number).length > 1)
    .map(number => ({ number, files: [...byNumber.get(number)].sort() }));
  return { numbers, highest, gaps, duplicates, unnumbered: unnumbered.sort(), caveat: CAVEAT };
}

function oneLine(value) {
  return String(value).replace(/[\u0000-\u001f\u007f]/g, ch => `\\x${ch.charCodeAt(0).toString(16).padStart(2, '0')}`);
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
  lines.push(report.caveat);
  return `${lines.join('\n')}\n`;
}

module.exports = { CAVEAT, adrReport, renderAdrReport };
