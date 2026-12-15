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
import { renderAll } from '../../apps/landing/tests/helpers/render-markdown';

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

// ─── Sprint 154 Task 5: ADR lifecycle status on the built docs pages ──────────────────────────────────────────
// Expected values come from the sources, never a second hand-written label list: the legend is the shared parser
// run on docs/adr/README.md, and the per-ADR facts are the generated concepts.json (the landing build regenerates
// it before `next build`). The built HTML must carry each as TEXT: colour and grouping alone convey nothing.

/* eslint-disable @typescript-eslint/no-var-requires */
const { ADR_LIFECYCLE, adrStatusLegend, normalizeAdrStatus, readAdrHeaderStatus } = require('../knowledge-graph/adr-status');
/* eslint-enable @typescript-eslint/no-var-requires */

interface LegendRow { status: string; label: string; meaning: string }
interface ConceptEntry {
  slug: string; number: string; status: string; statusDetail: string | null; statusPartial: boolean;
  statusSuccessors: Array<{ number: string; slug: string; title: string }>;
}

const PARTIAL_MARKER = '(partial)';
const readBuilt = (...parts: string[]): string | null => {
  const file = path.join(REPO_ROOT, 'apps/landing/out/docs', ...parts, 'index.html');
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
};
const escapeHtml = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;');
// Script and style bodies are not visible text. Next.js repeats each page's source markdown in an inline <script>
// payload, so text found only there would pass a check meant for the rendered page.
const visibleText = (html: string): string =>
  html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
// A link to a concept page whose class list holds `cls`: `card` is a list row, `underline` an in-page link; the sidebar
// navigation links to every ADR too and carries neither.
const linkPattern = (slug: string, cls: string): RegExp =>
  new RegExp(`<a\\b[^>]*class="[^"]*\\b${cls}\\b[^"]*"[^>]*href="/docs/concepts/${slug}/?"[^>]*>([\\s\\S]*?)</a>`, 'g');

/** The inner HTML of every card link to a concept page (list rows, not the sidebar), keyed by slug, in page order. */
export function conceptLinks(html: string): Array<{ slug: string; inner: string }> {
  const found: Array<{ slug: string; inner: string }> = [];
  for (const match of html.matchAll(/<a\b[^>]*class="[^"]*\bcard\b[^"]*"[^>]*href="\/docs\/concepts\/(adr-[a-z0-9-]+)\/?"[^>]*>([\s\S]*?)<\/a>/g)) {
    found.push({ slug: match[1], inner: match[2] });
  }
  return found;
}

/** The badge of a link: the last span's visible text. */
export function badgeText(inner: string): string | null {
  const spans = Array.from(inner.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<span\b[^>]*>([^<]*)<\/span>/g));
  return spans.length ? spans[spans.length - 1][1].trim() : null;
}

export function expectedLabel(legend: LegendRow[], entry: Pick<ConceptEntry, 'status' | 'statusPartial'>): string {
  const label = legend.find(row => row.status === entry.status)?.label ?? entry.status;
  return entry.statusPartial ? `${label} ${PARTIAL_MARKER}` : label;
}

/**
 * Problems with the concept cards on a page: the page shows exactly the `expected` cards, in that order, and each badge
 * reads as the shared label, as text. Checking only the cards found would pass a page that dropped one.
 */
