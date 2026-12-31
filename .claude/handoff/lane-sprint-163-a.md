# Sprint 163 PR A — who can read and join

**State:** planning PASS at `41ba001a` (3 rounds); ready to build. Claude owns this lane only.
**Base:** `docs/sprint-163-build-start`, the reviewed planning head plus master `891ed622` (v11.133.7) and the lane table; record the exact SHA at branch cut.
**Branch:** `feature/sprint-163-who-can-read-and-join`.

## Quick Start

1. Read this lane, [A spec](../../docs/superpowers/specs/2026-12-30-sprint-163-a-who-can-read-and-join-design.md), [A plan](../../docs/superpowers/plans/2026-12-30-sprint-163-a-who-can-read-and-join.md), and the active router. Confirm live master and PR state.
2. Reuse the branch if present; otherwise cut it from the base above. Invoke `superpowers:subagent-driven-development` or `superpowers:executing-plans`.
3. First unchecked task: migration design and TDD red cases in A plan Tasks 1–2. Checkpoint this lane after at most three tasks and before a long suite or review.

## Ownership and boundaries

Claude edits PR A files only. Codex reviews. A owns the one migration, canonical admission, full-config access, create/Settings truth, inherited split/fusion rules and the split-proposal sibling. `fusionService.ts` and `routes/communities.ts` overlap with C; whichever PR merges second reconciles the member-only role gate and recent-outcome projection, and runs the founder-save/logging-nudge crossing in both orders. No merge or deploy without the maintainer's word; no dependency update or demo data operation. Version is taken from live master at merge time.

## Review packet and verification

Pending. At PR A's first pushed head, request GitHub `@codex review` and one local Codex paste review at the same SHA/time. Record what each found that the other missed; verify, sweep, fix, wait for CI and answer every thread. Record exact commands, exits, jobs and limits in the PR Validation ledger. A P1 in round 3 goes to Ravi.
