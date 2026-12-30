#!/usr/bin/env node
/**
 * Pre-push shortcut for planning documents.
 *
 * Every push used to run the whole unit + regression suite and the TDD report, so a planning round that changed
 * three Markdown files waited for every service build and test. A push that changes ONLY planning documents now runs
 * the checks that read them, and nothing else. Anything else takes the full path.
 *
 *   node scripts/prepush-planning.js scope <remote>   reads git's pre-push lines on stdin; exit 0 = planning documents
 *                                                     only, 3 = run everything (the reason is printed)
 *   node scripts/prepush-planning.js check            runs the checks for planning documents; exit 0 only if all pass
 *
 * The shortcut must be proven, never assumed. No ref to push, a deletion, a tag, a push to master or main, a base this
 * clone does not hold, a path outside PLANNING, a removed file (a guide or an ADR may link to it), a mode other than a
 * plain file, or any error: run everything. The full suite still runs in CI on every pull request, whatever this decides.
 */

const { execFileSync, spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const FULL = 3;
const ZERO = /^0+$/;
const PLAIN_FILE = '100644';
const ABSENT = '000000';

/**
 * Markdown that no build, service or published page reads. ADRs, guides, concepts, gotchas, CONTEXT.md and landing
 * content are absent on purpose: karmyq.org is generated from some of them, so they need the landing build and tests.
 * So are the capture manifests under docs/design/<sprint>/captures/: the landing suite reads them to prove that the
 * site's screenshots are verified.
 */
const PLANNING = [
  /^docs\/superpowers\/.+\.md$/,
  /^docs\/design\/(?:(?!captures\/)[^/]+\/)*[^/]+\.md$/,
  /^docs\/(?:BUGS|IDEAS)\.md$/,
  /^\.claude\/handoff\/.+\.md$/,
  /^\.claude\/skills\/.+\.md$/,
  /^AGENTS\.md$/,
];

/** The regression suites that read those documents in this checkout (tests/regression/<name>.test.ts). */
const SUITES = [
  'doc-context-drift-gate', // push recipes and setup commands in the playbooks, skills and live handoff
  'sprint-123-license-consistency-gate', // licence claims in every tracked file
  'sprint-127-gotcha-registry-gate', // gotcha scopes still match a tracked path
  'sprint-151-kg-hardening',
  'sprint-152-adr-record', // BUGS.md sections name their ADRs
  'sprint-152-impact-governs', // stale claims in every tracked Markdown file
  'sprint-152-inputs',
];

const isPlanning = (file) => PLANNING.some((re) => re.test(file));

class RunEverything extends Error {}

/** Git's pre-push lines: `<local ref> <local sha> <remote ref> <remote sha>`. */
function parseRefs(stdin) {
  return stdin.split('\n').filter((l) => l.trim() !== '').map((line) => {
    const parts = line.trim().split(' ');
    if (parts.length !== 4) throw new RunEverything('git described the push in a form this check does not know');
    const [, localSha, remoteRef, remoteSha] = parts;
    return { localSha, remoteRef, remoteSha };
  });
}

/** Files that differ between two commits. Renames are off, so a file moved into docs/ still shows where it left. */
function changedFiles(git, from, to) {
  const fields = git('diff', '--raw', '-z', '--no-renames', '--no-ext-diff', '--ignore-submodules=none', from, to, '--').split('\0');
  const files = [];
  for (let i = 0; i + 1 < fields.length; i += 2) {
    const [oldMode, newMode] = fields[i].slice(1).split(' ');
    files.push({ file: fields[i + 1], modes: [oldMode, newMode] });
  }
  return files;
}

/**
 * The commit this push is compared with. An existing branch: what the remote holds now, which had its own push. A new
 * branch: where it left the remote's default branch, so everything it adds counts, not only its last commit.
 */
function baseOf(git, remote, { localSha, remoteSha }) {
  const base = ZERO.test(remoteSha) ? undefined : remoteSha;
  if (base) {
    try {
      git('cat-file', '-e', `${base}^{commit}`);
      return base;
    } catch {
      throw new RunEverything('the remote branch holds commits this clone does not have');
    }
  }
  for (const name of ['master', 'main']) {
    try {
      return git('merge-base', `refs/remotes/${remote}/${name}`, localSha).trim();
    } catch {
      // try the next name
    }
  }
  throw new RunEverything('no known point where this branch left the default branch');
}

/** The planning documents this push changes. Throws RunEverything, with the reason, for any other push. */
function planningFiles(stdin, remote, git) {
  const refs = parseRefs(stdin);
  if (refs.length === 0) throw new RunEverything('git named nothing to push');
  const files = new Set();
  for (const ref of refs) {
    if (ZERO.test(ref.localSha)) throw new RunEverything('the push deletes a branch');
    if (!ref.remoteRef.startsWith('refs/heads/')) throw new RunEverything(`${ref.remoteRef} is not a branch`);
    if (/^refs\/heads\/(?:master|main)$/.test(ref.remoteRef)) throw new RunEverything('the push goes to the default branch');
    for (const { file, modes } of changedFiles(git, baseOf(git, remote, ref), ref.localSha)) {
      if (!isPlanning(file)) throw new RunEverything(`${file} is not a planning document`);
      if (modes[1] === ABSENT) throw new RunEverything(`${file} is removed`);
      if (!modes.every((m) => m === PLAIN_FILE || m === ABSENT)) throw new RunEverything(`${file} is not a plain file`);
      files.add(file);
    }
  }
  if (files.size === 0) throw new RunEverything('the push changes no file');
  return [...files].sort();
}

function scope(stdin, remote, { cwd = process.cwd(), log = console.log } = {}) {
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 });
  try {
    const files = planningFiles(stdin, remote || 'origin', git);
    log(`Planning documents only (${files.length}):`);
    for (const f of files) log(`   ${f}`);
    return 0;
  } catch (e) {
    log(`Full checks: ${e instanceof RunEverything ? e.message : 'could not tell what this push changes'}`);
    return FULL;
  }
}

