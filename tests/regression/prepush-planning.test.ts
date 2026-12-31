import { execFileSync, spawnSync } from 'child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';

import { ROOT, read, scratchDirs, tracked } from './helpers/workspaces';

/**
 * A push that changes only planning documents runs the checks that read them; every other push runs everything.
 *
 * What must never weaken is the second half, so most cases here are pushes that look like planning and are not. Each
 * one is a real `git push` through the real hook and the real scripts/prepush-planning.js, into a throwaway bare
 * remote. Only the things the hook starts are stand-ins: the full runner, the knowledge graph check and Jest each
 * print a line and exit with a chosen code.
 */

// eslint-disable-next-line @typescript-eslint/no-var-requires
const planning = require(join(ROOT, 'scripts/prepush-planning.js'));

const dirs = scratchDirs();
const scratch = dirs.make;
afterAll(dirs.cleanup);

const FULL = 'STAND-IN full runner';
const GRAPH = 'STAND-IN knowledge graph';
const SUITES = 'STAND-IN document suites';
const SPEC = 'docs/superpowers/specs/new-spec.md';

type Exits = { full?: number; graph?: number; suites?: number };
type Repo = { work: string; remote: string; git: (...a: string[]) => string; put: (file: string, text?: string) => void; commit: (...files: string[]) => void };

function put(root: string, file: string, text = `${file}\n`): void {
  mkdirSync(dirname(join(root, file)), { recursive: true });
  writeFileSync(join(root, file), text);
}

