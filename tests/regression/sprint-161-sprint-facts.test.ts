/**
 * Sprint 161 PR B: scripts/sprint-facts.js reports read-only sprint facts, and tells a contradiction
 * apart from missing evidence.
 *
 *  1. pure helpers: status words near a reference, reference extraction, remote parsing, gh result
 *     classification, merge subjects and porcelain parsing;
 *  2. collectFacts in a disposable repository (real git, injected gh): a handoff that says pending
 *     while git or GitHub REST shows the PR merged is a mismatch; unavailable gh, a missing
 *     remote-tracking ref (CI checkouts have no origin/master) or no PR for a branch is unknown,
 *     never consistent; clean versus dirty worktree; HEAD moving during the run;
 *  3. the CLI: --offline JSON, text output, exit 1 outside a work tree, exit 2 on bad usage, and a run
 *     that leaves the repository's .git directory byte for byte unchanged.
 * Every repository is built under the OS temp directory, so the test never reads this checkout's refs.
 */
import { execFileSync, spawnSync } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { ROOT, scratchDirs } from './helpers/workspaces';

const SCRIPT = path.join(ROOT, 'scripts', 'sprint-facts.js');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const facts = require('../../scripts/sprint-facts.js');

type GhResult = { ok: boolean; data?: unknown; reason?: string; transport?: boolean };
type Gh = (endpoint: string) => GhResult;

const dirs = scratchDirs();
afterAll(() => dirs.cleanup());

const GIT_ENV = {
  ...process.env,
  GIT_AUTHOR_NAME: 'test', GIT_AUTHOR_EMAIL: 'test@example.invalid',
  GIT_COMMITTER_NAME: 'test', GIT_COMMITTER_EMAIL: 'test@example.invalid',
};
const GIT_FLAGS = ['-c', 'commit.gpgsign=false', '-c', 'core.autocrlf=false', '-c', 'core.hooksPath=.git/no-hooks'];

