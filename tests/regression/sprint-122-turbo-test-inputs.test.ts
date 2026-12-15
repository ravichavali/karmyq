import { execSync } from 'child_process';
import { existsSync, readdirSync, readFileSync } from 'fs';
import { dirname, join } from 'path';

/**
 * Sprint 122 PR 2 — turbo `test` cache-key truthfulness (ADR-088).
 *
 * turbo.json declared `test/**` (singular) while every workspace stores tests
 * in `tests/` (plural). Measured on 2026-07-30, NO `#test` task in the
 * monorepo hashed a single test file: karmyq-auth-service#test hashed 15
 * inputs, all `src/**` plus package.json, and mobile / tests / geocoding
 * hashed exactly one file each (package.json). Editing a test therefore
 * replayed a cached pass.
 *
 * This gate asserts the inputs are real. It shells out to turbo deliberately:
 * asserting on turbo.json's text would only prove the config was edited, not
 * that Turbo hashes what we think it hashes.
 */
const ROOT = join(__dirname, '..', '..');

type DryRun = {
  tasks: Array<{ taskId: string; inputs: Record<string, string>; resolvedTaskDefinition?: { cache?: boolean } }>;
};

let dry: DryRun;

beforeAll(() => {
  const raw = execSync('npx turbo run test --dry=json', {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  dry = JSON.parse(raw);
}, 180_000);

const inputsOf = (taskId: string): string[] => {
  const task = dry.tasks.find((t) => t.taskId === taskId);
  if (!task) throw new Error(`no such turbo task: ${taskId} (have: ${dry.tasks.map((t) => t.taskId).join(', ')})`);
  return Object.keys(task.inputs || {});
};

describe('turbo test-task inputs are honest', () => {
  it('the three tasks that hashed exactly one file now hash their real sources', () => {
    // Regression floor: each of these hashed ONLY package.json on 2026-07-30.
    for (const taskId of ['@karmyq/mobile#test', '@karmyq/tests#test', 'geocoding-service#test']) {
      const inputs = inputsOf(taskId);
      expect(inputs.length).toBeGreaterThan(1);
      expect(inputs).toContain('package.json');
    }
  });

  it('every test task hashes at least one actual test file', () => {
    const testTasks = dry.tasks.filter((t) => t.taskId.endsWith('#test'));
    expect(testTasks.length).toBeGreaterThan(10); // 15 workspaces declare a test task

    // Turbo reports input paths relative to each PACKAGE root, not the repo
    // root, and this repo has three test layouts:
    //   services/*, apps/*   -> tests/{unit,regression,tdd,integration}/
    //   packages/shared      -> src/**/__tests__/   (no tests/ dir at all)
    //   the `tests` package  -> its own root IS tests/, so its paths are bare
    //                           (regression/..., unit/..., e2e/...)
    // Matching the filename is therefore the layout-agnostic way to say
    // "the cache key includes the tests".
    const isTestFile = (p: string) => /\.(test|spec)\.[jt]sx?$/.test(p);

    const blind = testTasks
      .filter((t) => !Object.keys(t.inputs || {}).some(isTestFile))
      .map((t) => t.taskId);

    expect(blind).toEqual([]);
  });

  it('a workspace jest config is part of its own test cache key', () => {
    const withConfig: Array<[string, string]> = [
      ['karmyq-auth-service', 'services/auth-service'],
      ['@karmyq/mobile', 'apps/mobile'],
      ['@karmyq/tests', 'tests'],
      ['karmyq-frontend', 'apps/frontend'],
    ];

    for (const [taskName, dir] of withConfig) {
      expect(existsSync(join(ROOT, dir, 'jest.config.js'))).toBe(true);
      expect(inputsOf(`${taskName}#test`)).toContain('jest.config.js');
    }
  });

  it('turbo.json does not reinstate a hand-maintained input list for test', () => {
    const turbo = JSON.parse(readFileSync(join(ROOT, 'turbo.json'), 'utf8'));
    expect(turbo.tasks.test.inputs).toEqual(['$TURBO_DEFAULT$']);
  });
});

/**
 * Sprint 149 (Codex review of PR #347): the landing tests and build read sources outside
 * apps/landing (docs/adr, docs/concepts, docs/guides, docs/ARCHITECTURE.md, services/registry.json,
 * services/<name>/CONTEXT.md, services/dependency-graph.md when generated, scripts/generate-docs.ts). Hashing only
 * the package let a warm `npm test` replay a pass after an ADR edit broke the format gate.
 */
describe('landing tasks that read repo-root sources never replay a stale result', () => {
  const task = (taskId: string) => {
    const t = dry.tasks.find((x) => x.taskId === taskId);
    if (!t) throw new Error(`no such turbo task: ${taskId}`);
    return t;
  };

  it('karmyq-landing#test is uncached, like @karmyq/tests#test', () => {
    expect(task('karmyq-landing#test').resolvedTaskDefinition?.cache).toBe(false);
    expect(task('@karmyq/tests#test').resolvedTaskDefinition?.cache).toBe(false);
  });

  /** Local modules reachable from scripts/generate-docs.ts by `require`, as repo-relative paths. */
  function generatorModules(): string[] {
    const seen = new Set<string>();
    const visit = (file: string): void => {
      const text = readFileSync(join(ROOT, file), 'utf8');
      for (const m of text.matchAll(/require\(\s*['"](\.[^'"]+)['"]\s*\)/g)) {
        const base = join(dirname(file), m[1]).split('\\').join('/');
        const target = existsSync(join(ROOT, base)) && base.endsWith('.js') ? base : `${base}.js`;
        if (seen.has(target)) continue;
        seen.add(target);
        visit(target);
      }
    };
    visit('scripts/generate-docs.ts');
    expect(seen.size).toBeGreaterThanOrEqual(3);
    return [...seen].sort();
  }

  it('karmyq-landing#build hashes every ADR file and each other root source generate-docs reads', () => {
    const inputs = new Set(inputsOf('karmyq-landing#build'));
    const adrs = readdirSync(join(ROOT, 'docs', 'adr')).filter((f) => f.endsWith('.md'));
    expect(adrs.length).toBeGreaterThan(100);
    expect(adrs.filter((f) => !inputs.has(`../../docs/adr/${f}`))).toEqual([]);
    for (const dir of ['concepts', 'guides']) {
      const files = readdirSync(join(ROOT, 'docs', dir)).filter((f) => f.endsWith('.md'));
      expect(files.length).toBeGreaterThan(0);
      expect(files.filter((f) => !inputs.has(`../../docs/${dir}/${f}`))).toEqual([]);
    }
    const registry = JSON.parse(readFileSync(join(ROOT, 'services', 'registry.json'), 'utf8'));
    const servicePaths: string[] = Object.values(registry.services || registry)
      .map((s) => (s as { path?: string }).path)
      .filter((p): p is string => typeof p === 'string' && existsSync(join(ROOT, p, 'CONTEXT.md')));
    expect(servicePaths.length).toBeGreaterThan(5);
    const others = [
      ...servicePaths.map((p) => `../../${p}/CONTEXT.md`),
      '../../docs/ARCHITECTURE.md',
      '../../services/registry.json',
      '../../scripts/generate-docs.ts',
      // Sprint 154: generateConcepts() reads the ADR status vocabulary from the ontology with fs, which the
      // require walk below cannot see.
      '../../docs/ontology.yaml',
      // Every local module generate-docs.ts requires (Sprint 151 H5 moved its link and route code to scripts/lib/).
      ...generatorModules().map((p) => `../../${p}`),
    ];
    // services/dependency-graph.md is gitignored, generated by `npm run analyze:services`; generate-docs reads it
    // only when present (`depGraph ? … : ''`). A fresh checkout such as CI has none, so there is nothing to hash;
    // when it exists, it must be hashed (PR #347 CI).
    if (existsSync(join(ROOT, 'services', 'dependency-graph.md'))) others.push('../../services/dependency-graph.md');
    expect(others.filter((p) => !inputs.has(p))).toEqual([]);
  });
});
