# Sprint 163 PR A — who can read and join

**State:** building (2026-12-31). Database, server, screens and guides are written; tests come next. Claude owns this lane only.
**Base:** `docs/sprint-163-build-start` at `5d33210a`: the reviewed planning head `41ba001a` plus master `891ed622` (v11.133.7) and the lane table, checked to hold documents only.
**Branch:** `feature/sprint-163-who-can-read-and-join`.

## Quick Start

1. Read this lane, [A spec](../../docs/superpowers/specs/2026-12-30-sprint-163-a-who-can-read-and-join-design.md), [A plan](../../docs/superpowers/plans/2026-12-30-sprint-163-a-who-can-read-and-join.md), and the active router. Confirm live master and PR state.
2. Reuse the branch if present; otherwise cut it from the base above. Invoke `superpowers:subagent-driven-development` or `superpowers:executing-plans`.
3. Done: plan Tasks 1, 3, 4, 5, 6 and 7 in code and guides. Next: Task 2 and 8 tests, then the gates (Task 9). Checkpoint this lane after at most three tasks and before a long suite or review.

## Decisions while building

- Approval is needed whenever `access_type` is not `public`, an old NULL included, everywhere: that is how the join route already read it. The migration's copies follow the same rule.
- A full community refuses a request to join too, as before: staff could not approve it.
- Copying a configuration leaves out the six withdrawn settings as well as the join rule and cap.
- The join question and the size moved to the create page's last step, after the template or the setup answers, so the founder sees and settles the values that count.
- In Settings the founder has one Save: join rule, cap and configuration go in one request and are stored together or not at all.
- Two joins can no longer stand side by side past the community lock, so the Sprint 145 and 147 race tests watch the community lock instead of the member insert.

## Checks not run here yet

- Jest, type checks and builds: this checkout has no installed packages; the install waits for the maintainer's OK. The migration was proven with both appliers on throwaway PostgreSQL 15 databases (an old-shape one and a fresh one), and the drift check passed.

## Ownership and boundaries

Claude edits PR A files only. Codex reviews. A owns the one migration, canonical admission, full-config access, create/Settings truth, inherited split/fusion rules and the split-proposal sibling. `fusionService.ts` and `routes/communities.ts` overlap with C; whichever PR merges second reconciles the member-only role gate and recent-outcome projection, and runs the founder-save/logging-nudge crossing in both orders. No merge or deploy without the maintainer's word; no dependency update or demo data operation. Version is taken from live master at merge time.

## Review packet and verification

Pending. At PR A's first pushed head, request GitHub `@codex review` and one local Codex paste review at the same SHA/time. Record what each found that the other missed; verify, sweep, fix, wait for CI and answer every thread. Record exact commands, exits, jobs and limits in the PR Validation ledger. A P1 in round 3 goes to Ravi.
