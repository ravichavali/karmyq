# Sprint 156: Safe, trustworthy verification — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans.
> **Subagent models (Claude):** sonnet for implementers and per-task reviewers, haiku for a one-file mechanical task, opus for the final whole-branch pass. Pass the model on dispatch; follow SDD escalation.

**Goal:** Keep routine verification away from live data and make checks prove exactly what ran.

**Architecture:** An isolated reset runner validates a Compose-owned marker before any write; the normal test tier cannot discover the reset. Explicit Jest suite evidence, project-correct type-checking, and focused failure output use the existing CI and hooks.

**Tech stack:** [Repository architecture](../../../claude.md#system-architecture). Read the [design](../specs/2026-12-16-sprint-156-verification-reliability-design.md). Claude implements after the recorded round 3 PASS; Codex reviews the PR.

## File Map

| Files | Responsibility |
|---|---|
| tests/jest.destructive.config.js; tests/destructive/resetTarget.ts; tests/destructive/setup.ts; tests/destructive/sprint-117-demo-reset.integration.test.ts | Dedicated reset selection and two-layer target validation (move the current suite). |
| tests/regression/sprint-156-reset-isolation.test.ts; scripts/run-destructive-reset-test.sh | DB-free discovery and guard tests; Compose-owned marker provisioning and dedicated invocation. |
| tests/e2e/tsconfig.json; tests/load/tsconfig.json | Separate browser and load type contexts. |
| tests/regression/pre-commit-check.test.ts; tests/regression/sprint-156-jest-evidence.test.ts; scripts/check-jest-suite-evidence.js | Diagnostic and execution-evidence contracts. |
| docs/gotchas/reset-tests-require-disposable-db-marker.md and .json | Selection versus database proof trap. |
| tests/jest.config.js; tests/package.json; tests/docker-compose.test.yml; .github/workflows/ci.yml | Default exclusion; isolated reset and named-suite exact-path CI entry points. |
| .husky/pre-push; community, social-graph and request workspace test paths listed in Task 3 | Keep the ordinary hook DB-free in its TDD phase; preserve DB-WIP selection. |
| tests/tsconfig.json; affected tests/tdd and tests/e2e sources (Task 4) | Resolve type failures without suppressing coverage. |
| apps/landing/tests/regression/docs-generation.test.ts; scripts/pre-commit-check.sh | Native cleanup retries and actionable diagnostics. |
| ADR-029 and operational docs listed in Task 9; .claude/handoff/CURRENT_HANDOFF.md | Tier reversal, docs feedback, checkpoints and pre-verification handoff. |
| Task 9's complete documentation list | Current path and tier records; historical specs and handoffs untouched. |

## Critical implementation notes

- Reset isolation has two independent checks: default Jest excludes the reset directory; explicit Jest rejects a missing dedicated URL before Pool creation and rejects an absent or mismatched provisioning marker after read-only connection but before any fixture or reset write. Every reachable pool uses the validated URL. Dedicated Jest setup validates before any service import, then assigns DATABASE_URL and clears DB_HOST, DB_PORT, DB_NAME, DB_USER and DB_PASSWORD; DATABASE_URL is output only, never a target fallback. Provision the marker at run time in its own schema outside MANAGED_SCHEMAS; never add it to migrations, init.sql or TABLE_POLICY.
- The reset runs last in CI via its dedicated config; ordinary integration, coverage, watch and TDD must not discover it. Negative proofs use mocks or selection only; CI's disposable database provides the positive proof.
- Named suite expectations are the requested exact paths written once at the call site and passed to Jest with --runTestsByPath; do not derive them from Jest discovery.
- Resolve review gates before committing the handoff and verifying the final head. Pending checks are not passes.

## Task 1: Bootstrap and baseline

**Files:** claude.md; tests/claude.md; scripts/claude.md; apps/claude.md; .github/workflows/ci.yml; File Map paths.

- [ ] Reconcile branch, scoped gotchas and impact; re-baseline type errors and inventory all database-bound discovery. A reset reachable in default Jest discovery or an omitted named case is a red baseline. Use --listTests only as a discovery diagnostic; do not execute reset.

## Task 2: Write reset target and discovery regressions

**Files:** Create tests/regression/sprint-156-reset-isolation.test.ts; read tests/jest.config.js, planned tests/destructive/resetTarget.ts and tests/destructive/setup.ts, and tests/tdd/sprint-117-demo-reset.integration.test.ts.

- [ ] Prove ordinary direct/watch/coverage/TDD config paths exclude reset, and dedicated exact-path discovery includes it. A real dedicated run with no target must fail (not pass with setup skipped); no target or generic-only input fails before Pool creation; absent/wrong nonce fails after SELECT with zero writes. Positive mocked control confirms valid marker releases setup and every pool, including the actual service import-time path, uses the same validated URL even with inherited dev configuration.

## Task 3: Implement isolation and preserve DB-WIP coverage

**Files:** Create tests/jest.destructive.config.js, tests/destructive/resetTarget.ts, tests/destructive/setup.ts and scripts/run-destructive-reset-test.sh; move tests/tdd/sprint-117-demo-reset.integration.test.ts to tests/destructive/; modify tests/jest.config.js, tests/package.json, .github/workflows/ci.yml, tests/docker-compose.test.yml as needed; read .husky/pre-push; update tests/claude.md.

- [ ] Export the async Jest setup as CommonJS (`export = async () => {...}` or equivalent .js), not an unverified TS default export. Provision the marker only from Compose, after normal integration, run dedicated reset last. Move community-service tests/tdd/sprint-67-governance.test.ts, social-graph-service tests/tdd/sprint-66-trust-graph-visualization.test.ts, sprint-67-ego-network.test.ts and sprint-68-halflife.test.ts, and request-service tests/tdd/admin-schemas-api.test.ts to each workspace's tests/db-wip/. Preserve explicit manual invocations; no default DB connection or newly active admin writes. Keep normal conditional integration unchanged. Red: routine TDD rediscovers a moved file, dedicated Jest inherits the ignore and selects nothing, marker placement intersects managed schema policy, any pool can reach an inherited dev target, or any service import or fixture/reset write happens before validation.

## Task 4: Restore type-checking

**Files:** tests/tsconfig.json; tests/tdd diagnostic sources (resolve from baseline); create tests/e2e/tsconfig.json and tests/load/tsconfig.json; delete tests/e2e/admin/schema-management.spec.ts; .github/workflows/ci.yml.

- [ ] Apply D1: delete the never-run schema-management spec and use a repo-wide `rg` search (including tracked docs) for orphaned file/fixture references; reconcile live references in Task 9 without rewriting historical records. Retirement removes 28 of 66 baseline errors, E2E DOM types address the other 29 E2E errors, and root TDD fixes cover 9. Apply D2: exclude `e2e/` and `load/` from the root test TS project, type-check the root project in CI's lint job, and check the separate configs locally against existing installs. Record the separate checks as local-only. No CI nested install or dependency changes. Red: root types fail clean-CI lint, or local E2E/load projects silently lose intended files.

## Task 5: Fix Windows cleanup

**Files:** apps/landing/tests/regression/docs-generation.test.ts.

- [ ] Use recursive rmSync maxRetries and preserve sentinel. Red: persistent cleanup failure is hidden or replaces the primary failure; verify cleanup-only failures still fail. Repeat actual suite on Windows.

## Task 6: Fix pre-commit diagnostics

**Files:** scripts/pre-commit-check.sh; extend tests/regression/pre-commit-check.test.ts.

- [ ] Extend the existing fixture with real `FAIL tests/x.test.ts`, `●` failure blocks and passing lines that contain “failed”; keep the existing 43-line bound including the log-path line and prove the no-match fallback. Save the full log in a temp directory outside the repository. Preserve status and tree checks. Red: generic successes crowd out failures, console exceeds 25 focused lines plus 15 tail lines, or the printed temporary log is missing or incomplete.

## Task 7: Prove named suite evidence

**Files:** Create scripts/check-jest-suite-evidence.js and tests/regression/sprint-156-jest-evidence.test.ts.

- [ ] Test fresh parsed exact-path evidence, missing/deleted file while a sibling passes, skipped-only, wrong/duplicate path, invalid and stale results. Intent comes from explicit requested paths, never Jest discovery.

## Task 8: Bind execution evidence to CI

**Files:** .github/workflows/ci.yml; scripts/run-destructive-reset-test.sh; scripts/check-jest-suite-evidence.js.

- [ ] Use the landing pair and dedicated reset's exact file args both as --runTestsByPath input and expectations. Red: either landing file missing with sibling passing or reset not executed must fail. Retain runner exit and teardown, and set the dedicated reset step to `timeout-minutes: 20`.

## Task 9: Update docs and dispositions

**Files:** docs/adr/ADR-029-tdd-test-framework.md; docs/adr/ADR-104-agent-process-economy.md; docs/adr/ADR-105-platform-admin-role.md; scripts/claude.md; docs/guides/testing-guide.md; tests/claude.md; tests/README.md; CONTRIBUTING.md; docs/GITHUB_ACTIONS_SETUP.md; services/simulation-service/CONTEXT.md; docs/gotchas/root-integration-tests-are-type-checked-strictly-in-ci.md and .json (update title and include destructive path); create docs/gotchas/reset-tests-require-disposable-db-marker.md and .json; docs/BUGS.md; docs/IDEAS.md.

- [ ] Replace live path/tier references, amend ADR-029 and ADR-104, append a dated ADR-105 consequence note (Sprint 156 retires the spec instead of adding a fixture), and log D1 at the next free BUG number as retired, not fixed. Close BUG-139 only after root lint and local type-check pass; add a separate E2E/load CI follow-up for the audited install deferred Dec 16. Log other follow-ups without implementing them and run feedback:check. Red: a contributor following the documented commands selects reset through generic Jest, or named CI proof differs from docs. Preserve historical references.

## Task 10: Resolve review gates (N−1)

**Files:** Full branch diff and .claude/handoff/CURRENT_HANDOFF.md.

- [ ] Run process-reviewer and verify workflow findings closed; /simplify and verify simplifications preserve behavior; /code-review and verify correctness findings resolved; /security-review and verify isolation/evidence findings resolved or justified. Red: an unresolved blocking finding or skipped required review.

## Task 11: Commit handoff, verify final head, open PR (N)

**Files:** .claude/handoff/CURRENT_HANDOFF.md; .github/pull_request_template.md.

- [ ] Commit resolved fixes and ready-for-PR handoff first. On that exact head run type-check, forced unit+regression, direct checks and /pre-commit-check; record E2E/load checks in the Validation ledger as local-only; capture Windows evidence and CI test-integration as positive disposable DB proof (no demo-host DB without maintainer approval). Open PR from template with SHA-specific Validation ledger and ask Codex to review that head. Red: ledger SHA differs, suite missing or gate unrun claimed as passing. Any later fix or docs commit requires exact-head re-verification and ledger refresh.

## After the implementation tasks: release and closeout

Follow /deploy after maintainer merge/deploy approval. Verify required jobs at exact PR head and deployed master, re-derive version before release, and reconcile the handoff without claiming unverified deploy health. No demo data operations are authorized. Run Step 5d/5e for Codex PR review and revisions.

Checkpoint after at most three tasks and before long verification/review; record state/SHA/evidence. New repo-wide gates go in root regression. D1/D2 are final: retire the never-run E2E spec, and leave audited CI installs and CI type-checks for E2E/load to the follow-up. The dependency lane stays closed.
