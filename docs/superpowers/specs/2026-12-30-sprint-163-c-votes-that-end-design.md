# Sprint 163 PR C: A vote ends on its date — Design Spec

**Date:** 2026-12-30
**Status:** Ready for Step 5c planning review
**Base:** Sprint 163 planning branch, independent of A
**Goal:** A split or fusion vote has one final outcome, even when a vote, deadline and another step cross.

## Decision and clock

Maintainer decision D6 is settled. The database clock is the only authoritative clock. Opening a vote stores `voting_ends_at = clock_timestamp() + interval '7 days'` in its proposal transaction. The value is an exact UTC instant; “closing day” on the page means that displayed local date **and time**, not midnight or an extra whole day. A proposal in `voting` with `clock_timestamp() >= voting_ends_at` becomes `rejected` before any new vote is written. A vote committed before that instant can approve immediately under the existing quorum/weighted-majority rules. Once approved, the deadline never changes it. A vote that starts early but reaches the proposal lock after the deadline is late and refused with 422 and a stable closed-vote code; no tally changes. A failed vote transaction writes neither vote nor status. Proposals already past their date at rollout close by the same rule on first touch and by the scheduled catch-up worker; no special grandfathering.

The lock-owning close operation is idempotent and is called on detail reads, active-proposal lookup before new proposal creation, and a modest scheduled sweep so an unopened page does not stay stale. Both kinds of proposal use the same status policy. A new proposal is allowed as soon as the old one is rejected; the lookup closes an expired vote first under the proposal lock. Only the winning voting→rejected transition publishes a post-commit close notification; repeated reads and sweeps publish nothing. Delivery follows the existing event transport retry contract, and cannot race a successful approval into a rejection. An opened-vote notification says “Vote by [exact localizable timestamp]; open the proposal for its current result,” so the stored notice remains truthful after closing. The close notification says “Voting closed — rejected.” A page before the deadline shows the time remaining and after it shows “Voting closed — rejected” (or “Approved” if it passed first), with voting controls unavailable. A member need not wait for the worker to see the correct state. Guides explain the rejection and replacement path. The notification must never say a rejection occurred merely because a timer was scheduled.

## One transaction per step

Global fusion lock order is community rows in stable UUID order, then proposal row. Before creation locks its target pair, it asks `inFusionPhase` to close any expired proposal involving either party; that helper locks **the old proposal's own pair** in sorted order. Creation then locks its target pair in sorted order, rechecks active proposals and inserts only if neither party is held; if it finds a newly expired candidate, it releases those locks and retries closure rather than locking a third community out of order. An existing-step helper may read the proposal's party IDs optimistically to know which rows to lock, but it must re-read and validate that identity after taking those community locks and the proposal lock. Execute uses the same order; no path takes the proposal lock and then waits on a community row. This prevents create/execute deadlocks and keeps a founder's community-row save in the same order.

Split's existing `inPhase` (`splitsDb.ts:81-89`) holds its proposal row for move, start and vote. Extend it to evaluate the deadline under that lock; route every split close and new-proposal eligibility through the same locked helper. Fusion gets one `inFusionPhase` path in `fusionsDb.ts`: it locks the proposal row, checks expected phase and deadline, and runs the step with only that transaction's query client. Accept, reject, start-vote, vote, execute and expiry close use it, with no route-side status read deciding a write. On a fusion vote, store the vote, read **both** communities' tallies and active member counts, and write approved within this same transaction and proposal lock. Keep the existing party/live-role authorization but revalidate relevant role under the same transaction before a protected write; no stale outside check authorizes a step. Fusion execute may retain its existing body only after refactoring it to accept the already locked transaction client; do not nest another transaction or release the proposal lock. New fusion proposal creation locks both community rows in stable ID order and checks/finishes existing proposals before insertion, so competing creates cannot both claim one community. Publish vote-start, approved and closed notifications after commit, with at-most-once claim for closure.

An expired vote returns a closed result from the locked helper **after committing** the voting→rejected transition; the route then sends 422. It must not throw inside the transaction and roll back the very closure that frees a new proposal. If another caller already closed or approved it, the helper returns that final state without writing a vote or publishing another close event.

## Evolution and UI

The nudge transaction locks the config row, rechecks `evolution_enabled` and the current base values, computes the applied prior/karma result from that current row, writes it and inserts truthful old/new evolution log rows on the **same** client before commit. A damped/no-op log, if retained, also records the locked current value. No log describes a nudge that rolled back or lost a crossing save.

BUG-154: `applyCommunityConfigNudge` rereads and locks the config row before deriving and writing a nudge, on one transaction client; a founder save that crosses it cannot be overwritten by an older computed value. Remove the `trust_path_max_hops` proposal path from the evolution cycle (including the consecutive-direction gate) because no request uses the value; keep the column and readable historical nudge rows. Continue applied prior and karma-share nudges with current values. The existing history reader still renders old hop-limit entries. `FusionTab.tsx` follows the fixed `FissionTab.tsx` pattern: an error leaves controls in place with Retry, overlapping writes serialize through `useExclusiveWrite`, and an older load from another proposal, community, panel or account cannot replace the current one. `useCommunityData` remains the owner of the page's scoped values.

## Tests and red cases

Root DB integration tests use `tests/integration/crossingWrite.ts`: vote versus deadline (including a lock wait), vote versus approving vote, two fusion votes across both tallies, close versus approval, close versus new proposal, competing fusion creates, and founder save versus evolution nudge. Each red case is a late counted vote, a double outcome, a stale overwrite or two active proposals. Time tests set a stored deadline near the controlled DB time or use a DB clock fixture; never rely on a JS clock. Unit tests cover exact boundary and status response. UI tests keep Fusion controls after load/vote failure, serialize steps, and discard stale completion. Notification tests prove one close event and no false rejection after approval. Existing split approval behavior remains green. No new browser or capture machinery; builder visually checks Fusion and Split at desktop and mobile width.

## Files and docs

`services/community-service/src/database/{splitsDb,fusionsDb}.ts`, `routes/{splits,fusions}.ts`, `services/fusionService.ts`, reputation `communityEvolutionDb.ts` and `communityEvolutionService.ts`, notification subscriber and event route inventory, `FusionTab.tsx`, tests, service `CONTEXT.md`, `services/registry.json`, ADR-057/058 amendments and `docs/guides/community-fission.md`/fusion guide. `fissionService.ts` need not change. BUG-155 records split withdrawal before voting as out of scope; do not add its UI or API.

## Critical implementation notes

1. Compare the deadline with the database clock **inside** the proposal-row transaction; a late vote writes nothing.
2. Expiry rejects only a still-voting proposal. Approval is immediate and final; closing is idempotent and frees proposal creation.
3. Every fusion step uses `inFusionPhase`; both communities' tallies and approval are in its one locked transaction.
4. A nudge reads the current config while holding its row lock; stop new hop-limit nudges but keep their history.
5. Error UI retains actions and Retry; async completions belong only to the requesting account, community and panel.

## Planning review

| Round | Result | Rule, sweep and disposition |
| --- | --- | --- |
| Self-audit | Eleven findings addressed before first push | Correct questionnaire column; close generic cap writer; align fusion lock order; log current nudge values; enumerate shared files; use 403 precedent; separate quality/final/PR tasks; prove founder save/leave crossing; scope the public-listing review exception; point to precreated lane files; resolve every shared-file overlap. Code evidence and planned red tests are in the corresponding sections. Existing row-lock and migration-applier gotchas cover the traps. |
