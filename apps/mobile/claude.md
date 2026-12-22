# Mobile Application

React Native + Expo, iOS and Android.

```
app/               Expo Router screens (file-based)
├── _layout.tsx    root layout
├── index.tsx
├── (auth)/        login.tsx, register.tsx, _layout.tsx
├── (tabs)/        feed, communities, requests, messages, profile
├── community/     [id].tsx
└── requests/      [id].tsx
components/        InlineChat.tsx, QuickCreate.tsx
config/  hooks/  utils/  assets/
services/          api.ts (base client), notifications.ts
store/             auth.ts — the single Zustand store
features/emergency-drill/  test-only Android drill (Sprint 157, ADR-113); never imported from app/
features/emergency-radio/  real emergency radio mode (Sprint 158, ADR-114), shipped with its gates false
modules/karmyq-device-keys/ in-repo Expo module: P-256 keys in Keystore / Secure Enclave
app/emergency/     emergency radio settings and admin screens
index.js           package `main`: loads the drill only when __DEV__ and EXPO_PUBLIC_KARMYQ_DRILL=1, else expo-router/entry
tests/
```

## Tech stack

Expo SDK 57 · React Native 0.86.3 · React 19.2.3 · Expo Router · **Zustand 5** · axios ·
`@expo/vector-icons` · `react-native-maps` · `react-native-reanimated` · `expo-secure-store` ·
`expo-notifications` · `expo-camera` / `-location` / `-image-picker`.

**There is no React Native Paper** and no Redux — an older version of this file claimed both. UI is
hand-rolled with `@expo/vector-icons`; state is the one Zustand store in `store/auth.ts`.

## Recent changes

- **Sprint 160 (v11.133.2): `plist` 6 under Expo's native tooling.** A root override puts `plist` 6.0.1 (ESM-only)
  under `xcode` → `simple-plist`, which loads it with `require()`. That needs Node's `require(esm)` (Node 20.19 or
  22.12+; the repo requires 24), so build native projects with the repo's Node. On an older Node, `expo prebuild`
  fails to load `xcode`. Remove the override once `simple-plist` or `xcode` declares a patched `plist`
  ([ADR-059](../../docs/adr/ADR-059-dependency-security-gate.md), Sprint 160 amendment).
- **Sprint 159: gateway approval before member hello.** `GatewayRadioTransport.open` requires `prepared` and
  `stillCurrent`. It checks the gateway's backend enrollment (`verifyGatewayEnrollment`) and re-runs the screen's
  freshness check after that check, after signing (so no hello goes out once stale) and after welcome (so a
  transport that went stale while the welcome was pending is closed, not handed back). A stale attempt throws
  `StaleRadioAttempt`, which the screen ignores. Shared phone gateway fixtures live in `tests/helpers/emergencyGateway.ts`.
- **Sprint 158 (2026-12-20, v11.133.0): community emergency radio mode, switched off**
  ([ADR-114](../../docs/adr/ADR-114-community-emergency-radio-mode.md); [member guide](../../docs/guides/emergency-radio.md)).
  `features/emergency-radio/` ships in release builds with `EMERGENCY_TRANSMIT_RELEASE_GATE` and
  `EMERGENCY_ADMIN_SETUP_RELEASE_GATE` false. Keep `react-native-ble-manager` required only inside
  `createRnBleAdapter` and `react-native-tcp-socket` only inside `rnTcpSocketFactory`: importing the Bluetooth
  library creates its native module, and `start()` creates the iOS manager, which can prompt.
  `tests/regression/sprint-158-release-isolation.test.ts` enforces that, keeps Node and WebCrypto globals out, checks
  Android and iOS release bundles (drill out, radio code in) and compiles them with hermesc. The Meshtastic codec file
  is duplicated byte for byte in `packages/emergency-gateway/src/`; a test compares them. Jest transforms `@noble`,
  `@meshtastic` and `@bufbuild` (ES modules only). Native builds, Bluetooth and radio runs were not done in the cloud.
- **Sprint 157 PR B (2026-12-18): Android emergency drill, test-only** ([ADR-113](../../docs/adr/ADR-113-android-emergency-drill-release-exclusion.md);
  [guide](../../docs/guides/android-emergency-drill.md)). `main` is now `./index.js`. Metro folds `__DEV__` to false in a
  release transform before collecting dependencies, so the drill `require` is dropped from release bundles even with the
  flag set. Keep it a plain `require` inside that one `if`, and never import the drill from `app/`.
  `tests/regression/emergency-drill-release.test.ts` builds a real `export:embed --dev false` bundle and checks its
  source map lists no drill file and its text has no marker, with positive controls. Drill records use `expo-secure-store` (no new dependency) and are saved
  before any receipt. Native APK inspection and two-emulator acceptance were not run in the cloud container.
