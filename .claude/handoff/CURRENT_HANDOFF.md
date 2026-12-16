# Sprint 156: Safe, trustworthy verification — ready to execute

**Date:** 2026-12-16
**Branch:** feature/sprint-156-verification-reliability, based on origin/master 46e2ca0b
**Status:** Planning complete: Claude round 3 PASS, 0 P1. D1 retires the never-run schema-management E2E spec; D2 limits CI type-checking to the root test project and keeps E2E/load checks local-only. No implementation yet.
**Roles:** Codex planned; Claude reviewed and implements after the December 17, 5 PM Pacific renewal; Codex reviews the implementation. Maintainer controls merge/deploy.

## Goal

Make routine verification safe for developer data and ensure its results name failures and prove required suites ran.

- [Design spec](../../docs/superpowers/specs/2026-12-16-sprint-156-verification-reliability-design.md)
- [Implementation plan](../../docs/superpowers/plans/2026-12-16-sprint-156-verification-reliability.md)

## Quick Start

1. After December 17, 5 PM Pacific, Claude opens a fresh execution chat in Karmyq on `feature/sprint-156-verification-reliability`. Run `git status -sb` and `git rev-parse HEAD`; confirm the pushed closeout head and clean or understood state. Reuse this branch.
2. Read this handoff, the linked spec and plan. Invoke `superpowers:subagent-driven-development`.
3. Start at **Task 1**: bootstrap, read scoped context/gotchas, run graph impact for the file map, and capture baselines without executing reset. Apply D1/D2 and build notes at their tasks, not before.
4. Checkpoint at most every three tasks and before long verification or review. Record state/SHA/evidence. Claude opens the PR for Codex review after final exact-head verification. No merge/deploy or demo data authorization.

## Critical implementation notes

- Reset isolation has two independent checks: default Jest excludes the reset directory; explicit Jest rejects a missing dedicated URL before Pool creation and rejects an absent or mismatched provisioning marker after read-only connection but before any fixture or reset write. Every reachable pool uses the validated URL. Dedicated Jest setup validates before any service import, then assigns DATABASE_URL and clears DB_HOST, DB_PORT, DB_NAME, DB_USER and DB_PASSWORD; DATABASE_URL is output only, never a target fallback. Provision the marker at run time in its own schema outside MANAGED_SCHEMAS; never add it to migrations, init.sql or TABLE_POLICY.
- The reset runs last in CI via its dedicated config; ordinary integration, coverage, watch and TDD must not discover it. Negative proofs use mocks or selection only; CI's disposable database provides the positive proof.
- Named suite expectations are the requested exact paths written once at the call site and passed to Jest with --runTestsByPath; do not derive them from Jest discovery.
- Resolve review gates before committing the handoff and verifying the final head. Pending checks are not passes.

**Step 5b self-audit:** planning review: 3 rounds, PASS at 1a7428ff, 4 build notes; maintainer decisions D1/D2 applied 2026-12-16

## Build notes from Claude's round 3 (non-blocking)

1. Use a CommonJS async function export for Jest setupFiles: TypeScript `export = async () => {...}` or equivalent .js. Whether a TypeScript default export is awaited is UNVERIFIED; a real dedicated run with no target must fail, not pass.
2. Update the pre-commit fixture to use real `FAIL tests/x.test.ts` headers, `●` failure blocks and passing lines containing “failed.” Keep the existing 43-line bound; header + 25 diagnostics + 15 tail lines + log path totals at most 42.
3. Save the complete failure log in a temp directory outside the checkout so it does not dirty the tree. Print the path.
4. Bound the dedicated reset CI step with `timeout-minutes: 20`, as for ordinary integration, after wiring marker provisioning and the evidence wrapper.

## Carry-forward

Sprint 155 appears on local origin/master at 46e2ca0b (#358); live deploy and alert state unverified. The prior record is retained under [archive](archive/2026-12-16-sprint-155-community-decay-settings-merge-record.md); its pre-merge instructions are historical, not current actions. BUG-134–138, BUG-142 and broader Ideas tooling are outside Sprint 156. The archive retains the prior demo-health and alert leads; re-verify separately rather than assume they are current.

## Next-chat prompt — Claude execution

After the December 17, 5 PM Pacific renewal, execute Sprint 156 on `feature/sprint-156-verification-reliability` at the pushed closeout SHA. First run `git status -sb` and `git rev-parse HEAD`, then follow this handoff and open the linked plan. Invoke `superpowers:subagent-driven-development` and start Task 1. Planning review is closed (PASS at 1a7428ff); apply D1/D2 and the four build notes during implementation. Checkpoint with evidence and open the PR for Codex review; keep E2E/load ledger rows local-only. No merge, deploy, or demo data operations without maintainer authorization.
