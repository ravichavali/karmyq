/**
 * Sprint 161: capture helpers for tests/e2e/tests/13-sprint-161-capture.spec.ts.
 *
 * Every persona session gets a fresh browser context for one signed-in account, with every request to a host
 * other than the local stack aborted, so a capture can neither reach production nor mix two accounts'
 * state (spec: State and Concurrency). Each saved image gets one manifest line with its provenance: the
 * revision, route pattern, role, fixture, viewport, theme, and the account and community it showed.
 *
 * The invariant (design review in docs/design/sprint-161/README.md, "Capture correctness"): an image is saved
 * and listed as captured only if, at that moment, the browser is on the shot's route, the signed-in account is
 * the expected one, the expected community is visible in the page content, and the shot's own `shows` marker,
 * which only the intended screen renders, is visible, and, for a graph screen, a graph with at least one person
 * is drawn. A shot can also name the address an old link must end on (`landsOn`) and the people its graph must draw
 * exactly once (`people`, Sprint 162). Anything else is a `missing` line with a reason that carries no URL or identifier; the manifest writer
 * (write-manifest.ts) lists every planned view that has no line, so a screen can be neither mislabelled nor
 * silently dropped, even when its whole phase never ran.
 */
import fs from 'fs';
import path from 'path';
import type { Browser, BrowserContext, Locator, Page } from '@playwright/test';
import { ONBOARDING_TOURS } from './tours';
import { painted } from './painted';
import { PERSON_DOT, peopleDrawn } from './people-drawn';
import { VIEWPORTS, notDrawnOnce, plannedViews, safeReason, unwrittenViews, viewKey, wrongAddress, type Theme, type ViewportName } from './manifest-rules';

export { VIEWPORTS, safeReason };

export const OUTPUT_DIR = path.resolve(__dirname, '..', 'capture-output');
export const IMAGE_DIR = path.join(OUTPUT_DIR, 'images');
export const MANIFEST_LINES = path.join(OUTPUT_DIR, 'manifest.jsonl');

export type { Theme, ViewportName };

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1']);

/**
 * Chromium's resolver answers "not found" for every host but the local stack, so a redirect hop, a service
 * worker or any request the page route does not intercept still cannot leave the runner. The suite passes this
 * to the browser at launch (13-sprint-161-capture.spec.ts, `test.use`).
 */
export const BROWSER_HOST_RULES = '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1';

export interface Session {
  context: BrowserContext;
  page: Page;
  blockedHosts: Set<string>;
  account: { name: string; email: string; id?: string };
}

export interface ShotMeta {
  id: string;
  /** The route with ids replaced by :placeholders, so the manifest carries no identifiers. */
  routePattern: string;
  role: string;
  fixture: 'journey' | 'curatedDemo' | 'curatedDemo-fading';
  /** Text the page must show for the capture to count as the expected community. */
  communityName?: string;
  /** What only the intended screen renders (a heading, a section's own text); it must be visible to save. */
  shows: (page: Page) => Locator;
  /** A graph screen: saved only once a graph with a person is drawn (mustRenderGraph), inside the selector if given. */
  graph?: true | string;
  /** What the address must read once the page settles (an old link that the page rewrites). */
  landsOn?: Readonly<Record<string, string>>;
  /** The ids of exactly the people the split tool's graph must draw, each once. */
  people?: readonly string[];
  /** Dark is captured on desktop only: the web app has no dark theme, so one view documents that. */
  themes?: Theme[];
  /** The whole scrollable page instead of the visible screen (graph views, whose graph can sit below the fold). */
  fullPage?: boolean;
  /** Elements to black out, such as an invitation code. */
  mask?: (page: Page) => Locator[];
  /** Waits for the state the caption describes, after the route has loaded. */
  ready?: (page: Page) => Promise<void>;
  note?: string;
}

export interface ManifestLine {
  id: string;
  file: string | null;
  status: 'captured' | 'missing';
  error?: string;
  revision: string;
  routePattern: string;
  role: string;
  fixture: ShotMeta['fixture'];
  viewport: ViewportName;
  size: string;
  theme: Theme;
  fullPage: boolean;
  accountVerified: boolean;
  communityVisible: boolean | null;
  blockedHosts: string[];
  capturedAt: string;
  note?: string;
}

export function revision(): string {
  return process.env.CAPTURE_REVISION || process.env.GITHUB_SHA || 'unknown';
}

/** Manifest keys written by this process (one Playwright run is one phase), for `reconcile`. */
const written = new Set<string>();

export function record(line: ManifestLine): void {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  fs.appendFileSync(MANIFEST_LINES, `${JSON.stringify(line)}\n`);
  written.add(viewKey(line.id, line.viewport, line.theme));
}