/** A repository whose master is on the remote, on a new branch, with the real hook installed. */
function repo({ full = 0, graph = 0, suites = 0 }: Exits = {}): Repo {
  const remote = scratch('karmyq-planning-remote-');
  const work = scratch('karmyq-planning-work-');
  execFileSync('git', ['init', '-q', '--bare', remote]);
  execFileSync('git', ['init', '-q', '-b', 'master', work]);
  const git = (...a: string[]) => execFileSync('git', a, { cwd: work, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  git('config', 'user.email', 'test@example.invalid');
  git('config', 'user.name', 'test');
  git('config', 'core.hooksPath', '.git/hooks');
  git('config', 'core.autocrlf', 'false');

  const standIn = (line: string, code: number) => `console.log('${line}');\nprocess.exit(${code});\n`;
  put(work, 'package.json', JSON.stringify({ name: 'fixture', private: true, scripts: { 'test:tdd': 'node -e ""' } }));
  put(work, '.gitignore', 'node_modules/\n');
  put(work, 'scripts/prepush-test-runner.js', standIn(FULL, full));
  put(work, 'scripts/kg-build.js', standIn(GRAPH, graph));
  put(work, 'node_modules/jest/package.json', JSON.stringify({ name: 'jest', version: '0.0.0' }));
  put(work, 'node_modules/jest/bin/jest.js', standIn(SUITES, suites));
  for (const suite of planning.SUITES) put(work, `tests/regression/${suite}.test.ts`);
  cpSync(join(ROOT, 'scripts/prepush-planning.js'), join(work, 'scripts/prepush-planning.js'));
  put(work, 'services/example/src/index.ts');
  put(work, 'docs/superpowers/specs/old-spec.md');
  git('add', '.');
  git('commit', '-q', '-m', 'base');
  git('remote', 'add', 'origin', remote);
  git('push', '-q', 'origin', 'master'); // before the hook exists
  mkdirSync(join(work, '.git/hooks'), { recursive: true });
  cpSync(join(ROOT, 'scripts/git-hooks/pre-push'), join(work, '.git/hooks/pre-push'));
  chmodSync(join(work, '.git/hooks/pre-push'), 0o755);
  git('switch', '-q', '-c', 'topic');
  return {
    work, remote, git, put: (file, text) => put(work, file, text),
    commit: (...files) => {
      files.forEach((f) => put(work, f, `${f} ${Math.random()}\n`));
      git('add', '-A');
      git('commit', '-q', '-m', 'change');
    },
  };
}

function push({ work, remote }: Repo, ...args: string[]) {
  const env: NodeJS.ProcessEnv = { ...process.env };
  for (const k of ['SKIP_PREPUSH', 'DATABASE_URL', 'POSTGRES_HOST', 'GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE']) delete env[k];
  const before = refs(remote);
  const r = spawnSync('git', ['push', ...(args.length ? args : ['origin', 'topic'])], { cwd: work, env, encoding: 'utf8' });
  const output = `${r.stdout}${r.stderr}`;
  expect(output).toMatch(/Running pre-push checks/); // the hook really ran
  return {
    ran: [FULL, GRAPH, SUITES].filter((s) => output.includes(s)),
    pushed: r.status === 0 && refs(remote) !== before,
    output,
  };
}

const refs = (dir: string) => spawnSync('git', ['show-ref'], { cwd: dir, encoding: 'utf8' }).stdout;

describe('a push of planning documents only', () => {
  it('runs the document checks, not the full suite, and says what it left out', () => {
    const r = repo();
    r.commit(SPEC, 'docs/superpowers/plans/new-plan.md', '.claude/handoff/CURRENT_HANDOFF.md', 'docs/BUGS.md', 'AGENTS.md', '.claude/skills/sprint-planning/SKILL.md');
    const p = push(r);
    expect({ ran: p.ran, pushed: p.pushed }).toEqual({ ran: [GRAPH, SUITES], pushed: true });
    expect(p.output).toContain('Planning documents only (6)');
    expect(p.output).toContain(SPEC);
    expect(p.output).toMatch(/tests were not run/);
    expect(p.output).not.toMatch(/All required checks passed/);
  }, 120_000);

  it('includes a second push to the same branch', () => {
    const r = repo();
    r.commit(SPEC);
    expect(push(r).ran).toEqual([GRAPH, SUITES]);
    r.commit(SPEC);
    expect(push(r)).toMatchObject({ ran: [GRAPH, SUITES], pushed: true });
  }, 120_000);

  it.each([
    ['the knowledge graph', { graph: 1 }, [GRAPH]],
    ['a document suite', { suites: 1 }, [GRAPH, SUITES]],
  ])('is refused when %s fails, without falling back to the full suite', (_label, exits, ran) => {
    const r = repo(exits as Exits);
    r.commit(SPEC);
    const p = push(r);
    expect({ ran: p.ran, pushed: p.pushed }).toEqual({ ran, pushed: false });
    expect(p.output).toMatch(/Document checks failed/);
  }, 120_000);

  it('is refused when a suite it names is gone, instead of running one fewer', () => {
    const r = repo();
    r.git('rm', '-q', `tests/regression/${planning.SUITES[0]}.test.ts`);
    r.git('commit', '-q', '-m', 'drop a suite');
    r.git('push', '-q', '--no-verify', 'origin', 'topic');
    r.commit(SPEC);
    const p = push(r);
    expect({ ran: p.ran, pushed: p.pushed }).toEqual({ ran: [], pushed: false });
    expect(p.output).toContain(planning.SUITES[0]);
  }, 120_000);
});

describe('any other push runs the full suite', () => {
  const cases: Array<[string, (r: Repo) => string[] | void]> = [
    ['one code file among the documents', (r) => r.commit(SPEC, 'services/example/src/index.ts')],
    ['code in an earlier commit of a new branch, documents in the last', (r) => { r.commit('services/example/src/index.ts'); r.commit(SPEC); }],
    ['code moved into a planning folder', (r) => {
      r.git('mv', 'services/example/src/index.ts', 'docs/superpowers/specs/index.md');
      r.git('commit', '-q', '-m', 'move');
    }],
    ['an ADR, which karmyq.org is built from', (r) => r.commit('docs/adr/ADR-999.md')],
    ['a guide', (r) => r.commit('docs/guides/a-guide.md')],
    ['a service CONTEXT.md', (r) => r.commit('services/example/CONTEXT.md')],
    ['a file that is not Markdown in a planning folder', (r) => r.commit('docs/design/tool.js')],
    ['a capture manifest, which the landing suite reads', (r) => r.commit('docs/design/sprint-1/captures/manifest.md')],
    ['a removed document, which a guide may link to', (r) => {
      r.git('rm', '-q', 'docs/superpowers/specs/old-spec.md');
      r.git('commit', '-q', '-m', 'remove');
    }],
    ['a document made executable', (r) => {
      r.git('update-index', '--chmod=+x', 'docs/superpowers/specs/old-spec.md');
      r.git('commit', '-q', '-m', 'mode');
    }],
    ['a push to the default branch', (r) => { r.commit(SPEC); return ['origin', 'topic:master']; }],
    ['a tag', (r) => { r.commit(SPEC); r.git('tag', 'v1'); return ['origin', 'v1']; }],
    ['two branches, one with code', (r) => {
      r.commit(SPEC);
      r.git('switch', '-q', '-c', 'code');
      r.commit('services/example/src/index.ts');
      return ['origin', 'topic', 'code'];
    }],
    ['a branch with nothing new', () => undefined],
    ['a remote with no known default branch', (r) => {
      r.commit(SPEC);
      r.git('update-ref', '-d', 'refs/remotes/origin/master');
    }],
    ['a checkout without the script that decides', (r) => {
      r.commit(SPEC);
      rmSync(join(r.work, 'scripts/prepush-planning.js'));
    }],
  ];

  it.each(cases)('%s', (_label, change) => {
    const r = repo();
    const args = change(r) || [];
    const p = push(r, ...args);
    expect({ ran: p.ran, pushed: p.pushed }).toEqual({ ran: [FULL], pushed: true });
  }, 120_000);

  it('and a failure there still refuses the push', () => {
    const r = repo({ full: 1 });
    r.commit(SPEC, 'services/example/src/index.ts');
    expect(push(r)).toMatchObject({ ran: [FULL], pushed: false });
  }, 120_000);

  it('a deletion', () => {
    const r = repo();
    r.commit(SPEC);
    push(r);
    expect(push(r, 'origin', ':topic')).toMatchObject({ ran: [FULL], pushed: true });
  }, 120_000);

  it('a remote branch that moved on without this clone', () => {
    const r = repo({ full: 1 });
    r.commit(SPEC);
    r.git('push', '-q', '--no-verify', 'origin', 'topic');
    const other = scratch('karmyq-planning-other-');
    const git = (...a: string[]) => execFileSync('git', a, { cwd: other, stdio: 'ignore' });
    execFileSync('git', ['clone', '-q', '-b', 'topic', r.remote, other]);
    put(other, 'services/example/src/index.ts', 'changed elsewhere\n');
    git('-c', 'user.name=t', '-c', 'user.email=t@example.invalid', 'commit', '-qam', 'code from elsewhere');
    git('push', '-q', 'origin', 'topic');
    r.commit(SPEC);
    const p = push(r, '--force', 'origin', 'topic');
    expect({ ran: p.ran, pushed: p.pushed }).toEqual({ ran: [FULL], pushed: false });
    expect(p.output).toMatch(/commits this clone does not have/);
  }, 120_000);
});

describe('the list of planning documents and their checks', () => {
  it('holds only Markdown that the site build does not read', () => {
    const files: string[] = tracked().filter(planning.isPlanning);
    expect(files).toEqual(expect.arrayContaining(['docs/BUGS.md', 'docs/IDEAS.md', '.claude/handoff/CURRENT_HANDOFF.md', 'AGENTS.md']));
    expect(files.filter((f) => !f.endsWith('.md'))).toEqual([]);

    // turbo.json names what the landing build reads outside its own folder.
    const inputs: string[] = JSON.parse(read('turbo.json')).tasks['karmyq-landing#build'].inputs
      .filter((i: string) => i.startsWith('$TURBO_ROOT$/')).map((i: string) => i.slice('$TURBO_ROOT$/'.length));
    expect(inputs.length).toBeGreaterThan(5);
    const read_ = new Set(tracked(...inputs.map((i) => `:(glob)${i}`)));
    expect(read_.has('docs/adr/README.md')).toBe(true);
    expect(files.filter((f) => read_.has(f))).toEqual([]);
  });

  /**
   * Test files that name a planning location and are not in SUITES, each with why that is safe. PR 376's first review
   * found a landing suite that read a capture manifest while the list called it a planning document. A test file that
   * starts to name one fails here until it joins SUITES, or this list with a reason someone has checked.
   */
  const NAMES_ONLY: Record<string, string> = {
    'apps/frontend/tests/regression/sprint-120-five-second-fixes.test.tsx': 'comment',
    'apps/landing/tests/regression/sprint-162-story-assets.test.ts': 'reads capture manifests, which are not on the list',
    'packages/shared/src/__tests__/exportsTypesVersionsParity.test.ts': 'comment',
    'packages/shared/src/schemas/requests/__tests__/zod4-request-contract.test.ts': 'comment',
    'services/simulation-service/tests/regression/sprint-133-demo-skills-seed.test.ts': 'comment',
    'tests/e2e/tests/13-sprint-161-capture.spec.ts': 'writes captures; needs a running app',
    'tests/integration/sprint-137-exchange-integrity.integration.test.ts': 'comment',
    'tests/integration/sprint-138-reusable-offers.integration.test.ts': 'comment',
    'tests/integration/sprint-139-offer-visibility.integration.test.ts': 'comment',
    'tests/integration/sprint-139-trust-correctness.integration.test.ts': 'comment',
    'tests/regression/prepush-planning.test.ts': 'this file',
    'tests/regression/sprint-131-d9-security-overrides.test.ts': 'comment',
    'tests/regression/sprint-131-workspace-declarations.test.ts': 'text of a reason',
    'tests/regression/sprint-133-pr-q-event-routes.test.ts': 'a path in a fixture',
    'tests/regression/sprint-134-expo-drift-workflow.test.ts': 'comment',
    'tests/regression/sprint-150-kg-graph.test.ts': 'fixtures',
    'tests/regression/sprint-150-kg-sources.test.ts': 'fixtures',
    'tests/regression/sprint-151-kg-impact.test.ts': 'fixtures',
    'tests/regression/sprint-161-sprint-facts.test.ts': 'fixtures',
    'tests/unit/sprint-149-readability-check.test.ts': 'a path in a fixture',
  };
  const NAMES_A_PLANNING_PLACE = /docs\W{1,8}(?:superpowers|design)\b|\b(?:BUGS|IDEAS|AGENTS|CURRENT_HANDOFF)\.md\b|\.claude\W{1,8}(?:handoff|skills)\b/;

  it('knows every test file that names a planning document', () => {
    const suites = new Set(planning.SUITES.map((s: string) => `tests/regression/${s}.test.ts`));
    const naming = tracked().filter((f) => /\.(?:test|spec)\.[jt]sx?$/.test(f) && NAMES_A_PLANNING_PLACE.test(read(f)));
    expect(naming.length).toBeGreaterThan(10);
    expect(naming.filter((f) => !suites.has(f) && !(f in NAMES_ONLY))).toEqual([]);
    expect(Object.keys(NAMES_ONLY).filter((f) => !naming.includes(f))).toEqual([]);
  });

  it('names suites that exist', () => {
    expect(planning.SUITES.length).toBeGreaterThan(0);
    for (const suite of planning.SUITES) expect(existsSync(join(ROOT, `tests/regression/${suite}.test.ts`))).toBe(true);
  });
});
