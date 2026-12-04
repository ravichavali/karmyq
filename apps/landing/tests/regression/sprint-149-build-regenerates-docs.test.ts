/**
 * Sprint 149 / BUG-054: the landing build must regenerate its own docs.
 *
 * `.npmrc` sets ignore-scripts=true (ADR-061), which silently skips every pre or post npm script,
 * locally and in CI. A `prebuild` therefore never ran, and the site shipped stale docs. The build
 * script must call `generate-docs` itself, and must never reach for `npx` (it would download tsx
 * on every deploy instead of failing closed).
 */
import * as fs from 'fs';
import * as path from 'path';

const pkg = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', '..', 'package.json'), 'utf8'),
) as { scripts: Record<string, string> };

describe('landing build regenerates docs (BUG-054)', () => {
  it('build runs generate-docs itself, first', () => {
    expect(pkg.scripts.build.startsWith('npm run generate-docs && ')).toBe(true);
  });

  it('generate-docs does not use npx (fail closed, never download)', () => {
    expect(pkg.scripts['generate-docs']).toBeDefined();
    expect(pkg.scripts['generate-docs']).not.toMatch(/\bnpx\b/);
  });

  it('no build step uses npx', () => {
    expect(pkg.scripts.build).not.toMatch(/\bnpx\b/);
  });

  it('has no pre or post lifecycle script (ignore-scripts=true skips them)', () => {
    const lifecycle = Object.keys(pkg.scripts).filter((k) => /^(pre|post)/.test(k));
    expect(lifecycle).toEqual([]);
  });
});
