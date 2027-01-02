# Sprint 163 PR C — votes that end

**State:** merged and deployed. [PR #380](https://github.com/ravichavali/karmyq/pull/380) went to master as squash `8801743e` on 2026-12-30 (v11.133.8), an admin merge on the maintainer's explicit word. Every CI job on that commit passed, Deploy to Demo succeeded and its health check passed for every service. (Dependabot's own update job for `glob` failed on the same commit; it is not part of the pipeline.)
**Base:** `docs/sprint-163-build-start` at `5d33210af0f05dccaa6848e5b683860d30293ad2`: the reviewed planning head plus master `891ed622` (v11.133.7) and the lane table. This lane's version is v11.133.8, unless A merges first.
**Branch:** `feature/sprint-163-votes-that-end`.

## Quick Start

1. Nothing is left to build here. [C spec](../../../docs/superpowers/specs/2026-12-30-sprint-163-c-votes-that-end-design.md), [C plan](../../../docs/superpowers/plans/2026-12-30-sprint-163-c-votes-that-end.md); the Validation ledger and Review packet are in the pull request.
2. **PR A (#379) merges second:** follow "For the second of A and C to merge" below.
3. **Screens:** not checked yet. The maintainer has no local environment (said 2026-12-30), so the pull request's steps, which need a local database, don't apply. The check runs on the demo in two test communities: an open split vote, a declined merge, a failed vote while offline, and the closing itself seven days after the votes open.
4. **Maintainer, to decide:** BUG-156 (how a merge counts a member of both communities, and votes of members who left). **Follow-ups:** BUG-157 (other notices that a retried event can repeat); the admin role check inside `executeSplit`'s transaction, if PR A did not add it.
5. This record rides with the next Sprint 163 branch. A docs-only push to master would deploy again.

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

The rule, sweep and check for each are in the PR's Review packet. Round 2 read only the changes since `1186002a`, at `c961e7cd`: PASS, no findings.

## Review packet and verification

- New database tests before round 1: 36, of which 28 fail on the base `5d33210a` and all pass on this branch (services run from source against Postgres 16 and Redis).
- Not run in the builder's container: one Sprint 133 queue test that asks Docker for container addresses (CI runs it), and the Windows Chrome screens (the maintainer's step before merge; steps in the PR).
- Full suite, type checks and gates, with their exact SHA: the PR's Validation ledger.
