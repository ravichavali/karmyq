/**
 * Sprint 161 PR B: scripts/sprint-facts.js reports read-only sprint facts, and tells a contradiction
 * apart from missing evidence.
 *
 *  1. pure helpers: status words near a reference, reference extraction (per sentence, repository of a
 *     link), remote parsing, redaction, gh result classification, REST shape checks, merge subjects,
 *     porcelain parsing and the git guard (no index refresh, no fsmonitor, no transport, no lazy fetch,
 *     no trace file even from a config target); real calendar dates; links with a port or unreadable links;
 *  2. collectFacts in disposable repositories (real git, injected gh): a handoff that says pending while
 *     git or GitHub REST shows the PR merged is a mismatch; unavailable gh, malformed REST answers, no
 *     remote-tracking ref (CI checkouts have no origin/master), another repository's evidence, a failed
 *     git read or a branch with no PR is unknown or not compared, never consistent; clean versus dirty
 *     worktree; an untracked handoff; HEAD moving during the run; a partial clone missing an object;
 *     every fact carries its own observedAt;
 *  3. the CLI: --offline JSON, text output, redaction in both formats, fixed error lines, exit 1
 *     outside a work tree, exit 2 on bad usage, and a run that leaves .git byte for byte unchanged.
 * Every repository is built under the OS temp directory, so the test never reads this checkout's refs.
 */
import { execFileSync, spawnSync } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import { ROOT, scratchDirs } from './helpers/workspaces';

const SCRIPT = path.join(ROOT, 'scripts', 'sprint-facts.js');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const facts = require('../../scripts/sprint-facts.js');

type GhResult = { ok: boolean; data?: unknown; reason?: string; transport?: boolean };
type Gh = (endpoint: string) => GhResult;
type GitResult = { ok: boolean; status: number | null; stdout: string; stderr: string; error: string | null };
type Comparison = { ref: string; line: number; verdict: string; claim: string; evidence: Array<Record<string, unknown>>; unknownBecause?: { github: string; git: string } };

const dirs = scratchDirs();
afterAll(() => dirs.cleanup());

const GIT_ENV = {
  ...process.env,
  GIT_AUTHOR_NAME: 'test', GIT_AUTHOR_EMAIL: 'test@example.invalid',
  GIT_COMMITTER_NAME: 'test', GIT_COMMITTER_EMAIL: 'test@example.invalid',
};
const GIT_FLAGS = ['-c', 'commit.gpgsign=false', '-c', 'core.autocrlf=false', '-c', 'core.hooksPath=.git/no-hooks'];

function gitIn(cwd: string) {
  return (...args: string[]) => execFileSync('git', [...GIT_FLAGS, ...args], { cwd, env: GIT_ENV, stdio: 'pipe' }).toString();
}

function makeRepo(handoff: string) {
  const cwd = dirs.make('sprint-facts-');
  const git = gitIn(cwd);
  const put = (rel: string, body: string) => {
    fs.mkdirSync(path.dirname(path.join(cwd, rel)), { recursive: true });
    fs.writeFileSync(path.join(cwd, rel), body);
  };
  git('init', '-q', '-b', 'master');
  git('remote', 'add', 'origin', 'https://github.com/acme/widgets.git');
  put('package.json', '{ "name": "widgets", "version": "1.2.3" }\n');
  put('.claude/handoff/CURRENT_HANDOFF.md', handoff);
  git('add', '.');
  git('commit', '-qm', 'base');
  put('a.txt', 'a\n');
  git('add', 'a.txt');
  git('commit', '-qm', 'Feature work (#101)');
  const base = git('rev-parse', 'HEAD').trim();
  git('update-ref', 'refs/remotes/origin/master', base);
  git('checkout', '-q', '-b', 'feature/x');
  return { cwd, git, put, base };
}

const HANDOFF = [
  '# Handoff',
  '',
  'PR #101 is awaiting review.',
  'PR #102 is open. Nothing else to say about the weather today, which is long enough to leave the window.',
  'PR #103 merged as `abcdef1`.',
  'The fix is on `feature/x`, which is still open.',
  'Ravi\'s open calls from PR #104: none.',
  'Dependabot #195 is not a PR; issue #353 is an issue.',
  'See `docs/plans/x.md` and `feature/y`.',
  '',
].join('\n');

/** A fake gh that answers from a table and records every endpoint it was asked for. */
function fakeGh(table: Record<string, GhResult>, fallback: GhResult = { ok: false, reason: 'not_found', transport: false }) {
  const calls: string[] = [];
  const gh: Gh = (endpoint) => {
    calls.push(endpoint);
    return table[endpoint] || fallback;
  };
  return { gh, calls };
}

const META = { 'repos/acme/widgets': { ok: true, data: { full_name: 'acme/widgets', default_branch: 'master' } } };
const pr = (number: number, state: string, merged_at: string | null = null) => ({ ok: true, data: { number, state, merged_at } });
const headOf = (ref: string, repo = 'acme/widgets') => ({ ref, sha: 'b'.repeat(40), repo: { full_name: repo } });

function collect(cwd: string, gh: Gh, opts: Record<string, unknown> = {}) {
  return facts.collectFacts({ cwd, git: facts.gitRunner(cwd), gh, ...opts });
}

function verdicts(f: { comparisons: Comparison[] }) {
  return Object.fromEntries(f.comparisons.map((c) => [`${c.ref}@${c.line}`, c.verdict]));
}
const row = (f: { comparisons: Comparison[] }, ref: string) => f.comparisons.find((c) => c.ref === ref) as Comparison;

