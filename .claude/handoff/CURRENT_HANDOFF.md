# Sprint 156: Safe, trustworthy verification — planning review round 3 pending

**Date:** 2026-12-16
**Branch:** feature/sprint-156-verification-reliability, based on origin/master 46e2ca0b
**Status:** Scope approved: BUG-139–141 plus pre-commit failure diagnostics and named CI suite evidence. Claude round 1 FAIL (3 P1), round 2 FAIL (1 P1); revisions prepared for P1-only round 3. No implementation.
**Roles:** Codex plans → Claude reviews plan → Claude implements → Codex reviews PR. Claude work after renewal Dec 17, 5 PM Pacific. E2E fixture disposition and audited E2E/load install boundary remain pending; see the spec. Maintainer controls merge/deploy.

## Goal

Make routine verification safe for developer data and ensure its results name failures and prove required suites ran.

- [Design spec](../../docs/superpowers/specs/2026-12-16-sprint-156-verification-reliability-design.md)
- [Implementation plan](../../docs/superpowers/plans/2026-12-16-sprint-156-verification-reliability.md)

## Quick Start

1. Claude: read this handoff, then the spec and plan at the committed branch head; review only, not implementation. Follow sprint-planning Steps 5b, 5c and 5e.
2. Run `git rev-parse HEAD` and `git status -sb`; confirm the review SHA, read-only. Fetch the named branch if reviewing on another checkout. Do not branch from local master.
3. After plan PASS, Claude opens a fresh execution chat on the same branch, reads the plan and scoped local context, then runs one graph impact on final file-map paths. Invoke superpowers:subagent-driven-development or superpowers:executing-plans. Checkpoint after at most three tasks and before long runs/review; record task/state/SHA/evidence.
4. Codex reviews the implementation at the PR head. No merge or demo data work authorized by this handoff.

## Critical implementation notes

- Reset isolation has two independent checks: default Jest excludes the reset directory; explicit Jest rejects a missing dedicated URL before Pool creation and rejects an absent or mismatched provisioning marker after read-only connection but before any fixture or reset write. Every reachable pool uses the validated URL. Dedicated Jest setup validates before any service import, then assigns DATABASE_URL and clears DB_HOST, DB_PORT, DB_NAME, DB_USER and DB_PASSWORD; DATABASE_URL is output only, never a target fallback. Provision the marker at run time in its own schema outside MANAGED_SCHEMAS; never add it to migrations, init.sql or TABLE_POLICY.
- The reset runs last in CI via its dedicated config; ordinary integration, coverage, watch and TDD must not discover it. Negative proofs use mocks or selection only; CI's disposable database provides the positive proof.
- Named suite expectations are the requested exact paths written once at the call site and passed to Jest with --runTestsByPath; do not derive them from Jest discovery.
- Resolve review gates before committing the handoff and verifying the final head. Pending checks are not passes.

**Step 5b self-audit (round 3 revision of 62986c2c):** checked the ADR-104 output contract and existing regression fixture, catalog marker placement, service-import pool wiring, E2E/load dependency manifests and file map. Dedicated Jest discovery with/without an ignore was verified in earlier rounds; no suite or database ran. No dependency edits are authorized in this draft; if authorized later, run the fresh-context audit before proceeding with the affected design.

## Carry-forward

Sprint 155 appears on local origin/master at 46e2ca0b (#358); live deploy and alert state unverified. The prior record is retained under [archive](archive/2026-12-16-sprint-155-community-decay-settings-merge-record.md); its pre-merge instructions are historical, not current actions. BUG-134–138, BUG-142 and broader Ideas tooling are outside Sprint 156. The archive retains the prior demo-health and alert leads; re-verify separately rather than assume they are current.

## Next-chat prompt — Claude, P1-only planning review round 3

Review round 3 of Sprint 156 for Karmyq on feature/sprint-156-verification-reliability at the pushed SHA supplied in the review message. Confirm the SHA. Review read-only, no changes. Follow claude.md Setup for missing capabilities and report checks not run separately.

Read the spec, plan and handoff at that SHA, and sprint-planning Steps 4, 5, 5b, 5c and 5e. Earlier findings and fixes are in the spec's planning-review table. Do not re-raise a fixed finding unless the fix is wrong. Check each rule and sweep for missed siblings: bounded diagnostics and ADR-104's existing test; unmanaged runtime marker and import-time pool wiring; separate E2E/load dependency boundaries; file map and both Sprint 140 reversals.

Return PASS unless you find a P1: a wrong build, broken test/gate or skipped required process. On PASS list P2/P3 items only as implementation notes. On FAIL report only P1s with file:line evidence and the smallest fix. End PASS or FAIL and P1 count. Do not implement yet.
