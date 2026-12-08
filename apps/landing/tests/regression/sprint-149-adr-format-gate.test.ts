/**
 * Sprint 149 — ADR format gate (blocking for ADRs numbered >= 107 and for CONVERTED records).
 *
 * Structure is judged by the renderer that publishes the page (react-markdown + remark-gfm, exactly as
 * src/components/docs/MarkdownContent.tsx), run in a child `node` process because Jest's module loader
 * cannot load those ESM packages. Line regexes miss tilde fences, indented code, pipeless tables and
 * setext headings (Critical note 21), so they are only used for the text checks that keep
 * scripts/generate-docs.ts's line-based split in agreement with the renderer.
 */
import * as fs from 'fs';
import * as path from 'path';
import { renderAll } from '../helpers/render-markdown';
import { splitAdr } from '../../../../scripts/generate-docs';

const LANDING_ROOT = path.resolve(__dirname, '..', '..');
const REPO_ROOT = path.resolve(LANDING_ROOT, '..', '..');
const ADR_DIR = path.join(REPO_ROOT, 'docs', 'adr');
const RENDER_SCRIPT = path.join(LANDING_ROOT, 'scripts', 'render-markdown.mjs');
const MARKDOWN_CONTENT = path.join(LANDING_ROOT, 'src', 'components', 'docs', 'MarkdownContent.tsx');

// Scope: ADRs numbered >= 107, plus the migration ratchet below. PR B's final batch replaces
// this list with "every ADR" and deletes it. It is a policy list, not a mirror of live state.
// Entries are ADR ids such as 'ADR-083'.
const CONVERTED: string[] = ['ADR-054', 'ADR-063', 'ADR-081', 'ADR-083', 'ADR-082', 'ADR-105', 'ADR-065', 'ADR-075', 'ADR-076', 'ADR-017', 'ADR-018', 'ADR-088', 'ADR-037', 'ADR-040', 'ADR-043', 'ADR-045', 'ADR-011', 'ADR-039', 'ADR-046', 'ADR-047', 'ADR-016', 'ADR-020', 'ADR-036', 'ADR-038', 'ADR-044', 'ADR-035', 'ADR-096', 'ADR-055', 'ADR-057', 'ADR-058', 'ADR-056', 'ADR-069', 'ADR-070', 'ADR-077', 'ADR-078', 'ADR-084', 'ADR-085', 'ADR-086', 'ADR-003', 'ADR-010', 'ADR-102', 'ADR-103', 'ADR-004', 'ADR-101', 'ADR-013', 'ADR-006', 'ADR-074', 'ADR-007', 'ADR-099', 'ADR-100', 'ADR-005', 'ADR-008', 'ADR-019', 'ADR-021', 'ADR-034', 'ADR-050', 'ADR-062', 'ADR-106', 'ADR-022', 'ADR-031', 'ADR-048', 'ADR-032', 'ADR-041', 'ADR-042', 'ADR-053', 'ADR-066', 'ADR-067', 'ADR-033', 'ADR-051', 'ADR-072', 'ADR-073', 'ADR-095', 'ADR-068', 'ADR-079', 'ADR-052', 'ADR-028', 'ADR-029', 'ADR-089', 'ADR-090', 'ADR-009', 'ADR-030', 'ADR-071', 'ADR-080', 'ADR-087', 'ADR-091', 'ADR-092', 'ADR-093', 'ADR-094', 'ADR-097', 'ADR-104', 'ADR-001', 'ADR-002', 'ADR-012', 'ADR-015', 'ADR-049', 'ADR-014', 'ADR-024', 'ADR-023', 'ADR-027', 'ADR-064', 'ADR-098', 'ADR-059', 'ADR-060', 'ADR-061'];

const FIRST_ADR_WITH_PLAIN_SECTION = 107;
const MAX_PLAIN_WORDS = 300;
const EXPECTED_H2 = ['In plain words', 'For builders'];

type RenderMap = Record<string, string>;

