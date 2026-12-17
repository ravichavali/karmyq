#!/usr/bin/env node
/**
 * Sprint 156: prove that every explicitly named Jest suite actually EXECUTED.
 *
 * A named-suite CI step (the landing pair, the dedicated destructive reset) must go red when an
 * intended suite is deleted, renamed or skipped - even when its siblings pass. `jest --testPathPatterns`
 * (a regex) silently matches nothing for a deleted file, so the call site instead declares the exact
 * paths ONCE, passes them to `jest --runTestsByPath ... --json --outputFile <file>` and to this checker.
 * Expectations are the requested paths, never Jest discovery (`--listTests`).
 *
 * The checker judges EXECUTION evidence, not pass/fail: Jest's own exit status still decides test
 * failures, and the call site must fail on either.
 *
 * Jest JSON shape relied on (verified against @jest/test-result 30.x `formatTestResults`,
 * node_modules/@jest/test-result/build/index.js and index.d.ts FormattedTestResults):
 *   { startTime: <epoch ms Jest started>, testResults: [{ name: <ABSOLUTE test file path>,
 *     assertionResults: [{ status: 'passed'|'failed'|'pending'|'skipped'|'todo'|'focused'|'disabled' }] }] }
 * A suite that fails to load has an empty assertionResults. A test counts as executed when its status
 * is `passed` or `failed`.
 *
 * CLI:   node check-jest-suite-evidence.js --results <file> --since <epoch ms> [--cwd <dir>] -- <path>...
 * Exit:  0 every requested path executed >= 1 test
 *        1 evidence problem(s), one line each on stderr
 *        2 invalid invocation (missing --results/--since, unknown flag)
 * --cwd is the directory the requested paths are relative to (Jest's cwd); default process.cwd().
 * A relative --cwd resolves against process.cwd(). Pass the directory Jest ran in.
 * --since is captured by the call site just before Jest starts; results whose startTime is older are stale.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const EXECUTED_STATUSES = new Set(['passed', 'failed']);

/**
 * Split a path into { path, drive, win, absolute, unc }: forward slashes, the drive letter moved to `drive`
 * (null when there is none), no `.`/`..`; win = had a drive or is UNC. A UNC path (`\\server\share\...`)
 * keeps its leading `//`, so it never equals a root-relative `/server/share/...` on some drive, and its
 * `server/share` is its root: kept verbatim, never removed by `..`, as Windows resolves it. As on Windows,
 * a path is UNC only when it names both a server and a share: `\\server` alone is root-relative.
 */
function split(p) {
  let s = String(p).replace(/\\/g, '/');
  let win = false;
  let driveLetter = null;
  const drive = /^([A-Za-z]):(?=\/|$)/.exec(s);
  const uncRoot = drive ? null : /^\/\/([^/]+)\/+([^/]+)/.exec(s);
  const unc = Boolean(uncRoot);
  const out = [];
  if (drive) {
    win = true;
    driveLetter = drive[1];
    s = s.slice(2);
  } else if (unc) {
    win = true;
    out.push(uncRoot[1], uncRoot[2]);
    s = s.slice(uncRoot[0].length);
  }
  const rootLength = out.length;
  // Collapse `.`, `..` and duplicate slashes without touching the host filesystem.
  const absolute = unc || s.startsWith('/');
  for (const part of s.split('/')) {
    if (part === '' || part === '.') continue;
    if (part === '..') {
      if (out.length > rootLength && out[out.length - 1] !== '..') out.pop();
      else if (!absolute) out.push('..');
      continue;
    }
    out.push(part);
  }
  return { path: (unc ? '//' : absolute ? '/' : '') + out.join('/'), drive: driveLetter, win, absolute, unc };
}

/**
 * THE comparable form of a path: forward slashes, resolved against `cwd` when relative, `.`/`..`
 * collapsed, the drive letter kept as a `c:` prefix when the path (or the cwd it is relative to) has
 * one, and lower-cased when the platform is win32 or the path is Windows-style. A root-relative path
 * (`\repo\a.test.ts`) is on the cwd's drive, or under the cwd's UNC `//server/share`, as Windows
 * resolves it; with a drive-less cwd it stays drive-less. Windows filesystems
 * are case-insensitive, so a drive-less cwd on win32 must still match Jest's `C:\...` names;
 * POSIX CI paths never carry a drive letter and stay case-sensitive. Compare keys with sameFile.
 */
function key(p, cwd, platform) {
  let r = split(p);
  if (!r.absolute && !r.win) {
    const base = split(cwd);
    // A join adds no root: onto `/` it adds no slash (`//name` would read as UNC), onto an empty path none at all.
    const joined = !base.path || base.path.endsWith('/') ? base.path + r.path : `${base.path}/${r.path}`;
    r = { path: split(joined).path, drive: base.drive, win: base.win };
  } else if (!r.drive && !r.unc) {
    const base = split(cwd);
    if (base.drive) r = { path: r.path, drive: base.drive, win: true };
    else if (base.unc) r = { path: base.path.split('/').slice(0, 4).join('/') + r.path, drive: null, win: true };
  }
  const k = (r.drive ? `${r.drive}:` : '') + r.path;
  return r.win || platform === 'win32' ? k.toLowerCase() : k;
}

/** A key's drive prefix. A key with a drive is always lower-cased, so the prefix is too. */
const DRIVE_PREFIX = /^[a-z]:/;

