/**
 * Sprint 162: the app screens on karmyq.org are real, verified captures of made-up people.
 *
 * Every image on the page is a byte-for-byte copy of one that a capture manifest lists as captured, with its account
 * verified, so a mock-up, an edited picture or a screen of a real member cannot reach the site unseen. The page crops
 * for display only, inside the image, and says in words what each picture shows.
 */
import * as fs from 'fs';
import * as path from 'path';
import { allRouteText, howItWorksContent, type HowSegment } from '../../src/lib/landingContent';

const REPO = path.join(__dirname, '../../../..');
const SCREENS = path.join(__dirname, '../../public/screens');
const CAPTURES = ['sprint-161', 'sprint-162'].map((sprint) => path.join(REPO, 'docs/design', sprint, 'captures'));

const figures = howItWorksContent.segments
  .filter((s): s is Extract<HowSegment, { type: 'screens' }> => s.type === 'screens')
  .flatMap((s) => s.figures);

/** Width and height from a PNG's header. */
function pngSize(file: Buffer): { width: number; height: number } {
  expect(file.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  return { width: file.readUInt32BE(16), height: file.readUInt32BE(20) };
}

describe('Sprint 162: app screens on the public site', () => {
  test('the page has screens, and public/screens holds exactly the ones it shows', () => {
    expect(figures.length).toBeGreaterThan(0);
    expect(fs.readdirSync(SCREENS).sort()).toEqual(figures.map((f) => f.file).sort());
  });

  test.each(figures.map((f) => [f.file, f] as const))('%s is an unedited, verified capture', (file, figure) => {
    const published = fs.readFileSync(path.join(SCREENS, file));
    const sources = CAPTURES.filter((dir) => {
      const image = path.join(dir, 'images', file);
      return fs.existsSync(image) && fs.readFileSync(image).equals(published);
    });
    expect(sources.length).toBeGreaterThan(0);
    const rows = sources.map((dir) => fs.readFileSync(path.join(dir, 'manifest.md'), 'utf8').split('\n').find((l) => l.startsWith(`| [${file}]`)));
    // Captured, account verified, and from the journey's made-up people rather than the curated demo cast.
    expect(rows.some((row) => row?.includes('| captured |') && row.includes('| verified |') && row.includes('| journey |'))).toBe(true);
    expect(pngSize(published)).toEqual({ width: figure.width, height: figure.height });
  });

  test.each(figures.map((f) => [f.file, f] as const))('%s: the crop stays inside the image, and words carry it', (_file, figure) => {
    expect(figure.show.top).toBeGreaterThanOrEqual(0);
    expect(figure.show.height).toBeGreaterThan(0);
    expect(figure.show.top + figure.show.height).toBeLessThanOrEqual(figure.height);
    expect(figure.alt.length).toBeGreaterThan(40);
    expect(figure.caption).toMatch(/\.$/);
    expect(figure.alt).not.toBe(figure.caption);
    // The copy checks (sprint-160-copy-claims, sprint-95-routes) read allRouteText, so these words must be in it.
    for (const words of [figure.alt, figure.caption]) {
      expect(allRouteText()).toContain(words);
      expect(words).not.toMatch(/@|https?:/);
    }
  });

  // The profile capture shows an email address, the invitation capture a sign-up form, and the completed request a
  // row of five stars beside copy that says neighbors' help carries none.
  test('screens that need a private detail removed, or that argue with the copy, are not used', () => {
    for (const { file } of figures) expect(file).not.toMatch(/^(j01|j08b|j09)-/);
  });

  test('images load lazily with their size reserved', () => {
    const view = fs.readFileSync(path.join(__dirname, '../../src/components/landing/AppScreens.tsx'), 'utf8');
    expect(view).toContain('loading="lazy"');
    expect(view).toContain('aspectRatio: `${width} / ${show.height}`');
    expect(view).toContain('alt={alt}');
  });
});