/** A fresh context for one account; non-local requests and sockets are refused and counted. */
export async function openSession(browser: Browser, account: Session['account']): Promise<Session> {
  // Service workers are blocked so every request goes through the route below. Redirect hops and anything else
  // the route cannot see are stopped by the browser's own host rules (BROWSER_HOST_RULES, set by the suite).
  const context = await browser.newContext({ viewport: VIEWPORTS.desktop, colorScheme: 'light', serviceWorkers: 'block' });
  const blockedHosts = new Set<string>();
  await context.route('**/*', async (route) => {
    const host = new URL(route.request().url()).hostname;
    if (LOCAL_HOSTS.has(host)) return route.continue();
    blockedHosts.add(host);
    return route.abort();
  });
  await context.routeWebSocket(/.*/, (ws) => {
    const host = new URL(ws.url()).hostname;
    if (LOCAL_HOSTS.has(host)) {
      ws.connectToServer();
      return;
    }
    blockedHosts.add(host);
    ws.close();
  });
  const page = await context.newPage();
  return { context, page, blockedHosts, account };
}

/** Sign in through the product's own login page, as a member would. */
export async function signIn(session: Session, password: string, options: { markOnboarded?: boolean } = {}): Promise<void> {
  const { page, account } = session;
  await page.goto('/login');
  await page.fill('input[type="email"]', account.email);
  await page.fill('input[type="password"]', password);
  await page.click('button[type="submit"]');
  await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 30_000 });
  const stored = await page.evaluate(() => localStorage.getItem('user'));
  const user = stored ? JSON.parse(stored) : null;
  if (!user?.id || user.email !== account.email) {
    throw new Error(`Signed-in account does not match the capture account (${account.name})`);
  }
  account.id = user.id;
  if (options.markOnboarded !== false) {
    // A member past the first-run arrival screen and the page tours (hooks/useOnboarding.ts), so no welcome
    // overlay or "1 of 7" tour covers a later capture. The first capture run showed the feed tour on top
    // of every dashboard screen.
    await page.evaluate(({ id, tours }) => {
      localStorage.setItem(`karmyq_onboarded:${id}`, '1');
      localStorage.setItem('karmyq_onboarding', JSON.stringify(Object.fromEntries(tours.map((t) => [t, true]))));
    }, { id: user.id, tours: ONBOARDING_TOURS });
  }
}

const PLACEHOLDERS = ['Loading graph…', 'Scroll to load graph…', 'Loading…'];

async function settle(page: Page): Promise<void> {
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => undefined);
  // Lazy graphs show these placeholders until their data arrives.
  for (const text of PLACEHOLDERS) {
    await page.getByText(text, { exact: true }).first().waitFor({ state: 'detached', timeout: 15_000 }).catch(() => undefined);
  }
  await page.evaluate(() => document.fonts?.ready).catch(() => undefined);
  await page.waitForTimeout(750); // let d3 transitions finish
}

/** Placeholders still on screen after settling; the manifest notes them so a loading image is not taken as done. */
async function remainingPlaceholders(page: Page): Promise<string[]> {
  const left: string[] = [];
  for (const text of PLACEHOLDERS) {
    if (await page.getByText(text, { exact: true }).count()) left.push(text);
  }
  return left;
}

function baseLine(meta: ShotMeta, viewport: ViewportName, theme: Theme) {
  return {
    id: meta.id,
    revision: revision(),
    routePattern: meta.routePattern,
    role: meta.role,
    fixture: meta.fixture,
    viewport,
    size: `${VIEWPORTS[viewport].width}x${VIEWPORTS[viewport].height}`,
    theme,
    fullPage: meta.fullPage ?? false,
    capturedAt: new Date().toISOString(),
    note: meta.note,
  };
}

/**
 * Record every not-yet-written view of a planned screen as missing, so the manifest names it instead of
 * dropping it. `reason` must be a fixed sentence written by the suite, never an error message.
 */
export function recordMissing(meta: ShotMeta, reason: string): void {
  for (const [viewport, theme] of unwrittenViews(meta.id, meta.themes, written)) {
    record({ ...baseLine(meta, viewport, theme), file: null, status: 'missing', error: reason.slice(0, 300), accountVerified: false, communityVisible: null, blockedHosts: [] });
  }
}

/** What a graph shows while it is not drawn: loading, waiting to be scrolled into view, or failed. */
const GRAPH_NOT_DRAWN = ['Loading graph…', 'Scroll to load graph…', 'Loading trust graph…', "Couldn't load this graph."];

/**
 * A graph screen counts only when a graph is drawn: an svg at least 200 px wide (people-drawn.ts) with at least one person
 * who shows in the picture about to be saved (painted.ts), and no loading, lazy or error placeholder left on the page. A heading or scale caption alone
 * renders before and without the graph (round 2 review of PR 371).
 */
