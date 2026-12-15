# Sprint 155: Community decay settings that scoring honours — PLANNING (review round 1 next)

**Date:** 2026-12-15
**Status:** spec, plan and handoff drafted by Claude; waiting for Codex planning review round 1. No code written.
**Branch:** `feature/sprint-155-community-decay-settings`, made from `chore/sprint-154-closeout` (`88f10483`), which
is `origin/master` `ca81a827` plus the Sprint 154 closeout commit. That commit rides with this sprint's PR; name it in
the PR body.
**Version:** v11.128.0 → v11.129.0 (re-derive from `origin/master` at merge time).
**Editor:** Claude (planning). **Next editor:** Codex (plan review, read-only), then Codex (implementation).
**Authorization pending:**
- Merge, which waits for the maintainer's explicit word.
- D9: the migration changes stored values on the demo at deploy. This may be authorized together with the merge.

No other demo data operation, and no demo data read, is authorized.

## Sprint goal

Every decay setting a community can see is the setting its scores use, with today's behaviour preserved at deploy,
and a merged community's bonds keep their carried strength (BUG-118, BUG-119), plus four ride-alongs.

- **Spec:** [docs/superpowers/specs/2026-12-15-sprint-155-community-decay-settings-design.md](../../docs/superpowers/specs/2026-12-15-sprint-155-community-decay-settings-design.md)
  (maintainer decisions D1–D9, verified current state, design, acceptance)
- **Plan:** [docs/superpowers/plans/2026-12-15-sprint-155-community-decay-settings.md](../../docs/superpowers/plans/2026-12-15-sprint-155-community-decay-settings.md)
  (13 tasks)

## Sprint workflow (maintainer, 2026-12-15)

1. Claude plans (done: this commit).
2. Codex reviews the plan: at most three rounds, under `sprint-planning` Step 5c. Rounds 1–2 are full; round 3 is
   P1-only. A P1 still open after round 3 goes to the maintainer with a recommendation; there is no round 4.
3. Codex implements the plan on this branch and opens the PR.
4. Claude reviews the PR: at most three rounds, under Step 5d. Round 1 is full; rounds 2–3 are P1-only. **Every
   non-P1 finding is logged as a bug in `docs/BUGS.md`**, the maintainer's rule for this sprint, which replaces Step
   5d's "fix when cheap or list as follow-ups". A P1 still open after round 3 goes to the maintainer.
5. Merge only on the maintainer's explicit approval.

The maintainer sizes sprints large on purpose. Bundle what they pick; add nothing they did not.

## Maintainer decisions (2026-12-15), summarized

D1 scope and ride-alongs · D2 karma: migrate 0/NULL to 180 days, then honour it (0 = no decay) · D3 the trust setting
drives bond fading, relabelled "Bond half-life" · D4 migrate each community's bond value to today's effective
half-life; questionnaire answers 30/60/180 · D5 keep the Settings form and make it save, in days · D6 any live admin
may save it there; the config editor stays creator-only · D7 fusion carries 70% of present strength, summed per pair
· D8 forward only, with no repair of earlier merges · D9 the migration's demo data change needs authorization. The
full text is in the spec.

## Quick Start

**Now: Codex planning review round 1.** Paste the review prompt at the end of this file into Codex.

**After the review passes (Codex implementing):**

1. Read this handoff, then the spec, then the plan.
2. Reuse `feature/sprint-155-community-decay-settings`. Run `git fetch origin`; if `origin/master` has moved past
   `ca81a827`, merge it in with a merge commit, never a rebase. Never branch off a stale local master.
3. Open the plan: `docs/superpowers/plans/2026-12-15-sprint-155-community-decay-settings.md`. Work task by task. A
   Claude implementer invokes `superpowers:subagent-driven-development` (or `superpowers:executing-plans`); there is
   no `/execute-plan` command.
4. Checkpoint after every group of at most 3 tasks, and before any long-running suite or review: commit, and update
   the task table below (task, state, SHA, evidence). Say what you are waiting on. A mid-sprint pickup reads this
   handoff, never `git log`.

## Critical implementation notes (verbatim from the spec)

1. **Migration shape.** No `BEGIN`/`COMMIT`; one `DO $migration$` block; replay-safe. The two per-community data steps
   are guarded on the column's old default, so a replay never overwrites a later admin choice. The template and
   questionnaire updates are not guarded, because CI's replay re-inserts the old rows first. `CREATE OR REPLACE VIEW` appends
   `carried_weight` as the view's last column. Run the `migration-validator` agent (or apply its file directly)
   before committing. Regenerate `init.sql` through the workflow; never hand-edit it.
