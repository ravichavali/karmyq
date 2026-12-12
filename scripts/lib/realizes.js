'use strict';

// Sprint 152 B1 (ADR-110): the `docs/adr/<ADR file stem>.realizes.json` link-file reader. Shared by the knowledge graph
// and `feedback:check`, so it stays dependency-free: plain JSON, no graph build, no TypeScript. Problems carry a code,
// an allow-listed type, a line and a fixed field label, never input text (ADR-109 D7).

const { latestReviewBy } = require('./describes');
const { parseUtcDate } = require('./exemption-registry');
const { jsonErrorLine } = require('./json-error-line');
const { scopeMatches } = require('../gotcha-registry');

const KEYS = ['paths', 'symbols', 'governs', 'owner', 'checked', 'review_by'];
const LINK_FILE = /^docs\/adr\/([^/]+)\.realizes\.json$/s;
// The ontology's `governs` targets are Service and Concept (docs/ontology.yaml); whether an id names a node is the
// graph's check (REALIZES_TARGET_UNKNOWN), not this one.
const GOVERNS_TARGET = /^(?:service:[a-z0-9]+(?:-[a-z0-9]+)*|concept:[a-z0-9]+(?:-[a-z0-9]+)*)$/;
const IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

// Every `docs/adr/*.realizes.json` is a link file, whatever its stem, so one that names no ADR record fails loudly as
// KG_REALIZES_ORPHAN instead of being skipped (Sprint 152 PR B code review). The graph's input list uses this test too.
const isRealizesPath = filePath => LINK_FILE.test(filePath);
const adrPathFor = linkPath => (isRealizesPath(linkPath) ? linkPath.replace(/\.realizes\.json$/, '.md') : null);

