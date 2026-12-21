import { readFileSync } from 'fs';
import { join } from 'path';

// Sprint 158 Task 2: the gateway workspace is private, declares the same terms as the root manifest and keeps red work out of npm test.
const pkg = JSON.parse(readFileSync(join(__dirname, '../../package.json'), 'utf8'));
const root = JSON.parse(readFileSync(join(__dirname, '../../../../package.json'), 'utf8'));

describe('emergency gateway workspace', () => {
  it('is private, matches the root manifest terms and has no start script', () => {
    expect(pkg.private).toBe(true);
    expect(pkg.license).toBe(root.license);
    expect(Object.keys(pkg.scripts)).not.toEqual(expect.arrayContaining(['start']));
  });

  it('runs unit and regression in test, and TDD only on its own', () => {
    expect(pkg.scripts.test).toBe('npm run test:unit && npm run test:regression');
    expect(pkg.scripts['test:tdd']).toMatch(/tests\/tdd/);
    expect(pkg.scripts.test).not.toMatch(/tdd/);
  });
});