describe('pure helpers', () => {
  it('reads status words near a reference and keeps "open" and "NEXT" narrow', () => {
    const c = facts.classifyClaim;
    expect(c('PR #3 is awaiting review')).toBe('pending');
    expect(c('PR #3 is not merged')).toBe('pending');
    expect(c('PR #3 was not closed')).toBe('pending');
    expect(c('PR #3 hasn\'t been merged')).toBe('pending');
    expect(c('when it is merged, close it')).toBe('pending');
    expect(c('PR #9 NEXT')).toBe('pending');
    expect(c('PR #5 will be merged after review')).toBe('pending');
    expect(c('PR A merged: PR #1, squash')).toBe('merged');
    expect(c('PR #2 closed')).toBe('closed');
    expect(c('PR #2 was closed without merging')).toBe('closed');
    expect(c('PR #2 merged and closed')).toBe('merged');
    expect(c("Ravi's open calls from PR #364")).toBe('unstated');
    expect(c('`LinkChannel.open` from PR #365')).toBe('unstated');
    expect(c('next build passed on PR #367')).toBe('unstated');
    expect(c('Dependabot opened PR #368')).toBe('unstated');
    expect(c('PR #5 is open and PR #6 merged')).toBe('ambiguous');
    // A global regex used twice in a row must give the same answer (no lastIndex carry-over).
    expect([c('pending'), c('pending')]).toEqual(['pending', 'pending']);
  });

  it('extracts pull, issue, bare, SHA and branch references with their lines and sentences', () => {
    const r = facts.extractReferences(HANDOFF);
    expect(r.pulls.map((p: { number: number }) => p.number)).toEqual([101, 102, 103, 104]);
    expect(r.pulls[0]).toEqual({ number: 101, repo: null, mentions: [{ line: 3, sentence: 0, claim: 'pending', excerpt: 'PR #101 is awaiting review.' }] });
    expect(r.pulls.map((p: { mentions: Array<{ claim: string }> }) => p.mentions[0].claim)).toEqual(['pending', 'pending', 'merged', 'unstated']);
    expect(r.issues.map((i: { number: number }) => i.number)).toEqual([353]);
    expect(r.bare.map((i: { number: number }) => i.number)).toEqual([195]);
    expect(r.shas).toEqual([{ sha: 'abcdef1', mentions: [{ line: 5, sentence: 0 }] }]);
    // docs/plans/x.md is a path, not a branch.
    expect(r.branches.map((b: { name: string }) => b.name)).toEqual(['feature/x', 'feature/y']);
    expect(r.branches[0].mentions[0].claim).toBe('pending');
  });

  it('keeps two statements about one PR on one line, and counts a Markdown label and its link once', () => {
    const r = facts.extractReferences('PR #101 is open; PR #101 merged.\n[PR #7](https://github.com/acme/widgets/pull/7) merged.\r\nIt&#39;s fine; `fix/z` (open)\r\n');
    const p101 = r.pulls.find((p: { number: number }) => p.number === 101);
    expect(p101.mentions.map((m: { claim: string }) => m.claim)).toEqual(['pending', 'merged']);
    const p7 = r.pulls.filter((p: { number: number }) => p.number === 7);
    expect(p7).toEqual([{ number: 7, repo: 'acme/widgets', mentions: [{ line: 2, sentence: 0, claim: 'merged', excerpt: '[PR #7](https://github.com/acme/widgets/pull/7) merged.' }] }]);
    expect(r.bare).toEqual([]);
    expect(r.branches[0]).toMatchObject({ name: 'fix/z', mentions: [{ line: 3, claim: 'pending' }] });
  });

  it('gives a "PR #N" label the repository of its link, and reads every number of a PR list', () => {
    const r = facts.extractReferences('[PR #101](https://github.com/another/project/pull/101) merged.\nMerged PRs #361, #362 and #363.\nBranch `docs/x-draft` merged.\nDependabot #195/#196.\n');
    expect(r.pulls.filter((p: { number: number }) => p.number === 101)).toEqual([expect.objectContaining({ repo: 'another/project' })]);
    expect(r.pulls.filter((p: { repo: string | null }) => !p.repo).map((p: { number: number }) => p.number)).toEqual([361, 362, 363]);
    expect(r.branches[0]).toMatchObject({ name: 'docs/x-draft', mentions: [{ claim: 'merged' }] });
    expect(r.bare.map((b: { number: number }) => b.number)).toEqual([195, 196]);
    // A link on another host is never this repository's PR, and its label follows it.
    const ghe = facts.extractReferences('[PR #5](https://ghe.example.com/acme/widgets/pull/5) merged. See /pull/9.\n');
    expect(ghe.pulls).toEqual([expect.objectContaining({ number: 5, repo: 'ghe.example.com/acme/widgets' })]);
    // A port is part of the host, so github.com:8443 is another host as well.
    const port = facts.extractReferences('[PR #42](https://enterprise.example:8443/acme/widgets/pull/42) merged.\n[PR #43](https://github.com:8443/acme/widgets/pull/43) merged.\n');
    expect(port.pulls.map((p: { repo: string }) => p.repo)).toEqual(['enterprise.example:8443/acme/widgets', 'github.com:8443/acme/widgets']);
    // A label whose link the tool cannot read has no known repository: never a local reference.
    for (const t of ['[PR #42](https://ci.example/build/42) merged.', 'PR #42 merged; see https://10.0.0.5/acme/widgets/pull/42.', 'PR #42 merged (localhost/acme/widgets/pulls/42).']) {
      expect(facts.extractReferences(`${t}\n`).pulls).toEqual([expect.objectContaining({ number: 42, repo: '(unidentified link)' })]);
    }
    // Every Markdown and HTML link form wraps its label the same way: a title, <target>, a reference or a
    // defined shortcut, or an HTML anchor whose target is not a readable pull link leaves it unidentified.
    for (const t of ['[PR #42](https://ci.example/build/42 "Build result") merged.', '[PR #42](<https://ci.example/build/42>) merged.', '[PR #42][ref] merged.', '[PR #42][] merged.', '[PR #42] merged.\n\n[pr #42]: https://ci.example/42', '<a href="https://ci.example/42">PR #42</a> merged.']) {
      expect(facts.extractReferences(`${t}\n`).pulls.filter((p: { repo: string }) => p.repo !== 'other/x')).toEqual([expect.objectContaining({ number: 42, repo: '(unidentified link)' })]);
    }
    expect(facts.extractReferences('[PR #42](https://github.com/other/x/pull/42 "t") merged.\n<a href="https://github.com/other/x/pull/43">PR #43</a> merged.\n').pulls.map((p: { repo: string }) => p.repo)).toEqual(['other/x', 'other/x']);
    expect(facts.extractReferences('[PR #42] merged, with no definition.\n').pulls).toEqual([expect.objectContaining({ number: 42, repo: null })]);
    // A plain label and a readable link to this repository keep their repository.
    expect(facts.extractReferences('PR #42 merged. Later, /pull/9 was opened.\n').pulls).toEqual([expect.objectContaining({ number: 42, repo: null })]);
  });

  it('parses only github.com remotes and drops credentials', () => {
    const p = facts.parseGithubRemote;
    expect(p('https://github.com/acme/widgets.git')).toEqual({ owner: 'acme', name: 'widgets' });
    expect(p('https://x-access-token:secret@github.com/acme/widgets')).toEqual({ owner: 'acme', name: 'widgets' });
    expect(p('git@github.com:acme/widgets.git')).toEqual({ owner: 'acme', name: 'widgets' });
    expect(p('ssh://git@github.com/acme/widgets.git')).toEqual({ owner: 'acme', name: 'widgets' });
    expect(p('https://gitlab.com/acme/widgets.git')).toBeNull();
    expect(p('https://github.com/acme/../x')).toBeNull();
  });

  it('redacts URL credentials and token shapes', () => {
    const token = `ghp_${'A'.repeat(30)}`;
    const out = facts.redact(`clone https://bot:${token}@github.com/a/b token=placeholder-value Bearer abc.def ${token} github_pat_${'B'.repeat(30)}`);
    expect(out).not.toMatch(/AAAA|BBBB|placeholder-value|abc\.def|bot:/);
    expect(out).toContain('clone [redacted-url] ');
    expect(out).not.toContain('github.com/a/b');
    // A URL without credentials (a PR link) is kept.
    expect(facts.redact('see https://github.com/a/b/pull/1')).toBe('see https://github.com/a/b/pull/1');
    // Every string of a nested object goes through the same gate.
    expect(JSON.stringify(facts.sanitize({ a: [{ b: `x ${token}` }], n: 1, ok: true }))).toBe('{"a":[{"b":"x [redacted]"}],"n":1,"ok":true}');
  });

  it('validates arguments, including --repo before it can reach an endpoint, and never echoes a value', () => {
    const a = facts.parseArgs;
    expect(a(['--json', '--offline'])).toMatchObject({ json: true, offline: true });
    expect(a(['--repo', 'acme/widgets'])).toMatchObject({ repo: { owner: 'acme', name: 'widgets' } });
    expect(a(['--repo', 'acme/../x']).error).toMatch(/--repo/);
    expect(a(['--repo', '..']).error).toMatch(/--repo/);
    expect(a(['--repo']).error).toMatch(/needs a value/);
    expect(a(['--handoff', '--json']).error).toMatch(/needs a value/);
    expect(a(['--json', '--token=placeholder-secret'])).toEqual({ error: 'unknown argument at position 2' });
  });

  it('classifies gh results by reason without keeping error text', () => {
    const g = facts.classifyGhResult;
    expect(g({ error: { code: 'ENOENT' } })).toEqual({ ok: false, reason: 'gh_not_installed', transport: true });
    expect(g({ error: { code: 'ETIMEDOUT' } })).toEqual({ ok: false, reason: 'timeout', transport: true });
    expect(g({ status: 0, stdout: '{"a":1}' })).toEqual({ ok: true, data: { a: 1 } });
    expect(g({ status: 0, stdout: 'not json' })).toMatchObject({ ok: false, reason: 'invalid_response' });
    expect(g({ status: 1, stdout: '{"message":"Branch not found","status":"404"}', stderr: 'gh: Branch not found (HTTP 404)' })).toMatchObject({ reason: 'not_found', transport: false });
    expect(g({ status: 1, stdout: '{"message":"Not Found"}', stderr: '' })).toMatchObject({ reason: 'not_found' });
    expect(g({ status: 4, stdout: '', stderr: 'To get started with GitHub CLI, please run:  gh auth login' })).toMatchObject({ reason: 'gh_not_authenticated', transport: true });
    expect(g({ status: 1, stdout: '{"message":"Resource not accessible by integration","status":"403"}', stderr: 'gh: Resource not accessible (HTTP 403)' })).toMatchObject({ reason: 'forbidden', transport: false });
    expect(g({ status: 1, stdout: '{"message":"API rate limit exceeded","status":"403"}', stderr: 'gh: API rate limit exceeded (HTTP 403)' })).toMatchObject({ reason: 'rate_limited', transport: true });
    expect(g({ status: 1, stdout: '', stderr: 'error connecting to api.github.com' })).toMatchObject({ reason: 'network_unavailable', transport: true });
    const out = JSON.stringify(g({ status: 1, stdout: '', stderr: 'token ghp_SECRET leaked' }));
    expect(out).not.toContain('SECRET');
  });

  it('accepts a REST pull only with the number, state and merged_at a decision needs', () => {
    const s = facts.pullStateOf;
    expect(s({ number: 1, state: 'open', merged_at: null })).toBe('open');
    expect(s({ number: 1, state: 'closed', merged_at: '2026-12-01T00:00:00Z' })).toBe('merged');
    expect(s({ number: 1, state: 'closed', merged_at: null })).toBe('closed_unmerged');
    expect(s({ number: 1, state: 'closed' })).toBeNull(); // no merged_at: not assumed unmerged
    expect(s({ number: 2, state: 'open', merged_at: null }, 1)).toBeNull(); // another PR
    expect(s({ number: 1, state: 'weird', merged_at: null })).toBeNull();
    expect(s({ number: 1, state: 'open', merged_at: '2026-12-01T00:00:00Z' })).toBeNull(); // open yet merged: contradictory
    expect(s({ number: 1, state: 'closed', merged_at: 'not-a-date' })).toBeNull();
    expect(s({ number: 1, state: 'closed', merged_at: '' })).toBeNull();
    expect(s({ number: 1, state: 'closed', merged_at: '2026-13-45T99:00:00Z' })).toBeNull();
    // Real calendar dates only: some engines roll February 30 forward instead of rejecting it.
    for (const bad of ['2026-02-30T01:00:00Z', '2023-02-29T00:00:00Z', '2026-04-31T00:00:00Z', '2026-12-01T24:00:00Z', '2026-12-01T00:60:00Z', '2026-12-01T00:00:00+24:00']) {
      expect(s({ number: 1, state: 'closed', merged_at: bad })).toBeNull();
    }
    expect(s({ number: 1, state: 'closed', merged_at: '2024-02-29T23:59:59.5+05:30' })).toBe('merged');
    expect(s(null)).toBeNull();
  });

  it('reads squash and merge-commit subjects, and rename entries in porcelain output', () => {
    const m = facts.mergeEvidenceFromLog(`${'a'.repeat(40)}\0Fix thing (#12)\n${'b'.repeat(40)}\0Merge pull request #9 from o/x\n${'c'.repeat(40)}\0Mentions #5 in passing\n`);
    expect([...m.keys()]).toEqual([12, 9]);
    const p = facts.parsePorcelain('R  new.txt\0old.txt\0 M b.txt\0?? c.txt\0UU d.txt\0');
    expect(p).toMatchObject({ staged: 1, unstaged: 1, untracked: 1, conflicted: 1, total: 4, clean: false });
    expect(p.paths).toEqual(['R  new.txt', ' M b.txt', '?? c.txt', 'UU d.txt']);
  });

  it('runs every git command with no index refresh, no fsmonitor, no transport and no lazy fetch', () => {
    const { argv, env } = facts.gitInvocation(['status']);
    expect(argv.slice(-1)).toEqual(['status']);
    for (const c of ['core.fsmonitor=false', 'protocol.allow=never', 'protocol.file.allow=never', 'protocol.https.allow=never', 'protocol.ssh.allow=never', 'protocol.http.allow=never', 'protocol.git.allow=never', 'protocol.ext.allow=never']) {
      expect(argv[argv.indexOf(c) - 1]).toBe('-c');
    }
    expect(env).toMatchObject({ GIT_ALLOW_PROTOCOL: '', GIT_OPTIONAL_LOCKS: '0', GIT_NO_LAZY_FETCH: '1', GIT_TERMINAL_PROMPT: '0' });
    const saved = process.env.GIT_TRACE;
    process.env.GIT_TRACE = path.join(dirs.make('sprint-facts-trace-'), 'trace.log');
    try {
      expect(facts.gitInvocation(['status']).env.GIT_TRACE).toBeUndefined(); // inherited tracing would write a file
    } finally {
      if (saved === undefined) delete process.env.GIT_TRACE;
      else process.env.GIT_TRACE = saved;
    }
  });

  it('writes no Trace2 file even when the global config sets every trace target', () => {
    const d = dirs.make('sprint-facts-trace2-');
    const targets = ['normal', 'perf', 'event'].map((k) => path.join(d, `${k}.log`).split(path.sep).join('/'));
    const cfg = path.join(d, 'gitconfig');
    fs.writeFileSync(cfg, `[trace2]\n  normalTarget = ${targets[0]}\n  perfTarget = ${targets[1]}\n  eventTarget = ${targets[2]}\n`);
    const saved = process.env.GIT_CONFIG_GLOBAL;
    process.env.GIT_CONFIG_GLOBAL = cfg;
    try {
      // Control: plain git with that config writes the trace files, so the guarded call is a real test.
      expect(spawnSync('git', ['--version'], { env: process.env }).status).toBe(0);
      expect(targets.filter((t) => fs.existsSync(t))).toEqual(targets);
      for (const t of targets) fs.rmSync(t);
      expect(facts.gitRunner(d)(['--version']).ok).toBe(true);
      expect(targets.filter((t) => fs.existsSync(t))).toEqual([]);
    } finally {
      if (saved === undefined) delete process.env.GIT_CONFIG_GLOBAL;
      else process.env.GIT_CONFIG_GLOBAL = saved;
    }
  });

  it('refuses a transport even when the caller exported GIT_ALLOW_PROTOCOL and the call allows file://', () => {
    const src = dirs.make('sprint-facts-ls-');
    const s0 = gitIn(src);
    s0('init', '-q', '-b', 'master');
    fs.writeFileSync(path.join(src, 'x'), 'x\n');
    s0('add', 'x');
    s0('commit', '-qm', 'x');
    const url = pathToFileURL(src).href;
    const cwd = dirs.make('sprint-facts-lsc-');
    gitIn(cwd)('init', '-q');
    // Control: plain git with the same allowances reaches the remote, so the guarded call is a real test.
    const plain = spawnSync('git', ['-c', 'protocol.file.allow=always', 'ls-remote', url], { cwd, encoding: 'utf8', env: { ...process.env, GIT_ALLOW_PROTOCOL: 'file' } });
    expect(plain.status).toBe(0);
    const saved = process.env.GIT_ALLOW_PROTOCOL;
    process.env.GIT_ALLOW_PROTOCOL = 'file';
    try {
      const r = facts.gitRunner(cwd)(['-c', 'protocol.file.allow=always', 'ls-remote', url]);
      expect(r.ok).toBe(false);
      expect(r.stderr).toMatch(/not allowed/);
    } finally {
      if (saved === undefined) delete process.env.GIT_ALLOW_PROTOCOL;
      else process.env.GIT_ALLOW_PROTOCOL = saved;
    }
  });
});

