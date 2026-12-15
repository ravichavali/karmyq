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
const adrNav = require('./lib/adr-nav');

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

const docLinks = require('./lib/doc-links');
const docRoutes = require('./lib/doc-routes');
// The one ADR status vocabulary and normalizer (Sprint 154). Plain JS with no top-level YAML dependency, so this stays a
// pure-helper import; the vocabulary is read from docs/ontology.yaml inside generateConcepts, never at module load.
const adrStatus = require('../tests/knowledge-graph/adr-status');

const { GUIDE_ORDER, GUIDE_SLUGS } = docRoutes as { GUIDE_ORDER: string[]; GUIDE_SLUGS: Record<string, string> };

/**
 * Rewrite repo-relative markdown link targets (written for GitHub) into landing-site routes, or GitHub
 * blob URLs for anything the site does not publish. Only link targets change; code is never touched.
 * Pure: no I/O. `sourceRepoPath` is the repo-relative POSIX path of the file the markdown came from.
 * Implemented in scripts/lib/doc-links.js (Sprint 151 H5), so the knowledge graph needs no TypeScript.
 */
export const rewriteDocLinks: (markdown: string, sourceRepoPath: string, routes: DocRoutes) => string =
  docLinks.rewriteDocLinks;

const ADR_DIR = path.join(ROOT, 'docs', 'adr');
const CONCEPTS_DIR = path.join(ROOT, 'docs', 'concepts');

/** Decision-record files (`ADR-*.md`), sorted: the one rule generateConcepts and buildDocRoutes share. */
function listAdrFiles(rootDir = ROOT): string[] {
  return selectAdrFiles(rootDir);
}

/** Platform concept pages (`docs/concepts/*.md`), unsorted: shared by generateConceptPages and buildDocRoutes. */
function listConceptFiles(rootDir = ROOT): string[] {
  return docRoutes.listConceptFiles(rootDir);
}

/**
 * Build the routes the generator publishes, from the same sources and rules the generators use. With `paths` (the
 * tracked file list), only tracked files count (Sprint 151 H3); the generator passes none and reads disk.
 * Implemented in scripts/lib/doc-routes.js (Sprint 151 H5).
 */
