#!/usr/bin/env node
/**
 * Sprint 161 (framework pilot): print read-only Git, handoff and optional GitHub facts for sprint
 * orientation and handoff reconciliation. The agent writes the prose and decides what the facts mean;
 * this tool only reports what it observed, where from, and when.
 *
 * Read-only by construction:
 *  - Git: only read commands, every one run with GIT_GUARD_ARGS and GIT_GUARD_ENV: `GIT_OPTIONAL_LOCKS=0`
 *    (no index refresh), `core.fsmonitor=false` (no monitor daemon), and every transport refused:
 *    `GIT_ALLOW_PROTOCOL` set to the empty list (git's override of every protocol policy, an exported one
 *    included), `protocol.allow=never` plus each known protocol as a second layer, and
 *    `GIT_NO_LAZY_FETCH=1`, so a partial clone reports a missing object as unknown instead of fetching it.
 *    Inherited `GIT_TRACE*` is dropped and `GIT_TRACE2*=0` turns Trace2 off, a target set in config included.
 *    The environment and `-c` settings reach child git processes.
 *  - GitHub: REST GETs through `gh api -X GET` only (no GraphQL). Owner, repository, PR numbers and branch
 *    names are validated or encoded before they enter an endpoint. Every response is checked for the
 *    identity and fields a decision needs; a malformed answer is unknown.
 *  - Output: no stderr, error body, origin remote URL or handoff path outside the checkout is printed, and
 *    error lines never echo an argument value. A report does name what it checked: the validated
 *    --repo owner/name as the target, and a --handoff path inside the checkout, relative to its top.
 *    Every string of the finished facts passes through sanitize() → redact(), which drops any URL that
 *    carries credentials and masks common token shapes; other URLs in handoff text (PR links) stay.
 *
 * Not an atomic snapshot: every fact carries the observedAt of the command or read that produced it
 * (facts from one command share it). HEAD is read again at the end (headChangedDuringRun).
 *
 * Verdicts for a handoff statement (status words near a PR or branch reference):
 *  - mismatch: the observed state contradicts it, such as "pending" while GitHub REST shows it merged.
 *    REST decides when it answered (a branch by its newest PR); otherwise a `(#N)` squash subject on
 *    origin's default branch proves a merge, but only when origin is known to be the target repository.
 *  - conflicting_evidence: REST and such a subject disagree (the subject may cite an issue number).
 *  - unknown: the evidence is missing or unreadable. Missing evidence is never consistent or current.
 *  - not_compared: no status word nearby, both kinds, or a PR in another repository.
 *
 * CLI:  node scripts/sprint-facts.js [--json] [--offline] [--repo <owner>/<name>] [--handoff <path>]
 * Exit: 0 report printed (mismatches and unknowns are facts, not failures)
 *       1 operational failure (not inside a Git work tree), one fixed line on stderr
 *       2 invalid invocation
 */
'use strict';

const { spawnSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const DEFAULT_HANDOFF = '.claude/handoff/CURRENT_HANDOFF.md';
const GIT_TIMEOUT_MS = 15000;
const GH_TIMEOUT_MS = 20000;
const MERGE_LOG_LIMIT = 1000;
const MAX_PR_LOOKUPS = 25;
const MAX_BRANCH_LOOKUPS = 15;
const MAX_SHA_REFS = 40;
const MAX_LISTED_PATHS = 20;
const EXCERPT_MAX = 140;

const USAGE = 'usage: node scripts/sprint-facts.js [--json] [--offline] [--repo <owner>/<name>] [--handoff <path>]';

const GIT_GUARD_ARGS = [
  '-c', 'core.fsmonitor=false',
  '-c', 'protocol.allow=never',
  ...['file', 'git', 'http', 'https', 'ssh', 'ext'].flatMap((p) => ['-c', `protocol.${p}.allow=never`]),
];
// GIT_ALLOW_PROTOCOL set to the empty list is git's own override of every protocol policy (config,
// protocol.<name>.allow of a custom helper, or a GIT_ALLOW_PROTOCOL the caller exported): no transport is
// allowed. The -c settings above are a second layer for git versions without it.
// GIT_TRACE2*=0 switches off every Trace2 target, including one set in system or global config
// (trace2.normalTarget, perfTarget, eventTarget), which no -c setting can override.
const GIT_GUARD_ENV = {
  GIT_ALLOW_PROTOCOL: '', GIT_PROTOCOL_FROM_USER: '0', GIT_OPTIONAL_LOCKS: '0', GIT_NO_LAZY_FETCH: '1', GIT_TERMINAL_PROMPT: '0', LC_ALL: 'C',
  GIT_TRACE2: '0', GIT_TRACE2_PERF: '0', GIT_TRACE2_EVENT: '0',
};

// Status words a handoff sentence uses near a PR or branch reference. Keyword matching, not
// interpretation: only words within WINDOW characters of the reference, in the same sentence and outside
// the reference itself, count. A window with pending and merged or closed words is "ambiguous" (listed,
// not compared). Pending phrases such as "not merged", "was not closed" or "will be merged" are taken out
// before the merged and closed words are matched. "open" counts only as a state ("is open", "still open",
// "open PR", "(open)"), so "open calls" or `x.open` do not; "NEXT" counts only in capitals ("PR N NEXT").
const PENDING_WORDS = /\b(?:when|once|after|until) (?:it|this|that|the PR|PR #\d+) (?:merges|is merged|lands)\b|\b(?:will|should|can|must|may|would|could) (?:be )?(?:merged|squashed|closed|merge|squash|close)\b|\b(?:not|never)(?: yet)?(?: been)? (?:merged|closed)\b|n't(?: yet)?(?: been)? (?:merged|closed)\b|\b(pending|awaiting|awaits|in review|under review|unmerged|ready to merge|ready for merge|to be merged|draft)\b|\b(is|are|still|remains?)\s+open\b|\bopen\s+PRs?\b|\(open\)/gi;
const PENDING_CAPS = /\bNEXT\b/;
const MERGED_WORDS = /\b(merged|squash|squashed)\b/i;
const CLOSED_WORDS = /\bclosed\b/i;
// Removed before the merged test, so "closed without merging" reads as closed, not merged.
const NEUTRAL_WORDS = /\bwithout (?:being )?merg(?:ing|ed)\b/gi;
const WINDOW = 80;
// The repository of a PR label whose link the tool cannot read: never the target, never compared.
const UNIDENTIFIED_LINK = '(unidentified link)';
const BRANCH_PREFIX = /^(feature|fix|docs|chore|hotfix|release|bugfix|codex|claude|dependabot)\//;

/** Parse argv into options, or { error } for an invalid invocation. Argument values are never echoed. */
function parseArgs(argv) {
  const opts = { json: false, offline: false, repo: null, handoff: null, help: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--json') opts.json = true;
    else if (a === '--offline') opts.offline = true;
    else if (a === '--help' || a === '-h') opts.help = true;
    else if (a === '--repo' || a === '--handoff') {
      const v = argv[i + 1];
      if (v === undefined || v.startsWith('--')) return { error: `${a} needs a value` };
      i += 1;
      if (a === '--repo') {
        const repo = parseRepoSlug(v);
        if (!repo) return { error: '--repo must be <owner>/<name> (letters, digits, ".", "_", "-")' };
        opts.repo = repo;
      } else {
        opts.handoff = v;
      }
    } else {
      return { error: `unknown argument at position ${i + 1}` };
    }
  }
  return opts;
}

const SLUG_PART = /^[A-Za-z0-9_.-]+$/;
function validPart(s) {
  return typeof s === 'string' && SLUG_PART.test(s) && s !== '.' && s !== '..';
}

function parseRepoSlug(s) {
  const m = /^([^/]+)\/([^/]+)$/.exec(String(s));
  const name = m ? m[2].replace(/\.git$/, '') : '';
  if (!m || !validPart(m[1]) || !validPart(name)) return null;
  return { owner: m[1], name };
}

const slugOf = (r) => (r ? `${r.owner}/${r.name}` : null);
const sameRepo = (a, b) => typeof a === 'string' && typeof b === 'string' && a.toLowerCase() === b.toLowerCase();

/** Owner and name of a github.com remote URL, or null. The URL itself is never printed. */
function parseGithubRemote(url) {
  const s = String(url || '').trim();
  const m = /^(?:https?:\/\/(?:[^@/]+@)?github\.com\/|ssh:\/\/git@github\.com\/|git@github\.com:)([^/]+)\/([^/]+?)(?:\.git)?\/?$/i.exec(s);
  if (!m) return null;
  return parseRepoSlug(`${m[1]}/${m[2]}`);
}

/** Drop credential-bearing URLs and mask common secret shapes in text that reaches the output. */
function redact(s) {
  return String(s)
    // A URL that carries credentials is dropped whole, not only its user:password part.
    .replace(/\b[a-z][a-z0-9+.-]*:\/\/[^\s/@]+@[^\s)>\]"'`]*/gi, '[redacted-url]')
    .replace(/\b(?:gh[pousr]_[A-Za-z0-9]{16,}|github_pat_[A-Za-z0-9_]{20,}|glpat-[A-Za-z0-9_-]{16,}|xox[abprs]-[A-Za-z0-9-]{10,}|AKIA[0-9A-Z]{16}|sk-[A-Za-z0-9_-]{20,})\b/g, '[redacted]')
    .replace(/\bBearer\s+[A-Za-z0-9._~+/-]+=*/gi, 'Bearer [redacted]')
    .replace(/\b(password|passwd|secret|token|api[_-]?key|access[_-]?key)(\s*[:=]\s*)[^\s,;]+/gi, '$1$2[redacted]');
}

function clean(s) {
  // eslint-disable-next-line no-control-regex
  const t = redact(String(s).replace(/[\u0000-\u001f\u007f]/g, ' ')).replace(/\s+/g, ' ').trim();
  return t.length > EXCERPT_MAX ? `${t.slice(0, EXCERPT_MAX - 1)}…` : t;
}

/** The argv and env of one guarded git call. Exported so the guard itself is tested. */
function gitInvocation(args) {
  // GIT_TRACE* can point at a file; the tool writes nothing, so inherited tracing is left out (GIT_GUARD_ENV
  // then switches Trace2 off explicitly, config targets included). The child env is built from filtered
  // entries, never by writing or deleting a property named by the environment.
  const inherited = Object.entries(process.env).filter(([k]) => !/^GIT_TRACE/.test(k));
  const env = { ...Object.fromEntries(inherited), ...GIT_GUARD_ENV };
  return { argv: [...GIT_GUARD_ARGS, ...args], env };
}

function gitRunner(cwd) {
  return (args) => {
    const { argv, env } = gitInvocation(args);
    const r = spawnSync('git', argv, {
      cwd, env, encoding: 'utf8', timeout: GIT_TIMEOUT_MS, maxBuffer: 32 * 1024 * 1024, windowsHide: true,
    });
    let error = null;
    if (r.error) error = r.error.code === 'ETIMEDOUT' ? 'timeout' : (r.error.code === 'ENOENT' ? 'git_not_installed' : 'git_unavailable');
    return { ok: !r.error && r.status === 0, status: r.status, stdout: r.stdout || '', stderr: r.stderr || '', error };
  };
}

/** Map a finished `gh api` call to { ok, data } or { ok: false, reason }. Never returns stderr text. */
function classifyGhResult(r) {
  if (r.error) {
    if (r.error.code === 'ENOENT') return { ok: false, reason: 'gh_not_installed', transport: true };
    if (r.error.code === 'ETIMEDOUT') return { ok: false, reason: 'timeout', transport: true };
    return { ok: false, reason: 'gh_unavailable', transport: true };
  }
  const stdout = r.stdout || '';
  if (r.status === 0) {
    try {
      return { ok: true, data: JSON.parse(stdout) };
    } catch {
      return { ok: false, reason: 'invalid_response', transport: false };
    }
  }
  let message = '';
  let httpStatus = '';
  try {
    const body = JSON.parse(stdout);
    message = String(body.message || '');
    httpStatus = String(body.status || '');
  } catch { /* not JSON */ }
  const err = String(r.stderr || '');
  if (httpStatus === '404' || /\(HTTP 404\)/.test(err) || /^(\w+ )?not found$/i.test(message)) return { ok: false, reason: 'not_found', transport: false };
  if (/rate limit/i.test(err) || /rate limit/i.test(message)) return { ok: false, reason: 'rate_limited', transport: true };
  if (/auth login|not logged|authenticat|bad credentials|HTTP 401/i.test(err + message)) return { ok: false, reason: 'gh_not_authenticated', transport: true };
  // A 403 that is not a rate limit is a permission on this one endpoint; later calls may still work.
  if (httpStatus === '403' || /\(HTTP 403\)/.test(err)) return { ok: false, reason: 'forbidden', transport: false };
  if (/could not resolve|dial tcp|connect|network|timed? ?out|proxy|HTTP 407|HTTP 5\d\d/i.test(err)) return { ok: false, reason: 'network_unavailable', transport: true };
  return { ok: false, reason: 'gh_failed', transport: false };
}

function ghRunner(cwd) {
  const env = { ...process.env, GH_PROMPT_DISABLED: '1', GH_NO_UPDATE_NOTIFIER: '1', NO_COLOR: '1', GH_PAGER: '' };
  return (endpoint) => classifyGhResult(spawnSync('gh', ['api', '-X', 'GET', '-H', 'Accept: application/vnd.github+json', endpoint], {
    cwd, env, encoding: 'utf8', timeout: GH_TIMEOUT_MS, maxBuffer: 32 * 1024 * 1024, windowsHide: true,
  }));
}

/**
 * Status a stretch of handoff text states: pending, merged, closed, ambiguous (pending words and merged or
 * closed words together) or unstated. "merged" or "squash" beats "closed" ("merged and closed" is merged).
 */
function classifyClaim(text) {
  const t = String(text);
  const rest = t.replace(PENDING_WORDS, ' ');
  const pending = rest !== t || PENDING_CAPS.test(t);
  const plain = rest.replace(NEUTRAL_WORDS, ' ');
  const done = MERGED_WORDS.test(plain) ? 'merged' : (CLOSED_WORDS.test(plain) ? 'closed' : null);
  if (pending && done) return 'ambiguous';
  if (pending) return 'pending';
  return done || 'unstated';
}

/** { start, end } of the sentence of `line` that contains character `index`. */
function sentenceBounds(line, index) {
  const re = /[.;!?](?=\s|$)/g;
  let start = 0;
  let m;
  while ((m = re.exec(line)) !== null) {
    const end = m.index + 1;
    if (index < end) return { start, end };
    start = end;
  }
  return { start, end: line.length };
}

/** The claim, sentence and excerpt for a reference at [index, index + length) in `line`. */
function claimAt(line, index, length) {
  const { start, end } = sentenceBounds(line, index);
  // The reference's own text is left out, so a branch named `docs/x-draft` does not count as "draft".
  const near = `${line.slice(Math.max(start, index - WINDOW), index)} ${line.slice(index + length, Math.min(end, index + length + WINDOW))}`;
  return { sentence: start, claim: classifyClaim(near), excerpt: clean(line.slice(start, end)) };
}

function validBranch(b) {
  return typeof b === 'string' && /^[A-Za-z0-9._/-]+$/.test(b) && !b.startsWith('-') && !b.includes('..') && !b.includes('//') && !b.endsWith('/') && !b.endsWith('.lock');
}

/**
 * PR, issue, bare-number, backticked-SHA and backticked-branch references in handoff text.
 * A pull reference is "PR #N" / "PRs #N, #M" (this repository) or a <host>/<owner>/<repo>/pull/N link (that
 * repository; a host other than github.com is never this repository). A bare /pull/N path with no
 * repository is not read. "issue #N" is an issue; any other #N is
 * bare. Mentions are kept per sentence, so two statements about one PR on one line are both kept, and a
 * Markdown label and its URL in one sentence count once.
 */
function extractReferences(text) {
  const lines = String(text).split(/\r?\n/);
  const pulls = new Map();
  const issues = new Map();
  const bare = new Map();
  const shas = new Map();
  const branches = new Map();
  const add = (map, key, entry, extra) => {
    if (!map.has(key)) map.set(key, { ...extra, mentions: [] });
    const list = map.get(key).mentions;
    if (!list.some((e) => e.line === entry.line && e.sentence === entry.sentence)) list.push(entry);
  };
  // Labels that the document defines as reference links ([label]: target), for shortcut links.
  const defined = new Set(lines.map((l) => /^\s{0,3}\[([^\]\n]+)\]:/.exec(l)).filter(Boolean).map((d) => d[1].trim().toLowerCase()));
  lines.forEach((line, i) => {
    const lineNo = i + 1;
    const claimed = new Set();
    // Any host's /<owner>/<repo>/pull/N link names its repository: github.com links by owner/repo, other
    // hosts (GitHub Enterprise and the like) with the host in front, so they never match the target.
    // An explicit port is part of the host, so github.com:8443 is another host too.
    const pullRe = /\bPRs?\s*#(\d{1,7})\b|(?:https?:\/\/)?(?:[^\s/@()[\]]+@)?((?:www\.)?[A-Za-z0-9.-]+\.[A-Za-z]{2,}(?::\d{1,5})?)\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/pull\/(\d{1,7})\b/gi;
    const found = [];
    let m;
    while ((m = pullRe.exec(line)) !== null) {
      const at = m.index;
      let linkRepo = null;
      if (m[5]) {
        const host = m[2].toLowerCase().replace(/^www\./, '');
        const slug = `${m[3]}/${m[4]}`.replace(/\.git$/i, '');
        linkRepo = host === 'github.com' ? slug : `${host}/${slug}`;
      }
      found.push({ n: Number(m[1] || m[5]), repo: linkRepo, at, len: m[0].length, label: Boolean(m[1]) });
      if (m[1]) {
        claimed.add(m.index + m[0].length - m[1].length - 1);
        // "PRs #361, #362 and #363": each listed number is a pull reference too.
        const more = /\s*(?:,|\/|&|\band\b|\bor\b)\s*#(\d{1,7})\b/y;
        more.lastIndex = m.index + m[0].length;
        let c;
        while ((c = more.exec(line)) !== null) {
          const hash = c.index + c[0].length - c[1].length - 1;
          claimed.add(hash);
          found.push({ n: Number(c[1]), repo: null, at: hash, len: c[1].length + 1, label: true });
          pullRe.lastIndex = more.lastIndex;
        }
      }
    }
    // Link text on the line and where its target is: a Markdown inline link [text](target "title") (title,
    // <target> and a missing ")" included), a reference link [text][ref] or [text][], a shortcut [text] that
    // the document defines, and an HTML <a href>. A reference or shortcut target is never read here, so its
    // span is empty and a label inside it is unidentified.
    const mdLinks = [];
    const mdRe = /\[([^\]\n]*)\](?:\(([^)\n]*)\)?|\[([^\]\n]*)\])?/g;
    while ((m = mdRe.exec(line)) !== null) {
      const textStart = m.index + 1;
      const textEnd = textStart + m[1].length;
      if (m[2] !== undefined) mdLinks.push({ textStart, textEnd, urlStart: textEnd + 2, urlEnd: textEnd + 2 + m[2].length });
      else if (m[3] !== undefined || defined.has(m[1].trim().toLowerCase())) mdLinks.push({ textStart, textEnd, urlStart: 0, urlEnd: 0 });
    }
    const aRe = /<a\b([^>]*)>(.*?)(?:<\/a>|$)/gi;
    while ((m = aRe.exec(line)) !== null) {
      const textStart = m.index + m[0].indexOf('>') + 1;
      mdLinks.push({ textStart, textEnd: textStart + m[2].length, urlStart: m.index, urlEnd: textStart });
    }
    for (const f of found) {
      // A "PR #N" label takes the repository of a <host>/<owner>/<repo>/pull/N link in the same sentence,
      // so "[PR #101](https://github.com/another/project/pull/101)" is that repository's #101, not ours.
      // Fail-safe: a label whose link the tool cannot read (a Markdown link to anything but a parsed pull
      // link of that number, or a /pull/N or /pulls/N on the line that did not parse) has no known
      // repository, so it is listed as unidentified and local evidence never certifies it.
      let { repo } = f;
      let unidentified = false;
      if (f.label) {
        const b = sentenceBounds(line, f.at);
        const inSentence = (o) => sentenceBounds(line, o.at).start === b.start;
        const link = found.find((o) => o.repo && o.n === f.n && inSentence(o));
        const md = mdLinks.find((l) => f.at >= l.textStart && f.at < l.textEnd);
        const mdOk = !md || found.some((o) => o.repo && o.n === f.n && o.at >= md.urlStart && o.at < md.urlEnd);
        // Any /pull/N or /pulls/N on the line that no parsed link covers (sentence splitting can cut a link).
        const strayRe = new RegExp(`/pulls?/${f.n}(?!\\d)`, 'gi');
        let sm;
        let stray = false;
        while (!stray && (sm = strayRe.exec(line)) !== null) {
          const at0 = sm.index;
          stray = !found.some((o) => o.repo && at0 >= o.at && at0 < o.at + o.len);
        }
        if (link && mdOk) repo = link.repo;
        else if (!mdOk || stray) unidentified = true;
      }
      if (unidentified) repo = UNIDENTIFIED_LINK;
      add(pulls, `${repo ? repo.toLowerCase() : ''}#${f.n}`, { line: lineNo, ...claimAt(line, f.at, f.len) }, { number: f.n, repo });
    }
    const hashRe = /(^|[^\w&])#(\d{1,7})\b/g;
    while ((m = hashRe.exec(line)) !== null) {
      const at = m.index + m[1].length;
      if (claimed.has(at)) continue;
      const n = Number(m[2]);
      const entry = { line: lineNo, sentence: sentenceBounds(line, at).start };
      if (/\bissues?\s*$/i.test(line.slice(Math.max(0, at - 12), at))) add(issues, n, entry, { number: n });
      else add(bare, n, entry, { number: n });
    }
    const shaRe = /`([0-9a-f]{7,40})`/g;
    while ((m = shaRe.exec(line)) !== null) add(shas, m[1], { line: lineNo, sentence: sentenceBounds(line, m.index).start }, { sha: m[1] });
    // A backticked branch name: a known prefix, no file extension at the end (so docs/x.md is a path).
    const branchRe = /`([A-Za-z0-9._/-]+)`/g;
    while ((m = branchRe.exec(line)) !== null) {
      const b = m[1];
      if (BRANCH_PREFIX.test(b) && !/\.[A-Za-z0-9]{1,5}$/.test(b) && validBranch(b)) add(branches, b, { line: lineNo, ...claimAt(line, m.index, m[0].length) }, { name: b });
    }
  });
  const byNumber = (a, b) => a.number - b.number || String(a.repo || '').localeCompare(String(b.repo || ''));
  return {
    pulls: [...pulls.values()].sort(byNumber),
    issues: [...issues.values()].sort(byNumber),
    bare: [...bare.values()].sort(byNumber),
    shas: [...shas.values()],
    branches: [...branches.values()],
    lanes: [...new Set((String(text).match(/lane-[A-Za-z0-9._-]+\.md/g) || []))],
  };
}

