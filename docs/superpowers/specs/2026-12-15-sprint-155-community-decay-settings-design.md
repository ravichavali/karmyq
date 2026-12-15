# Sprint 155: Community decay settings that scoring honours — Design Spec

**Date:** 2026-12-15
**Status:** Draft for planning review round 1
**Version:** v11.128.0 → v11.129.0 (re-derive from `origin/master` at merge time)
**Branch:** `feature/sprint-155-community-decay-settings`, made from `chore/sprint-154-closeout` (`88f10483`), which is
`origin/master` `ca81a827` plus the Sprint 154 closeout commit. That closeout commit rides with this sprint's PR.
**Fixes:** BUG-118, BUG-119. **New ADR:** ADR-112 (single-stream mode: next free number, `docs/adr/` has no ADR-112).

---

## Overview

A community can set how fast karma fades and how fast bonds fade. The questionnaire (ADR-044) writes both settings,
the config editor edits them, and the community page shows them. Scoring reads neither. Karma always fades on a fixed
six-month half-life, and bonds always fade on the platform's 30-day base. A community whose page says "Karma is
bankable (no decay)" has its members' karma fade anyway. The Settings tab also has a "Reputation Decay" form that
looks like it saves and does not. After a fusion, a carried bond loses its carried weight at the next interaction.

This sprint makes every decay setting a community can see the setting its scores use. Existing communities keep
today's behaviour: a migration writes today's effective values into the settings, so nothing moves at deploy and the
page tells the truth. From then on, a change to a setting changes scoring.

Four ride-along items join the same PR: record status corrections, a review-round rule to read the head's CI, PR
template wording, and a code fix for CodeQL alert #680.

### Core principle: a setting a community can see is the setting its scores use

Every decay value shown or edited for a community is read by the code that computes the score it describes. There is
one store per setting. Where a platform default applies, it lives in one named constant per workspace and equals the
column default.

---

## Maintainer decisions (2026-12-15)

| # | Decision |
|---|---|
| D1 | Main goal: BUG-118 and BUG-119. Ride-alongs: record status fixes, review rounds read the head's CI, PR template wording, CodeQL #680 code fix. One PR. The maintainer sizes sprints large on purpose. |
| D2 | Karma: keep today's scoring and fix the data. A migration sets existing `karma_decay_half_life_days` values of 0 or NULL, and the column default, to 180 days. Scoring then honours the setting; 0 means no decay. |
| D3 | `trust_decay_half_life_days` controls per-community **bond fading** (ADR-056), relabelled "Bond half-life". |
| D4 | Bond scale: keep today's bonds and rescale. A migration sets each community's value to its bond fading today. Questionnaire answers move to the bond scale: present 30, seasonal 60, forever 180. |
| D5 | Keep the Settings tab's "Reputation Decay" form and make it save the real karma setting, in days (unchecked = 0 = no decay; checked = 1 to 365). |
| D6 | Any live admin may save karma decay from that form (its route's existing gate). The config editor stays creator-only. |
| D7 | Fusion carries 70% of a bond's **present** strength, summed across both originals, with the clock started at the merge and the higher stability. The carried weight survives later interactions. |
| D8 | Forward only: bonds merged before this fix are not repaired. |
| D9 | The migration changes stored values on the demo at deploy. That needs the maintainer's authorization, which may come with the merge approval. |

**Sprint workflow (maintainer, 2026-12-15):** Claude plans. Codex reviews the plan, at most three rounds (Step 5c; a
P1 still open after round 3 goes to the maintainer). Codex implements. Claude reviews the PR, at most three rounds
(Step 5d), and logs every non-P1 finding as a bug in `docs/BUGS.md`. Merge waits for the maintainer's explicit approval.

---

## Current state (verified at `88f10483`)

**Three decay stores, none read by scoring:**

| Store | Written by | Read by |
|---|---|---|
| `communities.community_configs.karma_decay_half_life_days`, 0–365, default 0, "0 = no decay (bankable)" (`infrastructure/postgres/migrations/011_community_configuration_system.sql:30`, `:60`) | questionnaire, config editor, templates | community page (`apps/frontend/src/components/community/tabs/ProfileTab.tsx:259-267`), public configs page (`apps/frontend/src/pages/communities/configs/public.tsx:312`). **No scoring code.** |
| `communities.community_configs.trust_decay_half_life_days`, 30–365, default 90 (`011_…sql:35`) | questionnaire (`20260404-trust-questions.sql:66-68`), config editor, templates | community page "Trust Decay: N days" (`ProfileTab.tsx:285-288`). **No scoring code.** |
| `communities.settings.reputation_half_life_months`, default 6 (`001_ephemeral_data_and_decay.sql:17`) | Settings PATCH (`services/community-service/src/routes/settings.ts:87-227`) | decay preview (`settings.ts:233-289`, no frontend caller), cleanup log report (`services/cleanup-service/src/jobs/reputationDecayJob.ts:86-101`), export (`services/community-service/src/routes/export.ts:196`) |

**What scoring uses instead:**

- Karma: `HALF_LIFE_MS = 6 * 30 * 24 * 60 * 60 * 1000` (exactly 180 days) in `getUserKarmaWithDecay` and its trend helper
  (`services/reputation-service/src/services/karmaService.ts:102`, `:151`). The self summary reports a constant
  `KARMA_HALF_LIFE_DAYS = 180` (`services/reputation-service/src/utils/disclosureAuth.ts:24`, `:122`).
- Bonds: `social_graph.trust_edges_live` takes the half-life from `social_graph.trust_decay_config`, community row then
  global row then 30 (`infrastructure/postgres/init.sql:2988-3009`; created by `20260526-interaction-halflife.sql`). The
  demo seeds only the global row, at 30 (`services/simulation-service/src/fixtures/curatedDemo/baselineWriter.ts:268-272`).
  `PUT /trust/decay-config/:communityId` can write a community row; no frontend calls it
  (`services/social-graph-service/src/routes/trustDecayConfig.ts:40-57`).
- Path computation scores a path with its own fixed six-month formula, ignoring stability and the community
  (`services/social-graph-service/src/services/trustEdgeService.ts:11-16`, called at `pathComputation.ts:253`). The
  result is cached as `path_trust_score`; no service reads it outside its writers, and outward responses omit it
  (`services/social-graph-service/src/routes/paths.ts:141-142`). Correcting it changes no number anyone sees.
- The trust score's rating fade is a fixed six-month half-life (`services/reputation-service/src/database/feedbackDb.ts:14`,
  ADR-039). **Unchanged by this sprint** (D3 sends the trust setting to bonds).

