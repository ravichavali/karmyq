# Sprint 156: Safe, trustworthy verification — planning review pending

**Date:** 2026-12-16
**Branch:** feature/sprint-156-verification-reliability, based on origin/master 46e2ca0b
**Status:** Scope approved: BUG-139–141 plus pre-commit failure diagnostics and named CI suite evidence. No implementation.
**Roles:** Codex plans → Claude reviews plan → Claude implements → Codex reviews PR. Claude work after renewal Dec 17, 5 PM Pacific. Maintainer controls merge/deploy.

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

- Never exercise a reset on developer, demo, or production data, even to prove the red case. Use a DB-free negative check and a disposable positive fixture.
- Keep broad TDD, explicit destructive integration and blocking integration selection distinct; a rename is not coverage unless CI still executes the suite.
- Evidence checks fail closed and consume current runner output, not a second handwritten suite map. Do not use origin/master inside regression tests running in PR CI.
- Pending verification is not a pass: capture exact commands, suite evidence and platform in the PR Validation ledger.

## Carry-forward

Sprint 155 appears on local origin/master at 46e2ca0b (#358); live deploy and alert state unverified. The prior record is retained under [archive](archive/2026-12-16-sprint-155-community-decay-settings-merge-record.md); its pre-merge instructions are historical, not current actions. BUG-134–138, BUG-142 and broader Ideas tooling are outside Sprint 156. The archive retains the prior demo-health and alert leads; re-verify separately rather than assume they are current.

## Next-chat prompt — Claude, planning review round 1

Review the committed Sprint 156 branch head read-only. Confirm SHA. Read this handoff, linked spec and plan, and sprint-planning Steps 4, 5, 5b, 5c and 5e. Check claims against the repository, including ordinary/direct Jest selection, database isolation, type-check coverage and proof that a missing named suite fails. Report each finding with severity, file:line and smallest fix; P1 means a wrong build, broken gate or missing required process. Separately report unrun checks. End PASS or FAIL and P1 count. Do not implement yet.