function decodeEntities(s: string): string {
  return s
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

function htmlToText(html: string): string {
  return decodeEntities(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
}

function countWords(html: string): number {
  const text = htmlToText(html);
  return text === '' ? 0 : text.split(' ').length;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function adrNumber(file: string): number | null {
  const m = /^ADR-(\d+)-/.exec(file);
  return m ? parseInt(m[1], 10) : null;
}

function adrId(file: string): string | null {
  const m = /^(ADR-\d+)-/.exec(file);
  return m ? m[1] : null;
}

function inScope(file: string): boolean {
  const n = adrNumber(file);
  if (n === null) return false;
  if (n >= FIRST_ADR_WITH_PLAIN_SECTION) return true;
  const id = adrId(file);
  return id !== null && CONVERTED.includes(id);
}

/**
 * Every link and image in rendered HTML, in document order, as its whole tag: element, destination, title and
 * text (or alt) together. PR #347 review round 3: comparing destinations alone missed two links that swapped them.
 */
function renderedLinks(html: string): string[] {
  return Array.from(html.matchAll(/<a\s[^>]*>[\s\S]*?<\/a>|<img\s[^>]*>/g)).map((m) => m[0]);
}

/**
 * Returns violation strings; an empty array means the record conforms. `sectionHtml` is the page's own
 * rendering: splitAdr's meta, plain and builders, each rendered as a separate document and concatenated.
 * The links it shows must be exactly the whole record's links, in the same order (PR #347 review: a reference
 * link whose definition sits in another section, single- or multi-line, would otherwise show literal brackets,
 * and a section that redefines a label would otherwise send its link somewhere else).
 */
function checkAdr(md: string, html: string, file: string, sectionHtml?: string): string[] {
  const violations: string[] = [];

  if (sectionHtml !== undefined) {
    // The sections are rendered in page order (meta, plain, builders), which is also their order in the record.
    const whole = renderedLinks(html);
    const page = renderedLinks(sectionHtml);
    const at = Array.from({ length: Math.max(whole.length, page.length) }, (_, i) => i).find((i) => whole[i] !== page[i]);
    if (at !== undefined) {
      violations.push(
        `links differ when the page renders each section separately (use an inline link, or keep a reference ` +
          `definition in the section that uses it): link ${at + 1} is ${whole[at] ?? 'none'} in the whole record ` +
          `but ${page[at] ?? 'none'} on the page`,
      );
    }
  }

  // Renderer checks (the arbiter)
  const h1Count = (html.match(/<h1[\s>]/g) || []).length;
  if (h1Count !== 1) violations.push(`expected exactly one <h1>, found ${h1Count}`);

  const h2Texts = Array.from(html.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/g)).map((m) => htmlToText(m[1]));
  if (JSON.stringify(h2Texts) !== JSON.stringify(EXPECTED_H2)) {
    violations.push(
      `<h2> headings must be exactly [${EXPECTED_H2.join(', ')}], found [${h2Texts.join(', ')}]`,
    );
  }

  const firstH2End = html.indexOf('</h2>');
  if (firstH2End !== -1 && h2Texts[0] === EXPECTED_H2[0]) {
    const afterFirst = html.slice(firstH2End + '</h2>'.length);
    const secondH2 = afterFirst.search(/<h2[\s>]/);
    const plainHtml = secondH2 === -1 ? afterFirst : afterFirst.slice(0, secondH2);
    if (/<pre[\s>]/.test(plainHtml)) violations.push('plain section renders a <pre> (code block)');
    if (/<table[\s>]/.test(plainHtml)) violations.push('plain section renders a <table>');
    const heading = /<h([1-6])[\s>]/.exec(plainHtml);
    if (heading) violations.push(`plain section renders a heading <h${heading[1]}>`);
    const words = countWords(plainHtml);
    if (words < 1 || words > MAX_PLAIN_WORDS) {
      violations.push(`plain section has ${words} words (need 1..${MAX_PLAIN_WORDS})`);
    }
  }

  // Text checks (keep scripts/generate-docs.ts's line-based split in agreement with the renderer)
  const lines = md.split(/\r?\n/);
  const firstNonBlank = lines.find((l) => l.trim() !== '');
  if (firstNonBlank === undefined || !firstNonBlank.startsWith('# ')) {
    violations.push('first non-blank line must start with "# "');
  }
  const countLines = (heading: string): number => lines.filter((l) => l.trimEnd() === heading).length;
  const plainLines = countLines('## In plain words');
  if (plainLines !== 1) violations.push(`expected exactly one "## In plain words" line, found ${plainLines}`);
  const buildersIdx = lines.findIndex((l) => l.trimEnd() === '## For builders');
  const buildersLines = countLines('## For builders');
  if (buildersLines !== 1) violations.push(`expected exactly one "## For builders" line, found ${buildersLines}`);

  const n = adrNumber(file);
  if (n !== null && n < FIRST_ADR_WITH_PLAIN_SECTION) {
    const builders = buildersIdx === -1 ? '' : lines.slice(buildersIdx + 1).join('\n');
    const permalink = new RegExp(
      `https://github\\.com/ravichavali/karmyq/blob/[0-9a-f]{40}/docs/adr/${escapeRegExp(file)}(?![\\w.-])`,
    );
    if (!permalink.test(builders)) {
      violations.push(`For builders must link the full earlier text at a 40-hex SHA for ${file}`);
    }
  }

  return violations;
}

// ---------------------------------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------------------------------

const FILE = 'ADR-107-fixture-record.md';
const OLD_FILE = 'ADR-083-fixture-old-record.md';
const SHA40 = 'd800110ce4f173b8eab0a150eed00ec63717fbe5';

function plainWords(n: number): string {
  return Array.from({ length: n }, () => 'word').join(' ');
}

interface Parts {
  title?: string;
  plain?: string | null;
  builders?: string | null;
  plainFirst?: boolean;
  extra?: string;
}

function makeAdr(parts: Parts = {}): string {
  const title = parts.title ?? '# ADR-107: Fixture Record';
  const plain = parts.plain === undefined ? 'We decided something small.' : parts.plain;
  const builders = parts.builders === undefined ? '### Context\n\nSome context.' : parts.builders;
  const plainBlock = plain === null ? '' : `## In plain words\n\n${plain}\n\n`;
  const buildersBlock = builders === null ? '' : `## For builders\n\n${builders}\n\n`;
  const body = parts.plainFirst === false ? buildersBlock + plainBlock : plainBlock + buildersBlock;
  return `${title}\n\n**Status**: Accepted\n**Date**: 2026-12-03\n\n${body}${parts.extra ?? ''}`;
}

interface Fixture {
  id: string;
  md: string;
  file: string;
  expect: string[] | 'contains';
  contains?: string[];
}

const linksDiffer = (detail: string): string =>
  'links differ when the page renders each section separately (use an inline link, or keep a reference ' +
  `definition in the section that uses it): ${detail}`;
const LINKS_LOST_REC = linksDiffer(
  'link 1 is <a href="https://example.org/rec">the earlier record</a> in the whole record but none on the page',
);
// PR #347 review round 3: the same destinations, swapped between links, must fail (a multiset could not see it).
const LINKS_SWAPPED_ONE = linksDiffer(
  'link 1 is <a href="https://example.org/a">one</a> in the whole record but <a href="https://example.org/b">one</a> on the page',
);

const fixtures: Fixture[] = [
  {
    id: 'valid',
    md: makeAdr(),
    file: FILE,
    expect: [],
  },
  {
    id: 'reference-definition-in-another-section',
    md: makeAdr({
      plain: 'We follow [the earlier record][rec].',
      builders: '### Context\n\nText.\n\n[rec]: https://example.org/rec',
    }),
    file: FILE,
    expect: [LINKS_LOST_REC],
  },
  {
    id: 'multiline-reference-definition-in-another-section',
    md: makeAdr({
      plain: 'We follow [the earlier record][rec].',
      builders: '### Context\n\nText.\n\n[rec]:\n  https://example.org/rec',
    }),
    file: FILE,
    expect: [LINKS_LOST_REC],
  },
  {
    id: 'reference-definition-in-the-same-section',
    md: makeAdr({ plain: 'We follow [the earlier record][rec].\n\n[rec]: https://example.org/rec' }),
    file: FILE,
    expect: [],
  },
  {
    // Codex's scenario: metadata defines the labels first (CommonMark keeps the first definition), and plain
    // redefines them in reverse. The whole record links one → /a, the page links one → /b.
    id: 'swapped-definitions-metadata-then-plain',
    md: [
      '# ADR-107: Fixture Record',
      '',
      '**Status**: Accepted',
      '**Date**: 2026-12-03',
      '',
      '[a]: https://example.org/a',
      '[b]: https://example.org/b',
      '',
      '## In plain words',
      '',
      'We link [one][a] and [two][b].',
      '',
      '[a]: https://example.org/b',
      '[b]: https://example.org/a',
      '',
      '## For builders',
      '',
      '### Context',
      '',
      'Some context.',
      '',
    ].join('\n'),
    file: FILE,
    expect: [LINKS_SWAPPED_ONE],
  },
  {
    // The same swap between plain (first definitions) and builders (local reverse definitions).
    id: 'swapped-definitions-plain-then-builders',
    md: makeAdr({
      plain: 'We link [zero][a].\n\n[a]: https://example.org/a\n[b]: https://example.org/b',
      builders: '### Context\n\nThen [one][b] and [two][a].\n\n[a]: https://example.org/b\n[b]: https://example.org/a',
    }),
    file: FILE,
    expect: [
      linksDiffer(
        'link 2 is <a href="https://example.org/b">one</a> in the whole record but <a href="https://example.org/a">one</a> on the page',
      ),
    ],
  },
  {
    // A "[ref]: url" line that continues a paragraph is paragraph text, not a definition.
    id: 'paragraph-text-is-not-a-definition',
    md: makeAdr({
      plain: 'Literal [text][ref] stays text.',
      builders: '### Context\n\nSome text\n[ref]: https://example.org/illustration',
    }),
    file: FILE,
    expect: [],
  },
  {
    id: 'nested-list-4-space',
    md: makeAdr({ plain: '- First point\n    - A nested point\n- Second point' }),
    file: FILE,
    expect: [],
  },
  {
    id: 'h2-inside-builders-code-fence',
    md: makeAdr({ builders: '### Context\n\n```markdown\n## Not a real heading\n## Also not real\n```\n' }),
    file: FILE,
    expect: [],
  },
  {
    id: 'valid-old-with-permalink',
    md: makeAdr({
      title: '# ADR-083: Old Record',
      builders: `> Trimmed in Sprint 149 for readability. Full earlier text: [ADR-083 at d800110c](https://github.com/ravichavali/karmyq/blob/${SHA40}/docs/adr/${OLD_FILE})\n\n### Context\n\nText.`,
    }),
    file: OLD_FILE,
    expect: [],
  },
  {
    id: 'exactly-300-words',
    md: makeAdr({ plain: plainWords(300) }),
    file: FILE,
    expect: [],
  },
  {
    id: 'backtick-fence-in-plain',
    md: makeAdr({ plain: 'Some words.\n\n```\ncode here\n```\n' }),
    file: FILE,
    expect: ['plain section renders a <pre> (code block)'],
  },
  {
    id: 'tilde-fence-in-plain',
    md: makeAdr({ plain: 'Some words.\n\n~~~\ncode here\n~~~\n' }),
    file: FILE,
    expect: ['plain section renders a <pre> (code block)'],
  },
  {
    id: 'indented-code-in-plain',
    md: makeAdr({ plain: 'Some words.\n\n    indented code here\n\nMore words.' }),
    file: FILE,
    expect: ['plain section renders a <pre> (code block)'],
  },
  {
    id: 'pipeless-table-in-plain',
    md: makeAdr({ plain: 'Some words.\n\na | b\n--|--\n1 | 2\n' }),
    file: FILE,
    expect: ['plain section renders a <table>'],
  },
  {
    id: 'atx-heading-in-plain',
    md: makeAdr({ plain: 'Some words.\n\n### A heading\n\nMore words.' }),
    file: FILE,
    expect: ['plain section renders a heading <h3>'],
  },
  {
    id: 'setext-heading-in-plain',
    md: makeAdr({ plain: 'Some words.\n\nA setext title\n-----------\n\nMore words.' }),
    file: FILE,
    expect: [`<h2> headings must be exactly [In plain words, For builders], found [In plain words, A setext title, For builders]`],
  },
  {
    id: 'setext-dash-heading-in-builders',
    md: makeAdr({ builders: '### Context\n\nSome context.\n\nAnother title\n---\n' }),
    file: FILE,
    expect: [`<h2> headings must be exactly [In plain words, For builders], found [In plain words, For builders, Another title]`],
  },
  {
    id: 'extra-h2-context',
    md: makeAdr({ extra: '## Context\n\nMore.\n' }),
    file: FILE,
    expect: [`<h2> headings must be exactly [In plain words, For builders], found [In plain words, For builders, Context]`],
  },
  {
    id: 'plain-missing',
    md: makeAdr({ plain: null }),
    file: FILE,
    expect: [
      '<h2> headings must be exactly [In plain words, For builders], found [For builders]',
      'expected exactly one "## In plain words" line, found 0',
    ],
  },
  {
    id: 'plain-not-first',
    md: makeAdr({ plainFirst: false }),
    file: FILE,
    expect: ['<h2> headings must be exactly [In plain words, For builders], found [For builders, In plain words]'],
  },
  {
    id: 'zero-words',
    md: makeAdr({ plain: '' }),
    file: FILE,
    expect: ['plain section has 0 words (need 1..300)'],
  },
  {
    id: '301-words',
    md: makeAdr({ plain: plainWords(301) }),
    file: FILE,
    expect: ['plain section has 301 words (need 1..300)'],
  },
  {
    id: 'old-without-permalink',
    md: makeAdr({ title: '# ADR-083: Old Record' }),
    file: OLD_FILE,
    expect: [`For builders must link the full earlier text at a 40-hex SHA for ${OLD_FILE}`],
  },
  {
    id: 'old-permalink-names-another-file',
    md: makeAdr({
      title: '# ADR-083: Old Record',
      builders: `> [x](https://github.com/ravichavali/karmyq/blob/${SHA40}/docs/adr/ADR-084-other.md)\n\n### Context\n\nText.`,
    }),
    file: OLD_FILE,
    expect: [`For builders must link the full earlier text at a 40-hex SHA for ${OLD_FILE}`],
  },
  {
    id: 'old-permalink-short-sha',
    md: makeAdr({
      title: '# ADR-083: Old Record',
      builders: `> [x](https://github.com/ravichavali/karmyq/blob/d800110c/docs/adr/${OLD_FILE})\n\n### Context\n\nText.`,
    }),
    file: OLD_FILE,
    expect: [`For builders must link the full earlier text at a 40-hex SHA for ${OLD_FILE}`],
  },
];

const realFiles = fs
  .readdirSync(ADR_DIR)
  .filter((f) => /^ADR-\d+-.*\.md$/.test(f))
  .sort();
const inScopeFiles = realFiles.filter(inScope);

let rendered: RenderMap = {};

const SECTIONS = ['meta', 'plain', 'builders'] as const;

/** Add the page's per-section documents for `md` under `<id>:meta|plain|builders`, when it splits. */
function addSections(map: Record<string, string>, id: string, md: string): void {
  const s = splitAdr(md);
  if (s.plain === null) return;
  for (const k of SECTIONS) map[`${id}:${k}`] = s[k] ?? '';
}

/** The concatenated per-section HTML for `id`, or undefined when the record does not split. */
function sectionHtml(id: string): string | undefined {
  if (rendered[`${id}:plain`] === undefined) return undefined;
  return SECTIONS.map((k) => rendered[`${id}:${k}`]).join('\n');
}

beforeAll(() => {
  const map: Record<string, string> = {};
  for (const f of fixtures) {
    map[`fixture:${f.id}`] = f.md;
    addSections(map, `fixture:${f.id}`, f.md);
  }
  for (const f of inScopeFiles) {
    const md = fs.readFileSync(path.join(ADR_DIR, f), 'utf8');
    map[`real:${f}`] = md;
    addSections(map, `real:${f}`, md);
  }
  // One renderer child per suite. It throws on a non-zero status, empty output or a missing id.
  rendered = renderAll(map);
});

describe('ADR format gate: renderer', () => {
  it('returns one non-empty HTML string for every fixture id (renderer ran under Jest)', () => {
    for (const f of fixtures) {
      expect(typeof rendered[`fixture:${f.id}`]).toBe('string');
      expect(rendered[`fixture:${f.id}`].length).toBeGreaterThan(0);
    }
    expect(rendered['fixture:tilde-fence-in-plain']).toContain('<pre');
    expect(rendered['fixture:pipeless-table-in-plain']).toContain('<table');
    expect(rendered['fixture:setext-heading-in-plain']).toContain('<h2>A setext title</h2>');
    expect(rendered['fixture:nested-list-4-space']).not.toContain('<pre');
  });

  it('renderer script uses exactly the plugins MarkdownContent.tsx uses', () => {
    const page = fs.readFileSync(MARKDOWN_CONTENT, 'utf8');
    const imports = Array.from(page.matchAll(/from\s+'([^']+)'/g)).map((m) => m[1]);
    expect(imports.sort()).toEqual(['react-markdown', 'remark-gfm']);
    expect(page).toContain('remarkPlugins={[remarkGfm]}');
    expect(page).not.toContain('rehypePlugins');

    const script = fs.readFileSync(RENDER_SCRIPT, 'utf8');
    expect(script).toContain("import Markdown from 'react-markdown';");
    expect(script).toContain("import remarkGfm from 'remark-gfm';");
    expect(script).toContain('remarkPlugins: [remarkGfm]');
    expect(script).not.toContain('rehypePlugins');
  });
});

describe('ADR format gate: fixtures', () => {
  for (const f of fixtures) {
    it(`${f.id}`, () => {
      expect(checkAdr(f.md, rendered[`fixture:${f.id}`], f.file, sectionHtml(`fixture:${f.id}`))).toEqual(f.expect);
    });
  }
});

describe('ADR format gate: real records', () => {
  it('has a non-empty in-scope set (ADR >= 107 or CONVERTED)', () => {
    expect(inScopeFiles.length).toBeGreaterThan(0);
  });

  it('every CONVERTED id names an existing record', () => {
    for (const id of CONVERTED) {
      expect(realFiles.some((f) => adrId(f) === id)).toBe(true);
    }
  });

  it('reverse scope: every ADR with a "## In plain words" line is in scope (a converted-but-unlisted record would publish unchecked)', () => {
    const unlisted = realFiles.filter((f) => {
      const md = fs.readFileSync(path.join(ADR_DIR, f), 'utf8');
      return md.split('\n').some((line) => line.replace(/\r$/, '') === '## In plain words') && !inScope(f);
    });
    expect(unlisted).toEqual([]);
  });

  for (const file of inScopeFiles) {
    it(`${file} conforms`, () => {
      const md = fs.readFileSync(path.join(ADR_DIR, file), 'utf8');
      const sections = sectionHtml(`real:${file}`);
      expect(sections).toEqual(expect.any(String)); // every in-scope record splits
      expect(checkAdr(md, rendered[`real:${file}`], file, sections)).toEqual([]);
    });
  }
});
