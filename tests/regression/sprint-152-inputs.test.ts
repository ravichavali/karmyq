// Sprint 152 PR B, spec B1a (Codex R1-2, R2-2, R2-3, R2-6): the graph's input discovery reaches ADR link files, the demo
// link file, product source files for the symbol scanner and the resolution config. Routing them into readers and the
// scanner is tested in Task B4 (sprint-152-inputs routing block and sprint-152-symbols).
const { isScannerInput, listSources } = require('../knowledge-graph/io') as {
  isScannerInput(path: string): boolean;
  listSources(rootDir: string, tracked: string[]): string[];
};

const INCLUDED = [
  'docs/adr/ADR-001-request-parser.realizes.json',
  'docs/demo/curated-stories.demonstrates.json',
  'apps/frontend/src/lib/requestParser.ts',
  'apps/frontend/src/components/Card.tsx',
  'apps/landing/src/app/page.tsx',
  'apps/landing/src/lib/util.js',
  'services/request-service/src/routes/requests.ts',
  'services/request-service/src/ui/widget.tsx',
  'packages/shared/index.ts',
  'packages/shared/utils/logger.ts',
  'packages/shared/src/schemas/ui/index.ts',
  'apps/mobile/app/(tabs)/index.tsx',
  'apps/mobile/components/Button.tsx',
  'apps/mobile/config/env.ts',
  'apps/mobile/hooks/useAuth.ts',
  'apps/mobile/services/api.ts',
  'apps/mobile/store/auth.ts',
  'apps/mobile/utils/format.jsx',
  'apps/frontend/tsconfig.json',
  'apps/landing/tsconfig.json',
  'apps/mobile/tsconfig.json',
  'packages/shared/package.json',
];

const EXCLUDED = [
  'apps/frontend/src/lib/__tests__/requestParser.ts',
  'apps/frontend/src/lib/requestParser.test.ts',
  'apps/frontend/src/lib/requestParser.spec.tsx',
  'apps/landing/src/tests/helper.ts',
  'packages/shared/node_modules/x/index.js',
  'packages/shared/dist/index.js',
  'apps/frontend/test-parser.js',
  'apps/frontend/next.config.js',
  'apps/mobile/babel.config.js',
  'apps/mobile/metro.config.js',
  'apps/mobile/tests/login.test.ts',
  'apps/mobile/app.json',
  'apps/frontend/tests/tsconfig.json',
  'apps/frontend/package.json',
  'packages/shared/tsconfig.json',
  'docs/adr/nested/ADR-001-x.realizes.json',
  'docs/ADR-001-x.realizes.json',
  'docs/demo/other.demonstrates.json',
  'scripts/lib/realizes.js',
  'apps/frontend/src/styles/site.css',
];