/**
 * Same file: equal keys, or equal paths when exactly one side names a drive (the other side's drive
 * is unknown, such as a drive-less cwd). When both sides name a drive, the drives must agree:
 * `C:\repo\a.test.ts` and `D:\repo\a.test.ts` are different files.
 */
function sameFile(a, b) {
  if (a === b) return true;
  const aDrive = DRIVE_PREFIX.test(a);
  if (aDrive === DRIVE_PREFIX.test(b)) return false;
  return a.replace(DRIVE_PREFIX, '') === b.replace(DRIVE_PREFIX, '');
}

function fmt(p) {
  return String(p).replace(/\\/g, '/');
}

/**
 * Pure check. `jsonText` is the raw results file text (null when the file is missing).
 * Returns { ok, problems: string[] }.
 */
function checkEvidence({ jsonText, since, cwd, requested, platform = process.platform }) {
  const problems = [];
  const paths = Array.isArray(requested) ? requested : [];

  if (paths.length === 0) problems.push('no suite paths were requested; nothing can be proven');
  const requestedKeys = paths.map((p) => ({ raw: p, key: key(p, cwd, platform) }));
  requestedKeys.forEach(({ raw, key: k }, i) => {
    if (requestedKeys.slice(0, i).some((earlier) => sameFile(earlier.key, k))) {
      problems.push(`requested path is duplicated: ${fmt(raw)}`);
    }
  });

  if (jsonText === null || jsonText === undefined) {
    problems.push('Jest results file is missing (Jest did not write it)');
    return { ok: false, problems };
  }
  if (String(jsonText).trim() === '') {
    problems.push('Jest results file is empty');
    return { ok: false, problems };
  }
  let results;
  try {
    results = JSON.parse(jsonText);
  } catch (err) {
    problems.push(`Jest results file is not valid JSON: ${err.message}`);
    return { ok: false, problems };
  }
  if (!results || typeof results !== 'object' || !Array.isArray(results.testResults) ||
      typeof results.startTime !== 'number') {
    problems.push('Jest results file is not Jest JSON output (needs numeric startTime and a testResults array)');
    return { ok: false, problems };
  }
  if (typeof since === 'number' && results.startTime < since) {
    problems.push(
      `Jest results are stale: startTime ${results.startTime} is before the freshness bound ${since}`);
    return { ok: false, problems };
  }

  const entries = results.testResults.map((tr) => ({
    key: key(tr && tr.name, cwd, platform),
    name: tr && tr.name,
    assertions: Array.isArray(tr && tr.assertionResults) ? tr.assertionResults : [],
  }));

  for (const { raw, key: k } of requestedKeys) {
    const matches = entries.filter((e) => sameFile(e.key, k));
    if (matches.length === 0) {
      problems.push(`requested suite has no result (missing, deleted or not run): ${fmt(raw)}`);
      continue;
    }
    const executed = matches.some((e) => e.assertions.some((a) => EXECUTED_STATUSES.has(a && a.status)));
    if (!executed) {
      problems.push(`requested suite executed zero tests (skipped-only or failed to load): ${fmt(raw)}`);
    }
  }

  for (const e of entries) {
    if (!requestedKeys.some((r) => sameFile(r.key, e.key))) {
      problems.push(`results contain a suite that was not requested: ${fmt(e.name)}`);
    }
  }

  return { ok: problems.length === 0, problems };
}

function parseArgs(argv) {
  const opts = { results: null, since: null, cwd: process.cwd(), requested: [] };
  let i = 0;
  for (; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--') {
      opts.requested = argv.slice(i + 1);
      return opts;
    }
    if (a === '--results' || a === '--since' || a === '--cwd') {
      const v = argv[++i];
      if (v === undefined) throw new Error(`${a} needs a value`);
      if (a === '--results') opts.results = v;
      else if (a === '--cwd') opts.cwd = path.resolve(v);
      else {
        if (!/^\d+$/.test(v)) throw new Error('--since must be an epoch millisecond integer');
        opts.since = Number(v);
      }
      continue;
    }
    throw new Error(`unknown argument: ${a}`);
  }
  return opts;
}

function main(argv) {
  let opts;
  try {
    opts = parseArgs(argv);
    if (!opts.results) throw new Error('--results <file> is required');
    if (opts.since === null) throw new Error('--since <epoch ms> is required');
  } catch (err) {
    console.error(`check-jest-suite-evidence: ${err.message}`);
    console.error('usage: check-jest-suite-evidence.js --results <file> --since <epoch ms> [--cwd <dir>] -- <path>...');
    return 2;
  }
  let jsonText = null;
  try {
    jsonText = fs.readFileSync(opts.results, 'utf8');
  } catch (err) {
    if (err.code !== 'ENOENT') {
      console.error(`check-jest-suite-evidence: FAIL Jest results file is unreadable (${err.code || err.message}): ${fmt(opts.results)}`);
      return 1;
    }
  }
  const { ok, problems } = checkEvidence({
    jsonText, since: opts.since, cwd: opts.cwd, requested: opts.requested,
  });
  if (!ok) {
    for (const p of problems) console.error(`check-jest-suite-evidence: FAIL ${p}`);
    return 1;
  }
  console.log(`check-jest-suite-evidence: OK ${opts.requested.length} requested suite(s) each executed at least one test`);
  return 0;
}

if (require.main === module) {
  process.exitCode = main(process.argv.slice(2));
}

module.exports = { checkEvidence };