**The Settings form saves nothing for decay.** The frontend PATCHes `karma_decay_enabled` and `karma_half_life_months`
(`apps/frontend/src/lib/api.ts:317-318`; form at `ProfileTab.tsx:652-683`). The route reads only
`reputation_half_life_months` (`settings.ts:96`) and has no "enabled" field. The form shows hard-coded fallbacks
(`apps/frontend/src/hooks/useCommunityData.ts:140`).

**The fusion carry (BUG-119).** `executeFusion` copies `raw_weight × 0.70` from `social_graph.trust_edges` with
`last_interaction_at = NOW()` and zero counts, and `ON CONFLICT DO NOTHING` keeps one copy when a pair had a bond in
both originals (`services/community-service/src/services/fusionService.ts:3`, `:104-121`). Every recompute sets
`raw_weight` from the four counts alone (`services/social-graph-service/src/database/trustEdgeDb.ts:132-135`), so the
carried weight is replaced at the next interaction. Fission is not affected: it copies each bond whole, counts and
clock included (`services/community-service/src/services/fissionService.ts:300-307`).

**Every writer of `raw_weight`** (live search `INSERT INTO social_graph.trust_edges|UPDATE social_graph.trust_edges|rawWeightSql|computeRawWeight`):
`trustEdgeDb.ts` `upsertTrustEdge` (`:203`, `:214-215`) and `updateRawWeightInPlace` (`:141-145`);
`services/social-graph-service/src/services/endorsementReconcile.ts:73-86`; `fusionService.ts:115`;
`fissionService.ts:300`; the demo `baselineWriter.ts:323-325` and `:391-396`; the pure `computeRawWeight`
(`trustEdgeDb.ts:86`), which the fixture projection `packages/shared/src/projections/completedExchange.ts` is locked
to by `tests/tdd/sprint-117-projection-equivalence.test.ts`.

---

## Design

### A. Karma decay honours the community setting (BUG-118)

- `karma_decay_half_life_days` is the one karma decay setting. 0 means no decay. NULL or a missing config row means the
  platform default, 180 days, held in one named constant in reputation-service.
- `getUserKarmaWithDecay` and its trend helper take the community's half-life. The decay arithmetic becomes one pure
  function, `(records, halfLifeDays, nowMs)`, unit-tested with exact values; 0 returns undecayed sums.
- The self summary (`GET /reputation/me/community-summary`) reports the community's effective `karma.half_life_days`
  (0 for no decay). The response shape is unchanged.
- The decay preview reads the community's setting in days, accepts an optional `half_life_days` override (0–365), and
  reports days. Its months parameter and the `reputation.calculate_decayed_karma` call go. It has no frontend caller.