export function badgeProblems(html: string, legend: LegendRow[], concepts: ConceptEntry[], expected: string[]): string[] {
  const problems: string[] = [];
  const links = conceptLinks(html);
  if (!links.length) problems.push('no concept links found');
  const rendered = links.map(link => link.slug);
  for (const slug of expected) if (!rendered.includes(slug)) problems.push(`${slug}: card missing`);
  for (const link of links) {
    if (!expected.includes(link.slug)) { problems.push(`${link.slug}: unexpected card`); continue; }
    const entry = concepts.find(c => c.slug === link.slug);
    if (!entry) { problems.push(`${link.slug}: not in concepts.json`); continue; }
    const want = escapeHtml(expectedLabel(legend, entry));
    const got = badgeText(link.inner);
    if (got !== want) problems.push(`${link.slug}: badge is ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);
  }
  if (!problems.length && rendered.join('\n') !== expected.join('\n')) problems.push(`cards are repeated or out of order: ${rendered.join(', ')}`);
  return problems;
}

// Rendered text compared with whitespace removed and entities decoded: tags around inline elements move whitespace.
const squash = (text: string): string => text.replace(/\s+/g, '');
const decoded = (text: string): string =>
  text.replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

/** The metadata block of a built ADR page: the first markdown block after the title. */
export function metaBlock(html: string): string | null {
  const title = html.indexOf('</h1>');
  const start = title < 0 ? -1 : html.indexOf('<div class="docs-prose">', title);
  if (start < 0) return null;
  const end = html.indexOf('</div>', start);
  return html.slice(start, end < 0 ? undefined : end);
}

/**
 * The expected status text is part of the fully rendered metadata. Compare the whole block so reference
 * definitions and surrounding Markdown have the same context as on the published page.
 */
export function statusMetadataProblems(pageHtml: string, renderedMeta: string): string[] {
  const block = metaBlock(pageHtml);
  if (block === null) return ['no metadata block after the title'];
  const want = squash(decoded(visibleText(renderedMeta)));
  if (!want) return ['the rendered metadata is empty'];
  return squash(decoded(visibleText(block))) === want ? [] : ['rendered status metadata not shown in the metadata block'];
}

/** Problems with the legend section: present, and every label and meaning visible as text. */
export function legendProblems(html: string, legend: LegendRow[]): string[] {
  const start = html.indexOf('id="status-legend"');
  if (start < 0) return ['no status-legend section'];
  const end = html.indexOf('</section>', start);
  const text = visibleText(html.slice(start, end < 0 ? undefined : end));
  const problems: string[] = [];
  for (const row of legend) {
    if (!text.includes(escapeHtml(row.label))) problems.push(`legend lacks label ${row.label}`);
    if (!text.includes(escapeHtml(row.meaning))) problems.push(`legend lacks meaning of ${row.label}`);
  }
  return problems;
}

describe('Sprint 154 status display predicates (fixtures, no build needed)', () => {
  const legend: LegendRow[] = [
    { status: 'implemented', label: 'Implemented', meaning: 'Code shipped' },
    { status: 'deprecated', label: 'Deprecated', meaning: "No longer relevant, isn't it" },
  ];
  const concepts = [
    { slug: 'adr-006-x', number: '006', status: 'implemented', statusDetail: null, statusPartial: true, statusSuccessors: [] },
    { slug: 'adr-023-y', number: '023', status: 'deprecated', statusDetail: null, statusPartial: false, statusSuccessors: [] },
  ];
  const link = (slug: string, badge: string) => `<a class="card" href="/docs/concepts/${slug}/"><p>t</p><span class="b">${badge}</span></a>`;
  const both = ['adr-006-x', 'adr-023-y'];
  const good = link('adr-006-x', 'Implemented (partial)') + link('adr-023-y', '<!-- -->Deprecated');

  it('accepts badges that read as the shared label, with the partial marker as text', () => {
    expect(badgeProblems(good, legend, concepts, both)).toEqual([]);
  });

  it('reports a collapsed label, a missing partial marker and an unexpected card', () => {
    const html = link('adr-006-x', 'implemented') + link('adr-023-y', 'other') + link('adr-999-z', 'x');
    expect(badgeProblems(html, legend, concepts, both)).toEqual([
      'adr-006-x: badge is "implemented", expected "Implemented (partial)"',
      'adr-023-y: badge is "other", expected "Deprecated"',
      'adr-999-z: unexpected card',
    ]);
    expect(badgeProblems('<p>nothing</p>', legend, concepts, [])).toEqual(['no concept links found']);
    expect(badgeProblems(link('adr-999-z', 'x'), legend, concepts, ['adr-999-z'])).toEqual(['adr-999-z: not in concepts.json']);
  });

  it('reports a card that is missing while the others render, and a repeated or reordered card', () => {
    expect(badgeProblems(link('adr-006-x', 'Implemented (partial)'), legend, concepts, both)).toEqual(['adr-023-y: card missing']);
    expect(badgeProblems(good, legend, concepts, ['adr-023-y', 'adr-006-x'])).toEqual([
      'cards are repeated or out of order: adr-006-x, adr-023-y',
    ]);
    expect(badgeProblems(good + link('adr-023-y', 'Deprecated'), legend, concepts, both)).toEqual([
      'cards are repeated or out of order: adr-006-x, adr-023-y, adr-023-y',
    ]);
  });

  it('requires the legend section with every label and meaning, escaped as React escapes them', () => {
    const good = '<section id="status-legend"><dl><dt>Implemented</dt><dd>Code shipped</dd><dt>Deprecated</dt><dd>No longer relevant, isn&#x27;t it</dd></dl></section>';
    expect(legendProblems(good, legend)).toEqual([]);
    expect(legendProblems('<p>no section</p>', legend)).toEqual(['no status-legend section']);
    expect(legendProblems(good.replace('Code shipped', 'Shipped'), legend)).toEqual(['legend lacks meaning of Implemented']);
    // Text present only in a script payload is not shown to the reader.
    const scriptOnly = good.replace('<dd>Code shipped</dd>', '<dd></dd><script>self.push("Code shipped")</script>');
    expect(legendProblems(scriptOnly, legend)).toEqual(['legend lacks meaning of Implemented']);
  });

  it('finds the status line, rendered by the page renderer, in the metadata block: code spans and underscores kept', () => {
    const status = 'Implemented (partial: `feature_flag` still pending)';
    const markdown = `**Status**: ${status}`;
    const rendered = renderAll({ status: markdown }).status;
    expect(rendered).toContain('<code>feature_flag</code>');
    const page = (meta: string, plain = '<p>plain words</p>') =>
      `<h1>ADR-001: T</h1><div class="docs-prose">${meta}</div><div class="docs-prose">${plain}</div>`;
    expect(statusMetadataProblems(page(rendered), rendered)).toEqual([]);
    // The normalizer's detail drops the underscore, so it cannot be the expected text: the page would read as wrong.
    const detail: string = normalizeAdrStatus(status).detail;
    expect(detail).toBe('(partial: featureflag still pending)');
    expect(squash(visibleText(page(rendered)))).not.toContain(squash(detail));
    // Shown only in the plain section, only in a script payload, or with no title: each is reported.
    const bare = '<p><strong>Status</strong>: Implemented</p>';
    expect(statusMetadataProblems(page(bare, rendered), rendered)).toEqual(['rendered status metadata not shown in the metadata block']);
    expect(statusMetadataProblems(page(bare) + `<script>${rendered}</script>`, rendered)).toEqual(['rendered status metadata not shown in the metadata block']);
    expect(statusMetadataProblems(rendered, rendered)).toEqual(['no metadata block after the title']);
  });

  it.each(['**status**:', '**STATUS:**', '  **Status**:', '**Status**'])(
    'checks the shared header form %s with same-block reference links',
    (label) => {
      const meta = ['**Date**: 2026-01-01', label + ' Implemented (partial: see [the work][work])',
        '', '[work]: https://example.com'].join('\n');
      const header = readAdrHeaderStatus(meta);
      expect(header).toMatchObject({ declared: true, line: 2 });
      const rendered = renderAll({ meta }).meta;
      expect(rendered).toContain('<a href="https://example.com">the work</a>');
      const page = (block: string) => '<h1>ADR-001</h1><div class="docs-prose">' + block + '</div>';
      expect(statusMetadataProblems(page(rendered), rendered)).toEqual([]);
      expect(statusMetadataProblems(page(rendered.replace('the work', 'the wrong text')), rendered))
        .toEqual(['rendered status metadata not shown in the metadata block']);
    },
  );
});

describe('Sprint 154: built docs pages show the shared ADR status taxonomy', () => {
  const readme = fs.readFileSync(path.join(REPO_ROOT, 'docs/adr/README.md'), 'utf8');
  const legend: LegendRow[] = adrStatusLegend(readme, ADR_LIFECYCLE);
  const concepts: ConceptEntry[] = JSON.parse(
    fs.readFileSync(path.join(REPO_ROOT, 'apps/landing/src/data/docs/concepts.json'), 'utf8'),
  ).concepts;
  const byNumber = (number: string): ConceptEntry => {
    const found = concepts.filter(c => c.number === number);
    expect(found).toHaveLength(1);
    return found[0];
  };
  const built = (...parts: string[]): string | null => {
    const html = readBuilt(...parts);
    if (html === null && REQUIRE_BUILD) throw new Error(`built page missing: docs/${parts.join('/')}`);
    return html;
  };

  // Which records are partial, and how many, is corpus content: completing one is a valid change, so nothing below
  // names them. The rule is pinned on synthetic statuses (sprint-154-adr-status) and every published entry is checked
  // against its own header (sprint-154-adr-parity); here each page must show exactly what concepts.json says.

  it('docs home Key Decisions shows the first eight Accepted or Implemented records, each badge as the shared label', () => {
    const html = built();
    if (html === null) return;
    const section = html.slice(html.indexOf('Key Decisions'));
    // The section's contract (apps/landing/src/app/docs/page.tsx): the first eight such records, in index order.
    const expected = concepts.filter(c => c.status === 'accepted' || c.status === 'implemented').slice(0, 8).map(c => c.slug);
    expect(expected.length).toBeGreaterThan(0);
    expect(badgeProblems(section, legend, concepts, expected)).toEqual([]);
  });

  it('the concepts index has the legend, a card for every record with its shared label, and the summary counts', () => {
    const html = built('concepts');
    if (html === null) return;
    expect(legendProblems(html, legend)).toEqual([]);
    expect(badgeProblems(html, legend, concepts, concepts.map(c => c.slug))).toEqual([]);
    const text = visibleText(html);
    for (const row of legend) {
      const count = concepts.filter(c => c.status === row.status).length;
      const partial = concepts.filter(c => c.status === row.status && c.statusPartial).length;
      if (count > 0) expect(text).toContain(partial > 0 ? `${count} ${row.label} (${partial} partial)` : `${count} ${row.label}`);
    }
  });

  it('the concepts index names ADR-021 successors as plain text and shows ADR-023 as Deprecated', () => {
    const html = built('concepts');
    if (html === null) return;
    const row = (number: string) => {
      const entry = byNumber(number);
      const links = Array.from(html.matchAll(linkPattern(entry.slug, 'card')));
      expect(links).toHaveLength(1);
      expect(links[0][1]).not.toMatch(/<a\b/);
      return visibleText(links[0][1]);
    };
    const superseded = row('021');
    for (const successor of byNumber('021').statusSuccessors) expect(superseded).toContain(`ADR-${successor.number}`);
    expect(superseded).toContain('Superseded');
    expect(row('023')).toContain('Deprecated');
  });

  it('every partially implemented ADR page shows the partial marker, its meaning and its status line', () => {
    const partials = concepts.filter(c => c.statusPartial);
    if (!partials.length) console.warn('no partially implemented ADR in concepts.json - partial page display unchecked');
    const pages = partials.map(entry => ({ entry, html: built('concepts', entry.slug) }));
    if (pages.some(page => page.html === null)) return;
    // Each page's status line comes from the markdown the page itself renders (its generated `meta`, or `content` for
    // a record without one), rendered by the page's own renderer.
    const metadata: Record<string, string> = {};
    for (const { entry } of pages) {
      const doc = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'apps/landing/src/data/docs/concepts', `${entry.slug}.json`), 'utf8'));
      const meta: string = doc.meta ?? doc.content ?? '';
      const header = readAdrHeaderStatus(meta);
      if (!header.declared) throw new Error(`${entry.slug}: no status line in its page markdown`);
      expect(normalizeAdrStatus(header.raw).partial).toBe(true);
      metadata[entry.slug] = meta;
    }
    const rendered = partials.length ? renderAll(metadata) : {};
    for (const { entry, html } of pages) {
      const text = visibleText(html!);
      expect(text).toContain(`Implemented ${PARTIAL_MARKER}`);
      expect(text).toContain(escapeHtml(legend.find(r => r.status === 'implemented')!.meaning));
      expect(html).toMatch(/href="\/docs\/concepts\/?#status-legend"/);
      expect(statusMetadataProblems(html!, rendered[entry.slug])).toEqual([]);
    }
  });

  it('the ADR-021 page links both successor pages and the ADR-023 page shows Deprecated with its meaning', () => {
    const superseded = byNumber('021');
    const html = built('concepts', superseded.slug);
    if (html !== null) {
      expect(superseded.statusSuccessors.map(s => s.number)).toEqual(['022', '030']);
      for (const successor of superseded.statusSuccessors) {
        const hrefs = Array.from(html.matchAll(linkPattern(successor.slug, 'underline')));
        expect(hrefs.length).toBeGreaterThan(0);
        expect(visibleText(hrefs[0][1])).toContain(escapeHtml(successor.title));
      }
      expect(visibleText(html)).toContain(legend.find(r => r.status === 'superseded')!.meaning);
    }
    const deprecated = built('concepts', byNumber('023').slug);
    if (deprecated !== null) {
      const text = visibleText(deprecated);
      expect(text).toContain('Deprecated');
      expect(text).toContain(legend.find(r => r.status === 'deprecated')!.meaning);
    }
  });
});
