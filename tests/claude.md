# Tests Directory

Root-level test workspace. **Read this before adding or moving any test.**

Per-workspace suites also exist (`services/*/tests/`, `apps/*/tests/`, `packages/shared/src/__tests__/`)
and follow the same tier rules. `npm test` at the repo root is `turbo run test` across all of them.

---

## Test tiers ([ADR-029](../docs/adr/ADR-029-tdd-test-framework.md)) — this is the contract

| Tier | Blocks push? | Needs what |
|---|---|---|
| `unit/` | **YES** | nothing |
| `regression/` | **YES** | nothing |
| `tdd/` | no — reports only | nothing |
| `integration/` | blocks *if* a DB is reachable | Postgres |
| `destructive/` | CI step only; never in routine runs | disposable Compose Postgres, via `npm run test:destructive` |
| `performance/` | no | **running services** (3001/3002) |
| `e2e/` | no | running app; separate npm project |
| `load/` | no | running app; `load-test.ts` |

(File counts deliberately omitted — a hardcoded count in prose is drift waiting to happen.
`ls tests/<tier>/*.test.ts | wc -l` is the answer.)

**`tdd/` is the WIP tier and it auto-promotes — but NOT in this directory.**
`scripts/promote-tdd-tests.js` runs as root `posttest` and moves passing `tests/tdd/*` files into
`regression/`, but it only walks **`services/*` and `apps/*`** (`SERVICES_DIR`, `APPS_DIR`). A test
left in **root `tests/tdd/`** therefore never blocks a push *and* never gets promoted — it runs and
reports, forever. ⚠️ **If a test is meant to enforce something, put it straight in
`tests/regression/`.** A rule "enforced" by a root-`tdd/` test is not enforced.

**New sprint tests start in the CHANGED workspace's `tests/tdd/`** (e.g.
`services/request-service/tests/tdd/`), not in this directory. Put a test here only when it spans
workspaces or asserts a repo-wide invariant (see `regression/doc-context-drift-gate.test.ts`).

---

## Commands

```bash
cd tests

npm test                 # test:unit && test:regression — the blocking pair
npm run test:unit
npm run test:regression
npm run test:tdd         # WIP tier; never blocks
npm run test:integration # jest.integration.config.js — needs Postgres

# One file, straight through Jest (no Turbo cache):
npx jest regression/doc-context-drift-gate.test.ts
```

**Jest 30 renamed the flag to `--testPathPatterns` (plural).** The tier scripts use it; the old
singular form is gone. And never pass a bare positional pattern to select a tier — Jest treats it
as a substring match against the full path, so `jest unit` also matches
`services/community-service/...` because "comm**unit**y" contains "unit". Use the tier scripts.

### Repository knowledge graph implementation

`tests/knowledge-graph/` owns the graph parser and builder because this workspace already declares `typescript`
and `yaml`. Root `scripts/kg-build.js` registers the root-declared `tsx/cjs/api` loader in process, requires the
main-guarded `cli.js`, and unregisters after synchronous completion. Root scripts must not import those parsers
through hoisting. `events.js` is also the single scanner used by the blocking Sprint 133 registry-event gate;
the graph projects its facts rather than making a second comparison.

The three root suites are `regression/sprint-150-kg-graph.test.ts`, `sprint-150-kg-sources.test.ts` and
`sprint-150-kg-cli.test.ts`. They are repo-wide invariants, so they start directly in `regression/`. The CLI
suite copies the minimal trusted tool modules into disposable Git repositories. It stages fixture inputs
because the indexed inventory is authoritative; it never imports service/demo modules, runs gotcha commands,
or needs a database, Docker, Redis or network. External fixture logs live outside those repositories so the
real clean-tree checks still apply.

Run `npm run kg -- check` for a non-writing check and `npm run kg -- build` for the fixed ignored graph artifact.
Semantic warnings exit 0, except that an ADR header with no status or an unknown one (`ADR_STATUS_HEADER_MISSING`, `ADR_STATUS_UNKNOWN`) exits 1 on `check` only (Sprint 154, ADR-108 decision 5); malformed/unreadable required input, failed Git inventory and unsafe paths exit 1;
unsupported arguments exit 2. A product file read only by the symbol scan (not a service event source), or resolution
config, is not required input: unreadable, unsafe or unparseable, it is skipped with a coverage note (ADR-110
decision 3). New source
files must be staged before real-repository checks. A passing check can still report incomplete families and
semantic drift.

