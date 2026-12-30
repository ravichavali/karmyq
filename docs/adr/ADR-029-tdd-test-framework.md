# ADR-029: Test-Driven Development (TDD) Framework
**Nav group**: infrastructure
**Nav order**: 150

**Status**: Implemented
**Amended**: 2026-12-30: a push of planning documents only runs the checks that read them, not the whole suite.
**Date**: 2026-01-31
**Deciders**: Development Team

## In plain words

This record is for contributors who write, run or push Karmyq's automated tests.

We decided on three tiers of tests, plus integration tests, each in its own folder. Unit tests are fast and use no outside services. Regression tests are locked-in behavior that must always pass. Work-in-progress tests, kept in a folder called tdd, may fail. Integration tests need a real database. A script can move a passing work-in-progress test into the regression tier. The record says it must be run by hand for now.

Why it matters: failing work-in-progress tests had blocked pushes, so people skipped the checks. Separate tiers let the blocking ones stay strict.

What it means for you: before a push, a hook (a script git runs for you) blocks the push if unit or regression tests fail. It blocks on integration tests only when a database is available. It reports work-in-progress tests and never blocks on them. Never skip unit or regression tests, except in an emergency.

Does it still hold? The record is marked Implemented.
- [ADR-088](ADR-088-test-tier-truthfulness.md) (Implemented) amends it and does not replace it. It requires a passing run to prove the current code was tested. It made Turbo, the tool that caches test runs, notice changed tests, and made the promotion script look inside the apps folders. It names two gaps it left open, one being that the script cannot see most frontend tests. The tiers and push rules stand.
- The record's history notes that a 2026-11-09 change made the hook report the real result of work-in-progress tests. It also stopped failing work-in-progress tests from blocking a push in two services.
- Sprint 156 moved database-dependent tests out of that folder.
- [ADR-061](ADR-061-supply-chain-and-secrets-hardening.md) (Implemented) stopped the hooks installing automatically. After cloning, you install them yourself with one command. What the hook does is unchanged.

## For builders

