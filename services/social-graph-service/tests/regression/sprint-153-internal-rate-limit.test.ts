import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * Sprint 153 code review: every /internal/ call comes from request-service, so an IP-keyed limiter in front of
 * these routes would put the whole platform in one bucket and paths would vanish for everyone under load.
 * The internal mounts must come before the global (IP) limiter, check the secret first, and (for the viewer
 * routes) rate-limit only after internalViewer has set the viewer as the key.
 */
const source = readFileSync(join(__dirname, '../../src/index.ts'), 'utf8');
const globalAt = source.indexOf('app.use(globalRateLimiter)');
const internalMounts = source.split('\n').filter(line => line.startsWith("app.use('/internal/"));

describe('internal routes are not behind an IP-keyed limiter (Sprint 153)', () => {
  it('has the three internal mounts', () => {
    expect(internalMounts.map(line => line.match(/'(\/internal\/[^']+)'/)?.[1]).sort()).toEqual([
      '/internal/paths',
      '/internal/relationship-context',
      '/internal/trust-card',
    ]);
  });

  it('mounts each one before the global limiter', () => {
    expect(globalAt).toBeGreaterThan(-1);
    for (const line of internalMounts) expect(source.indexOf(line)).toBeLessThan(globalAt);
  });

  it('checks the secret (and the viewer) before any limiter', () => {
    for (const line of internalMounts) {
      const limiter = line.indexOf('rateLimiters.');
      expect(line.indexOf('internalAuth')).toBeGreaterThan(-1);
      expect(line.indexOf('internalAuth')).toBeLessThan(limiter === -1 ? Infinity : limiter);
      if (line.includes('internalViewer')) expect(line.indexOf('internalViewer')).toBeLessThan(limiter);
    }
  });
});
