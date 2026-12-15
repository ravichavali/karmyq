'use strict';

// Sprint 154 (ADR status taxonomy): the one ADR status vocabulary and normalizer. The graph builder, the `kg adrs`
// report and the landing docs generator all read status through this module. It declares no top-level dependency:
// the generator requires it without a YAML dependency of its own, and `adrStatusVocabulary` loads `yaml` lazily.

const ADR_LIFECYCLE = Object.freeze(['proposed', 'accepted', 'implemented', 'superseded', 'deprecated']);

const STATUS_LABEL = /^\s*\*\*Status:?\*\*\s*:?\s*/i;
const SECTION_HEADING = /^##\s+/;
// The one presentation prefix accepted before the lifecycle word: U+2705 (white heavy check mark), optionally with the
// emoji variation selector. Any other leading character that is not a letter makes the status unknown.
const CHECK_MARK_PREFIX = /^\u2705\uFE0F?\s*/u;
const DECORATIVE_SYMBOLS = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/gu;
// The partial marker: after leading separators and one opening parenthesis, the whole word `partial` or `partially`,
// unless the next word says the status itself was revised (`partially amended by ADR-102`).
const PARTIAL_DETAIL = /^[\s\u2014\u2013\-:,;]*\(?\s*partial(?:ly)?\b(?!\s+(?:amended|superseded|replaced|revised)\b)/i;

const splitLines = text => String(text).replace(/\r\n?/g, '\n').split('\n');

// The header is every line before the first `## ` heading. `line` is 1-based, and 1 when no status is declared.
function readAdrHeaderStatus(text) {
  const lines = splitLines(text);
  const sectionIndex = lines.findIndex(line => SECTION_HEADING.test(line));
  const header = sectionIndex < 0 ? lines : lines.slice(0, sectionIndex);
  const index = header.findIndex(line => STATUS_LABEL.test(line));
  if (index < 0) return { declared: false, raw: '', line: 1 };
  return { declared: true, raw: lines[index].replace(STATUS_LABEL, '').trim(), line: index + 1 };
}

// The one key an ADR number is looked up by: its three-digit zero-padded form, whatever zeros the text wrote.
function adrNumberKey(number) {
  return String(Number(number)).padStart(3, '0');
}

function successorNumbers(detail) {
  let rest = detail || '';
  for (let previous = null; previous !== rest;) {
    previous = rest;
    rest = rest.replace(/\([^()]*\)/g, ' ');
  }
  const found = [];
  for (const match of rest.matchAll(/\bADR-(\d+)\b/gi)) {
    const number = adrNumberKey(match[1]);
    if (!found.includes(number)) found.push(number);
  }
  return found;
}

// The status pattern depends only on the vocabulary, so it is compiled once per vocabulary.
const statusPatterns = new Map();
function statusPattern(statuses) {
  const key = statuses.join('|');
  let pattern = statusPatterns.get(key);
  if (!pattern) {
    const words = [...statuses];
    if (statuses.includes('implemented')) words.push('partially\\s+implemented');
    pattern = new RegExp(`^(${words.join('|')})\\b(.*)$`, 'i');
    statusPatterns.set(key, pattern);
  }
  return pattern;
}

// The status label an index entry starts with, as written (`Partially implemented` included), or null when it does not
// start with a status of `statuses`. Any leading characters that are not letters are skipped here (the normalizer is
// stricter: it strips only the decorative ✅ and treats any other leading non-letter as unknown). Only the index
// entry's display `status` uses this; the index mismatch check compares the normalizer's `base`.
function leadingStatusLabel(raw, statuses = ADR_LIFECYCLE) {
  const match = statusPattern(statuses).exec(String(raw).replace(/^[^A-Za-z]+/, ''));
  return match ? match[1] : null;
}

function normalizeAdrStatus(raw, statuses = ADR_LIFECYCLE) {
  const text = String(raw);
  const result = (base, detail, partial = false, successors = []) => ({ base, detail, raw: text, partial, successors });
  let cleaned = text.replace(/[*_~`]/g, '').replace(/\s+/g, ' ').trim().replace(CHECK_MARK_PREFIX, '');
  const firstIsLetter = /^[A-Za-z]/.test(cleaned);
  cleaned = cleaned.replace(DECORATIVE_SYMBOLS, '').replace(/\s+/g, ' ').trim();
  if (!firstIsLetter) return result('unknown', cleaned || null);
  const match = statusPattern(statuses).exec(cleaned);
  if (!match) return result('unknown', cleaned || null);
  const label = match[1].toLowerCase().replace(/\s+/g, ' ');
  const legacyPartial = label === 'partially implemented';
  const base = legacyPartial ? 'implemented' : label;
  const detail = match[2].replace(/^[\s:\u2014\u2013-]+/, '').trim() || null;
  const partial = base === 'implemented' && (legacyPartial || (detail !== null && PARTIAL_DETAIL.test(detail)));
  return result(base, detail, partial, base === 'superseded' ? successorNumbers(detail) : []);
}

// The one successor rule (graph nodes and edges, `kg adrs` records, landing index entries): a successor number is kept
// only when exactly one tracked ADR file carries it and it is not the ADR's own number; order is kept. `successors` are
// the normalizer's zero-padded numbers, `ownNumber` a number, `countOf(number)` the number of tracked files carrying it.
function resolveSuccessors(successors, ownNumber, countOf) {
  return successors.filter(successor => Number(successor) !== Number(ownNumber) && countOf(Number(successor)) === 1);
}

// The number of an `ADR-NNN-…` or `ADR-NNN.md` file name (a path's base name), or null for an unnumbered file.
function adrFileNumber(file) {
  const match = /^ADR-(\d+)(?=[-.])/.exec(file);
  return match ? Number(match[1]) : null;
}

// The public status legend: one row per vocabulary status, parsed from the `## Status Lifecycle` table of the ADR index
// text. `label` is the bold-stripped status cell, `meaning` the second cell verbatim. A vocabulary status without exactly
// one row, or a row naming a status outside the vocabulary, throws: a broken legend must fail the build, not render.
function adrStatusLegend(readmeText, statuses = ADR_LIFECYCLE) {
  const lines = splitLines(readmeText);
  const start = lines.findIndex(line => /^##\s+Status Lifecycle\s*$/.test(line));
  if (start < 0) throw new Error('ADR index has no "## Status Lifecycle" section');
  const rows = [];
  for (const line of lines.slice(start + 1)) {
    if (SECTION_HEADING.test(line)) break;
    const cells = /^\|(.+)\|\s*$/.exec(line.trim());
    if (!cells) continue;
    const [first, ...rest] = cells[1].split('|').map(cell => cell.trim());
    const label = first.replace(/\*\*/g, '').trim();
    if (!label || /^status$/i.test(label) || /^[-: ]+$/.test(label) || rest.length === 0) continue;
    rows.push({ status: label.toLowerCase(), label, meaning: rest.join('|').trim() });
  }
  for (const row of rows) {
    if (!statuses.includes(row.status)) throw new Error(`Status Lifecycle row "${row.label}": ${row.status} is not in the vocabulary`);
  }
  return statuses.map(status => {
    const found = rows.filter(row => row.status === status);
    if (found.length !== 1) throw new Error(`Status Lifecycle must have exactly one row for ${status}, found ${found.length}`);
    return found[0];
  });
}

// The validated `vocabularies.adrStatuses` of docs/ontology.yaml text. `yaml` is required here, not at load.
function adrStatusVocabulary(yamlText) {
  const { parseDocument } = require('yaml');
  let document;
  try {
    document = parseDocument(String(yamlText), { uniqueKeys: true });
  } catch {
    throw new Error('Invalid ontology YAML (YAML_PARSE_FAILED)');
  }
  const issue = [...document.errors, ...document.warnings][0];
  if (issue) throw new Error(`Invalid ontology YAML (${issue.code || 'YAML_PARSE_FAILED'})`);
  const data = document.toJS();
  const statuses = data && data.vocabularies && data.vocabularies.adrStatuses;
  if (!Array.isArray(statuses) || statuses.length === 0) throw new Error('vocabularies.adrStatuses must be a non-empty array');
  if (new Set(statuses).size !== statuses.length) throw new Error('vocabularies.adrStatuses entries must be unique');
  if (statuses.some(entry => !ADR_LIFECYCLE.includes(entry))) throw new Error('vocabularies.adrStatuses contains an unknown vocabulary entry');
  return statuses;
}

module.exports = {
  ADR_LIFECYCLE, adrFileNumber, adrNumberKey, adrStatusLegend, adrStatusVocabulary, leadingStatusLabel, normalizeAdrStatus,
  readAdrHeaderStatus, resolveSuccessors,
};
