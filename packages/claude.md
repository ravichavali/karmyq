# Packages Directory

Two workspaces:

- **`packages/shared`** (`@karmyq/shared`), consumed by 9 services, the frontend, the mobile app and the gateway.
- **`packages/emergency-gateway`** (`@karmyq/emergency-gateway`, private, Sprint 158, ADR-114): the local one-radio
  gateway for community emergency radio mode. Not deployed; its setup and forwarding release gates are `false`. It is
  in the pinned CI type-check, Jest and licence rosters. Since Sprint 159 it shows its saved backend enrollment to a
  member link, which must ask for it before hello (`get_gateway_enrollment`), and refuses to start on Windows. Details in its `README.md`.

Technical detail lives in [`shared/CONTEXT.md`](shared/CONTEXT.md) — **update it in the same PR as
any export change** (the docs feedback loop checks this).

---

## ⚠️ The dual-root layout — read this first

`packages/shared/tsconfig.json` sets `"rootDir": "."` with `"include": ["**/*"]`, so `dist/`
mirrors *both* source roots:

| Source | Compiles to | Subpath example |
|---|---|---|
| `middleware/`, `types/`, `utils/`, `constants/`, `events/` (package root) | `dist/middleware/…` | `@karmyq/shared/middleware/auth` |
| `src/matching/`, `src/schemas/`, `src/trust/`, `src/projections/` | `dist/src/matching/…` ⚠️ note the extra `src` | `@karmyq/shared/matching` |

Newer modules landed under `src/`, older ones sit at the package root, and **neither moved**. That
is why `package.json` `exports` contains both `./dist/middleware/auth.js` and
`./dist/src/matching/index.js`. When adding a module, match the neighbours you're sitting next to
and let the export path absorb the difference — don't relocate existing files to tidy this up.

## ⚠️ Every subpath must be declared three times

A new subpath import needs **all three** or it breaks somewhere:

1. `exports["./your/path"]` → `{ types: "./dist/…d.ts", default: "./dist/…js" }` — runtime resolution.
2. `typesVersions["*"]["your/path"]` → **the `.ts` SOURCE path**, not `dist`. `ts-jest` forces
   `node10` module resolution, which ignores `exports` entirely and consults `typesVersions`;
   pointing it at `dist` breaks type resolution in tests.
3. Consumers need `"moduleResolution": "node16"` (or `nodenext`) to see `exports` at all.

Root `tests/jest.config.js` additionally maps `@karmyq/shared` to TypeScript **source** via
`moduleNameMapper`, so tests run without building `dist/` first. If a new subpath fails to resolve
in a test, add it to that map — don't build `dist/` to paper over it.

**Every workspace that imports `@karmyq/shared` must declare it** in its own `package.json`
(all 10 currently do, at `*`). Hoisting is npm's optimization, not a contract.

---

## What's actually exported

```typescript
// Barrel — types, constants/config, all middleware, logger, response, createPublisher,
// classifyDecayTier, reputationDisclosure, relationshipContext, completedExchange
import { ApiResponse, createPublisher } from '@karmyq/shared'

// Subpaths (the full list is package.json "exports")
import { authMiddleware } from '@karmyq/shared/middleware/auth'
import { createRateLimiter } from '@karmyq/shared/middleware/rateLimit'
import { createLogger } from '@karmyq/shared/utils/logger'
import { classifyDecayTier } from '@karmyq/shared/trust/decayTier'
```

**There is no `@karmyq/shared/utils` barrel** — only `./utils/logger` and `./utils/response`.
Likewise no `./api` subpath: `api/` (`client.ts`, `mobile-storage.ts`, `web-storage.ts`) is not in
the exports map, not re-exported by `index.ts`, and has no importers. Treat it as dormant.

### `middleware/` — the real names

| Module | Exports |
|---|---|
| `auth.ts` | `authMiddleware`, `optionalAuthMiddleware`, `verifyTokenWithRotation`, `isDemoReadOnlySession`, types `JWTPayload` / `AuthenticatedRequest` |
| `tenant.ts` | `tenantMiddleware`, `optionalTenantMiddleware`, `adminOnlyMiddleware` |
| `dbContext.ts` | `dbContextMiddleware`, `setDbContext`, `clearDbContext`, `getCurrentUserId`, `getCurrentCommunityId` |
| `rateLimit.ts` | `createRateLimiter`, `rateLimiters`, `globalRateLimiter`, `RateLimitPresets` |
| `validate.ts` | `validate`, `validateMultiple`, `commonValidators`, `paginationSchema`, `communityParamsSchema`, `userParamsSchema` |
| `bodyDefaults.ts` | `normalizeRequestBody` |

**The JWT payload field is `communities`, not `communityMemberships`.** And a JWT claim is a
login-time snapshot — anything gating visibility or writes must re-derive membership from a live
lookup, not from the claim.

---

## Commands

```bash
cd packages/shared
npm run build        # tsc -> dist/ (mirrors both roots; services need this before their own build)
npm run type-check   # tsc --noEmit
npm test             # jest — specs in src/**/__tests__/
```

Turbo builds `@karmyq/shared` first for any workspace that declares it. A stale `dist/` is a
classic false-green: it can hide a real break locally that CI then catches.

## Adding shared code

1. Create the module (root-level or `src/`, matching its neighbours).
2. Re-export from `index.ts` if it belongs in the barrel.
3. Add `exports` **and** `typesVersions` entries for any new subpath (see above).
4. `npm run build`, then update [`shared/CONTEXT.md`](shared/CONTEXT.md) in the same PR.

## Event routing (`events/routes.ts`, ADR-101)

Every event is routed in one of three ways:
- to its ONE consumer's queue, `karmyq-events-<consumer>` (today only `notification`);
- to a dedicated transport (`match_completed`, `directed_request_created`, `skill_endorsement_changed`);
- nowhere, if nothing consumes it: unconsumed events are not enqueued.

**Never attach two services' workers to one Bull queue.** Bull fails a job whose name the taking
worker never registered (BUG-060). `tests/regression/sprint-133-pr-q-event-routes.test.ts` gates
this and holds the `services/registry.json` events to the source.

Publish through `import { publishEvent } from '../events/publisher'` or `.publishEvent` on a const
`createPublisher(…)` result. The gate fails any other route to a `publishEvent` (namespace import, `require`, a
barrel re-export, an alias, destructuring or passing it as a value) as `unresolved publishEvent …`, because the
scanner could not see the event name it publishes.

The gate also fails any Bull queue its scanner cannot follow (`UNCLASSIFIED_QUEUE_SITE … escape`). Keep a
queue in a non-exported local and call `.add`/`.process` on it directly. Aliasing it, passing it as an
argument, exporting it or storing it in an object hides its operations; use `startConsumerQueue` or
`publishEvent` instead. Other members (`on`, `getJob`, …) must be on the reviewed lists in
`tests/knowledge-graph/events.js`; `addBulk` and computed access such as `job.queue['add']` are refused.
The scanner resolves names by lexical binding. A shadowing parameter is not the queue, a `let` is not a
constant, and a queue variable may only be assigned a construction or `null`. In a file that imports Bull,
`.add`/`.process` on anything but a queue needs a provable receiver: a local `const s = new Set()` or an ES
`#private` field. `this` and public class fields never qualify, because `call` can rebind them.
Only syntax (parentheses, `as`, `satisfies`, `!`) is seen through, never a call: a value from any function,
however it is spelled, is unknown. Built-ins are shared by the whole process: once any scanned file rewrites one,
or swaps a prototype (`__proto__`, `setPrototypeOf`), no file keeps these proofs, literals (`[]`, `{}`, `'x'`) included.
