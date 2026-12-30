/**
 * Can a person see this? Take it away, and look whether the picture changes (Sprint 162, Codex round 3).
 *
 * Three reviews each found another way for something to be on the page and not in the picture: a box with no size, then
 * hidden, see-through or covered, then text painted in no color by an inner element, a cover that lets clicks through
 * (which `elementFromPoint` doesn't report), a dot with no fill. Style by style that list has no end. This asks the
 * browser's own picture instead: one screenshot as it is, one with only the asked thing not painted. Where the two are
 * the same, nobody can see it, whatever the reason.
 *
 * Used by the capture suite for the people in a graph (shoot.ts) and by the public site's browser test for its links,
 * pictures and captions (tests/regression/sprint-162-landing-rendered.test.ts), which also tries this on examples.
 */
import type { ElementHandle, Page } from '@playwright/test';

interface Box { x: number; y: number; width: number; height: number }
export interface View {
  /** Look at the whole scrollable page, as the saved picture does, and not only at the window. */
  fullPage?: boolean;
}

/** A Playwright locator, by what is used of it: tests/ and tests/e2e/ each have their own copy of Playwright's types. */
interface Things { page(): unknown; elementHandles(): Promise<unknown[]> }

const MARK = 'data-not-painted';
/** Each takes away the paint and leaves the layout, so nothing else on the page moves. */
const NOT_PAINTED = `
  [${MARK}="words"], [${MARK}="words"] * { color: transparent !important; -webkit-text-fill-color: transparent !important;
    -webkit-text-stroke-color: transparent !important; text-shadow: none !important; transition: none !important }
  [${MARK}="picture"] { filter: invert(1) !important; transition: none !important }
  [${MARK}="dot"] { visibility: hidden !important; transition: none !important }`;

/** For each box, the share of its pixels that differ between two screenshots by at least `by` of 255 in some channel. */
async function shareChanged(blank: Page, before: Buffer, after: Buffer, boxes: Box[], by: number, scale: number): Promise<number[]> {
  return blank.evaluate(async ([a, b, at, least, scale]) => {
    const pixels = async (png: string) => {
      const image = new Image();
      image.src = `data:image/png;base64,${png}`;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext('2d', { willReadFrequently: true })!;
      context.drawImage(image, 0, 0);
      return context.getImageData(0, 0, image.width, image.height);
    };
    const [one, two] = [await pixels(a), await pixels(b)];
    return at.map((box) => {
      const [left, top] = [Math.floor(box.x * scale), Math.floor(box.y * scale)];
      const [right, bottom] = [Math.ceil((box.x + box.width) * scale), Math.ceil((box.y + box.height) * scale)];
      let changed = 0;
      // Whatever lies outside the picture is not in it, so it stays in the total and never counts as changed.
      for (let y = Math.max(0, top); y < Math.min(one.height, bottom); y += 1) {
        for (let x = Math.max(0, left); x < Math.min(one.width, right); x += 1) {
          const i = (y * one.width + x) * 4;
          if ([0, 1, 2].some((c) => Math.abs(one.data[i + c] - two.data[i + c]) >= least)) changed += 1;
        }
      }
      return changed / Math.max(1, (right - left) * (bottom - top));
    });
  }, [before.toString('base64'), after.toString('base64'), boxes, by, scale] as const);
}

type Kind = 'words' | 'picture' | 'dot';
/**
 * What counts as seen. A word's ink covers much more of its box than 4%, and must stand out from what is behind it; an
 * inverted picture changes nearly everywhere, by more than half the scale; a dot fills most of its box or, as a ring,
 * still more than a tenth.
 */
const ENOUGH: Record<Kind, { by: number; share: number }> = {
  words: { by: 48, share: 0.04 }, picture: { by: 128, share: 0.9 }, dot: { by: 24, share: 0.1 },
};

/**
 * For each thing the locator finds, whether a person can see it: every one of its words, the whole of a picture inside
 * the frame that crops it, or a dot. `firstOnly` stops at the first that can be seen.
 */
