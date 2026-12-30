/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
/**
 * Sprint 162: the built karmyq.org, opened in a real browser.
 *
 * Two things that reading the source can't show (Codex round 1, findings 8 and 9): that every header item sits on one
 * line without touching the next, where a sum of measured label widths passed whatever the layout did (BUG-134); and
 * that the pictures on "How it works" are drawn at all, where the checks on the image files passed with the pictures
 * taken off the page. A box is not enough either (round 2, finding 10): what is measured must also be what a visitor
 * sees, so each thing is checked for being drawn, solid and on top at the point where it is.
 *
 * It runs where the site has just been built, in ci.yml's landing job (REQUIRE_LANDING_BUILD), and is skipped
 * elsewhere, because an old `out/` would be judged as if it were this code. To run it by hand:
 *   (cd apps/landing && npm run build) &&
 *   (cd tests && REQUIRE_LANDING_BUILD=1 npx jest regression/sprint-162-landing-rendered)
 * It uses the installed Google Chrome, as the runner has, or the browser at LANDING_BROWSER. Every page is served
 * from `out/` and every other host is refused, so the fonts are the machine's fallbacks, which run wider than ours.
 */
import fs from 'fs';
import path from 'path';
import { chromium, type Browser, type Page } from 'playwright';
import { EXPLORE_LINK, FOUNDING_CIRCLE_LINK, JOIN_PLATFORM_LINK, NAV_LINKS } from '../../apps/landing/src/lib/landingRoutes';
import { howItWorksContent, type HowSegment } from '../../apps/landing/src/lib/landingContent';

const OUT = path.resolve(__dirname, '../../apps/landing/out');
const TYPES: Record<string, string> = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json',
};
/** From 1280 px (Tailwind's xl) the header shows its full row; below that, the menu button. */
const FULL_ROW = [1280, 1440, 1920];
const MENU = [1279, 768, 390];
const LINKS = [...NAV_LINKS, EXPLORE_LINK, JOIN_PLATFORM_LINK, FOUNDING_CIRCLE_LINK]
  .map(({ label, href }) => ({ label, href: href.replace(/^\/[^/]+$/, '$&/') })); // the export links to folders
const figures = howItWorksContent.segments
  .filter((s): s is Extract<HowSegment, { type: 'screens' }> => s.type === 'screens')
  .flatMap((s) => s.figures);

const suite = process.env.REQUIRE_LANDING_BUILD ? describe : describe.skip;