function makeRepo(handoff: string) {
  const cwd = dirs.make('sprint-facts-');
  const git = (...args: string[]) => execFileSync('git', [...GIT_FLAGS, ...args], { cwd, env: GIT_ENV, stdio: 'pipe' }).toString();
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

const pr = (state: string, merged_at: string | null = null) => ({ ok: true, data: { state, merged_at, merge_commit_sha: merged_at ? 'f'.repeat(40) : null } });

function collect(cwd: string, gh: Gh, opts: Record<string, unknown> = {}) {
  return facts.collectFacts({ cwd, git: facts.gitRunner(cwd), gh, ...opts });
}

function verdicts(f: { comparisons: Array<{ ref: string; line: number; verdict: string }> }) {
  return Object.fromEntries(f.comparisons.map((c) => [`${c.ref}@${c.line}`, c.verdict]));
}

describe('pure helpers', () => {
  it('reads status words near a reference and keeps "open" and "NEXT" narrow', () => {
    const c = facts.classifyClaim;
    expect(c('PR #3 is awaiting review')).toBe('pending');
    expect(c('PR #3 is not merged')).toBe('pending');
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

  it('extracts pull, issue, bare, SHA and branch references with their lines', () => {
    const r = facts.extractReferences(HANDOFF);
    expect(r.pulls.map((p: { number: number }) => p.number)).toEqual([101, 102, 103, 104]);
    expect(r.pulls[0].mentions).toEqual([{ line: 3, claim: 'pending', excerpt: 'PR #101 is awaiting review.' }]);
    expect(r.pulls[1].mentions[0].claim).toBe('pending');
    expect(r.pulls[2].mentions[0].claim).toBe('merged');
    expect(r.pulls[3].mentions[0].claim).toBe('unstated');
    expect(r.issues.map((i: { number: number }) => i.number)).toEqual([353]);
    expect(r.bare.map((i: { number: number }) => i.number)).toEqual([195]);
    expect(r.shas).toEqual([{ sha: 'abcdef1', mentions: [{ line: 5 }] }]);
    // docs/plans/x.md is a path, not a branch.
    expect(r.branches.map((b: { name: string }) => b.name)).toEqual(['feature/x', 'feature/y']);
    expect(r.branches[0].mentions[0].claim).toBe('pending');
  });

  it('counts one mention per line for "[PR #N](…/pull/N)" and skips HTML entities and CRLF noise', () => {
    const r = facts.extractReferences('[PR #7](https://github.com/o/r/pull/7) merged.\r\nIt&#39;s fine; `fix/z` (open)\r\n');
    expect(r.pulls).toEqual([{ number: 7, mentions: [{ line: 1, claim: 'merged', excerpt: '[PR #7](https://github.com/o/r/pull/7) merged.' }] }]);
    expect(r.bare).toEqual([]);
    expect(r.branches[0]).toMatchObject({ name: 'fix/z', mentions: [{ line: 2, claim: 'pending' }] });
  });

  it('reads every number of a PR list, and never counts a status word inside the reference itself', () => {
    const r = facts.extractReferences('Merged PRs #361, #362 and #363.\nBranch `docs/x-draft` merged.\n');
    expect(r.pulls.map((p: { number: number }) => p.number)).toEqual([361, 362, 363]);
    expect(r.pulls.map((p: { mentions: Array<{ claim: string }> }) => p.mentions[0].claim)).toEqual(['merged', 'merged', 'merged']);
    expect(r.bare).toEqual([]);
    expect(r.branches[0]).toMatchObject({ name: 'docs/x-draft', mentions: [{ claim: 'merged' }] });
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

  it('validates arguments, including --repo before it can reach an endpoint', () => {
    const a = facts.parseArgs;
    expect(a(['--json', '--offline'])).toMatchObject({ json: true, offline: true });
    expect(a(['--repo', 'acme/widgets'])).toMatchObject({ repo: { owner: 'acme', name: 'widgets' } });
    expect(a(['--repo', 'acme/../x']).error).toMatch(/--repo/);
    expect(a(['--repo', '..', ]).error).toMatch(/--repo/);
    expect(a(['--repo']).error).toMatch(/needs a value/);
    expect(a(['--handoff', '--json']).error).toMatch(/needs a value/);
    expect(a(['--fetch']).error).toMatch(/unknown argument/);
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

  it('reads squash and merge-commit subjects, and rename entries in porcelain output', () => {
    const m = facts.mergeEvidenceFromLog(`${'a'.repeat(40)}\0Fix thing (#12)\n${'b'.repeat(40)}\0Merge pull request #9 from o/x\n${'c'.repeat(40)}\0Mentions #5 in passing\n`);
    expect([...m.keys()]).toEqual([12, 9]);
    const p = facts.parsePorcelain('R  new.txt\0old.txt\0 M b.txt\0?? c.txt\0UU d.txt\0');
    expect(p).toMatchObject({ staged: 1, unstaged: 1, untracked: 1, conflicted: 1, total: 4, clean: false });
    expect(p.paths).toEqual(['R  new.txt', ' M b.txt', '?? c.txt', 'UU d.txt']);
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
    const row = f.comparisons.find((c: { ref: string }) => c.ref === '#101');
    expect(row.evidence).toEqual([expect.objectContaining({ source: 'git origin/master', state: 'merged', commit: base })]);
    // No merge subject for #102 or #103 and no GitHub: unknown, never consistent.
    expect(v['#102@4']).toBe('unknown');
    expect(v['#103@5']).toBe('unknown');
    expect(f.comparisons.find((c: { ref: string }) => c.ref === '#102').unknownBecause.github).toBe('offline');
    expect(v['#104@7']).toBe('not_compared');
    expect(v['feature/x@6']).toBe('unknown');
  });

  it('uses REST evidence alone for contradictions in both directions, and agrees when evidence agrees', () => {
    const { cwd } = makeRepo(HANDOFF);
    const { gh } = fakeGh({
      'repos/acme/widgets': { ok: true, data: { default_branch: 'master' } },
      'repos/acme/widgets/pulls?state=open&per_page=100': { ok: true, data: [{ number: 103, head: { ref: 'feature/x', sha: 'x' }, draft: false }] },
      'repos/acme/widgets/pulls/101': pr('open'),
      'repos/acme/widgets/pulls/102': pr('closed', '2026-12-20T00:00:00Z'),
      'repos/acme/widgets/pulls/103': pr('open'),
      'repos/acme/widgets/pulls/104': pr('closed', '2026-12-21T00:00:00Z'),
      'repos/acme/widgets/branches/feature%2Fx': { ok: true, data: { name: 'feature/x' } },
      'repos/acme/widgets/pulls?state=all&head=acme%3Afeature%2Fx&per_page=10': { ok: true, data: [{ number: 103, state: 'closed', merged_at: '2026-12-22T00:00:00Z' }] },
      'repos/acme/widgets/pulls?state=all&head=acme%3Afeature%2Fy&per_page=10': { ok: true, data: [] },
    });
    const f = collect(cwd, gh);
    expect(f.github.status).toBe('ok');
    const v = verdicts(f);
    // #101: REST says open but a git subject says merged: reported as conflicting, REST is not overruled.
    expect(v['#101@3']).toBe('conflicting_evidence');
    expect(v['#102@4']).toBe('mismatch');
    expect(v['#103@5']).toBe('mismatch');
    expect(v['feature/x@6']).toBe('mismatch');
    expect(v['feature/y@9']).toBe('not_compared');
    expect(f.github.branches.find((b: { name: string }) => b.name === 'feature/y')).toMatchObject({ onGithub: 'no (deleted or never pushed)', pulls: [] });
    expect(f.github.currentBranchPulls).toEqual([{ number: 103, headSha: 'x', headMatchesLocal: 'no' }]);
    expect(f.summary).toMatchObject({ mismatch: 3, conflictingEvidence: 1 });
  });

  it('reports consistent only when observed evidence supports the statement, and keeps merged apart from closed', () => {
    const { cwd } = makeRepo('PR #101 merged.\nPR #200 is open.\nPR #300 merged as the fix.\nPR #301 closed.\nThe fix is on `fix/reused`, still open.\n');
    const { gh } = fakeGh({
      'repos/acme/widgets': { ok: true, data: { default_branch: 'master' } },
      'repos/acme/widgets/pulls/101': pr('closed', '2026-12-20T00:00:00Z'),
      'repos/acme/widgets/pulls/200': pr('open'),
      'repos/acme/widgets/pulls/300': pr('closed'),
      'repos/acme/widgets/pulls/301': pr('closed'),
      // A reused branch: an old PR closed unmerged, the newest one open. The newest decides.
      'repos/acme/widgets/pulls?state=all&head=acme%3Afix%2Freused&per_page=10': { ok: true, data: [{ number: 368, state: 'closed', merged_at: null }, { number: 371, state: 'open', merged_at: null }] },
    });
    const f = collect(cwd, gh);
    expect(verdicts(f)).toEqual({ '#101@1': 'consistent', '#200@2': 'consistent', '#300@3': 'mismatch', '#301@4': 'consistent', 'fix/reused@5': 'consistent' });
  });

  it('turns an unavailable gh into unknown facts and stops calling after the first transport failure', () => {
    const { cwd } = makeRepo(HANDOFF);
    const { gh, calls } = fakeGh({}, { ok: false, reason: 'gh_not_installed', transport: true });
    const f = collect(cwd, gh);
    expect(calls).toEqual(['repos/acme/widgets']);
    expect(f.github.status).toBe('unknown');
    expect(f.github.reason).toBe('gh_not_installed');
    const v = verdicts(f);
    expect(v['#101@3']).toBe('mismatch'); // git evidence still counts
    expect(v['#102@4']).toBe('unknown');
    expect(f.comparisons.find((c: { ref: string }) => c.ref === '#102').unknownBecause.github).toBe('gh_not_installed');
    expect(f.summary.consistent).toBe(0);
  });

  it('stops at a repository GitHub does not return, and goes partial when gh drops mid-run', () => {
    const { cwd } = makeRepo(HANDOFF);
    const missing = fakeGh({});
    const f = collect(cwd, missing.gh);
    expect(missing.calls).toEqual(['repos/acme/widgets']);
    expect(f.github).toMatchObject({ status: 'unknown', reason: 'not_found', repo: 'acme/widgets' });
    const drop = fakeGh({ 'repos/acme/widgets': { ok: true, data: { default_branch: 'master' } } }, { ok: false, reason: 'network_unavailable', transport: true });
    const g = collect(cwd, drop.gh);
    expect(drop.calls).toEqual(['repos/acme/widgets', 'repos/acme/widgets/branches/master']);
    expect(g.github).toMatchObject({ status: 'partial', reason: 'network_unavailable' });
    expect(g.comparisons.find((c: { ref: string }) => c.ref === '#102').unknownBecause.github).toBe('network_unavailable');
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

  it('reports an untracked handoff as untracked, not modified', () => {
    const { cwd, put } = makeRepo(HANDOFF);
    put('notes/new-handoff.md', 'PR #1 is open.\n');
    const f = collect(cwd, fakeGh({}).gh, { offline: true, handoff: 'notes/new-handoff.md' });
    expect(f.handoff).toMatchObject({ path: 'notes/new-handoff.md', worktree: 'untracked', lastCommit: { status: 'unknown' } });
  });

  it('reports an unreadable handoff as unknown and keeps the other facts', () => {
    const { cwd } = makeRepo(HANDOFF);
    const f = collect(cwd, fakeGh({}).gh, { offline: true, handoff: 'missing.md' });
    expect(f.handoff).toMatchObject({ status: 'unknown', reason: 'handoff_unreadable', path: 'missing.md' });
    expect(f.comparisons).toEqual([]);
    expect(f.git.worktree.clean).toBe(true);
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

  it('exits 1 outside a Git work tree and 2 on bad usage', () => {
    const plain = dirs.make('sprint-facts-plain-');
    const outside = run(plain, ['--offline']);
    expect(outside.status).toBe(1);
    expect(outside.stderr).toMatch(/^sprint-facts: NOT_A_GIT_WORK_TREE/);
    const bad = run(plain, ['--fetch']);
    expect(bad.status).toBe(2);
    expect(bad.stderr).toMatch(/unknown argument: --fetch/);
  });
});
