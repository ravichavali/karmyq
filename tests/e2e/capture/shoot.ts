/**
 * Sprint 161: capture helpers for tests/e2e/tests/13-sprint-161-capture.spec.ts.
 *
 * Every image is taken in a fresh browser context for one signed-in account, with every request to a host
 * other than the local stack aborted, so a capture can neither reach production nor mix two accounts'
 * state (spec: State and Concurrency). Each saved image gets one manifest line with its provenance: the
 * revision, route pattern, role, fixture, viewport, theme, and whether the visible account and community
 * matched what the capture expected. A capture that fails is recorded as missing with its reason, never
 * silently dropped, and never replaced by another image.
 */
import fs from 'fs';
import path from 'path';
import type { Browser, BrowserContext, Locator, Page } from '@playwright/test';
import { ONBOARDING_TOURS } from './tours';

export const OUTPUT_DIR = path.resolve(__dirname, '..', 'capture-output');
export const IMAGE_DIR = path.join(OUTPUT_DIR, 'images');
export const MANIFEST_LINES = path.join(OUTPUT_DIR, 'manifest.jsonl');

export const VIEWPORTS = {
  desktop: { width: 1440, height: 900 },
  phone: { width: 390, height: 844 },
} as const;
export type ViewportName = keyof typeof VIEWPORTS;
export type Theme = 'light' | 'dark';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1']);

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

export function record(line: ManifestLine): void {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  fs.appendFileSync(MANIFEST_LINES, `${JSON.stringify(line)}\n`);
}

/** A fresh context for one account; non-local requests and sockets are refused and counted. */
export async function openSession(browser: Browser, account: Session['account']): Promise<Session> {
  const context = await browser.newContext({ viewport: VIEWPORTS.desktop, colorScheme: 'light' });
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

/** Record a planned screen that could not be taken at all, so the manifest names it instead of dropping it. */
export function recordMissing(meta: ShotMeta, reason: string): void {
  record({ ...baseLine(meta, 'desktop', 'light'), file: null, status: 'missing', error: reason.slice(0, 300), accountVerified: false, communityVisible: null, blockedHosts: [] });
}

function fileName(id: string, viewport: ViewportName, theme: Theme): string {
  return `${id}--${viewport}-${theme}.png`;
}

/**
 * Visit `route` and save one image per viewport and theme. Never throws: a failure becomes a
 * `missing` manifest line, so one broken screen cannot hide the rest of the gallery.
 */
export async function shoot(session: Session, route: string, meta: ShotMeta): Promise<number> {
  const { page } = session;
  fs.mkdirSync(IMAGE_DIR, { recursive: true });
  let captured = 0;
  for (const theme of meta.themes ?? ['light']) {
    const viewports: ViewportName[] = theme === 'dark' ? ['desktop'] : ['desktop', 'phone'];
    for (const viewport of viewports) {
      const base = baseLine(meta, viewport, theme);
      try {
        await page.emulateMedia({ colorScheme: theme });
        await page.setViewportSize(VIEWPORTS[viewport]);
        await page.goto(route);
        await settle(page);
        if (meta.ready) await meta.ready(page);
        // A redirect (to /login, /dashboard, a not-found page) would save another screen under this id.
        const landed = new URL(page.url()).pathname;
        const expected = new URL(route, page.url()).pathname;
        if (landed !== expected) throw new Error(`Landed on ${landed.replace(/[0-9a-f-]{36}/g, ':id')} instead of the route`);
        const stored = await page.evaluate(() => localStorage.getItem('user'));
        const accountVerified = session.account.email
          ? Boolean(stored && JSON.parse(stored).email === session.account.email)
          : stored === null;
        // Look in the page's own content, not the header's community picker, where one exists.
        const content = (await page.locator('main').count()) ? page.locator('main') : page.locator('body');
        const communityVisible = meta.communityName
          ? (await content.getByText(meta.communityName).count()) > 0
          : null;
        const left = await remainingPlaceholders(page);
        const note = [meta.note, left.length ? `still showing: ${left.join(', ')}` : ''].filter(Boolean).join('; ') || undefined;
        const file = fileName(meta.id, viewport, theme);
        await page.screenshot({
          path: path.join(IMAGE_DIR, file),
          fullPage: meta.fullPage ?? false,
          mask: meta.mask ? meta.mask(page) : [],
          animations: 'disabled',
        });
        record({ ...base, note, file, status: 'captured', accountVerified, communityVisible, blockedHosts: [...session.blockedHosts] });
        captured += 1;
      } catch (err) {
        const message = err instanceof Error ? err.message.split('\n')[0] : String(err);
        record({ ...base, file: null, status: 'missing', error: message.slice(0, 300), accountVerified: false, communityVisible: null, blockedHosts: [...session.blockedHosts] });
      }
    }
  }
  return captured;
}
