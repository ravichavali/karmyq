# Sprint 163 PR A — who can read and join

**State:** [PR 379](https://github.com/ravichavali/karmyq/pull/379) is open (2026-12-31). Codex's first GitHub review found 2 P1, both fixed; its second reads only the fixes. Claude owns this lane only.
**Base:** `docs/sprint-163-build-start` at `5d33210a`: the reviewed planning head `41ba001a` plus master `891ed622` (v11.133.7) and the lane table, checked to hold documents only.
**Branch:** `feature/sprint-163-who-can-read-and-join`.

## Quick Start

1. Read this lane, [A spec](../../docs/superpowers/specs/2026-12-30-sprint-163-a-who-can-read-and-join-design.md), [A plan](../../docs/superpowers/plans/2026-12-30-sprint-163-a-who-can-read-and-join.md), and the active router. Confirm live master and PR state.
2. Reuse the branch if present; otherwise cut it from the base above. Invoke `superpowers:subagent-driven-development` or `superpowers:executing-plans`.
3. Done: plan Tasks 1 to 8, and Task 9 up to the push. Next: handle what the reviews find, then ask the maintainer about the merge.

## Decisions while building

- Approval is needed whenever `access_type` is not `public`, an old NULL included, everywhere: that is how the join route already read it. The migration's copies follow the same rule.
- A full community refuses a request to join too, as before: staff could not approve it.
- Copying a configuration leaves out the six withdrawn settings as well as the join rule and cap.
- The join question and the size moved to the create page's last step, after the template or the setup answers, so the founder sees and settles the values that count.
- In Settings the founder has one Save: join rule, cap and configuration go in one request and are stored together or not at all.
- Two joins can no longer stand side by side past the community lock, so the Sprint 145 and 147 race tests watch the community lock instead of the member insert.
- A split locks the parent community and a merge locks both, in id order. The self-review found that they read the rule without a lock, so a founder's save could land in between.

## Checks

Run on a Linux cloud copy with Node 24, the lockfile's packages installed without install scripts, throwaway PostgreSQL 15 databases, Redis and the services started from source. Exact commands, counts and the SHA are in the PR's Validation ledger.

- Not run here: the browser (e2e) suite; the `sprint-133-pr-q` test that needs the real notification container, which CI runs; native mobile builds (no mobile code changes); `/simplify`, `/code-review`, `/security-review` and the process reviewer as separate agents. Those four were done by hand, as the maintainer chose for an earlier sprint.
- `services/social-graph-service/tests/integration/invitations.test.ts` and `paths.test.ts` can't compile, on master too: their import paths are wrong, and no script runs them.

## Ownership and boundaries

Claude edits PR A files only. Codex reviews. A owns the one migration, canonical admission, full-config access, create/Settings truth, inherited split/fusion rules and the split-proposal sibling. `fusionService.ts` and `routes/communities.ts` overlap with C; whichever PR merges second reconciles the member-only role gate and recent-outcome projection, and runs the founder-save/logging-nudge crossing in both orders. No merge or deploy without the maintainer's word; no dependency update or demo data operation. Version is taken from live master at merge time.

## Review packet and verification

Round 1 at `6d2368ef` (GitHub), rule and sweep for each:

- *A migration that switches something off goes by what it takes away, not by a list of what still works.* It would have switched off an admin's own question about feed weights or providers. The list is gone; a question stops being asked only when withdrawn settings were all it set. Nothing else in the diff classifies settings that way. No gotcha entry: the integration test covers the one place.
- *A test looks at its own fixture.* The public-listing test could fall back to another community. It now requires its public, hybrid and members-only fixtures. No other test in the repository has such a fallback.
- The code scanner reported 11 lines, all in tests. Four were edited request lines, now put back. Seven (a test app without rate limits, migration files run by a test) wait for the maintainer's dismissal, as in earlier sprints.

At PR A's first pushed head, request GitHub `@codex review` and one local Codex paste review at the same SHA/time. Record what each found that the other missed; verify, sweep, fix, wait for CI and answer every thread. Record exact commands, exits, jobs and limits in the PR Validation ledger. A P1 in round 3 goes to Ravi.
