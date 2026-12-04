#!/usr/bin/env node
/**
 * Readability check (warn-only) for decision records, concept pages and guides.
 *
 * Flags sentences over 25 words and acronyms that are not spelled out at first use.
 * Maintainer decisions D10/D11 (Sprint 149, 2026-12-03): the sentence limit is 25 words and
 * the acronym allowlist is exactly ALLOWED_ACRONYMS, plus the emphasis and filename rules.
 *
 * ADVISORY ONLY: the CLI always exits 0. Usage:
 *   node scripts/readability-check.js [path ...]
 * With no paths it checks the files changed since the merge base with origin/master.
 *
 * What is checked (extractCheckedText):
 *   docs/adr/*       only the body of the "## In plain words" section
 *   docs/concepts/*  the whole file minus code, tables and link targets
 *   docs/guides/*    the same
 * Every other path is skipped.
 */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { createFenceTracker } = require('./lib/markdown-fences');

const MAX_SENTENCE_WORDS = 25;
const ALLOWED_ACRONYMS = new Set(['OK', 'US', 'UK', 'PDF', 'FAQ', 'ASAP', 'ID', 'TBD', 'RSVP', 'ADR']);

const ADR_RE = /^docs\/adr\/[^/]+\.md$/;
const PROSE_RE = /^docs\/(?:concepts|guides)\/.+\.md$/;
const HEADING_RE = /^\s{0,3}#{1,6}(?:\s|$)/;
const LIST_RE = /^\s*(?:[-*+]|\d+[.)])\s+/;
const RULE_RE = /^\s*([-*_])\1{2,}\s*$/;

function normaliseText(text) {
  return String(text).replace(/\r\n?/g, '\n');
}

function normalisePath(file) {
  return String(file).replace(/\\/g, '/').replace(/^\.\//, '');
}

function isCheckedPath(file) {
  const p = normalisePath(file);
  return ADR_RE.test(p) || PROSE_RE.test(p);
}

/** Drop link targets and bare URLs so they never count as words or acronyms. */
function stripLinkTargets(line) {
  return line
    .replace(/\]\([^)]*\)/g, ']')
    .replace(/<https?:\/\/[^>]*>/g, ' ')
    .replace(/https?:\/\/\S+/g, ' ');
}

