# Sprint 163 PR C — votes that end

**State:** built, tested and self-reviewed; its PR and GitHub Codex review come next (the PR's Review packet holds the live state). Claude owns this lane only.
**Base:** `docs/sprint-163-build-start` at `5d33210af0f05dccaa6848e5b683860d30293ad2`: the reviewed planning head plus master `891ed622` (v11.133.7) and the lane table. This lane's version is v11.133.8, unless A merges first.
**Branch:** `feature/sprint-163-votes-that-end`.

## Quick Start

1. Read this lane, [C spec](../../docs/superpowers/specs/2026-12-30-sprint-163-c-votes-that-end-design.md), [C plan](../../docs/superpowers/plans/2026-12-30-sprint-163-c-votes-that-end.md), and the active router. Confirm live master and PR state.
2. Reuse the branch if present; otherwise cut it from the base above. Invoke `superpowers:subagent-driven-development` or `superpowers:executing-plans`.
3. Tasks 1 to 10 of the C plan are done. Next: Task 11 (PR and review). Read the PR for the open round, then answer each finding under Steps 5d to 5f.

## Ownership and boundaries

Claude edits PR C files only. Codex reviews. C owns split/fusion deadline and locked steps, BUG-151/154, notification wording, ADR-057/058 and fission/fusion guides. C edits `fusionService.ts` to thread execution through the proposal lock; A edits it for inherited rule. C also edits `routes/communities.ts` to close expired proposals and show recent member-only outcomes, with whichever PR merges second reconciling A's role gate; `fissionService.ts` stays with A. A and C may be open together; the second merger merges live master and re-verifies both shared files. No merge or deploy without the maintainer's word; no dependency update or demo data operation.

## What changed from the plan

- The phase, deadline and tally policy of both kinds is one new file, `services/community-service/src/database/voting.ts`; `inPhase` and `inFusionPhase` are thin wrappers.
- The database clock is read in its own statement after the lock. In the locking statement it is evaluated before the wait (checked on Postgres 16; recorded in `docs/gotchas/a-check-outside-the-row-lock-lets-writes-cross.md`).
- The sweep takes 50 splits and 50 fusions a pass, so the plan's limit of 100 holds and neither kind can starve the other.
- A nudge also checks its 30-day cooldown again under the lock (round 3 build note 4).
- Found and not changed: BUG-156 (one vote for a member of both communities; votes of members who left).

## For the second of A and C to merge

Take live master with a merge commit, combine A's role gate with C's proposal block in `routes/communities.ts` (`GET /:id`), keep `executeFusion` inside `inFusionPhase` with A's inherited rule on the same `q`, rerun both PRs' tests, and check a founder's save against a logging nudge in both commit orders with A's community lock (`tests/integration/sprint-163-evolution-crossing.integration.test.ts` has C's half). Bump from live master's version.

## Self-review before the PR

`/code-review` (high) over the whole branch found 7 points. Fixed here: a publish cut off by a shutdown; a detail whose phase and time left came from two statements; tabs and menus that kept the old phase after a vote ran out on an open page; refusals without an error code. Recorded: a merge is counted when someone votes, never at closing (ADR-057 and BUG-156). Left out: BUG-156 itself, and `executeSplit`, which checks membership but not the admin role inside its transaction (`fissionService.ts` stays with A). `/simplify` and `/security-review` were done by hand: neither can start here, because the session doesn't begin inside the checkout.

## Codex round 1 (at `1186002a`): 2 P1, both confirmed and fixed

1. The page's `refetchCommunity` dropped the option of a refresh nobody asked for, so an automatic one that failed offline replaced the page with an error.
2. A vote's notice was sent again to members already told when its queue job was retried. New gotcha; siblings on master are BUG-157.

The rule, sweep and check for each are in the PR's Review packet. Round 2 reads only the changes since `1186002a`.

## Review packet and verification

- New database tests before round 1: 36, of which 28 fail on the base `5d33210a` and all pass on this branch (services run from source against Postgres 16 and Redis).
- Not run in the builder's container: one Sprint 133 queue test that asks Docker for container addresses (CI runs it), and the Windows Chrome screens (the maintainer's step before merge; steps in the PR).
- Full suite, type checks and gates, with their exact SHA: the PR's Validation ledger.