describe('collectFacts in a disposable repository', () => {
  it('reports a pending PR that git history shows merged as a mismatch, with no GitHub at all', () => {
    const { cwd, base } = makeRepo(HANDOFF);
    const { gh, calls } = fakeGh({});
    const f = collect(cwd, gh, { offline: true });
    expect(calls).toEqual([]);
    expect(f.atomic).toBe(false);
    expect(f.github).toEqual({ status: 'disabled', reason: 'offline' });
    expect(f.git.remoteDefault).toMatchObject({ ref: 'origin/master', sha: base });
    const v = verdicts(f);
    expect(v['#101@3']).toBe('mismatch');
    expect(row(f, '#101').evidence).toEqual([expect.objectContaining({ source: 'git origin/master', state: 'merged', commit: base, observedAt: expect.any(String) })]);
    // No merge subject for #102 or #103 and no GitHub: unknown, never consistent.
    expect(v['#102@4']).toBe('unknown');
    expect(v['#103@5']).toBe('unknown');
    expect(row(f, '#102').unknownBecause!.github).toBe('offline');
    expect(v['#104@7']).toBe('not_compared');
    expect(v['feature/x@6']).toBe('unknown');
  });

  it('uses REST evidence alone for contradictions in both directions, and agrees when evidence agrees', () => {
    const { cwd } = makeRepo(HANDOFF);
    const { gh } = fakeGh({
      ...META,
      'repos/acme/widgets/pulls?state=open&per_page=100': { ok: true, data: [{ number: 103, state: 'open', merged_at: null, head: headOf('feature/x'), draft: false }] },
      'repos/acme/widgets/pulls/101': pr(101, 'open'),
      'repos/acme/widgets/pulls/102': pr(102, 'closed', '2026-12-20T00:00:00Z'),
      'repos/acme/widgets/pulls/104': pr(104, 'closed', '2026-12-21T00:00:00Z'),
      'repos/acme/widgets/branches/feature%2Fx': { ok: true, data: { name: 'feature/x' } },
      'repos/acme/widgets/pulls?state=all&head=acme%3Afeature%2Fx&per_page=10': { ok: true, data: [{ number: 103, state: 'closed', merged_at: '2026-12-22T00:00:00Z', head: headOf('feature/x') }] },
      'repos/acme/widgets/pulls?state=all&head=acme%3Afeature%2Fy&per_page=10': { ok: true, data: [] },
    });
    const f = collect(cwd, gh);
    expect(f.github.status).toBe('ok');
    const v = verdicts(f);
    // #101: REST says open but a git subject says merged: reported as conflicting, REST is not overruled.
    expect(v['#101@3']).toBe('conflicting_evidence');
    expect(v['#102@4']).toBe('mismatch');
    expect(v['#103@5']).toBe('mismatch'); // answered from the open list, without a pulls/103 call
    expect(v['feature/x@6']).toBe('mismatch');
    expect(v['feature/y@9']).toBe('not_compared');
    expect(f.github.branches.find((b: { name: string }) => b.name === 'feature/y')).toMatchObject({ onGithub: 'no (deleted or never pushed)', pulls: [] });
    expect(f.github.currentBranchPulls).toEqual([{ number: 103, headSha: 'b'.repeat(40), headMatchesLocal: 'no' }]);
    expect(f.summary).toMatchObject({ mismatch: 3, conflictingEvidence: 1 });
  });

  it('reports consistent only when observed evidence supports the statement, and keeps merged apart from closed', () => {
    const { cwd } = makeRepo('PR #101 merged.\nPR #200 is open.\nPR #300 merged as the fix.\nPR #301 closed.\nThe fix is on `fix/reused`, still open.\nPR #200 is open; PR #200 merged.\n');
    const { gh } = fakeGh({
      ...META,
      'repos/acme/widgets/pulls/101': pr(101, 'closed', '2026-12-20T00:00:00Z'),
      'repos/acme/widgets/pulls/200': pr(200, 'open'),
      'repos/acme/widgets/pulls/300': pr(300, 'closed'),
      'repos/acme/widgets/pulls/301': pr(301, 'closed'),
      // A reused branch: an old PR closed unmerged, the newest one open. The newest decides.
      'repos/acme/widgets/pulls?state=all&head=acme%3Afix%2Freused&per_page=10': { ok: true, data: [{ number: 368, state: 'closed', merged_at: null, head: headOf('fix/reused') }, { number: 371, state: 'open', merged_at: null, head: headOf('fix/reused') }] },
    });
    const f = collect(cwd, gh);
    expect(f.comparisons.map((c: Comparison) => `${c.ref}@${c.line}:${c.claim}:${c.verdict}`)).toEqual([
      '#101@1:merged:consistent',
      '#200@2:pending:consistent',
      '#200@6:pending:consistent',
      '#200@6:merged:mismatch', // the second statement on line 6 is kept, not hidden behind the first
      '#300@3:merged:mismatch',
      '#301@4:closed:consistent',
      'fix/reused@5:pending:consistent',
    ]);
  });

  it('keeps malformed or incomplete REST answers unknown, never positive evidence', () => {
    const { cwd } = makeRepo('PR #300 closed.\nPR #301 is open.\nBranch `fix/odd` is open.\nPR #302 merged.\n');
    const { gh } = fakeGh({
      ...META,
      'repos/acme/widgets/pulls/300': { ok: true, data: { number: 300, state: 'closed' } }, // no merged_at
      'repos/acme/widgets/pulls/301': pr(999, 'closed', '2026-12-20T00:00:00Z'), // another PR's answer
      'repos/acme/widgets/pulls/302': { ok: true, data: { number: 302, state: 'open', merged_at: '2026-12-20T00:00:00Z' } }, // open yet merged
      'repos/acme/widgets/branches/fix%2Fodd': { ok: true, data: { name: 'fix/other' } },
      'repos/acme/widgets/pulls?state=all&head=acme%3Afix%2Fodd&per_page=10': { ok: true, data: [{ number: 5, state: 'closed', merged_at: 'soon', head: headOf('fix/odd') }] },
      'repos/acme/widgets/pulls?state=open&per_page=100': { ok: true, data: [{ number: 7 }] },
    });
    const f = collect(cwd, gh);
    expect(verdicts(f)).toEqual({ '#300@1': 'unknown', '#301@2': 'unknown', '#302@4': 'unknown', 'fix/odd@3': 'unknown' });
    expect(row(f, '#300').unknownBecause!.github).toBe('invalid_response');
    expect(f.github.openPulls).toMatchObject({ status: 'unknown', reason: 'invalid_response' });
    expect(f.github.branches[0]).toMatchObject({ onGithub: 'unknown (invalid_response)', status: 'unknown' });
  });

  it('never lets another repository\'s evidence certify a statement', () => {
    const { cwd } = makeRepo('PR #101 is awaiting review.\n[PR #101](https://github.com/another/project/pull/101) merged.\n');
    // --repo names a different repository than origin: origin's merge subjects are not its evidence.
    const f = collect(cwd, fakeGh({}).gh, { offline: true, repo: { owner: 'other', name: 'thing' } });
    expect(f.git.mergeEvidenceWindow).toMatchObject({ status: 'unknown', reason: 'origin_is_not_the_target_repository' });
    expect(verdicts(f)).toEqual({ '#101@1': 'unknown' });
    expect(f.handoff.otherRepoPulls).toEqual([{ repo: 'another/project', number: 101, lines: [2], reason: 'another_repository' }]);
    // A fork's PR with the same branch name is not this branch's PR.
    const { gh } = fakeGh({
      ...META,
      'repos/acme/widgets/pulls?state=open&per_page=100': { ok: true, data: [{ number: 9, state: 'open', merged_at: null, head: headOf('feature/x', 'someone/widgets') }] },
    });
    const g = collect(cwd, gh);
    expect(g.github.currentBranchPulls).toEqual([]);
    expect(row(g, '#101').evidence.map((e) => e.source)).toEqual(['git origin/master']);
  });

  it('never lets local evidence certify a PR label whose link it cannot read', () => {
    // origin's history has "Feature work (#101)", so a local reading would call this consistent.
    const { cwd } = makeRepo('[PR #101](https://enterprise.example:8443/acme/widgets/pull/101) merged.\n[PR #101](https://ci.example/build/101) merged.\n');
    const f = collect(cwd, fakeGh({}).gh, { offline: true });
    expect(f.comparisons).toEqual([]);
    expect(f.handoff.otherRepoPulls).toEqual([
      { repo: '(unidentified link)', number: 101, lines: [2], reason: 'link_not_identified' },
      { repo: 'enterprise.example:8443/acme/widgets', number: 101, lines: [1], reason: 'another_repository' },
    ]);
  });

  it('uses no git merge subject when origin is unreadable or not GitHub, even with a tracking ref', () => {
    const { cwd, git } = makeRepo(HANDOFF);
    git('remote', 'set-url', 'origin', 'https://gitlab.example.invalid/acme/widgets.git');
    const f = collect(cwd, fakeGh({}).gh, { offline: true });
    expect(f.git.remoteDefault).toMatchObject({ ref: 'origin/master' }); // the ref is still there
    expect(f.git.mergeEvidenceWindow).toMatchObject({ status: 'unknown', reason: 'origin_repository_unknown' });
    expect(verdicts(f)['#101@3']).toBe('unknown');
    git('remote', 'remove', 'origin');
    git('update-ref', 'refs/remotes/origin/master', 'master');
    const g = collect(cwd, fakeGh({}).gh, { offline: true });
    expect(g.git.origin).toMatchObject({ status: 'unknown', reason: 'no_origin_remote' });
    expect(g.git.mergeEvidenceWindow).toMatchObject({ status: 'unknown', reason: 'origin_repository_unknown' });
    expect(g.summary).toMatchObject({ mismatch: 0, consistent: 0 });
  });

  it('turns an unavailable gh into unknown facts and stops calling after the first transport failure', () => {
    const { cwd } = makeRepo(HANDOFF);
    const { gh, calls } = fakeGh({}, { ok: false, reason: 'gh_not_installed', transport: true });
    const f = collect(cwd, gh);
    expect(calls).toEqual(['repos/acme/widgets']);
    expect(f.github).toMatchObject({ status: 'unknown', reason: 'gh_not_installed', observedAt: expect.any(String) });
    const v = verdicts(f);
    expect(v['#101@3']).toBe('mismatch'); // git evidence still counts
    expect(v['#102@4']).toBe('unknown');
    expect(row(f, '#102').unknownBecause!.github).toBe('gh_not_installed');
    expect(f.summary.consistent).toBe(0);
  });

  it('stops at a repository GitHub does not return, and goes partial when gh drops mid-run', () => {
    const { cwd } = makeRepo(HANDOFF);
    const missing = fakeGh({});
    const f = collect(cwd, missing.gh);
    expect(missing.calls).toEqual(['repos/acme/widgets']);
    expect(f.github).toMatchObject({ status: 'unknown', reason: 'not_found', repo: 'acme/widgets' });
    const moved = collect(cwd, fakeGh({ 'repos/acme/widgets': { ok: true, data: { full_name: 'acme/renamed', default_branch: 'master' } } }).gh);
    expect(moved.github).toMatchObject({ status: 'unknown', reason: 'repository_moved_or_renamed' });
    const drop = fakeGh(META, { ok: false, reason: 'network_unavailable', transport: true });
    const g = collect(cwd, drop.gh);
    expect(drop.calls).toEqual(['repos/acme/widgets', 'repos/acme/widgets/branches/master']);
    expect(g.github).toMatchObject({ status: 'partial', reason: 'network_unavailable' });
    expect(row(g, '#102').unknownBecause!.github).toBe('network_unavailable');
  });

  it('treats a checkout with no origin/master ref (as in CI) as unknown, not as up to date', () => {
    const { cwd, git } = makeRepo(HANDOFF);
    git('update-ref', '-d', 'refs/remotes/origin/master');
    const f = collect(cwd, fakeGh({}).gh, { offline: true });
    expect(f.git.defaultBranch).toMatchObject({ status: 'unknown', reason: 'no_default_branch' });
    expect(f.git.remoteDefault).toMatchObject({ status: 'unknown' });
    expect(f.git.mergeEvidenceWindow).toMatchObject({ status: 'unknown', reason: 'no_remote_tracking_ref' });
    expect(f.summary.consistent).toBe(0);
    expect(f.summary.mismatch).toBe(0);
    expect(verdicts(f)['#101@3']).toBe('unknown');
  });

  it('reports a failed git read as unknown, not as a definite negative', () => {
    const { cwd, git, put } = makeRepo('placeholder');
    git('checkout', '-q', '-b', 'side', 'master');
    put('side.txt', 's\n');
    git('add', 'side.txt');
    git('commit', '-qm', 'side');
    const side = git('rev-parse', 'HEAD').trim();
    git('checkout', '-q', 'feature/x');
    put('.claude/handoff/CURRENT_HANDOFF.md', `Side work at \`${side.slice(0, 10)}\` on \`feature/side\`.\n`);
    const real = facts.gitRunner(cwd);
    const failing = (pred: (a: string) => boolean) => (args: string[]): GitResult => (pred(args.join(' ')) ? { ok: false, status: 128, stdout: '', stderr: 'fatal: boom', error: null } : real(args));
    const known = facts.collectFacts({ cwd, git: real, gh: fakeGh({}).gh, offline: true });
    expect(known.git.shallow).toBe(false);
    expect(known.handoff.shas[0]).toMatchObject({ onRemoteDefault: 'no', onHead: 'no' });
    expect(known.handoff.branches[0]).toMatchObject({ local: 'no', remoteTracking: 'no' });
    // Shallow state unreadable: "not an ancestor" can no longer be claimed.
    const noShallow = facts.collectFacts({ cwd, git: failing((a) => a.includes('--is-shallow-repository')), gh: fakeGh({}).gh, offline: true });
    expect(noShallow.git.shallow).toBeNull();
    expect(noShallow.handoff.shas[0]).toMatchObject({ onRemoteDefault: 'unknown', onHead: 'unknown' });
    // symbolic-ref and ref lookups failing for another reason than "absent".
    const broken = facts.collectFacts({ cwd, git: failing((a) => a.startsWith('symbolic-ref') || a.includes('refs/heads/feature/side')), gh: fakeGh({}).gh, offline: true });
    expect(broken.git).toMatchObject({ branch: null, detached: null, branchReason: 'symbolic_ref_failed' });
    expect(broken.handoff.branches[0].local).toBe('unknown');
    const noHead = facts.collectFacts({ cwd, git: failing((a) => a.endsWith('--verify --quiet HEAD')), gh: fakeGh({}).gh, offline: true });
    expect(noHead.git).toMatchObject({ head: null, headReason: 'head_unreadable' });
  });

  it('reports a clean worktree as clean and a dirty one with its counts', () => {
    const { cwd, put, git } = makeRepo(HANDOFF);
    expect(collect(cwd, fakeGh({}).gh, { offline: true }).git.worktree).toMatchObject({ clean: true, total: 0 });
    put('a.txt', 'changed\n');
    put('new.txt', 'n\n');
    put('staged.txt', 's\n');
    git('add', 'staged.txt');
    const w = collect(cwd, fakeGh({}).gh, { offline: true }).git.worktree;
    expect(w).toMatchObject({ clean: false, staged: 1, unstaged: 1, untracked: 1, conflicted: 0 });
  });

  it('reports an untracked handoff as untracked, even when status hides untracked files', () => {
    const { cwd, put, git } = makeRepo(HANDOFF);
    put('notes/new-handoff.md', 'PR #1 is open.\n');
    git('config', 'status.showUntrackedFiles', 'no');
    const f = collect(cwd, fakeGh({}).gh, { offline: true, handoff: 'notes/new-handoff.md' });
    expect(f.handoff).toMatchObject({ path: 'notes/new-handoff.md', worktree: 'untracked', lastCommit: { status: 'unknown' } });
  });

  it('reports a HEAD that moved during the run instead of presenting one snapshot', () => {
    const { cwd } = makeRepo(HANDOFF);
    const real = facts.gitRunner(cwd);
    let headReads = 0;
    const git = (args: string[]) => {
      const r = real(args);
      if (args.join(' ') === 'rev-parse --verify --quiet HEAD' && (headReads += 1) > 1) return { ...r, stdout: `${'0'.repeat(40)}\n` };
      return r;
    };
    const f = facts.collectFacts({ cwd, git, gh: fakeGh({}).gh, offline: true });
    expect(f.git.headChangedDuringRun).toBe(true);
  });

  it('gives every fact the observedAt of its own read', () => {
    const { cwd } = makeRepo(HANDOFF);
    let tick = 0;
    const now = () => new Date(Date.UTC(2026, 0, 1, 0, 0, tick++)).toISOString();
    const { gh } = fakeGh({ ...META, 'repos/acme/widgets/pulls/102': pr(102, 'open') });
    const f = facts.collectFacts({ cwd, git: facts.gitRunner(cwd), gh, now });
    const g = f.git;
    const stamps = [g.headObservedAt, g.upstream.observedAt, g.lastFetchAt.observedAt, g.defaultBranch.observedAt, g.remoteDefault.observedAt,
      g.packageVersion.worktree.observedAt, g.packageVersion.remoteDefault.observedAt, g.worktree.observedAt, g.mergeEvidenceWindow.observedAt,
      f.handoff.observedAt, f.handoff.lastCommit.observedAt, ...f.handoff.shas.map((s: { observedAt: string }) => s.observedAt),
      ...f.handoff.branches.map((b: { observedAt: string }) => b.observedAt), f.github.defaultBranch.observedAt, f.github.defaultTip.observedAt,
      f.github.openPulls.observedAt, ...f.github.pulls.map((p: { observedAt: string }) => p.observedAt),
      ...f.github.branches.flatMap((b: { observedAt: string; onGithubObservedAt: string }) => [b.observedAt, b.onGithubObservedAt])];
    expect(stamps.every((s) => typeof s === 'string')).toBe(true);
    // The worktree is read after the remote log, so the two stamps differ.
    expect(g.worktree.observedAt > g.remoteDefault.observedAt).toBe(true);
    expect(g.remoteDefault.observedAt).toBe(g.mergeEvidenceWindow.observedAt); // one log read serves both
  });

  it('reports an unreadable handoff as unknown and keeps the other facts', () => {
    const { cwd } = makeRepo(HANDOFF);
    const f = collect(cwd, fakeGh({}).gh, { offline: true, handoff: 'missing.md' });
    expect(f.handoff).toMatchObject({ status: 'unknown', reason: 'handoff_unreadable', path: 'missing.md' });
    expect(f.comparisons).toEqual([]);
    expect(f.git.worktree.clean).toBe(true);
  });

  it('reports an object a partial clone lacks as unknown and fetches nothing', () => {
    const src = dirs.make('sprint-facts-src-');
    const s = gitIn(src);
    s('init', '-q', '-b', 'master');
    fs.writeFileSync(path.join(src, 'package.json'), '{ "version": "1.0.0" }\n');
    s('add', '.');
    s('commit', '-qm', 'one');
    s('config', 'uploadpack.allowfilter', 'true');
    const parent = dirs.make('sprint-facts-partial-');
    const url = pathToFileURL(src).href;
    execFileSync('git', [...GIT_FLAGS, '-c', 'protocol.file.allow=always', 'clone', '-q', '--filter=blob:none', url, 'clone'], { cwd: parent, env: GIT_ENV, stdio: 'pipe' });
    const cwd = path.join(parent, 'clone');
    fs.writeFileSync(path.join(src, 'package.json'), '{ "version": "2.0.0" }\n');
    s('commit', '-qam', 'two (#5)');
    const c = gitIn(cwd);
    c('-c', 'protocol.file.allow=always', 'fetch', '-q', 'origin');
    const objects = () => fs.readdirSync(path.join(cwd, '.git', 'objects', 'pack')).sort().join(',');
    const before = objects();
    const f = facts.collectFacts({ cwd, git: facts.gitRunner(cwd), gh: fakeGh({}).gh, offline: true, handoff: 'none.md' });
    expect(f.git.partialClone).toBe(true);
    expect(f.git.packageVersion.remoteDefault).toMatchObject({ status: 'unknown', reason: 'object_missing_in_partial_clone' });
    expect(objects()).toBe(before);
  });
});

