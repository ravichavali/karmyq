# Sprint 155: Community decay settings that scoring honours — PLANNING (review round 2 next)

**Date:** 2026-12-15
**Status:** spec, plan and handoff drafted by Claude, self-audited (Step 5b), and revised after Codex planning review
round 1 (FAIL, 7 P1; all findings confirmed and fixed; maintainer decisions D13 and D14 added). Waiting for Codex
planning review round 2. No code written.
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

Every decay setting a community can see is the setting its scores use, with today's behaviour preserved at deploy; a
merged community's bonds keep their carried strength; merged and split communities inherit their parents' decay
settings (BUG-118, BUG-119). Plus four ride-alongs.

- **Spec:** [docs/superpowers/specs/2026-12-15-sprint-155-community-decay-settings-design.md](../../docs/superpowers/specs/2026-12-15-sprint-155-community-decay-settings-design.md)
  (maintainer decisions D1–D14, the *effective value* rule, verified current state, design sections A–F, acceptance
  1–9)
- **Plan:** [docs/superpowers/plans/2026-12-15-sprint-155-community-decay-settings.md](../../docs/superpowers/plans/2026-12-15-sprint-155-community-decay-settings.md)
  (14 tasks)

## Sprint workflow (maintainer, 2026-12-15)

1. Claude plans (done, self-audited).
2. Codex reviews the plan: at most three rounds, under `sprint-planning` Step 5c. Rounds 1–2 are full; round 3 is
   P1-only. A P1 still open after round 3 goes to the maintainer with a recommendation; there is no round 4.
3. Codex implements the plan on this branch and opens the PR.
4. Claude reviews the PR: at most three rounds, under Step 5d. Round 1 is full; rounds 2–3 are P1-only. **Every
   non-P1 finding is logged as a bug in `docs/BUGS.md`**, the maintainer's rule for this sprint, which replaces Step
   5d's "fix when cheap or list as follow-ups". A P1 still open after round 3 goes to the maintainer.
5. Merge only on the maintainer's explicit approval.

The maintainer sizes sprints large on purpose. Bundle what they pick; add nothing they did not.

## Maintainer decisions (2026-12-15), summarized

D1 scope and ride-alongs · D2 karma: migrate 0/NULL to 180 days, then honour it (0 = no decay; communities with other
stored values start decaying at them) · D3 the trust setting drives bond fading · D4 migrate each community's bond
value to today's effective value; questionnaire answers 30/60/180 · D5 keep the Settings form and make it save, in
days · D6 any live admin may save karma there; the config editor stays creator-only · D7 fusion carries 70% of present
strength, summed per pair · D8 forward only, with no repair of earlier merges · D9 the migration's demo data change
needs authorization · D10 the bond setting is also editable in the Settings form by any live admin · D11 split and
merged communities inherit their parents' decay settings (a row-less parent counts as its effective values, 180/30
on the demo; other fields stay on defaults) · D12 a merge takes the longer memory of each setting (karma 0 counts as
the longest) · D13 a created config row is an ordinary row, not listed: rules visible, config editor usable,
evolution off, `members_only` · D14 the bond setting is labelled "Bond fade time": a 1/e time constant, not a
half-life; formula unchanged. The full text is in the spec.

## Quick Start

**Now: Codex planning review round 2.** Paste the review prompt at the end of this file into Codex, with `<sha>` set
to the branch head named in the chat that hands it over.

**After the review passes (Codex implementing):**

1. Read this handoff, then the spec, then the plan.
2. Reuse `feature/sprint-155-community-decay-settings`. Run `git fetch origin`; if `origin/master` has moved past
   `ca81a827`, merge it in with a merge commit, never a rebase. Never branch off a stale local master. Then run
   `npm run kg -- impact` for the plan's file-map paths (plan Task 1), or record "graph impact not run" with the reason.
3. Open the plan: `docs/superpowers/plans/2026-12-15-sprint-155-community-decay-settings.md`. Work task by task. A
   Claude implementer invokes `superpowers:subagent-driven-development` (or `superpowers:executing-plans`); there is
   no `/execute-plan` command.
4. Checkpoint after every group of at most 3 tasks, and before any long-running suite or review: commit, and update
   the task table below (task, state, SHA, evidence). Say what you are waiting on. A mid-sprint pickup reads this
   handoff, never `git log`.

## Critical implementation notes (verbatim from the spec)

1. **Migration shape.** No `BEGIN`/`COMMIT`; one `DO $migration$` block; replay-safe. The bond view is dropped and
   created again, never `CREATE OR REPLACE`d, with `carried_weight` after `stability` and before `current_weight`. The
   two per-community data steps are guarded on the column default not yet being the new value (30, 180), and raise a
   notice when skipped. The template and questionnaire updates are not guarded: they set fixed values, and each CI
   replay re-inserts the old questionnaire choices into an empty table first. `seed-data.sql` changes with the
   templates. CI's database is already migrated, so the data steps are proved from a pre-migration state the root
   integration suite builds itself (spec *Proving the data steps*). Run the `migration-validator` agent (or apply its
   file directly) before committing. Regenerate `init.sql` through the workflow; never hand-edit it.