/** Sentences longer than `max` words. Finding: { line, words, text }. */
function findLongSentences(text, max = MAX_SENTENCE_WORDS) {
  const lines = normaliseText(text).split('\n');
  const findings = [];
  const fenceStep = createFenceTracker();
  let current = [];

  const flush = () => {
    if (current.length > max) {
      findings.push({
        line: current[0].line,
        words: current.length,
        text: current.map((w) => w.word).join(' '),
      });
    }
    current = [];
  };

  lines.forEach((raw, idx) => {
    const fenceState = fenceStep(raw);
    if (fenceState) {
      if (fenceState === 'open') flush();
      return;
    }
    if (!raw.trim() || HEADING_RE.test(raw) || /^\s*\|/.test(raw) || RULE_RE.test(raw)) {
      flush();
      return;
    }
    let line = raw;
    if (LIST_RE.test(line)) {
      flush();
      line = line.replace(LIST_RE, '');
    }
    line = stripLinkTargets(line.replace(/^\s*>\s?/, ''));
    for (const token of line.split(/\s+/)) {
      if (!token || !/[A-Za-z0-9]/.test(token)) continue;
      current.push({ line: idx + 1, word: token });
      if (/[.?!]["')\]*_]*$/.test(token)) flush();
    }
  });
  flush();
  return findings;
}

/** Blank fenced code and inline code, drop link targets; keeps the line count. */
function stripCode(text) {
  const lines = normaliseText(text).split('\n');
  const fenceStep = createFenceTracker();
  return lines.map((raw) => {
    if (fenceStep(raw)) return '';
    return stripLinkTargets(raw.replace(/`[^`]*`/g, ' '));
  });
}

const ACRONYM_RE = /(?<![A-Za-z0-9_/\\.@#])[A-Z]{2,}[A-Z0-9]*(?![A-Za-z0-9_])/g;

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** True when a standalone lowercase form of the acronym appears (not part of a file name or path). */
function hasStandaloneLowercase(lines, acronym) {
  const re = new RegExp('(?<![\\w/\\\\.\\-])' + escapeRegExp(acronym.toLowerCase()) + '(?![\\w/\\\\\\-]|\\.\\w)');
  return lines.some((l) => re.test(l));
}

/**
 * Acronyms that are neither allowlisted nor explained at their first use.
 * Finding: { line, acronym }, one per acronym.
 */
function findUnexplainedAcronyms(text) {
  const lines = stripCode(text);
  const seen = new Set();
  const findings = [];

  lines.forEach((line, idx) => {
    ACRONYM_RE.lastIndex = 0;
    let m;
    while ((m = ACRONYM_RE.exec(line)) !== null) {
      const acronym = m[0];
      const before = line.slice(0, m.index);
      const after = line.slice(m.index + acronym.length);

      if (/^-\d/.test(after)) continue; // identifier such as ADR-083 or BUG-114
      if (/^\.[A-Za-z0-9]/.test(after)) continue; // file name such as CLAUDE.md
      if (ALLOWED_ACRONYMS.has(acronym)) continue;
      if (seen.has(acronym)) continue;
      seen.add(acronym);

      const definedBefore = /[A-Za-z0-9)]\s+\($/.test(before) && /^\)/.test(after);
      const definedAfter = /^\s*\(([^()]*[a-z]{3,}[^()]*)\)/.test(after);
      if (definedBefore || definedAfter) continue;
      if (hasStandaloneLowercase(lines, acronym)) continue; // emphasis, e.g. NOT beside not

      findings.push({ line: idx + 1, acronym });
    }
  });
  return findings;
}

/**
 * The text to check, with the same line count as the input (removed lines become blank), or null
 * when the path is not checked.
 */
function extractCheckedText(file, md) {
  const p = normalisePath(file);
  const isAdr = ADR_RE.test(p);
  if (!isAdr && !PROSE_RE.test(p)) return null;

  const lines = normaliseText(md).split('\n');
  const cleaned = stripCode(md).map((l, i) => (/^\s*\|/.test(lines[i]) ? '' : l));

  if (isAdr) {
    let start = -1;
    let end = lines.length;
    const fenceStep = createFenceTracker();
    for (let i = 0; i < lines.length; i++) {
      if (fenceStep(lines[i])) continue;
      if (start < 0) {
        if (/^##\s+in plain words\s*#*\s*$/i.test(lines[i])) start = i;
      } else if (/^#{1,2}\s/.test(lines[i])) {
        end = i;
        break;
      }
    }
    return cleaned.map((l, i) => (start >= 0 && i > start && i < end ? l : '')).join('\n');
  }

  // Concepts and guides: drop a leading front-matter block as well.
  if (lines[0] === '---') {
    const close = lines.indexOf('---', 1);
    if (close > 0) for (let i = 0; i <= close; i++) cleaned[i] = '';
  }
  return cleaned.join('\n');
}

/** All findings for one file: [{ file, line, message }] ordered by line. */
function checkFile(file, md) {
  const text = extractCheckedText(file, md);
  if (text === null) return [];
  const out = [];
  for (const f of findLongSentences(text, MAX_SENTENCE_WORDS)) {
    out.push({ file, line: f.line, message: `sentence has ${f.words} words (limit ${MAX_SENTENCE_WORDS})` });
  }
  for (const f of findUnexplainedAcronyms(text)) {
    out.push({ file, line: f.line, message: `acronym "${f.acronym}" is not spelled out at first use` });
  }
  return out.sort((a, b) => a.line - b.line);
}

const defaultRun = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });

/** Files changed since the merge base with origin/master, restricted to the checked paths. */
function listChangedFiles(run = defaultRun) {
  const base = run('git', ['merge-base', 'HEAD', 'origin/master']).trim();
  const names = run('git', ['diff', '--name-only', base]);
  return names
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)
    .filter(isCheckedPath);
}

/** A path, or every file below it when it is a directory (sorted; node_modules and dot directories skipped). */
function expandPath(rel) {
  const abs = path.resolve(process.cwd(), rel);
  let stat;
  try {
    stat = fs.statSync(abs);
  } catch {
    return [rel]; // deleted or missing: the caller skips it
  }
  if (!stat.isDirectory()) return [rel];
  const prefix = rel === '.' || rel === '' ? '' : `${rel.replace(/\/+$/, '')}/`;
  return fs
    .readdirSync(abs, { withFileTypes: true })
    .filter((e) => e.name !== 'node_modules' && !e.name.startsWith('.'))
    .sort((a, b) => a.name.localeCompare(b.name))
    .flatMap((e) => (e.isDirectory() ? expandPath(`${prefix}${e.name}`) : [`${prefix}${e.name}`]));
}

function main(argv) {
  let files = argv;
  if (files.length === 0) {
    try {
      files = listChangedFiles();
    } catch {
      console.log('readability: no paths given and no merge base with origin/master; nothing checked');
      return;
    }
  }
  let count = 0;
  let checked = 0;
  const paths = files.flatMap((arg) =>
    expandPath(normalisePath(path.isAbsolute(arg) ? path.relative(process.cwd(), arg) : arg)),
  );
  for (const rel of paths) {
    if (!isCheckedPath(rel)) continue;
    let md;
    try {
      md = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
    } catch {
      continue; // deleted or unreadable: nothing to check
    }
    checked++;
    for (const f of checkFile(rel, md)) {
      console.log(`${f.file}:${f.line}: ${f.message}`);
      count++;
    }
  }
  if (checked === 0) {
    console.log('readability: nothing checked (no ADR, concept or guide markdown in the given paths)');
  } else if (count === 0) {
    console.log(`readability: no findings in ${checked} file(s)`);
  } else {
    console.log(`readability: ${count} finding(s) in ${checked} file(s) (warn-only)`);
  }
}

if (require.main === module) {
  main(process.argv.slice(2));
}

module.exports = {
  MAX_SENTENCE_WORDS,
  ALLOWED_ACRONYMS,
  findLongSentences,
  findUnexplainedAcronyms,
  extractCheckedText,
  checkFile,
  isCheckedPath,
  listChangedFiles,
};
