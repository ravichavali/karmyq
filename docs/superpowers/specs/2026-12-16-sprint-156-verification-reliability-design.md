# Sprint 156: Safe, trustworthy verification — Design Spec

**Date:** 2026-12-16
**Status:** Planning approved after three review rounds; ready for Claude to execute.
**Base:** Sprint 155, v11.129.0 at 46e2ca0b; target v11.130.0, re-derive at release
**Branch:** feature/sprint-156-verification-reliability

## Overview

Developers should be able to push without risking development data, and see which check failed when verification blocks them. CI should reject a missing required suite rather than infer coverage from a green runner exit.

Fix BUG-139–141 and take two items from [portable process CI follow-ups](../../IDEAS.md#2026-12-14-skill-idea--portable-process-ci-follow-ups): pre-commit failure reporting and proof that named CI suites executed.

**Core principle:** A destructive test needs an explicitly isolated target; a reported pass needs execution evidence.

## Current state

- [The hook](../../../.husky/pre-push#L93) invokes the TDD tier. [Root Jest setup](../../../tests/setup.ts#L54) supplies a development database fallback before the [reset suite](../../../tests/tdd/sprint-117-demo-reset.integration.test.ts#L44) resolves its target. [CI also invokes the reset directly](../../../.github/workflows/ci.yml#L358). Do not reproduce against shared data.
- [The root TS project](../../../tests/tsconfig.json) includes all TypeScript beneath it; [CI's workspace type checks](../../../.github/workflows/ci.yml#L74) omit it. Re-baseline the diagnostic count, not the historical count in BUG-139.
- [Landing guard cleanup](../../../apps/landing/tests/regression/docs-generation.test.ts#L86) uses a single recursive removal; BUG-141 records an intermittent EPERM, not a deterministic repro.
- [Pre-commit reporting](../../../scripts/pre-commit-check.sh#L120) prints a capped match list. Passing lines can crowd out useful diagnostics.

## Design

1. **Database boundary (two layers):**
   - **Selection; no connection.** Move the reset to `tests/destructive/sprint-117-demo-reset.integration.test.ts`; ignore `tests/destructive/` in default `tests/jest.config.js`, which also protects coverage, watch and direct Jest. Dedicated `tests/jest.destructive.config.js` does not use the generic dotenv setup. Require `KARMYQ_RESET_TEST_DATABASE_URL` and `KARMYQ_RESET_TEST_NONCE` before creating any Pool. Do not use `DATABASE_URL` as a fallback.
   - **Proof; read only before any suite write.** After ordinary integration completes, provision a fresh nonce from the disposable Compose Postgres service itself (not a user-provided URL). Store it in a runtime-only marker table in a dedicated schema outside `MANAGED_SCHEMAS` (never a migration, `init.sql`, or `TABLE_POLICY`) and pass it to the dedicated invocation independently of its URL. The suite reads and compares the marker before seeding or reset; missing table, missing/mismatched marker or read failure aborts. Do not auto-create the marker from the suite. Use a dependency-light guard in `tests/destructive/resetTarget.ts`; an async dedicated Jest `setupFiles` module validates with a read-only proof connection and closes it, then sets `DATABASE_URL` to the validated URL and clears the five `DB_*` connection overrides before test or service imports. Every reachable pool, including the import-time social-graph pool, uses that URL. Do not inherit the default destructive-path ignore in the dedicated config. Close any proof connection on failure; bind CI and local provisioning to the isolated Compose service, not dev/demo. Fixed Compose credentials remain unchanged.
   - This supersedes Sprint 140's exact-path decision **and** its choice to leave red WIP suites visible in routine TDD; the reset remains last, after ordinary integration. Move the four read-only DB probes out of routine TDD into explicitly selectable DB-WIP paths (preserve instructions and coverage; do not promote unverified cases to blocking CI). Move the uninitialized admin-schema write suite with them; keep it explicitly marked WIP without initializing a default pool.
2. **Types (D1/D2, 2026-12-16):** Retire the never-run `tests/e2e/admin/schema-management.spec.ts`; its `./fixtures/auth` import was never committed (introduced in `e15ef5fc`) and it sits outside Playwright's `testDir: './tests'`. Search for orphaned references and record the retirement, not a fix. The reviewed baseline is 66 errors: retirement removes 28, a DOM-enabled E2E tsconfig handles the remaining 29 E2E browser-global errors, and the root project fixes the remaining 9 TDD errors (script-scope collisions and browse-feed fixtures). Root `tests/tsconfig.json` excludes `e2e/` and `load/`; CI's lint job checks only the root tests project. Give E2E and load separate configs and check against existing local installs, with local-only ledger rows. No nested CI install, manifest change, or lockfile change; follow-up CI coverage needs an audited `npm ci --ignore-scripts` install, deferred by the maintainer.
3. **Windows cleanup:** Keep the out-of-root sentinel and use Node's bounded recursive `fs.rmSync` retry option for transient failures on the exact scratch path. Test persistent cleanup failure with and without a primary failure. Preserve the original assertion error and report the cleanup error as additional context, not as a replacement thrown from finally.
4. **Failure reporting:** Preserve ADR-104's silence on success and brief failure output: identify genuine Jest `FAIL <path>` headers and `●` failure blocks, not generic matches such as passing summaries. Keep at most 25 focused diagnostic lines plus the final 15 log lines, even if no diagnostic matches. Keep the full failed log in a temporary file, print its path, and preserve exit status and staged-tree checks. Update the existing regression harness and amend ADR-104 and scripts context to describe focused matching and the saved log, not a larger console budget.
5. **Named CI suite evidence:** Declare the three intended paths at their CI call sites (the landing pair and dedicated reset), once per invocation. Pass those exact arguments to Jest with `--runTestsByPath` and to its result checker. Do not use `--listTests` to produce expectations. Require fresh parsed evidence that each requested path executed at least one test; missing, skipped-only, malformed, wrong-file or stale output fails. Jest failure still blocks independently. No change to CI security, deployment or required jobs.

## Data model and API

No schema, production data, API, event, or product UI changes. No dependency upgrades, demo data operations, SQL-wide bind checker (BUG-142), community settings fixes, or general handoff automation.

## Acceptance

- The reset is absent from default discovery. Explicit execution with no dedicated target fails before any connection; missing/mismatched marker fails after a read-only check and before any write. The disposable CI step proves real reset assertions ran against the marked target.
- Root test project type-checks cleanly locally and in CI's lint job; BUG-139 closes for that project. D1 retirement has an orphan-reference sweep and a retired bug record. Separate E2E and load projects type-check locally and are recorded as local-only; no CI install or CI type-check for those projects this sprint.
- Landing sentinel test still detects unsafe output deletion; Windows repeated runs clean up, and persistent deletion errors fail visibly.
- A failed suite is visible even after abundant passing output; the console remains bounded, its full log is readable at the printed path, and wrapper exit behavior remains correct.
- Removing or skipping an intended named suite turns the CI check red even when other suites pass.
- Contributor docs explain commands, isolation, and failure evidence. Claude reviews the spec/plan before implementing; Codex reviews the PR. Maintainer controls merge/deploy.

## User Guide & Doc Updates

Amend ADR-104 and scripts context for the bounded summary and full-log location. Amend ADR-029 unconditionally to describe the dedicated destructive tier and DB-WIP selection. Append a dated retirement note to ADR-105's existing platform-admin fixture consequence; log the retirement and deferred CI type-check follow-up in BUGS.md. Update the testing guide, test context/README, strict integration-typecheck gotcha, contributor and CI instructions, simulation context and relevant bug/idea records. Keep historical specs/handoffs as dated evidence. Log the live reset's environment-only marker and the separate test.yml fail-open integration step as follow-ups, not implementation scope.

## Critical implementation notes

- Reset isolation has two independent checks: default Jest excludes the reset directory; explicit Jest rejects a missing dedicated URL before Pool creation and rejects an absent or mismatched provisioning marker after read-only connection but before any fixture or reset write. Every reachable pool uses the validated URL. Dedicated Jest setup validates before any service import, then assigns DATABASE_URL and clears DB_HOST, DB_PORT, DB_NAME, DB_USER and DB_PASSWORD; DATABASE_URL is output only, never a target fallback. Provision the marker at run time in its own schema outside MANAGED_SCHEMAS; never add it to migrations, init.sql or TABLE_POLICY.
- The reset runs last in CI via its dedicated config; ordinary integration, coverage, watch and TDD must not discover it. Negative proofs use mocks or selection only; CI's disposable database provides the positive proof.
- Named suite expectations are the requested exact paths written once at the call site and passed to Jest with --runTestsByPath; do not derive them from Jest discovery.
- Resolve review gates before committing the handoff and verifying the final head. Pending checks are not passes.

## Planning review

| Round / head | Finding and verdict | Rule, sweep and correction |
|---|---|---|
| 1 / 273f1b70 — FAIL, 3 P1 | P1-1 confirmed: selection confused with DB identity proof | Search reset references, all Jest callers, dotenv, pools, Compose and production guard. Dedicated discovery/target variables precede pool construction; independent marker check precedes writes. Tasks 2–3 add negative controls and CI proof. Record the trap in the reset-target gotcha; live guard follow-up only. |
| 1 | P1-2 confirmed: missing executable plan structure and scope | Sweep the Step 4 template, DB TDD files, reset references and tier docs. Add header, architecture, file map, per-task Files/red cases, and plan/handoff agreement. Historical records unchanged. |
| 1 | P1-3 confirmed: verification preceded review changes and handoff commit | Sweep plan, handoff and review instructions for gate/commit/verification order. Separate review gates from exact-head final verification; verify ledger SHA before opening PR. |
| 1 | P2-1 confirmed: discovery cannot be expectation | Search named Jest steps; require exact requested file paths and reject missing/deleted/skipped suites. |
| 1 | P2-2 confirmed for planning: missing fixture and unsafe install need decisions | Inspect E2E manifest/import, compiler scope and install boundary. Record both decisions pending; keep independent root fixes. Diagnostic counts attributed to reviewer. |
| 1 | P2-3 confirmed: prior tier decision not acknowledged | Sweep current tier docs plus historical Sprint 140 decision; amend ADR-029 and preserve explicit DB-WIP entry points. |
| 1 | P2-4 confirmed: retry and error ordering | Sweep scratch cleanup paths; use native retry and test dual failures where this change owns cleanup. |
| 1 | P2-5 confirmed: first head local; audit omitted | Record self-audit and deliver the reviewed revision by pushed exact SHA. No retrospective claim that round 1 was pushed. |
| 1 | P3 notes carried | Log live marker/test.yml follow-ups; add /deploy, doc section and CI-only positive DB proof on this host. |
| 2 / 62986c2c — FAIL, 1 P1 | P1 confirmed: ADR-104 and the blocking harness were missed by the recorded-decision sweep | Searched brief-on-failure, 25/15 caps, the no-match fallback and pre-push saved logs. Preserve the cap in design, reuse pre-commit-check.test.ts in Task 6, and name ADR-104/scripts context in Task 9. Extend noisy, no-match, bounded-output and full-log checks. |
| 2 | P2-A and P2-B confirmed: marker placement and all reachable pools | Swept catalog policy, reset suite imports, social-graph database configuration and prior pool wording. Require runtime unmanaged schema, isolated setup before imports, no inherited ignore, and one validated URL for every reachable pool. Tasks 2–3 include wrong-schema and import-time controls; reset-target gotcha captures both traps. |
| 2 | P2-C confirmed: load is a separate dependency owner | Swept root compiler inclusion, E2E/load manifests and nested dependency resolution. Give both projects their own config and extend the pending audited-install decision to load. Require root proof without nested installs. |
| 2 | P2-D confirmed: missing files in map | Named guard and setup files and both gotcha components; reused existing pre-commit fixture. |
| 2 | P3 notes incorporated | Name both Sprint 140 reversals, put DB-WIP instructions in test context, forbid inherited reset ignore and require the Step 5b fresh-context pass if the dependency lane is opened. |
| 3 / 1a7428ff — PASS, 0 P1 (Claude; P1-only) | Four non-blocking build notes | Carry into Tasks 2/3/6/8 and execution handoff: awaited CommonJS setup, real bounded Jest diagnostics, out-of-tree failure log, and 20-minute reset CI timeout. |
| 2026-12-16 / D1 | Maintainer: retire the never-run schema-management E2E spec | Task 4 deletes and sweeps references; Task 9 records retirement in next free BUG entry and appends ADR-105 consequence note. |
| 2026-12-16 / D2 | Maintainer: no CI install for E2E/load | Root-only lint check closes BUG-139. Separate configs run locally; ledger labels both local-only. Record audited-install CI follow-up. Dependency lane stays closed. |