/** Pull numbers a squash subject `... (#N)` or a merge commit `Merge pull request #N` names. */
function mergeEvidenceFromLog(stdout) {
  const map = new Map();
  for (const rec of String(stdout).split('\n')) {
    if (!rec) continue;
    const parts = rec.split('\0');
    const sha = parts[0];
    const subject = parts.length > 1 ? parts[parts.length - 1] : '';
    const m = /\(#(\d+)\)\s*$/.exec(subject) || /^Merge pull request #(\d+)\b/.exec(subject);
    if (m && !map.has(Number(m[1]))) map.set(Number(m[1]), { commit: sha, subject: clean(subject) });
  }
  return map;
}

function parsePorcelain(stdout) {
  const parts = String(stdout).split('\0');
  const out = { staged: 0, unstaged: 0, untracked: 0, conflicted: 0, paths: [] };
  for (let i = 0; i < parts.length; i += 1) {
    const e = parts[i];
    if (e.length < 4) continue;
    const x = e[0];
    const y = e[1];
    const p = e.slice(3);
    if (x === 'R' || x === 'C') i += 1; // the original path follows as its own entry
    if (x === '?' && y === '?') out.untracked += 1;
    else if (/^(DD|AU|UD|UA|DU|AA|UU)$/.test(x + y)) out.conflicted += 1;
    else {
      if (x !== ' ') out.staged += 1;
      if (y !== ' ') out.unstaged += 1;
    }
    if (out.paths.length < MAX_LISTED_PATHS) out.paths.push(`${x}${y} ${clean(p)}`);
  }
  out.total = out.staged + out.unstaged + out.untracked + out.conflicted;
  out.clean = out.total === 0;
  return out;
}

function unknown(reason, extra) {
  return { status: 'unknown', reason, ...(extra || {}) };
}

/** The unknown fact for a gh call that failed or answered with the wrong shape. */
function ghUnknown(r) {
  return unknown(r.ok ? 'invalid_response' : r.reason, r.observedAt ? { observedAt: r.observedAt } : undefined);
}

const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
// An ISO 8601 UTC or offset timestamp whose fields are a real calendar date and time. Date.parse alone is
// not enough: some engines roll 2026-02-30 forward to March 2 instead of rejecting it.
function isTimestamp(v) {
  const m = typeof v === 'string' && /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(?:Z|[+-](\d{2}):(\d{2}))$/.exec(v);
  if (!m) return false;
  const [y, mo, d, h, mi, se] = m.slice(1, 7).map(Number);
  const daysInMonth = mo >= 1 && mo <= 12 ? new Date(Date.UTC(y, mo, 0)).getUTCDate() : 0;
  const offsetOk = m[7] === undefined || (Number(m[7]) <= 23 && Number(m[8]) <= 59);
  return d >= 1 && d <= daysInMonth && h <= 23 && mi <= 59 && se <= 59 && offsetOk;
}

/**
 * merged, open or closed_unmerged from a REST pull object, or null when it lacks what that decision needs:
 * an integer number (the expected one, when given), state open or closed, and a merged_at field that is
 * null, or a valid timestamp on a closed pull. A closed pull without merged_at is not assumed unmerged,
 * and an open pull with a merge time, or a merge time that is not a timestamp, is malformed.
 */
function pullStateOf(p, expectedNumber) {
  if (!p || typeof p !== 'object' || !Number.isInteger(p.number)) return null;
  if (expectedNumber !== undefined && p.number !== expectedNumber) return null;
  if (p.state !== 'open' && p.state !== 'closed') return null;
  if (!hasOwn(p, 'merged_at')) return null;
  if (p.merged_at === null) return p.state === 'open' ? 'open' : 'closed_unmerged';
  // A merge needs a real timestamp on a closed pull; anything else is contradictory or malformed.
  if (p.state !== 'closed' || !isTimestamp(p.merged_at)) return null;
  return 'merged';
}

const headRepoOf = (p) => (p && p.head && p.head.repo && typeof p.head.repo.full_name === 'string' ? p.head.repo.full_name : null);
const HEX40 = /^[0-9a-f]{40}$/;

/**
 * Collect every fact. `git(args)` and `gh(endpoint)` are injectable for tests; `now()` returns ISO time.
 * Throws { code: 'NOT_A_GIT_WORK_TREE' | 'GIT_NOT_INSTALLED' } when cwd is not inside a work tree.
 */
function collectFacts({ cwd, git, gh, offline = false, repo = null, handoff = null, now = () => new Date().toISOString() }) {
  const startedAt = now();
  const top = git(['rev-parse', '--show-toplevel']);
  if (!top.ok) {
    const e = new Error(top.error === 'git_not_installed' ? 'git is not installed' : 'not inside a Git work tree');
    e.code = top.error === 'git_not_installed' ? 'GIT_NOT_INSTALLED' : 'NOT_A_GIT_WORK_TREE';
    throw e;
  }
  const toplevel = top.stdout.trim();
  const line1 = (r) => r.stdout.split('\n')[0].trim();
  // A command that git ran and that exited 1 with --quiet/--verify means "absent"; anything else is unknown.
  const absent = (r) => !r.error && r.status === 1;
  const failure = (r, fallback) => (r.error ? r.error : fallback);
  const refState = (ref) => {
    const r = git(['rev-parse', '--verify', '--quiet', ref]);
    return r.ok ? 'yes' : (absent(r) ? 'no' : 'unknown');
  };

  // --- Local Git (nothing fetched) ---
  const g = { toplevel, readsStartedAt: now() };
  const head = git(['rev-parse', '--verify', '--quiet', 'HEAD']);
  const sym = git(['symbolic-ref', '--quiet', 'HEAD']);
  g.headObservedAt = now();
  g.head = head.ok ? line1(head) : null;
  if (!head.ok) g.headReason = absent(head) && sym.ok ? 'no_commits' : failure(head, 'head_unreadable');
  if (sym.ok) {
    g.branch = line1(sym).replace(/^refs\/heads\//, '');
    g.detached = false;
  } else {
    g.branch = null;
    g.detached = absent(sym) ? true : null;
    if (g.detached === null) g.branchReason = failure(sym, 'symbolic_ref_failed');
  }
  const shallow = git(['rev-parse', '--is-shallow-repository']);
  g.shallow = shallow.ok ? line1(shallow) === 'true' : null;
  // A partial clone is marked by extensions.partialClone or by a promisor remote, depending on git's version.
  const partialExt = git(['config', '--get', 'extensions.partialclone']);
  const promisor = git(['config', '--get-regexp', '^remote\\..*\\.promisor$']);
  if (partialExt.ok || promisor.ok) g.partialClone = true;
  else g.partialClone = absent(partialExt) && absent(promisor) ? false : null;

  if (g.head) {
    const up = git(['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}']);
    if (up.ok) {
      g.upstream = { ref: line1(up) };
      const counts = git(['rev-list', '--left-right', '--count', 'HEAD...@{u}']);
      g.upstream.observedAt = now();
      if (counts.ok) {
        const [ahead, behind] = line1(counts).split(/\s+/).map(Number);
        Object.assign(g.upstream, { ahead, behind, basis: 'local remote-tracking ref; not fetched' });
      } else {
        g.upstream.counts = unknown(failure(counts, 'rev_list_failed'));
      }
    } else {
      g.upstream = unknown(!up.error && /no upstream/i.test(up.stderr) ? 'no_upstream' : failure(up, 'upstream_unreadable'), { observedAt: now() });
    }
  } else {
    g.upstream = unknown(g.headReason, { observedAt: now() });
  }

  const fetchPath = git(['rev-parse', '--git-path', 'FETCH_HEAD']);
  if (fetchPath.ok) {
    try {
      g.lastFetchAt = { at: fs.statSync(path.resolve(cwd, line1(fetchPath))).mtime.toISOString(), basis: 'FETCH_HEAD mtime', observedAt: now() };
    } catch (e) {
      g.lastFetchAt = unknown(e && e.code === 'ENOENT' ? 'no_fetch_head' : 'fetch_head_unreadable', { observedAt: now() });
    }
  } else {
    g.lastFetchAt = unknown(failure(fetchPath, 'git_path_failed'), { observedAt: now() });
  }

  const remote = git(['remote', 'get-url', 'origin']);
  const remoteRepo = remote.ok ? parseGithubRemote(line1(remote)) : null;
  g.origin = remote.ok
    ? (remoteRepo ? { repo: slugOf(remoteRepo) } : unknown('origin_not_github'))
    : unknown(!remote.error && remote.status === 2 ? 'no_origin_remote' : failure(remote, 'remote_unreadable'));
  const target = repo || remoteRepo;
  const targetSlug = slugOf(target);
  // Local origin evidence speaks for the target only when origin is that repository.
  const originIsTarget = Boolean(remoteRepo && target && sameRepo(slugOf(remoteRepo), targetSlug));

  // --- GitHub REST (optional): repository first, so its default branch can pick the local ref ---
  let ghDown = null; // first transport-level failure: later calls report it instead of retrying
  const callGh = (endpoint) => {
    if (ghDown) return { ok: false, reason: ghDown, observedAt: now() };
    const r = gh(endpoint);
    if (!r.ok && r.transport) ghDown = r.reason;
    return { ...r, observedAt: now() };
  };
  let github;
  let githubDefault = null;
  if (offline) {
    github = { status: 'disabled', reason: 'offline' };
  } else if (!target) {
    github = unknown(g.origin.reason || 'no_target_repository');
  } else {
    github = { status: 'ok', repo: targetSlug, repoSource: repo ? '--repo' : 'origin remote' };
    const meta = callGh(`repos/${target.owner}/${target.name}`);
    const d = meta.ok ? meta.data : null;
    if (d && sameRepo(d.full_name, targetSlug) && validBranch(d.default_branch)) {
      githubDefault = d.default_branch;
      github.defaultBranch = { name: githubDefault, observedAt: meta.observedAt };
    } else {
      // Without the repository itself (wrong name, moved, no access, no gh) no later call can succeed.
      const reason = d && typeof d.full_name === 'string' && !sameRepo(d.full_name, targetSlug) ? 'repository_moved_or_renamed' : (meta.ok ? 'invalid_response' : meta.reason);
      github = { ...unknown(reason, { observedAt: meta.observedAt }), repo: github.repo, repoSource: github.repoSource };
    }
  }
  if (!originIsTarget && targetSlug && remoteRepo) g.originNote = 'origin is not the target repository: its refs and merge subjects are not used as evidence';

  // Default branch: GitHub's when origin is the target, else origin/HEAD, else origin/master or origin/main.
  let defaultBranch = null;
  let defaultSource = null;
  if (githubDefault && originIsTarget) {
    defaultBranch = githubDefault;
    defaultSource = 'GitHub REST';
  } else {
    const oh = git(['symbolic-ref', '--quiet', 'refs/remotes/origin/HEAD']);
    if (oh.ok && line1(oh).startsWith('refs/remotes/origin/')) {
      defaultBranch = line1(oh).slice('refs/remotes/origin/'.length);
      defaultSource = 'origin/HEAD';
    } else {
      for (const b of ['master', 'main']) {
        if (refState(`refs/remotes/origin/${b}`) === 'yes') {
          defaultBranch = b;
          defaultSource = `guessed (refs/remotes/origin/${b} exists)`;
          break;
        }
      }
    }
  }
  g.defaultBranch = defaultBranch ? { name: defaultBranch, source: defaultSource, observedAt: now() } : unknown('no_default_branch', { observedAt: now() });

  let remoteTip = null;
  let remoteLog = null;
  let logObservedAt = null;
  if (defaultBranch) {
    const ref = `refs/remotes/origin/${defaultBranch}`;
    const exists = refState(ref);
    if (exists === 'yes') {
      // One read serves the tip, the five newest subjects and the merge evidence below.
      remoteLog = git(['log', '-n', String(MERGE_LOG_LIMIT), '--format=%H%x00%cI%x00%s', ref, '--']);
      logObservedAt = now();
      const records = remoteLog.ok ? remoteLog.stdout.split('\n').filter(Boolean).map((r) => r.split('\0')) : [];
      if (records.length && HEX40.test(records[0][0])) {
        const [sha, date] = records[0];
        remoteTip = sha;
        g.remoteDefault = {
          ref: `origin/${defaultBranch}`, sha, committedAt: date, basis: 'local remote-tracking ref; not fetched', observedAt: logObservedAt,
          recentCommits: records.slice(0, 5).map(([h, , subj]) => ({ sha: h.slice(0, 7), subject: clean(subj || '') })),
        };
      } else {
        g.remoteDefault = unknown(failure(remoteLog, 'remote_log_unreadable'), { ref: `origin/${defaultBranch}`, observedAt: logObservedAt });
      }
    } else {
      g.remoteDefault = unknown(exists === 'no' ? 'no_remote_tracking_ref' : 'remote_ref_unreadable', { ref: `origin/${defaultBranch}`, observedAt: now() });
    }
  } else {
    g.remoteDefault = unknown('no_default_branch', { observedAt: now() });
  }

  const readVersion = (text) => {
    try { const v = JSON.parse(text).version; return typeof v === 'string' ? clean(v) : null; } catch { return null; }
  };
  g.packageVersion = {};
  try {
    g.packageVersion.worktree = { version: readVersion(fs.readFileSync(path.join(toplevel, 'package.json'), 'utf8')), observedAt: now() };
  } catch (e) {
    g.packageVersion.worktree = unknown(e && e.code === 'ENOENT' ? 'no_package_json' : 'package_json_unreadable', { observedAt: now() });
  }
  if (remoteTip) {
    const shown = git(['show', `${remoteTip}:package.json`]);
    g.packageVersion.remoteDefault = shown.ok
      ? { version: readVersion(shown.stdout), observedAt: now() }
      : unknown(g.partialClone ? 'object_missing_in_partial_clone' : failure(shown, 'blob_unreadable'), { observedAt: now() });
  }

  const status = git(['status', '--porcelain=v1', '-z', '--untracked-files=normal']);
  g.worktree = status.ok ? { ...parsePorcelain(status.stdout), observedAt: now() } : unknown(failure(status, 'status_failed'), { observedAt: now() });

  let mergeEvidence = new Map();
  if (remoteTip && remoteLog && remoteLog.ok && originIsTarget) {
    mergeEvidence = mergeEvidenceFromLog(remoteLog.stdout);
    g.mergeEvidenceWindow = { ref: `origin/${defaultBranch}`, commits: remoteLog.stdout.split('\n').filter(Boolean).length, limit: MERGE_LOG_LIMIT, shallow: g.shallow, observedAt: logObservedAt };
  } else {
    let reason = 'no_remote_tracking_ref';
    if (remoteTip) reason = targetSlug ? 'origin_is_not_the_target_repository' : 'origin_repository_unknown';
    g.mergeEvidenceWindow = unknown(reason, { observedAt: now() });
  }

  // --- Handoff ---
  const handoffPath = handoff ? path.resolve(cwd, handoff) : path.join(toplevel, DEFAULT_HANDOFF);
  const rel = path.relative(toplevel, handoffPath);
  // A path inside the checkout is shown relative to it; a path outside is never echoed.
  const shown = rel && !rel.startsWith('..') && !path.isAbsolute(rel) ? rel.split(path.sep).join('/') : '(outside the checkout)';
  let handoffFacts;
  let refs = { pulls: [], issues: [], bare: [], shas: [], branches: [], lanes: [] };
  let text = null;
  try {
    text = fs.readFileSync(handoffPath, 'utf8');
  } catch {
    handoffFacts = unknown('handoff_unreadable', { path: clean(shown), observedAt: now() });
  }
  // Pulls of this repository by number; pulls named by another repository's URL are listed, not compared.
  const pullsByNumber = new Map();
  const otherRepoPulls = [];
  if (text !== null) {
    refs = extractReferences(text);
    handoffFacts = {
      path: clean(shown),
      observedAt: now(),
      sha256: crypto.createHash('sha256').update(text).digest('hex').slice(0, 16),
      lines: text.split(/\r?\n/).length,
      lanes: refs.lanes,
    };
    for (const p of refs.pulls) {
      const unidentified = p.repo === UNIDENTIFIED_LINK;
      const ours = !unidentified && (!p.repo || (targetSlug && sameRepo(p.repo, targetSlug)));
      if (!ours) {
        const reason = unidentified ? 'link_not_identified' : targetSlug ? 'another_repository' : 'repository_identity_unknown';
        otherRepoPulls.push({ repo: clean(p.repo), number: p.number, lines: p.mentions.map((x) => x.line), reason });
        continue;
      }
      if (!pullsByNumber.has(p.number)) pullsByNumber.set(p.number, []);
      const list = pullsByNumber.get(p.number);
      for (const m of p.mentions) if (!list.some((e) => e.line === m.line && e.sentence === m.sentence)) list.push(m);
    }
    for (const list of pullsByNumber.values()) list.sort((a, b) => a.line - b.line || a.sentence - b.sentence);
    handoffFacts.otherRepoPulls = otherRepoPulls;

    const last = git(['log', '-1', '--format=%H%x00%cI', '--', handoffPath]);
    handoffFacts.lastCommit = last.ok && last.stdout.trim()
      ? (() => { const [sha, at] = line1(last).split('\0'); return { sha, committedAt: at, basis: g.shallow === false ? 'git log' : 'history may be shallow: may be later than the real last change', observedAt: now() }; })()
      : unknown(last.ok ? 'not_committed_or_not_in_history' : failure(last, 'log_failed'), { observedAt: now() });
    // Tracked or not is asked directly, because status.showUntrackedFiles can hide an untracked file.
    const tracked = git(['ls-files', '--error-unmatch', '--', handoffPath]);
    if (tracked.ok) {
      const st = git(['status', '--porcelain=v1', '--untracked-files=no', '--', handoffPath]);
      handoffFacts.worktree = st.ok ? (st.stdout.trim() ? 'modified' : 'unmodified') : 'unknown';
    } else {
      handoffFacts.worktree = absent(tracked) ? 'untracked' : 'unknown';
    }
    handoffFacts.issues = refs.issues.map((x) => ({ number: x.number, lines: x.mentions.map((m) => m.line) }));
    handoffFacts.bareNumbers = refs.bare.map((x) => ({ number: x.number, lines: x.mentions.map((m) => m.line) }));
    handoffFacts.shas = refs.shas.slice(0, MAX_SHA_REFS).map(({ sha, mentions }) => {
      const out = { sha, lines: [...new Set(mentions.map((x) => x.line))] };
      const v = git(['rev-parse', '--verify', '--quiet', `${sha}^{commit}`]);
      out.observedAt = now();
      if (!v.ok) {
        if (!absent(v)) return { ...out, ...unknown(failure(v, 'rev_parse_failed')) };
        const loud = git(['rev-parse', '--verify', `${sha}^{commit}`]);
        if (/ambiguous/i.test(loud.stderr)) return { ...out, ...unknown('ambiguous_locally') };
        return { ...out, ...unknown(g.shallow === false ? 'not_found_locally' : 'not_found_locally_history_may_be_shallow') };
      }
      out.commit = line1(v);
      const anc = (ref) => {
        if (!ref) return 'unknown';
        const r = git(['merge-base', '--is-ancestor', out.commit, ref]);
        if (r.ok) return 'yes';
        if (absent(r) && g.shallow === false) return 'no';
        return 'unknown';
      };
      out.onRemoteDefault = anc(remoteTip);
      out.onHead = anc(g.head);
      return out;
    });
    if (refs.shas.length > MAX_SHA_REFS) handoffFacts.shasNotChecked = refs.shas.length - MAX_SHA_REFS;
    handoffFacts.branches = refs.branches.slice(0, MAX_BRANCH_LOOKUPS).map(({ name, mentions }) => ({
      name: clean(name),
      lines: [...new Set(mentions.map((x) => x.line))],
      local: refState(`refs/heads/${name}`),
      remoteTracking: refState(`refs/remotes/origin/${name}`),
      observedAt: now(),
    }));
    if (refs.branches.length > MAX_BRANCH_LOOKUPS) handoffFacts.branchesNotChecked = refs.branches.length - MAX_BRANCH_LOOKUPS;
  }

  // --- GitHub: default branch tip, open PRs, each handoff pull reference and branch ---
  const pullNumbers = [...pullsByNumber.keys()].sort((a, b) => a - b);
  const checkedPulls = pullNumbers.slice(0, MAX_PR_LOOKUPS);
  const checkedBranches = refs.branches.slice(0, MAX_BRANCH_LOOKUPS);
  const prState = new Map();
  const branchState = new Map();
  if (github.status === 'ok') {
    const { owner, name } = target;
    const br = callGh(`repos/${owner}/${name}/branches/${encodeURIComponent(githubDefault)}`);
    const tipSha = br.ok && br.data && br.data.name === githubDefault && br.data.commit && HEX40.test(String(br.data.commit.sha)) ? br.data.commit.sha : null;
    github.defaultTip = tipSha ? { sha: tipSha, observedAt: br.observedAt } : ghUnknown(br);
    if (!originIsTarget) github.localRemoteRefMatches = 'unknown (origin is not the target repository)';
    else if (tipSha && remoteTip) github.localRemoteRefMatches = tipSha === remoteTip ? 'yes' : 'no (local origin ref is stale or GitHub moved)';
    else github.localRemoteRefMatches = 'unknown';

    const open = callGh(`repos/${owner}/${name}/pulls?state=open&per_page=100`);
    const openValid = open.ok && Array.isArray(open.data) && open.data.every((p) => pullStateOf(p) === 'open');
    if (openValid) {
      github.openPulls = {
        observedAt: open.observedAt,
        possiblyTruncated: open.data.length >= 100,
        pulls: open.data.map((p) => ({
          number: p.number,
          head: p.head && typeof p.head.ref === 'string' ? clean(p.head.ref) : null,
          headSha: p.head && HEX40.test(String(p.head.sha)) ? p.head.sha : null,
          headRepo: headRepoOf(p) ? clean(headRepoOf(p)) : null,
          draft: p.draft === true,
          updatedAt: typeof p.updated_at === 'string' ? clean(p.updated_at) : null,
        })),
      };
      if (g.branch) {
        // Only a PR whose head is this branch in the target repository is this branch's PR (not a fork's).
        github.currentBranchPulls = open.data
          .filter((p) => p.head && p.head.ref === g.branch && sameRepo(headRepoOf(p), targetSlug))
          .map((p) => ({ number: p.number, headSha: HEX40.test(String(p.head.sha)) ? p.head.sha : null, headMatchesLocal: p.head.sha === g.head ? 'yes' : 'no' }));
      }
    } else {
      github.openPulls = open.ok ? unknown('invalid_response', { observedAt: open.observedAt }) : ghUnknown(open);
    }
    const openNow = new Map(openValid ? open.data.map((p) => [p.number, open.observedAt]) : []);
    checkedPulls.forEach((number) => {
      if (openNow.has(number)) {
        prState.set(number, { source: 'GitHub REST', state: 'open', mergedAt: null, observedAt: openNow.get(number), basis: 'open PR list' });
        return;
      }
      const r = callGh(`repos/${owner}/${name}/pulls/${Number(number)}`);
      const state = r.ok ? pullStateOf(r.data, number) : null;
      prState.set(number, state
        ? { source: 'GitHub REST', state, mergedAt: r.data.merged_at || null, observedAt: r.observedAt }
        : ghUnknown(r));
    });
    if (pullNumbers.length > MAX_PR_LOOKUPS) github.pullsNotLookedUp = pullNumbers.slice(MAX_PR_LOOKUPS);
    checkedBranches.forEach(({ name: b }) => {
      const enc = encodeURIComponent(b);
      const exists = callGh(`repos/${owner}/${name}/branches/${enc}`);
      let onGithub;
      if (exists.ok) onGithub = exists.data && exists.data.name === b ? 'yes' : 'unknown (invalid_response)';
      else onGithub = exists.reason === 'not_found' ? 'no (deleted or never pushed)' : `unknown (${exists.reason})`;
      const list = callGh(`repos/${owner}/${name}/pulls?state=all&head=${encodeURIComponent(`${owner}:${b}`)}&per_page=10`);
      const valid = list.ok && Array.isArray(list.data) && list.data.every((p) => pullStateOf(p) && p.head && p.head.ref === b && sameRepo(headRepoOf(p), targetSlug));
      const base = { onGithub, onGithubObservedAt: exists.observedAt };
      if (valid) {
        // Newest first: compare() takes the first REST entry, so a reused branch is judged by its latest PR.
        branchState.set(b, {
          ...base,
          observedAt: list.observedAt,
          pulls: list.data.map((p) => ({ source: 'GitHub REST', number: p.number, state: pullStateOf(p), mergedAt: p.merged_at || null, observedAt: list.observedAt })).sort((x, y) => y.number - x.number),
        });
      } else {
        branchState.set(b, { ...base, ...(list.ok ? unknown('invalid_response', { observedAt: list.observedAt }) : ghUnknown(list)) });
      }
    });
    if (ghDown) {
      github.status = 'partial';
      github.reason = ghDown;
    }
  }

  // --- Comparisons: handoff claims vs observed evidence ---
  const comparisons = [];
  const ghReason = github.status === 'ok' || github.status === 'partial' ? 'not_looked_up' : (github.reason || 'github_unavailable');
  // REST is the authority when it answered; git history and older PRs on a branch are corroboration.
  // A git merge subject that contradicts REST is reported as conflicting, not as a mismatch.
  const supports = { pending: ['open'], merged: ['merged'], closed: ['merged', 'closed_unmerged'] };
  const compare = (base, claim, evidence, unknownBecause) => {
    if (claim === 'unstated' || claim === 'ambiguous') return { ...base, claim, verdict: 'not_compared', evidence };
    const rest = evidence.find((e) => e.source === 'GitHub REST');
    const gitMerged = evidence.find((e) => e.source.startsWith('git ') && e.state === 'merged');
    if (rest && gitMerged && rest.state !== 'merged') return { ...base, claim, verdict: 'conflicting_evidence', evidence };
    const decisive = rest || gitMerged;
    if (!decisive) return { ...base, claim, verdict: 'unknown', evidence, unknownBecause };
    return { ...base, claim, verdict: supports[claim].includes(decisive.state) ? 'consistent' : 'mismatch', evidence };
  };
  const gitUnknown = g.mergeEvidenceWindow.status === 'unknown'
    ? g.mergeEvidenceWindow.reason
    : `no merge subject in the last ${MERGE_LOG_LIMIT} commits of origin/${defaultBranch}${g.shallow === false ? '' : ' (history may be shallow)'}`;
  for (const number of pullNumbers) {
    const rest = prState.get(number);
    const gitEv = mergeEvidence.get(number);
    const evidence = [];
    if (rest && rest.state) evidence.push(rest);
    if (gitEv) evidence.push({ source: `git origin/${defaultBranch}`, state: 'merged', commit: gitEv.commit, subject: gitEv.subject, observedAt: logObservedAt });
    const because = { github: rest ? (rest.reason || 'no_state') : ghReason, git: gitUnknown };
    for (const m of pullsByNumber.get(number)) comparisons.push(compare({ kind: 'pr', ref: `#${number}`, pr: number, line: m.line, excerpt: m.excerpt }, m.claim, evidence, because));
  }
  for (const { name: b, mentions } of checkedBranches) {
    const st = branchState.get(b);
    const evidence = st && st.pulls ? st.pulls : [];
    const because = { github: st ? (st.reason || (st.pulls && !st.pulls.length ? 'no_pr_for_branch' : 'no_state')) : ghReason, git: 'git does not record which branch a squash merge came from' };
    for (const m of mentions) comparisons.push(compare({ kind: 'branch', ref: clean(b), line: m.line, excerpt: m.excerpt }, m.claim, evidence, because));
  }
  if (github.status === 'ok' || github.status === 'partial') {
    github.pulls = checkedPulls.map((number) => ({ number, ...prState.get(number) }));
    github.branches = checkedBranches.map(({ name: b }) => ({ name: clean(b), ...branchState.get(b) }));
  }

  const headAfter = git(['rev-parse', '--verify', '--quiet', 'HEAD']);
  const finishedAt = now();
  const headNow = headAfter.ok ? line1(headAfter) : null;
  const count = (v) => comparisons.filter((c) => c.verdict === v).length;
  return sanitize({
    tool: 'sprint-facts',
    schema: 2,
    atomic: false,
    note: 'Every fact carries the observedAt of the read that produced it; this is not an atomic snapshot. Unknown means the evidence was missing or unreadable, not that the state is current. Interpretation and sprint assignment are left to the reader.',
    startedAt,
    finishedAt,
    provenance: { toplevel, platform: process.platform, node: process.version, offline, target: targetSlug, targetSource: repo ? '--repo' : remoteRepo ? 'origin' : null, nothingFetched: true, nothingWritten: true },
    git: { ...g, headChangedDuringRun: headNow !== g.head, headRereadAt: finishedAt },
    handoff: handoffFacts,
    github,
    comparisons,
    summary: { mismatch: count('mismatch'), conflictingEvidence: count('conflicting_evidence'), unknown: count('unknown'), consistent: count('consistent'), notCompared: count('not_compared') },
  });
}

/**
 * The one output gate: every string in the finished facts, whatever field it sits in, passes through
 * redact(). Per-field clean() calls only shorten text; this walk is what keeps credentials out of both
 * formats, so a new field cannot skip it.
 */
function sanitize(v) {
  if (typeof v === 'string') return redact(v);
  if (Array.isArray(v)) return v.map(sanitize);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, sanitize(x)]));
  return v;
}

