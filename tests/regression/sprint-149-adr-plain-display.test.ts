/**
 * Sprint 149 PR A (Task 5) - display gate for plain-language ADR pages.
 *
 * A converted ADR page must show its plain-words section FIRST and fold the technical record into a
 * native, CLOSED <details>. This asserts that on the real built HTML (`apps/landing/out`, a static
 * export with trailingSlash), not on source, because source order and rendered order can differ.
 *
 * Missing build: skips locally; FAILS when REQUIRE_LANDING_BUILD is set (ci.yml `build-landing` sets it
 * after building), so the gate cannot pass vacuously. Same opt-in as landing-production-css.test.ts.
 *
 * SLUG and the two sentences point at ADR-083, an older record converted in Sprint 149 (not the new ADR-107).
 */
import fs from 'fs';
import path from 'path';

const REPO_ROOT = path.resolve(__dirname, '../..');
const REQUIRE_BUILD = !!process.env.REQUIRE_LANDING_BUILD;

const SLUG = 'adr-083-contextual-belonging-graph-rendering';
const PLAIN_SENTENCE =
  'The picture made a claim we could not back up.';
const BUILDERS_SENTENCE =
  'The position of a node and the existence of an edge are the parts of a graph people read as truth.';
// From the `**Supersedes (partially)**` line of the metadata block above the plain section.
const META_SENTENCE = 'the single-universal-renderer choice in';
const SUMMARY_TEXT = 'For builders: the full technical record';

/** Returns a list of problems; empty means the page order and folding are correct. */
export function displayProblems(html: string, plain: string, builders: string): string[] {
  const problems: string[] = [];
  const detailsAt = html.search(/<details[\s>]/);
  const plainAt = html.indexOf(plain);
  const buildersAt = html.indexOf(builders);

  if (detailsAt < 0) problems.push('no <details> element');
  if (plainAt < 0) problems.push('plain sentence missing');
  if (buildersAt < 0) problems.push('builders sentence missing');
  if (problems.length) return problems;

  if (plainAt > detailsAt) problems.push('plain sentence is not before <details>');
  if (buildersAt < detailsAt) problems.push('builders sentence is before <details>');

  const tagEnd = html.indexOf('>', detailsAt);
  const openTag = html.slice(detailsAt, tagEnd + 1);
  if (/\sopen(\s|=|>|\/)/.test(openTag)) problems.push('<details> is open by default');

  const closeAt = html.indexOf('</details>', detailsAt);
  if (closeAt < 0 || buildersAt > closeAt) problems.push('builders sentence is not inside <details>');

  const summary = /<summary[^>]*>([\s\S]*?)<\/summary>/.exec(html.slice(detailsAt));
  const summaryText = summary ? summary[1].replace(/<[^>]*>/g, '').trim() : null;
  if (summaryText !== SUMMARY_TEXT) problems.push(`summary text is ${JSON.stringify(summaryText)}`);

  return problems;
}

function pagePath(slug: string): string {
  return path.join(REPO_ROOT, 'apps/landing/out/docs/concepts', slug, 'index.html');
}

describe('displayProblems predicate (fixtures, no build needed)', () => {
  const good =
    `<h1>T</h1><p>${PLAIN_SENTENCE}</p>` +
    `<details class="adr-builders mt-8"><summary>${SUMMARY_TEXT}</summary><p>${BUILDERS_SENTENCE}</p></details>`;

  it('accepts plain first, then a closed details holding the builders text', () => {
    expect(displayProblems(good, PLAIN_SENTENCE, BUILDERS_SENTENCE)).toEqual([]);
  });

  it('fails when the builders text sits before <details>', () => {
    const bad = `<p>${BUILDERS_SENTENCE}</p>` + good;
    const problems = displayProblems(bad, PLAIN_SENTENCE, BUILDERS_SENTENCE);
    expect(problems).toContain('builders sentence is before <details>');
  });

  it('fails when the plain text comes after <details>', () => {
    const bad = good.replace(`<p>${PLAIN_SENTENCE}</p>`, '') + `<p>${PLAIN_SENTENCE}</p>`;
    expect(displayProblems(bad, PLAIN_SENTENCE, BUILDERS_SENTENCE)).toContain(
      'plain sentence is not before <details>'
    );
  });

  it('fails when <details> is open by default', () => {
    const bad = good.replace('<details class', '<details open="" class');
    expect(displayProblems(bad, PLAIN_SENTENCE, BUILDERS_SENTENCE)).toContain('<details> is open by default');
  });

  it('fails when the summary text differs', () => {
    const bad = good.replace(SUMMARY_TEXT, 'Technical details');
    expect(displayProblems(bad, PLAIN_SENTENCE, BUILDERS_SENTENCE).join()).toMatch(/summary text/);
  });

  it('fails when there is no <details> at all', () => {
    const bad = `<p>${PLAIN_SENTENCE}</p><p>${BUILDERS_SENTENCE}</p>`;
    expect(displayProblems(bad, PLAIN_SENTENCE, BUILDERS_SENTENCE)).toContain('no <details> element');
  });
});

describe('built ADR page shows plain words first, builders folded', () => {
  it('has build output to assert against (fails in CI, skips locally)', () => {
    const exists = fs.existsSync(pagePath(SLUG));
    if (REQUIRE_BUILD) expect(exists).toBe(true);
    if (!exists) console.warn('apps/landing not built - ADR display assertions skipped');
  });

  it(`${SLUG} shows its metadata block before the plain sentence`, () => {
    const file = pagePath(SLUG);
    if (!fs.existsSync(file)) return;
    const html = fs.readFileSync(file, 'utf8');
    const metaAt = html.indexOf(META_SENTENCE);
    expect(metaAt).toBeGreaterThanOrEqual(0);
    expect(metaAt).toBeLessThan(html.indexOf(PLAIN_SENTENCE));
  });

  it(`${SLUG} renders in the right order`, () => {
    const file = pagePath(SLUG);
    if (!fs.existsSync(file)) return;
    const html = fs.readFileSync(file, 'utf8');
    expect(displayProblems(html, PLAIN_SENTENCE, BUILDERS_SENTENCE)).toEqual([]);
  });
});
