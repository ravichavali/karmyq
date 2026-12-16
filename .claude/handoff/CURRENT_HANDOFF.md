# Sprint 156: Safe, trustworthy verification — planning review round 2 pending

**Date:** 2026-12-16
**Branch:** feature/sprint-156-verification-reliability, based on origin/master 46e2ca0b
**Status:** Scope approved: BUG-139–141 plus pre-commit failure diagnostics and named CI suite evidence. Claude round 1 FAIL (3 P1); revisions prepared for full round 2. No implementation.
**Roles:** Codex plans → Claude reviews plan → Claude implements → Codex reviews PR. Claude work after renewal Dec 17, 5 PM Pacific. E2E fixture disposition and audited install boundary remain pending; see the spec. Maintainer controls merge/deploy.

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

- Reset isolation has two independent checks: default Jest excludes the reset directory; explicit Jest rejects a missing dedicated URL before Pool creation and rejects an absent or mismatched provisioning marker after read-only connection but before any fixture or reset write. Both pools use the same validated URL; never fall back to DATABASE_URL.
- The reset runs last in CI via its dedicated config; ordinary integration, coverage, watch and TDD must not discover it. Negative proofs use mocks or selection only; CI's disposable database provides the positive proof.
- Named suite expectations are the requested exact paths written once at the call site and passed to Jest with --runTestsByPath; do not derive them from Jest discovery.
- Resolve review gates before committing the handoff and verifying the final head. Pending checks are not passes.

**Step 5b self-audit (round 2 revision of 273f1b70):** checked citations and path inventory, split selection/proof, reviewed red cases, checked exact-head gate ordering, and marked pending policy decisions. No fresh-context subagent pass: this draft adds no production schema/migration, dependency edits or security gate; E2E dependency changes are pending. Verified with local Jest --listTests --runTestsByPath: the existing reset path is listed without an ignore pattern and omitted with one. No suite executed. The new config, target marker, Windows behavior and CI execution are implementation checks, not planning passes.

## Carry-forward

Sprint 155 appears on local origin/master at 46e2ca0b (#358); live deploy and alert state unverified. The prior record is retained under [archive](archive/2026-12-16-sprint-155-community-decay-settings-merge-record.md); its pre-merge instructions are historical, not current actions. BUG-134–138, BUG-142 and broader Ideas tooling are outside Sprint 156. The archive retains the prior demo-health and alert leads; re-verify separately rather than assume they are current.

## Next-chat prompt — Claude, full planning review round 2

Review round 2 of Sprint 156 for Karmyq on feature/sprint-156-verification-reliability at the pushed SHA supplied in the review message. Confirm the SHA. Review read-only, no changes. Follow claude.md Setup for missing capabilities and report checks not run separately.

Read the spec, plan and handoff at that SHA, and sprint-planning Steps 4, 5, 5b, 5c and 5e. Earlier findings and fixes are in the spec's planning-review table. Do not re-raise a fixed finding unless the fix is wrong. Check each rule and sweep for missed siblings: reset discovery/marker/write ordering; DB-WIP and doc inventory; gate/commit/verification order; exact named-suite paths and pending E2E decisions.

Full review: report every finding with severity, file:line evidence and suggested fix. P1 means wrong build, broken test/gate or skipped required process; P2/P3 mean smaller issues. End PASS or FAIL and P1 count. Do not implement yet.