- The cleanup log report and the export read `karma_decay_half_life_days` from `community_configs`. The export's
  settings block names the field `karma_decay_half_life_days` in place of `reputation_half_life_months`.
- New communities default to 180 days, not 0. Today the config validator's default
  (`services/community-service/src/services/config-validator.ts:338`) and the new-community form
  (`apps/frontend/src/pages/communities/new.tsx:62`) are 0. Once 0 is honoured, that would silently create communities
  whose karma never fades. Both become 180, as do the column default and the templates (*Data model*).
- `communities.settings.reputation_half_life_months` is no longer read or written. The column stays (no drop).
- Out of scope: `GET /reputation/karma/:userId` and the karma page show a lifetime total labelled "Total Karma Points"
  (`apps/frontend/src/pages/reputation/karma.tsx:98-100`). That label is accurate, and it stays.

### B. The Settings tab's decay form saves the real setting (D5, D6)

- `GET /communities/:communityId/settings` returns `karma_decay_half_life_days` from `community_configs` and stops
  returning `reputation_half_life_months`.
- `PATCH /communities/:communityId/settings` accepts `karma_decay_half_life_days` (an integer 0–365, the config
  validator's rule) and writes it to that community's `community_configs` row under the route's existing live-admin
  check. It rejects `reputation_half_life_months`, `karma_decay_enabled` and `karma_half_life_months` with a 400 naming
  the replacement, so a stale client fails loudly instead of saving nothing. A community with no config row gets a 404
  with an error code; it is not given a partial row.
- The form: a checkbox and a days input (1–365). It loads the current value; unchecked saves 0. It sends an explicit
  list of the fields it edits, never the spread GET object.
- The same PR does not fix the form's two lifetime fields the server has no column for (`match_ttl_days`,
  `session_ttl_days`; `settings.ts:96` destructures neither, and no migration creates them). They are logged as
  BUG-134.

### C. Bond fading follows the community setting (D3, D4)

- `trust_decay_half_life_days` becomes the community's **bond base half-life** (ADR-056's `half_life`).
  `social_graph.trust_edges_live` reads it: community config value, then the global `trust_decay_config` row, then 30.
  A community `trust_decay_config` row's `base_half_life_days` is no longer read. Its `stability_growth_rate` and
  `disappearance_threshold` still are.
- `PUT /trust/decay-config/:communityId` rejects `baseHalfLifeDays` with a 400 naming the community config field. It
  still accepts the other two. `GET /trust/decay-config/:communityId` reports the effective base half-life.
- Path computation reads each edge's `current_weight` from `trust_edges_live`. `computeEffectiveWeight` and its
  six-month constant go, as ADR-056's builder note requires ("All `getTrustGraph*` functions must query
  `trust_edges_live`").
- Defaults move to the bond scale: column default 30, `config-validator.ts:341` 30, new-community form
  (`apps/frontend/src/pages/communities/new.tsx:65`) 30, the three `config_templates` rows 30. The questionnaire's
  `generosity_memory` choices write trust values of 180 (forever), 60 (seasonal) and 30 (present). Karma values
  (365/90/30) are unchanged.
- Labels: "Bond half-life (days)" in the config editor (`apps/frontend/src/components/CommunityConfigEditor.tsx:538-544`),
  the field label map (`apps/frontend/src/lib/trust-model.ts:31`) and the community page. Help text: a bond with one
  interaction fades by half in this many days, and each new interaction slows the fade.

### D. Fusion keeps the carried bond (BUG-119, D7, D8)

- New column `social_graph.trust_edges.carried_weight double precision NOT NULL DEFAULT 0`. Every recompute sets
  `raw_weight = carried_weight + Σ count × weight`, in `rawWeightSql`, `computeRawWeight` and the baseline writer's
  copy of the formula. `computeRawWeight` takes the carried weight with no default, so a caller cannot omit it.
- `executeFusion` reads the originals' bonds from `trust_edges_live` and writes **one** row per normalized pair:
  `carried_weight = raw_weight = round2(0.70 × Σ current_weight)` across both originals, stability = the higher one,
  counts 0, `last_interaction_at` = the merge transaction's time. No pair is dropped by a conflict.
- Fission copies `carried_weight` with the rest of the bond.
- Forward only: no migration repairs bonds merged earlier. BUG-119's entry says so.

### E. Ride-alongs