function check({ log = console.log } = {}) {
  const testPaths = SUITES.map((s) => path.join(ROOT, 'tests', 'regression', `${s}.test.ts`));
  const missing = testPaths.filter((p) => !fs.existsSync(p));
  if (missing.length) {
    log(`❌ planning checks name a suite that is not there: ${missing.map((p) => path.relative(ROOT, p)).join(', ')}`);
    return 1;
  }
  const steps = [
    { name: 'knowledge graph', cwd: ROOT, args: [path.join(ROOT, 'scripts', 'kg-build.js'), 'check'] },
  ];
  try {
    const jest = require.resolve('jest/bin/jest', { paths: [path.join(ROOT, 'tests')] });
    steps.push({ name: 'document suites', cwd: path.join(ROOT, 'tests'), args: [jest, '--runTestsByPath', ...testPaths] });
  } catch {
    log('❌ planning checks need the repository installed (npm ci): Jest was not found');
    return 1;
  }
  for (const { name, cwd, args } of steps) {
    log(`— ${name}`);
    const { status } = spawnSync(process.execPath, args, { cwd, stdio: 'inherit' });
    if (status !== 0) {
      log(`❌ ${name} failed`);
      return 1;
    }
  }
  return 0;
}

module.exports = { FULL, SUITES, check, isPlanning, planningFiles, scope };

if (require.main === module) {
  const [mode, remote] = process.argv.slice(2);
  if (mode === 'scope') process.exitCode = scope(fs.readFileSync(0, 'utf8'), remote);
  else if (mode === 'check') process.exitCode = check();
  else {
    console.error('usage: prepush-planning.js scope <remote> | check');
    process.exitCode = 2;
  }
}
