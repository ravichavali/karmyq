# Sprint 163 PR C — votes that end

**State:** queued until Step 5c planning PASS; then Claude owns this lane only.
**Base:** reviewed `docs/sprint-163-community-rules` head; record exact SHA at branch cut.
**Branch:** `feature/sprint-163-votes-that-end`.

## Quick Start

1. Read this lane, [C spec](../../docs/superpowers/specs/2026-12-30-sprint-163-c-votes-that-end-design.md), [C plan](../../docs/superpowers/plans/2026-12-30-sprint-163-c-votes-that-end.md), and the active router. Confirm live master and PR state.
2. Reuse the branch if present; otherwise cut it from the reviewed planning SHA. Invoke `superpowers:subagent-driven-development` or `superpowers:executing-plans`.
3. First unchecked task: DB clock/locking TDD red cases in C plan Task 1. Checkpoint this lane after at most three tasks and before a long suite or review.

## Ownership and boundaries

Claude edits PR C files only. Codex reviews. C owns split/fusion deadline and locked steps, BUG-151/154, notification wording, ADR-057/058 and fission/fusion guides. C edits `fusionService.ts` to thread execution through the proposal lock; A edits it for inherited rule. C also edits `routes/communities.ts` to close expired proposals and show recent member-only outcomes, with whichever PR merges second reconciling A's role gate; `fissionService.ts` stays with A. A and C may be open together; the second merger merges live master and re-verifies both shared files. No merge or deploy without the maintainer's word; no dependency update or demo data operation.

## Review packet and verification

Pending. GitHub Step 5d review at exact pushed SHA, builder verification and Step 5e sweeps, CI job inventory and PR Validation ledger. A P1 in round 3 goes to Ravi.