1. **Records.** BUG-120 to BUG-133 read "fixed in Sprint 153 (ADR-111), deployed 2026-12-13 (#355, v11.127.0)", the
   form BUG-113 uses (`docs/BUGS.md:3108`). ADR-110's header and index line (`docs/adr/README.md:87`) read Implemented,
   with evidence: Sprint 152 PR B, #354 `a36684b1`, v11.126.0, deployed 2026-12-12, CI/CD run 48925734572 (its
   *Deploy to Demo* job succeeded at 2026-12-12T03:49:57Z).
2. **Review rounds read the head's CI.** `.claude/skills/sprint-planning/SKILL.md` Step 5d: the author's rule 3 and the
   reviewer prompt template require `gh run view <id> --json conclusion,jobs` for every workflow run on the head SHA,
   comparing the job count with `.github/workflows/ci.yml` (a passing checks list can hide jobs that were never
   created). A red or missing required job is a P1 unless the PR names it as a known external failure. Sweep the other
   places that state review-round rules (`review-response` SKILL line 64, `claude.md` *Session Workflow*,
   `.claude/handoff/README.md`) for the same gap.
3. **PR template.** `.github/pull_request_template.md:33` ("whether each needs a re-run") becomes wording that requires
   a fresh run on the final head for any commit after the tested one, naming each SHA and the run that covers it.
4. **CodeQL #680** (`js/shell-command-injection-from-environment`, "This shell command depends on an uncontrolled
   absolute path", `tests/regression/sprint-149-deploy-rollback-point.test.ts:63`). Absolute paths reach the
   `bash -c` body. Fix: pass every path to `bash` as a positional argument (`"$1"`), as the test already does at
   `:314`, never interpolated into the `-c` script. The test's assertions do not change.

---

## Data model

One migration, `infrastructure/postgres/migrations/20261216-community-decay-settings.sql`. It has no file-level
`BEGIN`/`COMMIT`, and its work is a single `DO $migration$ … $migration$;` block, per
`docs/gotchas/migration-appliers-disagree-on-transaction-wrapping.md`. It must be safe to replay over a regenerated
`init.sql`, and replay must leave the normalized schema dump unchanged.

1. `trust_edges.carried_weight double precision NOT NULL DEFAULT 0` (`ADD COLUMN IF NOT EXISTS`).
2. `trust_edges_live` recreated with `CREATE OR REPLACE VIEW`. It adds `carried_weight` as the last column, because
   replace cannot reorder or drop columns. The half-life is `COALESCE(community config, global row, 30)`.
3. Karma data step, guarded so it runs only while the column default is still 0. A replay can then never overwrite a
   later admin's deliberate 0. It sets 0 or NULL values to 180, then sets the default to 180.
4. Bond data step, guarded the same way (runs only while the default is not 30). Each community's value becomes its
   effective bond half-life today: its own `trust_decay_config.base_half_life_days`, else the global row's, else 30,
   rounded and clamped to the column's 30–365 check. Each clamped community is named in a `RAISE NOTICE`. Then it sets
   the default to 30.
5. `config_templates`: each template's `config_json` gets karma 180 and trust 30.
6. `trust_question_choices` (`generosity_memory`): the `config_delta` trust values become 180, 60 and 30.
7. Column comments state the meaning: karma 0 = no decay; trust = the bond base half-life.

Steps 5 and 6 are **not** guarded. They set fixed values, so they run on every replay. `init.sql` is schema only (no
template or questionnaire rows), and CI's replay re-runs migration 011's template inserts and
`20260404-trust-questions.sql`'s choice inserts before this file, so an unguarded update is what keeps CI's data equal
to the demo's.

The same replay re-runs `20260526-interaction-halflife.sql:35`, whose `CREATE OR REPLACE VIEW` lacks
`carried_weight`. Over the regenerated `init.sql` it fails with "cannot drop columns from view", which the replay's
allowlist accepts (`scripts/ci-apply-full-schema.sh:132`, `cannot (drop|alter)`). This file then sets the view again.
The integration test asserts the final view has `carried_weight` and reads the community half-life.

`infrastructure/postgres/init.sql` is regenerated, never hand-edited: `gh workflow run regenerate-init-sql.yml --ref
<branch>` (this Windows host has no Docker).

---

## API changes

| Method, path | Change |
|---|---|
| `GET /communities/:communityId/settings` | Adds `karma_decay_half_life_days`; drops `reputation_half_life_months`. |
| `PATCH /communities/:communityId/settings` | Accepts `karma_decay_half_life_days` (0–365) and writes `community_configs`. A retired field gets a 400; no config row gets a 404. Live admin, unchanged. |
| `GET /communities/:communityId/settings/decay-preview` | Days: the community's value, or `?half_life_days=` 0–365; `half_life_months` goes. Admin, unchanged. |
| `GET /communities/:id/export` | The settings block exports `karma_decay_half_life_days`. |
| `GET /reputation/me/community-summary` | `karma.half_life_days` is the community's effective value (0 = no decay). |
| `PUT /trust/decay-config/:communityId` | `baseHalfLifeDays` gets a 400 naming the community config. |
| `GET /trust/decay-config/:communityId` | `baseHalfLifeDays` is the effective value the view uses. |

