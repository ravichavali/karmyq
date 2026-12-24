#!/usr/bin/env node
/**
 * Sprint 161 (framework pilot): print read-only Git, handoff and optional GitHub facts for sprint
 * orientation and handoff reconciliation. The agent writes the prose and decides what the facts mean;
 * this tool only reports what it observed, where from, and when.
 *
 * Read-only by construction:
 *  - Git: only read commands (rev-parse, symbolic-ref, log, status, show, merge-base, remote get-url,
 *    rev-list). Never fetch, never write refs or config. `GIT_OPTIONAL_LOCKS=0` stops `git status` from
 *    refreshing the index, so the run leaves `.git` untouched.
 *  - GitHub: REST GETs through `gh api -X GET` only (no GraphQL). Owner, repository and PR numbers are
 *    validated before they enter an endpoint. Error bodies and stderr are never printed; an unavailable
 *    fact carries a reason code.
 *  - Files: reads the handoff (and package.json) once; writes nothing.
 *
 * Not an atomic snapshot: each fact is read separately and carries its own observedAt. HEAD is read
 * again at the end so a checkout that moved during the run is reported, not hidden.
 *
 * Mismatch vs unknown:
 *  - mismatch: a handoff sentence states a PR's or branch's status (pending, merged or closed; keywords
 *    below) and the observed state contradicts it, such as "pending" while GitHub REST, or a `(#N)` squash
 *    subject on the default branch when REST did not answer, shows it merged. REST evidence alone is enough
 *    and decides when it answered; a branch is judged by its newest PR.
 *  - conflicting_evidence: REST and a git merge subject disagree (the subject may cite an issue number).
 *  - unknown: the evidence is missing or unreadable (no gh, not signed in, network, timeout, no
 *    remote-tracking ref, shallow history without the commit). Missing evidence is never reported as
 *    consistent or current. Git history can prove a merge but never that a PR is still open.
 *
 * CLI:  node scripts/sprint-facts.js [--json] [--offline] [--repo <owner>/<name>] [--handoff <path>]
 * Exit: 0 report printed (mismatches and unknowns are facts, not failures)
 *       1 operational failure (not inside a Git work tree), one line on stderr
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
const MAX_SHA_REFS = 40;
const MAX_LISTED_PATHS = 20;
const EXCERPT_MAX = 140;

const USAGE = 'usage: node scripts/sprint-facts.js [--json] [--offline] [--repo <owner>/<name>] [--handoff <path>]';

// Status words a handoff sentence uses near a PR or branch reference. Keyword matching, not
// interpretation: only words within WINDOW characters of the reference, in the same sentence, count, and
// a window with words from both lists is "ambiguous" (listed, not compared); a pending phrase
// such as "not merged" or "will be merged" is taken out before the merged and closed words are matched. "open" counts only as a
// state ("is open", "still open", "open PR", "(open)"), so "open calls" or `x.open` do not; "NEXT" counts
// only in capitals (the "PR N NEXT" form), so "next build" does not.
const PENDING_WORDS = /\b(?:when|once|after|until) (?:it|this|that|the PR|PR #\d+) (?:merges|is merged|lands)\b|\b(?:will|should|can|must|may|would|could) (?:be )?(?:merged|squashed|closed|merge|squash|close)\b|\b(pending|awaiting|awaits|in review|under review|not merged|unmerged|not yet merged|ready to merge|ready for merge|to be merged|draft)\b|\b(is|are|still|remains?)\s+open\b|\bopen\s+PRs?\b|\(open\)/gi;
const PENDING_CAPS = /\bNEXT\b/;
const MERGED_WORDS = /\b(merged|squash|squashed)\b/i;
const CLOSED_WORDS = /\bclosed\b/i;
// Removed before the merged test, so "closed without merging" reads as closed, not merged.
const NEUTRAL_WORDS = /\bwithout (?:being )?merg(?:ing|ed)\b/gi;
const WINDOW = 80;
const BRANCH_PREFIX = /^(feature|fix|docs|chore|hotfix|release|bugfix|codex|claude|dependabot)\//;
const MAX_BRANCH_LOOKUPS = 15;

/** Parse argv into options, or { error } for an invalid invocation. */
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
      return { error: `unknown argument: ${a}` };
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

