# Between sprints: Sprint 154 shipped (v11.128.0), next sprint not planned

**Date:** 2026-12-15
**Outcome:** shipped. No sprint is in flight, and the next one is not planned.
**Branch:** `chore/sprint-154-closeout` from `origin/master` `ca81a827` (fetched 2026-12-15). It holds only this
handoff and the Sprint 154 archive. These post-merge records ride with the next PR: build the next sprint on this
branch, or on a branch made from it. They never go to `master` alone, because every master push is a full deploy.
**Editor:** Claude (post-merge closeout). **Authorization pending:** none. No demo data operation is authorized.

## Sprint 154 closeout (2026-12-15)

- The maintainer merged [PR #357](https://github.com/ravichavali/karmyq/pull/357) from head `9af29aaa` as `ca81a827`
  (v11.128.0) at 19:24 UTC.
- Master CI/CD run [49626868427](https://github.com/ravichavali/karmyq/actions/runs/49626868427) succeeded with 14 of 14
  jobs. They include *Code Scanning Gate (ADR-060)* and *Deploy to Demo*, whose *Health check all services* step
  passed. karmyq.org serves the docs built from `ca81a827`, with the status legend.
- Master CodeQL has no open critical or high alert. The four alerts the maintainer dismissed on the PR (#703, #704,
  #705, #707) were not raised again.
- The Sprint 154 handoff is archived as
  [2026-12-15-sprint-154-adr-status-taxonomy-SHIPPED-v11.128.0.md](archive/2026-12-15-sprint-154-adr-status-taxonomy-SHIPPED-v11.128.0.md).
  Three stale lines are corrected in place there: the verified head is `9af29aaa`, not `d54e12be`; Codex wrote the
  P1-5 fix at the maintainer's direction; and the Code Scanning Gate failed on every PR head until the dismissals.
- Sprint 154 owes no ADR or bug record. It added no ADR: ADR-108 was amended and still reads Implemented. It fixed
  no logged bug.

## Quick Start

1. Confirm live state before trusting this file: `git fetch origin`, `gh pr list`,
   `git log --oneline -3 origin/master`. If `origin/master` has moved past `ca81a827`, merge it into this branch with
   a merge commit, not a rebase.
2. Next chat: plan the next sprint with the `sprint-planning` skill, on this branch. The maintainer picks the scope;
   the open items below are candidates, not authorized work.
3. Name this bundled closeout commit in that sprint's PR body.

## Open items for the maintainer

1. **CodeQL #680 (medium), open on master since 2026-12-04.** The rule is
   `js/shell-command-injection-from-environment`, at `tests/regression/sprint-149-deploy-rollback-point.test.ts:63`.
   The call is `execFileSync(cmd, args, …)`, with an argument array and no shell, behind a guard that refuses a working
   directory inside the checkout. Under the vulnerability SLA (two weeks for any severity), triage is due by
   2026-12-18. The maintainer either dismisses it or asks for a fix; agents never dismiss alerts.
2. **BUG-120 to BUG-133 still read "fixed in Sprint 153 (ADR-111), not yet deployed"** in `docs/BUGS.md` at
   `ca81a827`. #355 was deployed on 2026-12-13. Sprint 154 left this to the maintainer (ruling R9).
3. **ADR-110 still reads Accepted**, in its header and in the index line `docs/adr/README.md:87`, although #354 was
   deployed (merged as `a36684b1` on 2026-12-12).
4. **Demo health.** The scheduled demo-health workflow failed on its last three runs (2026-12-12, 12-13, 12-15).
   Issue #353, still open, names the cause: the guided demo stories are close to deletion. Rotating the stories is a
   demo data operation and needs its own authorization.
5. **No tracked rule makes a review round read the head's CI.** On #357 the Code Scanning Gate was red on five heads
   before anyone read it. `review-response` reads CI only to check another agent's report
   (`.claude/skills/review-response/SKILL.md:64`), and the `sprint-planning` Step 5d packet does not ask for it. One
   possible fix: have Step 5d require `gh run view <id> --json conclusion,jobs` on the head, for both the fix chat
   and the reviewer. The maintainer decides whether to do it and where.
6. **PR template wording.** The *Changes after the tested commit* field invites skipping a re-run. This came from the
   #357 P1-3 sweep and was left to the maintainer.
7. **Carried from #356, not re-checked here:**
   - uppercase links to `claude.md` in 19 files
   - a thin-AGENTS check
   - ADR JSON baseline growth
   - the maintainer's decision on Codex worktree use
   - pre-commit failure-summary truncation
   - an earlier red regression run that did not recur

   This closeout chat itself ran in the client-created worktree `karmyq.worktrees/pr-357-1c41a519`. The branch lives
   in the shared repository.

## Verification references (2026-12-15)

- `gh pr view 357`: `MERGED`, merge commit `ca81a827`.
- `gh run view 49626868427 --json conclusion,jobs`: `success`. It has 14 jobs: 7 non-matrix jobs plus the 7-service
  image matrix, matching `.github/workflows/ci.yml`. All 14 succeeded.
- The CodeQL run on `ca81a827` succeeded. Analyses exist for both `javascript-typescript` and `actions`.
- Open code-scanning alerts on `refs/heads/master`: one, #680 (medium). No alert was created after #707.
- Read-only fetch: `https://karmyq.org/docs/concepts/` returned 200, with build `ca81a827`, `id="status-legend"` and
  the `(6 partial)` chip.
- Not run:
  - the login probe on `karmyq.com/api`, which needs simulation credentials (the deploy job's health step covered
    the services)
  - SSH to the demo host
  - any demo data operation
