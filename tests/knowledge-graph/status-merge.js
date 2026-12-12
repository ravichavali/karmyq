'use strict';

// Sprint 152 B5 (ADR-110, proposal P2; Codex R1-8, R2-10, R3-6): the ADR status lead. An ADR still Proposed or Accepted
// whose number, or whose own sprint number with a PR number, appears in a commit subject on HEAD's first-parent history
// more than GRACE_DAYS before the as-of date is a lead to check, never a finding: a subject match is weak evidence and
// deploys leave no trace in the repository. Computed outside graph.json, like overdue reviews.

const { execFileSync } = require('child_process');

const GRACE_DAYS = 14;
const DAY_MS = 24 * 60 * 60 * 1000;
const OPEN_STATUSES = new Set(['proposed', 'accepted']);

const compareText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * The sprint numbers an ADR's own `**Sprint**:` line names (Codex R3-6): every integer that stands alone, arrows
 * included, after removing parenthesised notes, `BUG-NNN`, `ADR-NNN`, `PR #NNN`, `#NNN` and dates. Never read from
 * prose: `149 (… the other 92)` names 149 only. A range `45-46` or `45–46` names every sprint in it, up to 20.
 */
function sprintNumbers(text) {
  const lines = String(text).replace(/\r\n?/g, '\n').split('\n');
  const end = lines.findIndex(line => /^##\s+/.test(line));
  const header = end < 0 ? lines : lines.slice(0, end);
  const line = header.find(item => /^\s*\*\*Sprint:?\*\*\s*:?/i.test(item));
  if (!line) return [];
  let value = line.replace(/^\s*\*\*Sprint:?\*\*\s*:?/i, '');
  // Parenthesised notes are prose, nested ones included.
  for (let previous = null; previous !== value;) {
    previous = value;
    value = value.replace(/\([^()]*\)/g, ' ');
  }
  value = value
    .replace(/\b\d{4}-\d{2}-\d{2}\b/g, ' ')
    .replace(/\b(?:BUG|ADR)-\d+\b/gi, ' ')
    .replace(/\bPR\s*#\d+\b/gi, ' ')
    .replace(/#\d+\b/g, ' ');
  const numbers = new Set();
  value = value.replace(/(?<![\w.#/-])(\d+)\s*[-–]\s*(\d+)(?![\w./-])/g, (_whole, from, to) => {
    const [low, high] = [Number(from), Number(to)];
    if (high > low && high - low <= 20) for (let sprint = low; sprint <= high; sprint += 1) numbers.add(sprint);
    else numbers.add(low).add(high);
    return ' ';
  });
  for (const match of value.matchAll(/(?<![\w.#/-])(\d+)(?![\w./-])/g)) numbers.add(Number(match[1]));
  return [...numbers].sort((a, b) => a - b);
}

/** Whole UTC days from the commit's UTC date to the as-of date. */
function ageInDays(epochSeconds, asOf) {
  const committed = new Date(epochSeconds * 1000);
  const day = Date.UTC(committed.getUTCFullYear(), committed.getUTCMonth(), committed.getUTCDate());
  return Math.floor((asOf.getTime() - day) / DAY_MS);
}

/** How one subject matches an ADR, or null. The ADR id rule wins over the sprint rule for the same commit. */
function matchSubject(subject, number, sprints) {
  for (const match of subject.matchAll(/\bADR-(\d+)\b/g)) {
    if (Number(match[1]) === number) return { rule: 'adr-id' };
  }
  const pr = /\(#(\d+)\)/.exec(subject);
  if (!pr) return null;
  for (const match of subject.matchAll(/\bSprint\s+(\d+)\b/gi)) {
    if (sprints.includes(Number(match[1]))) return { rule: 'sprint-pr', sprint: Number(match[1]), pr: Number(pr[1]) };
  }
  return null;
}

function describeMatch(match, label) {
  if (match.rule === 'adr-id') {
    return `${match.short} (adr-id): a commit subject names ${label} ${match.days} days ago; check whether it shipped`;
  }
  return `${match.short} (sprint-pr): a commit subject names Sprint ${match.sprint}, this ADR's sprint, with PR #${match.pr}, ` +
    `${match.days} days ago; check whether this ADR shipped in it`;
}

/**
 * Leads for every open ADR node. `history` is `{ commits: [{ short, time, subject }] }` from readFirstParentLog, or
 * `{ gap }` when history could not be read; `adrTexts` maps an ADR's path to its text.
 */
function statusLeads(graph, adrTexts, history, asOf) {
  if (!history || history.gap) return { gap: history ? history.gap : 'unavailable', leads: [] };
  const leads = [];
  const adrs = graph.nodes.filter(node => node.type === 'ADR' && OPEN_STATUSES.has(node.attributes.status))
    .sort((a, b) => compareText(a.id, b.id));
  for (const node of adrs) {
    const number = Number(node.attributes.number);
    const label = `ADR-${node.attributes.number}`;
    const sprints = sprintNumbers(adrTexts.get(node.attributes.path) || '');
    const matches = [];
    for (const commit of history.commits) {
      const days = ageInDays(commit.time, asOf);
      if (days <= GRACE_DAYS) continue;
      const match = matchSubject(commit.subject, number, sprints);
      if (match) matches.push({ ...match, short: commit.short, days });
    }
    if (!matches.length) continue;
    const status = node.attributes.status === 'proposed' ? 'Proposed' : 'Accepted';
    const evidence = node.evidence[node.evidence.length - 1];
    leads.push({
      code: 'ADR_STATUS_SHIP_LEAD',
      message: `${label} is ${status}; ${matches.map(match => describeMatch(match, label)).join(' / ')}`,
      evidence: evidence ? [evidence] : [],
    });
  }
  return { gap: null, leads };
}

/**
 * HEAD's first-parent history as `{ commits }`, or `{ gap }` for a shallow clone or any Git failure. Git's stderr is
 * captured and never passed through (the scripts/lib/tracked-files.js pattern).
 */
function readFirstParentLog(rootDir, run = execFileSync) {
  const git = args => run('git', args, { cwd: rootDir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 });
  try {
    if (String(git(['rev-parse', '--is-shallow-repository'])).trim() === 'true') return { gap: 'the clone is shallow' };
    const output = String(git(['log', '--first-parent', '-z', '--format=%h%x1f%ct%x1f%s', 'HEAD']));
    const commits = output.split('\0').filter(Boolean).map(record => {
      const [short, time, subject] = record.replace(/^\n/, '').split('\x1f');
      return { short, time: Number(time), subject: subject || '' };
    });
    return { commits };
  } catch {
    return { gap: 'Git history could not be read' };
  }
}

module.exports = { GRACE_DAYS, ageInDays, matchSubject, readFirstParentLog, sprintNumbers, statusLeads };
