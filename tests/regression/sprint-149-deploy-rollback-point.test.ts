/**
 * Sprint 149 PR A, Task 9 -- BUG-114: the deploy's "previous commit" was always the new one.
 *
 * CI's "Pre-deploy cleanup" step resets the host to origin/master BEFORE scripts/deploy.sh reads
 * HEAD as its rollback point. The fix records the host's real HEAD in a state file before the
 * reset (aborting if it cannot), and deploy.sh reads it once through scripts/lib/deploy-rollback-point.sh.
 *
 * This suite runs the REAL ci.yml heredoc body, which executes `git fetch`, `git reset --hard
 * origin/master` and `git clean -ffd`. Safety rails (see the task brief):
 *  - the sandbox lives under the OS temp dir and is asserted to be outside this checkout;
 *  - every spawn gets cwd inside the sandbox, HOME = sandbox home and GIT_CEILING_DIRECTORIES;
 *  - the shell's identity and GNU find are asserted before anything runs;
 *  - the real checkout's HEAD, branch and porcelain status are tripwired around the suite.
 */
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import { execFileSync } from 'child_process'
import * as YAML from 'yaml'

const REPO_ROOT = path.resolve(__dirname, '..', '..')
const CI_YML = path.join(REPO_ROOT, '.github', 'workflows', 'ci.yml')
const LIB = path.join(REPO_ROOT, 'scripts', 'lib', 'deploy-rollback-point.sh')
const DEPLOY_SH = path.join(REPO_ROOT, 'scripts', 'deploy.sh')

const toPosix = (p: string) => p.replace(/\\/g, '/')

interface Sandbox {
  root: string
  home: string
  origin: string
  seed: string
  host: string
  shaA: string
  shaB: string
}

interface RunResult {
  code: number
  stdout: string
  stderr: string
}

function sandboxEnv(sb: { root: string; home: string }, extra: Record<string, string> = {}): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    HOME: toPosix(sb.home),
    GIT_CEILING_DIRECTORIES: toPosix(sb.root),
    ...extra,
  }
  delete env.DEPLOY_ROLLBACK_POINT
  for (const [k, v] of Object.entries(extra)) env[k] = v
  return env
}

