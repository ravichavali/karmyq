/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
/**
 * Sprint 162: the built karmyq.org, opened in a real browser.
 *
 * Two things that reading the source can't show (Codex round 1, findings 8 and 9): that every header item sits on one
 * line without touching the next, where a sum of measured label widths passed whatever the layout did (BUG-134); and
 * that the pictures on "How it works" are drawn at all, where the checks on the image files passed with the pictures
 * taken off the page. A box is not enough either (round 2, finding 10), nor is a list of styles that hide things
 * (round 3, finding 2): every word and picture is looked for in the browser's own picture of the page (painted.ts).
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
import { painted, showsPicture } from '../e2e/capture/painted';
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

/** How much of a picture's light and dark must be there (showsPicture). Drawing it smaller loses a little. */
const SAME_PICTURE = 0.9;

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

  async function open(route: string, width: number): Promise<Page> {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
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

  /** Every link in the header that takes up room, as drawn: its box, and how many lines its words take. */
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
        lines: new Set(lines.map((line) => Math.round(line.top))).size,
        wordsInside: lines.every((line) => line.left >= box.left - 0.5 && line.right <= box.right + 0.5),
      };
    }));
  /** Can every word of each of those links be seen? */
  const linksPainted = async (page: Page) => (await painted(page.locator('header a').filter({ visible: true }), 'words'));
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
    expect(logo).toMatchObject({ label: 'Karmyq', href: '/', lines: 1, wordsInside: true });
    expect(named(links)).toEqual(LINKS);
    const row = [logo, ...links];
    row.forEach((item, at) => {
      expect(item).toMatchObject({ lines: 1, wordsInside: true });
      expect(item.left).toBeGreaterThanOrEqual(at ? row[at - 1].right + 8 : 0);
      expect(item.right).toBeLessThanOrEqual(room.width);
      expect(Math.abs((item.top + item.bottom) / 2 - (logo.top + logo.bottom) / 2)).toBeLessThanOrEqual(2);
    });
    expect(await linksPainted(page)).toEqual(row.map(() => true));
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
      expect(item).toMatchObject({ lines: 1, wordsInside: true });
      if (at) expect(item.top).toBeGreaterThanOrEqual(links[at - 1].bottom);
      expect(item.right).toBeLessThanOrEqual(room.width);
    });
    expect(await linksPainted(page)).toEqual([true, ...links.map(() => true)]);
    await page.close();
  });

  it.each([1440, 390])('at %i px How it works draws its three pictures, each with its own caption', async (width) => {
    const page = await open('/how-it-works/', width);
    for (const figure of await page.locator('figure').all()) await figure.scrollIntoViewIfNeeded(); // they load lazily
    await page.waitForFunction(() => Array.from(document.querySelectorAll('figure img')).every((img) => (img as HTMLImageElement).complete));
    // Each is brought to the middle of the window that the visitor has, because a page may lay out a taller one differently.
    const inTheMiddle = async (part: string, at: number) => {
      const it = page.locator(`figure ${part}`).nth(at);
      await it.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
      return it;
    };
    for (const [at, { file }] of figures.entries()) {
      expect(await showsPicture(await inTheMiddle('img', at), fs.readFileSync(path.join(OUT, 'screens', file)))).toBeGreaterThan(SAME_PICTURE);
      expect(await painted(await inTheMiddle('figcaption', at), 'words')).toEqual([true]);
    }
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

  /** What the checks above rest on, tried on examples: `painted` sees what a visitor sees, and nothing else. */
  describe('looking for something in the picture', () => {
    const words = (style = '', inner = '') => `<p id="it" style="${style}">Two <b style="${inner}">short</b> words</p>`;
    const dot = (paint: string, more = '') => `<svg width="90" height="60" style="${more}"><circle id="it" cx="20" cy="20" r="6" ${paint}/></svg>`;
    const cover = '<i style="position:absolute;inset:0;background:#fff;pointer-events:none"></i>';
    it.each([
      ['words', 'plain', words(), true],
      ['words', 'white on a dark button', words('background:#264;color:#fff'), true],
      ['words', 'in no color', words('color:transparent'), false],
      ['words', 'one of them in no color', words('', 'color:transparent'), false],
      ['words', 'one of them filled with nothing', words('', '-webkit-text-fill-color:transparent'), false],
      ['words', 'in the color behind them', words('color:#fff'), false],
      ['words', 'see-through', words('opacity:0.05'), false],
      ['words', 'hidden', words('visibility:hidden'), false],
      ['words', 'one of them hidden', words('', 'visibility:hidden'), false],
      ['words', 'with no size', words('font-size:0'), false],
      ['words', 'cut off', words('clip-path:inset(0 0 100% 0)'), false],
      ['words', 'out of the window', words('position:absolute;left:-900px'), false],
      ['words', 'under a cover that lets clicks through', words() + cover, false],
      ['words', 'with the last one under it', words('width:max-content') + '<i style="position:absolute;left:80px;top:0;width:200px;height:60px;background:#fff;pointer-events:none"></i>', false],
      ['dot', 'filled', dot('fill="#f97316"'), true],
      ['dot', 'only a ring', dot('fill="none" stroke="#f97316" stroke-width="2"'), true],
      ['dot', 'with no fill', dot('fill="none"'), false],
      ['dot', 'with a see-through fill', dot('fill="#f97316" fill-opacity="0"'), false],
      ['dot', 'in the color behind it', dot('fill="#fff"'), false],
      ['dot', 'see-through', dot('fill="#f97316"', 'opacity:0'), false],
      ['dot', 'under a cover that lets clicks through', dot('fill="#f97316"') + cover, false],
    ] as const)('%s, %s', async (kind, _how, html, seen) => {
      const page = await browser.newPage({ viewport: { width: 400, height: 200 } });
      await page.setContent(`<body style="margin:0;background:#fff;font:16px sans-serif">${html}</body>`);
      expect(await painted(page.locator('#it'), kind)).toEqual([seen]);
      expect(await page.locator('[data-not-painted]').count()).toBe(0);
      await page.close();
    });

    it.each([
      ['plain', '', '', true],
      ['see-through', 'opacity:0.4', '', false],
      ['made see-through by a filter', 'filter:opacity(0)', '', false],
      ['bleached by a filter', 'filter:brightness(9)', '', false],
      ['hidden', 'visibility:hidden', '', false],
      ['half cut off', 'clip-path:inset(0 50% 0 0)', '', false],
      ['under a cover that lets clicks through', '', cover, false],
      ['out of the window', 'margin-top:900px', '', false],
    ] as const)('a picture, %s', async (_how, style, more, same) => {
      const file = fs.readFileSync(path.join(OUT, 'screens', figures[0].file));
      const page = await browser.newPage({ viewport: { width: 400, height: 500 } });
      // Smaller than the file, as the page draws it, and cropped by its frame.
      await page.setContent(`<body style="margin:0;background:#fff"><div style="width:300px;height:300px;overflow:hidden"><img id="it"
        style="width:300px;${style}" src="data:image/png;base64,${file.toString('base64')}"></div>${more}</body>`);
      expect((await showsPicture(page.locator('#it'), file)) > SAME_PICTURE).toBe(same);
      await page.close();
    });
  });
});
