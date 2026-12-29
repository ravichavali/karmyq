/**
 * Sprint 162 (BUG-134): the header's links and buttons fit on one line wherever the full row shows.
 *
 * Before, the row needed 1166 px and its container gave it 1056 at most, at any window width, so labels wrapped and
 * the wordmark ran into "Story". There is no browser here, so this adds up measured label widths: 14 px text, weight
 * 500, the wider of Inter (the site's font) and DejaVu Sans (a common fallback). A new or renamed link fails here
 * until it is measured and shown to fit.
 */
import * as fs from 'fs';
import * as path from 'path';
import { EXPLORE_LINK, FOUNDING_CIRCLE_LINK, JOIN_PLATFORM_LINK, NAV_LINKS } from '../../src/lib/landingRoutes';

const LABEL_WIDTH: Record<string, number> = {
  Story: 37, Principles: 67, 'How it works': 90, Research: 65, Docs: 35,
  'Explore the live demo': 154, 'Join the Platform': 117, 'Join the Founding Circle': 166,
};
const REM = 16;
const header = fs.readFileSync(path.join(__dirname, '../../src/components/Header.tsx'), 'utf8');

test('every header item fits on one line at the narrowest window that shows them', () => {
  const labels = [...NAV_LINKS, EXPLORE_LINK, JOIN_PLATFORM_LINK, FOUNDING_CIRCLE_LINK].map((l) => l.label);
  const unmeasured = labels.filter((label) => !(label in LABEL_WIDTH));
  expect(unmeasured).toEqual([]);

  const gap = Number(/hidden xl:flex items-center gap-(\d+) whitespace-nowrap/.exec(header)?.[1]) * (REM / 4);
  const text = labels.reduce((sum, label) => sum + LABEL_WIDTH[label], 0);
  const buttons = 2 * 40 /* px-5 twice */ + 2 /* outline */ + 8 + 16 /* arrow and its gap */;
  const logo = 28 + 8 + 96; // mark, gap, "Karmyq" in Fraunces 24 px
  const needs = logo + text + buttons + (labels.length - 1) * gap;

  // xl starts at 1280 px including a scrollbar (about 15 px); px-12 on both sides comes off the container.
  expect(header).toContain('<nav className="max-w-7xl mx-auto px-6 md:px-12 ');
  const has = 1280 - 15 - 2 * 48;
  expect(needs).toBeLessThanOrEqual(has);
  expect(needs).toBeGreaterThan(1152 - 2 * 48); // it could never fit the old max-w-6xl container
});

test('the menu takes over exactly where the full row stops', () => {
  expect(header).not.toMatch(/md:(hidden|flex)/);
  expect(header.match(/xl:hidden/g)).toHaveLength(2); // the button and the panel
  expect(header).toContain('className="flex shrink-0 items-center'); // the wordmark never gives way
});
