'use strict';

// Sprint 151 B3/B4 (ADR-109): the `docs/concepts/<slug>.describes.json` sidecar reader and its date arithmetic.
// Shared by the knowledge graph and `feedback:check`, so it stays dependency-free: plain JSON, no graph build.
// Problems carry a code, an allow-listed type, a line and a field name, never input text (spec D7).

const { parseUtcDate, todayUtc } = require('./exemption-registry');
const { jsonErrorLine } = require('./json-error-line');

const KEYS = ['describes', 'owner', 'checked', 'review_by'];
// D6: like the gotchas' created/expires, a declaration is reviewed at least every 6 calendar months.
const REVIEW_WINDOW_MONTHS = 6;
// The ontology allows `describes` only from PublicPage to Concept and ADR (docs/ontology.yaml). The graph's ids for
// those types are `adr:NNN` and `concept:<slug>`; whether the id names a node is the graph's check, not this one.
const TARGET = /^(?:adr:\d{3,}|concept:[a-z0-9]+(?:-[a-z0-9]+)*)$/;
const SIDECAR = /^docs\/concepts\/([^/]+)\.describes\.json$/;
const FIELD_NAME = /^[a-z][a-z0-9_]{0,31}$/;

const isSidecarPath = filePath => {
  const match = SIDECAR.exec(filePath);
  return Boolean(match && match[1] && !match[1].startsWith('.'));
};
const pagePathFor = sidecarPath => sidecarPath.replace(/\.describes\.json$/, '.md');

function parseDate(value) {
  const date = parseUtcDate(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** `date` plus `months` calendar months in UTC, with the day clamped to the target month's last day. */
function addMonthsClamped(date, months) {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + months;
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(date.getUTCDate(), last)));
}

const latestReviewBy = checked => addMonthsClamped(checked, REVIEW_WINDOW_MONTHS);

/**
 * Reads one sidecar. Returns `{ sidecar, problems }`: `sidecar` is the parsed object when there are no problems,
 * else null. Each problem is `{ code, type, line, field }`.
 */
function parseDescribes(text) {
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    return { sidecar: null, problems: [{ code: 'KG_DESCRIBES_JSON_INVALID', type: 'json.SYNTAX', line: jsonErrorLine(text), field: null }] };
  }
  const problem = field => ({ code: 'KG_DESCRIBES_INVALID', type: 'schema.DESCRIBES', line: null, field });
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { sidecar: null, problems: [problem(null)] };

  const problems = [];
  const targets = value.describes;
  if (!Array.isArray(targets) || targets.length === 0 || new Set(targets).size !== targets.length ||
    !targets.every(target => typeof target === 'string' && TARGET.test(target))) problems.push(problem('describes'));
  if (typeof value.owner !== 'string' || !value.owner.trim()) problems.push(problem('owner'));
  const checked = parseDate(value.checked);
  if (!checked) problems.push(problem('checked'));
  const reviewBy = parseDate(value.review_by);
  if (!reviewBy || (checked && (reviewBy < checked || reviewBy > latestReviewBy(checked)))) problems.push(problem('review_by'));
  // An unknown key is named only when it looks like a field name; any other key is input text (D7), so it stays out.
  for (const key of Object.keys(value)) {
    if (!KEYS.includes(key)) problems.push(problem(FIELD_NAME.test(key) ? key : 'unknown-key'));
  }
  return { sidecar: problems.length ? null : value, problems };
}

/** Overdue means the as-of date is after `review_by`: the day itself is not overdue. */
function isOverdue(sidecar, asOf) {
  const reviewBy = parseDate(sidecar.review_by);
  return Boolean(reviewBy) && asOf > reviewBy;
}

/** `--as-of YYYY-MM-DD`, defaulting to today in UTC. Returns `{ date, text }`, or null for an invalid value. */
function parseAsOf(value, now = new Date()) {
  const date = value === undefined ? todayUtc(now) : parseDate(value);
  return date ? { date, text: date.toISOString().slice(0, 10) } : null;
}

module.exports = {
  KEYS, REVIEW_WINDOW_MONTHS, TARGET, addMonthsClamped, isOverdue, isSidecarPath, latestReviewBy, pagePathFor, parseAsOf,
  parseDescribes,
};