function run(cmd: string, args: string[], cwd: string, env: NodeJS.ProcessEnv): RunResult {
  // Refuse to spawn anywhere that is not inside an OS-temp sandbox.
  const resolved = path.resolve(cwd)
  if (resolved.startsWith(path.resolve(REPO_ROOT))) {
    throw new Error(`SAFETY: refusing to spawn with cwd inside the real checkout: ${resolved}`)
  }
  try {
    const stdout = execFileSync(cmd, args, { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
    return { code: 0, stdout, stderr: '' }
  } catch (e) {
    const err = e as { status: number | null; stdout?: string; stderr?: string }
    return { code: err.status ?? -1, stdout: err.stdout ?? '', stderr: err.stderr ?? '' }
  }
}

function git(cwd: string, env: NodeJS.ProcessEnv, ...args: string[]): string {
  const r = run(
    'git',
    ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args],
    cwd,
    env,
  )
  if (r.code !== 0) throw new Error(`git ${args.join(' ')} failed in ${cwd}: ${r.stderr}`)
  return r.stdout.trim()
}

const sandboxes: string[] = []

function makeSandbox(): Sandbox {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sprint149-rollback-'))
  sandboxes.push(root)
  if (path.resolve(root).startsWith(path.resolve(REPO_ROOT))) {
    throw new Error(`SAFETY: sandbox ${root} is inside the repo ${REPO_ROOT}`)
  }
  const home = path.join(root, 'home')
  const origin = path.join(root, 'origin.git')
  const seed = path.join(root, 'seed')
  const host = path.join(home, 'karmyq')
  fs.mkdirSync(home)
  const env = sandboxEnv({ root, home })
  git(root, env, 'init', '--bare', '--initial-branch=master', origin)
  git(root, env, 'clone', toPosix(origin), toPosix(seed))
  git(seed, env, 'checkout', '-B', 'master')
  fs.writeFileSync(path.join(seed, 'a.txt'), 'A\n')
  git(seed, env, 'add', '.')
  git(seed, env, 'commit', '-m', 'A')
  const shaA = git(seed, env, 'rev-parse', 'HEAD')
  git(seed, env, 'push', 'origin', 'master')
  git(root, env, 'clone', toPosix(origin), toPosix(host))
  fs.writeFileSync(path.join(seed, 'b.txt'), 'B\n')
  git(seed, env, 'add', '.')
  git(seed, env, 'commit', '-m', 'B')
  const shaB = git(seed, env, 'rev-parse', 'HEAD')
  git(seed, env, 'push', 'origin', 'master')
  // The host sits at A while origin/master is B.
  expect(git(host, env, 'rev-parse', 'HEAD')).toBe(shaA)
  expect(shaA).not.toBe(shaB)
  return { root, home, origin, seed, host, shaA, shaB }
}

function hostHead(sb: Sandbox): string {
  return git(sb.host, sandboxEnv(sb), 'rev-parse', 'HEAD')
}

/** The real ci.yml heredoc body of the "Pre-deploy cleanup" step. */
let realHeredocCache: string | undefined

function realHeredoc(): string {
  if (realHeredocCache === undefined) realHeredocCache = parseRealHeredoc()
  return realHeredocCache
}

function parseRealHeredoc(): string {
  const doc = YAML.parse(fs.readFileSync(CI_YML, 'utf8'))
  const steps: Array<{ name?: string; run?: string }> = []
  for (const job of Object.values<{ steps?: Array<{ name?: string; run?: string }> }>(doc.jobs)) {
    for (const s of job.steps ?? []) steps.push(s)
  }
  const step = steps.find((s) => s.name === 'Pre-deploy cleanup')
  if (!step || !step.run) throw new Error('ci.yml has no "Pre-deploy cleanup" step')
  return extractHeredoc(step.run)
}

function extractHeredoc(runText: string): string {
  const open = "<< 'ENDSSH'\n"
  const start = runText.indexOf(open)
  if (start < 0) throw new Error("no << 'ENDSSH' in the step")
  const bodyStart = start + open.length
  const end = runText.indexOf('\nENDSSH', bodyStart)
  if (end < 0) throw new Error('no closing ENDSSH in the step')
  return runText.slice(bodyStart, end) + '\n'
}

function runHeredoc(body: string, sb: { root: string; home: string }, cwd: string): RunResult {
  return run('bash', ['-c', body], cwd, sandboxEnv(sb))
}

function stateFile(sb: Sandbox): string {
  return path.join(sb.home, '.karmyq-deploy-rollback-point')
}

/** Ordering guard: the line writing the rollback file must come before `git reset --hard`. */
function captureBeforeReset(body: string): boolean {
  const lines = body.split('\n')
  const cap = lines.findIndex((l) => l.includes('karmyq-deploy-rollback-point') && !l.trim().startsWith('#'))
  const reset = lines.findIndex((l) => l.includes('git reset --hard'))
  return cap >= 0 && reset >= 0 && cap < reset
}

/** deploy.sh step 1 sources the lib and calls the reader as a statement, not inside $(...). */
function deployStepOneOk(text: string): boolean {
  const lines = text.split('\n')
  const src = lines.findIndex((l) => l.trim() === 'source "$APP_DIR/scripts/lib/deploy-rollback-point.sh"')
  const call = lines.findIndex((l) => /^read_rollback_point "\$APP_DIR"\s*$/.test(l.trim()))
  const fetch = lines.findIndex((l) => l.startsWith('git fetch origin'))
  const subst = lines.some((l) => /\$\(\s*read_rollback_point/.test(l) || /`\s*read_rollback_point/.test(l))
  return src >= 0 && call > src && fetch > call && !subst
}

// ---------------------------------------------------------------------------
// real-checkout tripwire
// ---------------------------------------------------------------------------
interface RepoState {
  head: string
  branch: string
  status: string
}
function realRepoState(): RepoState {
  const g = (...a: string[]) => execFileSync('git', a, { cwd: REPO_ROOT, encoding: 'utf8' }).trim()
  return {
    head: g('rev-parse', 'HEAD'),
    // `refs/heads/<name>` on a branch, `HEAD` when detached (CI checks out pull requests detached;
    // `symbolic-ref` exits 128 there, which failed this suite on every CI run of PR #347).
    branch: g('rev-parse', '--symbolic-full-name', 'HEAD'),
    status: g('status', '--porcelain'),
  }
}
let before: RepoState

beforeAll(() => {
  before = realRepoState()
  // Rail 2: a sandbox must not be inside the repo.
  expect(path.resolve(os.tmpdir()).startsWith(path.resolve(REPO_ROOT))).toBe(false)

  const probeRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'sprint149-rollback-'))
  sandboxes.push(probeRoot)
  const probeEnv = sandboxEnv({ root: probeRoot, home: probeRoot })
  // Rail 5: the shell must be a real POSIX-ish bash, not WSL.
  const uname = run('bash', ['-c', 'uname -s'], probeRoot, probeEnv)
  expect(uname.code).toBe(0)
  expect(uname.stdout.trim()).toMatch(/^(Linux|MINGW|MSYS|CYGWIN)/)
  // Rail 6: GNU find (the lib uses -mmin).
  const findPath = run('bash', ['-c', 'command -v find'], probeRoot, probeEnv)
  expect(findPath.stdout.trim()).toBe('/usr/bin/find')
})

afterAll(() => {
  for (const s of sandboxes) fs.rmSync(s, { recursive: true, force: true })
  const after = realRepoState()
  expect({ head: after.head, branch: after.branch, status: after.status }).toEqual(before)
})

describe('BUG-114: the rollback point is recorded before the host is reset', () => {
  test('1. the real ci.yml heredoc moves the host to B and records A in the state file', () => {
    const sb = makeSandbox()
    expect(fs.existsSync(path.join(sb.home, 'karmyq', '.git'))).toBe(true)
    const r = runHeredoc(realHeredoc(), sb, sb.host)
    expect(r.code).toBe(0)
    expect(hostHead(sb)).toBe(sb.shaB)
    expect(fs.readFileSync(stateFile(sb), 'utf8').trim()).toBe(sb.shaA)
  })

  test('2. the lib reads the file, prints A, and removes the file', () => {
    const sb = makeSandbox()
    // Put the host at B and the file at A, as CI leaves it.
    git(sb.host, sandboxEnv(sb), 'fetch', 'origin', 'master')
    git(sb.host, sandboxEnv(sb), 'reset', '--hard', 'origin/master')
    fs.writeFileSync(stateFile(sb), sb.shaA + '\n')
    const r = run(
      'bash',
      ['-c', 'source "$ROLLBACK_LIB"; read_rollback_point "$1"; echo "$DEPLOY_ROLLBACK_POINT"', '_', toPosix(sb.host)],
      sb.host,
      sandboxEnv(sb, { ROLLBACK_LIB: toPosix(LIB) }),
    )
    expect(r.code).toBe(0)
    expect(r.stdout.trim()).toBe(sb.shaA)
    expect(fs.existsSync(stateFile(sb))).toBe(false)
  })

  test('3. an exported DEPLOY_ROLLBACK_POINT survives a re-exec even with the file gone and HEAD at B', () => {
    const sb = makeSandbox()
    git(sb.host, sandboxEnv(sb), 'fetch', 'origin', 'master')
    git(sb.host, sandboxEnv(sb), 'reset', '--hard', 'origin/master')
    expect(fs.existsSync(stateFile(sb))).toBe(false)
    // `set -euo pipefail` makes a failed `source` abort; `declare -F` proves the lib defined the function.
    const script = 'set -euo pipefail; source "$ROLLBACK_LIB"; declare -F read_rollback_point >/dev/null; read_rollback_point "$1"; echo "$DEPLOY_ROLLBACK_POINT"'
    const r = run(
      'bash',
      ['-c', script, '_', toPosix(sb.host)],
      sb.host,
      sandboxEnv(sb, { DEPLOY_ROLLBACK_POINT: sb.shaA, ROLLBACK_LIB: toPosix(LIB) }),
    )
    expect(r.code).toBe(0)
    expect(r.stdout.trim()).toBe(sb.shaA)
    // Bite proof: with the source path pointing at a missing file the same script must fail.
    const missing = run(
      'bash',
      ['-c', script, '_', toPosix(sb.host)],
      sb.host,
      sandboxEnv(sb, { DEPLOY_ROLLBACK_POINT: sb.shaA, ROLLBACK_LIB: toPosix(path.join(sb.root, 'no-such-lib.sh')) }),
    )
    expect(missing.code).not.toBe(0)
    expect(missing.stdout.trim()).not.toBe(sb.shaA)
  })

  test('4. no file and no env falls back to HEAD (B)', () => {
    const sb = makeSandbox()
    git(sb.host, sandboxEnv(sb), 'fetch', 'origin', 'master')
    git(sb.host, sandboxEnv(sb), 'reset', '--hard', 'origin/master')
    const r = run(
      'bash',
      ['-c', 'source "$ROLLBACK_LIB"; read_rollback_point "$1"; echo "$DEPLOY_ROLLBACK_POINT"', '_', toPosix(sb.host)],
      sb.host,
      sandboxEnv(sb, { ROLLBACK_LIB: toPosix(LIB) }),
    )
    expect(r.code).toBe(0)
    expect(r.stdout.trim()).toBe(sb.shaB)
  })

  test('5. a file holding a non-commit string falls back to HEAD with a warning on stderr', () => {
    const sb = makeSandbox()
    fs.writeFileSync(stateFile(sb), 'not-a-commit\n')
    const r = run(
      'bash',
      ['-c', 'source "$ROLLBACK_LIB"; read_rollback_point "$1"; echo "$DEPLOY_ROLLBACK_POINT"', '_', toPosix(sb.host)],
      sb.host,
      sandboxEnv(sb, { ROLLBACK_LIB: toPosix(LIB) }),
    )
    expect(r.code).toBe(0)
    expect(r.stdout.trim()).toBe(sb.shaA) // host HEAD in this sandbox is A
    expect(r.stdout.trim()).not.toBe('not-a-commit')
    // execFileSync only returns stderr on failure; re-run capturing stderr via 2>&1.
    fs.writeFileSync(stateFile(sb), 'not-a-commit\n')
    const r2 = run(
      'bash',
      ['-c', 'source "$ROLLBACK_LIB"; read_rollback_point "$1" 2>&1 >/dev/null', '_', toPosix(sb.host)],
      sb.host,
      sandboxEnv(sb, { ROLLBACK_LIB: toPosix(LIB) }),
    )
    expect(r2.stdout).toMatch(/\[WARN\].*not-a-commit.*not a commit/)
    expect(fs.existsSync(stateFile(sb))).toBe(false)
  })

  test('5b. a stale file (61 minutes old) holding A falls back to HEAD, warns, and is removed', () => {
    const sb = makeSandbox()
    git(sb.host, sandboxEnv(sb), 'fetch', 'origin', 'master')
    git(sb.host, sandboxEnv(sb), 'reset', '--hard', 'origin/master')
    fs.writeFileSync(stateFile(sb), sb.shaA + '\n')
    const touch = run('bash', ['-c', 'touch -d "61 minutes ago" "$1"', '_', toPosix(stateFile(sb))], sb.home, sandboxEnv(sb))
    expect(touch.code).toBe(0)
    const r = run(
      'bash',
      ['-c', 'source "$ROLLBACK_LIB"; read_rollback_point "$1" 2>"$2"; echo "$DEPLOY_ROLLBACK_POINT"', '_', toPosix(sb.host), toPosix(path.join(sb.root, 'err.txt'))],
      sb.host,
      sandboxEnv(sb, { ROLLBACK_LIB: toPosix(LIB) }),
    )
    expect(r.code).toBe(0)
    expect(r.stdout.trim()).toBe(sb.shaB)
    expect(fs.readFileSync(path.join(sb.root, 'err.txt'), 'utf8')).toMatch(/older than 60 minutes/)
    expect(fs.existsSync(stateFile(sb))).toBe(false)
  })

  test('6. ordering guard: the real heredoc writes the rollback file before git reset --hard', () => {
    const body = realHeredoc()
    expect(captureBeforeReset(body)).toBe(true)
    // Bite proof: the same body with the two lines swapped must fail the guard.
    const lines = body.split('\n')
    const cap = lines.findIndex((l) => l.includes('karmyq-deploy-rollback-point') && !l.trim().startsWith('#'))
    const reset = lines.findIndex((l) => l.includes('git reset --hard'))
    const swapped = [...lines]
    ;[swapped[cap], swapped[reset]] = [swapped[reset], swapped[cap]]
    expect(captureBeforeReset(swapped.join('\n'))).toBe(false)
  })

  test('6b-i. a failed capture write aborts the real heredoc before fetch/reset: host stays at A', () => {
    const sb = makeSandbox()
    fs.mkdirSync(stateFile(sb)) // a directory where the file should be, so the write fails
    expect(fs.existsSync(path.join(sb.home, 'karmyq', '.git'))).toBe(true)
    const r = runHeredoc(realHeredoc(), sb, sb.host)
    expect(r.code).not.toBe(0)
    expect(hostHead(sb)).toBe(sb.shaA)
  })

  test('6b-ii. when ~/karmyq is not a git repo the real heredoc exits non-zero and writes nothing', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sprint149-rollback-'))
    sandboxes.push(root)
    const home = path.join(root, 'home')
    fs.mkdirSync(path.join(home, 'karmyq'), { recursive: true })
    const sb = { root, home }
    // Ceiling proof: git cannot find a repo from the non-repo sandbox.
    const probe = run('git', ['rev-parse', 'HEAD'], path.join(home, 'karmyq'), sandboxEnv(sb))
    expect(probe.code).not.toBe(0)
    const r = runHeredoc(realHeredoc(), sb, path.join(home, 'karmyq'))
    expect(r.code).not.toBe(0)
    expect(fs.existsSync(path.join(home, '.karmyq-deploy-rollback-point'))).toBe(false)
  })

  test('6b-iii. bite proof: a capture line without the guard lets the reset run (host ends at B)', () => {
    const sb = makeSandbox()
    fs.mkdirSync(stateFile(sb))
    const body = realHeredoc()
    const lines = body.split('\n')
    const cap = lines.findIndex((l) => l.includes('karmyq-deploy-rollback-point') && !l.trim().startsWith('#'))
    lines[cap] = '  rollback_point=$(git rev-parse HEAD); echo "$rollback_point" > ~/.karmyq-deploy-rollback-point'
    expect(fs.existsSync(path.join(sb.home, 'karmyq', '.git'))).toBe(true)
    const r = runHeredoc(lines.join('\n'), sb, sb.host)
    expect(r.code).toBe(0)
    expect(hostHead(sb)).toBe(sb.shaB)
  })

  test('7. deploy.sh step 1 sources the lib and calls read_rollback_point as a statement', () => {
    const text = fs.readFileSync(DEPLOY_SH, 'utf8')
    expect(deployStepOneOk(text)).toBe(true)
    // Bite proof: command substitution loses the export.
    const bad = text.replace(
      /^read_rollback_point "\$APP_DIR"$/m,
      'PREVIOUS_COMMIT=$(read_rollback_point "$APP_DIR")',
    )
    expect(bad).not.toBe(text)
    expect(deployStepOneOk(bad)).toBe(false)
  })

  test('deploy.sh never checks out or resets to the rollback point (no unplanned source rollback)', () => {
    const rollbackTarget = /git\s+(checkout|reset)\b[^\n]*\$(\{PREVIOUS_COMMIT\}|PREVIOUS_COMMIT\b|\{DEPLOY_ROLLBACK_POINT\}|DEPLOY_ROLLBACK_POINT\b)/
    const text = fs.readFileSync(DEPLOY_SH, 'utf8')
    expect(rollbackTarget.test(text)).toBe(false)
    // Bite proof: each quoted/braced form is caught.
    for (const bad of [
      'git checkout "$PREVIOUS_COMMIT"',
      'git checkout "${PREVIOUS_COMMIT}"',
      'git reset --hard $DEPLOY_ROLLBACK_POINT',
      'git reset --hard "${DEPLOY_ROLLBACK_POINT}"',
    ]) {
      expect(rollbackTarget.test(text + '\n' + bad + '\n')).toBe(true)
    }
  })

  test('deploy.sh and ci.yml no longer claim an automatic rollback', () => {
    const deploy = fs.readFileSync(DEPLOY_SH, 'utf8')
    const ci = fs.readFileSync(CI_YML, 'utf8')
    expect(deploy).not.toMatch(/auto-rollback/i)
    expect(ci).not.toMatch(/automatically rolled back/i)
    expect(ci).not.toMatch(/Auto-rollback capability/i)
    expect(deploy).toMatch(/No automatic rollback ran/)
  })
})
