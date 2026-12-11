'use strict';

// Sprint 151 B5 (ADR-109): ADR navigation metadata. Each ADR carries two lines directly under its H1:
//
//   # ADR-NNN: Title
//   **Nav group**: <key from docs/adr/nav-groups.json>
//   **Nav order**: <positive integer, unique within the group>
//
// `docs/adr/nav-groups.json` holds the group keys, labels and order (array order). The landing generator derives
// its ADR menu from them and strips the two lines before it reads anything else from an ADR; the knowledge graph
// strips them before its freshness check, so published ADR pages never show them. Plain JSON, no dependencies.

const { jsonErrorLine } = require('./json-error-line');

const NAV_GROUPS_PATH = 'docs/adr/nav-groups.json';
const GROUP_LINE = /^\*\*Nav group\*\*: (.*)$/;
const ORDER_LINE = /^\*\*Nav order\*\*: (.*)$/;
const KEY = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const ORDER = /^[1-9]\d*$/;

// Lines with their endings, so removing one keeps every other byte.
const linesOf = text => text.match(/[^\n]*\n|[^\n]+$/g) || [];
const bodyOf = line => line.replace(/\r?\n$/, '');
const hasH1 = lines => lines.length > 0 && bodyOf(lines[0]).startsWith('# ');

/** Reads nav-groups.json. Returns `{ groups, problems }`; `groups` is null when there is any problem. */
function parseNavGroups(text) {
  const problem = (type, line, field) => ({ code: 'KG_ADR_NAV_GROUPS_INVALID', type, path: NAV_GROUPS_PATH, line, field });
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    return { groups: null, problems: [problem('json.SYNTAX', jsonErrorLine(text), null)] };
  }
  const schema = field => problem('schema.ADR_NAV', null, field);
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { groups: null, problems: [schema(null)] };
  const problems = [];
  for (const key of Object.keys(value)) if (key !== 'groups') problems.push(schema(key));
  if (!Array.isArray(value.groups) || value.groups.length === 0) {
    problems.push(schema('groups'));
    return { groups: null, problems };
  }
  const keys = new Set();
  const labels = new Set();
  value.groups.forEach((group, index) => {
    const at = `groups[${index}]`;
    if (!group || typeof group !== 'object' || Array.isArray(group)) {
      problems.push(schema(at));
      return;
    }
    for (const field of Object.keys(group)) if (field !== 'key' && field !== 'label') problems.push(schema(`${at}.${field}`));
    if (typeof group.key !== 'string' || !KEY.test(group.key) || keys.has(group.key)) problems.push(schema(`${at}.key`));
    if (typeof group.label !== 'string' || !group.label.trim() || labels.has(group.label)) problems.push(schema(`${at}.label`));
    keys.add(group.key);
    labels.add(group.label);
  });
  return problems.length ? { groups: null, problems } : { groups: value.groups.map(({ key, label }) => ({ key, label })), problems };
}

/**
 * Reads the two lines under the H1. The group line must be line 2; the order line follows it, or is line 2 when the
 * group line is missing. Returns `{ group, order, problems }` with 1-based lines; a missing line has line null.
 */
function readAdrNav(text) {
  const lines = hasH1(linesOf(text)) ? linesOf(text) : [];
  const problems = [];
  const groupMatch = lines.length > 1 ? GROUP_LINE.exec(bodyOf(lines[1])) : null;
  const orderAt = groupMatch ? 2 : 1;
  const orderMatch = lines.length > orderAt ? ORDER_LINE.exec(bodyOf(lines[orderAt])) : null;
  const problem = (code, line, field) => ({ code, type: 'schema.ADR_NAV', line, field });
  if (!groupMatch) problems.push(problem('ADR_NAV_MISSING', null, 'nav group'));
  let order = null;
  if (!orderMatch) problems.push(problem('ADR_NAV_MISSING', null, 'nav order'));
  else if (!ORDER.test(orderMatch[1]) || !Number.isSafeInteger(Number(orderMatch[1]))) {
    problems.push(problem('ADR_NAV_ORDER_INVALID', orderAt + 1, 'nav order'));
  } else order = Number(orderMatch[1]);
  return { group: groupMatch ? groupMatch[1] : null, order, problems };
}

/** Removes the navigation lines (at most two) directly under the H1, with their line endings. */
function stripAdrNavLines(text) {
  const lines = linesOf(text);
  if (!hasH1(lines)) return text;
  let end = 1;
  while (end < 3 && end < lines.length && (GROUP_LINE.test(bodyOf(lines[end])) || ORDER_LINE.test(bodyOf(lines[end])))) end += 1;
  return end === 1 ? text : lines[0] + lines.slice(end).join('');
}

/**
 * Validates every ADR (`{ path, slug, text }`) against the groups. Problems are `{ code, type, path, line, field }`,
 * in path order: a missing or invalid line, an unknown group, or an order already used in the group by an earlier
 * path.
 */
function validateAdrNav(groups, adrs) {
  const keys = new Set(groups.map(group => group.key));
  const used = new Map();
  const problems = [];
  for (const adr of [...adrs].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))) {
    const nav = readAdrNav(adr.text);
    for (const problem of nav.problems) problems.push({ ...problem, path: adr.path });
    if (nav.group === null) continue;
    if (!keys.has(nav.group)) {
      problems.push({ code: 'ADR_NAV_GROUP_UNKNOWN', type: 'schema.ADR_NAV', path: adr.path, line: 2, field: 'nav group' });
      continue;
    }
    if (nav.order === null) continue;
    const orders = used.get(nav.group) || new Set();
    if (orders.has(nav.order)) {
      problems.push({ code: 'ADR_NAV_ORDER_DUPLICATE', type: 'schema.ADR_NAV', path: adr.path, line: 3, field: 'nav order' });
    }
    orders.add(nav.order);
    used.set(nav.group, orders);
  }
  return problems;
}

/** The ADR menu: groups in nav-groups.json order, each with its ADR slugs by nav order. Empty groups are left out. */
function deriveAdrNavigation(groups, adrs) {
  const problems = validateAdrNav(groups, adrs);
  if (problems.length) {
    const [first] = problems;
    const error = new Error(`ADR navigation is invalid: ${problems.length} problem${problems.length === 1 ? '' : 's'}; ` +
      `first: ${first.code} ${first.path}:${first.line === null ? '-' : first.line}`);
    error.problems = problems;
    throw error;
  }
  const placed = adrs.map(adr => ({ slug: adr.slug, ...readAdrNav(adr.text) }));
  return groups
    .map(group => ({
      key: group.key,
      label: group.label,
      slugs: placed.filter(adr => adr.group === group.key).sort((a, b) => a.order - b.order).map(adr => adr.slug),
    }))
    .filter(group => group.slugs.length > 0);
}

module.exports = { NAV_GROUPS_PATH, deriveAdrNavigation, parseNavGroups, readAdrNav, stripAdrNavLines, validateAdrNav };