function fmtUnknown(v) {
  return `unknown (${v.reason})`;
}

/** Human-readable report. Every unknown names its reason. */
function formatText(f) {
  const out = [];
  const state = (e) => `${e.state}${e.mergedAt ? ` ${e.mergedAt}` : ''}`;
  const g = f.git;
  out.push('Sprint facts: read-only, nothing fetched or written; each fact has its own read time, not an atomic snapshot.');
  out.push(`Run ${f.startedAt} to ${f.finishedAt} on ${f.provenance.platform}, Node ${f.provenance.node}.`);
  out.push(f.provenance.target
    ? `Target repository: ${f.provenance.target} (from ${f.provenance.targetSource})`
    : 'Target repository: unknown (origin is not GitHub and no --repo)');
  out.push('');
  out.push(`Git (local), reads from ${g.readsStartedAt}`);
  out.push(`  checkout: ${g.toplevel}`);
  const branch = g.detached === true ? '(detached HEAD)' : (g.branch || `unknown (${g.branchReason})`);
  out.push(`  branch: ${branch}   HEAD: ${g.head || `unknown (${g.headReason})`} at ${g.headObservedAt}${g.shallow ? '   shallow clone' : ''}${g.partialClone ? '   partial clone' : ''}`);
  if (g.headChangedDuringRun) out.push('  HEAD changed during this run: re-run before relying on these facts.');
  out.push(g.upstream.status === 'unknown' ? `  upstream: ${fmtUnknown(g.upstream)}` : `  upstream: ${g.upstream.ref}, ahead ${g.upstream.ahead ?? '?'}, behind ${g.upstream.behind ?? '?'} (${g.upstream.basis || 'counts unknown'})`);
  out.push(g.lastFetchAt.status === 'unknown' ? `  last fetch: ${fmtUnknown(g.lastFetchAt)}` : `  last fetch: ${g.lastFetchAt.at} (${g.lastFetchAt.basis})`);
  if (g.originNote) out.push(`  ${g.originNote}`);
  out.push(g.defaultBranch.status === 'unknown' ? `  default branch: ${fmtUnknown(g.defaultBranch)}` : `  default branch: ${g.defaultBranch.name} (${g.defaultBranch.source})`);
  if (g.remoteDefault.status === 'unknown') out.push(`  ${g.remoteDefault.ref || 'remote default'}: ${fmtUnknown(g.remoteDefault)}`);
  else {
    out.push(`  ${g.remoteDefault.ref}: ${g.remoteDefault.sha}, committed ${g.remoteDefault.committedAt} (${g.remoteDefault.basis}, read ${g.remoteDefault.observedAt})`);
    for (const c of g.remoteDefault.recentCommits || []) out.push(`    ${c.sha} ${c.subject}`);
  }
  const ver = (v) => (!v ? null : (v.status === 'unknown' ? fmtUnknown(v) : (v.version || 'none')));
  out.push(`  package.json version: worktree ${ver(g.packageVersion.worktree)}${g.packageVersion.remoteDefault ? `, ${g.remoteDefault.ref} ${ver(g.packageVersion.remoteDefault)}` : ''}`);
  if (g.worktree.status === 'unknown') out.push(`  worktree: ${fmtUnknown(g.worktree)}`);
  else {
    const w = g.worktree;
    out.push(`  worktree at ${w.observedAt}: ${w.clean ? 'clean' : `dirty: ${w.staged} staged, ${w.unstaged} unstaged, ${w.untracked} untracked, ${w.conflicted} conflicted`}`);
    for (const p of w.paths) out.push(`    ${p}`);
    if (w.total > w.paths.length) out.push(`    … ${w.total - w.paths.length} more`);
  }
  out.push('');
  const h = f.handoff;
  if (h.status === 'unknown') out.push(`Handoff ${h.path}: ${fmtUnknown(h)}`);
  else {
    out.push(`Handoff ${h.path} read ${h.observedAt}: ${h.lines} lines, sha256 ${h.sha256}, worktree ${h.worktree}`);
    out.push(h.lastCommit.status === 'unknown' ? `  last commit: ${fmtUnknown(h.lastCommit)}` : `  last commit: ${h.lastCommit.sha} ${h.lastCommit.committedAt} (${h.lastCommit.basis})`);
    if (h.lanes.length) out.push(`  lane files named: ${h.lanes.join(', ')}`);
    for (const s of h.shas) {
      out.push(s.status === 'unknown'
        ? `  sha ${s.sha} (line ${s.lines.join(', ')}): ${fmtUnknown(s)}`
        : `  sha ${s.sha} (line ${s.lines.join(', ')}): on origin default ${s.onRemoteDefault}, on HEAD ${s.onHead}`);
    }
    if (h.shasNotChecked) out.push(`  … ${h.shasNotChecked} more SHAs not checked`);
    for (const b of h.branches) out.push(`  branch ${b.name} (line ${b.lines.join(', ')}): local ${b.local}, origin ref ${b.remoteTracking}`);
    if (h.branchesNotChecked) out.push(`  … ${h.branchesNotChecked} more branches not checked`);
    for (const p of h.otherRepoPulls) out.push(`  PR ${p.repo}#${p.number} (line ${p.lines.join(', ')}): not compared (${p.reason})`);
    if (h.issues.length) out.push(`  issues: ${h.issues.map((i) => `#${i.number}`).join(', ')}`);
    if (h.bareNumbers.length) out.push(`  other #numbers (not looked up; may be alerts or issues): ${h.bareNumbers.map((i) => `#${i.number}`).join(', ')}`);
  }
  out.push('');
  const gh = f.github;
  if (gh.status === 'disabled') out.push('GitHub: not read (--offline)');
  else if (!gh.repo) out.push(`GitHub: ${fmtUnknown(gh)}`);
  else {
    out.push(`GitHub ${gh.repo} via REST (${gh.repoSource}), status ${gh.status}${gh.reason ? ` (${gh.reason})` : ''}`);
    if (gh.defaultTip) out.push(gh.defaultTip.status === 'unknown' ? `  default branch tip: ${fmtUnknown(gh.defaultTip)}` : `  default branch tip: ${gh.defaultTip.sha} at ${gh.defaultTip.observedAt}; local origin ref matches: ${gh.localRemoteRefMatches}`);
    if (gh.openPulls) {
      if (gh.openPulls.status === 'unknown') out.push(`  open PRs: ${fmtUnknown(gh.openPulls)}`);
      else {
        out.push(`  open PRs at ${gh.openPulls.observedAt}: ${gh.openPulls.pulls.length}${gh.openPulls.possiblyTruncated ? ' (first page only; may be more)' : ''}`);
        for (const p of gh.openPulls.pulls) out.push(`    #${p.number} ${p.head || '?'} ${p.headSha ? p.headSha.slice(0, 12) : ''}${p.draft ? ' draft' : ''}`);
      }
    }
    for (const p of gh.currentBranchPulls || []) out.push(`  this branch's PR: #${p.number}, head ${p.headSha}, matches local HEAD: ${p.headMatchesLocal}`);
    for (const p of gh.pulls || []) out.push(p.status === 'unknown' ? `  PR #${p.number}: ${fmtUnknown(p)}` : `  PR #${p.number}: ${state(p)} (observed ${p.observedAt})`);
    if (gh.pullsNotLookedUp) out.push(`  not looked up (limit ${MAX_PR_LOOKUPS}): ${gh.pullsNotLookedUp.map((n) => `#${n}`).join(', ')}`);
    for (const b of gh.branches || []) {
      const prs = b.pulls ? (b.pulls.length ? b.pulls.map((p) => `#${p.number} ${state(p)}`).join(', ') : 'no PR') : fmtUnknown(b);
      out.push(`  branch ${b.name}: on GitHub ${b.onGithub}; PRs: ${prs}`);
    }
  }
  out.push('');
  out.push('Handoff statements vs evidence (status words near a PR or branch reference)');
  const shownRows = f.comparisons.filter((c) => c.verdict !== 'not_compared');
  if (!shownRows.length) out.push('  (no reference with a status word nearby)');
  for (const c of shownRows) {
    const ev = c.evidence.map((e) => `${e.source}: ${e.number ? `#${e.number} ` : ''}${state(e)}${e.commit ? ` ${e.commit.slice(0, 12)}` : ''}`).join('; ');
    const why = c.unknownBecause ? `GitHub ${c.unknownBecause.github}; git ${c.unknownBecause.git}` : ev;
    out.push(`  ${c.verdict.toUpperCase()} ${c.kind === 'pr' ? 'PR' : 'branch'} ${c.ref} line ${c.line}: handoff says ${c.claim} ("${c.excerpt}"); ${why}`);
  }
  const nc = f.comparisons.filter((c) => c.verdict === 'not_compared');
  if (nc.length) out.push(`  not compared (no status word nearby, or both kinds): ${[...new Set(nc.map((c) => c.ref))].join(', ')}`);
  out.push('');
  out.push(`Summary: ${f.summary.mismatch} mismatch, ${f.summary.conflictingEvidence} conflicting evidence, ${f.summary.unknown} unknown, ${f.summary.consistent} consistent, ${f.summary.notCompared} not compared.`);
  return `${out.join('\n')}\n`;
}

function main(argv) {
  const opts = parseArgs(argv);
  if (opts.error) {
    process.stderr.write(`sprint-facts: ${opts.error}\n${USAGE}\n`);
    return 2;
  }
  if (opts.help) {
    process.stdout.write(`${USAGE}\n`);
    return 0;
  }
  const cwd = process.cwd();
  let facts;
  try {
    facts = collectFacts({ cwd, git: gitRunner(cwd), gh: ghRunner(cwd), offline: opts.offline, repo: opts.repo, handoff: opts.handoff });
  } catch (e) {
    // Fixed messages only: an unexpected error's text could carry a path or a value from the environment.
    const known = { NOT_A_GIT_WORK_TREE: 'not inside a Git work tree', GIT_NOT_INSTALLED: 'git is not installed' };
    process.stderr.write(e && known[e.code] ? `sprint-facts: ${e.code}: ${known[e.code]}\n` : 'sprint-facts: FAILED: unexpected error\n');
    return 1;
  }
  process.stdout.write(opts.json ? `${JSON.stringify(facts, null, 2)}\n` : formatText(facts));
  return 0;
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));

module.exports = {
  GIT_GUARD_ARGS, GIT_GUARD_ENV,
  parseArgs, parseGithubRemote, redact, classifyClaim, classifyGhResult, extractReferences, mergeEvidenceFromLog,
  parsePorcelain, pullStateOf, sanitize, collectFacts, formatText, gitInvocation, gitRunner, main,
};