function parseDate(value) {
  const date = parseUtcDate(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

const isObject = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

// A drive letter and colon, as in `C:/Users` or the drive-relative `C:src`: absolute or drive-bound on Windows.
const DRIVE_QUALIFIED = /^[A-Za-z]:/;

/**
 * A repo-relative path: forward slashes, no empty, `.` or `..` segment, no leading `/`, no drive letter. A trailing `/`
 * is a prefix.
 */
function isRepoPath(value) {
  if (typeof value !== 'string' || value === '' || value.includes('\\') || value.includes('\0') || value.startsWith('/') ||
    DRIVE_QUALIFIED.test(value)) {
    return false;
  }
  const segments = (value.endsWith('/') ? value.slice(0, -1) : value).split('/');
  return segments.every(segment => segment !== '' && segment !== '.' && segment !== '..');
}

/**
 * Line lookups over the raw text, used only after JSON.parse accepted it. Entries are found in order from their key,
 * so a value repeated elsewhere in the file takes the line of its own occurrence. A value that the file spells with an
 * escape JSON.stringify would not use falls back to its key's line.
 */
function locator(text) {
  const lineAt = index => text.slice(0, index).split('\n').length;
  const escape = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const keyIndex = (key, from = 0) => {
    const pattern = new RegExp(`${escape(JSON.stringify(key))}\\s*:`, 'g');
    pattern.lastIndex = from;
    const match = pattern.exec(text);
    return match ? match.index : -1;
  };
  const keyLine = key => {
    const index = keyIndex(key);
    return index < 0 ? 1 : lineAt(index);
  };
  /** Finds each value in turn from `from`; returns `[{ index, line }]` in order. */
  const sequence = (values, from) => {
    let cursor = Math.max(from, 0);
    return values.map(value => {
      const needle = typeof value === 'string' ? JSON.stringify(value) : null;
      const index = needle ? text.indexOf(needle, cursor) : -1;
      if (index < 0) return { index: cursor, line: lineAt(cursor) };
      cursor = index + needle.length;
      return { index, line: lineAt(index) };
    });
  };
  return { keyIndex, keyLine, lineAt, sequence };
}

/** Rejects unknown keys as the fixed label `unknown-key`, located at the key's own line. */
function unknownKeyProblems(value, keys, where, problem) {
  return Object.keys(value).filter(key => !keys.includes(key)).map(key => problem('unknown-key', where.keyLine(key)));
}

function reviewProblems(value, where, problem) {
  const problems = [];
  if (typeof value.owner !== 'string' || !value.owner.trim()) problems.push(problem('owner', where.keyLine('owner')));
  const checked = parseDate(value.checked);
  if (!checked) problems.push(problem('checked', where.keyLine('checked')));
  const reviewBy = parseDate(value.review_by);
  if (!reviewBy || (checked && (reviewBy < checked || reviewBy > latestReviewBy(checked)))) {
    problems.push(problem('review_by', where.keyLine('review_by')));
  }
  return problems;
}

/**
 * Reads one link file. Returns `{ link, problems }`: `link` is the parsed record when there are no problems, else null.
 * Each problem is `{ code, type, line, field }`; `field` is a key from KEYS, `unknown-key`, or null for the document.
 */
function parseRealizes(text) {
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    return { link: null, problems: [{ code: 'KG_REALIZES_JSON_INVALID', type: 'json.SYNTAX', line: jsonErrorLine(text), field: null }] };
  }
  const problem = (field, line) => ({ code: 'KG_REALIZES_INVALID', type: 'schema.REALIZES', line, field });
  if (!isObject(value)) return { link: null, problems: [problem(null, 1)] };

  const where = locator(text);
  const problems = [];
  // owner, checked and review_by are required through reviewProblems, which rejects a missing value once.
  if (value.paths === undefined) problems.push(problem('paths', 1));

  const governs = value.governs === undefined ? [] : value.governs;
  const governsOk = Array.isArray(governs) && new Set(governs).size === governs.length &&
    governs.every(id => typeof id === 'string' && GOVERNS_TARGET.test(id));
  if (!governsOk) problems.push(problem('governs', where.keyLine('governs')));

  const paths = value.paths;
  if (paths !== undefined) {
    const pathsOk = Array.isArray(paths) && paths.every(isRepoPath) && new Set(paths).size === paths.length &&
      (paths.length > 0 || (governsOk && governs.length > 0));
    if (!pathsOk) problems.push(problem('paths', where.keyLine('paths')));
  }

  const symbols = value.symbols === undefined ? [] : value.symbols;
  const scopes = Array.isArray(paths) ? paths.filter(isRepoPath) : [];
  const symbolOk = symbol => isObject(symbol) &&
    Object.keys(symbol).length === 2 &&
    isRepoPath(symbol.path) && !symbol.path.endsWith('/') &&
    typeof symbol.name === 'string' && IDENTIFIER.test(symbol.name) &&
    scopes.some(scope => scopeMatches(scope, symbol.path));
  const symbolKeys = Array.isArray(symbols) ? symbols.map(s => (isObject(s) ? `${s.path}\0${s.name}` : '')) : [];
  if (!Array.isArray(symbols) || !symbols.every(symbolOk) || new Set(symbolKeys).size !== symbolKeys.length) {
    problems.push(problem('symbols', where.keyLine('symbols')));
  }

  problems.push(...reviewProblems(value, where, problem));
  problems.push(...unknownKeyProblems(value, KEYS, where, problem));
  if (problems.length) return { link: null, problems };

  const located = (key, values) => where.sequence(values, where.keyIndex(key)).map(({ line }, i) => ({ value: values[i], line }));
  const symbolLines = where.sequence(symbols.map(s => s.name), where.keyIndex('symbols'));
  return {
    link: {
      paths: located('paths', paths),
      symbols: symbols.map((s, i) => ({ path: s.path, name: s.name, line: symbolLines[i].line })),
      governs: value.governs === undefined ? [] : located('governs', governs),
      owner: value.owner,
      checked: value.checked,
      review_by: value.review_by,
    },
    problems: [],
  };
}

/** The declared scopes and symbol files a path falls under, for `feedback:check` (Task B8). */
function matchesLink(link, filePath) {
  return link.paths.some(entry => scopeMatches(entry.value, filePath)) ||
    link.symbols.some(symbol => symbol.path === filePath);
}

module.exports = {
  GOVERNS_TARGET, IDENTIFIER, KEYS, adrPathFor, isObject, isRealizesPath, isRepoPath, locator, matchesLink, parseDate,
  parseRealizes, reviewProblems, unknownKeyProblems,
};