suite('Sprint 162: the built public site in a browser', () => {
  let browser: Browser;
  beforeAll(async () => {
    expect(fs.existsSync(path.join(OUT, 'index.html'))).toBe(true);
    const executablePath = process.env.LANDING_BROWSER;
    browser = await chromium.launch({
      ...(executablePath ? { executablePath, args: ['--no-sandbox'] } : { channel: 'chrome' }),
      // A window with a scrollbar has less room than its width says, and that is the narrowest the full row gets.
      ignoreDefaultArgs: ['--hide-scrollbars'],
    });
  }, 60_000);
  afterAll(async () => { await browser?.close(); });

  /**
   * Can a visitor see this? Runs in the page (`addInitScript`): it is drawn, neither it nor anything around it is
   * hidden or see-through, its words have a color, and at its middle nothing else is on top of it or cuts it off.
   */
  const defineSeen = () => {
    (window as any).seen = (el: Element, box: DOMRect = el.getBoundingClientRect()): boolean => {
      if (!box.width || !box.height || getComputedStyle(el).visibility !== 'visible') return false;
      let opacity = 1;
      for (let at: Element | null = el; at; at = at.parentElement) {
        const style = getComputedStyle(at);
        if (style.display === 'none') return false;
        opacity *= Number(style.opacity);
      }
      if (opacity < 0.95) return false;
      if (el.textContent && /^(transparent|rgba\(.*, 0\))$/.test(getComputedStyle(el).color)) return false;
      const on = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      return on !== null && (el === on || el.contains(on));
    };
  };

  async function open(route: string, width: number): Promise<Page> {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    await page.addInitScript(defineSeen);
    await page.route('**/*', async (request) => {
      const url = new URL(request.request().url());
      if (url.hostname !== 'site.test') return request.abort();
      const file = path.join(OUT, decodeURIComponent(url.pathname), url.pathname.endsWith('/') ? 'index.html' : '');
      if (!file.startsWith(OUT) || !fs.existsSync(file)) return request.fulfill({ status: 404, body: '' });
      return request.fulfill({ contentType: TYPES[path.extname(file)] ?? 'application/octet-stream', body: fs.readFileSync(file) });
    });
    await page.goto(`http://site.test${route}`, { waitUntil: 'load' });
    return page;
  }

  /** Every link in the header that takes up room, as drawn: whether it can be seen, its box, and how many lines its words take. */
  const visibleLinks = (page: Page) => page.locator('header a').evaluateAll((links) => links
    .filter((link) => link.getClientRects().length > 0)
    .map((link) => {
      const box = link.getBoundingClientRect();
      const words = document.createRange();
      words.selectNodeContents(link);
      const text = Array.from(link.childNodes).flatMap((node) => (node.nodeType === 3 || (node as Element).tagName === 'SPAN' ? [node] : []));
      const lines = text.flatMap((node) => { words.selectNodeContents(node); return Array.from(words.getClientRects()); });
      return {
        label: (link.textContent ?? '').trim(), href: link.getAttribute('href'),
        left: box.left, right: box.right, top: box.top, bottom: box.bottom,
        seen: (window as any).seen(link) as boolean,
        lines: new Set(lines.map((line) => Math.round(line.top))).size,
        wordsInside: lines.every((line) => line.left >= box.left - 0.5 && line.right <= box.right + 0.5),
      };
    }));
  const named = (links: Array<{ label: string; href: string | null }>) => links.map(({ label, href }) => ({ label, href }));
  /** Room for the page's own content: the window without its scrollbar. */
  const roomOf = (page: Page) => page.evaluate(() => ({ width: document.documentElement.clientWidth, content: document.documentElement.scrollWidth }));

  it.each(FULL_ROW)('at %i px the header is one row: every item on one line, none touching the next', async (width) => {
    const page = await open('/', width);
    const room = await roomOf(page);
    expect(room.width).toBeLessThan(width); // the scrollbar is there, so this is the tightest case
    expect(room.content).toBe(room.width);
    expect(await page.getByRole('button', { name: 'Open menu' }).isVisible()).toBe(false);
    const [logo, ...links] = await visibleLinks(page);
    expect(logo).toMatchObject({ label: 'Karmyq', href: '/', lines: 1, wordsInside: true, seen: true });
    expect(named(links)).toEqual(LINKS);
    const row = [logo, ...links];
    row.forEach((item, at) => {
      expect(item).toMatchObject({ lines: 1, wordsInside: true, seen: true });
      expect(item.left).toBeGreaterThanOrEqual(at ? row[at - 1].right + 8 : 0);
      expect(item.right).toBeLessThanOrEqual(room.width);
      expect(Math.abs((item.top + item.bottom) / 2 - (logo.top + logo.bottom) / 2)).toBeLessThanOrEqual(2);
    });
    await page.close();
  });

  it.each(MENU)('at %i px the menu button opens the same links, one under the other', async (width) => {
    const page = await open('/', width);
    expect(named(await visibleLinks(page))).toEqual([{ label: 'Karmyq', href: '/' }]);
    await page.getByRole('button', { name: 'Open menu' }).click();
    await page.waitForFunction(() => { // the panel has finished opening: it is at full height, and it has faded in
      const last = Array.from(document.querySelectorAll('header a')).at(-1)!;
      if (last.getBoundingClientRect().bottom > document.querySelector('header')!.getBoundingClientRect().bottom) return false;
      for (let at: Element | null = last.parentElement; at; at = at.parentElement) if (getComputedStyle(at).opacity !== '1') return false;
      return true;
    });
    const [, ...links] = await visibleLinks(page);
    expect(named(links)).toEqual(LINKS);
    const room = await roomOf(page);
    expect(room.content).toBe(room.width);
    links.forEach((item, at) => {
      expect(item).toMatchObject({ lines: 1, wordsInside: true, seen: true });
      if (at) expect(item.top).toBeGreaterThanOrEqual(links[at - 1].bottom);
      expect(item.right).toBeLessThanOrEqual(room.width);
    });
    await page.close();
  });

  it.each([1440, 390])('at %i px How it works draws its three pictures, each with its own caption', async (width) => {
    const page = await open('/how-it-works/', width);
    for (const figure of await page.locator('figure').all()) await figure.scrollIntoViewIfNeeded(); // they load lazily
    await page.waitForFunction(() => Array.from(document.querySelectorAll('figure img')).every((img) => (img as HTMLImageElement).complete));
    /** Each part with its middle scrolled to the middle of the window: a tall picture has no other moment. */
    const seenAt = (part: string) => page.locator(`figure ${part}`).evaluateAll((all) => all.map((el) => {
      el.scrollIntoView({ block: 'center', behavior: 'instant' });
      return (window as any).seen(el) as boolean;
    }));
    expect(await seenAt('img')).toEqual([true, true, true]);
    expect(await seenAt('figcaption')).toEqual([true, true, true]);
    const drawn = await page.locator('figure').evaluateAll((all) => all.map((figure) => {
      const image = figure.querySelector('img')!;
      const frame = image.parentElement!.getBoundingClientRect();
      const box = image.getBoundingClientRect();
      const caption = figure.querySelector('figcaption')!;
      return {
        images: figure.querySelectorAll('img').length, src: image.getAttribute('src'), alt: image.alt, pixels: image.naturalWidth,
        fillsFrame: frame.width > 200 && frame.height > 100 && Math.abs(box.width - frame.width) <= 2.5
          && box.top <= frame.top + 1.5 && box.bottom >= frame.bottom - 1.5,
        caption: caption.textContent, captionBelow: caption.getBoundingClientRect().height > 0 && caption.getBoundingClientRect().top >= frame.bottom,
      };
    }));
    expect(figures).toHaveLength(3);
    expect(drawn).toEqual(figures.map(({ file, alt, caption, width: pixels }) => ({
      images: 1, src: `/screens/${file}`, alt, pixels, fillsFrame: true, caption, captionBelow: true,
    })));
    const room = await roomOf(page);
    expect(room.content).toBe(room.width);
    await page.close();
  });
});