2. **Today's behaviour is the baseline.** At deploy, no bond's strength changes, and karma stays at 180 days (equal to
   today's `6 * 30` days) for every community whose stored value was 0 or NULL. Two exceptions, each named in a
   migration notice: a community whose own bond value is fractional or outside 30–365 is rounded or clamped, and a
   community whose stored karma value is anything else starts decaying at that value (D2). Prove the baseline with
   exact values before and after the migration on the same fixture rows.
3. **One store per setting.** Karma: `community_configs.karma_decay_half_life_days`. Bonds:
   `community_configs.trust_decay_half_life_days`. Nothing reads `communities.settings.reputation_half_life_months` or
   a community row's `trust_decay_config.base_half_life_days` after this PR. Each platform default is one named
   constant per workspace, equal to the column default.
4. **0 means no decay for karma only.** The bond fade time has a floor of 30 (the column check); 0 is invalid there.
5. **`carried_weight` is part of every recompute.** Every writer listed under *Current state* includes it. The pure
   `computeRawWeight` takes it with no default. The fixture projection stays equivalent (its carried weight is 0).
6. **Fusion writes one row per pair** from `trust_edges_live` `current_weight`, read inside the fusion transaction.
   Stability is the higher of the two; the clock starts at the merge. The 0.70 factor stays `TRUST_CARRY_FACTOR`.
7. **The trust score's rating fade is out of scope.** `feedbackDb.ts` keeps its six-month half-life, so the
   trust-metric twin (`docs/gotchas/trust-metric-sql-has-a-typescript-twin.md`) is untouched. If a change reaches
   `getTrustMetrics` or `updateTrustScore`'s metric SQL, change `standingPreview.ts` in the same PR.
8. **Retired fields fail loudly.** The settings PATCH rejects the three retired karma fields, and the decay-config PUT
   rejects `baseHalfLifeDays` (after its live-admin check), each with a 400 and an error code. The Settings form sends
   an explicit field list.
9. **Live role checks.** The settings routes re-derive the caller's role from `communities.members` on every call: GET
   needs an active member, PATCH and the decay preview an admin (ADR-102). Keep that; never read the JWT `communities`
   claim for these decisions.
10. **Every ADR edit changes its generated page hash.** `tests/regression/sprint-151-adr-nav.test.ts:273-280` compares
    the 106 ADR pages in `tests/fixtures/sprint-151/adr-json-baseline.json` with fresh output. Of the ADRs this PR
    edits, five are in that baseline: 011, 044, 056, 057 and 058. Rehash exactly those, list them under
    `amendedBySprint155`, and keep the 106-file count. ADR-110 (Sprint 152) and ADR-112 are not in the baseline.
11. **Tests that pin old behaviour change with the code; don't delete coverage.**
    - `services/reputation-service/tests/regression/sprint-112-reputation-boundary.test.ts:114` pins `half_life_days`
      180.
    - `services/social-graph-service/tests/unit/trustEdge.test.ts:42-68` tests `computeEffectiveWeight`, and `:73-126`
      calls `computeRawWeight` with two arguments.
    - `services/social-graph-service/tests/regression/sprint-133-endorsement-reconcile.test.ts:54-65` evaluates
      `rawWeightSql` and requires `/^[\d\s.()+*]+$/`, which a column name breaks.
    - `services/social-graph-service/tests/regression/sprint-134-pr-k-live-role.test.ts:32`, `:87-92`: a PUT with
      `baseHalfLifeDays` expects 200.
    - `tests/integration/sprint-134-pr-k-live-admin-role.integration.test.ts:151` expects 200 and `:195-196` a stored
      45. Keep the live-admin coverage with a field the PUT still accepts, and keep the stale-claim 403 ahead of the 400.
    - `tests/tdd/sprint-117-demo-reset.integration.test.ts:310` calls `computeRawWeight` with two arguments; CI runs it
      (`.github/workflows/ci.yml:361`).
    - `tests/integration/sprint-134-community-export.integration.test.ts:121-124` pins the export's settings keys.
    - `apps/frontend/tests/regression/trust-model.test.ts:170-186` pins Q5's trust values 365/180/60, parsed from
      `20260404-trust-questions.sql`. It must assert the post-migration values, derived from this sprint's migration,
      never a hand copy.
12. **Tier placement.** New tests start in the changed workspace's `tests/tdd/` and move to its `tests/regression/`
    with `git mv` once green. Never run `scripts/promote-tdd-tests.js`, which moves other sprints' files, and
    `.npmrc` `ignore-scripts=true` stops `posttest`. Database behaviour is proved in root
    `tests/integration/*.integration.test.ts`, the only integration tier CI runs. Repo-wide gates go straight into root
    `tests/regression/`. Mocked consumer checks (such as path computation reading `current_weight`) stay in workspace
    tests; real view values are proved only in the root integration suite.
    `tests/tdd/sprint-117-projection-equivalence.test.ts` belongs to another sprint and CI's `npm test` never runs it:
    run it directly and record the run in the Validation ledger.
13. **No demo data operation runs before merge.** The migration's data change runs at deploy, under D9's
    authorization. No read of demo data is authorized either.
14. **A created config row follows D13.** Every row this sprint creates (the Settings save, fission, fusion, the
    migration's bond step) goes through the one row-creation rule: the decay values, `community_evolution_enabled =
    false`, `visibility_mode = 'members_only'`, the rest at column defaults. A test proves that every scoring and feed
    reader listed under *Communities with no config row* reads a created row the same as no row, decay values aside,
    and that the row-presence readers behave as D13 decides: config GET returns the row, and
    `GET /communities/configs/public` does not list it.
15. **Effective values everywhere.** Both decay columns are nullable. The Settings GET, inheritance, the merge
    comparison and the decay-config responses use the *effective value* (karma: stored, else 180; bonds: stored, else
    the global row, else 30), never the raw column. A PATCH that omits a field keeps that field's effective value.
16. **The bond setting is a fade time, not a half-life (D14).** The view's `exp(-days / (stability × setting))` is
    unchanged: at `days = setting` and stability 1 a bond is at e⁻¹ ≈ 36.79% of its raw weight. Every label, help text,
    guide and ADR says so, and a test pins that exact value.

## Task status

| Task | State | SHA | Evidence |
|---|---|---|---|
| Planning (spec, plan, handoff) | drafted at `126652f4`; self-audit fixes at `bbd447c2`; round-1 fixes at the branch head | see branch head | Step 5b: 13 findings fixed; round 1: 7 P1 + 5 others fixed, D13 and D14 added |
| 1–14 | not started | — | — |

## Planning review

Self-audit and review rounds are recorded here and in the spec's *Planning review* table, with each finding's rule,
sweep and fix (Step 5e).

- **Step 5b self-audit at `126652f4`: 13 findings fixed** (3 P1, 7 P2, 3 P3; all confirmed against the repo). One
  fresh-context reviewer on the session model. Summary of the fixes and sweeps:
  - P1 view replay: `20260526`'s `te.*` replays to the new column order, so the view is dropped and recreated in
    table order (swept every migration naming the view: only `20260526` defines it; `20260605` mentions it in a
    comment).
  - P1 seed rows: `init.sql` carries `seed-data.sql`'s template rows; `seed-data.sql` joins the file map and Task 3
    (swept `seed-data.sql`'s inserts: no questionnaire or bond-config rows).
  - P1 existing tests: seven test files that pin the old behaviour are listed in note 11 (swept tests for
    `computeRawWeight`, `rawWeightSql`, `baseHalfLifeDays`, `reputation_half_life_months`, `half_life_days`,
    `trust_decay_half_life_days`).
  - P2: note 10 names the five baseline ADR pages; the gate has exact red patterns and a reasoned allowlist; both
    `calculate_decayed_karma` overloads are dropped and cleanup-service's CONTEXT updated; hard-coded text in
    `profile.tsx`, `config-validation.ts` and `community-config.ts` is listed; Task 3 restores `init.sql` from
    `origin/master` before any re-dispatch; `ADR_GROUPS` is gone, so Task 10 uses the Nav lines and fixes three stale
    instructions (swept `git grep ADR_GROUPS`); policy gaps went to the maintainer as D10–D12, and the no-row
    fallbacks were inventoried (only community evolution differs, hence note 14).
  - P3: guards keyed on "not yet the new value" with notices; two citations corrected; Task 12 has a verification
    line per gate.
  - A citation re-check after the rewrite corrected three more lines (`config.ts:69-74`, `init.sql:1138`, the
    `review-response` rule at line 64 already present) and widened the guide list (fission guide, ADR-057).
- **Round 1 (Codex) at `bbd447c2`: FAIL, 7 P1.** All 12 findings and the decision note were confirmed against the
  repo and fixed; two needed the maintainer (D13, D14). Rule, sweep and fix per finding are in the spec's round-1
  table. In short:
  - R1-1: CI and the `init.sql` check run only on PRs, so plan Task 13 now opens the PR before reading CI.
  - R1-2: a created config row changes the config GET/PUT, the rules section and the public list → **D13** (ordinary
    row, `members_only`, evolution off). The sweep of every `community_configs` reader found copy-from broken for all
    sources (BUG-135, logged, not fixed).
  - R1-3 and R1-4: an omitted PATCH field and a NULL parent value both resolve through one *effective value* rule
    (note 15).
  - R1-5: the bond setting is a 1/e fade time, not a half-life → **D14** ("Bond fade time"). The sweep found the same
    false "half as strong" claim in ADR-056, `interaction-half-life.md` and social-graph CONTEXT, all now in the doc
    list.
  - R1-6: CI's database is already migrated, so the data steps are proved from a pre-migration state the serial root
    suite builds and rolls back.
  - R1-7: process-reviewer runs before the PR; graph impact is in Task 1 and the Quick Start.
  - P2/P3: three SQL writers outside service source listed with reasons; the cleanup README runbook; effective
    values in the decay-config PUT response; mocked vs. real tiers split, and the projection test run directly;
    citations, the replay rationale and the nav grep corrected.
  - Checks added: acceptance 2 pins 3.6788; acceptance 3 must fail if no notice appears; acceptance 4 covers the
    global-45 case; three gotchas in plan Task 10 (carried weight, row presence, fade time).
- Round 2: pending.

## PR review

Not started. Claude reviews; every non-P1 finding is logged as a bug in `docs/BUGS.md`.

## Carry-forward

Open items from the Sprint 154 closeout that this sprint does **not** take:

- **CodeQL #680 triage** is due 2026-12-18 (two-week SLA). This sprint fixes it in code (ride-along F4) but likely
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
- **New, found while planning:** the Settings form's `match_ttl_days` and `session_ttl_days` fields are saved nowhere
  (BUG-134), and config copy-from selects a column `communities.communities` lacks, so every copy fails (BUG-135).
  Plan Task 11 logs both; neither is fixed this sprint. `docs/IDEAS.md:1165` (derive ADR grouping from the ADRs) was
  done in Sprint 151 and can be marked so. The sprint-planning skill's Quick Start template has no graph-impact step;
  `claude.md` bootstrap step 5 covers it, so it is left as a possible follow-up.
- **For D9:** at deploy, communities whose stored karma value is not 0, NULL or 180 (questionnaire 365/90/30, or the
  config editor) start decaying at that value. The migration names them in notices. No demo data was read to count
  them, since no demo read is authorized.

The Sprint 154 record is archived at
[archive/2026-12-15-sprint-154-adr-status-taxonomy-SHIPPED-v11.128.0.md](archive/2026-12-15-sprint-154-adr-status-taxonomy-SHIPPED-v11.128.0.md).

## Next-chat prompt (for Codex: planning review round 2)

Written for: Codex, the plan reviewer.

```text
Review round 2 of the Sprint 155 plan for ravichavali/karmyq, branch feature/sprint-155-community-decay-settings at <sha>.
Confirm the review SHA. Review read-only; make no changes.
Follow claude.md#setup-when-a-prerequisite-is-missing for missing capabilities and report
checks not run separately from findings.
Read at that SHA: docs/superpowers/specs/2026-12-15-sprint-155-community-decay-settings-design.md,
docs/superpowers/plans/2026-12-15-sprint-155-community-decay-settings.md, .claude/handoff/CURRENT_HANDOFF.md, and the
sprint process in .claude/skills/sprint-planning/SKILL.md (Steps 4, 5, 5b, 5c, 5e).
The maintainer decisions D1-D14 in the spec are settled, including two new ones from your round 1: D13 (a created
config row is an ordinary row, members_only, evolution off) and D14 (the bond setting is labelled "Bond fade time",
formula unchanged). Disagreement with a decision is a note, not a finding.
Your round-1 findings and their fixes are in the spec's planning-review table (rows R1-1 to R1-12 and the D2 note),
with the rule, sweep and fix for each (Step 5e). Do not re-raise a fixed finding unless the fix is wrong. Check that
each sweep covers the whole class, and report a missed sibling. Sweeps to check in particular:
- R1-2: every community_configs reader in services/, packages/shared/src and the frontend, sorted into readers that
  read values (must equal no row) and readers that check whether a row exists (change as D13 says).
- R1-3/R1-4: every place a decay value is read or written uses the effective-value rule (spec, under the decisions
  table; note 15).
- R1-5: every text calling the bond setting a half-life or saying "half as strong" (guides, ADRs, CONTEXT, frontend).
- R1-6: the pre-migration fixture in "Proving the data steps" really reaches both guarded steps.
- R1-8: raw_weight writers in scripts/ and the migrations, with the reason each stays unchanged.
This is a full review (round 2 of at most 3). Severity: P1 = the plan would make the implementer build the wrong
thing, break an existing test or gate, or skip a required process step. P2/P3 = anything smaller.
Report every finding with its severity, file:line evidence and a suggested fix.
End with one line: PASS or FAIL, and the count of P1s.
```