async function mustRenderGraph(page: Page, scope: true | string, fullPage: boolean): Promise<void> {
  const svgs = typeof scope === 'string' ? `${scope} svg` : 'svg';
  const lazy = page.getByText('Scroll to load graph…', { exact: true }).first();
  if (await lazy.count()) await lazy.scrollIntoViewIfNeeded().catch(() => undefined);
  const deadline = Date.now() + 15_000;
  const withPerson = async () => (await page.locator(svgs).evaluateAll(peopleDrawn, 200)).some((ids) => ids.some(Boolean))
    && (await painted(page.locator(`${PERSON_DOT}:not([data-person-drawn=""])`), 'dot', { fullPage, firstOnly: true })).includes(true);
  while (!(await withPerson())) {
    if (Date.now() > deadline) throw new Error('No graph with a person in it was drawn');
    await page.waitForTimeout(250);
  }
  for (const text of GRAPH_NOT_DRAWN) {
    if (await page.getByText(text, { exact: true }).filter({ visible: true }).count()) {
      throw new Error('A graph is still loading or failed to load');
    }
  }
}

/** Wait for a locator to be visible; throws with `what` (a fixed description), never the locator's own text. */
async function mustSee(locator: Locator, what: string): Promise<void> {
  try {
    await locator.filter({ visible: true }).first().waitFor({ state: 'visible', timeout: 10_000 });
  } catch {
    throw new Error(`${what} is not visible`);
  }
}

function fileName(id: string, viewport: ViewportName, theme: Theme): string {
  return `${id}--${viewport}-${theme}.png`;
}

/**
 * Visit `route` and save one image per planned viewport and theme. Never throws: a failure becomes a
 * `missing` manifest line, so one broken screen cannot hide the rest of the gallery.
 */
export async function shoot(session: Session, route: string, meta: ShotMeta): Promise<number> {
  const { page } = session;
  fs.mkdirSync(IMAGE_DIR, { recursive: true });
  let captured = 0;
  for (const [viewport, theme] of plannedViews(meta.themes)) {
    const base = baseLine(meta, viewport, theme);
    try {
      await page.emulateMedia({ colorScheme: theme });
      await page.setViewportSize(VIEWPORTS[viewport]);
      await page.goto(route);
      await settle(page);
      if (meta.ready) await meta.ready(page);
      // Every check runs before the screenshot, so a failed check never leaves an image behind.
      // A redirect (to /login, /dashboard, a not-found page) would save another screen under this id.
      const landed = new URL(page.url()).pathname;
      const expected = new URL(route, page.url()).pathname;
      if (landed !== expected) throw new Error('The browser left the route (redirected)');
      const astray = wrongAddress(new URL(page.url()).search, meta.landsOn);
      if (astray) throw new Error(astray);
      const stored = await page.evaluate(() => localStorage.getItem('user'));
      const accountVerified = session.account.email
        ? Boolean(stored && JSON.parse(stored).email === session.account.email)
        : stored === null;
      if (!accountVerified) throw new Error('The signed-in account is not the expected one');
      // Look in the page's own content, not the header's community picker, where one exists.
      const content = (await page.locator('main').count()) ? page.locator('main') : page.locator('body');
      if (meta.communityName) await mustSee(content.getByText(meta.communityName), 'The expected community');
      await mustSee(meta.shows(page), 'The screen this shot names');
      if (meta.graph) await mustRenderGraph(page, meta.graph, meta.fullPage ?? false);
      if (meta.people) {
        const wrong = notDrawnOnce(await page.locator('svg').evaluateAll(peopleDrawn, 0), meta.people);
        if (wrong) throw new Error(wrong);
        // The dots just counted, each looked for in the picture: none may be there without being seen.
        const seen = await painted(page.locator(PERSON_DOT), 'dot', { fullPage: meta.fullPage });
        if (seen.length !== meta.people.length || seen.includes(false)) throw new Error('The graph has a person who cannot be seen in the picture');
      }
      const left = await remainingPlaceholders(page);
      const note = [meta.note, left.length ? `still showing: ${left.join(', ')}` : ''].filter(Boolean).join('; ') || undefined;
      const file = fileName(meta.id, viewport, theme);
      await page.screenshot({
        path: path.join(IMAGE_DIR, file),
        fullPage: meta.fullPage ?? false,
        mask: meta.mask ? meta.mask(page) : [],
        animations: 'disabled',
      });
      record({ ...base, note, file, status: 'captured', accountVerified, communityVisible: meta.communityName ? true : null, blockedHosts: [...session.blockedHosts] });
      captured += 1;
    } catch (err) {
      record({ ...base, file: null, status: 'missing', error: safeReason(err, route, meta.routePattern), accountVerified: false, communityVisible: null, blockedHosts: [...session.blockedHosts] });
    }
  }
  return captured;
}
