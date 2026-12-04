/**
 * Sprint 149 (BUG-115) — relative doc links resolve on the landing site.
 *
 * Repo markdown links are written for GitHub (`ADR-083-x.md`, `../adr/…`). The generator rewrites them to
 * site routes (or GitHub blob URLs) at generation time. Unit tests pin the rule on a fixture; the real-file
 * test renders every published markdown source through the page's own renderer
 * (apps/landing/scripts/render-markdown.mjs, child node process) and checks every rendered href/src.
 */
import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { buildDocRoutes, rewriteDocLinks, DocRoutes } from '../../../../scripts/generate-docs';

const LANDING_ROOT = path.resolve(__dirname, '..', '..');
const REPO_ROOT = path.resolve(LANDING_ROOT, '..', '..');
const RENDER_SCRIPT = path.join(LANDING_ROOT, 'scripts', 'render-markdown.mjs');
const GH = 'https://github.com/ravichavali/karmyq/blob/master/';

const routes: DocRoutes = {
  adrs: new Set(['ADR-083-x', 'ADR-063-y']),
  concepts: new Set(['trust-graph-concept']),
  guides: { 'some-guide': 'some', plain: 'plain' },
  services: new Set(['x']),
};
const FROM_ADR = 'docs/adr/ADR-063-y.md';

describe('rewriteDocLinks (unit)', () => {
  it('rewrites a same-directory ADR link to its concept route', () => {
    expect(rewriteDocLinks('See [ADR-083](ADR-083-x.md).', FROM_ADR, routes)).toBe(
      'See [ADR-083](/docs/concepts/adr-083-x).',
    );
  });

  it('keeps the #anchor', () => {
    expect(rewriteDocLinks('[a](ADR-083-x.md#decision-2)', FROM_ADR, routes)).toBe(
      '[a](/docs/concepts/adr-083-x#decision-2)',
    );
  });

  it('keeps a ?query', () => {
    expect(rewriteDocLinks('[a](ADR-083-x.md?v=1#h)', FROM_ADR, routes)).toBe(
      '[a](/docs/concepts/adr-083-x?v=1#h)',
    );
  });

  it('maps ./ and ../adr/ forms identically', () => {
    expect(rewriteDocLinks('[a](./ADR-083-x.md)', FROM_ADR, routes)).toBe('[a](/docs/concepts/adr-083-x)');
    expect(rewriteDocLinks('[a](../adr/ADR-083-x.md)', 'docs/guides/g.md', routes)).toBe(
      '[a](/docs/concepts/adr-083-x)',
    );
  });

  it('sends an ADR not in the set to a GitHub blob URL', () => {
    expect(rewriteDocLinks('[a](ADR-999-missing.md)', FROM_ADR, routes)).toBe(
      `[a](${GH}docs/adr/ADR-999-missing.md)`,
    );
  });

  it('maps a docs/concepts page', () => {
    expect(rewriteDocLinks('[a](../concepts/trust-graph-concept.md)', FROM_ADR, routes)).toBe(
      '[a](/docs/concepts/trust-graph-concept)',
    );
  });

  it('maps a published guide to its nav slug (slug differs from file base)', () => {
    expect(rewriteDocLinks('[a](../guides/some-guide.md#top)', FROM_ADR, routes)).toBe(
      '[a](/docs/guides/some#top)',
    );
    expect(rewriteDocLinks('[a](plain.md)', 'docs/guides/g.md', routes)).toBe('[a](/docs/guides/plain)');
  });

  it('sends an unpublished guide to GitHub', () => {
    expect(rewriteDocLinks('[a](hidden.md)', 'docs/guides/g.md', routes)).toBe(`[a](${GH}docs/guides/hidden.md)`);
  });

  it('maps ARCHITECTURE.md to /docs/architecture', () => {
    expect(rewriteDocLinks('[a](../ARCHITECTURE.md#s)', FROM_ADR, routes)).toBe('[a](/docs/architecture#s)');
  });

  it('sends other repo paths (files and directories) to GitHub blob URLs', () => {
    expect(rewriteDocLinks('[a](../../services/request-service/)', FROM_ADR, routes)).toBe(
      `[a](${GH}services/request-service/)`,
    );
    expect(rewriteDocLinks('[a](../../scripts/x.ts#L3)', FROM_ADR, routes)).toBe(`[a](${GH}scripts/x.ts#L3)`);
  });

  it('maps a service CONTEXT.md to its page and a service sibling file to GitHub', () => {
    expect(rewriteDocLinks('[a](../../services/x/CONTEXT.md)', FROM_ADR, routes)).toBe('[a](/docs/services/x)');
    expect(rewriteDocLinks('[a](services/x/CONTEXT.md)', 'README.md', routes)).toBe('[a](/docs/services/x)');
    expect(rewriteDocLinks('[a](./README.md)', 'services/x/CONTEXT.md', routes)).toBe(
      `[a](${GH}services/x/README.md)`,
    );
    expect(rewriteDocLinks('[a](../y/CONTEXT.md)', 'services/x/CONTEXT.md', routes)).toBe(
      `[a](${GH}services/y/CONTEXT.md)`,
    );
  });

  it('leaves scheme, #fragment, absolute and mailto targets unchanged', () => {
    const md = '[a](https://e.org/x.md) [b](#x) [c](/docs/x) [d](mailto:a@b.c) [e](http://e.org) [f](tel:123)';
    expect(rewriteDocLinks(md, FROM_ADR, routes)).toBe(md);
  });

  it('leaves links in fenced code (backtick and tilde) and inline code unchanged', () => {
    const md = [
      '```md',
      '[a](ADR-083-x.md)',
      '```',
      '',
      '~~~',
      '[b](ADR-083-x.md)',
      '~~~',
      '',
      'Inline `[c](ADR-083-x.md)` stays, `` [d](ADR-083-x.md) `` too.',
      '',
    ].join('\n');
    expect(rewriteDocLinks(md, FROM_ADR, routes)).toBe(md);
  });

  it('rewrites a link after a closed fence and a link whose text contains code', () => {
    const md = '```\nx\n```\n[`ADR-083`](ADR-083-x.md)\n';
    expect(rewriteDocLinks(md, FROM_ADR, routes)).toBe('```\nx\n```\n[`ADR-083`](/docs/concepts/adr-083-x)\n');
  });

  it('rewrites a reference definition', () => {
    expect(rewriteDocLinks('See [adr][a].\n\n[a]: ADR-083-x.md#s\n', FROM_ADR, routes)).toBe(
      'See [adr][a].\n\n[a]: /docs/concepts/adr-083-x#s\n',
    );
  });

  it('rewrites an image target', () => {
    expect(rewriteDocLinks('![alt](../../docs/img/a.png)', FROM_ADR, routes)).toBe(`![alt](${GH}docs/img/a.png)`);
  });

  it('keeps a link title and the angle-bracket form', () => {
    expect(rewriteDocLinks('[a](ADR-083-x.md "The title")', FROM_ADR, routes)).toBe(
      '[a](/docs/concepts/adr-083-x "The title")',
    );
    expect(rewriteDocLinks('[a](<ADR-083-x.md> \'t\')', FROM_ADR, routes)).toBe(
      '[a](</docs/concepts/adr-083-x> \'t\')',
    );
  });

  it('leaves a target that escapes the repo unchanged', () => {
    const md = '[a](../../../outside.md)';
    expect(rewriteDocLinks(md, FROM_ADR, routes)).toBe(md);
  });

  it('does not touch footnote definitions or text that only looks like a link', () => {
    const md = '[^1]: a note.md\n\nbracket [only] and (parens only) and [x] (y.md)\n';
    expect(rewriteDocLinks(md, FROM_ADR, routes)).toBe(md);
  });

  it('returns markdown without links byte for byte', () => {
    const md = '# T\r\n\r\nPlain text, `code`, **bold**.\r\n\r\n- item\r\n';
    expect(rewriteDocLinks(md, FROM_ADR, routes)).toBe(md);
  });
});