/**
 * Owner and name of a github.com remote URL, or null. Credentials and other hosts are dropped; the URL
 * itself is never printed (it can carry a token).
 */
function parseGithubRemote(url) {
  const s = String(url || '').trim();
  const m = /^(?:https?:\/\/(?:[^@/]+@)?github\.com\/|ssh:\/\/git@github\.com\/|git@github\.com:)([^/]+)\/([^/]+?)(?:\.git)?\/?$/i.exec(s);
  if (!m) return null;
  return parseRepoSlug(`${m[1]}/${m[2]}`);
}

function gitRunner(cwd) {
  const env = { ...process.env, GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0', LC_ALL: 'C' };
  return (args) => {
    const r = spawnSync('git', args, {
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

function clean(s) {
  // eslint-disable-next-line no-control-regex
  const t = String(s).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  return t.length > EXCERPT_MAX ? `${t.slice(0, EXCERPT_MAX - 1)}…` : t;
}

/**
 * Status a stretch of handoff text states: pending, merged, closed, ambiguous (pending words and merged or
 * closed words together) or unstated. "merged" or "squash" beats "closed" ("merged and closed" is merged).
 */
function classifyClaim(text) {
  const t = String(text);
  // Pending phrases are removed before the other tests, so "not merged" or "will be merged" is not "merged".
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

/** The claim and excerpt for a reference at [index, index + length) in `line`. */
function claimAt(line, index, length) {
  const { start, end } = sentenceBounds(line, index);
  // The reference's own text is left out, so a branch named `docs/x-draft` does not count as "draft".
  const near = `${line.slice(Math.max(start, index - WINDOW), index)} ${line.slice(index + length, Math.min(end, index + length + WINDOW))}`;
  return { claim: classifyClaim(near), excerpt: clean(line.slice(start, end)) };
}

function validBranch(b) {
  return /^[A-Za-z0-9._/-]+$/.test(b) && !b.includes('..') && !b.includes('//') && !b.endsWith('/') && !b.endsWith('.lock');
}

/**
 * PR, issue, bare-number and backticked-SHA references in handoff text, with line numbers.
 * A pull reference is "PR #N" / "PRs #N" or a /pull/N URL; "issue #N" is an issue; any other #N is
 * bare (listed only: it may be an alert or issue number).
 */
function extractReferences(text) {
  const lines = String(text).split(/\r?\n/);
  const pulls = new Map();
  const issues = new Map();
  const bare = new Map();
  const shas = new Map();
  const branches = new Map();
  const add = (map, key, entry) => {
    if (!map.has(key)) map.set(key, []);
    const list = map.get(key);
    if (!list.some((e) => e.line === entry.line)) list.push(entry);
  };
  lines.forEach((line, i) => {
    const lineNo = i + 1;
    const claimed = new Set();
    const pullRe = /(?:\bPRs?\s*#|\/pull\/)(\d{1,7})\b/gi;
    let m;
    while ((m = pullRe.exec(line)) !== null) {
      const n = Number(m[1]);
      claimed.add(m.index + m[0].length - m[1].length - 1);
      add(pulls, n, { line: lineNo, ...claimAt(line, m.index, m[0].length) });
      // "PRs #361, #362 and #363": each listed number is a pull reference too.
      const more = /\s*(?:,|\/|&|\band\b|\bor\b)\s*#(\d{1,7})\b/y;
      more.lastIndex = m.index + m[0].length;
      let c;
      while ((c = more.exec(line)) !== null) {
        const at = c.index + c[0].length - c[1].length - 1;
        claimed.add(at);
        add(pulls, Number(c[1]), { line: lineNo, ...claimAt(line, at, c[1].length + 1) });
        pullRe.lastIndex = more.lastIndex;
      }
    }
    const hashRe = /(^|[^\w&])#(\d{1,7})\b/g;
    while ((m = hashRe.exec(line)) !== null) {
      const at = m.index + m[1].length;
      if (claimed.has(at)) continue;
      const n = Number(m[2]);
      if (/\bissues?\s*$/i.test(line.slice(Math.max(0, at - 12), at))) add(issues, n, { line: lineNo });
      else add(bare, n, { line: lineNo });
    }
    const shaRe = /`([0-9a-f]{7,40})`/g;
    while ((m = shaRe.exec(line)) !== null) add(shas, m[1], { line: lineNo });
    // A backticked branch name: a known prefix, no file extension at the end (so docs/x.md is a path).
    const branchRe = /`([A-Za-z0-9._/-]+)`/g;
    while ((m = branchRe.exec(line)) !== null) {
      const b = m[1];
      if (BRANCH_PREFIX.test(b) && !/\.[A-Za-z0-9]{1,5}$/.test(b) && validBranch(b)) add(branches, b, { line: lineNo, ...claimAt(line, m.index, m[0].length) });
    }
  });
  const toList = (map, key) => [...map.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([k, v]) => ({ [key]: k, mentions: v }));
  return {
    pulls: toList(pulls, 'number'),
    issues: toList(issues, 'number'),
    bare: toList(bare, 'number'),
    shas: [...shas.entries()].map(([sha, v]) => ({ sha, mentions: v })),
    branches: [...branches.entries()].map(([name, v]) => ({ name, mentions: v })),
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
    if (out.paths.length < MAX_LISTED_PATHS) out.paths.push(`${x}${y} ${p}`);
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
  return unknown(r.ok ? 'invalid_response' : r.reason);
}

/** merged, open or closed_unmerged from a REST pull object. */
function prStateOf(p) {
  if (p.merged_at) return 'merged';
  return p.state === 'open' ? 'open' : 'closed_unmerged';
}

/**
 * Collect every fact. `git(args)` and `gh(endpoint)` are injectable for tests; `now()` returns ISO time.
 * Throws { code: 'NOT_A_GIT_WORK_TREE' } when cwd is not inside a work tree.
 */
function collectFacts({ cwd, git, gh, offline = false, repo = null, handoff = null, now = () => new Date().toISOString() }) {
  const startedAt = now();
  const top = git(['rev-parse', '--show-toplevel']);
  if (!top.ok) {
    const e = new Error('not inside a Git work tree');
    e.code = top.error === 'git_not_installed' ? 'GIT_NOT_INSTALLED' : 'NOT_A_GIT_WORK_TREE';
    throw e;
  }
  const toplevel = top.stdout.trim();
  const line1 = (r) => r.stdout.split('\n')[0].trim();

  // --- Local Git (nothing fetched) ---
  const g = { observedAt: now(), toplevel };
  const head = git(['rev-parse', '--verify', '--quiet', 'HEAD']);
  g.head = head.ok ? line1(head) : null;
  if (!head.ok) g.headReason = 'no_commits';
  const branch = git(['symbolic-ref', '--quiet', '--short', 'HEAD']);
  g.branch = branch.ok ? line1(branch) : null;
  g.detached = !branch.ok;
  const shallow = git(['rev-parse', '--is-shallow-repository']);
  g.shallow = shallow.ok ? line1(shallow) === 'true' : null;

  const up = git(['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}']);
  if (up.ok && g.head) {
    g.upstream = { ref: line1(up) };
    const counts = git(['rev-list', '--left-right', '--count', 'HEAD...@{u}']);
    if (counts.ok) {
      const [ahead, behind] = line1(counts).split(/\s+/).map(Number);
      g.upstream.ahead = ahead;
      g.upstream.behind = behind;
      g.upstream.basis = 'local remote-tracking ref; not fetched';
    } else {
      g.upstream.counts = unknown('rev_list_failed');
    }
  } else {
    g.upstream = unknown(g.head ? 'no_upstream' : 'no_commits');
  }

  const fetchPath = git(['rev-parse', '--git-path', 'FETCH_HEAD']);
  if (fetchPath.ok) {
    try {
      g.lastFetchAt = { at: fs.statSync(path.resolve(cwd, line1(fetchPath))).mtime.toISOString(), basis: 'FETCH_HEAD mtime' };
    } catch {
      g.lastFetchAt = unknown('no_fetch_head');
    }
  } else {
    g.lastFetchAt = unknown('git_path_failed');
  }

  const remote = git(['remote', 'get-url', 'origin']);
  const remoteRepo = remote.ok ? parseGithubRemote(line1(remote)) : null;
  const repoSlug = repo || remoteRepo;

  // --- GitHub REST (optional) ---
  let ghDown = null; // first transport-level failure: later calls report it instead of retrying
  const callGh = (endpoint) => {
    if (ghDown) return { ok: false, reason: ghDown };
    const r = gh(endpoint);
    if (!r.ok && r.transport) ghDown = r.reason;
    return { ...r, observedAt: now() };
  };
  let github;
  let githubDefault = null;
  if (offline) {
    github = { status: 'disabled', reason: 'offline' };
  } else if (!repoSlug) {
    github = unknown(remote.ok ? 'origin_not_github' : 'no_origin_remote');
  } else {
    github = { status: 'ok', repo: `${repoSlug.owner}/${repoSlug.name}`, repoSource: repo ? '--repo' : 'origin remote', observedAt: now() };
    const meta = callGh(`repos/${repoSlug.owner}/${repoSlug.name}`);
    if (meta.ok && meta.data && validBranch(String(meta.data.default_branch || ''))) {
      githubDefault = meta.data.default_branch;
      github.defaultBranch = { name: githubDefault, observedAt: meta.observedAt };
    } else {
      // Without the repository itself (wrong name, no access, no gh) no later call can succeed: stop here.
      github = { ...ghUnknown(meta), repo: github.repo, repoSource: github.repoSource };
    }
  }

  // Default branch: GitHub's when known, else origin/HEAD, else an existing origin/master or origin/main.
  let defaultBranch = null;
  let defaultSource = null;
  if (githubDefault) {
    defaultBranch = githubDefault;
    defaultSource = 'GitHub REST';
  } else {
    const oh = git(['symbolic-ref', '--quiet', 'refs/remotes/origin/HEAD']);
    if (oh.ok && line1(oh).startsWith('refs/remotes/origin/')) {
      defaultBranch = line1(oh).slice('refs/remotes/origin/'.length);
      defaultSource = 'origin/HEAD';
    } else {
      for (const b of ['master', 'main']) {
        if (git(['rev-parse', '--verify', '--quiet', `refs/remotes/origin/${b}`]).ok) {
          defaultBranch = b;
          defaultSource = `guessed (refs/remotes/origin/${b} exists)`;
          break;
        }
      }
    }
  }
  const remoteRef = defaultBranch ? `refs/remotes/origin/${defaultBranch}` : null;
  g.defaultBranch = defaultBranch ? { name: defaultBranch, source: defaultSource } : unknown('no_default_branch');
  let remoteTip = null;
  let remoteLog = null;
  if (remoteRef) {
    // One read serves the tip, the five newest subjects and the merge evidence below.
    remoteLog = git(['log', '-n', String(MERGE_LOG_LIMIT), '--format=%H%x00%cI%x00%s', remoteRef, '--']);
    const records = remoteLog.ok ? remoteLog.stdout.split('\n').filter(Boolean).map((r) => r.split('\0')) : [];
    if (records.length) {
      const [sha, date] = records[0];
      remoteTip = sha;
      g.remoteDefault = { ref: `origin/${defaultBranch}`, sha, committedAt: date, basis: 'local remote-tracking ref; not fetched' };
      g.remoteDefault.recentCommits = records.slice(0, 5).map(([h, , subj]) => ({ sha: h.slice(0, 7), subject: clean(subj || '') }));
    } else {
      g.remoteDefault = unknown('no_remote_tracking_ref', { ref: `origin/${defaultBranch}` });
    }
  } else {
    g.remoteDefault = unknown('no_default_branch');
  }

  const readVersion = (text) => {
    try { const v = JSON.parse(text).version; return typeof v === 'string' ? v : null; } catch { return null; }
  };
  const version = {};
  try {
    version.worktree = readVersion(fs.readFileSync(path.join(toplevel, 'package.json'), 'utf8'));
  } catch { version.worktree = null; }
  if (remoteTip) {
    const shown = git(['show', `${remoteTip}:package.json`]);
    version.remoteDefault = shown.ok ? readVersion(shown.stdout) : null;
  }
  g.packageVersion = version;

  const status = git(['status', '--porcelain=v1', '-z', '--untracked-files=normal']);
  g.worktree = status.ok ? { ...parsePorcelain(status.stdout), observedAt: now() } : unknown(status.error || 'status_failed');

  let mergeEvidence = new Map();
  if (remoteTip) {
    mergeEvidence = mergeEvidenceFromLog(remoteLog.stdout);
    g.mergeEvidenceWindow = { ref: `origin/${defaultBranch}`, commits: remoteLog.stdout.split('\n').filter(Boolean).length, limit: MERGE_LOG_LIMIT, shallow: g.shallow };
  } else {
    g.mergeEvidenceWindow = unknown('no_remote_tracking_ref');
  }

  // --- Handoff ---
  const handoffPath = handoff ? path.resolve(cwd, handoff) : path.join(toplevel, DEFAULT_HANDOFF);
  const rel = path.relative(toplevel, handoffPath);
  const shown = rel && !rel.startsWith('..') && !path.isAbsolute(rel) ? rel.split(path.sep).join('/') : handoffPath;
  let handoffFacts;
  let refs = { pulls: [], issues: [], bare: [], shas: [], branches: [], lanes: [] };
  let text = null;
  try {
    text = fs.readFileSync(handoffPath, 'utf8');
  } catch {
    handoffFacts = unknown('handoff_unreadable', { path: shown });
  }
  if (text !== null) {
    refs = extractReferences(text);
    handoffFacts = {
      path: shown,
      observedAt: now(),
      sha256: crypto.createHash('sha256').update(text).digest('hex').slice(0, 16),
      lines: text.split(/\r?\n/).length,
      lanes: refs.lanes,
    };
    const last = git(['log', '-1', '--format=%H%x00%cI', '--', handoffPath]);
    handoffFacts.lastCommit = last.ok && last.stdout.trim()
      ? (() => { const [sha, at] = line1(last).split('\0'); return { sha, committedAt: at, basis: g.shallow ? 'shallow history: may be later than the real last change' : 'git log' }; })()
      : unknown('not_committed_or_not_in_history');
    const st = git(['status', '--porcelain=v1', '--', handoffPath]);
    handoffFacts.worktree = !st.ok ? 'unknown' : (st.stdout.startsWith('??') ? 'untracked' : (st.stdout.trim() ? 'modified' : 'unmodified'));
    handoffFacts.issues = refs.issues;
    handoffFacts.bareNumbers = refs.bare;
    handoffFacts.shas = refs.shas.slice(0, MAX_SHA_REFS).map(({ sha, mentions }) => {
      const out = { sha, lines: mentions.map((x) => x.line) };
      const v = git(['rev-parse', '--verify', '--quiet', `${sha}^{commit}`]);
      if (!v.ok) {
        const loud = git(['rev-parse', '--verify', `${sha}^{commit}`]);
        if (/ambiguous/i.test(loud.stderr)) return { ...out, ...unknown('ambiguous_locally') };
        return { ...out, ...unknown(g.shallow ? 'not_found_locally_shallow' : 'not_found_locally') };
      }
      out.commit = line1(v);
      const anc = (ref) => {
        if (!ref) return 'unknown';
        const r = git(['merge-base', '--is-ancestor', out.commit, ref]);
        if (r.status === 0) return 'yes';
        if (r.status === 1 && !g.shallow) return 'no';
        return 'unknown';
      };
      out.onRemoteDefault = anc(remoteTip);
      out.onHead = anc(g.head);
      return out;
    });
    if (refs.shas.length > MAX_SHA_REFS) handoffFacts.shasNotChecked = refs.shas.length - MAX_SHA_REFS;
    handoffFacts.branches = refs.branches.slice(0, MAX_BRANCH_LOOKUPS).map(({ name, mentions }) => ({
      name,
      lines: mentions.map((x) => x.line),
      local: git(['rev-parse', '--verify', '--quiet', `refs/heads/${name}`]).ok ? 'yes' : 'no',
      remoteTracking: git(['rev-parse', '--verify', '--quiet', `refs/remotes/origin/${name}`]).ok ? 'yes' : 'absent (not fetched, or deleted)',
    }));
    if (refs.branches.length > MAX_BRANCH_LOOKUPS) handoffFacts.branchesNotChecked = refs.branches.length - MAX_BRANCH_LOOKUPS;
  }

  // --- GitHub: default branch tip, open PRs, each handoff pull reference ---
  const checkedPulls = refs.pulls.slice(0, MAX_PR_LOOKUPS);
  const checkedBranches = refs.branches.slice(0, MAX_BRANCH_LOOKUPS);
  const prState = new Map();
  const branchState = new Map();
  if (github.status === 'ok') {
    const { owner, name } = repoSlug;
    if (githubDefault) {
      const br = callGh(`repos/${owner}/${name}/branches/${encodeURIComponent(githubDefault)}`);
      const sha = br.ok && br.data && br.data.commit && typeof br.data.commit.sha === 'string' ? br.data.commit.sha : null;
      github.defaultTip = sha ? { sha, observedAt: br.observedAt } : ghUnknown(br);
      github.localRemoteRefMatches = sha && remoteTip ? (sha === remoteTip ? 'yes' : 'no (local origin ref is stale or GitHub moved)') : 'unknown';
    } else {
      github.defaultTip = unknown('no_default_branch');
      github.localRemoteRefMatches = 'unknown';
    }
    const open = callGh(`repos/${owner}/${name}/pulls?state=open&per_page=100`);
    if (open.ok && Array.isArray(open.data)) {
      github.openPulls = {
        observedAt: open.observedAt,
        possiblyTruncated: open.data.length >= 100,
        pulls: open.data.map((p) => ({ number: p.number, head: p.head && p.head.ref, headSha: p.head && p.head.sha, draft: Boolean(p.draft), updatedAt: p.updated_at })),
      };
      if (g.branch) {
        const mine = github.openPulls.pulls.filter((p) => p.head === g.branch);
        github.currentBranchPulls = mine.map((p) => ({ number: p.number, headSha: p.headSha, headMatchesLocal: p.headSha === g.head ? 'yes' : 'no' }));
      }
    } else {
      github.openPulls = ghUnknown(open);
    }
    const openNow = new Map(github.openPulls.pulls ? github.openPulls.pulls.map((p) => [p.number, github.openPulls.observedAt]) : []);
    checkedPulls.forEach(({ number }) => {
      if (openNow.has(number)) {
        prState.set(number, { source: 'GitHub REST', state: 'open', mergedAt: null, mergeCommit: null, observedAt: openNow.get(number), basis: 'open PR list' });
        return;
      }
      const r = callGh(`repos/${owner}/${name}/pulls/${Number(number)}`);
      if (r.ok && r.data && typeof r.data.state === 'string') {
        const state = prStateOf(r.data);
        prState.set(number, { source: 'GitHub REST', state, mergedAt: r.data.merged_at || null, mergeCommit: r.data.merge_commit_sha || null, observedAt: r.observedAt });
      } else {
        prState.set(number, ghUnknown(r));
      }
    });
    if (refs.pulls.length > MAX_PR_LOOKUPS) github.pullsNotLookedUp = refs.pulls.slice(MAX_PR_LOOKUPS).map((p) => p.number);
    checkedBranches.forEach(({ name: b }) => {
      const enc = encodeURIComponent(b);
      const exists = callGh(`repos/${owner}/${name}/branches/${enc}`);
      const onGithub = exists.ok ? 'yes' : (exists.reason === 'not_found' ? 'no (deleted or never pushed)' : `unknown (${exists.reason})`);
      const list = callGh(`repos/${owner}/${name}/pulls?state=all&head=${encodeURIComponent(`${owner}:${b}`)}&per_page=10`);
      if (list.ok && Array.isArray(list.data)) {
        branchState.set(b, {
          onGithub,
          observedAt: list.observedAt,
          // Newest first: compare() takes the first REST entry, so a reused branch is judged by its latest PR.
          pulls: list.data.map((p) => ({ source: 'GitHub REST', number: p.number, state: prStateOf(p), mergedAt: p.merged_at || null })).sort((a, b) => b.number - a.number),
        });
      } else {
        branchState.set(b, { onGithub, ...ghUnknown(list) });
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
  const gitUnknown = remoteTip ? `no merge subject in the last ${MERGE_LOG_LIMIT} commits of origin/${defaultBranch}${g.shallow ? ' (shallow clone)' : ''}` : 'no remote-tracking ref';
  for (const { number, mentions } of refs.pulls) {
    const rest = prState.get(number);
    const gitEv = mergeEvidence.get(number);
    const evidence = [];
    if (rest && rest.state) evidence.push(rest);
    if (gitEv) evidence.push({ source: `git origin/${defaultBranch}`, state: 'merged', commit: gitEv.commit, subject: gitEv.subject });
    const because = { github: rest ? (rest.reason || 'no_state') : ghReason, git: gitUnknown };
    for (const m of mentions) comparisons.push(compare({ kind: 'pr', ref: `#${number}`, pr: number, line: m.line, excerpt: m.excerpt }, m.claim, evidence, because));
  }
  for (const { name: b, mentions } of checkedBranches) {
    const st = branchState.get(b);
    const evidence = st && st.pulls ? st.pulls : [];
    const because = { github: st ? (st.reason || (st.pulls && !st.pulls.length ? 'no_pr_for_branch' : 'no_state')) : ghReason, git: 'git does not record which branch a squash merge came from' };
    for (const m of mentions) comparisons.push(compare({ kind: 'branch', ref: b, line: m.line, excerpt: m.excerpt }, m.claim, evidence, because));
  }
  if (github.status === 'ok' || github.status === 'partial') {
    github.pulls = checkedPulls.map(({ number }) => ({ number, ...prState.get(number) }));
    github.branches = checkedBranches.map(({ name: b }) => ({ name: b, ...branchState.get(b) }));
  }

  const headAfter = git(['rev-parse', '--verify', '--quiet', 'HEAD']);
  const finishedAt = now();
  const headNow = headAfter.ok ? line1(headAfter) : null;
  const count = (v) => comparisons.filter((c) => c.verdict === v).length;
  return {
    tool: 'sprint-facts',
    schema: 1,
    atomic: false,
    note: 'Facts were read one at a time with their own observedAt; this is not an atomic snapshot. Unknown means the evidence was missing or unreadable, not that the state is current. Interpretation and sprint assignment are left to the reader.',
    startedAt,
    finishedAt,
    provenance: { toplevel, platform: process.platform, node: process.version, offline, nothingFetched: true, nothingWritten: true },
    git: { ...g, headChangedDuringRun: headNow !== g.head },
    handoff: handoffFacts,
    github,
    comparisons,
    summary: { mismatch: count('mismatch'), conflictingEvidence: count('conflicting_evidence'), unknown: count('unknown'), consistent: count('consistent'), notCompared: count('not_compared') },
  };
}

function fmtUnknown(v) {
  return `unknown (${v.reason})`;
}

/** Human-readable report. Every unknown names its reason. */
function formatText(f) {
  const out = [];
  const state = (e) => `${e.state}${e.mergedAt ? ` ${e.mergedAt}` : ''}`;
  const g = f.git;
  out.push('Sprint facts: read-only, nothing fetched or written; facts read one at a time, not an atomic snapshot.');
  out.push(`Run ${f.startedAt} to ${f.finishedAt} on ${f.provenance.platform}, Node ${f.provenance.node}.`);
  out.push('');
  out.push(`Git (local) at ${g.observedAt}`);
  out.push(`  checkout: ${g.toplevel}`);
  out.push(`  branch: ${g.detached ? '(detached HEAD)' : g.branch}   HEAD: ${g.head || `unknown (${g.headReason})`}${g.shallow ? '   shallow clone' : ''}`);
  if (g.headChangedDuringRun) out.push('  HEAD changed during this run: re-run before relying on these facts.');
  out.push(g.upstream.status === 'unknown' ? `  upstream: ${fmtUnknown(g.upstream)}` : `  upstream: ${g.upstream.ref}, ahead ${g.upstream.ahead ?? '?'}, behind ${g.upstream.behind ?? '?'} (${g.upstream.basis || 'counts unknown'})`);
  out.push(g.lastFetchAt.status === 'unknown' ? `  last fetch: ${fmtUnknown(g.lastFetchAt)}` : `  last fetch: ${g.lastFetchAt.at} (${g.lastFetchAt.basis})`);
  out.push(g.defaultBranch.status === 'unknown' ? `  default branch: ${fmtUnknown(g.defaultBranch)}` : `  default branch: ${g.defaultBranch.name} (${g.defaultBranch.source})`);
  if (g.remoteDefault.status === 'unknown') out.push(`  ${g.remoteDefault.ref || 'remote default'}: ${fmtUnknown(g.remoteDefault)}`);
  else {
    out.push(`  ${g.remoteDefault.ref}: ${g.remoteDefault.sha}, committed ${g.remoteDefault.committedAt} (${g.remoteDefault.basis})`);
    for (const c of g.remoteDefault.recentCommits || []) out.push(`    ${c.sha} ${c.subject}`);
  }
  out.push(`  package.json version: worktree ${g.packageVersion.worktree || 'unknown'}${'remoteDefault' in g.packageVersion ? `, ${g.remoteDefault.ref} ${g.packageVersion.remoteDefault || 'unknown'}` : ''}`);
  if (g.worktree.status === 'unknown') out.push(`  worktree: ${fmtUnknown(g.worktree)}`);
  else {
    const w = g.worktree;
    out.push(`  worktree: ${w.clean ? 'clean' : `dirty: ${w.staged} staged, ${w.unstaged} unstaged, ${w.untracked} untracked, ${w.conflicted} conflicted`}`);
    for (const p of w.paths) out.push(`    ${p}`);
    if (w.total > w.paths.length) out.push(`    … ${w.total - w.paths.length} more`);
  }
  out.push('');
  const h = f.handoff;
  if (h.status === 'unknown') out.push(`Handoff ${h.path}: ${fmtUnknown(h)}`);
  else {
    out.push(`Handoff ${h.path} at ${h.observedAt}: ${h.lines} lines, sha256 ${h.sha256}, worktree ${h.worktree}`);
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
        for (const p of gh.openPulls.pulls) out.push(`    #${p.number} ${p.head} ${p.headSha ? p.headSha.slice(0, 12) : ''}${p.draft ? ' draft' : ''}`);
      }
    }
    if (gh.currentBranchPulls && gh.currentBranchPulls.length) {
      for (const p of gh.currentBranchPulls) out.push(`  this branch's PR: #${p.number}, head ${p.headSha}, matches local HEAD: ${p.headMatchesLocal}`);
    }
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
    process.stderr.write(`sprint-facts: ${e.code || 'FAILED'}: ${e.message}\n`);
    return 1;
  }
  process.stdout.write(opts.json ? `${JSON.stringify(facts, null, 2)}\n` : formatText(facts));
  return 0;
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));

module.exports = {
  parseArgs, parseGithubRemote, classifyClaim, classifyGhResult, extractReferences, mergeEvidenceFromLog,
  parsePorcelain, collectFacts, formatText, gitRunner, main,
};
