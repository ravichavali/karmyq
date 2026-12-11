/**
 * generate-docs.ts — Build-time documentation generator
 *
 * Reads source documentation files from across the monorepo and writes
 * JSON data files into apps/landing/src/data/docs/ for the Next.js
 * static export to consume.
 *
 * Usage: npx tsx scripts/generate-docs.ts
 * Called by the apps/landing `build` script (npm run generate-docs && next build);
 * a `prebuild` never runs because .npmrc ignore-scripts=true (BUG-054).
 */

import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { execSync } from 'child_process';

const { listAdrFiles: selectAdrFiles } = require('./lib/adr-files');

const ROOT = path.resolve(__dirname, '..');
const DEFAULT_OUT_DIR = path.join(ROOT, 'apps', 'landing', 'src', 'data', 'docs');

const isStrictlyInside = (parent: string, child: string): boolean => {
  const rel = path.relative(parent, child);
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
};

/**
 * The output directory. KARMYQ_DOCS_OUT_DIR lets a test generate into a scratch directory instead of the
 * tracked copy (build.json carries a wall-clock generatedAt, so every run there dirties the tree); the build
 * and deploy never set it. main() deletes the output directory recursively, so an override is accepted only
 * when it is an existing directory strictly inside the OS temp directory, compared by real path, and neither
 * holds nor sits inside this checkout. Anything else throws before a file is touched (PR #347 review).
 */
export function resolveOutDir(override: string | undefined): string {
  if (!override) return DEFAULT_OUT_DIR;
  const refuse = (why: string): never => {
    throw new Error(`KARMYQ_DOCS_OUT_DIR=${override} refused: ${why}`);
  };
  let real = '';
  try {
    real = fs.realpathSync.native(path.resolve(override));
  } catch {
    refuse('it does not exist');
  }
  if (!fs.statSync(real).isDirectory()) refuse('it is not a directory');
  if (!isStrictlyInside(fs.realpathSync.native(os.tmpdir()), real)) {
    refuse('only a directory inside the OS temp directory is accepted, because generation deletes it first');
  }
  const root = fs.realpathSync.native(ROOT);
  if (real === root || isStrictlyInside(real, root) || isStrictlyInside(root, real)) {
    refuse('it overlaps the repository checkout');
  }
  return real;
}

const OUT_DIR = resolveOutDir(process.env.KARMYQ_DOCS_OUT_DIR);

// ─── Helpers ──────────────────────────────────────────────────────────

function ensureDir(dir: string) {
  fs.mkdirSync(dir, { recursive: true });
}

function readFile(filePath: string): string | null {
  try {
    return fs.readFileSync(filePath, 'utf-8');
  } catch {
    return null;
  }
}

function writeJson(filePath: string, data: unknown) {
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
}

// ─── Relative doc links (BUG-115) ─────────────────────────────────────

/**
 * What the generator publishes. All names are basenames WITHOUT `.md`.
 * `guides` maps a guide's file base to its nav slug; `services` holds service names whose
 * `services/<name>/CONTEXT.md` gets a page.
 */
export interface DocRoutes {
  adrs: Set<string>;
  concepts: Set<string>;
  guides: Record<string, string>;
  services: Set<string>;
}

const GITHUB_BLOB = 'https://github.com/ravichavali/karmyq/blob/master/';