- **Sprint 146 (2026-11-25, v11.119.0; Expo drift #329): nine SDK-managed pins move one or more patches to the live
  SDK 57 map** (captured 2026-11-24: Expo 57.0.34, Router 57.0.32). The lock moves 31 hoisted nodes, spliced in place:
  the nine plus 22 that their published manifests require, headed by `@expo/cli` 57.0.35. The `apps/mobile` workspace
  node is mirrored, with 0 nodes added or removed. **The closure probe must apply root `overrides`.** `@expo/fingerprint@0.20.17` declares
  `minimatch ^10.2.6`, but the `>=11.0.1` override resolves it to the hoisted 11.0.3, so there is no move and no nest. A
  nested 10.x copy would fail `sprint-131-d9-security-overrides`. Proof: the drift gate is clean (only the two registered
  jest divergences), strict `npx -y npm@11.19.0 ci` passes, and `npm ls --all --package-lock-only` root problems are
  unchanged (9). Two notes still hold at the new versions. BUG-041 stands, because expo-router 57.0.32 keeps
  `query-string ^7.1.3`. `@expo/cli` 57.0.35 still defaults `isTsconfigPathsEnabled` on (`instantiateMetro.js:295`).
  One requirement changed: `@expo/cli` 57.0.35 lists `zod` only as a devDependency, so the root
  `"@expo/cli": { "zod": "4.6.6" }` override is inert. The maintainer kept it as a guard (ADR-059, Sprint 146 note).
  **The S134 `edgesOut` note also depends on where `npm ls` runs.** After an uppercase-`C:\` install,
  `npm ls --all` still crashed from a lowercase `c:\` cwd and completed from `C:\`. Run both commands from `C:\`.
- **Sprint 136 (2026-11-03): `babel-plugin-module-resolver` is gone** (Dependabot #180/#179: its nested glob 9.3.5 and
  minimatch 10.2.5). The `@/` aliases now resolve through **Metro's tsconfig paths** (`@expo/cli` 57.0.32
  `instantiateMetro.js:291`, `isTsconfigPathsEnabled` defaults on; `tsconfig.json` `@/*` → `./*`), and in jest through
  `jest.config.js` `moduleNameMapper`, which is **built from the same tsconfig `paths`**, longest prefix first, so
  `@/shared/*` reaches `packages/shared` under tsc, Metro and jest alike. Add an alias in `tsconfig.json` only. Proven by
  `tests/regression/sprint-136-alias-resolution.test.ts`. `babel.config.js` is presets only. Do not set
  `experiments.tsconfigPaths: false` in `app.json`: the export then fails on the first `@/` import (the negative control
  run for this change). The Android export's module set was identical before and after (1,406 modules). Lock: 16 dev
  nodes removed, plus the scoped root override. Also **`expo-notifications` 57.0.24** (Expo drift #316; one-node splice).
  Mobile `tsc --noEmit` is green and gated by CI's **Lint & Type Check** (`ci.yml:75`); `tests/types/` holds
  compile-time fixtures it runs (BUG-086: `updateRequest` no longer offers `status`).
- **Sprint 134 BUG-074 PR (2026-10-29): `decode-uri-component` is overridden to 0.5.1 at the root** (GHSA-qr28-fpjm-wq7f,
  high). 0.5.1 is ESM-only. `query-string@7.1.3`, which expo-router 57.0.29 uses, `require()`s it, so `parse()` throws
  `decodeComponent is not a function` and **expo-router URL decoding is broken**. The maintainer accepted this until mobile's
  own sprint (`docs/IDEAS.md` 2026-10-29; BUG-041). Do not ship the app before that sprint fixes the `query-string@7` path.
- **Sprint 134 PR E (#279):** nine SDK-managed packages move one patch to the live SDK 57 map
  (re-derived 2026-10-21: Expo 57.0.31, Router 57.0.29), with twenty hoisted nodes their
  manifests require: `expo@57.0.31`'s ten moved direct ranges (`@expo/cli` 57.0.32, `-config`,
  `-config-plugins`, `-fingerprint`, `-local-build-cache-provider`, `-metro-config`,
  `babel-preset-expo`, `expo-asset`, `expo-modules-autolinking`/`-core`) and ten of their own
  transitives (`xcode` 3 → 4 is a major move: `@expo/config-plugins@57.0.11` declares `^4.0.0`,
  and it drops `uuid`). Spliced in place: the Windows re-resolve also dropped fifteen nested
  nodes whose requirers still need them (e.g. `@expo/cli/node_modules/ms@2.1.3`; hoisted `ms` is
  2.0.0), so a scratch lock is never copied wholesale. `SDK_PINNED` unchanged; jest divergences
  untouched; `npm ls --all` errors identical to HEAD. Run `npm ci` from a `C:\` (uppercase)
  cwd on Windows: a lowercase `c:\` cwd writes workspace junctions that crash `npm ls`
  (`reading 'edgesOut'`). Run `npm ls` itself from `C:\` too (Sprint 146, above).
- **Sprint 131 #268:** six `expo-*` packages move one patch to the live SDK 57 map (Expo
  57.0.25, Router 57.0.23), with seven hoisted transitives their manifests require (`@expo/cli`,
  `babel-preset-expo`, `expo-modules-core`/`-jsi`, `@expo/ui`, `expo-glass-effect`,
  `@expo/router-server`). `SDK_PINNED` is unchanged: it shadows only non-expo pins, even though
  the drift issue's template says to update it. Registered jest divergences untouched.
  `npm ls --all` exits 1 with four errors that predate this change (verified against HEAD), so
  judge a lock splice by "no new errors", not by that exit code.
- **Sprint 129 PR B:** twelve `expo-*` packages move one patch to match the live SDK 57 map
  (issue #234: Expo 57.0.22, Router 57.0.21). `SDK_PINNED` is unchanged because it shadows only
  non-expo pins, none of which drifted. `jest` → `^30.5.1` updates the registered divergence's
  `declared` range in `security/expo-divergences.json`, same divergence, not widened.
  `decode-uri-component` (via `expo-router` → `query-string@7`) stays at 0.2.2: the patched 0.5.0
  is ESM-only and breaks `query-string@7`'s `require()`. The alert is dismissed and tracked as
  **BUG-041**, so do not add an override for it.
- **Sprint 128 PR B:** align 14 declarations to the live SDK map, with a release-time refresh to
  Expo 57.0.21 and Router 57.0.20; React Native remains 0.86.3. Transitive Metro moves to
  0.84.5 via `@expo/metro` 56.0.2. The manifest/lockfile carry exact selections; run
  `node scripts/expo-divergences.js` from the repository root for fresh evidence. Dependabot
  version-update ignores are checked against the SDK inventory; Jest divergences retain ADR-094
  review policy. Verification results belong in the PR/handoff, not a claim inferred from pins.
  Metro 0.84.5 removes its image-size dependency; the unreferenced image-size/queue lock entries
  and their audit exemptions are removed in the same PR.
  The final Expo refresh also updates its required CLI, module-core/JSI, Babel preset, UI and
  glass-effect dependencies. These follow the published Expo manifests, not independent upgrades.

- **Sprint 122 PR 6:** Zustand 4.5.7 → 5.0.14. The sole store already used the supported named
  `create` export and touches neither the removed default-export shim nor the
  `createWithEqualityFn`/custom-equality selector APIs, so no store-code migration was required.

## Development

**Prerequisites**

- Node `^22.13.0 || ^24.3.0 || >=25.0.0` — i.e. 22.13+, 24.3+, or anything from 25 on (CI runs
  24.x). Node 20, 21, 23, and 22.x/24.x below those patch floors are excluded.
- **Use `npx expo <command>`** — the global `expo-cli` package is deprecated and must not be installed.
- iOS needs Xcode (Mac only); Android needs Android Studio + an emulator.

```bash
cd apps/mobile
npm install
npx expo start      # 'i' iOS · 'a' Android · scan QR for Expo Go
npm run type-check  # tsc --noEmit
npm run lint
npm test            # jest
npm run test:e2e    # maestro test .maestro/flows/
```

## ⚠️ The API host is HARDCODED, not read from `.env`

`config/api.ts` currently sets `const API_HOST = "192.168.0.163"` — a specific LAN IP. The
`EXPO_PUBLIC_API_HOST` path is commented out pending a Metro bundler env-var issue (ROADMAP
Backlog #25). **On a fresh machine nothing reaches the backend until you edit that constant.**

So: the env var to care about is `EXPO_PUBLIC_API_HOST` (a *host*, not a URL) — and it is inert
today. `API_CONFIG` derives one URL per service from that host: auth 3001, community 3002, request
3003, reputation 3004, notification 3005, messaging 3006. The intended fallback, once restored, is
`10.0.2.2` on Android emulators and `localhost` elsewhere.

## API pattern (`services/api.ts`)

A `createClient(baseURL)` factory — one axios client per service, not a single instance:

```typescript
import axios, { AxiosInstance } from 'axios'
import { storage } from '@/utils/storage'
import { API_CONFIG } from '@/config/api'

const createClient = (baseURL: string): AxiosInstance => {
  const client = axios.create({ baseURL, headers: { 'Content-Type': 'application/json' } })
  client.interceptors.request.use(async (config) => {
    const token = await storage.getItem('token')
    if (token) config.headers.Authorization = `Bearer ${token}`
    return config
  })
  return client
}
```

**Tokens go through `utils/storage.ts`, never `AsyncStorage`** (which isn't a dependency). That
wrapper is `expo-secure-store` on native and `localStorage` on web.

The JWT payload field is **`communities`**, not `communityMemberships`, and claims are login-time
snapshots — the server re-derives membership on every authorization decision.

## Upgrade gotcha

Expo's SDK→package version map is **non-monotonic**: a newer SDK can pin an *older* patch of a
bundled package. Always resolve versions against `npx expo install --check` / the live SDK map
rather than assuming newer is correct, and verify against `node_modules` — not a changelog.