export async function painted(things: Things, kind: Kind, { fullPage = false, firstOnly = false }: View & { firstOnly?: boolean } = {}): Promise<boolean[]> {
  const page = things.page() as Page;
  const found = (await things.elementHandles()) as ElementHandle<Node>[];
  if (!found.length) return [];
  const apart = await page.context().browser()!.newContext(); // the screenshots are compared away from the page
  const blank = await apart.newPage();
  const style = await page.addStyleTag({ content: NOT_PAINTED });
  try {
    const answers: boolean[] = [];
    for (const thing of found) {
      const measure = () => thing.evaluate((node, [what, whole]) => {
        const el = node as Element;
        const [dx, dy] = whole ? [window.scrollX, window.scrollY] : [0, 0];
        const boxOf = (r: DOMRect) => ({ x: r.x + dx, y: r.y + dy, width: r.width, height: r.height });
        const root = document.documentElement;
        const size = whole ? [root.scrollWidth, root.scrollHeight] : [root.clientWidth, window.innerHeight];
        const page = { scale: window.devicePixelRatio, size };
        if (what === 'dot') return { boxes: [boxOf(el.getBoundingClientRect())], ...page };
        if (what === 'picture') {
          const [own, frame] = [el.getBoundingClientRect(), el.parentElement!.getBoundingClientRect()];
          const [left, top] = [Math.max(own.left, frame.left), Math.max(own.top, frame.top)];
          const [wide, high] = [Math.min(own.right, frame.right) - left, Math.min(own.bottom, frame.bottom) - top].map((n) => Math.max(0, n));
          return { boxes: [boxOf(new DOMRect(left, top, wide, high))], ...page };
        }
        const words: Array<ReturnType<typeof boxOf>> = [];
        const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        for (let text = walk.nextNode(); text; text = walk.nextNode()) {
          for (const word of (text.textContent ?? '').matchAll(/[\p{L}\p{N}]\S*/gu)) {
            const range = document.createRange();
            range.setStart(text, word.index!);
            range.setEnd(text, word.index! + word[0].length);
            words.push(boxOf(range.getBoundingClientRect()));
          }
        }
        return { boxes: words, ...page };
      }, [kind, fullPage] as const);
      const { by, share } = ENOUGH[kind];
      let seen = false;
      for (let tries = 0; ; tries += 1) {
        const at = await measure();
        const { boxes, scale, size } = at;
        // One picture of just this thing, or of as much of it as is on the page.
        const [left, top] = [Math.max(0, Math.floor(Math.min(...boxes.map((r) => r.x)))), Math.max(0, Math.floor(Math.min(...boxes.map((r) => r.y))))];
        const [right, bottom] = [Math.min(size[0], Math.ceil(Math.max(...boxes.map((r) => r.x + r.width)))), Math.min(size[1], Math.ceil(Math.max(...boxes.map((r) => r.y + r.height))))];
        if (!boxes.length || boxes.some((box) => !box.width || !box.height) || right <= left || bottom <= top) break;
        const shot = () => page.screenshot({ fullPage, animations: 'disabled', clip: { x: left, y: top, width: right - left, height: bottom - top } });
        const inShot = boxes.map((box) => ({ ...box, x: box.x - left, y: box.y - top }));
        const before = await shot();
        await thing.evaluate((node, [name, value]) => (node as Element).setAttribute(name, value), [MARK, kind] as const);
        const without = await shot();
        await thing.evaluate((node, name) => (node as Element).removeAttribute(name), MARK);
        const again = await shot();
        // If it isn't where it was, or doesn't come back the same, something else moved, and a change would prove nothing.
        if (JSON.stringify(await measure()) === JSON.stringify(at)
          && (await shareChanged(blank, before, again, inShot, by, scale)).every((part) => part === 0)) {
          seen = (await shareChanged(blank, before, without, inShot, by, scale)).every((part) => part >= share);
          break;
        }
        if (tries === 20) throw new Error('The page keeps moving, so nothing on it can be checked');
        await page.waitForTimeout(250);
      }
      answers.push(seen);
      if (seen && firstOnly) break;
    }
    return answers;
  } finally {
    await style.evaluate((node) => (node as Element).remove());
    await apart.close();
  }
}
