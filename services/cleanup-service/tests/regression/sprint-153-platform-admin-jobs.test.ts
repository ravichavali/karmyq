/**
 * Sprint 153 (D7): running cleanup jobs by hand needs a live platform admin, not an admin of any one
 * community. index.ts starts the server at import, so the middleware's decision is checked through the
 * helper it calls plus a source check that the middleware uses it.
 */
import * as fs from 'fs';
import * as path from 'path';
import { isLivePlatformAdmin } from '../../src/middleware/platformAdmin';

describe('isLivePlatformAdmin (Sprint 153, D7)', () => {
  it('reads auth.platform_admins for the caller', async () => {
    const query = jest.fn().mockResolvedValue({ rows: [{ '?column?': 1 }] });
    await expect(isLivePlatformAdmin(query, 'user-1')).resolves.toBe(true);
    expect(query).toHaveBeenCalledTimes(1);
    expect(query.mock.calls[0][0]).toMatch(/FROM auth\.platform_admins WHERE user_id = \$1/);
    expect(query.mock.calls[0][1]).toEqual(['user-1']);
  });

  it('refuses a caller with no platform admin row, whatever their community roles', async () => {
    const query = jest.fn().mockResolvedValue({ rows: [] });
    await expect(isLivePlatformAdmin(query, 'community-admin')).resolves.toBe(false);
  });

  it('refuses a missing user id without querying', async () => {
    const query = jest.fn();
    await expect(isLivePlatformAdmin(query, undefined)).resolves.toBe(false);
    await expect(isLivePlatformAdmin(query, '')).resolves.toBe(false);
    expect(query).not.toHaveBeenCalled();
  });
});

describe('cleanup admin middleware source (Sprint 153, D7)', () => {
  const src = fs.readFileSync(path.join(__dirname, '../../src/index.ts'), 'utf8');
  const start = src.indexOf('const adminAuthMiddleware');
  const body = src.slice(start, src.indexOf('\n};', start));

  it('gates on the live platform admin check', () => {
    expect(start).toBeGreaterThan(-1);
    expect(body).toMatch(/isLivePlatformAdmin\(/);
  });

  it('no longer accepts an admin of any community', () => {
    expect(body).not.toMatch(/communities\.members/);
  });
});