describe('Sprint 152 B1a input discovery', () => {
  test('listSources returns link files, product files, app tsconfigs and the shared manifest', () => {
    expect(listSources('.', [...INCLUDED, ...EXCLUDED])).toEqual([...INCLUDED].sort());
  });

  test('an untracked link file is never listed: discovery reads only the tracked list', () => {
    expect(listSources('.', ['docs/ontology.yaml'])).toEqual(['docs/ontology.yaml']);
  });

  test('product files that are not event sources, and resolution config, are scanner inputs; link files and event sources are not', () => {
    expect(isScannerInput('apps/frontend/src/lib/requestParser.ts')).toBe(true);
    expect(isScannerInput('apps/mobile/app/index.tsx')).toBe(true);
    expect(isScannerInput('apps/frontend/tsconfig.json')).toBe(true);
    expect(isScannerInput('packages/shared/package.json')).toBe(true);
    expect(isScannerInput('packages/shared/utils/logger.ts')).toBe(true);
    // A service source file is already an event source (a graph source), so it stays one.
    expect(isScannerInput('services/request-service/src/routes/requests.ts')).toBe(false);
    expect(isScannerInput('packages/shared/events/routes.ts')).toBe(false);
    expect(isScannerInput('docs/adr/ADR-001-x.realizes.json')).toBe(false);
    expect(isScannerInput('docs/demo/curated-stories.demonstrates.json')).toBe(false);
  });

  test('the live tree lists ADR-001\'s parser file and the mobile app sources', () => {
    const live = listSources('.', require('../../scripts/lib/tracked-files').trackedAt(require('path').resolve(__dirname, '../..')));
    expect(live).toContain('apps/frontend/src/lib/requestParser.ts');
    expect(live).toContain('apps/frontend/tsconfig.json');
    expect(live).toContain('packages/shared/package.json');
    expect(live.some((p: string) => p.startsWith('apps/mobile/app/'))).toBe(true);
    expect(live).not.toContain('apps/frontend/test-parser.js');
    expect(live.some((p: string) => /(^|\/)(tests|__tests__)\//.test(p) || /\.(test|spec)\./.test(p))).toBe(false);
  });
});

// Task B4 routing (moved from B2, Codex R2-6; AC3b): in a scratch repository, tracked link files reach the link reader,
// tracked product files and resolution config reach the symbol scanner, and neither kind becomes a node.
describe('Sprint 152 B4 input routing', () => {
  /* eslint-disable @typescript-eslint/no-var-requires */
  const { buildGraph, collectInputs } = require('../knowledge-graph/build');
  const { kgFixture, put, stage } = require('./helpers/kg-cli');
  const { scratchDirs } = require('./helpers/workspaces');
  /* eslint-enable @typescript-eslint/no-var-requires */
  const scratch = scratchDirs();
  afterAll(() => scratch.cleanup());

  const PARSER = 'apps/frontend/src/lib/requestParser.ts';
  const PAGE = 'apps/frontend/src/app/page.tsx';
  const TSCONFIG = 'apps/frontend/tsconfig.json';
  const LINK = 'docs/adr/ADR-001-request-parser.realizes.json';

  function fixture({ stagePage = true, stageConfig = true } = {}): string {
    const root = kgFixture(scratch.make);
    const files: Record<string, string> = {
      'docs/adr/ADR-001-request-parser.md': '# ADR-001: Request parser\n\n**Status**: Accepted\n',
      [LINK]: JSON.stringify({
        paths: ['apps/frontend/src/lib/'], symbols: [{ path: PARSER, name: 'parseRequestDescription' }],
        owner: 'ravichavali', checked: '2026-12-11', review_by: '2027-06-11',
      }, null, 2),
      [PARSER]: 'export function parseRequestDescription(text: string) { return text; }\n',
      [PAGE]: "import { parseRequestDescription } from '@/lib/requestParser';\nexport default parseRequestDescription;\n",
      [TSCONFIG]: JSON.stringify({ compilerOptions: { paths: { '@/*': ['./src/*'] } } }),
    };
    for (const [path, body] of Object.entries(files)) put(root, path, body);
    stage(root, ...Object.keys(files).filter(path => (stagePage || path !== PAGE) && (stageConfig || path !== TSCONFIG)));
    return root;
  }
  const unreferenced = (root: string) => buildGraph(collectInputs(root)).diagnostics
    .filter((item: { code: string }) => item.code === 'ADR_SYMBOL_UNREFERENCED').length;

  test('a staged importer and the staged app tsconfig reach the scanner: no warning', () => {
    expect(unreferenced(fixture())).toBe(0);
  });

  test('an untracked importer is never read', () => {
    expect(unreferenced(fixture({ stagePage: false }))).toBe(1);
  });

  test('an untracked tsconfig is never read, so the @/ alias does not resolve', () => {
    expect(unreferenced(fixture({ stageConfig: false }))).toBe(1);
  });

  test('scanner inputs are not graph sources or nodes; the link file is a graph source', () => {
    const inputs = collectInputs(fixture());
    expect(inputs.paths).toContain(LINK);
    expect(inputs.paths).not.toContain(PARSER);
    expect(inputs.scannerPaths).toEqual([TSCONFIG, PAGE, PARSER].sort());
    const graph = buildGraph(inputs);
    expect(graph.nodes.some((node: { evidence: { path: string }[] }) => node.evidence.some(item => [PARSER, PAGE, TSCONFIG].includes(item.path))))
      .toBe(false);
  });

  // Sprint 152 PR B code review: one unreadable scanner input never stops the graph; it leaves a coverage note and
  // can only add warnings. The comment in the next test still holds for graph sources.
  test('a tracked importer deleted in the working tree is skipped with a note, and the warning shows', () => {
    const root = fixture();
    require('fs').rmSync(require('path').join(root, PAGE));
    const inputs = collectInputs(root);
    expect(inputs.symbolScan.notes).toContainEqual({ path: PAGE, kind: 'unreadable-source' });
    expect(buildGraph(inputs).diagnostics.filter((item: { code: string }) => item.code === 'ADR_SYMBOL_UNREFERENCED')).toHaveLength(1);
  });

  // Codex PR B round 3: a service `.ts` file is also an event source, a graph source, so it stays a required input.
  test('a tracked service event source deleted in the working tree still exits 1', () => {
    const fs = require('fs');
    const path = require('path');
    const root = fixture();
    const SERVICE = 'services/request-service/src/index.ts';
    put(root, SERVICE, 'export const ready = true;\n');
    stage(root, SERVICE);
    expect(collectInputs(root).paths).toContain(SERVICE);
    fs.rmSync(path.join(root, SERVICE));
    expect(() => collectInputs(root)).toThrow(expect.objectContaining({ code: 'SOURCE_READ_ERROR' }));
  });

  test('a deleted declaring file reads as ADR_SYMBOL_MISSING', () => {
    const fs = require('fs');
    const path = require('path');
    const root = fixture();
    fs.rmSync(path.join(root, PARSER));
    expect(buildGraph(collectInputs(root)).diagnostics.map((item: { code: string }) => item.code)).toContain('ADR_SYMBOL_MISSING');
  });

  // readSource resolves the whole path, so linking the page's directory reaches the same containment check as linking the
  // file, and a junction needs no Windows symlink privilege: this runs on every host (tests/claude.md).
  test('a link out of the repository is skipped with a note', () => {
    const fs = require('fs');
    const path = require('path');
    const linked = fixture();
    const outside = scratch.make('kg-outside-');
    fs.writeFileSync(path.join(outside, 'page.tsx'), 'export default 1;\n');
    const appDir = path.join(linked, path.dirname(PAGE));
    fs.rmSync(appDir, { recursive: true });
    fs.symlinkSync(outside, appDir, 'junction');
    // Readable through the link, and readSource rejects it as unsafe rather than unreadable: the note below records the
    // containment check, not a missing file or a failed realpath (both would be SOURCE_READ_ERROR).
    expect(fs.readFileSync(path.join(linked, PAGE), 'utf8')).toBe('export default 1;\n');
    const { readSource } = require('../knowledge-graph/io');
    expect(() => readSource(linked, PAGE)).toThrow(expect.objectContaining({ code: 'UNSAFE_SOURCE_PATH' }));
    expect(collectInputs(linked).symbolScan.notes).toContainEqual({ path: PAGE, kind: 'unreadable-source' });
  });

  // Codex PR B round 2: TypeScript's parser recovers from syntax errors, so the scan rejects any file or config with a
  // parse diagnostic, notes it, and counts nothing from it. Each case has a valid control that shows no warning.
  describe('a file or config with a syntax error is skipped with an unparsed-source note', () => {
    const { scanSymbols } = require('../knowledge-graph/symbols');
    const DECL = 'apps/frontend/src/lib/requestParser.ts';
    const USER = 'apps/frontend/src/lib/use.ts';
    const CONFIG = 'apps/frontend/tsconfig.json';
    const SHARED_MANIFEST = 'packages/shared/package.json';
    const symbol = { adr: 'ADR-001', path: DECL, name: 'parseRequestDescription', evidence: { path: LINK, line: 1 } };
    const declared = { path: DECL, text: 'export function parseRequestDescription() {}\n' };
    const scan = (productFiles: { path: string; text: string }[], configFiles: { path: string; text: string }[] = []) => {
      const result = scanSymbols({ symbols: [symbol], productFiles, configFiles, tracked: [...productFiles, ...configFiles].map(f => f.path) });
      return { codes: result.diagnostics.map((item: { code: string }) => item.code), notes: result.notes };
    };
    const unparsed = (filePath: string) => ({ path: filePath, kind: 'unparsed-source' });

    test('an importer', () => {
      const good = scan([declared, { path: USER, text: "import { parseRequestDescription } from './requestParser';\nparseRequestDescription();\n" }]);
      expect(good).toEqual({ codes: [], notes: [] });
      const bad = scan([declared, { path: USER, text: "import { parseRequestDescription } from './requestParser';\nconst = ;\n" }]);
      expect(bad.notes).toContainEqual(unparsed(USER));
      expect(bad.codes).toEqual(['ADR_SYMBOL_UNREFERENCED']);
    });

    test('the declaring file', () => {
      const bad = scan([{ path: DECL, text: 'export function parseRequestDescription( {}\n' },
        { path: USER, text: "import { parseRequestDescription } from './requestParser';\n" }]);
      expect(bad.notes).toContainEqual(unparsed(DECL));
      expect(bad.codes).toEqual(['ADR_SYMBOL_MISSING']);
    });

    test("an app's tsconfig", () => {
      const viaAlias = { path: USER, text: "import { parseRequestDescription } from '@/lib/requestParser';\n" };
      const good = scan([declared, viaAlias], [{ path: CONFIG, text: '{ "compilerOptions": { "baseUrl": ".", "paths": { "@/*": ["src/*"] } } }\n' }]);
      expect(good).toEqual({ codes: [], notes: [] });
      const bad = scan([declared, viaAlias], [{ path: CONFIG, text: '{ "compilerOptions": { "baseUrl": ".", "paths": ' }]);
      expect(bad.notes).toContainEqual(unparsed(CONFIG));
      expect(bad.codes).toEqual(['ADR_SYMBOL_UNREFERENCED']);
    });

    test.each([['malformed JSON', '{ "main": '], ['a non-object', 'null']])('the shared manifest: %s', (_label, text) => {
      const result = scan([declared], [{ path: SHARED_MANIFEST, text }]);
      expect(result.notes).toContainEqual(unparsed(SHARED_MANIFEST));
    });
  });

  test('a tree with no symbols reads no scanner input', () => {
    const root = fixture();
    put(root, LINK, JSON.stringify({ paths: ['apps/frontend/src/lib/'], owner: 'o', checked: '2026-12-11', review_by: '2027-06-11' }));
    stage(root, LINK);
    // A tracked product file missing from disk would fail the build if it were read.
    require('fs').rmSync(require('path').join(root, PARSER));
    expect(collectInputs(root).symbolScan.stats).toEqual({ files: 0, ms: 0 });
  });
});

// Codex PR B round 2, Step 5e: every record of the knowledge graph's exit-1 rule names the one exception, an input
// read only by the symbol scan, so no agent reads "unsafe paths exit 1" and expects a scanner skip to fail the build.
describe('the records of the exit-1 rule name the scanner-input exception', () => {
  const fs = require('fs');
  const path = require('path');
  const repo = path.resolve(__dirname, '..', '..');
  test.each([
    ['docs/adr/ADR-108-repository-knowledge-graph.md', 'or an unsafe read exits 1'],
    ['docs/guides/testing-guide.md', 'or a path was unsafe.'],
    ['tests/claude.md', 'unsafe paths exit 1'],
    ['scripts/claude.md', 'input/inventory/path failures exit 1'],
  ])('%s', (file, rule) => {
    const text: string = fs.readFileSync(path.join(repo, file), 'utf8').replace(/\s+/g, ' ');
    const index = text.indexOf(rule);
    expect(index).toBeGreaterThanOrEqual(0);
    // The exception follows the rule within the same few sentences, and keeps event sources required (Codex round 3).
    expect(text.slice(index, index + 400)).toMatch(/symbol scan/);
    expect(text.slice(index, index + 500)).toMatch(/event source/);
  });
  test('ADR-110 decision 3 states the exception the others point to', () => {
    const text: string = fs.readFileSync(path.join(repo, 'docs/adr/ADR-110-adr-and-demo-links-to-code.md'), 'utf8');
    const decision = text.split('\n').find((line: string) => line.startsWith('3. **Symbol checks.**')) || '';
    expect(decision).toContain('not required inputs');
    expect(decision).toContain('`unparsed-source`');
    expect(decision).toContain('also an event source, a graph source, so it stays required');
  });
  test('the guide and the spec keep event sources required beside the scanner-only skip', () => {
    for (const file of ['docs/guides/testing-guide.md', 'docs/superpowers/specs/2026-12-11-sprint-152-knowledge-graph-c-design.md']) {
      const text: string = fs.readFileSync(path.join(repo, file), 'utf8').replace(/\s+/g, ' ');
      const index = text.search(/is skipped with an? (?:`unreadable-source` or `unparsed-source` )?coverage note and counts nothing/);
      expect(index).toBeGreaterThanOrEqual(0);
      expect(text.slice(Math.max(0, index - 400), index + 400)).toMatch(/event source/);
    }
  });
});