describe('the CLI', () => {
  const run = (cwd: string, args: string[]) => spawnSync(process.execPath, [SCRIPT, ...args], {
    cwd, encoding: 'utf8', env: { ...process.env, GIT_CEILING_DIRECTORIES: path.dirname(cwd) },
  });

  /** Every file under .git with its bytes, so any write (index refresh, lock, ref) shows up. */
  function gitDirDigest(cwd: string) {
    const out: string[] = [];
    const walk = (d: string) => {
      for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
        const p = path.join(d, e.name);
        if (e.isDirectory()) walk(p);
        else out.push(`${path.relative(cwd, p)} ${crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex')} ${fs.statSync(p).mtimeMs}`);
      }
    };
    walk(path.join(cwd, '.git'));
    return out.join('\n');
  }

  it('prints JSON offline, exits 0 with a mismatch, and leaves .git unchanged', () => {
    const { cwd, put } = makeRepo(HANDOFF);
    put('a.txt', 'dirty\n'); // a stale stat cache is what makes a plain `git status` rewrite the index
    const before = gitDirDigest(cwd);
    const r = run(cwd, ['--offline', '--json']);
    expect(r.status).toBe(0);
    const f = JSON.parse(r.stdout);
    expect(f).toMatchObject({ tool: 'sprint-facts', atomic: false, github: { status: 'disabled' } });
    expect(f.summary.mismatch).toBe(1);
    expect(f.git.worktree.clean).toBe(false);
    expect(gitDirDigest(cwd)).toBe(before);
  });

  it('prints a text report that says it is not an atomic snapshot and names each unknown reason', () => {
    const { cwd } = makeRepo(HANDOFF);
    const r = run(cwd, ['--offline']);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('not an atomic snapshot');
    expect(r.stdout).toContain('GitHub: not read (--offline)');
    expect(r.stdout).toMatch(/MISMATCH PR #101 line 3: handoff says pending/);
    expect(r.stdout).toMatch(/UNKNOWN PR #102 line 4: .*GitHub offline/);
  });

  it('redacts credentials from handoff excerpts and commit subjects in both formats', () => {
    const token = `ghp_${'Q'.repeat(30)}`;
    const { cwd, git, put } = makeRepo(`PR #101 is open, see https://bot:${token}@github.com/acme/widgets and token=placeholder-value.\n`);
    put('b.txt', 'b\n');
    git('add', 'b.txt');
    git('commit', '-qm', `Rotate ${token} (#120)`);
    git('update-ref', 'refs/remotes/origin/master', 'HEAD');
    git('checkout', '-q', '-b', `feature/${token}`);
    git('config', `branch.feature/${token}.remote`, '.');
    git('config', `branch.feature/${token}.merge`, `refs/heads/feature/${token}`);
    for (const args of [['--offline'], ['--offline', '--json']]) {
      const r = run(cwd, args);
      expect(r.status).toBe(0);
      expect(r.stdout).toContain('[redacted]');
      expect(r.stdout).toContain('[redacted-url]');
      // Neither the token (in the handoff, a subject, the branch and its upstream) nor the credential URL.
      expect(r.stdout).not.toMatch(/QQQQ|placeholder-value|bot:|github\.com\/acme\/widgets and/);
    }
  });

  it('names the validated --repo target and an in-checkout --handoff path, as documented, in both formats', () => {
    const { cwd, put } = makeRepo(HANDOFF);
    put('notes/h.md', 'PR #1 is open.\n');
    const j = run(cwd, ['--offline', '--json', '--repo', 'acme/widgets', '--handoff', 'notes/h.md']);
    expect(j.status).toBe(0);
    expect(JSON.parse(j.stdout)).toMatchObject({ provenance: { target: 'acme/widgets' }, handoff: { path: 'notes/h.md' } });
    const t = run(cwd, ['--offline', '--repo', 'acme/widgets', '--handoff', 'notes/h.md']);
    expect(t.status).toBe(0);
    expect(t.stdout).toContain('notes/h.md');
    expect(t.stdout).toContain('Target repository: acme/widgets (from --repo)');
  });

  it('never echoes a handoff path outside the checkout', () => {
    const { cwd } = makeRepo(HANDOFF);
    const outside = path.join(dirs.make('sprint-facts-out-'), 'secret-name-handoff.md');
    fs.writeFileSync(outside, 'PR #1 is open.\n');
    for (const p of [outside, path.join(path.dirname(outside), 'missing-secret-name.md')]) {
      const r = run(cwd, ['--offline', '--json', '--handoff', p]);
      expect(r.status).toBe(0);
      expect(JSON.parse(r.stdout).handoff.path).toBe('(outside the checkout)');
      expect(r.stdout).not.toContain('secret-name');
    }
  });

  it('exits 1 outside a Git work tree and 2 on bad usage, with fixed lines that echo nothing', () => {
    const plain = dirs.make('sprint-facts-plain-');
    const outside = run(plain, ['--offline']);
    expect(outside.status).toBe(1);
    expect(outside.stderr).toBe('sprint-facts: NOT_A_GIT_WORK_TREE: not inside a Git work tree\n');
    const bad = run(plain, ['--token=placeholder-secret']);
    expect(bad.status).toBe(2);
    expect(bad.stderr).toMatch(/^sprint-facts: unknown argument at position 1\n/);
    expect(bad.stderr).not.toContain('placeholder-secret');
  });
});
