'use strict';

// Relative doc links (BUG-115), moved from scripts/generate-docs.ts in Sprint 151 H5 so the knowledge graph loads
// without TypeScript. generate-docs.ts re-exports rewriteDocLinks; behavior is unchanged.
//
// `routes` is a DocRoutes: { adrs: Set, concepts: Set, guides: Record<fileBase, navSlug>, services: Set }, all names
// without `.md` (scripts/lib/doc-routes.js builds it).

const path = require('path');

const GITHUB_BLOB = 'https://github.com/ravichavali/karmyq/blob/master/';

/** Replace every character of fenced code blocks and inline code spans with a filler of equal length. */
function maskCode(markdown) {
  const FILL = '\u0000';
  const lines = markdown.split('\n');
  let fence = null;
  const out = lines.map(line => {
    const bare = line.replace(/\r$/, '');
    if (fence) {
      const close = /^ {0,3}(`{3,}|~{3,})\s*$/.exec(bare);
      if (close && close[1][0] === fence.ch && close[1].length >= fence.len) fence = null;
      return FILL.repeat(line.length);
    }
    const open = /^ {0,3}(`{3,}|~{3,})/.exec(bare);
    if (open) {
      fence = { ch: open[1][0], len: open[1].length };
      return FILL.repeat(line.length);
    }
    return line.replace(/(`+)([\s\S]*?[^`])\1(?!`)/g, m => FILL.repeat(m.length));
  });
  return out.join('\n');
}

/** Per-routes lookup sets for bare-slug links, computed once per DocRoutes object. */
const lookupSetsCache = new WeakMap();
function lookupSets(routes) {
  let sets = lookupSetsCache.get(routes);
  if (!sets) {
    sets = {
      guideSlugs: new Set(Object.values(routes.guides)),
      adrSlugsLower: new Set(Array.from(routes.adrs).map(a => a.toLowerCase())),
    };
    lookupSetsCache.set(routes, sets);
  }
  return sets;
}

function mapDocTarget(target, sourceRepoPath, routes) {
  if (target === '' || target.startsWith('#') || target.startsWith('/')) return null;
  if (/^[a-z][a-z0-9+.-]*:/i.test(target)) return null;
  const cut = target.search(/[?#]/);
  const rel = cut === -1 ? target : target.slice(0, cut);
  const tail = cut === -1 ? '' : target.slice(cut);
  if (rel === '') return null;

  // Bare site slugs (`provider-mode`, `adr-043-…`): no slash, no extension. Guides link each other this way.
  if (!rel.includes('/') && !rel.includes('.')) {
    const { guideSlugs, adrSlugsLower } = lookupSets(routes);
    const fromGuide = sourceRepoPath.startsWith('docs/guides/');
    if (fromGuide && guideSlugs.has(rel)) return `/docs/guides/${rel}${tail}`;
    if (routes.concepts.has(rel) || adrSlugsLower.has(rel)) return `/docs/concepts/${rel}${tail}`;
    if (guideSlugs.has(rel)) return `/docs/guides/${rel}${tail}`;
  }

  const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(sourceRepoPath), rel));
  if (resolved === '..' || resolved.startsWith('../') || resolved.startsWith('/')) return null;

  let decoded = resolved;
  try {
    decoded = decodeURIComponent(resolved);
  } catch {
    // keep the undecoded form
  }
  let m;
  if ((m = /^docs\/adr\/(.+)\.md$/.exec(decoded)) && routes.adrs.has(m[1])) {
    return `/docs/concepts/${m[1].toLowerCase()}${tail}`;
  }
  if ((m = /^docs\/concepts\/(.+)\.md$/.exec(decoded)) && routes.concepts.has(m[1])) {
    return `/docs/concepts/${m[1]}${tail}`;
  }
  if ((m = /^docs\/guides\/(.+)\.md$/.exec(decoded)) && Object.prototype.hasOwnProperty.call(routes.guides, m[1])) {
    return `/docs/guides/${routes.guides[m[1]]}${tail}`;
  }
  if ((m = /^services\/([^/]+)\/CONTEXT\.md$/.exec(decoded)) && routes.services.has(m[1])) {
    return `/docs/services/${m[1]}${tail}`;
  }
  if (decoded === 'docs/ARCHITECTURE.md') return `/docs/architecture${tail}`;
  if (resolved === '.' || resolved === './') return null;
  return `${GITHUB_BLOB}${resolved}${tail}`;
}

/**
 * Rewrite repo-relative markdown link targets (written for GitHub) into landing-site routes, or GitHub
 * blob URLs for anything the site does not publish. Only link targets change; code is never touched.
 * Pure: no I/O. `sourceRepoPath` is the repo-relative POSIX path of the file the markdown came from.
 */
function rewriteDocLinks(markdown, sourceRepoPath, routes) {
  const masked = maskCode(markdown);
  const edits = [];

  const consider = (start, rawTarget) => {
    const angled = rawTarget.startsWith('<') && rawTarget.endsWith('>');
    const inner = angled ? rawTarget.slice(1, -1) : rawTarget;
    if (inner.includes('\u0000')) return;
    const mapped = mapDocTarget(inner, sourceRepoPath, routes);
    if (mapped === null) return;
    edits.push({ start, end: start + rawTarget.length, text: angled ? `<${mapped}>` : mapped });
  };

  // Inline links and images: [text](target "title") — target is <...> or a run with balanced parens.
  const inline = /\]\(\s*(<[^<>\n]*>|(?:[^\s()<>]|\([^\s()]*\))+)/g;
  let m;
  while ((m = inline.exec(masked)) !== null) {
    consider(m.index + m[0].length - m[1].length, m[1]);
  }

  // Reference definitions: [label]: target
  const def = /^ {0,3}\[([^\]\n]+)\]:[ \t]*(<[^<>\n]*>|\S+)/gm;
  while ((m = def.exec(masked)) !== null) {
    if (m[1].startsWith('^')) continue;
    consider(m.index + m[0].length - m[2].length, m[2]);
  }

  let out = markdown;
  for (const e of edits.sort((a, b) => b.start - a.start)) {
    out = out.slice(0, e.start) + e.text + out.slice(e.end);
  }
  return out;
}

module.exports = { GITHUB_BLOB, mapDocTarget, maskCode, rewriteDocLinks };
