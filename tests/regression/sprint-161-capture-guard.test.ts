/**
 * Sprint 161: the screenshot capture job's destructive fixture load can only run where it was built to.
 *
 * tests/e2e/capture/load-curated-demo.ts runs the curated demo reset, which truncates every managed schema,
 * against the full-stack Compose database. That Compose file also runs on developer machines, so these gates
 * prove, without a database or Docker:
 *  1. the provisioner and the loader both refuse unless capture mode runs on a GitHub-hosted runner, and the
 *     provisioner refuses before it reaches Docker;
 *  2. the loader accepts only one argument and only the fixed job URL, and imports no reset module before
 *     the marker check (docs/gotchas/reset-tests-require-disposable-db-marker.md);
 *  3. the shell and TypeScript copies of the job URL agree;
 *  4. ordinary Playwright runs never discover the capture suite, and the workflow runs the capture job and the
 *     self-hosted E2E job on mutually exclusive dispatch input, with a read-only token and no secrets.
 */
import { spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { ROOT, posixShell, read, scratchDirs } from './helpers/workspaces';
import {
  CAPTURE_DB_URL,
  PASSWORD_ENV,
  assertCaptureRunner,
  parseArgs,
} from '../e2e/capture/load-curated-demo';
import { RESET_TEST_URL_ENV } from '../destructive/resetTarget';
import http from 'http';
import type { AddressInfo } from 'net';
import { API, call, pathPattern } from '../e2e/capture/journey';
import { SPLIT_MEMBERS, notDrawnOnce, plannedViews, safeReason, unwrittenViews, viewKey, wrongAddress } from '../e2e/capture/manifest-rules';
import { ONBOARDING_TOURS } from '../e2e/capture/tours';
import { cell, reached, withUnreached, type Line } from '../e2e/capture/write-manifest';
import { GRAPH_PLAN, JOURNEY_PLAN, RELATIONSHIP_LENS, plannedShots } from '../e2e/capture/plan';
import { resolveCommunityLocation } from '../../apps/frontend/src/lib/communityTabs';

const MARKER_LIB = path.join(ROOT, 'scripts/lib/disposable-db-marker.sh').replace(/\\/g, '/');

const CAPTURE_ENV = {
  KARMYQ_CAPTURE: '1',
  GITHUB_ACTIONS: 'true',
  RUNNER_ENVIRONMENT: 'github-hosted',
  [RESET_TEST_URL_ENV]: CAPTURE_DB_URL,
  [PASSWORD_ENV]: 'a-random-job-password-0123456789',
};

const dirs = scratchDirs();
afterAll(dirs.cleanup);

/** Runs the provisioner with a fake `docker` first on PATH; the fake records any call it receives. */
function provision(env: Record<string, string>) {
  const dir = dirs.make('kq-capture-guard-');
  const sentinel = path.join(dir, 'docker-was-called').replace(/\\/g, '/');
  // The fake drains psql's here-document, as the real `docker compose exec -T` would.
  fs.writeFileSync(path.join(dir, 'docker'), `#!/bin/sh\ncat >/dev/null\necho "docker $*" > "${sentinel}"\nexit 0\n`, { mode: 0o755 });
  // A Windows drive path would split PATH at its colon, so Git Bash gets the POSIX form (as in Sprint 156's test).
  const result = spawnSync(posixShell(), ['-c',
    'b=$(cygpath -u "$1" 2>/dev/null || printf %s "$1"); export PATH="$b:$PATH"; . "$2"; provision_capture_db_marker /nonexistent',
    'guard', dir.replace(/\\/g, '/'), MARKER_LIB], {
    encoding: 'utf8',
    env: { PATH: process.env.PATH ?? '', ...env },
  });
  const dockerCall = fs.existsSync(sentinel) ? fs.readFileSync(sentinel, 'utf8').trim() : '';
  return { ...result, dockerCalled: dockerCall !== '', dockerCall };
}

describe('Sprint 161: capture fixture guard', () => {
  it.each([
    ['no capture variables', {}],
    ['capture mode on a self-hosted runner', { KARMYQ_CAPTURE: '1', GITHUB_ACTIONS: 'true', RUNNER_ENVIRONMENT: 'self-hosted' }],
    ['a hosted runner without capture mode', { GITHUB_ACTIONS: 'true', RUNNER_ENVIRONMENT: 'github-hosted' }],
    ['capture mode outside Actions', { KARMYQ_CAPTURE: '1', RUNNER_ENVIRONMENT: 'github-hosted' }],
  ])('the provisioner refuses with %s, before Docker', (_label, env) => {
    const result = provision(env as Record<string, string>);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('Refusing: the capture marker is written only');
    expect(result.stdout).toBe('');
    expect(result.dockerCalled).toBe(false);
  });

  it('the provisioner reaches the fake docker in capture mode, so the refusals above are not vacuous', () => {
    const result = provision({ KARMYQ_CAPTURE: '1', GITHUB_ACTIONS: 'true', RUNNER_ENVIRONMENT: 'github-hosted' });
    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
    expect(result.dockerCalled).toBe(true);
    // The marker goes into the full-stack Compose database that CAPTURE_DB_URL names, not the test stack's.
    expect(result.dockerCall).toMatch(
      /^docker compose -f \/nonexistent\/infrastructure\/docker\/docker-compose\.yml exec -T postgres psql -U karmyq_user -d karmyq_db /);
    expect(result.stdout).toMatch(/^[0-9a-f]{32}$/);
  });

  it.each([
    ['KARMYQ_CAPTURE', undefined],
    ['GITHUB_ACTIONS', 'false'],
    ['RUNNER_ENVIRONMENT', 'self-hosted'],
    [RESET_TEST_URL_ENV, 'postgresql://karmyq_user:karmyq_password_dev@localhost:5433/karmyq_db'],
    [PASSWORD_ENV, 'short'],
  ])('the loader refuses when %s is %s', (name, value) => {
    const env: NodeJS.ProcessEnv = { ...CAPTURE_ENV };
    if (value === undefined) delete env[name];
    else env[name] = value;
    expect(() => assertCaptureRunner(env)).toThrow(/Refusing/);
  });

  it('the loader accepts the capture job environment', () => {
    expect(() => assertCaptureRunner({ ...CAPTURE_ENV })).not.toThrow();
  });

  it.each([
    [[]],
    [['--anchor-days-ago']],
    [['--anchor-days-ago', '401']],
    [['--anchor-days-ago', '-1']],
    [['--anchor-days-ago', '60', '--apply']],
    [['--config', 'x']],
  ])('the loader rejects arguments %j', (argv) => {
    expect(() => parseArgs(argv as string[])).toThrow();
  });

  it('the loader takes only --anchor-days-ago', () => {
    expect(parseArgs(['--anchor-days-ago', '60'])).toEqual({ anchorDaysAgo: 60 });
    expect(parseArgs(['--anchor-days-ago', '0'])).toEqual({ anchorDaysAgo: 0 });
  });

  it('the loader imports no reset module before the marker check, and the job URL matches the shell copy', () => {
    const src = read('tests/e2e/capture/load-curated-demo.ts');
    const code = src.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');
    expect(code).not.toMatch(/^import .*services\//m);
    const validated = code.indexOf('await validateResetTarget(process.env)');
    const dynamicImport = code.indexOf("await import(");
    expect(validated).toBeGreaterThan(0);
    expect(dynamicImport).toBeGreaterThan(validated);
    const runnerCheck = code.indexOf('assertCaptureRunner(process.env)');
    expect(runnerCheck).toBeGreaterThan(0); // present, not -1, before the order is compared
    expect(runnerCheck).toBeLessThan(validated);
    expect(read('scripts/lib/disposable-db-marker.sh')).toContain(`CAPTURE_DB_URL="${CAPTURE_DB_URL}"`);
  });

  it('ordinary Playwright runs ignore the capture suite', () => {
    const config = read('tests/e2e/playwright.config.ts');
    expect(config).toContain("testIgnore: process.env.KARMYQ_CAPTURE === '1' ? [] : ['**/13-sprint-161-capture.spec.ts']");
  });

  it('the workflow runs exactly one of its two jobs, and the capture job has a read-only token and no secrets', () => {
    const wf = read('.github/workflows/e2e-tests.yml');
    const e2eStart = wf.indexOf('\n  e2e-tests:');
    const captureStart = wf.indexOf('\n  capture:');
    expect(e2eStart).toBeGreaterThan(0);
    expect(captureStart).toBeGreaterThan(e2eStart);
    const e2e = wf.slice(e2eStart, captureStart);
    const capture = wf.slice(captureStart);
    expect(e2e).toContain("if: inputs.mode != 'capture'");
    expect(capture).toContain("if: inputs.mode == 'capture'");
    expect(capture).toContain('runs-on: ubuntu-24.04');
    expect(capture).toMatch(/permissions:\n\s+contents: read\n\s+env:/);
    expect(capture).not.toMatch(/secrets\./);
    expect(capture).toContain('persist-credentials: false');
  });

  it('the journey helpers talk only to the local stack, at fixed addresses', () => {
    for (const base of Object.values(API)) expect(base).toMatch(/^http:\/\/127\.0\.0\.1:\d{4}$/);
    expect(read('tests/e2e/capture/journey.ts')).not.toMatch(/process\.env/);
  });

  it('the manifest writer escapes backslashes before pipes and reads one fixed folder', () => {
    expect(cell('a\\|b\nc')).toBe('a\\\\\\|b c');
    expect(read('tests/e2e/capture/write-manifest.ts')).not.toMatch(/argv\[\d\]/);
  });

  it('the capture marks every page tour seen, so no tour covers a screenshot', () => {
    const workflows = read('apps/frontend/src/lib/onboarding/workflows.ts');
    const block = workflows.slice(workflows.indexOf('export const WORKFLOWS'));
    const ids = [...block.matchAll(/^  ([a-z]+): \{/gm)].map((m) => m[1]).sort();
    expect(ids.length).toBeGreaterThan(0);
    expect([...ONBOARDING_TOURS].sort()).toEqual(ids);
    // signIn writes that list under the key the frontend reads, unless a shot asks for a first-run screen.
    expect(read('apps/frontend/src/hooks/useOnboarding.ts')).toContain("const STORAGE_KEY = 'karmyq_onboarding';");
    const shoot = read('tests/e2e/capture/shoot.ts');
    expect(shoot).toContain("localStorage.setItem('karmyq_onboarding', JSON.stringify(Object.fromEntries(tours.map((t) => [t, true]))));");
    expect(shoot).toContain('tours: ONBOARDING_TOURS');
    expect(shoot).toMatch(/if \(options\.markOnboarded !== false\) \{/);
  });

  // Round 1 review (PR 371): two confirmation runs listed wrong screens as captured. The invariant: an image is saved
  // only after every check passes, and every planned view ends with exactly one manifest line.
  it('shoot() saves an image only after the route, account, community and the shot\'s own marker check out', () => {
    const shoot = read('tests/e2e/capture/shoot.ts');
    const body = shoot.slice(shoot.indexOf('export async function shoot('));
    const screenshot = body.indexOf('await page.screenshot(');
    const checks = [
      "if (landed !== expected) throw new Error('The browser left the route (redirected)');",
      "if (!accountVerified) throw new Error('The signed-in account is not the expected one');",
      "if (meta.communityName) await mustSee(content.getByText(meta.communityName), 'The expected community');",
      "await mustSee(meta.shows(page), 'The screen this shot names');",
    ];
    expect(screenshot).toBeGreaterThan(0);
    for (const check of checks) {
      const at = body.indexOf(check);
      expect(at).toBeGreaterThan(0);
      expect(at).toBeLessThan(screenshot);
    }
    // mustSee requires a visible match: hidden text does not count.
    expect(shoot).toContain('await locator.filter({ visible: true }).first().waitFor({ state: \'visible\', timeout: 10_000 });');
    expect(shoot).toMatch(/\n  shows: \(page: Page\) => Locator;\n/); // required, not optional
    expect(body).toContain('error: safeReason(err, route, meta.routePattern)');
  });

  it('every planned shot names the marker only its screen shows, and each phase lists unreached views as missing', () => {
    const spec = read('tests/e2e/tests/13-sprint-161-capture.spec.ts');
    for (const table of ['const JOURNEY_SHOTS = {', 'const GRAPH_SHOTS = {']) {
      const start = spec.indexOf(table);
      expect(start).toBeGreaterThan(0);
      const block = spec.slice(start, spec.indexOf('} satisfies Record<string, Planned>;', start));
      const entries = block.split(/\n  [a-z0-9]+: \{/).slice(1);
      expect(entries.length).toBeGreaterThan(5);
      for (const entry of entries) expect(entry).toMatch(/\bshows: /);
    }
    // Each table covers exactly its plan (plan.ts), entry for entry.
    for (const [table, plan] of [['JOURNEY_SHOTS', JOURNEY_PLAN], ['GRAPH_SHOTS', GRAPH_PLAN]] as const) {
      const block = spec.slice(spec.indexOf(`const ${table} = {`));
      for (const key of Object.keys(plan)) expect(block).toMatch(new RegExp(`\\n  ${key}: \\{[\\s\\S]*?\\.\\.\\.${table === 'JOURNEY_SHOTS' ? 'JOURNEY' : 'GRAPH'}_PLAN\\.${key}\\b`));
    }
    expect(spec).not.toMatch(/page\.request\.|\bfetch\(/); // direct API reads go through journey.call
  });

  it('the manifest writer lists every planned view with no line, including a phase that never ran', () => {
    const planned = plannedShots();
    const views = planned.reduce((n, shot) => n + plannedViews(shot.themes).length, 0);
    expect(views).toBe(74);
    // Only the journey wrote lines (the curated load failed): both gallery phases appear as missing, with fixed reasons.
    const journeyLines: Line[] = planned.filter((s) => s.phase === 'journey').flatMap((s) => plannedViews(s.themes).map(([viewport, theme]) => ({
      id: s.id, file: `${s.id}--${viewport}-${theme}.png`, status: 'captured' as const, revision: 'r', routePattern: s.routePattern, role: s.role,
      fixture: s.fixture, viewport, size: '', theme, fullPage: false, accountVerified: true, communityVisible: null, blockedHosts: [], capturedAt: '',
    })));
    const all = withUnreached(journeyLines, 'r');
    expect(all).toHaveLength(74);
    const missing = all.filter((l) => l.status === 'missing');
    expect(missing).toHaveLength(74 - journeyLines.length);
    // With no step outcome passed in, the reason says only what the lines show.
    expect(new Set(missing.map((l) => l.error))).toEqual(new Set([
      'not reached: the graphs phase saved no screens',
      'not reached: the fading phase saved no screens',
    ]));
    // With the job's step outcomes, a phase with no lines is told apart: never ran, or started and failed first.
    expect(reached('graphs', journeyLines, 'skipped')).toBe('not reached: the graphs phase did not run (a step before it failed)');
    expect(reached('graphs', journeyLines, 'failure')).toBe('not reached: the graphs phase started and failed before its first screen');
    expect(reached('graphs', journeyLines, 'cancelled')).toBe('not reached: the graphs phase started and failed before its first screen');
    expect(reached('graphs', journeyLines, 'success')).toBe('not reached: the graphs phase saved no screens');
    expect(reached('journey', journeyLines.slice(0, 3), 'failure')).toBe('not reached: the journey phase stopped before this screen');
    // A phase that wrote some lines and then stopped: the rest of it is "stopped before this screen".
    const partial = withUnreached(journeyLines.slice(0, 3), 'r').filter((l) => l.fixture === 'journey' && l.status === 'missing');
    expect(partial.length).toBe(journeyLines.length - 3);
    expect(partial.every((l) => l.error === 'not reached: the journey phase stopped before this screen')).toBe(true);
    // The job writes the manifest even when a phase failed or never started.
    const writer = read('.github/workflows/e2e-tests.yml').split(/\n      - name: /).find((st) => st.startsWith('Write the manifest'))!;
    expect(writer).toMatch(/^Write the manifest\n\s+if: always\(\)\n/);
    expect(writer).toMatch(/\n\s+run: npx tsx tests\/e2e\/capture\/write-manifest\.ts\n/);
    for (const phase of ['journey', 'graphs', 'fading']) {
      expect(writer).toContain(`CAPTURE_OUTCOME_${phase.toUpperCase()}: \${{ steps.${phase}.outcome }}`);
    }
  });

  it('a graph screen is saved only once a graph with a person in it is drawn', () => {
    const shoot = read('tests/e2e/capture/shoot.ts');
    const body = shoot.slice(shoot.indexOf('export async function shoot('));
    const graphCheck = body.indexOf('if (meta.graph) await mustRenderGraph(page, meta.graph, meta.fullPage ?? false);');
    expect(graphCheck).toBeGreaterThan(0);
    expect(graphCheck).toBeLessThan(body.indexOf('await page.screenshot('));
    // Which people are drawn is read by peopleDrawn, run on the real renderers in sprint-162-split-identity.test.tsx.
    // Whether one of them can be seen is read from the picture by painted, tried in sprint-162-landing-rendered.test.ts.
    expect(shoot).toContain('const withPerson = async () => (await page.locator(svgs).evaluateAll(peopleDrawn, 200)).some((ids) => ids.some(Boolean))\n    && (await painted(page.locator(`${PERSON_DOT}:not([data-person-drawn=""])`), \'dot\', { fullPage, firstOnly: true })).includes(true);\n  while (!(await withPerson())) {');
    // Every screen whose caption or audit row describes a drawn graph is marked as one.
    const graphIds = plannedShots().filter((s) => s.graph).map((s) => s.id.replace(/-fading$/, ''));
    for (const id of ['j02-welcome', 'j10-connected', 'j10b-network', 'g01-ego-orbit', 'g01b-ego-orbit-depth-3', 'g02-community-hub', 'g03-ring-dense',
      'g04-ring-sparse', 'g05-ego-in-community', 'g06-profile-belonging', 'g08-arrival', 'g09-trust-graph-heb', 'g09b-trust-graph-heb-member',
      'j06-request-offer', 'g07-relationship-lens']) {
      expect(graphIds).toContain(id);
    }
    // The relationship panel's screens need a person drawn inside the panel itself (round 3 review of PR 371).
    expect(JOURNEY_PLAN.j06.graph).toBe(RELATIONSHIP_LENS);
    expect(GRAPH_PLAN.g07.graph).toBe(RELATIONSHIP_LENS);
    expect(shoot).toContain("const svgs = typeof scope === 'string' ? `${scope} svg` : 'svg';");
    expect(read('apps/frontend/src/components/relationships/RelationshipContextPanel.tsx')).toContain('data-relationship-context="ready"');
    const lens = read('apps/frontend/src/components/relationships/RelationshipLens.tsx');
    expect(lens).toMatch(/<g data-person-id=\{node\.id\}[^>]*>\s*<title>\{personTitle\(node, context\)\}<\/title>\s*<circle/);
  });

  it('missing views are counted per viewport and theme, and a written view is not listed again', () => {
    expect(plannedViews()).toEqual([['desktop', 'light'], ['phone', 'light']]);
    expect(plannedViews(['light', 'dark'])).toEqual([['desktop', 'light'], ['phone', 'light'], ['desktop', 'dark']]);
    const written = new Set([viewKey('g07-relationship-lens', 'desktop', 'light')]);
    expect(unwrittenViews('g07-relationship-lens', undefined, written)).toEqual([['phone', 'light']]);
    expect(unwrittenViews('g03-ring-dense', ['light', 'dark'], written)).toHaveLength(3);
  });

  it('a failure reason never carries the URL, invitation code or id it was given', () => {
    const route = '/invite/ABCD1234secret';
    const reason = safeReason(
      new Error(`page.goto: net::ERR_ABORTED at http://localhost:3000${route}\nCall log: navigating to "http://localhost:3000${route}"`),
      route, '/invite/:code');
    expect(reason).not.toContain('ABCD1234secret');
    expect(reason).not.toMatch(/https?:/);
    expect(reason).not.toContain('Call log');
    expect(safeReason(new Error('GET /requests/0f8fad5b-d9cb-469f-a165-70867728950e returned 404'), 'x', 'y')).toBe('GET /requests/:id returned 404');
    expect(safeReason(new Error('GET /invitations/XYZ789 returned 404'), 'x', 'y')).toBe('GET /invitations/:code returned 404');
    // journey.call's own errors name the path pattern, because setup errors reach the job log outside shoot().
    expect(pathPattern('/matches/0f8fad5b-d9cb-469f-a165-70867728950e/complete')).toBe('/matches/:id/complete');
    expect(pathPattern('/invitations/XYZ789')).toBe('/invitations/:code');
    expect(pathPattern('/invitations/accept')).toBe('/invitations/accept');
  });

  it('journey.call refuses a redirect instead of following it off the local stack', async () => {
    const server = http.createServer((_req, res) => {
      res.writeHead(302, { Location: 'http://example.invalid/elsewhere' });
      res.end();
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      const { port } = server.address() as AddressInfo;
      await expect(call('GET', `http://127.0.0.1:${port}/communities`)).rejects.toThrow('answered with a redirect, refused');
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    await expect(call('GET', 'http://example.com/x')).rejects.toThrow('Refusing a request outside the local stack');
  });

  it('the browser cannot resolve any host but the local stack, and service workers are blocked', () => {
    const shoot = read('tests/e2e/capture/shoot.ts');
    expect(shoot).toContain("export const BROWSER_HOST_RULES = '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1';");
    expect(shoot).toContain("serviceWorkers: 'block'");
    const spec = read('tests/e2e/tests/13-sprint-161-capture.spec.ts');
    expect(spec).toContain("test.use({ launchOptions: { args: [BROWSER_HOST_RULES] }, screenshot: 'off', video: 'off', trace: 'off' });");
  });

  it('the job publishes only the images and the manifest, and masks invitation paths in service logs', () => {
    const wf = read('.github/workflows/e2e-tests.yml');
    const capture = wf.slice(wf.indexOf('\n  capture:'));
    expect(capture).toContain('path: |\n            tests/e2e/capture-output/images/\n            tests/e2e/capture-output/manifest.md\n');
    expect(capture).not.toContain('playwright-report');
    expect(capture).not.toContain('reporter=list,html');
    // Playwright output and service logs go through LOG_MASK (invitation paths and ids), under Actions' default pipefail.
    expect(capture).toContain("LOG_MASK: 's#/invit(e|ations)/[^/[:space:]\"?]+#/invit\\1/:code#g; s#[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}#:id#g'");
    expect(capture.match(/tests\/13-sprint-161-capture\.spec\.ts 2>&1 \| sed -E "\$LOG_MASK"/g) ?? []).toHaveLength(3);
    expect(capture.match(/load-curated-demo\.ts --anchor-days-ago \d+ 2>&1 \| sed -E "\$LOG_MASK"/g) ?? []).toHaveLength(2);
    expect(capture).toContain('logs --tail=200 2>&1 | sed -E "$LOG_MASK"');
    // An unspecified shell is bash -e without pipefail, so every masked step sets it, or the mask would hide a failure.
    for (const step of capture.split(/\n      - name: /).filter((st) => st.includes('| sed -E "$LOG_MASK"'))) {
      expect(step).toMatch(/run: \|\n\s+(#[^\n]*\n\s+)?set -o pipefail\n/);
    }
    expect(capture.split(/\n      - name: /).filter((st) => st.includes('| sed -E "$LOG_MASK"'))).toHaveLength(6);
  });

  // Sprint 162: runs 51680528001 and 51709754157 kept Decisions for Settings (j11) and the split tool (g09), because the
  // old links lost their section (graph-review finding 7) and the suite clicked its way round it from then on. The
  // links are repaired, so the suite opens them as an old bookmark would and clicks nothing.
  it('Settings and Split are opened by their old links, with no click, and must end on their own section', () => {
    expect(JOURNEY_PLAN.j11).toMatchObject({ routePattern: '/communities/:id?tab=settings', landsOn: { tab: 'stewardship', section: 'settings' } });
    for (const split of [GRAPH_PLAN.g09, GRAPH_PLAN.g09b]) {
      expect(split).toMatchObject({ routePattern: '/communities/:id?tab=fission', landsOn: { tab: 'stewardship', section: 'split' } });
    }
    const spec = read('tests/e2e/tests/13-sprint-161-capture.spec.ts');
    expect(spec).toContain('?tab=settings`, JOURNEY_SHOTS.j11)');
    expect(spec.match(/\?tab=fission`, \{ \.\.\.G\.g09b?, people \}\)/g)).toHaveLength(2);
    expect(spec).not.toMatch(/openStewardshipSection|tab=stewardship/);
    // The rule itself: the same resolver the page uses says where each old link ends.
    for (const { routePattern, landsOn } of [JOURNEY_PLAN.j11, GRAPH_PLAN.g09]) {
      const old = new URLSearchParams(routePattern.split('?')[1]).get('tab')!;
      expect(resolveCommunityLocation(old, undefined)).toEqual(landsOn);
    }
    expect(wrongAddress('?tab=stewardship&section=split', { tab: 'stewardship', section: 'split' })).toBeNull();
    expect(wrongAddress('?tab=stewardship', { tab: 'stewardship', section: 'split' })).toBe('The link did not end on its section');
    expect(wrongAddress('', { tab: 'stewardship', section: 'split' })).toBe('The link did not end on its tab and section');
    expect(wrongAddress('?mode=ego')).toBeNull();
  });

  it('the split graph is kept only when it is exactly the ten members of the fixture, each once', () => {
    const ten = 'abcdefghij'.split('');
    expect(ten).toHaveLength(SPLIT_MEMBERS);
    expect(notDrawnOnce([[...ten].reverse()], ten)).toBeNull();
    expect(notDrawnOnce([[...ten, 'a']], ten)).toBe('The graph draws a person more than once');
    expect(notDrawnOnce([[...ten, null]], ten)).toBe('The graph draws a person without an identity');
    expect(notDrawnOnce([ten.slice(1)], ten)).toBe('The graph leaves out an expected person');
    expect(notDrawnOnce([[...ten, 'k']], ten)).toBe('The graph draws someone who is not in the proposal');
    expect(notDrawnOnce([ten, ten], ten)).toBe('More than one graph is drawn');
    expect(notDrawnOnce([], ten)).toBe('No graph with a person in it was drawn');
    for (const people of [[], ten.slice(1), [...ten.slice(1), 'b'], [...ten, 'k']]) {
      expect(notDrawnOnce([people], people)).toMatch(/does not have the fixture's 10 members/);
    }
    // What peopleDrawn reads on the real renderer: apps/frontend/tests/regression/sprint-162-split-identity.test.tsx.
  });

  it('shoot() checks the address and the people before it saves an image', () => {
    const shoot = read('tests/e2e/capture/shoot.ts');
    const body = shoot.slice(shoot.indexOf('export async function shoot('));
    for (const check of [
      'const astray = wrongAddress(new URL(page.url()).search, meta.landsOn);\n      if (astray) throw new Error(astray);',
      "const wrong = notDrawnOnce(await page.locator('svg').evaluateAll(peopleDrawn, 0), meta.people);\n        if (wrong) throw new Error(wrong);",
      "const seen = await painted(page.locator(PERSON_DOT), 'dot', { fullPage: meta.fullPage });\n        if (seen.length !== meta.people.length || seen.includes(false)) throw new Error(",
    ]) {
      const at = body.indexOf(check);
      expect(at).toBeGreaterThan(0);
      expect(at).toBeLessThan(body.indexOf('await page.screenshot('));
    }
  });
});