// ── Real files, real renderer ─────────────────────────────────────────

function renderAll(map: Record<string, string>): Record<string, string> {
  const res = spawnSync(process.execPath, [RENDER_SCRIPT], {
    input: JSON.stringify(map),
    encoding: 'utf8',
    cwd: LANDING_ROOT,
    maxBuffer: 512 * 1024 * 1024,
  });
  if (res.error) throw new Error(`renderer failed to start: ${res.error.message}`);
  if (res.status !== 0) throw new Error(`renderer exited ${res.status}: ${res.stderr}`);
  return JSON.parse(res.stdout) as Record<string, string>;
}

// Site-absolute (not relative) link authored in a guide, pointing at the frontend app's page, which exists
// (apps/frontend/src/pages/about/memory.tsx) but is not a landing route. Out of scope for BUG-115.
const KNOWN_ABSOLUTE = new Set(['/about/memory']);

describe('real docs render with no dead relative links', () => {
  const real = buildDocRoutes();
  const sources: Record<string, string> = {};
  const add = (rel: string) => {
    sources[rel] = rewriteDocLinks(fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8'), rel, real);
  };
  for (const f of fs.readdirSync(path.join(REPO_ROOT, 'docs', 'adr'))) if (f.endsWith('.md')) add(`docs/adr/${f}`);
  for (const base of Object.keys(real.guides)) add(`docs/guides/${base}.md`);
  for (const base of real.concepts) add(`docs/concepts/${base}.md`);
  for (const n of real.services) add(`services/${n}/CONTEXT.md`);
  add('docs/ARCHITECTURE.md');

  const html = renderAll(sources);
  const adrSlugs = new Set(fs.readdirSync(path.join(REPO_ROOT, 'docs', 'adr')).filter(f => f.endsWith('.md')).map(f => f.replace('.md', '').toLowerCase()));

  it('discovers the real routes', () => {
    expect(real.adrs.size).toBeGreaterThan(50);
    expect(Object.keys(real.guides).length).toBeGreaterThan(5);
    expect(real.services.size).toBeGreaterThan(3);
  });

  it('every rendered href/src is absolute, a site route, or a fragment, and site routes exist', () => {
    const bad: string[] = [];
    let checked = 0;
    for (const [rel, out] of Object.entries(html)) {
      const re = /\b(?:href|src)="([^"]*)"/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(out)) !== null) {
        const t = m[1].replace(/&amp;/g, '&');
        checked++;
        if (KNOWN_ABSOLUTE.has(t)) continue;
        if (!/^(\/docs\/|https:\/\/|http:\/\/|mailto:|#)/.test(t)) {
          bad.push(`${rel}: ${t}`);
          continue;
        }
        const c = /^\/docs\/concepts\/([^#?]+)/.exec(t);
        if (c && !adrSlugs.has(c[1]) && !real.concepts.has(c[1])) bad.push(`${rel}: unknown concept ${t}`);
        const g = /^\/docs\/guides\/([^#?]+)/.exec(t);
        if (g && !Object.values(real.guides).includes(g[1])) bad.push(`${rel}: unknown guide ${t}`);
        const s = /^\/docs\/services\/([^#?]+)/.exec(t);
        if (s && !real.services.has(s[1])) bad.push(`${rel}: unknown service ${t}`);
      }
    }
    expect(checked).toBeGreaterThan(200);
    expect(bad).toEqual([]);
  });
});