Sprint 151 module ownership: `errors.js` (the H1 formatter and type allow-list), `impact.js` (the B1 contract:
target grammar, resolution, the walk table, routes, coverage), `adrs.js` (the ADR number report) and `cli.js`
(arguments and exits). Every module the graph requires is plain JavaScript and is listed in
`regression/helpers/kg-cli.ts` `TOOL_MODULES`, which copies them into fixture repositories; add a new one there.
The Sprint 151 suites also start in `regression/`: `sprint-151-kg-hardening`, `-kg-describes`, `-kg-impact` and
`-adr-nav`. Fixture repositories stage every input, including `docs/concepts/*.describes.json` sidecars and
`docs/adr/nav-groups.json`. A fixture with neither the groups file nor any ADR navigation line skips navigation
validation; once either exists, every ADR needs both lines. A fixture that needs a newline in a file name uses
`itWhen(NEWLINE_FILE_NAMES)` from `regression/helpers/kg-cli.ts`. For a link, prefer a directory link,
`symlinkSync(target, path, 'junction')`, which needs no Windows symlink privilege: when the code under test resolves the
whole path, linking a parent directory reaches the same check as linking the file (`sprint-152-inputs`, "a link out of
the repository"). Only a fixture whose tracked file must itself be a link uses `itWhen(FILE_SYMLINKS)`, so a Windows host
without the privilege skips it by name; #354's unguarded file symlink failed only there. `-adr-nav` regenerates the landing docs into a scratch
directory and compares each ADR page with `fixtures/sprint-151/adr-json-baseline.json` (hashes of `ee0840f4`'s own
output).

Sprint 152 (ADR-110) module ownership: `symbols.js` (the symbol scan: top-level declarations, import resolution
through relative paths, app `tsconfig.json` `paths` and `@karmyq/shared` `typesVersions`, and coverage notes),
`status-merge.js` (ADR status leads from the first-parent `git log`, 14-day grace) and `demos.js` (the `kg demos`
report). `io.js` `listSources` now also lists link files, product source files and resolution config; `documents.js`
turns link files into `realized-in` and `governs` edges and demo links into `demonstrates` edges. The suites are
`regression/sprint-152-*`: `-inputs`, `-realizes`, `-symbols`, `-impact-governs`, `-status-merge`, `-demonstrates`,
`-feedback-realizes`, `-adr-record` and `-integration`. Status-lead fixtures build their own Git history with dated
commits; they never read this repository's log. `feedback:check` fixtures use `regression/helpers/feedback-cli.ts`.

Sprint 154 adds `adr-status.js`, the one reader of ADR header statuses (lifecycle vocabulary, partial and successor qualifiers, the index legend). `documents.js` `adrHeaderDiagnostic` runs it on every tracked ADR file before deduplication. The suites are `regression/sprint-154-adr-status` (the module), `-kg-check` (the two blocking codes, exit status, stderr and `::error` output) and `-adr-parity` (graph, generator and `kg adrs` agree). The landing display suite is `apps/landing/tests/regression/sprint-154-adr-status-display.test.ts`.

**Never trust a suspiciously-green Turbo run after a delete/rename.** Turbo misses cross-workspace
test inputs — a `regression/*` test that reads `apps/landing` caches a stale pass while CI fails.
Re-run the file directly (above) or `--force`.

### Integration environment

Completion cases exercise the request-service dispatcher and all three real subscriber queues,
asserting canonical karma, both persisted notifications and the community trust edge. Social
graph's compose service uses redis-test explicitly rather than localhost inside its container.
The Compose test-runner is opt-in (`--profile runner`); default setup starts infrastructure and
services for host Jest only. This keeps fixture writes out of CI's preceding migration replay.

The isolated compose request-service disables rate limiting, like the other test services,
so the inventory audience cases can exercise real JWT and live membership checks without
exhausting an IP quota. Production rate limiting remains enabled.

The stack runs **no wall-clock cron** (Sprint 136, BUG-087): `reputation-service-test` sets
`SCHEDULED_JOBS_DISABLED: "true"`, so the 02:00 health metrics and the 03:30 trust-score refresh never
fire mid-test. `regression/sprint-136-test-stack-crons-gate.test.ts` fails if any stack service whose
`src/` calls `cron.schedule(` drops the flag or schedules without checking it. A test that needs that
work calls the job directly (`refreshAllTrustScores`, `manualCalculateHealthMetrics`), as the Sprint 134
health and Sprint 126 refresh tests do.

```bash
npm run test:integration:setup     # docker compose -f docker-compose.test.yml up -d
npm run test:integration
npm run test:integration:teardown  # ...down -v
npm run test:integration:full      # all three in sequence
```

For container execution instead of host Jest, run `npm run test:integration:run` after schema
verification; it explicitly targets test-runner and returns its exit status. Do not run both
runners against the same database concurrently.

Or use the shared dev DB: `cd infrastructure/docker && docker-compose up -d postgres redis`.

### Destructive tier and DB-WIP paths (Sprint 156)

**`destructive/`** holds the Sprint 117 curated-reset suite, which truncates every managed schema. Default
`jest.config.js` ignores the directory, so direct Jest, `--watch`, `--coverage` and the tier scripts never
discover it, and `jest.integration.config.js` roots at `integration/` only. Only
`jest.destructive.config.js` selects it. That config is standalone: no `tests/setup.ts` (which dotenv-loads
demo env and defaults `DATABASE_URL` to the dev database) and no inherited ignore. Its `destructive/setup.ts`
requires `KARMYQ_RESET_TEST_DATABASE_URL` and `KARMYQ_RESET_TEST_NONCE` before any connection, checks the nonce
against a runtime-only marker table (`karmyq_reset_test.provisioning_marker`, outside `MANAGED_SCHEMAS`,
migrations and `init.sql`) with one read-only SELECT, then sets `DATABASE_URL` to the validated URL and clears
`DB_HOST/PORT/NAME/USER/PASSWORD`. `DATABASE_URL` is never a target fallback; the suite re-checks the marker in
its own `beforeAll`. Never run it by hand against a real database.

```bash
npm run test:destructive   # bash ../scripts/run-destructive-reset-test.sh — Compose postgres-test only
```

The script provisions a fresh nonce through the Compose service (`scripts/lib/disposable-db-marker.sh`), so the
**positive proof is CI's disposable database** (the last integration step, after normal integration). Locally,
`regression/sprint-156-reset-isolation.test.ts` proves the negative side with mocks and selection only.

Sprint 161's screenshot capture job is a second, CI-only entry point to the same reset: `e2e/capture/load-curated-demo.ts`
loads the curated fixture into the full-stack Compose database on a GitHub-hosted runner, behind the same marker and a
runner check (`regression/sprint-161-capture-guard.test.ts`; runbook `docs/design/sprint-161/README.md`).

**`tests/db-wip/`** (community, social-graph and request services) holds 14 DB-dependent WIP suites moved out of
`tests/tdd/` so the routine TDD tier (and the pre-push hook) cannot reach a default database: nine write through
service pools, four are read-only probes that build their own pool, and one admin suite never initialises its
pool. No routine script, bare `jest`, watch or coverage run lists them. Each service's `jest.db-wip.config.js`
selects exactly that directory (it spreads the default config and overrides `testMatch` and
`testPathIgnorePatterns`, so it keeps the worker cap and any later ignore in the default config stays out of its
way), and its first `setupFiles` entry is the same `destructive/setup.ts` guard: a run without a provisioned
marker is refused before any suite or service module loads, and `DATABASE_URL`/`DB_*` from the shell are never a
target. Start the Compose test DB (`cd tests && npm run test:integration:setup`), then run `npm run test:db-wip`
in the service: `scripts/run-db-wip-tests.sh` provisions the marker and passes the Compose URL. It passes Jest only
filtering and reporting arguments (a path pattern, `-t`, `--json`, ...) and refuses the rest before provisioning:
Jest's CLI can replace `setupFiles`, the config or its selection, which would drop the guard. They are WIP: not
blocking CI, not auto-promoted.

**Turbo's strict env mode stripping `DATABASE_URL` is load-bearing.** It is why the routine tiers cannot reach a developer database; adding `DATABASE_URL` to `turbo.json` pass-through env would reopen that route. Direct runs outside Turbo (`cd tests && npx jest`, watch, coverage, `cd services/cleanup-service && npm test`) are not protected: see BUG-147 (its explicit `test:db-wip` route is closed by the guard above).

### Type-checking the root tests project (Sprint 156, BUG-139)

`npm run type-check --workspace=tests` is `tsc --noEmit` on `tests/tsconfig.json` and exits 0. CI's lint job runs it. The
project excludes `e2e/` and `load/`, so a type error in a test ts-jest compiles strictly (including the integration and
destructive suites that cannot run without a database) shows up here without a database.

### Named-suite evidence

CI steps that name suites declare the paths once and pass them to both `jest --runTestsByPath ... --json --outputFile`
and `scripts/check-jest-suite-evidence.js` (usage in `docs/guides/testing-guide.md`). `regression/sprint-156-jest-evidence.test.ts`
holds the checker's cases and a structural gate on the two call sites.

### e2e and load are separate npm projects

```bash
cd tests/e2e  && npm install && npx playwright test   # specs in e2e/tests/
cd tests/load && npm install && npm test              # npx ts-node load-test.ts
```

Each has its own `tsconfig.json`, checked **locally only** (CI does not run them; it needs an audited
`npm ci --ignore-scripts` install, deferred 2026-12-16, BUG-144):

```bash
(cd tests/e2e && node ../../node_modules/typescript/bin/tsc --noEmit -p tsconfig.json)   # e2e install has no tsc; uses root TypeScript
(cd tests/load && ./node_modules/.bin/tsc --noEmit -p tsconfig.json)
```

`load-test.ts` is **not k6** — it is a k6-*style* harness that runs natively on Node. Tune it with
`LOAD_TEST_USERS` / `LOAD_TEST_DURATION`, or use `test:light` / `test:heavy` / `test:stress`.

---

## Jest config gotchas (`jest.config.js`)

- `testMatch: ['**/*.test.ts']` with `roots: ['<rootDir>']` — the routine tiers share one config and the
  tier scripts select by path pattern. Two exceptions: `tests/jest.destructive.config.js` (the reset suite) and
  each service's `jest.db-wip.config.js` (DB-WIP: community, social-graph and request services).
- `moduleNameMapper` resolves `@karmyq/shared` to **TypeScript source**, not `dist/`, so
  cross-workspace imports work without a prior build. If you add a shared subpath import that
  fails to resolve here, add it to that map — don't build `dist/` to work around it.
- `testTimeout: 30000`, `setupFilesAfterEnv: ['<rootDir>/setup.ts']`.
- Coverage thresholds are 80% globally and collect from `../services/**` only.

---

## Fixtures (`fixtures/index.ts`)

⚠️ **`communities.communities.current_members` cannot be set by a fixture** (ADR-106). A trigger counts active
`communities.members` rows, and a column guard stores `0` on INSERT and ignores any other write. Create the active
rows to get a count, and lower `max_members` to get a full community. A test that deliberately needs a wrong cached
count sets `karmyq.member_count_sync` to `'on'` on one checked-out client inside one transaction, as
`integration/sprint-134-pr-l2-health.integration.test.ts` does.

Class factories, not standalone helpers:

```typescript
import { TestScenario, UserFactory, CommunityFactory } from '../fixtures'

let scenario: TestScenario

beforeAll(async () => {
  scenario = new TestScenario()
})

afterAll(async () => {
  await CommunityFactory.delete(scenario.pool, community.id)
  await UserFactory.delete(scenario.pool, user.id)
})
```

Exports: `UserFactory`, `CommunityFactory`, `RequestFactory`, `OfferFactory`, `TestScenario`,
`TestPresets` (canned valid/invalid inputs), `ServiceUrls`, `createPool()`. Factories are `static`
and take the pool as their first argument; cleanup is explicit per entity — there is no global
`cleanup()`.

Seed/generator data lives alongside them (`consolidatedSeeder.ts`, `realisticDataFactory.ts`,
`timeTravelFactory.ts`, `volumeSeeder.ts`, plus generated `.sql`/`.json` sets). Data-management
scripts are in `scripts/` (`seed-data.ts`, `cleanup-test-data.ts`, each with `--dry-run`/`--force`
variants exposed as npm scripts).

---

## Writing a good test here

Assert exact values, not shapes. Don't stub the logic under test. A gate must be shown able to
**fail** — inject a violation and watch it go red — because a check that cannot fail is worse than
no check. Skipped tests need a justification comment or `feedback:check` flags them.
