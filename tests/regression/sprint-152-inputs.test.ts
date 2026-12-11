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

  test('product files and resolution config are scanner inputs; link files and event sources are not', () => {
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
