/**
 * Sprint 153: root Jest must resolve every @karmyq/shared subpath the package exports.
 *
 * The root regression and integration suites map `@karmyq/shared/*` to source, not through the package's
 * `exports`. A subpath whose name differs from its file (`privacy/person-fields` → `src/privacy/personFields.ts`)
 * needs its own mapper entry where a catch-all entry would otherwise send it to a file that does not exist, or every
 * integration suite that loads a service importing it fails to run, in CI only. This gate reads the package's export
 * list and checks that each subpath a mapper entry matches lands on a file that exists, in both configs.
 */
import { existsSync, readFileSync } from 'fs';
import { join, resolve } from 'path';

const root = resolve(__dirname, '..');
const pkg = JSON.parse(readFileSync(join(root, '../packages/shared/package.json'), 'utf8'));
const subpaths = Object.keys(pkg.exports as Record<string, unknown>)
  .filter((key) => key !== '.')
  .map((key) => `@karmyq/shared/${key.replace(/^\.\//, '')}`);

function resolves(configFile: string, moduleName: string): boolean {
  const mapper = require(join(root, configFile)).moduleNameMapper as Record<string, string | string[]>;
  for (const [pattern, target] of Object.entries(mapper)) {
    const match = new RegExp(pattern).exec(moduleName);
    if (!match) continue;
    const candidates = (Array.isArray(target) ? target : [target]).map((candidate) =>
      candidate.replace(/<rootDir>/g, root).replace(/\$(\d)/g, (_all, n) => match[Number(n)] ?? ''));
    return candidates.some((candidate) => existsSync(candidate));
  }
  return true; // no entry matches: Node resolves it through the package's own exports
}

describe('Sprint 153: root Jest resolves every exported @karmyq/shared subpath', () => {
  it('reads a non-empty export list', () => {
    expect(subpaths).toContain('@karmyq/shared/privacy/person-fields');
  });

  it.each(['jest.config.js', 'jest.integration.config.js'])('%s sends each matched subpath to a file that exists', (config) => {
    expect(subpaths.filter((name) => !resolves(config, name))).toEqual([]);
  });
});
