/**
 * Sprint 149 (BUG-115) — relative doc links resolve on the landing site.
 *
 * Repo markdown links are written for GitHub (`ADR-083-x.md`, `../adr/…`). The generator rewrites them to
 * site routes (or GitHub blob URLs) at generation time. Unit tests pin the rule on a fixture; the real-file
 * test renders every published markdown source (ADRs, guides, concept pages, service CONTEXT files, ARCHITECTURE)
 * through the page's own renderer (apps/landing/scripts/render-markdown.mjs, child node process) and checks every
 * rendered href/src. A per-kind source count equals an independent directory count, so a loop that iterates
 * nothing (for-of over a Set under landing's ES5 jest) fails instead of passing vacuously.
 */
import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { renderAll } from '../helpers/render-markdown';
import { buildDocRoutes, rewriteDocLinks, DocRoutes } from '../../../../scripts/generate-docs';

const LANDING_ROOT = path.resolve(__dirname, '..', '..');
const REPO_ROOT = path.resolve(LANDING_ROOT, '..', '..');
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

  describe('bare site-slug targets (no extension, no slash)', () => {
    const slugRoutes: DocRoutes = {
      adrs: new Set(['ADR-043-three-score-model', 'ADR-070-shared']),
      concepts: new Set(['trust-and-karma', 'shared']),
      guides: { 'provider-mode-guide': 'provider-mode', 'shared-guide': 'shared', 'dibs-request': 'dibs-request' },
      services: new Set(),
    };
    it('guide source + guide slug -> guide route (keeps anchor and query)', () => {
      expect(rewriteDocLinks('[a](provider-mode#x)', 'docs/guides/g.md', slugRoutes)).toBe(
        '[a](/docs/guides/provider-mode#x)',
      );
      expect(rewriteDocLinks('[a](dibs-request?v=1)', 'docs/guides/g.md', slugRoutes)).toBe(
        '[a](/docs/guides/dibs-request?v=1)',
      );
    });
    it('guide source: a slug that is both a guide and a concept slug goes to the guide', () => {
      expect(rewriteDocLinks('[a](shared)', 'docs/guides/g.md', slugRoutes)).toBe('[a](/docs/guides/shared)');
    });
    it('non-guide source: a concept slug (also guide) goes to the concept', () => {
      expect(rewriteDocLinks('[a](shared)', FROM_ADR, slugRoutes)).toBe('[a](/docs/concepts/shared)');
    });
    it('concept slug from an ADR slug (lowercased) and from a concepts page', () => {
      expect(rewriteDocLinks('[a](adr-043-three-score-model)', 'docs/concepts/c.md', slugRoutes)).toBe(
        '[a](/docs/concepts/adr-043-three-score-model)',
      );
      expect(rewriteDocLinks('[a](trust-and-karma#s)', 'docs/guides/g.md', slugRoutes)).toBe(
        '[a](/docs/concepts/trust-and-karma#s)',
      );
    });
    it('non-guide source with only a guide slug -> guide route', () => {
      expect(rewriteDocLinks('[a](provider-mode)', FROM_ADR, slugRoutes)).toBe('[a](/docs/guides/provider-mode)');
    });
    it('a bare word that is not a slug falls through to the GitHub rule', () => {
      expect(rewriteDocLinks('[a](nonsense)', 'docs/guides/g.md', slugRoutes)).toBe(`[a](${GH}docs/guides/nonsense)`);
    });
    it('a target with an extension or a slash is not treated as a slug', () => {
      expect(rewriteDocLinks('[a](provider-mode.md)', 'docs/guides/g.md', slugRoutes)).toBe(
        `[a](${GH}docs/guides/provider-mode.md)`,
      );
      expect(rewriteDocLinks('[a](sub/provider-mode)', 'docs/guides/g.md', slugRoutes)).toBe(
        `[a](${GH}docs/guides/sub/provider-mode)`,
      );
    });
  });

  it('returns markdown without links byte for byte', () => {
    const md = '# T\r\n\r\nPlain text, `code`, **bold**.\r\n\r\n- item\r\n';
    expect(rewriteDocLinks(md, FROM_ADR, routes)).toBe(md);
  });
});

// ── Real files, real renderer ─────────────────────────────────────────

const FIXTURE = path.join(__dirname, 'fixtures', 'sprint-149-known-dead-doc-links.json');
const BLOB = 'https://github.com/ravichavali/karmyq/blob/master/';

/**
 * Every path GitHub can serve: git's tracked files and their parent directories, with git's exact case. The disk is
 * not the arbiter: Windows and default macOS match case-insensitively, and a Windows checkout can even hold
 * `CLAUDE.md` on disk while git tracks `claude.md`, so `blob/master/CLAUDE.md` passed locally and 404s on GitHub
 * and Linux CI (PR #347 CI). Untracked files are not on GitHub either.
 */
