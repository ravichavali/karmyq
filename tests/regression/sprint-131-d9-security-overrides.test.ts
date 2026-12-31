/**
 * Sprint 131 D9: security overrides published while the ioredis splice was in flight.
 * The live npm audit gate detects new advisories; these checks preserve the explicit
 * patched pins and the engine.io ws override across later lock edits. Sprint 134 PR X
 * raised the undici floor and added the @expo/cli zod pin; the Sprint 134 security
 * follow-up raised the node-forge, ip-address and fast-uri floors (Sprint 140 raised node-forge again). Sprint 134 BUG-074's PR
 * pinned decode-uri-component 0.5.1 (GHSA-qr28-fpjm-wq7f, high). Sprint 135 raised the minimatch
 * floor to 11.0.1 (GHSA-g3hv-75wg-m249) and added a glob 14.0.2 floor (GHSA-3g3m-2fjr-6pw4), with
 * one exempt subtree, babel-plugin-module-resolver on glob 9 + minimatch 10. Sprint 136 removed that
 * plugin, so no copy of either is exempt any more (see below). Sprint 147 Task 0 (advisories published
 * 2026-11-28 to 2026-12-01) moved engine.io to 6.6.13, every ws copy to its line's patched release, minimatch
 * to 11.0.10 and cross-spawn to 7.1.2 (ADR-059, Sprint 147 amendment). Its second commit raised glob to
 * ^14.0.6 (bounded to the 14 line), node-forge to 1.4.4 and terser to 5.51.4. Sprint 157 PR A moved every
 * semver copy to its line's patched release (6.3.2, 7.8.6) by lock nodes alone. Sprint 160 PR A added the scoped
 * simple-plist -> plist 6.0.1 override and the parse5 8.1.1 copies (ADR-059, Sprint 160 amendment).
 */
import semver from 'semver';
import { read } from './helpers/workspaces';

const pkg = JSON.parse(read('package.json'));
const lock = JSON.parse(read('package-lock.json'));

/** An override is either a version string or a nested object whose own version is under ".". */
const ownVersion = (override: string | Record<string, string>): string =>
  typeof override === 'string' ? override : override['.'];

/** Every copy in the lock as [path, version], not just the hoisted one: a nested vulnerable copy would otherwise pass. */
const lockedCopies = (name: string): [string, string][] =>
  Object.entries(lock.packages as Record<string, { version: string }>)
    .filter(([path]) => path.endsWith(`node_modules/${name}`))
    .map(([path, node]) => [path, node.version]);