export function buildDocRoutes(rootDir = ROOT, options: { paths?: string[] } = {}): DocRoutes {
  return docRoutes.buildDocRoutes(rootDir, options);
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

/** The shared normalizer's result for one ADR (`normalizeAdrStatus`). */
export interface NormalizedAdrStatus {
  base: string;
  detail: string | null;
  raw: string;
  partial: boolean;
  successors: string[];
}

/** The ADR's status, read once from its navigation-stripped text; the page and the index entry both derive from it. */
export function readNormalizedStatus(raw: string, statuses: string[]): NormalizedAdrStatus {
  const content = adrNav.stripAdrNavLines(raw) as string;
  return adrStatus.normalizeAdrStatus(adrStatus.readAdrHeaderStatus(content).raw, statuses) as NormalizedAdrStatus;
}

/**
 * One ADR's published page. Sprint 151 B5 (ADR-109): the two navigation lines under the H1 are removed before
 * anything else is read, so no published field shows them and every other byte matches the earlier output.
 * `rewrite` is the link rewrite (injectable for tests).
 */
export function buildAdrPage(
  raw: string,
  file: string,
  rewrite: (markdown: string, sourceRepoPath: string) => string = rw,
  statuses: string[] = adrStatus.ADR_LIFECYCLE,
  normalized: NormalizedAdrStatus = readNormalizedStatus(raw, statuses),
) {
  const content = adrNav.stripAdrNavLines(raw) as string;
  const numberMatch = file.match(/ADR-(\d+)/);
  const number = numberMatch ? numberMatch[1] : '000';
  const slug = file.replace('.md', '').toLowerCase();
  const title = extractTitle(content, file.replace('.md', ''));
  const status = normalized.base;
  // The description is derived from the source text; plain/builders from one link rewrite of the whole ADR.
  const { description } = splitAdr(content);
  const rewritten = rewrite(content, `docs/adr/${file}`);
  const { meta, plain, builders } = splitAdr(rewritten);
  return { slug, number, title, status, description, meta, plain, builders, content: rewritten, filename: file };
}

/**
 * The index-only status taxonomy of one ADR (Sprint 154), derived from the status already read for its page: the
 * normalizer's detail and partial qualifier, and each successor the shared rule resolves (`resolveSuccessors`: exactly
 * one ADR file, not the ADR itself). Per-ADR page JSON never carries these fields.
 */
export function adrIndexStatusFields(
  normalized: NormalizedAdrStatus,
  file: string,
  filesByNumber: Map<number, Array<{ slug: string; title: string }>>,
) {
  const fileCounts = new Map<number, number>([...filesByNumber].map(([number, group]) => [number, group.length]));
  const resolved = adrStatus.resolveSuccessors(normalized.successors, adrStatus.adrFileNumber(file), fileCounts) as string[];
  const statusSuccessors = resolved.map((number) => {
    const target = (filesByNumber.get(Number(number)) as Array<{ slug: string; title: string }>)[0];
    return { number, slug: target.slug, title: target.title };
  });
  return { statusDetail: normalized.detail ?? null, statusPartial: normalized.partial, statusSuccessors };
}

function generateConcepts() {
  console.log('  Generating concepts from ADRs...');
  const adrDir = ADR_DIR;
  const files = listAdrFiles();
  const statuses = adrStatus.adrStatusVocabulary(fs.readFileSync(path.join(ROOT, 'docs', 'ontology.yaml'), 'utf8')) as string[];
  // Throws before any output when the ADR index legend and the vocabulary disagree: a broken legend fails the build.
  const statusLegend = adrStatus.adrStatusLegend(fs.readFileSync(path.join(adrDir, 'README.md'), 'utf8'), statuses) as Array<{ status: string; label: string; meaning: string }>;

  const concepts: Array<{
    slug: string;
    number: string;
    title: string;
    status: string;
    description: string;
    filename: string;
    statusDetail: string | null;
    statusPartial: boolean;
    statusSuccessors: Array<{ number: string; slug: string; title: string }>;
  }> = [];
  const pages: Array<{ page: ReturnType<typeof buildAdrPage>; normalized: NormalizedAdrStatus; file: string }> = [];
  const byNumber = new Map<number, Array<{ slug: string; title: string }>>();

  for (const file of files) {
    const raw = readFile(path.join(adrDir, file));
    if (!raw) continue;
    const normalized = readNormalizedStatus(raw, statuses);
    const page = buildAdrPage(raw, file, rw, statuses, normalized);
    writeJson(path.join(OUT_DIR, 'concepts', `${page.slug}.json`), page);
    pages.push({ page, normalized, file });
    const number = adrStatus.adrFileNumber(file) as number | null;
    if (number !== null) byNumber.set(number, [...(byNumber.get(number) || []), { slug: page.slug, title: page.title }]);
  }

  for (const { page, normalized, file } of pages) {
    const { slug, number, title, status, description, meta, plain, builders } = page;
    const entry = conceptIndexEntry({ slug, number, title, status, description, filename: file, meta, plain, builders });
    concepts.push({ ...entry, ...adrIndexStatusFields(normalized, file, byNumber) });
  }

  // Write concept index
  writeJson(path.join(OUT_DIR, 'concepts.json'), { statusLegend, concepts });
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

// GUIDE_ORDER (sidebar display order) and GUIDE_SLUGS live in scripts/lib/doc-routes.js (Sprint 151 H5).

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
/**
 * The ADR menu, derived from each ADR's `**Nav group**:` and `**Nav order**:` lines and `docs/adr/nav-groups.json`
 * (Sprint 151 B5, ADR-109): groups in that file's order, ADRs by nav order. It replaces the hand-kept list of slugs
 * and reproduces it exactly. Invalid navigation stops generation, naming the first problem.
 */
export function deriveAdrGroups(rootDir = ROOT): Array<{ key: string; label: string; slugs: string[] }> {
  const groupsPath = path.join(rootDir, ...adrNav.NAV_GROUPS_PATH.split('/'));
  const groupsText = readFile(groupsPath);
  if (groupsText === null) throw new Error(`${adrNav.NAV_GROUPS_PATH} is missing`);
  const { groups, problems } = adrNav.parseNavGroups(groupsText);
  if (!groups) {
    const [first] = problems;
    throw new Error(`${adrNav.NAV_GROUPS_PATH} is invalid: ${first.code} (${first.type}) ${first.field ?? ''}`.trim());
  }
  const adrs = listAdrFiles(rootDir).map(file => ({
    path: `docs/adr/${file}`,
    slug: file.replace('.md', '').toLowerCase(),
    text: readFile(path.join(rootDir, 'docs', 'adr', file)) ?? '',
  }));
  return adrNav.deriveAdrNavigation(groups, adrs);
}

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
  for (const group of deriveAdrGroups()) {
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