const TRACKED_PATHS = new Set<string>();
execFileSync('git', ['ls-files', '-z'], { cwd: REPO_ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  .split('\0')
  .filter(Boolean)
  .forEach(f => {
    const parts = f.split('/');
    for (let i = 1; i <= parts.length; i++) TRACKED_PATHS.add(parts.slice(0, i).join('/'));
  });

function onGitHub(rel: string): boolean {
  const p = rel.split('/').filter(s => s !== '' && s !== '.').join('/');
  return p === '' || TRACKED_PATHS.has(p);
}

describe('real docs render with no unexpected dead links', () => {
  const real = buildDocRoutes();
  const sources: Record<string, string> = {};
  const add = (rel: string) => {
    sources[rel] = rewriteDocLinks(fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8'), rel, real);
  };
  for (const f of fs.readdirSync(path.join(REPO_ROOT, 'docs', 'adr'))) if (f.startsWith('ADR-') && f.endsWith('.md')) add(`docs/adr/${f}`);
  for (const base of Object.keys(real.guides)) add(`docs/guides/${base}.md`);
  // Array.from: landing jest compiles to ES5, where for-of over a Set runs zero times (see the gotcha).
  Array.from(real.concepts).forEach(base => add(`docs/concepts/${base}.md`));
  Array.from(real.services).forEach(n => add(`services/${n}/CONTEXT.md`));
  add('docs/ARCHITECTURE.md');

  const html = renderAll(sources);
  const adrSlugs = new Set(
    fs
      .readdirSync(path.join(REPO_ROOT, 'docs', 'adr'))
      .filter(f => f.endsWith('.md'))
      .map(f => f.replace('.md', '').toLowerCase()),
  );

  /** Every rendered href/src per source, entity-decoded. */
  const hrefs: Array<{ source: string; target: string }> = [];
  for (const [rel, out] of Object.entries(html)) {
    const re = /\b(?:href|src)="([^"]*)"/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(out)) !== null) hrefs.push({ source: rel, target: m[1].replace(/&amp;/g, '&') });
  }

  it('iterates every published source: per-kind counts equal an independent directory count', () => {
    const keys = Object.keys(sources);
    const count = (re: RegExp) => keys.filter(k => re.test(k)).length;
    const readdir = (rel: string) => fs.readdirSync(path.join(REPO_ROOT, rel));
    const registry = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'services', 'registry.json'), 'utf8'));
    const serviceDirs = readdir('services').filter(
      n =>
        fs.existsSync(path.join(REPO_ROOT, 'services', n, 'CONTEXT.md')) &&
        registry.services &&
        registry.services[n] &&
        registry.services[n].path === `services/${n}`,
    );
    expect(count(/^docs\/adr\//)).toBe(readdir('docs/adr').filter(f => f.startsWith('ADR-') && f.endsWith('.md')).length);
    expect(count(/^docs\/guides\//)).toBe(Object.keys(real.guides).length);
    expect(count(/^docs\/concepts\//)).toBe(readdir('docs/concepts').filter(f => f.endsWith('.md')).length);
    expect(count(/^services\//)).toBe(serviceDirs.length);
    expect(count(/^docs\/ARCHITECTURE\.md$/)).toBe(1);
    // Identity, not a floor: a non-empty kind that iterates zero times is the ES5 Set trap (see the gotcha).
    expect(count(/^docs\/concepts\//)).toBeGreaterThan(0);
    expect(count(/^services\//)).toBeGreaterThan(0);
    expect(keys.length).toBe(Object.keys(html).length);
  });

  it('discovers the real routes', () => {
    expect(real.adrs.size).toBeGreaterThan(50);
    expect(Object.keys(real.guides).length).toBeGreaterThan(5);
    expect(real.services.size).toBeGreaterThan(3);
    expect(hrefs.length).toBeGreaterThan(200);
  });

  it('every site route href names a published route; no relative target is left', () => {
    const bad: string[] = [];
    for (const { source, target: t } of hrefs) {
      const c = /^\/docs\/concepts\/([^#?/]+)/.exec(t);
      if (c && !adrSlugs.has(c[1]) && !real.concepts.has(c[1])) bad.push(`${source}: unknown concept ${t}`);
      const g = /^\/docs\/guides\/([^#?/]+)/.exec(t);
      if (g && !Object.values(real.guides).includes(g[1])) bad.push(`${source}: unknown guide ${t}`);
      const s = /^\/docs\/services\/([^#?/]+)/.exec(t);
      if (s && !real.services.has(s[1])) bad.push(`${source}: unknown service ${t}`);
      if (!/^(\/|https:\/\/|http:\/\/|mailto:|#)/.test(t)) bad.push(`${source}: relative ${t}`);
    }
    expect(bad).toEqual([]);
  });

  it('dead targets (missing GitHub blob path, or a site-absolute non-/docs/ path) equal the fixture exactly', () => {
    const dead = new Set<string>();
    for (const { source, target: t } of hrefs) {
      let isDead = false;
      if (t.startsWith(BLOB)) {
        let p = t.slice(BLOB.length).replace(/[?#].*$/, '');
        try {
          p = decodeURIComponent(p);
        } catch {
          // keep as is
        }
        isDead = !onGitHub(p);
      } else if (t.startsWith('/') && !t.startsWith('/docs/')) {
        isDead = true;
      }
      if (isDead) dead.add(`${source} -> ${t}`);
    }
    const fixture = JSON.parse(fs.readFileSync(FIXTURE, 'utf8')) as Array<{ source: string; target: string }>;
    const known = new Set(fixture.map(e => `${e.source} -> ${e.target}`));
    expect(known.size).toBe(fixture.length); // no duplicate entries
    // Both directions: a new dead link fails, and so does a fixed source link with a stale fixture entry.
    expect(Array.from(dead).filter(x => !known.has(x)).sort()).toEqual([]);
    expect(Array.from(known).filter(x => !dead.has(x)).sort()).toEqual([]);
  });

  it('the previously dead bare-slug links now resolve (none left in the fixture)', () => {
    const fixture = JSON.parse(fs.readFileSync(FIXTURE, 'utf8')) as Array<{ source: string; target: string }>;
    const slugLike = fixture.filter(e => /\/docs\/(guides|concepts)\/[^/]+$/.test(e.target));
    expect(slugLike).toEqual([]);
  });
});