describe('D9 security override pins', () => {
  it.each([
    ['brace-expansion', '5.0.12'],
    // GHSA-v775-f652-7rv6 (high): engine.io < 6.6.12; GHSA-c8pq-854x-25q2 (high, repository advisory): < 6.6.13.
    ['engine.io', '6.6.13'],
    ['undici', '7.30.1'],
    // 0.5.1 is the only patched release and is ESM-only: query-string@7 (expo-router) require()s it and gets
    // { default } instead of a function. Accepted until the mobile sprint; see docs/IDEAS.md 2026-10-29.
    ['decode-uri-component', '0.5.1'],
    // Sprint 134 pinned @expo/cli's zod because 57.0.32 declared a runtime zod ^3 (GHSA-mrhx-c7xc-m3w5). At 57.0.35
    // (Sprint 146's lock) zod is only an @expo/cli devDependency, so this exact pin is inert. The maintainer kept it as a
    // guard (ADR-059). This case holds the pin at or above the patched version and the lock's single zod copy at it.
    ['zod', '4.6.6', ['@expo/cli', 'zod']],
    // Sprint 160 PR A: GHSA-rwwr-mcmf-whxp (high) is patched only in plist 5.0.1 and 6.0.0+, and simple-plist 1.3.1
    // (under expo's xcode) still declares ^3.0.5, so a scoped override puts 6.0.1 under it (ADR-059, Sprint 160).
    ['plist', '6.0.1', ['simple-plist', 'plist']],
  ])('%s stays on a patched version in the manifest and lock', (name, floor, overridePath = [name]) => {
    const override = ownVersion(overridePath.reduce((o, key) => o[key], pkg.overrides));
    expect(semver.gte(override, floor)).toBe(true);
    expect(lockedCopies(name)).toEqual([[`node_modules/${name}`, override]]);
  });

  // A ">=" override lets npm resolve anything at or above it, so both the floor and every locked copy must be
  // patched. The audit gate blocks only high and critical, so it would not catch a moderate (ip-address,
  // fast-uri) sliding back. Sprint 140 raised node-forge to 1.4.3, the first release patching GHSA-j8rw-jp99-435v,
  // GHSA-6cv4-p8m7-4r25, GHSA-w4xr-hqv8-ch44 (moderate) and GHSA-6889-vf6x-f3g5 (low), Dependabot #181-#184.
  // Sprint 147 raised minimatch to 11.0.10: GHSA-cf2h-pxjq-68xw (high, fixed in 11.0.7), GHSA-c859-jr93-m5j4 and
  // GHSA-hqmv-qgp3-jx75 (moderate, fixed in 11.0.8) and GHSA-3924-r96c-gp9w (low, fixed in 11.0.10).
  // It also raised node-forge to 1.4.4 (GHSA-w73w-hhm4-q25p, low) and glob to 14.0.6 (GHSA-qxr8-q827-836c, moderate;
  // repository GHSA-c6wh-w8c3-cv3g, low). Sprint 161 PR A raised node-forge to 1.5.0: GHSA-9qhm-wq3j-j774 and
  // GHSA-q5xr-2c22-5qfr (high) and five lower advisories, all fixed in 1.5.0 (ADR-059, Sprint 161 amendment).
  // js-yaml joined on 2026-12-30: GHSA-2xrw-5p2q-h55j (high), 4.x < 4.3.3 (ADR-059, Sprint 163 amendment).
  it.each([
    ['node-forge', '1.5.0'],
    ['ip-address', '10.7.4'],
    ['fast-uri', '4.2.3'],
    ['glob', '14.0.6'],
    ['minimatch', '11.0.10'],
    ['js-yaml', '4.3.3'],
  ])('%s floor override and every locked copy stay on a patched version', (name, patched) => {
    // A renamed key (say, a "<name>@<x" selector) must fail here, not as a TypeError from semver.
    expect(pkg.overrides).toHaveProperty([name]);
    expect(semver.gte(semver.minVersion(ownVersion(pkg.overrides[name]))!, patched)).toBe(true);
    const copies = lockedCopies(name);
    expect(copies).not.toEqual([]);
    expect(copies.filter(([, version]) => semver.lt(version, patched))).toEqual([]);
  });

  // Sprint 135 held one subtree back: babel-plugin-module-resolver 5.0.3 called glob 9's CommonJS `default` export,
  // and glob 9 needed minimatch 10, so a scoped override kept it on glob 9 + minimatch 10.2.5. Sprint 136 removed the
  // plugin: Metro resolves the mobile `@/` aliases from tsconfig paths, and jest through moduleNameMapper. glob and
  // minimatch now sit in the group above, with no exempt copy, and the hold-back must not come back.
  it('the module-resolver hold-back is gone: no scoped override, and no lock node under the plugin', () => {
    expect(pkg.overrides).not.toHaveProperty(['babel-plugin-module-resolver']);
    expect(Object.keys(lock.packages).filter((path) => path.includes('babel-plugin-module-resolver'))).toEqual([]);
  });

  // engine.io-client and socket.io-adapter declare ws ~8.20.1, below the patched 8.23.4, so each carries an exact scoped
  // ws pin (engine.io 6.6.13 declares ^8.23.0, and keeps its pin alongside its own version). The pins must be patched
  // and must name the hoisted copy they resolve to.
  it.each(['engine.io', 'engine.io-client', 'socket.io-adapter'])(
    'pins %s to the patched hoisted ws copy (GHSA-8862-65x6-997w)',
    (parent) => {
      const pin = pkg.overrides[parent].ws;
      expect(semver.gte(pin, '8.23.4')).toBe(true);
      expect(lock.packages['node_modules/ws'].version).toBe(pin);
    },
  );

  // Packages fixed by moving lock nodes alone: every dependent's declared range already admits the patched release,
  // so there is no override to hold them. Each advisory patches several release lines, so every copy (nested,
  // extraneous or hoisted) must be on a listed line and at or above that line's first patched version. A copy on an
  // unlisted line fails until someone checks the advisories for it.
  it.each([
    // GHSA-ghv9-86vm-4v8m (critical): 7.x < 7.1.0, 6.x < 6.0.7; GHSA-w3gc-668g-rf8f (high, repository advisory):
    // 7.x < 7.1.1, 6.x < 6.0.8, nothing below 6 patched. The lock carries 7.1.2, which also fixes a 7.1.0 regression.
    ['cross-spawn', { 6: '6.0.8', 7: '7.1.1' }],
    // GHSA-37g9-w4hg-h9qr (high): < 5.2.8, 6.x < 6.2.7, 7.x < 7.5.14, 8.x < 8.23.0. GHSA-rx28-c24h-x234 and
    // GHSA-w7p6-25gg-jppr: 7.x < 7.5.15, 8.x < 8.23.2. GHSA-8862-65x6-997w and GHSA-25qv-j4h4-x525: 7.x < 7.5.16,
    // 8.x < 8.23.4. The last four name no 5.x or 6.x release, and the lock holds none.
    ['ws', { 5: '5.2.8', 6: '6.2.7', 7: '7.5.16', 8: '8.23.4' }],
    // GHSA-6jpm-p5cq-9q44 (moderate): < 4.8.2, 5.x < 5.51.3.
    ['terser', { 4: '4.8.2', 5: '5.51.3' }],
    // Dependabot #195/#196 (moderate): nine 6.x copies nested under ^6.3.1 parents; the hoisted copy is 7.x.
    ['semver', { 6: '6.3.2', 7: '7.8.6' }],
    // GHSA-wp8c-jm64-5g84 (high): 7.0.0-8.1.0, patched only in 8.1.1. Sprint 160 PR A moved apps/frontend to jsdom 27
    // (parse5 ^8) through tests/jsdom-environment.js; a 7.x copy coming back (say, jest-environment-jsdom) fails here.
    ['parse5', { 8: '8.1.1' }],
  ] as [string, Record<number, string>][])('every locked %s copy is on a patched release of its line', (name, patchedByMajor) => {
    const copies = lockedCopies(name);
    expect(copies).not.toEqual([]);
    const unpatched = copies.filter(([, version]) => {
      const patched = patchedByMajor[semver.major(version)];
      return patched === undefined || semver.lt(version, patched);
    });
    expect(unpatched).toEqual([]);
  });
});