Error responses follow ADR-074: `{ success: false, message, error: "CODE" }`.

## Frontend changes

- `ProfileTab.tsx`: karma display shows "No decay" at 0, else "N day half-life" (it already does); "Bond half-life: N
  days" in place of "Trust Decay"; the Settings form per section B.
- `api.ts` `updateSettings` type, `useCommunityData.ts` settings type and fallbacks.
- `CommunityConfigEditor.tsx`, `trust-model.ts`, `new.tsx` (karma default 180, bond default 30),
  `communities/configs/public.tsx`: labels, defaults, 0 shown as no decay.

## User guide and doc updates

- Guides: `docs/guides/understanding-karma-guide.md` (karma fades at the community's half-life; bonds at its bond
  half-life; the trust score's rating fade stays six months), `community-admin-guide.md` and
  `admin-community-guide.md` (the Settings form, days, 0 = no decay, who may change it), `community-trust-model-guide.md`
  (Q5 values on the bond scale), `fusion.md` (70% of present strength, summed per pair, kept through later
  interactions), `interaction-half-life.md` (the base half-life is the community's setting).
- Concepts: `docs/concepts/trust-and-karma.md:21` and `:84`, `reputation-decay.md`, `trust-questions.md`.
- ADR-112 (new), amendments to ADR-011, ADR-044, ADR-056 and ADR-058 (plain words and builders), ADR-110 status.
- Service `CONTEXT.md` for reputation-, community-, social-graph- and cleanup-service; `services/registry.json` API
  entries for the changed routes; `docs/BUGS.md` (BUG-118 and BUG-119 fixed; BUG-120 to BUG-133 deployed; BUG-134 new).
- Landing pages are regenerated from these sources, never authored in `apps/landing/src/data/docs/`.

---

## Critical implementation notes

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

---

## Acceptance

1. A community set to a 30-day karma half-life shows 30 days, and its members' current karma and trend use 30 days. At
   0, karma does not decay and the page says "No decay". With no config row, karma uses 180 days. Exact values are
   proved in unit tests on the pure function and in a root integration test against the database.
2. A community set to a 60-day bond half-life has `trust_edges_live.current_weight` computed with 60 days, and a
   30-day community with 30, for the same edge fixture.
3. The migration preserves today's values. On fixture rows, karma 0 and NULL become 180; each community's trust value
   becomes its effective bond half-life (community row, global row, 30), and an out-of-range one is clamped and named.
   A replay changes nothing.
4. The Settings form loads the current value, saves 0 or 1–365 to `community_configs`, and a non-admin gets 403. The
   retired fields get a 400.
5. A fusion with a pair bonded in both originals produces one merged bond with `carried_weight = round2(0.70 ×
   (currentA + currentB))`. After one more interaction its `raw_weight` is that plus the interaction's weight.
6. A root regression gate fails when a `raw_weight` recompute in `services/*/src` omits `carried_weight`, and when a
   fixed decay half-life literal reappears in reputation-service or social-graph-service `src`. Each red case is
   demonstrated. The root integration test asserts that each workspace's named default equals its column default in
   the migrated database: reputation-service's karma fallback and community-service's validator defaults (180 karma,
   30 bond).
7. Records: BUG-118 and BUG-119 fixed; BUG-120 to BUG-133 deployed; BUG-134 logged; ADR-110 Implemented; ADR-112
   Accepted in the PR (Implemented after deploy).
8. CodeQL's analysis of the PR head reports alert #680 fixed. The Step 5d text and the PR template carry the new rules.

## Out of scope

- The trust score's rating half-life (ADR-039), the 12-month interaction window and the trust-metric SQL.
- Repairing bonds merged before this PR (D8).
- Lifetime karma totals on the karma page, the dead `getCommunityLeaderboard` helper, and other raw `SUM(points)` reads.
- The Settings form's `match_ttl_days` and `session_ttl_days` fields (BUG-134).
- Dropping `communities.settings.reputation_half_life_months` or `trust_decay_config.base_half_life_days`.

---

## Planning review

| Round | SHA | Verdict | Findings | Fixes and sweeps |
|---|---|---|---|---|
| — | — | — | — | — |