/** Replace every character of fenced code blocks and inline code spans with a filler of equal length. */
function maskCode(markdown: string): string {
  const FILL = '\u0000';
  const lines = markdown.split('\n');
  let fence: { ch: string; len: number } | null = null;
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
const lookupSetsCache = new WeakMap<DocRoutes, { guideSlugs: Set<string>; adrSlugsLower: Set<string> }>();
function lookupSets(routes: DocRoutes) {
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

function mapDocTarget(target: string, sourceRepoPath: string, routes: DocRoutes): string | null {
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
  let m: RegExpExecArray | null;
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
export function rewriteDocLinks(markdown: string, sourceRepoPath: string, routes: DocRoutes): string {
  const masked = maskCode(markdown);
  const edits: Array<{ start: number; end: number; text: string }> = [];

  const consider = (start: number, rawTarget: string) => {
    const angled = rawTarget.startsWith('<') && rawTarget.endsWith('>');
    const inner = angled ? rawTarget.slice(1, -1) : rawTarget;
    if (inner.includes('\u0000')) return;
    const mapped = mapDocTarget(inner, sourceRepoPath, routes);
    if (mapped === null) return;
    edits.push({ start, end: start + rawTarget.length, text: angled ? `<${mapped}>` : mapped });
  };

  // Inline links and images: [text](target "title") — target is <...> or a run with balanced parens.
  const inline = /\]\(\s*(<[^<>\n]*>|(?:[^\s()<>]|\([^\s()]*\))+)/g;
  let m: RegExpExecArray | null;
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

const ADR_DIR = path.join(ROOT, 'docs', 'adr');
const CONCEPTS_DIR = path.join(ROOT, 'docs', 'concepts');

/** Decision-record files (`ADR-*.md`), sorted: the one rule generateConcepts and buildDocRoutes share. */
function listAdrFiles(rootDir = ROOT): string[] {
  return selectAdrFiles(rootDir);
}

/** Platform concept pages (`docs/concepts/*.md`), unsorted: shared by generateConceptPages and buildDocRoutes. */
function listConceptFiles(rootDir = ROOT): string[] {
  const dir = path.join(rootDir, 'docs', 'concepts');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter(f => f.endsWith('.md'));
}

/** Build the routes the generator publishes, from the same sources and rules the generators use. */
export function buildDocRoutes(rootDir = ROOT): DocRoutes {
  const base = (f: string) => f.replace(/\.md$/, '');

  const adrs = new Set(listAdrFiles(rootDir).map(base));
  const concepts = new Set(listConceptFiles(rootDir).map(base));
  const guides: Record<string, string> = {};
  for (const fileBase of GUIDE_ORDER) {
    if (fs.existsSync(path.join(rootDir, 'docs', 'guides', `${fileBase}.md`))) {
      guides[fileBase] = GUIDE_SLUGS[fileBase] || fileBase;
    }
  }
  const services = new Set<string>();
  const registry = JSON.parse(readFile(path.join(rootDir, 'services', 'registry.json')) || '{}');
  for (const [name, config] of Object.entries<any>(registry.services || {})) {
    if (config.path && fs.existsSync(path.join(rootDir, config.path, 'CONTEXT.md')) && config.path === `services/${name}`) {
      services.add(name);
    }
  }
  return { adrs, concepts, guides, services };
}

let routesCache: DocRoutes | null = null;
/** Rewrite one source file's relative links for the site (routes built once per run). */
function rw(markdown: string, sourceRepoPath: string): string {
  routesCache = routesCache || buildDocRoutes();
  return rewriteDocLinks(markdown, sourceRepoPath, routesCache);
}

/** Extract title from markdown (first # heading or filename) */
function extractTitle(content: string, fallback: string): string {
  const match = content.match(/^#\s+(.+)$/m);
  return match ? match[1].trim() : fallback;
}

/** Longest description kept, for every doc type (extractDescription and truncateDescription). */
const MAX_DESCRIPTION = 200;

/** Extract first paragraph as description */
function extractDescription(content: string): string {
  const lines = content.split('\n');
  let inHeading = false;
  for (const line of lines) {
    if (line.startsWith('#')) { inHeading = true; continue; }
    if (inHeading && line.trim() === '') continue;
    if (inHeading && line.trim()) return line.trim().slice(0, MAX_DESCRIPTION);
  }
  return '';
}


/** Strip markdown emphasis, code ticks and link syntax so a description reads as plain text. */
function stripInlineMarkdown(text: string): string {
  return text
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/(^|[^\w])_([^_]+)_(?=$|[^\w])/g, '$1$2')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Truncate to MAX_DESCRIPTION characters at a word boundary, appending an ellipsis. */
function truncateDescription(text: string): string {
  if (text.length <= MAX_DESCRIPTION) return text;
  const cut = text.slice(0, MAX_DESCRIPTION - 1);
  const lastSpace = cut.lastIndexOf(' ');
  const base = lastSpace > 0 ? cut.slice(0, lastSpace) : cut;
  return base.replace(/[\s,;:.-]+$/, '') + '…';
}

/**
 * First prose paragraph of `lines`. Skipped: headings, horizontal rules (`---`, `***`, `___`), blockquote
 * paragraphs (amendment notes), and metadata paragraphs - one whose first line is `**Key**:` or `**Key:**`, with all its
 * wrapped continuation lines up to the next blank line. Headings and rules also end a paragraph.
 */
function firstParagraph(lines: string[]): string {
  let para: string[] = [];
  const usable = (): boolean => {
    if (para.length === 0) return false;
    const first = para[0];
    return !first.startsWith('>') && !/^\*\*[^*]+?(?::\*\*|\*\*\s*:)/.test(first);
  };
  for (const raw of lines) {
    const line = raw.trim();
    const separator = line === '' || line.startsWith('#') || /^([-*_])(\s*\1){2,}$/.test(line);
    if (separator) {
      if (usable()) return para.join(' ');
      para = [];
      continue;
    }
    para.push(line);
  }
  return usable() ? para.join(' ') : '';
}

export interface AdrSplit {
  /** Text between the H1 and `## In plain words` (status block, amendment notices); null when unconverted. */
  meta: string | null;
  plain: string | null;
  builders: string | null;
  description: string;
}

/**
 * Split an ADR. A converted (plain-first) ADR has exactly one `## In plain words` line followed by one
 * `## For builders` line; plain is the text between them, builders everything after. This is the same
 * line-based rule as the format gate (apps/landing/tests/regression/sprint-149-adr-format-gate.test.ts).
 * meta is the text between the H1 and the plain heading. Unconverted ADRs get meta/plain/builders null. The description is the first plain paragraph (converted) or the
 * first non-metadata paragraph (unconverted), with inline markdown stripped and capped at 200 characters.
 */
export function splitAdr(content: string): AdrSplit {
  const lines = content.split('\n').map(l => l.replace(/\r$/, ''));
  const plainAt = lines.findIndex(l => l.trim() === '## In plain words');
  const buildersAt = lines.findIndex(l => l.trim() === '## For builders');
  if (plainAt >= 0 && buildersAt > plainAt) {
    const plainLines = lines.slice(plainAt + 1, buildersAt);
    const h1At = lines.findIndex(l => /^#\s/.test(l));
    // The page renders each section as its own markdown document, so a `[text][label]` whose definition sits
    // in another section shows literal brackets. Sections are returned exactly as written; the blocking format
    // gate fails any record whose links change when rendered this way (PR #347 review, round 2).
    return {
      meta: lines.slice(h1At >= 0 && h1At < plainAt ? h1At + 1 : 0, plainAt).join('\n').trim(),
      plain: plainLines.join('\n').trim(),
      builders: lines.slice(buildersAt + 1).join('\n').trim(),
      description: truncateDescription(stripInlineMarkdown(firstParagraph(plainLines))),
    };
  }
  return {
    meta: null,
    plain: null,
    builders: null,
    description: truncateDescription(stripInlineMarkdown(firstParagraph(lines))),
  };
}

/**
 * The concepts.json index carries descriptions only: its readers need no ADR text, and the per-concept
 * JSON holds meta/plain/builders/content. Drops those text fields from an entry.
 */
export function conceptIndexEntry<T extends { meta?: unknown; plain?: unknown; builders?: unknown; content?: unknown }>(
  entry: T,
): Omit<T, 'meta' | 'plain' | 'builders' | 'content'> {
  const { meta, plain, builders, content, ...index } = entry;
  void meta; void plain; void builders; void content;
  return index;
}

/** Extract ADR status from content (Status: accepted, etc.) */
function extractAdrStatus(content: string): string {
  const match = content.match(/\*?\*?Status\*?\*?:\s*[^a-zA-Z]*(\w+)/i);
  return match ? match[1].toLowerCase() : 'unknown';
}

/** Extract API endpoints from CONTEXT.md */
function extractEndpoints(content: string): Array<{ method: string; path: string; description: string }> {
  const endpoints: Array<{ method: string; path: string; description: string }> = [];
  const regex = /###\s+(GET|POST|PUT|DELETE|PATCH)\s+(.+)/g;
  let match;
  while ((match = regex.exec(content)) !== null) {
    const method = match[1];
    const endpointPath = match[2].trim();
    // Get the line after the heading as description
    const afterIdx = content.indexOf('\n', match.index + match[0].length);
    const nextLines = content.slice(afterIdx, afterIdx + 200).trim().split('\n');
    const desc = nextLines.find(l => l.trim() && !l.startsWith('#') && !l.startsWith('```'))?.trim() || '';
    endpoints.push({ method, path: endpointPath, description: desc });
  }
  return endpoints;
}

// ─── Service Catalog ──────────────────────────────────────────────────

function generateServiceCatalog() {
  console.log('  Generating service catalog...');
  const registryPath = path.join(ROOT, 'services', 'registry.json');
  const registry = JSON.parse(readFile(registryPath) || '{}');

  const services = Object.entries(registry.services || {}).map(([name, config]: [string, any]) => ({
    name,
    port: config.port,
    status: config.status,
    criticality: config.criticality,
    owner: config.owner,
    path: config.path,
    apis: config.apis?.provides || [],
    dependencies: config.dependencies?.services || [],
    infrastructure: config.dependencies?.infrastructure || [],
    events: config.events || { publishes: [], subscribes: [] },
    healthCheck: config.health_check,
    notes: config.notes || '',
    databaseSchemas: config.database_schemas || [],
  }));

  writeJson(path.join(OUT_DIR, 'services.json'), {
    services,
    statistics: registry.statistics,
    infrastructure: registry.infrastructure,
    updated: registry.updated,
  });

  return services;
}

// ─── Individual Service Docs ──────────────────────────────────────────

function generateServiceDocs(services: Array<{ name: string; path: string }>) {
  console.log('  Generating individual service docs...');
  const serviceDocs: Array<{ name: string; hasContext: boolean }> = [];

  for (const service of services) {
    if (!service.path) continue;
    const contextPath = path.join(ROOT, service.path, 'CONTEXT.md');
    const content = readFile(contextPath);

    if (content) {
      const endpoints = extractEndpoints(content);
      writeJson(path.join(OUT_DIR, 'services', `${service.name}.json`), {
        name: service.name,
        title: extractTitle(content, service.name),
        description: extractDescription(content),
        content: rw(content, `${service.path}/CONTEXT.md`),
        endpoints,
      });
      serviceDocs.push({ name: service.name, hasContext: true });
    } else {
      serviceDocs.push({ name: service.name, hasContext: false });
    }
  }

  return serviceDocs;
}

// ─── API Reference ────────────────────────────────────────────────────

function generateApiReference(services: Array<{ name: string; path: string }>) {
  console.log('  Generating API reference...');
  const apiGroups: Array<{
    service: string;
    port: number | null;
    endpoints: Array<{ method: string; path: string; description: string }>;
  }> = [];

  const registryPath = path.join(ROOT, 'services', 'registry.json');
  const registry = JSON.parse(readFile(registryPath) || '{}');

  for (const service of services) {
    if (!service.path) continue;
    const contextPath = path.join(ROOT, service.path, 'CONTEXT.md');
    const content = readFile(contextPath);
    if (!content) continue;

    const endpoints = extractEndpoints(content);
    if (endpoints.length > 0) {
      const config = registry.services?.[service.name];
      apiGroups.push({
        service: service.name,
        port: config?.port || null,
        endpoints,
      });
    }
  }

  writeJson(path.join(OUT_DIR, 'api.json'), { groups: apiGroups });
}

// ─── Architecture ─────────────────────────────────────────────────────

function generateArchitecture() {
  console.log('  Generating architecture doc...');
  const archPath = path.join(ROOT, 'docs', 'ARCHITECTURE.md');
  const content = readFile(archPath);

  const depGraphPath = path.join(ROOT, 'services', 'dependency-graph.md');
  const depGraph = readFile(depGraphPath);

  writeJson(path.join(OUT_DIR, 'architecture.json'), {
    title: 'System Architecture',
    content: content ? rw(content, 'docs/ARCHITECTURE.md') : '# Architecture\n\nDocumentation coming soon.',
    dependencyGraph: depGraph ? rw(depGraph, 'services/dependency-graph.md') : '',
  });
}

// ─── Concepts (ADRs) ─────────────────────────────────────────────────

function generateConcepts() {
  console.log('  Generating concepts from ADRs...');
  const adrDir = ADR_DIR;
  const files = listAdrFiles();

  const concepts: Array<{
    slug: string;
    number: string;
    title: string;
    status: string;
    description: string;
    filename: string;
  }> = [];

  for (const file of files) {
    const content = readFile(path.join(adrDir, file));
    if (!content) continue;

    const numberMatch = file.match(/ADR-(\d+)/);
    const number = numberMatch ? numberMatch[1] : '000';
    const slug = file.replace('.md', '').toLowerCase();
    const title = extractTitle(content, file.replace('.md', ''));
    const status = extractAdrStatus(content);
    // The description is derived from the source text; plain/builders from one link rewrite of the whole ADR.
    const { description } = splitAdr(content);
    const rewritten = rw(content, `docs/adr/${file}`);
    const { meta, plain, builders } = splitAdr(rewritten);

    // Write individual concept file
    writeJson(path.join(OUT_DIR, 'concepts', `${slug}.json`), {
      slug,
      number,
      title,
      status,
      description,
      meta,
      plain,
      builders,
      content: rewritten,
      filename: file,
    });

    concepts.push(conceptIndexEntry({ slug, number, title, status, description, filename: file, meta, plain, builders }));
  }

  // Write concept index
  writeJson(path.join(OUT_DIR, 'concepts.json'), { concepts });
  return concepts;
}

// ─── Platform Concept Pages ───────────────────────────────────────────

interface ConceptPage {
  slug: string;
  title: string;
  description: string;
}

// Preferred reading order for the Concepts nav section
const CONCEPT_ORDER = [
  'inventories',
  'platform-overview',
  'the-village-model',
  'how-karmyq-learns',
  'ux-design-principles',
  'neighborhood-service-layer',
  'what-is-karma',
  'trust-and-karma',
  'skill-endorsements',
  'trust-score',
  'trust-paths',
  'trust-path',
  'reputation-decay',
  'why-ratings-are-private',
  'community-design',
  'community-home',
  'group-communities',
  'designed-to-forget',
  'community-and-provider-two-facets',
  'open-source-and-agpl',
  'time-boxed-exemptions',
];

function generateConceptPages(): ConceptPage[] {
  console.log('  Generating platform concept pages...');
  const conceptsDir = CONCEPTS_DIR;
  const allFiles = listConceptFiles();
  if (!fs.existsSync(conceptsDir)) return [];
  // Sort by CONCEPT_ORDER first, then alphabetically for any extras
  const files = allFiles.sort((a, b) => {
    const ai = CONCEPT_ORDER.indexOf(a.replace('.md', ''));
    const bi = CONCEPT_ORDER.indexOf(b.replace('.md', ''));
    if (ai === -1 && bi === -1) return a.localeCompare(b);
    if (ai === -1) return 1;
    if (bi === -1) return -1;
    return ai - bi;
  });
  const pages: ConceptPage[] = [];

  for (const file of files) {
    const content = readFile(path.join(conceptsDir, file));
    if (!content) continue;

    const slug = file.replace('.md', '');
    const title = extractTitle(content, slug);
    const description = extractDescription(content);

    writeJson(path.join(OUT_DIR, 'concepts', `${slug}.json`), {
      slug,
      title,
      description,
      content: rw(content, `docs/concepts/${file}`),
    });

    pages.push({ slug, title, description });
  }

  return pages;
}

// ─── User Guides ──────────────────────────────────────────────────────

interface GuidePage {
  slug: string;
  title: string;
  description: string;
}

// Ordered list controls sidebar display order
const GUIDE_ORDER = [
  'sharing-your-things-guide',
  'getting-started-guide',
  'joining-karmyq-guide',
  'dashboard-home',
  'making-requests-guide',
  'fulfilling-requests-guide',
  'managing-commitments-guide',
  'match-lifecycle',
  'finding-communities-guide',
  'admin-community-guide',
  'group-communities-guide',
  'community-trust-model-guide',
  'understanding-karma-guide',
  'trust-connections-guide',
  'using-service-providers-guide',
  'provider-mode-guide',
  'provider-dibs-guide',
  'dibs-request',
  'managing-notifications-guide',
  'understanding-trust',
  'profile-guide',
  'onboarding-guide',
  'trust-graph',
  'interaction-half-life',
  'community-fission',
  'fusion',
  'your-memory-and-relationships-guide',
  'demo-data',
];

const GUIDE_LABELS: Record<string, string> = {
  'getting-started-guide': 'Getting Started',
  'joining-karmyq-guide': 'Joining Karmyq',
  'dashboard-home': 'Your Dashboard Home',
  'making-requests-guide': 'Asking for Help',
  'fulfilling-requests-guide': 'Helping Others',
  'managing-commitments-guide': 'Managing Your Commitments',
  'finding-communities-guide': 'Finding Communities',
  'admin-community-guide': 'Running a Community',
  'group-communities-guide': 'Using Group Communities',
  'community-trust-model-guide': "Setting Your Community's Trust Model",
  'understanding-karma-guide': 'Your Karma & Reputation',
  'trust-connections-guide': 'Trust Connections in Your Feed',
  'using-service-providers-guide': 'Using the Service Provider Directory',
  'provider-mode-guide': 'Using Provider Mode',
  'provider-dibs-guide': 'Dibs: Trusted First-Ask',
  'dibs-request': 'Sending a Private Request (Dibs)',
  'match-lifecycle': 'Match Lifecycle',
  'managing-notifications-guide': 'Managing Your Notifications',
  'understanding-trust': 'Understanding Trust on Karmyq',
  'profile-guide': 'Your Profile',
  'onboarding-guide': 'Getting Started with Karmyq',
  'trust-graph': 'Understanding Your Community\'s Trust Graph',
  'interaction-half-life': 'Interaction Half-Life: How Trust Fades and Endures',
  'community-fission': 'Splitting a Community',
  'fusion': 'Community Fusion',
  'your-memory-and-relationships-guide': 'Your Memory & Relationships',
  'demo-data': 'Understanding the Demo',
};

const GUIDE_SLUGS: Record<string, string> = {
  'getting-started-guide': 'getting-started',
  'joining-karmyq-guide': 'joining-karmyq',
  'making-requests-guide': 'making-requests',
  'fulfilling-requests-guide': 'fulfilling-requests',
  'managing-commitments-guide': 'managing-commitments',
  'finding-communities-guide': 'finding-communities',
  'admin-community-guide': 'admin-community',
  'group-communities-guide': 'group-communities',
  'community-trust-model-guide': 'community-trust-model',
  'understanding-karma-guide': 'understanding-karma',
  'trust-connections-guide': 'trust-connections',
  'using-service-providers-guide': 'using-service-providers',
  'provider-mode-guide': 'provider-mode',
  'provider-dibs-guide': 'provider-dibs',
  'dibs-request': 'dibs-request',
  'match-lifecycle': 'match-lifecycle',
  'managing-notifications-guide': 'managing-notifications',
  'understanding-trust': 'understanding-trust',
  'profile-guide': 'profile-guide',
  'onboarding-guide': 'onboarding',
  'trust-graph': 'trust-graph',
  'interaction-half-life': 'interaction-half-life',
  'community-fission': 'community-fission',
  'fusion': 'fusion',
  'your-memory-and-relationships-guide': 'your-memory-and-relationships',
  'demo-data': 'demo-data',
};

function generateGuides(): GuidePage[] {
  console.log('  Generating user guides...');
  const guidesDir = path.join(ROOT, 'docs', 'guides');
  if (!fs.existsSync(guidesDir)) return [];

  const pages: GuidePage[] = [];

  for (const fileBase of GUIDE_ORDER) {
    const filePath = path.join(guidesDir, `${fileBase}.md`);
    const content = readFile(filePath);
    if (!content) continue;

    const navSlug = GUIDE_SLUGS[fileBase] || fileBase;
    const title = extractTitle(content, GUIDE_LABELS[fileBase] || fileBase);
    const description = extractDescription(content);

    writeJson(path.join(OUT_DIR, 'guides', `${navSlug}.json`), {
      slug: navSlug,
      title,
      description,
      content: rw(content, `docs/guides/${fileBase}.md`),
    });

    pages.push({ slug: navSlug, title, description });
  }

  return pages;
}

// ─── Navigation ───────────────────────────────────────────────────────

// ADR groupings for the curated Technical nav
const ADR_GROUPS: Array<{ label: string; slugs: string[] }> = [
  {
    label: '— Foundation —',
    slugs: [
      'adr-107-plain-language-decision-records',
      'adr-004-microservices-event-driven',
      'adr-010-jwt-multi-community-auth',
      'adr-102-live-membership-authorization',
      'adr-103-authenticated-listings-and-simulation-containment',
      'adr-105-platform-admin-role',
      'adr-013-monorepo-turborepo',
      'adr-065-karmyq-org-and-com-domain-roles',
      'adr-075-karmyq-org-multi-route-relaunch',
      'adr-076-founding-circle-intake',
      'adr-003-multi-tenant-rls',
      'adr-006-standardized-api-response',
      'adr-074-canonical-error-response-contract',
      'adr-007-polymorphic-request-system',
      'adr-099-inventories-and-directed-requests',
      'adr-100-skill-visibility-and-endorsements',
      'adr-101-per-consumer-event-queues',
      'adr-005-minimalist-dashboard',
      'adr-008-three-column-dashboard',
    ],
  },
  {
    label: '— Trust & Reputation —',
    slugs: [
      'adr-020-trust-first-design',
      'adr-036-private-feedback-model',
      'adr-037-multi-signal-trust-score',
      'adr-038-cross-community-trust',
      'adr-039-trust-score-decay-consistency',
      'adr-040-community-trust-score',
      'adr-044-community-trust-questionnaire',
      'adr-045-network-cohesion-score',
      'adr-046-trust-model-evolution',
      'adr-047-community-evolution-engine',
      'adr-011-reputation-decay',
      'adr-016-prestige-based-recognition',
      'adr-043-three-score-model',
      'adr-035-karma-allocation-trust-score-strategy',
      'adr-096-canonical-completed-match-standing-projection',
      'adr-054-trust-graph-architecture',
      'adr-055-trust-governance-architecture',
      'adr-056-intrinsic-trust-decay',
      'adr-057-fission-mechanism',
      'adr-058-fusion-mechanism',
      'adr-063-canonical-trust-metric-and-unified-graph',
      'adr-069-data-retention-and-forgetting',
      'adr-070-visible-decay-model',
      'adr-077-trust-path-platform-topology',
      'adr-078-community-connection-reconciliation',
      'adr-081-belonging-graph-system',
      'adr-082-reputation-disclosure-boundary',
      'adr-083-contextual-belonging-graph-rendering',
      'adr-084-context-bound-connection-visibility',
      'adr-085-invited-arrival-and-edge-lifecycle',
      'adr-086-scale-answers-one-question-per-zoom-level',
    ],
  },
  {
    label: '— Community & Scale —',
    slugs: [
      'adr-017-cohort-based-community-layers',
      'adr-018-community-splitting-mechanics',
      'adr-019-referral-chain-trust',
      'adr-021-trust-path-filtering',
      'adr-050-group-communities',
      'adr-062-community-identity-idempotent-creation',
      'adr-106-database-owned-member-count',
    ],
  },
  {
    label: '— Requests & Matching —',
    slugs: [
      'adr-022-multi-tier-feed-architecture',
      'adr-031-unified-trust-scored-feed',
      'adr-048-feed-ranking-v2',
      'adr-032-server-driven-ui-dynamic-schemas',
      'adr-034-multi-layer-trust-computation',
      'adr-041-two-layer-mutual-aid-services',
      'adr-042-provider-trust-score',
      'adr-095-authenticated-provider-directory-and-reach-gated-standing',
      'adr-051-explore-exploit-dibs',
      'adr-072-dibs-scope',
      'adr-073-provider-community-linkup',
      'adr-052-security-hardening',
      'adr-053-feed-design-philosophy',
      'adr-033-offer-fulfillment-workflow',
      'adr-066-unified-feed-model',
      'adr-067-request-type-payload-vocabulary',
      'adr-068-community-page-information-architecture',
      'adr-079-visual-design-system-v2',
    ],
  },
  {
    label: '— Infrastructure —',
    slugs: [
      'adr-108-repository-knowledge-graph',
      'adr-104-agent-process-economy',
      'adr-097-ecosystem-knowledge-registry',
      'adr-094-generalized-exemption-registries',
      'adr-092-agpl-licensing-and-manifesto-audit',
      'adr-093-federation-schema-reserved',
      'adr-091-verification-before-assertion',
      'adr-090-container-runtime-floor',
      'adr-089-ts-jest-subpath-type-resolution',
      'adr-088-test-tier-truthfulness',
      'adr-087-one-seed-path-init-sql-regeneration',
      'adr-071-service-consolidation-feed-service',
      'adr-080-geocoding-cache-policy-boundary',
      'adr-028-npm-workspace-docker-build',
      'adr-029-tdd-test-framework',
      'adr-030-community-configuration-system',
      'adr-009-ephemeral-data',
      'adr-015-observability-stack',
      'adr-049-error-visibility',
      'adr-001-natural-language-location-parsing',
      'adr-002-geocoding-cache-architecture',
      'adr-012-realtime-communication',
      'adr-014-testing-strategy',
      'adr-023-infrastructure-standardization',
      'adr-024-synthetic-user-simulation',
      'adr-027-docker-image-optimization-deferred',
      'adr-059-dependency-security-gate',
      'adr-060-code-scanning-gate',
      'adr-061-supply-chain-and-secrets-hardening',
      'adr-064-authorize-from-authenticated-identity',
      'adr-098-trusted-proxy-and-rate-limit-keys',
    ],
  },
];

function generateNav(
  services: Array<{ name: string }>,
  adrs: Array<{ slug: string; title: string; status: string }>,
  conceptPages: ConceptPage[],
  guides: GuidePage[]
) {
  console.log('  Generating navigation...');

  const adrBySlug = new Map(adrs.map(a => [a.slug, a]));

  // Build grouped ADR items
  const adrItems: Array<{ label: string; href: string; divider?: boolean }> = [
    { label: 'All ADRs', href: '/docs/concepts' },
  ];
  for (const group of ADR_GROUPS) {
    adrItems.push({ label: group.label, href: '/docs/concepts', divider: true });
    for (const slug of group.slugs) {
      const adr = adrBySlug.get(slug);
      if (adr) {
        adrItems.push({
          label: adr.title.replace(/^ADR-\d+[:\s-]+/, '').slice(0, 80),
          href: `/docs/concepts/${adr.slug}`,
        });
      }
    }
  }

  // Non-technical concept pages (split into Why Karmyq / How It Works)
  const whyKarmyq = ['platform-overview', 'the-village-model', 'neighborhood-service-layer', 'community-design', 'open-source-and-agpl', 'how-karmyq-learns'];
  const howItWorks = ['inventories', 'ux-design-principles', 'trust-and-karma', 'skill-endorsements', 'trust-score', 'reading-the-trust-graph', 'what-is-karma', 'trust-paths', 'trust-path', 'reputation-decay', 'designed-to-forget', 'why-ratings-are-private', 'unified-feed', 'community-home', 'community-and-provider-two-facets', 'community-scale', 'community-identity', 'network-cohesion', 'trust-model-evolution', 'community-evolution', 'fractal-feed', 'community-discovery', 'provider-mode', 'trust-questions', 'governance', 'observability', 'time-boxed-exemptions'];

  const nav = {
    sections: [
      {
        title: 'Why Karmyq',
        items: whyKarmyq
          .map(slug => conceptPages.find(p => p.slug === slug))
          .filter(Boolean)
          .map(p => ({ label: p!.title, href: `/docs/concepts/${p!.slug}` })),
      },
      {
        title: 'How It Works',
        items: howItWorks
          .map(slug => conceptPages.find(p => p.slug === slug))
          .filter(Boolean)
          .map(p => ({ label: p!.title, href: `/docs/concepts/${p!.slug}` })),
      },
      {
        title: 'User Guides',
        items: guides.map(g => ({
          label: GUIDE_LABELS[Object.keys(GUIDE_SLUGS).find(k => GUIDE_SLUGS[k] === g.slug) || ''] || g.title,
          href: `/docs/guides/${g.slug}`,
        })),
      },
      {
        title: 'Architecture Decisions',
        items: adrItems,
      },
      {
        title: 'API Reference',
        items: [
          { label: 'All Endpoints', href: '/docs/api' },
        ],
      },
      {
        title: 'Services',
        items: [
          { label: 'All Services', href: '/docs/services' },
          ...services.map(s => ({
            label: s.name.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase()).replace(' Service', ''),
            href: `/docs/services/${s.name}`,
          })),
        ],
      },
    ],
  };

  writeJson(path.join(OUT_DIR, 'nav.json'), nav);
}

// ─── Main ─────────────────────────────────────────────────────────────

function generateBuildStamp(adrCount: number) {
  let commitSha = 'unknown';
  let commitDate = new Date().toISOString();
  try {
    commitSha = execSync('git rev-parse --short HEAD', { cwd: ROOT }).toString().trim();
    commitDate = execSync('git log -1 --format=%cI', { cwd: ROOT }).toString().trim();
  } catch {
    // git not available (e.g. fresh checkout without git)
  }
  writeJson(path.join(OUT_DIR, 'build.json'), {
    commitSha,
    commitDate,
    adrCount,
    generatedAt: new Date().toISOString(),
  });
}

function main() {
  console.log('Generating documentation data...\n');

  // Clean output directory
  if (fs.existsSync(OUT_DIR)) {
    fs.rmSync(OUT_DIR, { recursive: true });
  }
  ensureDir(OUT_DIR);

  // Generate all docs
  const services = generateServiceCatalog();
  const serviceDocs = generateServiceDocs(services);
  generateApiReference(services);
  generateArchitecture();
  const adrs = generateConcepts();
  const conceptPages = generateConceptPages();
  const guides = generateGuides();
  generateNav(services, adrs, conceptPages, guides);
  generateBuildStamp(adrs.length);

  // Summary
  console.log('\nDoc generation complete:');
  console.log(`  Services: ${services.length}`);
  console.log(`  Service docs: ${serviceDocs.filter(s => s.hasContext).length} with CONTEXT.md`);
  console.log(`  ADRs: ${adrs.length}`);
  console.log(`  Concept pages: ${conceptPages.length}`);
  console.log(`  User guides: ${guides.length}`);
  console.log(`  Output: ${OUT_DIR}\n`);
}

if (require.main === module) main();
