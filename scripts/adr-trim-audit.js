#!/usr/bin/env node
/**
 * ADR trim audit (Sprint 149, ADR-107 decision 4).
 *
 * A trimmed decision record must keep every decision and its number. This lists the decision
 * identifiers an ADR had in an earlier commit and no longer has now. ADVISORY: it always exits 0.
 *
 *   node scripts/adr-trim-audit.js --before <sha> <file>
 *
 * The earlier text is read with `git show <sha>:<file>` through an argv array (never a shell string).
 *
 * Identifier keys have the form `<section path> › <identifier>`:
 *   - the section path is the chain of enclosing headings below the H1 title, heading level ignored,
 *     case-folded; a numbered heading contributes its number and a `D<n>` heading contributes `D<n>`,
 *     so rewording such a heading changes no key below it; a "For builders" wrapper is ignored;
 *   - identifiers: `D<n>` headings; `<n>.` / `<n>)` headings (which also record a `§<n>` alias);
 *     numbered list items (including `1. **label**`); inline `§<n>` markers; amendment and
 *     alternative headings by normalised text; the status value as `status › <word>`.
 * Fenced code is ignored. Nested numbered lists that restart under one parent collide on one key;
 * the audit then sees them as a single identifier.
 */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const SEP = ' › ';
const FENCE_RE = /^\s{0,3}(`{3,}|~{3,})/;
const HEADING_RE = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/;
const STATUS_LINE_RE = /^\s*>?\s*\**status\**\s*:\s*\**\s*([A-Za-z]+)/i;
const LIST_ITEM_RE = /^\s*(\d+)[.)]\s+/;
const WRAPPER_TEXT = 'for builders';

function cleanHeading(text) {
  return text
    .replace(/[`*_]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Classify a cleaned heading: { label, key?, alias? }; label is its path contribution (null = ignored). */
function classifyHeading(text) {
  const d = text.match(/^D(\d+)(?=$|[\s—–:.)-])/);
  if (d) return { label: `D${d[1]}`, key: `D${d[1]}` };
  const n = text.match(/^(\d+)[.)](?=\s|$)/);
  if (n) return { label: n[1], key: n[1], alias: `§${n[1]}` };
  const folded = text.toLowerCase();
  if (folded === WRAPPER_TEXT) return { label: null };
  if (/\bamendment\b/.test(folded) || /^alternative\b/.test(folded)) return { label: folded, key: folded };
  return { label: folded };
}

/** The set of identifier keys in an ADR's markdown. */
function extractIdentifiers(md) {
  const keys = new Set();
  const lines = String(md).replace(/\r\n?/g, '\n').split('\n');
  const stack = []; // { level, label }
  let fence = null;
  let statusPending = false;

  const pathLabels = () => stack.map((s) => s.label).filter((l) => l !== null);
  const add = (...parts) => keys.add([...pathLabels(), ...parts].join(SEP));

  for (const line of lines) {
    const fenceMatch = line.match(FENCE_RE);
    if (fence) {
      if (fenceMatch && fenceMatch[1][0] === fence[0] && fenceMatch[1].length >= fence.length) fence = null;
      continue;
    }
    if (fenceMatch) {
      fence = fenceMatch[1];
      continue;
    }

    const h = line.match(HEADING_RE);
    if (h) {
      statusPending = false;
      const level = h[1].length;
      const text = cleanHeading(h[2]);
      while (stack.length && stack[stack.length - 1].level >= level) stack.pop();
      if (level === 1) continue; // the title is not part of any section path
      const info = classifyHeading(text);
      if (info.key !== undefined) add(info.key);
      if (info.alias !== undefined) add(info.alias);
      stack.push({ level, label: info.label });
      if (text.toLowerCase() === 'status') statusPending = true;
      continue;
    }

    if (!line.trim()) continue;

    if (statusPending) {
      statusPending = false;
      const word = line.replace(/[`*_>]/g, ' ').match(/[A-Za-z]+/);
      if (word) keys.add(`status${SEP}${word[0].toLowerCase()}`);
    }
    const status = line.match(STATUS_LINE_RE);
    if (status) keys.add(`status${SEP}${status[1].toLowerCase()}`);

    const item = line.match(LIST_ITEM_RE);
    if (item) add(item[1]);

    for (const marker of line.matchAll(/§\s?(\d+)/g)) add(`§${marker[1]}`);
  }
  return keys;
}

function toKeySet(input) {
  if (input instanceof Set) return input;
  if (Array.isArray(input)) return new Set(input);
  return extractIdentifiers(input);
}

/** Keys present in `before` and absent from `after`, sorted. Each argument: markdown, Set or array of keys. */
function diffIdentifiers(before, after) {
  const afterKeys = toKeySet(after);
  return [...toKeySet(before)].filter((k) => !afterKeys.has(k)).sort();
}

const REVISION_RE = /^[0-9A-Za-z][0-9A-Za-z._/~^@{}-]*$/;

/** The file's text at `sha`, via `git show` with an argv array. Throws if git fails. */
function readBefore(sha, file, exec = execFileSync) {
  return exec('git', ['show', `${sha}:${file}`], {
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'ignore'],
  });
}

function main(argv) {
  const usage = 'usage: node scripts/adr-trim-audit.js --before <sha> <file>';
  const i = argv.indexOf('--before');
  const rest = argv.filter((_, idx) => idx !== i && idx !== i + 1);
  if (i < 0 || !argv[i + 1] || rest.length !== 1) {
    console.log(usage);
    return;
  }
  const sha = argv[i + 1];
  const file = rest[0].replace(/\\/g, '/');
  if (!REVISION_RE.test(sha) || file.startsWith('-')) {
    console.log(`adr-trim-audit: invalid revision or file argument\n${usage}`);
    return;
  }

  let before;
  try {
    before = readBefore(sha, file);
  } catch {
    console.log(`adr-trim-audit: cannot read ${sha}:${file} (git show failed); nothing audited`);
    return;
  }
  let after;
  try {
    after = fs.readFileSync(path.resolve(process.cwd(), file), 'utf8');
  } catch {
    console.log(`adr-trim-audit: cannot read ${file} in the working tree; nothing audited`);
    return;
  }

  const missing = diffIdentifiers(before, after);
  for (const key of missing) console.log(`missing: ${key}`);
  console.log(
    missing.length === 0
      ? `adr-trim-audit: none missing from ${file} compared with ${sha}`
      : `adr-trim-audit: ${missing.length} identifier(s) missing from ${file} compared with ${sha}`,
  );
}

if (require.main === module) {
  main(process.argv.slice(2));
}

module.exports = { extractIdentifiers, diffIdentifiers, readBefore, classifyHeading, main };