2. **Today's behaviour is the baseline.** At deploy, no member's karma and no bond's strength changes: karma 180 days
   (equal to today's `6 * 30` days), bonds at their current effective half-life. Prove it with exact values before and
   after the migration on the same fixture rows.
3. **One store per setting.** Karma: `community_configs.karma_decay_half_life_days`. Bonds:
   `community_configs.trust_decay_half_life_days`. Nothing reads `communities.settings.reputation_half_life_months` or
   a community row's `trust_decay_config.base_half_life_days` after this PR. Each platform default is one named
   constant per workspace, equal to the column default.
4. **0 means no decay for karma only.** Bond half-life has a floor of 30 (the column check); 0 is invalid there.
5. **`carried_weight` is part of every recompute.** Every writer listed under *Current state* includes it. The pure
   `computeRawWeight` takes it with no default. The fixture projection stays equivalent (its carried weight is 0).
6. **Fusion writes one row per pair** from `trust_edges_live` `current_weight`, read inside the fusion transaction.
   Stability is the higher of the two; the clock starts at the merge. The 0.70 factor stays `TRUST_CARRY_FACTOR`.
7. **The trust score's rating fade is out of scope.** `feedbackDb.ts` keeps its six-month half-life, so the
   trust-metric twin (`docs/gotchas/trust-metric-sql-has-a-typescript-twin.md`) is untouched. If a change reaches
   `getTrustMetrics` or `updateTrustScore`'s metric SQL, change `standingPreview.ts` in the same PR.
8. **Retired fields fail loudly.** The settings PATCH rejects the three retired karma fields, and the decay-config PUT
   rejects `baseHalfLifeDays`, each with a 400 and an error code. The Settings form sends an explicit field list.
9. **Live admin checks.** The settings routes already re-derive the admin role from `communities.members` on every
   call (ADR-102). Keep that; never read the JWT `communities` claim for these decisions.
10. **Every ADR edit changes its generated page hash.** `tests/regression/sprint-151-adr-nav.test.ts:273-280` compares
    every ADR page with `tests/fixtures/sprint-151/adr-json-baseline.json`. Rehash exactly the ADR pages this PR
    changes (011, 044, 056, 058, 110), list them under `amendedBySprint155`, and keep the 106-file count. ADR-112 is
    new and not in the baseline.
11. **Tests that pin old values change with the code.** `services/reputation-service/tests/regression/sprint-112-reputation-boundary.test.ts:114`
    pins `half_life_days` 180; `services/social-graph-service/tests/unit/trustEdge.test.ts:42-50` tests
    `computeEffectiveWeight`. Update them to the new truth; don't delete coverage.
12. **Tier placement.** New tests start in the changed workspace's `tests/tdd/` and move to its `tests/regression/`
    with `git mv` once green. Never run `scripts/promote-tdd-tests.js`, which moves other sprints' files, and
    `.npmrc` `ignore-scripts=true` stops `posttest`. Database behaviour is proved in root
    `tests/integration/*.integration.test.ts`, the only integration tier CI runs. Repo-wide gates go straight into root
    `tests/regression/`.
13. **No demo data operation runs before merge.** The migration's data change runs at deploy, under D9's
    authorization. No read of demo data is authorized either.

## Task status

| Task | State | SHA | Evidence |
|---|---|---|---|
| Planning (spec, plan, handoff) | drafted | (this commit) | Step 5b self-audit: see below |
| 1–13 | not started | — | — |

## Planning review

Self-audit and review rounds are recorded here and in the spec's *Planning review* table.

- Step 5b self-audit: pending.
- Round 1: pending.

## PR review

Not started. Claude reviews; every non-P1 finding is logged as a bug in `docs/BUGS.md`.

## Carry-forward

Open items from the Sprint 154 closeout that this sprint does **not** take:

- **CodeQL #680 triage** is due 2026-12-18 (two-week SLA). This sprint fixes it in code (ride-along E4) but likely
  merges later. The maintainer records the triage decision; agents never dismiss alerts.
- **Demo health:** the scheduled demo-health workflow failed on 2026-12-12, 12-13 and 12-15. Issue #353 names the
  cause: the guided demo stories are close to deletion. Rotating them is a demo data operation and needs its own
  authorization.
- **Carried from #356, not re-checked:**
  - uppercase links to `claude.md` in 19 files
  - a thin-AGENTS check
  - ADR JSON baseline growth
  - the maintainer's decision on Codex worktree use
  - pre-commit failure-summary truncation
  - an earlier red regression run that did not recur
- **New, found while planning:** the Settings form's `match_ttl_days` and `session_ttl_days` fields are saved nowhere.
  Plan Task 10 logs this as BUG-134; it is not fixed this sprint.

The Sprint 154 record is archived at
[archive/2026-12-15-sprint-154-adr-status-taxonomy-SHIPPED-v11.128.0.md](archive/2026-12-15-sprint-154-adr-status-taxonomy-SHIPPED-v11.128.0.md).

## Next-chat prompt (for Codex: planning review round 1)

Written for: Codex, the plan reviewer.

```text
Review round 1 of the Sprint 155 plan for ravichavali/karmyq, branch feature/sprint-155-community-decay-settings at <sha>.
Confirm the review SHA. Review read-only; make no changes.
Follow claude.md#setup-when-a-prerequisite-is-missing for missing capabilities and report
checks not run separately from findings.
Read at that SHA: docs/superpowers/specs/2026-12-15-sprint-155-community-decay-settings-design.md,
docs/superpowers/plans/2026-12-15-sprint-155-community-decay-settings.md, .claude/handoff/CURRENT_HANDOFF.md, and the
sprint process in .claude/skills/sprint-planning/SKILL.md (Steps 4, 5, 5b, 5c, 5e).
The maintainer decisions D1-D9 in the spec are settled; disagreement with them is a note, not a finding.
Earlier findings and their fixes are in the spec's planning-review table; do not re-raise a
fixed finding unless the fix is wrong. Each fix lists its rule and sweep (Step 5e): check that the
sweep covers the whole class, and report a missed sibling.
Severity: P1 = the plan would make the implementer build the wrong thing, break an existing test
or gate, or skip a required process step. P2/P3 = anything smaller.
Check especially: every file:line citation against the code; the migration's replay behaviour under
scripts/apply-migrations.sh and scripts/ci-apply-full-schema.sh; that every raw_weight writer and every
decay-setting reader is listed; that each new test lands in a tier CI runs; and that the plan reaches
every acceptance criterion.
Report every finding with its severity, file:line evidence and a suggested fix.
End with one line: PASS or FAIL, and the count of P1s.
```