> Trimmed in Sprint 149 for readability. Full earlier text: [ADR-029 at f32086f3](https://github.com/ravichavali/karmyq/blob/f32086f356330aef0b47aa94174efcb13e92f227/docs/adr/ADR-029-tdd-test-framework.md)

### Context

The project had issues with testing and CI/CD:
- Tests were frequently skipped due to failures
- No clear separation between unit tests, integration tests, and work-in-progress tests
- Integration tests ran locally even without database access, causing failures
- No systematic way to promote work-in-progress tests to regression suite
- Pre-push hooks were blocking legitimate work due to failing WIP tests

We needed a framework that:
1. **NEVER allows skipping unit + regression tests** (core requirement)
2. Separates tests by type and readiness level
3. Allows work-in-progress tests without blocking commits/pushes
4. Automatically promotes passing TDD tests to regression
5. Only runs integration tests when database is available

### Decision

We implemented a **three-tier TDD framework** with automatic test promotion:

#### Test Directory Structure

Every service and app follows this structure:
```
tests/
  ├── unit/         # Unit tests (mocked, no external dependencies)
  ├── regression/   # Locked-in tests that MUST pass
  ├── tdd/          # Work-in-progress tests (can fail)
  └── integration/  # Integration tests (require real database)
```

#### Test Scripts (package.json)

All services/apps have these scripts:
```json
{
  "test": "npm run test:unit && npm run test:regression",
  "test:unit": "jest tests/unit --passWithNoTests",
  "test:regression": "jest tests/regression --passWithNoTests",
  "test:tdd": "jest tests/tdd --passWithNoTests",
  "test:integration": "jest tests/integration"
}
```

**Note**: For the `@karmyq/tests` package, explicit path patterns are required:
```json
{
  "test:unit": "jest --testPathPatterns=unit/ --passWithNoTests",
  "test:regression": "jest --testPathPatterns=regression/ --passWithNoTests",
  "test:tdd": "jest --testPathPatterns=tdd/ --passWithNoTests"
}
```

#### Git Pre-Push Hook Behavior

The pre-push hook (`scripts/git-hooks/pre-push`) enforces:

1. **Integration Tests** (if database available):
   - Runs: `cd tests && npm run test:integration`
   - **Blocks push if fails** (database issues indicate real problems)
   - Skips if no DATABASE_URL (local development)

2. **Unit + Regression Tests** (every push except one of planning documents only; see the 2026-12-30 entry below):
   - Runs: `npm test` (which runs unit + regression)
   - **BLOCKS push if fails** ❌ (core tenant of framework)
   - Exit code 1 prevents push
   - Message: "Unit + regression tests failed. Fix failing tests or use --no-verify to skip"

3. **TDD Tests** (informational):
   - Runs: `npm run test:tdd` (`turbo run test:tdd --continue=always`; every workspace's WIP tier, uncached, after its build)
   - **NEVER blocks push** ✅ (tests are work-in-progress)
   - Reports npm's real exit status, the last 20 lines and the path of a kept log (Sprint 139 — see Implementation History)
   - Suggests promotion to regression only when that status is 0

#### Auto-Promotion Script

`scripts/promote-tdd-tests.js` automates test promotion:

```bash
# Run manually or via CI
npm run test:promote-tdd
```

**Behavior**:
- Runs each test file in `tdd/` individually
- If test passes: moves file to `regression/`
- If test fails: leaves in `tdd/`
- Reports: number promoted, number remaining

### Core Tenants

These are **non-negotiable** rules of the framework:

#### 1. Unit + Regression Tests MUST ALWAYS Pass

```bash
# This MUST succeed before push
npm test
```

- No skipping allowed (except --no-verify for emergencies)
- Pre-push hook enforces this
- Any failure blocks the push
- Fix the test or move to tdd/ if WIP

#### 2. TDD Tests Can Fail

```bash
# This can fail without blocking
npm run test:tdd
```

- TDD tests are work-in-progress
- Failures are expected and don't block work
- Use for:
  - Writing tests before implementation (TDD)
  - Exploring new features
  - Tests that need refactoring
  - Flaky tests being debugged

#### 3. Automatic Promotion

```bash
# When a TDD test passes once
mv tests/tdd/feature.test.ts tests/regression/feature.test.ts
```

- Manual or via `npm run test:promote-tdd`
- Once in regression, test MUST pass forever
- Regression = contract with the codebase
- Breaking regression test = breaking change

#### 4. Integration Tests Only When Database Available

```bash
# Pre-push hook checks for database
if check_postgres; then
  npm run test:integration  # BLOCKS if fails
else
  echo "Skipping integration tests"  # Does NOT block
fi
```

- Integration tests require real database
- Run on server (karmyq.com) but not locally (unless DB setup)
- Use environment detection to decide whether to run

### Rationale

#### Why Three Tiers?

1. **Unit Tests**: Fast, isolated, always pass
   - No external dependencies
   - Pure logic testing
   - Run in milliseconds

2. **Regression Tests**: Locked-in behavior
   - Defines what "working" means
   - Cannot be changed without intention
   - Prevents accidental breaking changes

3. **TDD Tests**: Work-in-progress
   - Allows TDD workflow (write test first)
   - Doesn't block development
   - Automatically graduates when ready

#### Why Block on Unit + Regression?

**Previous problem**: Tests were frequently skipped because:
- WIP tests were mixed with regression tests
- No separation of concerns
- Developers used `--no-verify` habitually

**Solution**: Clear separation means:
- Blocking on unit + regression is acceptable (they should pass!)
- TDD tests don't block (they're expected to fail)
- No need to skip hooks anymore

#### Why Auto-Promotion?

**Previous problem**: Developers forgot to move passing tests to regression

**Solution**: Automation ensures:
- Passing tests are immediately locked in
- Regression suite grows over time
- No manual tracking needed

### Implementation

All services and the frontend gained the tier scripts and the `tests/{unit,regression,tdd}/` directories, and existing tests were moved to the right tier. The hook is `scripts/git-hooks/pre-push` and the promotion script is `scripts/promote-tdd-tests.js`. The frontend's existing tests were moved to `tdd/` (they need work). The `@karmyq/tests` package uses `--testPathPatterns` for explicit filtering, required due to Jest path resolution issues. The root `package.json` has `test:unit`, `test:regression` and `test:tdd` scripts that delegate to turbo for parallel execution. `scripts/add-tdd-scripts.js` bulk-updated the service `package.json` files (avoiding JSON syntax errors from bash sed). The promotion script can be run manually or in CI.

### Consequences

#### Positive

✅ **Clear separation of concerns**
- Developers know where to put each type of test
- No confusion about what "must pass" means

✅ **TDD workflow enabled**
- Write tests first without blocking commits
- Tests automatically promote when ready

✅ **Regression suite grows automatically**
- No manual tracking of "ready" tests
- Suite becomes more comprehensive over time

✅ **Pre-push hooks are effective**
- Blocking on unit + regression is acceptable
- Developers stop using `--no-verify`

✅ **Integration tests only where appropriate**
- No local failures due to missing database
- Server runs full integration suite

#### Negative

⚠️ **Three directories to manage**
- More complexity than single `tests/` directory
- Need to remember which tier for new tests

⚠️ **Manual promotion required (for now)**
- Auto-promotion script exists but must be run manually
- Could integrate into pre-push or CI in future

⚠️ **Empty directories initially**
- `unit/` and `regression/` may be empty for some services
- Requires `--passWithNoTests` flag

### Alternatives Considered

#### Alternative 1: Single Test Directory with Tags

Use Jest tags to mark tests as `@unit`, `@regression`, `@tdd`:

```javascript
// @regression
test('should do something', () => { ... });
```

**Rejected because**:
- Harder to enforce in pre-push hook
- Easy to forget tags
- No file system boundary

#### Alternative 2: Separate Test Files by Suffix

Use naming convention: `*.unit.test.ts`, `*.regression.test.ts`, `*.tdd.test.ts`

**Rejected because**:
- Harder to filter with Jest
- No clear directory boundary
- Easy to mix files in same directory

#### Alternative 3: Allow Failures in Default Test Suite

Keep single test suite but use `--passWithNoTests` or `--bail false`:

**Rejected because**:
- Defeats the purpose of tests
- No way to know what "must pass"
- Pre-push hook meaningless

### Related Decisions

- **ADR-028**: npm workspace Docker build
  - TDD framework respects workspace structure
  - Test scripts work in monorepo context

- **Future ADR**: CI/CD Integration
  - Auto-promotion in CI pipeline
  - Coverage requirements per tier
  - Deployment gating on regression tests

### References

- [Pre-push hook](../../scripts/git-hooks/pre-push)
- [Auto-promotion script](../../scripts/promote-tdd-tests.js)
- [Add TDD scripts](../../scripts/add-tdd-scripts.js)
- [CLAUDE.md](../../CLAUDE.md) - Updated with TDD workflow

### Notes

This ADR was created after implementing the TDD framework in response to:
1. Frequent test failures blocking pushes
2. Developer frustration with pre-push hooks
3. No clear way to work on tests without breaking CI

The framework has been validated by successful pushes with all unit + regression tests passing.

**Core Tenant Reminder**: Going forward, we should NEVER skip the unit + regression suite. That is a core tenant of our TDD framework.

### Implementation History

**2026-12-30 (planning documents)**: the hook ran every workspace's build, tests and TDD tier whatever a push changed,
so each planning round of Markdown files waited for all of them. A push that changes only planning documents now runs
the knowledge graph check and the regression suites that read those files. They block. `scripts/prepush-planning.js`
holds both lists and decides from the refs git names. ADRs, guides, concepts and `CONTEXT.md` are not planning
documents, because karmyq.org is built from them, and neither are the capture manifests its screenshots are checked
against. A push to master, a tag, a deleted branch, a removed document, a base this clone does not hold,
or any error runs everything. The tiers are unchanged, and CI runs the full suite on every pull request. Gate:
`tests/regression/prepush-planning.test.ts` (real hook, real pushes into a temp bare repo).

**2026-12-16 (Sprint 156, BUG-140)**: two kinds of tests that need a database (the reset suite and 14 DB-WIP suites, 15 in all) no longer live in the routine WIP tier.
This supersedes two Sprint 140 choices: the exact-path rule that kept `tests/tdd/sprint-117-demo-reset.integration.test.ts`
where CI named it, and leaving red WIP suites visible in routine `tdd/`. The pre-push hook runs every workspace's
`tdd/` tier, and the reset suite truncates every managed schema, so a push could wipe a developer's default database.
- **Destructive tier.** The reset suite is now `tests/destructive/sprint-117-demo-reset.integration.test.ts`. The
  default `tests/jest.config.js` ignores `destructive/`. Only the standalone `tests/jest.destructive.config.js`
  selects it, through `npm run test:destructive` (`scripts/run-destructive-reset-test.sh`). The script provisions a
  fresh marker in the disposable Compose database. The suite reads it back (read-only) before any write, and it never
  falls back to `DATABASE_URL`. CI runs the script as the last integration step. Details: `tests/claude.md`.
- **DB-WIP selection.** 14 DB-dependent WIP suites moved from `tdd/` to `tests/db-wip/` in community-service (2),
  social-graph-service (4) and request-service (8): nine write through service pools, four are read-only probes and
  one admin suite never initialises its pool. Each workspace selects them with `npm run test:db-wip`
  (`scripts/run-db-wip-tests.sh`), which provisions the same marker in the disposable Compose database; the
  workspace's `jest.db-wip.config.js` runs the reset suite's guard first, so a target without the marker is refused
  before any suite loads and `DATABASE_URL` is never a target. No routine script, pre-push run, watch or coverage
  run lists them. They are not blocking and not auto-promoted. The plan named five files; a controller ruling
  during execution widened the move to all 14 (scope expansion).
- **Tiers unchanged.** Unit and regression still block. Other `tdd/` suites keep reporting and promoting as before.

**2026-11-09 (Sprint 139, BUG-076 + BUG-092)**: the "reports only, never blocks" tier now does both halves of
that promise. **Reports truthfully (BUG-076):** the hook ran `npm run test:tdd 2>&1 | tail -20` inside an `if`, so
it tested tail's status and printed "✓ TDD tests passed" even though the root script named a Turbo task that did not
exist and ran nothing. `turbo.json` now defines `test:tdd` (`cache: false`, `outputs: []`, `dependsOn: ["build"]`),
the root script adds `--continue=always`, and the hook keeps npm's output in a unique retained `mktemp` log, preserves
its status, then shows the last 20 lines, the path and the status; a failed, missing or unbuildable tier is a warning.
**Never blocks (BUG-092):** `cleanup-service` and `simulation-service` ran a bare `jest` as their default `test`,
which also collected `tests/tdd/` (and, for cleanup, `tests/integration/`), so a red WIP test there blocked a push.
Both now use tiered scripts. Gates: `tests/regression/sprint-139-prepush-tdd-report.test.ts` (real installed hook,
real push into a temp bare repo) and `tests/regression/sprint-139-tdd-boundaries.test.ts` (real Jest selection, real
Turbo graph, a clean-output temp monorepo). See also ADR-088's Sprint 139 amendment.

**2026-08-04 (Sprint 122 PR 4)**: jest 29 → 30 across all 14 jest-bearing workspaces. The
`@karmyq/tests` scoping flag was renamed by jest 30 — `--testPathPattern` → **`--testPathPatterns`**
(plural); the script examples above use the new spelling. The old one exits 1 rather than being
ignored. Also: `jest` is now **declared** by every workspace that runs it (`apps/landing`,
`cleanup-service`, `geocoding-service` and `simulation-service` had been relying on root hoisting),
and `tests/regression/sprint-122-jest-toolchain-gate.test.ts` blocks re-drift of the declaration,
version-major and CLI-flag invariants. See ADR-089 for the related ts-jest type-resolution decision.

**2026-05-06 (Sprint 53)**: Coverage enforcement gap closed. Removed `passWithNoTests: true` from cleanup-service and raised community-service threshold from 0% to 60% (scoped to `src/services/` — DB-dependent routes excluded). All four critical-path services (cleanup-service, auth-service, feed-service, community-service) now have meaningful unit tests. Total new tests: 32 across 5 new test files.
