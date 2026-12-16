# Sprint 155: Community decay settings that scoring honours — Design Spec

**Date:** 2026-12-15
**Status:** Planning closed for implementation (Step 5b self-audit: 13 findings fixed; round 1: 7 P1 and 5 other
findings, all confirmed and fixed, maintainer decisions D13 and D14 added; round 2: 6 P1 and 2 P2, all confirmed and
fixed, maintainer decisions D15 and D16 added; round 3, the last: 2 P1, one confirmed and one confirmed with a lower
severity, both fixed, maintainer decision D17 added; implementation corrections C1 and C2 at Task 2, C3 at Task 9, and C4 to C7 at Task 13, no decision changed)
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
page tells the truth. From then on, a change to a setting changes scoring. Communities born from a merge or a split
inherit their parents' decay settings.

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
| D3 | `trust_decay_half_life_days` controls per-community **bond fading** (ADR-056). (Its label, first "Bond half-life", is set by D14.) |
| D4 | Bond scale: keep today's bonds and rescale. A migration sets each community's value to its bond fading today. Questionnaire answers move to the bond scale: present 30, seasonal 60, forever 180. |
| D5 | Keep the Settings tab's "Reputation Decay" form and make it save the real karma setting, in days (unchecked = 0 = no decay; checked = 1 to 365). |
| D6 | Any live admin may save karma decay from that form (its route's existing gate). The config editor stays creator-only. |
| D7 | Fusion carries 70% of a bond's **present** strength, summed across both originals, with the clock started at the merge and the higher stability. The carried weight survives later interactions. |
| D8 | Forward only: bonds merged before this fix are not repaired. |
| D9 | The migration changes stored values on the demo at deploy. That needs the maintainer's authorization, which may come with the merge approval. |
| D10 | The bond setting (D14) is also editable in the Settings tab's decay form (30–365 days), by any live admin, through the same route as karma. This keeps today's permission: any live admin can set it now through `PUT /trust/decay-config`. |
| D11 | A community born from a split or a merge inherits its parents' **decay settings**. A split's children copy their parent. A parent with no config row counts as the platform defaults (karma 180, bonds 30). Other config fields stay on defaults. |
| D12 | For a merge, each decay setting takes the **longer memory** of the two parents; karma 0 (no decay) counts as the longest. |
| D13 | A config row this sprint creates is an **ordinary row, not listed**: the community's rules show (the defaults that already apply), the founder can use the config editor, the decay values are inherited or kept, community evolution stays off, and `visibility_mode` is `members_only`, so the community joins the public config list only if an admin chooses. |
| D14 | The bond setting is labelled **"Bond fade time (days)"**: a bond with one interaction falls to about 37% (1/e) of its strength in that many days, and each interaction slows the fade. The formula is unchanged. |
| D15 | A split child's **founder** (`creator_id`) is the admin the split promotes in that child. For the child the executing admin joins, that is still the executing admin. The other child's founder gate, displayed creator and member-list creator protection move to its promoted admin. No gate is broadened and no membership is added. |
| D16 | An empty `enabled_request_types` list is **valid and means no restriction**, as the column default, the request route and the karma projection already read it. The config validator accepts it at creation and on PUT; ADR-030's "at least 1 enabled request type" rule is amended. |
| D17 | **Split children that exist before this PR keep their recorded founder.** Their `creator_id` is the executing admin, who joined only one of the two children. In the other child nobody passes the config editor's founder gate, today or after this PR. When such a child gets a config row, its rules show, and any live admin sets both decay settings in the Settings form (D6, D10). Its config editor stays unusable, as it is today. D13's promise that the founder can use the config editor holds where the founder is a live member. No data is repaired, and no gate is broadened. BUG-137 records the gap for a later founder-succession decision. |

*Effective value* (used by D11, D12 and everything below): after this sprint's migration both decay columns are
`NOT NULL` (section G), so a community with a config row uses its stored value. A community with no row uses karma 180
and, for bonds, the global `trust_decay_config` row's `base_half_life_days`, else 30. The migration keeps the global
value a whole number of days from 30 to 365 (section G), so every effective value fits the config column. D11's
"180/30" is this rule for a row-less parent; the global row holds 30 on the demo (`baselineWriter.ts:268-272`). A row
holding NULL exists only before the migration, which resolves it by this same rule.

**Sprint workflow (maintainer, 2026-12-15):** Claude plans. Codex reviews the plan, at most three rounds (Step 5c; a
P1 still open after round 3 goes to the maintainer). Codex implements. Claude reviews the PR, at most three rounds
(Step 5d), and logs every non-P1 finding as a bug in `docs/BUGS.md`. Merge waits for the maintainer's explicit approval.

---

## Current state (verified at `88f10483`)

**Three decay stores, none read by scoring:**

| Store | Written by | Read by |
|---|---|---|
| `communities.community_configs.karma_decay_half_life_days`, 0–365, default 0 (`init.sql:1121`), "0 = no decay (bankable)" (`infrastructure/postgres/migrations/011_community_configuration_system.sql:30`, `:60`) | questionnaire, config editor, templates | community page (`apps/frontend/src/components/community/tabs/ProfileTab.tsx:259-267`), public configs page (`apps/frontend/src/pages/communities/configs/public.tsx:312`). **No scoring code.** |
| `communities.community_configs.trust_decay_half_life_days`, 30–365, default 90 (`init.sql:1124`; `011_…sql:35`) | questionnaire (`20260404-trust-questions.sql:66-68`), config editor, templates | community page "Trust Decay: N days" (`ProfileTab.tsx:285-288`). **No scoring code.** |
| `communities.settings.reputation_half_life_months`, default 6 (`001_ephemeral_data_and_decay.sql:17`) | Settings PATCH (`services/community-service/src/routes/settings.ts:87-227`) | decay preview (`settings.ts:233-289`, no frontend caller), cleanup log report (`services/cleanup-service/src/jobs/reputationDecayJob.ts:86-101`), export (`services/community-service/src/routes/export.ts:196`), and the unused database function `reputation.calculate_decayed_karma(uuid, uuid)` (`init.sql:611-626`, created by `001_ephemeral_data_and_decay.sql:234`) |

**What scoring uses instead:**

- Karma: `HALF_LIFE_MS = 6 * 30 * 24 * 60 * 60 * 1000` (exactly 180 days) in `getUserKarmaWithDecay` and its trend helper
  (`services/reputation-service/src/services/karmaService.ts:102`, `:151`). The self summary reports a constant
  `KARMA_HALF_LIFE_DAYS = 180` (`services/reputation-service/src/utils/disclosureAuth.ts:24`, `:122`). The profile
  page hard-codes "6-month half-life" (`apps/frontend/src/pages/profile.tsx:620`).
- Bonds: `social_graph.trust_edges_live` takes the half-life from `social_graph.trust_decay_config`, community row then
  global row then 30 (`infrastructure/postgres/init.sql:2988-3009`; created by `20260526-interaction-halflife.sql:35-48`
  with `te.*`). The demo seeds only the global row, at 30
  (`services/simulation-service/src/fixtures/curatedDemo/baselineWriter.ts:268-272`). `PUT /trust/decay-config/:communityId`
  lets any live admin write a community row; no frontend calls it
  (`services/social-graph-service/src/routes/trustDecayConfig.ts:40-57`). Nothing grants on or depends on the view
  (`init.sql` names it only at `:2985` and `:2988`).
- Path computation scores a path with its own fixed six-month formula, ignoring stability and the community
  (`services/social-graph-service/src/services/trustEdgeService.ts:11-16`, called at `pathComputation.ts:253`). The
  result is cached as `path_trust_score`; no service reads it outside its writers, and outward responses omit it
  (`services/social-graph-service/src/routes/paths.ts:141-142`). Correcting it changes no number anyone sees.
- The trust score's rating fade is a fixed six-month half-life (`services/reputation-service/src/database/feedbackDb.ts:14`,
  ADR-039), described on the trust page (`apps/frontend/src/pages/reputation/trust.tsx:124`). **Unchanged by this
  sprint** (D3 sends the trust setting to bonds).

**The Settings form saves nothing for decay.** The frontend PATCHes `karma_decay_enabled` and `karma_half_life_months`
(`apps/frontend/src/lib/api.ts:317-318`; form at `ProfileTab.tsx:652-683`). The route destructures only
`reputation_half_life_months` among decay fields (`settings.ts:91-97`) and has no "enabled" field. The form shows
hard-coded fallbacks (`apps/frontend/src/hooks/useCommunityData.ts:140`).

**Communities with no config row.** Fusion (`fusionService.ts:57`), fission (`fissionService.ts:211-219`) and the
curated demo (`baselineWriter.ts:130-141`) create communities without a `community_configs` row; `GET
/communities/:id/config` returns 404 for them (`services/community-service/src/routes/config.ts:69-74`). Every reader's
no-row fallback equals the column default, with **one exception**: community evolution. With no row it is off
(`services/reputation-service/src/database/trustEvolutionDb.ts:122`; `communityEvolutionDb.ts:141` returns null),
while the column default is on (`init.sql:1138`). Checked equal: the trust config fallbacks
(`trustConfigDb.ts:15-24` against `init.sql:1122-1126`, `:1143-1147`), bonding and bridging
(`communityTrustService.ts:28-29` against `init.sql:1148-1149`), the karma split
(`standingProjector.ts:132-133`), the feed weights (`packages/shared/src/matching/utils.ts:130-138`), provider reach
(an inner join, so no row means disabled, as the column default false does), request types (`[]` and no row both
mean no restriction, `services/request-service/src/routes/requests.ts:1859-1875`), and standing backfill
(`services/reputation-service/src/services/standingBackfillService.ts`: its config query `:203-209` and missing-row
defaults `:336-345` give the karma split 60/40, the trust config defaults and `enabled_request_types` undefined, which
the projection reads like `[]`, multiplier 1.0, `packages/shared/src/projections/completedMatchStanding.ts:186`; its
provider query inner-joins config rows with `provider_services_enabled = TRUE`, `:241-248`, like provider reach).

**Row presence is behaviour too (D13).** Ordinary community creation inserts a config row
(`services/community-service/src/routes/communities.ts:686-731`), so only fused, split and curated demo communities
lack one. For them: `GET /communities/:id/config` returns 404 (`config.ts:69-74`); the config editor's PUT returns 404
(`config.ts:153-158`); the community page's rules section is hidden (`ProfileTab.tsx:240`); `GET
/communities/configs/public` inner-joins config rows and lists those with `visibility_mode` public or hybrid
(`config.ts:533-543`; column default `public`, `init.sql:1115`); and copy-from refuses them as a source
(`config.ts:391-396`). Copy-from is broken for every source today: it selects `c.visibility_mode` from
`communities.communities` (`config.ts:384`), which has no such column. That is logged as BUG-136 and not fixed here.

**A row at column defaults cannot be saved in the config editor today.** The PUT merges the whole stored row with the
update and validates the result (`config.ts:146-182`, `config-validator.ts:380-389`). The column default for
`enabled_request_types` is `'[]'` (`init.sql:1117`), and the validator rejects an empty list (`config-validator.ts:137-141`,
ADR-030 `:165`). Every other column default passes the validator (feed weights have no sum rule, `:293-313`). The
frontend carries a second copy of the rule: `validateRequestTypes` rejects `[]` (`apps/frontend/src/lib/config-validation.ts:46-53`,
reached through `validateCommunityConfig` `:220`), and its unit test pins that rejection
(`apps/frontend/tests/unit/config-validation.test.ts:64-68`, and `:333-349` expects `enabled_request_types` among the
error fields). No production file imports that module (`git grep config-validation -- apps/frontend/src` finds
nothing), so it blocks no save today. The editor keeps `[]` on an ordinary field edit (`handleFieldChange` spreads the raw config,
`apps/frontend/src/components/CommunityConfigEditor.tsx:90-101`); only an edit in its request-types section writes its
normalised list of the five built-in types (`:104-123`, `:47-61`), which the request route then enforces
(`requests.ts:1864-1875`). For a request, that list and `[]` admit the same types: before it reads the list, the route
refuses any type outside the five built-in types (`validateRequest`, `requests.ts:1786`, the shared discriminated union
at `packages/shared/src/schemas/requests/index.ts:48-54`, `:104`). The custom-schema types the request wizard offers
(`apps/frontend/src/components/RequestWizard.tsx:71-88`) get 400 whatever the list holds (BUG-138; correction C1).

**A split child can have no usable founder.** Fission inserts both children with `creator_id` = the executing admin
(`services/community-service/src/services/fissionService.ts:211-221`), but that admin joins only the child their group
went to; each child's admin is promoted from its own group (`selectChildAdmin`, `:44-61`; promotion `:278-285`). The
config PUT needs the caller to be the creator **and** a live member (`config.ts:139`), so in the other child nobody
passes it. Fusion has no such gap: every member of both originals joins, and the executing admin, the creator, is made
admin (`fusionService.ts:57-95`). `creator_id` is otherwise read by the copy-from gate (`config.ts:375`), the creator
name in community responses (`communities.ts:199-207` and siblings), the config-editor render
(`ProfileTab.tsx:504-550`) and the member list's creator protection
(`apps/frontend/src/components/community/tabs/ActiveTab.tsx:235-266`).

Split children that already exist keep this gap (D17). The split record does not store which admin was promoted
(`communities.split_proposals`, `init.sql:1541-1560`), and every member row of a child is inserted in the split
transaction with the same `joined_at` (`fissionService.ts:230-238`; column default `CURRENT_TIMESTAMP`,
`init.sql:1421`). Splits made before Sprint 103 promoted no child admin at all (`selectChildAdmin` arrived in
`124caea3`). Every other community has a founder who joined it as an admin: ordinary creation
(`communities.ts:733-737`), fusion (`fusionService.ts:57-95`) and the curated demo (its creator is the community's first
admin membership, `services/simulation-service/src/fixtures/curatedDemo/compiler.ts:532-538`). A founder who later left
loses the gate by the Sprint 153 rule (`config.ts:138-139`), which is deliberate and unchanged.

**Both decay columns are nullable** (`init.sql:1121`, `:1124`: no `NOT NULL`). NULL reaches them through community
creation: the route validates a custom config, whose checks skip an omitted field, and then inserts the omitted field
as NULL (`services/community-service/src/routes/communities.ts:640-652`, `:686-731`). No other writer stores NULL:
the config PUT validates the merged row and rejects NULL (`config-validator.ts:212-219`, `:254-260`), so an unrelated
editor save on a row holding NULL fails; the evolution writers never touch these columns
(`services/reputation-service/src/database/communityEvolutionDb.ts:151-167`, `trustEvolutionDb.ts:130-142`); the
historical backfill `012_backfill_community_configs.sql:51`, `:54` inserts literals. The config GET
(`config.ts:25-96`), the public list (`config.ts:529-592`), the community page's rules (`ProfileTab.tsx:259-288`) and
the public configs page show the stored value as it is, so a NULL shows as blank while scoring would use a fallback.

**The global bond value has no range.** `social_graph.trust_decay_config.base_half_life_days` is `double precision`
with no CHECK (`init.sql:2956`), while the config column is an integer from 30 to 365 (`init.sql:1170`). Only two
writers set the global row, both to 30: migration `20260526-interaction-halflife.sql:28-31` and the demo baseline
writer (`baselineWriter.ts:268-272`). No route writes it: `PUT /trust/decay-config/:communityId` always names a
community (`services/social-graph-service/src/routes/trustDecayConfig.ts:40-57`).

**The page keeps stale copies after a save.** The community page loads the config and the settings once
(`apps/frontend/src/hooks/useCommunityData.ts:114-143`). The Settings save and the config editor save only show an
alert (`ProfileTab.tsx:160-187`); the hook exposes `refetchConfig` (`:211`, used by the provider save, `ProfileTab.tsx:451-457`)
and no settings refetch. After a first decay save on a row-less community the rules stay hidden until a reload, and a
later editor save sends its stale decay values back (it PUTs the whole edited config, `ProfileTab.tsx:166`).

**The bond setting is not a half-life.** The view divides by it inside `exp()` (`init.sql:3002`), so a one-interaction
bond is at e⁻¹ ≈ 37% after that many days. Karma's 180 days is a true half-life (`karmaService.ts:112`,
`Math.pow(0.5, age / HALF_LIFE_MS)`). Text that calls the bond value a half-life, or says a bond is "half as strong"
after it (search: `git grep -n -i -E "half[_ -]?life"` over `docs/adr`, `docs/guides`, `docs/concepts`, service
`src`, `CONTEXT.md` and `README.md`, and `apps/frontend/src`, karma and the ADR-039 rating fade set aside):
- ADR-056 `:15`, `:17` (plain words), `:46`, `:51-54`, `:77-82`; ADR-066 `:106-108`;
- `docs/guides/interaction-half-life.md` throughout (`:5`, `:9-15`, `:25-30`, `:47`, `:75-76`, `:86`);
  `docs/guides/community-trust-model-guide.md:61` (the Q5 table's "Half-life" column);
- code comments: `services/request-service/src/routes/requests.ts:582`, `services/request-service/src/services/unifiedFeed.ts:94`,
  `services/community-service/src/services/config-validator.ts:253`;
- frontend: `CommunityConfigEditor.tsx:539`, `types/community-config.ts:47`, `trust-model.ts:31`, `config-validation.ts:153`;
- social-graph-service `CONTEXT.md:83`, `:89`, `:99`, `:1035-1036`.

A regular expression finds the formula and claim lines among these (12 lines today: ADR-056 `:46`, `:77`; ADR-066
`:108`; the guide `:13`, `:25`, `:27`; the two request-service comments; social-graph `CONTEXT.md:83`, `:89`,
`:1035`, `:1036`). Acceptance 7's gate uses it, so the gate is red on today's tree.

Where "half-life" is only the name of the Sprint 68 feature, it stays: ADR-056's title, the guide's title and slug,
ADR-054 `:29`, ADR-070 `:27` and `:77`, and the migration's file name. The column and API names keep
`trust_decay_half_life_days` and `baseHalfLifeDays`.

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
to by `tests/tdd/sprint-117-projection-equivalence.test.ts` (a `tdd/` file, so CI's `npm test` never runs it).

**`raw_weight` writers outside service source, left unchanged** (same search over `scripts/` and the migrations):
- `20260525-trust-graph-foundation.sql:67-87` sets `raw_weight` from match counts, `ON CONFLICT … DO UPDATE`.
- `20260605-split-carry-trust-karma-backfill.sql:17-23` copies `raw_weight` to split children, `ON CONFLICT DO NOTHING`.
- `scripts/backfill-community-connections.sql:73-102` inserts new edges only (`ON CONFLICT DO NOTHING`), so carried
  weight 0 and `raw_weight` = Σ stay consistent.

The two migrations are safe because of where they run. The demo applies each migration once under the ledger
(`scripts/apply-migrations.sh:74-92`), so they never run again over real bonds. CI replays them every run
(`scripts/ci-apply-full-schema.sh`), but only over seed data that holds no carried bonds. Editing an applied migration
is never done. The new gotcha (plan Task 10) names all three, so a later replay against populated data is a known
trap.

---

## Design

### A. Karma decay honours the community setting (BUG-118)

- `karma_decay_half_life_days` is the one karma decay setting. 0 means no decay. A missing config row means the
  platform default, 180 days, held in one named constant in reputation-service. (A NULL exists only before the
  migration, which sets it to 180; section G.)
- At deploy, a community whose stored value is neither 0, NULL nor 180 (set by the questionnaire's 365/90/30 or the
  config editor) starts decaying at its own value. That is D2's intent, not a regression; the migration
  names each such community and its value in a notice, so the deploy record shows who changed.
- `getUserKarmaWithDecay` and its trend helper take the community's half-life. The decay arithmetic becomes one pure
  function, `(records, halfLifeDays, nowMs)`, unit-tested with exact values; 0 returns undecayed sums.
- The self summary (`GET /reputation/me/community-summary`) reports the community's effective `karma.half_life_days`
  (0 for no decay). The response shape is unchanged. The profile page's karma note (`profile.tsx:620`) states that
  value, or that karma does not fade at 0, in place of the fixed "6-month half-life".
- The decay preview reads the community's setting in days, accepts an optional `half_life_days` override (0–365), and
  reports days. Its months parameter and its `reputation.calculate_decayed_karma` call go. It has no frontend caller.
- The cleanup log report and the export read `karma_decay_half_life_days` from `community_configs`. The export's
  settings block names the field `karma_decay_half_life_days` in place of `reputation_half_life_months`.
- New communities default to 180 days, not 0. Today the config validator's default
  (`services/community-service/src/services/config-validator.ts:338`) and the new-community form
  (`apps/frontend/src/pages/communities/new.tsx:62`) are 0. Once 0 is honoured, that would silently create communities
  whose karma never fades. Both become 180, as do the column default, the templates and their seed (*Data model*).
- `communities.settings.reputation_half_life_months` is no longer read or written. The column stays (no drop). The two
  `reputation.calculate_decayed_karma` overloads are dropped; after the preview change nothing calls either, and one of
  them reads the retired column.
- Out of scope: `GET /reputation/karma/:userId` and the karma page show a lifetime total labelled "Total Karma Points"
  (`apps/frontend/src/pages/reputation/karma.tsx:98-100`). That label is accurate, and it stays.

### B. The Settings tab's decay form saves both real settings (D5, D6, D10)

- `GET /communities/:communityId/settings` (any active member, unchanged) returns `karma_decay_half_life_days` and
  `trust_decay_half_life_days` as the community's *effective values*. It stops returning `reputation_half_life_months`.
- `PATCH /communities/:communityId/settings` accepts `karma_decay_half_life_days` (integer 0–365) and
  `trust_decay_half_life_days` (integer 30–365), the config validator's rules, either or both, and writes them to the
  community's `community_configs` row under the route's existing live-admin check. It rejects
  `reputation_half_life_months`, `karma_decay_enabled` and `karma_half_life_months` with a 400 naming the replacement,
  so a stale client fails loudly instead of saving nothing.
- **A field the request omits keeps its effective value.** On an existing row the omitted column is not written. On a
  community with no row, the created row takes the omitted field's effective value (karma 180; bonds the global row,
  else 30), never a hard-coded 30. The route's lifetime settings (`communities.settings`) and the decay settings
  (`community_configs`) are written in one transaction: a request with any invalid field writes nothing.
- **A community with no config row** gets one on its first decay save, built by the shared row-creation rule (section
  E, D13), so the form works for merged, split and curated demo communities.
- The form: a karma checkbox with a days input (1–365; unchecked saves 0) and a "Bond fade time (days)" input
  (30–365). It loads the effective values. It sends an explicit list of the fields it edits, never the spread GET
  object.
- **After a successful save the page reloads both copies.** The Settings save and the config editor save each refetch
  the config and the settings (the hook gains a settings refetch beside `refetchConfig`), so the rules section, the
  Settings form and the editor show what was stored. A first decay save on a row-less community shows the rules
  section without a page reload, and a later editor save sends the stored decay values, not the ones loaded before.
  A failed save refetches nothing and keeps the user's edits.
- The same PR does not fix the form's two lifetime fields the server has no column for (`match_ttl_days`,
  `session_ttl_days`; `settings.ts:91-97` destructures neither, and no migration creates them). They are logged as
  BUG-135.

### C. Bond fading follows the community setting (D3, D4, D14)

- `trust_decay_half_life_days` becomes the community's **bond fade time** (ADR-056's `half_life`, which is a 1/e time
  constant, not a half-life). `social_graph.trust_edges_live` reads its effective value: community config value, then
  the global `trust_decay_config` row, then 30. The formula does not change. A community `trust_decay_config` row's
  `base_half_life_days` is no longer read: the migration copies each such value into the community's config row first
  (*Data model*). Its `stability_growth_rate` and `disappearance_threshold` are still read, with today's fallbacks
  (`getDecayConfig`: community row, else global row; `trustGraph.ts:91-99` reads only the threshold and is unaffected).
- `PUT /trust/decay-config/:communityId` rejects `baseHalfLifeDays` with a 400 naming the Settings form and the
  community config field, **after** its live-admin check, so a non-admin still gets 403 first. It still accepts the
  other two. Its response and `GET /trust/decay-config/:communityId` both report the effective `baseHalfLifeDays`,
  never the legacy column the upsert returns today (`trustDecayConfigDb.ts:73-79`).
- Path computation reads each edge's `current_weight` from `trust_edges_live`. `computeEffectiveWeight` and its
  six-month constant go, as ADR-056's builder note requires ("All `getTrustGraph*` functions must query
  `trust_edges_live`").
- Defaults move to the bond scale: column default 30, `config-validator.ts:341` 30, new-community form
  (`apps/frontend/src/pages/communities/new.tsx:65`) 30, the three `config_templates` rows and their seed 30. The
  questionnaire's `generosity_memory` choices write trust values of 180 (forever), 60 (seasonal) and 30 (present). Karma
  values (365/90/30) are unchanged. The platform bond default (`?? 30.0` in
  `services/social-graph-service/src/database/trustDecayConfigDb.ts:36`, `:56`) becomes one named constant.
- Labels (D14): "Bond fade time (days)" in the config editor (`apps/frontend/src/components/CommunityConfigEditor.tsx:538-544`),
  the Settings form, the field label map (`apps/frontend/src/lib/trust-model.ts:31`), the validation message
  (`apps/frontend/src/lib/config-validation.ts:150-153`), the type comment (`apps/frontend/src/types/community-config.ts:47`)
  and the community page. Help text: a bond with one interaction falls to about a third of its strength in this many
  days, and each new interaction slows the fade. API and column names keep `trust_decay_half_life_days`.
- Every other text on the list under *The bond setting is not a half-life* changes in the same PR: the ADRs and guides
  (*User guide and doc updates*), the three code comments (the formula's denominator becomes the community's bond fade
  time), and social-graph-service's `CONTEXT.md`. The names listed there as feature names stay.

### D. Fusion keeps the carried bond (BUG-119, D7, D8)

- New column `social_graph.trust_edges.carried_weight double precision NOT NULL DEFAULT 0`. Every recompute sets
  `raw_weight = carried_weight + Σ count × weight`, in `rawWeightSql`, `computeRawWeight` and the baseline writer's
  copy of the formula. `computeRawWeight` takes the carried weight with no default, so a caller cannot omit it.
- `executeFusion` reads the originals' bonds from `trust_edges_live` and writes **one** row per normalized pair:
  `carried_weight = raw_weight = round2(0.70 × Σ current_weight)` across both originals, stability = the higher one,
  counts 0, `last_interaction_at` = the merge transaction's time. No pair is dropped by a conflict.
- Fission copies `carried_weight` with the rest of the bond.
- Forward only: no migration repairs bonds merged earlier. BUG-119's entry says so.

### E. Merged and split communities inherit decay settings (D11, D12, D13)

- **Shared row-creation rule** (community-service, one function, D13): creating a `community_configs` row for a
  community that has none sets the two decay values it is given, `community_evolution_enabled = false` and
  `visibility_mode = 'members_only'`, and leaves every other column at its column default. Every scoring and feed
  reader then behaves as it did with no row (see *Communities with no config row*); only the decay values change. The
  row-presence readers change as D13 decides: config GET returns the row, the community page shows its rules, a
  founder who is a live member saves in the config editor, and `GET /communities/configs/public` still omits the
  community until an admin makes it public or hybrid. The Settings save (section B), fission, fusion and the migration's bond step all use it.
- **A created row is savable by its founder.** Its `enabled_request_types` stays `[]`, which D16 makes valid, so the
  founder's first editor save passes the validator, and an edit that does not touch request types keeps `[]`: the
  community adds no request-type restriction of its own, so it accepts every type the platform accepts (the five
  built-in types; `requests.ts:1786` refuses any other before the list is read, C1). Every other column default already
  passes the validator (*Current state*). Both copies of the rule accept `[]`: community-service's
  `config-validator.ts` and the frontend's `config-validation.ts`, which keep checking a nonempty list's entries.
- **A split child's founder is its promoted admin (D15).** Fission sets each child's `creator_id` to the admin it
  promotes there, inside the split transaction. The executing admin's own child keeps them; the other child gets
  its own promoted admin. Each child then has a founder who is a live member and passes the config PUT's existing gate.
- **Split children made before this PR keep their recorded founder (D17).** Nothing rewrites their `creator_id`. When
  one gets a config row (a live admin's Settings save, or the migration's bond step), its rules show and its decay
  settings stay editable in the Settings form. Where its recorded founder is not a live member, the config PUT refuses
  every caller with 403, exactly as it does today: the founder gate runs before the row lookup (`config.ts:138-158`).
  BUG-137 records this.
- **Inheritance reads effective values,** never a raw `LEFT JOIN` column: a parent with a row passes on its stored
  values, and a row-less parent counts as karma 180 and bonds the global row, else 30.
- **Fission:** if the parent has a config row, each child gets a row through the shared rule with the parent's two
  effective decay values. If the parent has none, the children get none, which already means the same values.
- **Fusion:** if either original has a config row, the merged community gets one through the shared rule. Each decay
  setting takes the longer memory of the two parents' effective values (an original with no row counts as its
  effective values), and karma 0 beats any number of days. If neither has a row, the merged community gets none.
- Out of scope: inheriting any other config field (D11).

### F. Ride-alongs

1. **Records.** BUG-120 to BUG-133 read "fixed in Sprint 153 (ADR-111), deployed 2026-12-13 (#355, v11.127.0)", the
   form BUG-113 uses (`docs/BUGS.md:3108`). ADR-110's header and index line (`docs/adr/README.md:87`) read Implemented,
   with evidence: Sprint 152 PR B, #354 `a36684b1`, v11.126.0, deployed 2026-12-12, CI/CD run 48925734572 (its
   *Deploy to Demo* job succeeded at 2026-12-12T03:49:57Z).
2. **Review rounds read the head's CI.** `.claude/skills/sprint-planning/SKILL.md` Step 5d: the author's rule 3 and the
   reviewer prompt template require `gh run view <id> --json conclusion,jobs` for every workflow run on the head SHA,
   comparing the job count with `.github/workflows/ci.yml` (a passing checks list can hide jobs that were never
   created). A red or missing required job is a P1 unless the PR names it as a known external failure.
   `.claude/skills/review-response/SKILL.md:64` already requires this for another agent's progress report; Step 5d
   points to it. Sweep `claude.md` *Session Workflow* and `.claude/handoff/README.md`, which describe review rounds,
   for the same gap.
3. **PR template.** `.github/pull_request_template.md:33` ("whether each needs a re-run") becomes wording that requires
   a fresh run on the final head for any commit after the tested one, naming each SHA and the run that covers it.
4. **CodeQL #680** (`js/shell-command-injection-from-environment`, "This shell command depends on an uncontrolled
   absolute path", `tests/regression/sprint-149-deploy-rollback-point.test.ts:63`). The source is `REPO_ROOT`,
   `path.resolve(__dirname, '..', '..')` (`:21`), which reaches `bash -c` as the positional argument
   `toPosix(LIB)` (`:23`; `:236`, `:254`, `:277`, `:290`, `:301`, `:318`). CodeQL counts every element of a
   `bash -c` argument array as shell input, positional arguments included, so the quoted `"$1"` is flagged although
   bash reads it as data (C3). Fix: pass the lib path in the spawn's environment instead,
   `sandboxEnv(sb, { ROLLBACK_LIB: toPosix(LIB) })`, and have each script `source "$ROLLBACK_LIB"`; the missing-lib
   bite proof (`:261-266`) passes its path the same way. CodeQL does not treat the `env` option as shell input. The
   test's assertions do not change. If the PR's analysis still reports #680, stop: dismissing it is the
   maintainer's call.

### G. A stored decay value is always the value scoring uses

Every route that returns or saves a stored decay value then shows or validates what scoring uses, without resolving
anything itself, because no stored value can be NULL or unrepresentable:

- **No NULL.** The migration resolves each NULL by the *effective value* rule and then makes both decay columns
  `NOT NULL` (*Data model* step 4a). Community creation fills a decay field its custom config or template omits with
  that field's effective value for a row-less community (karma 180; bonds the global row, else 30), through the shared
  module of section E, instead of inserting NULL. No other writer stores NULL (*Current state*).
- **No unrepresentable global value.** The migration rounds the global row's `base_half_life_days` to whole days and
  clamps it to 30–365, naming the change in a notice, then adds a CHECK that keeps the global row in that range and
  whole (*Data model* step 2a). Community `trust_decay_config` rows are not constrained, since their base value is no
  longer read. Every effective bond value then fits the config column, so the view, the Settings GET, a first save,
  community creation, fission and fusion all see and store the same number.
- **The ordinary config routes need no resolver.** The config GET, the PUT's merge and validation, the public list,
  the community page's rules and the public configs page read stored values that equal the effective values. An
  unrelated config editor save on any row passes validation (D16 covers `enabled_request_types`). The copy-from route
  stays out of scope (BUG-136); its source values are never NULL after the migration.
- **Row-less readers use the effective value.** Where a reader may meet a community with no row, it applies the
  rule, never a raw `LEFT JOIN` column: the Settings GET, the self summary, the decay preview, the export, the cleanup
  log report, inheritance and the merge comparison (karma 180; bonds the global row, else 30). The view already does so
  through its `COALESCE`.

---

## Data model

One migration, `infrastructure/postgres/migrations/20261216-community-decay-settings.sql`. It has no file-level
`BEGIN`/`COMMIT`, and its work is a single `DO $migration$ … $migration$;` block, per
`docs/gotchas/migration-appliers-disagree-on-transaction-wrapping.md`. It must be safe to replay over a regenerated
`init.sql`, and replay must leave the normalized schema dump unchanged.

1. `trust_edges.carried_weight double precision NOT NULL DEFAULT 0` (`ADD COLUMN IF NOT EXISTS`). It lands after
   `stability`, the table's last column.
2. `trust_edges_live` is dropped (`DROP VIEW IF EXISTS`) and created again. **Not** `CREATE OR REPLACE`: the live view
   ends `stability, current_weight`, and inserting `carried_weight` before `current_weight` renames a column position,
   which replace refuses. The new view lists the table's columns in table order, `carried_weight` after `stability`,
   then `current_weight`. Its fade time is `COALESCE(community config value, global row, 30)`; the `exp()` formula is
   unchanged.
2a. **Global bond row** (not guarded; idempotent, so a replay changes nothing). The global row's
   `base_half_life_days` is rounded to whole days and clamped to 30–365. If that changes it, a `RAISE NOTICE` names
   the old and new value: bonds in every community without its own value now fade on the new value. Then, if missing,
   it adds `CHECK (community_id IS NOT NULL OR (base_half_life_days BETWEEN 30 AND 365 AND base_half_life_days =
   round(base_half_life_days)))` on `social_graph.trust_decay_config`. Both global writers write 30, which passes.
3. **Bond data step**, guarded to run only while the column default is not yet 30; when skipped it raises a notice
   saying so.
   - For each community with a config row (including a NULL value), the value becomes its effective bond fade time
     today: its own `trust_decay_config.base_half_life_days`, else the global row's (after step 2a), else 30.
   - For a community with its own `trust_decay_config` row but **no** config row, it creates a config row through the
     shared rule of section E (D13: evolution off, `members_only`, other columns at defaults) holding that value, so
     the view keeps reading it.
   - Values are rounded to whole days and clamped to 30–365. Each community whose value changes by rounding or
     clamping is named in a `RAISE NOTICE`.
   - Then it sets the default to 30.
4. **Karma data step**, guarded to run only while the column default is not yet 180; when skipped it raises a notice.
   It sets 0 and NULL values to 180, then sets the default to 180. A replay can never overwrite a later admin's
   deliberate 0. Each community with any other value is named, with its value, in a notice: its karma starts
   decaying at that value at deploy (D2).
4a. **No NULL** (not guarded; idempotent). Both decay columns get `SET NOT NULL`. Steps 3 and 4 have left no NULL on
   a first run, and a replay finds the columns already `NOT NULL`. If a NULL were somehow left, the statement fails and
   the migration stops, which is the intended loud failure.
5. `config_templates`: each template's `config_json` gets karma 180 and trust 30.
6. `trust_question_choices` (`generosity_memory`): the `config_delta` trust values become 180, 60 and 30.
7. Drop both `reputation.calculate_decayed_karma` overloads, `(uuid, uuid)` and `(integer, timestamp with time zone,
   integer)`, with `DROP FUNCTION IF EXISTS`.
8. Column comments state the meaning: karma = a half-life in days, 0 = no decay; trust = the bond fade time in days
   (a 1/e time constant, D14).

**Seed data.** `infrastructure/postgres/init.sql` is the schema plus curated seed rows spliced in from
`infrastructure/postgres/seed-data.sql` (`scripts/regenerate-init-sql.sh:172-174`), including the three template rows
(`init.sql:7145-7149`, `seed-data.sql:34-38`). A database booted from `init.sql` (`infrastructure/docker/docker-compose.yml:16`)
has this migration in its ledger and never runs step 5. So `seed-data.sql`'s template rows change to karma 180 and
trust 30 in the same PR. `seed-data.sql` holds no questionnaire rows; that predates this sprint.

**Replay.** CI rebuilds by replaying every migration over `init.sql` (`scripts/ci-apply-full-schema.sh`).
- Steps 5 and 6 are **not** guarded. They set fixed values, so running them on every replay is safe. Step 6 must run
  every time: `init.sql` seeds no questionnaire choices, so each replay of `20260404-trust-questions.sql:39-74` inserts
  the old values into an empty table. Migration 011's template inserts do nothing on replay (`ON CONFLICT (name) DO
  NOTHING`, `011_community_configuration_system.sql:119`, `:149`, `:177`), because the seeded rows already exist.
- Replaying `20260526-interaction-halflife.sql:35` over the regenerated `init.sql` expands `te.*` to the table's
  columns, `carried_weight` included, followed by `current_weight`. That is the new view's exact column list, so its
  `CREATE OR REPLACE` succeeds. It brings back the old half-life source, and this file then drops and recreates the
  view.
- Replaying `001_ephemeral_data_and_decay.sql:234` recreates `calculate_decayed_karma(uuid, uuid)` with
  `CREATE OR REPLACE`, and this file drops it again.
- Steps 2a and 4a are no-ops on replay: the regenerated `init.sql` already holds the CHECK and the `NOT NULL`s. Every
  earlier migration that writes these tables on replay passes them: `20260526-interaction-halflife.sql:28-31` inserts
  the global row at 30, and `012_backfill_community_configs.sql` inserts literal decay values (and finds no
  communities, since `seed-data.sql` seeds none).
- The integration test asserts the final view's column order and fade-time source, and that neither function exists.

**Proving the data steps.** CI's database is already migrated before Jest runs (`.github/workflows/ci.yml:325-329`),
so its defaults are 180 and 30 and both guarded steps skip. A test that only inserts rows and replays proves nothing.
The root integration suite (serial: `maxWorkers: 1`, `tests/jest.integration.config.js:54`) therefore builds the
pre-migration state itself, inside one transaction it rolls back:
1. Drop the new view and `carried_weight`, restore the old defaults (0 and 90), drop both `NOT NULL`s and the global
   row's CHECK, recreate the old view from `20260526-interaction-halflife.sql`'s own text, and create both dropped
   functions.
2. Set up fixture rows with old values. Rows CI's database already holds are **never inserted a second time**: the
   global `trust_decay_config` row (one per database, `uq_trust_decay_config_global`,
   `20260526-interaction-halflife.sql:24-25`), the three templates (unique `name`, `init.sql:3268`) and the
   `generosity_memory` choices (unique `(question_id, value)`, `init.sql:3422`) are set back to their old values with
   an upsert on those keys, which works whether or not the row exists. New communities are inserted: karma 0, NULL, 90
   and 180; bond values in config rows, NULL and set, with and without a community `trust_decay_config` row; two
   communities whose own `trust_decay_config` row holds a fractional value (45.5) and a value above 365 (400); a
   community with only a `trust_decay_config` row; and a row-less community. Each has edges with a known
   `raw_weight`, stability and last interaction.
3. Run the migration file's exact text once, as the ledger applier does (`scripts/apply-migrations.sh:84-89` wraps it
   in one transaction), with the global row at 45. Assert every stored value and every notice: a config row holding a
   NULL bond value ends at 45. For each community whose fade time is representable, the view's `current_weight` for
   the same edges is **equal** before and after. For each community whose own fade time is rounded or clamped
   (45.5 → 46, 400 → 365), assert the **exact** new `current_weight` computed from the new fade time, and the notice
   that names it.
4. Roll back to a savepoint taken after step 2 and run the file again with the global row at 45.5, then again with
   it at 400. Assert the global value 46 and then 365, the notice each time, and the exact new weights of every
   community that follows the global row (row-less, and config rows that held NULL).
5. After the migration, assert that a NULL in either decay column and a global value of 400 or 45.5 are each refused.
6. Make deliberate admin edits (karma 0, bond 45), run the file again as CI's untracked replay does, and assert that
   nothing changed.

CI's own replay over `init.sql` (`ci-apply-full-schema.sh --drift-check`) still covers the schema side on every run.

`infrastructure/postgres/init.sql` is regenerated, never hand-edited, through `.github/workflows/regenerate-init-sql.yml`,
because this Windows host has no Docker. See plan Task 3.

---

## API changes

| Method, path | Change |
|---|---|
| `GET /communities/:communityId/settings` | Adds the effective `karma_decay_half_life_days` and `trust_decay_half_life_days`; drops `reputation_half_life_months`. Active member, unchanged. |
| `PATCH /communities/:communityId/settings` | Accepts `karma_decay_half_life_days` (0–365) and `trust_decay_half_life_days` (30–365), either or both, and writes `community_configs`, creating the row by the section E rule if missing; an omitted field keeps its effective value; one transaction with the lifetime settings. A retired field gets a 400. Live admin, unchanged. |
| `GET /communities/:id/config`, `PUT /communities/:id/config` | Route code unchanged. For a community that gains a row (D13) they return and save it instead of 404. The PUT's validator accepts `enabled_request_types: []`, meaning no restriction (D16). Stored decay values are never NULL (section G). The PUT's founder gate is unchanged: a split child made before this PR keeps its recorded founder (D17). |
| `POST /communities` | A decay field the custom config or template omits is stored as its effective value for a row-less community, never NULL (section G). A custom config with `enabled_request_types: []` is accepted (D16). |
| `GET /communities/configs/public` | Code unchanged; its decay values are never NULL (section G). |
| `POST /communities/:communityId/splits/:splitId/execute` | Each child's `creator_id` is the admin promoted in it (D15); each child copies the parent's effective decay values (section E). |
| `POST /communities/:communityId/fusions/:fusionId/execute` | One carried bond per pair (section D); the merged community takes the longer memory of each decay setting (section E). |
| `GET /communities/:communityId/settings/decay-preview` | Days: the community's value, or `?half_life_days=` 0–365; `half_life_months` goes. Admin, unchanged. |
| `GET /communities/:id/export` | The settings block exports `karma_decay_half_life_days`. |
| `GET /reputation/me/community-summary` | `karma.half_life_days` is the community's effective value (0 = no decay). |
| `PUT /trust/decay-config/:communityId` | `baseHalfLifeDays` gets a 400 naming the community setting, after the live-admin check. An accepted PUT's response reports the effective `baseHalfLifeDays`. |
| `GET /trust/decay-config/:communityId` | `baseHalfLifeDays` is the effective value the view uses. |

Error responses follow ADR-074: `{ success: false, message, error: "CODE" }`.

## Frontend changes

- `ProfileTab.tsx`: karma display shows no decay at 0, else "N day half-life"; "Bond fade time: N days" in place of
  "Trust Decay"; the Settings form per section B. The rules section now renders for a community that gains a row
  (D13). After a successful Settings save or config editor save it refetches the config and the settings (section B).
- `api.ts` `updateSettings` type, `useCommunityData.ts` settings type and fallbacks, and a settings refetch exposed
  beside `refetchConfig` and passed through `pages/communities/[id].tsx` and `StewardshipTab.tsx` as `refetchConfig` is.
- `profile.tsx:620`: the karma note states the community's effective half-life.
- `CommunityConfigEditor.tsx`, `trust-model.ts`, `config-validation.ts`, `types/community-config.ts`, `new.tsx` (karma
  default 180, bond default 30), `communities/configs/public.tsx`: labels, defaults, 0 shown as no decay.
  `config-validation.ts`'s `validateRequestTypes` also accepts `[]` (D16), keeping its checks on a nonempty list.
- `reputation/trust.tsx:124` stays: it describes ADR-039's rating fade, which this sprint leaves at six months.

## User guide and doc updates

- Guides: `docs/guides/understanding-karma-guide.md` (`:31` says karma and the trust score decay at the community's
  half-life; it becomes: karma at the community's karma half-life, bonds at its bond fade time, the trust score's
  rating fade a fixed six months), `community-admin-guide.md:63` and `admin-community-guide.md:207`, `:307` (the
  Settings form, days, 0 = no decay, bond fade time, who may change them; the export field),
  `community-trust-model-guide.md` (Q5 table on the bond scale), `fusion.md` (*What Gets Carried Over*: 70% of present
  strength, summed per pair, kept through later interactions; the longer memory of the two decay settings; the merged
  community's rules show and are not listed publicly, D13), `community-fission.md` (each child copies its parent's
  decay settings; each child's founder is the admin promoted in it, D15; children split earlier keep the executing
  admin as founder, D17), `interaction-half-life.md` throughout
  (every line on the list under *The bond setting is not a half-life*: the base value is a fade time, about 37% after
  that many days, not "half as strong"; it is the community's setting, default 30; keep the guide's title and slug),
  and `community-trust-model-guide.md:61` (the Q5 column header becomes the bond fade time).
- `services/cleanup-service/README.md:211-218`: the runbook queries `reputation_half_life_months` and calls the dropped
  `calculate_decayed_karma`; replace both with the current settings query.
- Concepts: `docs/concepts/trust-and-karma.md:21` ("6-month half-life") and `:84`, `reputation-decay.md:23-29` (karma
  and bonds, not "karma and trust scores"), `trust-questions.md:23`. `trust-score.md:67-71` describes the trust score's
  fade without a figure and stays.
- ADR-112 (new), amendments to ADR-011, ADR-030 (an empty `enabled_request_types` means no restriction and is valid,
  D16, replacing `:165`; both decay columns are `NOT NULL`), ADR-044, ADR-056 (the setting is the community's; it is a
  1/e fade time, so `:15`, `:17`, `:46`, `:51-54` and the `:77-82` table's "half-life" wording is corrected),
  ADR-057 (children inherit the decay settings; each child's founder is its promoted admin, D15; earlier children keep
  their recorded founder, D17), ADR-058, and
  ADR-066 (`:106-108`: the prior-interaction signal reads the fade-time-decayed weight; the denominator is the
  community's bond fade time), and ADR-110 status.
- Stale ADR-navigation instructions: `ADR_GROUPS` no longer exists. `scripts/generate-docs.ts:637-672`
  (`deriveAdrGroups`) builds the menu from each ADR's `Nav group` and `Nav order` lines and `docs/adr/nav-groups.json`.
  `claude.md:133`, `apps/claude.md:71` and `docs/gotchas/landing-docs-are-generated-never-authored.md:12-13` still say
  to edit `ADR_GROUPS`; they are corrected in this PR, since ADR-112 is the next to follow them.
- Service `CONTEXT.md` for reputation-, community-, social-graph- and cleanup-service (including the
  `calculate_decayed_karma` entries at `services/cleanup-service/CONTEXT.md:150-156`, `:296-301`, `:452`);
  `services/registry.json` API entries for the changed routes; `docs/BUGS.md` (BUG-118 and BUG-119 fixed; BUG-120 to
  BUG-133 deployed; BUG-135 to BUG-138 new; BUG-134 is the landing-header entry logged separately, C2). social-graph-service's `CONTEXT.md:83`, `:89`, `:99`, `:1035-1036` describe the
  base value as a half-life; they are corrected with the rest. community-service's `CONTEXT.md` records D15, D16, D17
  and the `NOT NULL` decay columns, and its config DDL snippet (`:361`, default 90) shows the new defaults.
- Landing pages are regenerated from these sources, never authored in `apps/landing/src/data/docs/`.

---

## Critical implementation notes

1. **Migration shape.** No `BEGIN`/`COMMIT`; one `DO $migration$` block; replay-safe. The bond view is dropped and
   created again, never `CREATE OR REPLACE`d, with `carried_weight` after `stability` and before `current_weight`. The
   two per-community data steps are guarded on the column default not yet being the new value (30, 180), and raise a
   notice when skipped. The template and questionnaire updates are not guarded: they set fixed values, and each CI
   replay re-inserts the old questionnaire choices into an empty table first. The global-row step (2a) and the
   `NOT NULL` step (4a) are not guarded either; both are idempotent. `seed-data.sql` changes with the
   templates. CI's database is already migrated, so the data steps are proved from a pre-migration state the root
   integration suite builds itself (spec *Proving the data steps*). Run the `migration-validator` agent (or apply its
   file directly) before committing. Regenerate `init.sql` through the workflow; never hand-edit it.
2. **Today's behaviour is the baseline.** At deploy, no bond's strength changes, and karma stays at 180 days (equal to
   today's `6 * 30` days) for every community whose stored value was 0 or NULL. Three exceptions, each named in a
   migration notice: a community whose own bond value is fractional or outside 30–365 is rounded or clamped; a global
   bond value that is fractional or outside 30–365 is rounded or clamped, which moves every community that follows it;
   and a community whose stored karma value is anything else starts decaying at that value (D2). The proof asserts
   equal view output before and after for every representable value, and the exact new weight and its notice for
   every rounded or clamped one (spec *Proving the data steps*).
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
    edits, seven are in that baseline: 011, 030, 044, 056, 057, 058 and 066. Rehash exactly those, list them under
    `amendedBySprint155`, and keep the 106-file count. ADR-110 (Sprint 152) and ADR-112 are not in the baseline.
    ADR-054 and ADR-070 use "half-life" only as the Sprint 68 feature name and are not edited.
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
    - `services/community-service/tests/regression/config-validation.test.ts:172-185` expects `[]` to be rejected
      (D16 makes it valid), and `:570-584` expects more than five errors from a config whose `[]` was one of them. The
      first asserts `[]` is accepted; the second asserts the exact set of error fields.
    - `apps/frontend/tests/unit/config-validation.test.ts:64-68` expects the frontend validator to reject `[]`, and
      `:333-349` expects `enabled_request_types` among the error fields. The first asserts `[]` is accepted; the second
      asserts the exact set of error fields (`member_cap`, `karma_split_helper`).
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
    false`, `visibility_mode = 'members_only'`, the rest at column defaults (`enabled_request_types` stays `[]`, valid
    under D16). A test proves that every scoring and feed reader listed under *Communities with no config row*
    (standing backfill included) reads a created row the same as no row, decay values aside, and that the
    row-presence readers behave as D13 decides: config GET returns the row, `GET /communities/configs/public` does
    not list it, and the founder's config PUT of one unrelated field returns 200 and keeps `[]`. A split child's
    founder is the admin promoted in it (D15), so the founder of **each** child passes that PUT. A split child made
    before this PR keeps its recorded founder (D17): when a live admin's Settings save gives it a row, its rules show,
    and where that founder is not a live member the config PUT still returns 403 to every caller, as it does today. No
    gate is broadened.
15. **Effective values everywhere.** The Settings GET, the self summary, the decay preview, the export, the cleanup
    log report, inheritance, the merge comparison and the decay-config responses use the *effective value* (a row's
    stored value; with no row, karma 180 and bonds the global row, else 30), never a raw `LEFT JOIN` column. A PATCH
    that omits a field keeps that field's effective value.
16. **The bond setting is a fade time, not a half-life (D14).** The view's `exp(-days / (stability × setting))` is
    unchanged: at `days = setting` and stability 1 a bond is at e⁻¹ ≈ 36.79% of its raw weight. Every label, help text,
    code comment, guide, ADR and `CONTEXT.md` line on the spec's list says so, and a test pins that exact value. The
    acceptance 7 gate fails if the formula or claim lines come back.
17. **A stored decay value is always the effective value (section G).** The migration resolves every NULL, then makes
    both decay columns `NOT NULL`; it rounds and clamps the global bond row to whole days from 30 to 365 and adds a
    CHECK that keeps it there. Community creation stores an omitted decay field's effective value, never NULL. So the
    config GET, the PUT's validation, the public list and the community page need no resolver of their own.
18. **After a save the page reloads both copies.** A successful Settings save or config editor save refetches the
    config and the settings; a failed one refetches nothing. Without it, a first save leaves the rules hidden and a
    later editor save writes old decay values back.

---

## Acceptance

1. A community set to a 30-day karma half-life shows 30 days, and its members' current karma and trend use 30 days. At
   0, karma does not decay and the page says so. With no config row, karma uses 180 days. Exact values are proved in
   unit tests on the pure function and in a root integration test against the database.
2. For an edge with `raw_weight` 10, stability 1 and its last interaction exactly 60 days ago, `trust_edges_live`
   gives `current_weight` 10 × e⁻¹ = 3.6788 (to four places) in a community whose bond fade time is 60, and 10 × e⁻² =
   1.3534 in a 30-day community. An accepted decay-config PUT and the GET both report the effective value even when a
   legacy community `trust_decay_config` row disagrees.
3. The migration, run from the pre-migration state the integration suite builds (*Proving the data steps*), preserves
   today's values: karma 0 and NULL become 180, and other karma values stay and are named; each community's trust value
   becomes its effective bond fade time (its own row, the global row, 30); a community with its own bond row and no
   config row gets a row by the D13 rule holding that value; a fractional or out-of-range value, its own or the global
   row's, is rounded or clamped and named. The view's output for the same edges is **equal** before and after for
   every community whose fade time is representable, and **exactly** the value the new fade time gives for every
   community whose fade time was rounded or clamped (45.5 → 46 and 400 → 365, own and global). A replay after admin
   edits changes no value and no schema, the final view's column order is as specified, and both functions are gone.
4. The Settings form loads both effective values and saves them to `community_configs`. A karma-only save on a
   community with no row, while the global bond row holds 45, creates a row with that karma and bond 45; on an existing
   row it leaves the bond column untouched. The created row follows D13: config GET returns it, `/communities/configs/public`
   does not list it, evolution is off, and the founder's config PUT changing only `member_cap` returns 200 and leaves
   `enabled_request_types` `[]`, after which a `generic` request is still accepted (`[]` adds no community
   restriction; a type the platform refuses stays refused, C1). A non-admin gets
   403; a retired field gets 400; a request with any invalid field writes nothing, lifetime settings included.
5. A fusion with a pair bonded in both originals produces one merged bond with `carried_weight = round2(0.70 ×
   (currentA + currentB))`. After one more interaction its `raw_weight` is that plus the interaction's weight.
6. A split copies its parent's two stored decay values to each child. A merge takes the longer memory of each
   effective value (karma 0 the longest): a row-less original, while the global row holds 45, counts as bond 45, so
   merging it with an original at bond 30 gives 45. Parents without rows produce children without rows.
   Created rows follow D13. Each split child's `creator_id` is the admin promoted in it (D15): the executing admin
   for the child they join, the other child's promoted admin for the other, and that founder's config PUT returns
   200 in **both** children. A split child that exists before the split code changes (fixture: `creator_id` is a user
   who is not a member of it, and the child has an active admin and no row) keeps that `creator_id` (D17). Its
   admin's Settings save creates its row by the D13 rule and its config GET returns the row, while the config PUT
   returns 403 to that admin and to the recorded founder, as before the save.
7. A root regression gate fails on each of these red cases, each demonstrated on a known-bad input:
   - a `raw_weight` recompute in `services/*/src` without `carried_weight` (the baseline writer's current formula);
   - the literal `6 * 30 * 24 * 60 * 60 * 1000` in reputation- or social-graph-service `src`;
   - the identifiers `computeEffectiveWeight` or `KARMA_HALF_LIFE_DAYS` in those trees;
   - the bond formula written with a half-life denominator, or a "half as strong" or "effective half-life" claim, in
     `services/*/src`, service `CONTEXT.md` and `README.md`, `docs/adr`, `docs/guides`, `docs/concepts`,
     `apps/frontend/src` and `packages/shared/src` (red on today's tree: the 12 lines under *The bond setting is not
     a half-life*).

   Its allowlist names exactly the permitted values, each with a reason: the named platform default constants, and
   `feedbackDb.ts`'s ADR-039 `halfLifeMonths = 6`, which is out of scope. The root integration test asserts each
   workspace's named default equals its column default in the migrated database.
8. Records: BUG-118 and BUG-119 fixed; BUG-120 to BUG-133 deployed; BUG-135 to BUG-138 logged; ADR-110 Implemented;
   ADR-112 Accepted in the PR (Implemented after deploy). No live instruction names `ADR_GROUPS`:
   `git grep -n ADR_GROUPS -- claude.md AGENTS.md CONTRIBUTING.md apps/claude.md docs/gotchas .claude/skills .claude/agents scripts`
   finds nothing. Archived handoffs, test fixtures, `docs/IDEAS.md` and sprint specs, plans and handoffs are history
   and keep it.
9. CodeQL's analysis of the PR head reports alert #680 fixed. The Step 5d text and the PR template carry the new rules.
10. A stored decay value is the value scoring uses (section G). In the migration proof, a config row holding a NULL
    bond value while the global row holds 45 ends at 45 (*Proving the data steps* step 3), and afterwards the database
    refuses a NULL in either decay column and a global bond value of 400 or 45.5. `POST /communities` with a custom
    config that omits both decay fields stores karma 180 and the global row's bond value, never NULL. For a committed
    row holding bond 45, the config GET returns 45, the view's fade time for that community is 45, and an unrelated
    config PUT returns 200.
11. After a successful Settings save the page refetches the config and the settings: on a row-less community the
    rules section appears without a reload, and a following config editor save sends the decay values just stored,
    not those loaded before. A successful config editor save refetches both as well; a failed save refetches nothing.

## Out of scope

- The trust score's rating half-life (ADR-039), the 12-month interaction window and the trust-metric SQL.
- Repairing bonds merged before this PR (D8).
- Inheriting config fields other than the two decay settings (D11).
- Lifetime karma totals on the karma page, the dead `getCommunityLeaderboard` helper, and other raw `SUM(points)` reads.
- The Settings form's `match_ttl_days` and `session_ttl_days` fields (BUG-135).
- Dropping `communities.settings.reputation_half_life_months` or `trust_decay_config.base_half_life_days`.
- Seeding questionnaire rows in `seed-data.sql`.
- Fixing the config copy-from route (BUG-136).
- Changing the bond formula to a true half-life (D14).
- Changing the founder of split children made before this PR, or founder succession in general (D17, BUG-137).
- Accepting custom-schema request types at `POST /requests` (ADR-032 Phase 4 is not built; BUG-138, C1).

---

## Planning review

### Step 5b self-audit at `126652f4` — 13 findings (3 P1, 7 P2, 3 P3), all confirmed and fixed

One fresh-context reviewer on the session model, per Step 5b. Each finding was verified against the repo
(`review-response`). Rule, sweep and fix per Step 5e:

| # | Finding (severity) | Verdict and evidence | Rule; sweep; fix |
|---|---|---|---|
| 1 | View column order fails CI replay (P1) | Confirmed: `20260526-…sql:35-37` uses `te.*`, so replay over the new `init.sql` yields `…stability, carried_weight, current_weight`; `CREATE OR REPLACE` with `…current_weight, carried_weight` renames a position, and "cannot change name of view column" is not in the allowlist (`ci-apply-full-schema.sh:132`). | Rule: a migration's objects must survive every earlier file's replay. Swept every migration that defines the view (only `20260526`) and the functions this file drops (`001:234`). Fix: drop and recreate the view in table order; *Replay* section; integration asserts column order. |
| 2 | `init.sql` carries template rows (P1) | Confirmed: `init.sql:7145-7149` from `seed-data.sql:34-38` via `regenerate-init-sql.sh:172-174`. | Rule: seeded data changes in `seed-data.sql` with its migration. Swept `seed-data.sql`'s inserts (skills, templates, interaction weights; no questionnaire, no bond config). Fix: `seed-data.sql` in the file map and Task 3. |
| 3 | Existing tests the plan breaks are unlisted (P1) | Confirmed, all seven files read. | Rule: list every test that pins changed behaviour. Swept `git grep` for `computeRawWeight`, `rawWeightSql`, `baseHalfLifeDays`, `reputation_half_life_months`, `half_life_days`, `trust_decay_half_life_days` in tests. Fix: note 11 lists them. |
| 4 | Note 10 names ADR-110 in the baseline (P2) | Confirmed: baseline has 106 files with 011/044/056/058, not 110. | Fix: note 10 rewritten. |
| 5 | Gate conflicts with the required constant (P2) | Confirmed. | Fix: acceptance 7 gives exact red patterns and an allowlist with reasons. |
| 6 | Unused DB function reads the retired column (P2) | Confirmed: `init.sql:611-626`; no service caller; cleanup CONTEXT documents it. | Fix: migration step 7 drops both overloads; CONTEXT entries updated. |
| 7 | Hard-coded user-facing text missed (P2) | Confirmed: `profile.tsx:620`, `config-validation.ts:150-153`, `community-config.ts:47`. Sweep found `trust.tsx:124`, which is correct (ADR-039). | Fix: frontend changes list. |
| 8 | Second regeneration is circular (P2) | Confirmed: dispatch seeds from the committed file (`regenerate-init-sql.yml:55-60`). | Fix: Task 3 restores `init.sql` from `origin/master` before any re-dispatch. |
| 9 | `ADR_GROUPS` no longer exists (P2) | Confirmed: `generate-docs.ts:637-672`. Stale in `claude.md:133`, `apps/claude.md:71`, the landing-docs gotcha. | Fix: plan uses Nav lines; the three docs are corrected in Task 10. |
| 10 | Policy choices not covered (P2) | Confirmed: (a) row-less communities, (b) bond editor narrows, (c) rounding and row-less legacy bond rows. | (a) and (b) went to the maintainer: D10, D11, D12. (c) migration step 3 and note 2. Inventory of no-row fallbacks recorded under *Current state*; only evolution differs; note 14. |
| 11 | Karma guard fails open (P3) | Confirmed: live default 0 (`init.sql:1121`). | Fix: guards on "not yet the new value", with a notice when skipped. |
| 12 | Two loose citations (P3) | Confirmed. | Fixed: `settings.ts:91-97`, `trustEdge.test.ts:42-68`. |
| 13 | Process items (P3) | Confirmed: the gates task lacked per-gate verification lines; the prompt SHA is filled at send time. | Fix: Task 12 has a verification line per gate. |

### Cross-agent rounds

| Round | SHA | Verdict | Findings | Fixes and sweeps |
|---|---|---|---|---|
| 1 | `bbd447c2` | FAIL, 7 P1 | 7 P1, 4 P2, 1 P3 group, 1 decision note; all confirmed | Below |
| 2 | `90405253` | FAIL, 6 P1 | 6 P1, 2 P2; all confirmed; D15 and D16 from the maintainer | Below the round-1 table |
| 3 | `6d3d2bfd` | FAIL, 2 P1 (the last round) | 2 P1: one confirmed, one confirmed with a lower severity; D17 from the maintainer | Below the round-2 table; under the maintainer's rule there is no round 4 |

Round 1 (Codex), each verified against the repo with `review-response`:

| # | Finding (severity) | Verdict and evidence | Rule; sweep; fix |
|---|---|---|---|
| R1-1 | Task 13 reads PR CI before the PR exists (P1) | Confirmed: CI runs on pushes to master and on PRs only (`ci.yml:3-7`); the regeneration check runs on PRs (`regenerate-init-sql.yml:3-16`). | Rule: a PR-only check is read after the PR opens. Swept the plan for every read of CI, CodeQL or the regeneration run (Tasks 3, 9, 13). Fix: Task 13 is verify locally → push → open PR → read the PR head's runs → update ledger → review packet; Task 9 points there. |
| R1-2 | A created config row changes non-decay behaviour (P1) | Confirmed: config GET/PUT 404 (`config.ts:69-74`, `:153-158`), public list (`config.ts:533-543`, default `public` `init.sql:1115`), rules section (`ProfileTab.tsx:240`), copy source (`config.ts:391-396`). Sweep found copy-from broken for all sources (`config.ts:384` selects a column `communities.communities` lacks): BUG-136. | Went to the maintainer: **D13** (ordinary row, `members_only`, evolution off). Rule: row presence is behaviour. Swept every `community_configs` reader in `services/`, `packages/shared/src` and the frontend (the list under *Row presence is behaviour too*). Fix: section E, note 14, acceptance 4 and 6; gotcha in Task 10. |
| R1-3 | A one-field save can change the other setting (P1) | Confirmed: section B accepted either field; section E's rule needed both. | Rule: an omitted field keeps its effective value. Swept every writer of the two columns this sprint adds (Settings PATCH, fission, fusion, migration). Fix: section B, note 15, acceptance 4 (global row 45 case); one transaction with the lifetime settings. |
| R1-4 | Inheritance leaves NULLs unresolved (P1) | Confirmed: both columns nullable (`init.sql:1121`, `:1124`). | Rule: every decay read uses the effective value. Swept readers: Settings GET, inheritance, merge comparison, decay-config GET/PUT, migration step 3. Fix: *Effective value* definition under the decisions, note 15, acceptance 6. |
| R1-5 | Bond help text describes a different formula (P1) | Confirmed: `exp(-t/(s·h))` (`init.sql:3002`) gives e⁻¹ ≈ 37% at h; karma is a true half-life (`karmaService.ts:112`). | Went to the maintainer: **D14** ("Bond fade time"). Rule: displayed text matches the formula. Swept `half as strong|half-life|base half-life` in guides, ADRs, frontend and social-graph CONTEXT: ADR-056 `:51-52`, `:77-82`; `interaction-half-life.md:11-15`, `:25-30`, `:75`; CONTEXT `:83`, `:99`, `:1035`; frontend labels. Fix: section C labels, note 16, acceptance 2 pins 3.6788; gotcha in Task 10. |
| R1-6 | Migration proof has no pre-migration start (P1) | Confirmed: CI migrates before Jest (`ci.yml:325-329`), so both guards skip. | Rule: a data step is proved from the state it was written for. Swept the other new tests for the same dependency (none). Fix: *Proving the data steps* (old state built and rolled back inside the serial root suite, `jest.integration.config.js:54`; ledger-style first run, then replay); note 1; acceptance 3; Task 3. |
| R1-7 | process-reviewer can slip past PR opening; no graph-impact step (P1) | Confirmed: Task 12 fallback covered every gate; Step 4 and `claude.md` *Pre-Merge* require process-reviewer before the PR; bootstrap step 5 requires `npm run kg -- impact`. | Rule: required pre-PR steps run before the PR. Swept the plan and handoff Quick Start. Fix: Task 12 makes process-reviewer mandatory (file applied directly if no agent loader); Task 1 and the Quick Start run graph impact or record it as not run. |
| R1-8 | Writer sweep misses SQL outside service source (P2) | Confirmed: `20260525…:67-87`, `20260605…:17-23`, `backfill-community-connections.sql:73-102`. | Fix: listed with why each is unchanged (ledger applies once; CI replays only seed data; the backfill inserts new edges only); the gotcha names them. |
| R1-9 | Cleanup README runbook calls the dropped function (P2) | Confirmed: `services/cleanup-service/README.md:211-218`. | Fix: doc list and Task 10. Swept `docs/` and service READMEs for `calculate_decayed_karma` and `reputation_half_life_months` (this runbook, cleanup-service `CONTEXT.md` and community-service `CONTEXT.md:171`, all in the doc list). |
| R1-10 | PUT returns the legacy base; reader inventory incomplete (P2) | Confirmed: `trustDecayConfigDb.ts:73-79`; `trustGraph.ts:91-99` reads only the threshold. | Fix: section C, API table, acceptance 2. |
| R1-11 | Path-score proof tier conflict; projection test unrun (P2) | Confirmed: `trustEdge.test.ts` is a mocked unit test; `tests/tdd/` is outside `npm test` (`tests/package.json` scripts). | Fix: note 12 splits mocked checks from root-integration values and requires a direct run of the projection test; Tasks 6 and 7. |
| R1-12 | Citations and sweep claims drift (P3) | Confirmed: note 9 said admin for GET (`settings.ts:22-34` is member-gated); the replay text said the template inserts reinsert (`011…:119`, `:149`, `:177` do nothing on conflict); self-audit rows 9 and 13 named old task numbers; the nav grep would match history. | Fix: note 9, *Replay*, rows 9 and 13, acceptance 8's scoped grep. |
| Note | D2 preservation claim too broad | Confirmed: questionnaire karma values 365/90/30 start applying. | Fix: section A, migration step 4 notice, note 2 qualified. D2 unchanged. |

Round 2 (Codex) at `90405253`, each verified against the repo with `review-response`:

| # | Finding (severity) | Verdict and evidence | Rule; sweep; fix |
|---|---|---|---|
| R2-1 | The ordinary config routes show and validate raw stored values (P1) | Confirmed: config GET `config.ts:25-96` and public list `:529-592` return stored values; the overview renders them (`ProfileTab.tsx:259-288`); the PUT validates the merged row and rejects NULL (`config.ts:174`, `config-validator.ts:212-219`, `:254-260`). Sweep found where NULL comes from: creation inserts an omitted custom-config field as NULL (`communities.ts:640-652`, `:686-731`). | Rule: every reader of a decay value shows what scoring uses. Swept every writer of the two columns (`git grep -E "(INSERT INTO\|UPDATE) communities\.community_configs"` over service `src`, shared, scripts, migrations, seed: creation, config PUT, copy-from, two evolution writers that never touch decay, `012` with literals) and every reader (config GET/PUT, public list, overview, public configs page, Settings GET, self summary, decay preview, export, cleanup report, inheritance, decay-config GET/PUT, the view). Fix: section G; migration step 4a makes both columns `NOT NULL` after resolving NULLs; creation stores effective values; note 15 adds the row-less readers the sweep found (self summary, preview, export, cleanup report); notes 15 and 17; acceptance 10. Check: the database refuses NULL. Copy-from stays out of scope (BUG-136). Follow-on sweep: every statement or test case that needs a stored NULL after the migration (section A, section E, acceptance 6, plan Tasks 2, 4 and 8) now uses a row-less community while the global row holds 45. |
| R2-2 | A legacy global value can be unstorable (P1) | Confirmed: `base_half_life_days` is `double precision` with no CHECK (`init.sql:2956`); the config column is an integer 30–365 (`init.sql:1170`). Only two writers set the global row, both to 30 (`20260526…:28-31`, `baselineWriter.ts:268-272`); no route writes it (`trustDecayConfig.ts:40-57`). | Rule: every effective bond value fits the config column. Swept every source of an effective value (config column, global row, constant 30, legacy community rows) and every writer that stores one (first save, creation, fission, fusion, migration step 3). Fix: migration step 2a rounds and clamps the global row with a notice and adds a CHECK on the global row; the proof runs with the global row at 45, 45.5 and 400; acceptance 3 and 10. Check: the CHECK refuses 400 and 45.5. |
| R2-3 | A D13 row cannot be saved in the config editor (P1) | Confirmed: column default `'[]'` (`init.sql:1117`); validator rejects `[]` (`config-validator.ts:137-141`; ADR-030 `:165`). The editor keeps `[]` on ordinary edits (`CommunityConfigEditor.tsx:90-101`), so the validator is the only blocker. | Went to the maintainer: **D16** (`[]` is valid, no restriction). Rule: a row this sprint creates passes the validator its routes apply. Swept every validator rule against the column defaults (`config-validator.ts:78-319`): only `[]` fails; feed weights have no sum rule. Fix: section E, note 14, acceptance 4; ADR-030 amended; two validator test assertions in note 11. |
| R2-4 | A split child can have no usable founder (P1) | Confirmed: both children get `creator_id` = the executing admin (`fissionService.ts:211-221`), who joins one child; the PUT needs creator and live member (`config.ts:139`). Fusion has no gap (`fusionService.ts:57-95`). | Went to the maintainer: **D15** (each child's founder is its promoted admin). Rule: every community this sprint gives a row has a founder who passes the config PUT gate. Swept every `creator_id` reader (config PUT and copy-from gates, community responses, `ProfileTab.tsx:504-550`, `ActiveTab.tsx:235-266`) and both community-creating services. Fix: section E, API table, note 14, acceptance 6 (both children); ADR-057 and the fission guide. |
| R2-5 | The page keeps stale copies after a save (P1) | Confirmed: both save handlers only alert (`ProfileTab.tsx:160-187`); the hook loads config and settings once (`useCommunityData.ts:114-143`), exposes `refetchConfig` (`:211`) and no settings refetch. | Rule: after a write, every copy the page shows is reloaded. Swept every write path in the community page (Settings save, config editor save, provider save, which already refetches `:451-457`; the questionnaire diff only edits local state and saves through the editor). Fix: section B, frontend changes, note 18, acceptance 11. |
| R2-6 | The migration proof demands equality for rows designed to change; fixture inserts collide (P1) | Confirmed: acceptance 3 required equal output while the fixture held 45.5 and 400; templates and choices have unique keys (`init.sql:3268`, `:3422`), and the global row a unique index (`20260526…:24-25`). | Rule: a preservation proof asserts equality only where nothing should change, and the exact change elsewhere; a fixture never re-inserts a row the database holds. Swept every "equal before and after" claim (note 2, acceptance 3, *Proving the data steps*, plan Task 3) and every fixture row CI already holds (global row, templates, choices). Fix: all four rewritten; upserts on the unique keys. |
| R2-7 | Reader inventory omits standing backfill (P2) | Confirmed: `standingBackfillService.ts:203-209`, `:336-345`, `:241-248`; equivalent to no row (`completedMatchStanding.ts:186`). | Fix: added to *Communities with no config row* and so to note 14's equivalence test. Swept `git grep -l community_configs` over service `src` and shared: every file is now on the inventory. `relationshipContextDb.ts`, `trustGraph.ts` and `trustEdgeSweepJob.ts` read only `disappearance_threshold`. |
| R2-8 | D14 sweep misses ADR-066 (P2) | Confirmed: ADR-066 `:106-108`; also `requests.ts:582`, `unifiedFeed.ts:94`. | Rule: displayed text matches the formula. Re-swept with `git grep -i -E "half[_ -]?life"` over docs, service source, `CONTEXT.md`, `README.md` and the frontend. Further siblings: ADR-056 `:15`, `:17`; the guide `:5`, `:9`, `:47`, `:76`, `:86`; trust-model guide `:61`; `config-validator.ts:253`; social-graph `CONTEXT.md:89`, `:1036`. Fix: the list under *The bond setting is not a half-life*; ADR-066 amended; seven baseline pages to rehash (note 10). Check: acceptance 7's gate, red on 12 lines today. |

Round 3 (Codex) at `6d3d2bfd`, each verified against the repo with `review-response`:

| # | Finding (severity) | Verdict and evidence | Rule; sweep; fix |
|---|---|---|---|
| R3-1 | D15 covers new splits only, so a row created for an existing split child can still have no founder who passes the config PUT (P1) | Confirmed: existing children keep `creator_id` = the executing admin (`fissionService.ts:211-221`), who joined one child; the PUT needs creator and live member (`config.ts:138-139`). A Settings save or the migration's bond step can give such a child a row. No regression: the gate runs before the row lookup (`config.ts:138-158`), so every caller gets 403 there today too. Repair is not mechanical: the split record stores no promoted admin (`init.sql:1541-1560`), a child's members share one `joined_at` (`fissionService.ts:230-238`), and splits before Sprint 103 (`124caea3`) promoted none. | Went to the maintainer: **D17** (keep the recorded founder; limit D13's promise to a founder who is a live member; no repair, no broader gate; BUG-137). Rule: every community that can gain a row this sprint has a founder who is a live member, or the spec says it does not. Swept every community writer (`INSERT INTO communities.communities` in service `src`: creation `communities.ts:676` with the creator added as admin `:733-737`; fusion `fusionService.ts:57`, all members joined and the creator admin; fission `:211`, `:219`, D15; curated demo `baselineWriter.ts:132`, creator = first admin membership, `compiler.ts:532-538`) and every path that gives an existing community a row (Settings save, migration bond step). Only pre-PR split children lack a founder who joined; a founder who later left is the deliberate Sprint 153 rule. Fix: D17, *Current state*, section E, API table, note 14, acceptance 6 (an existing-child fixture), out of scope, BUG-137, ADR-057, the fission guide, community-service `CONTEXT.md`, the row-presence gotcha. Check: the acceptance 6 case that the PUT stays 403 in an existing child after its row is created, so no gate is broadened. |
| R3-2 | D16's sweep missed the frontend validator and its unit test (P1) | Confirmed with a lower severity: `apps/frontend/src/lib/config-validation.ts:46-53` rejects `[]`, and `apps/frontend/tests/unit/config-validation.test.ts:64-68`, `:333-349` pin it. No production file imports the module (`git grep config-validation -- apps/frontend/src` finds nothing; `497068a4` is its only commit), so the plan as written broke no test and no user path. It did leave two copies of a settled rule disagreeing. | Rule: every copy of a validation rule states the decided rule (D16). Swept `git grep -i -E "at least (one\|1) (enabled )?request type\|request type is required\|enabled_request_types[^;]{0,40}length\|requestTypes?\.length *(===\|<\|==) *0"` over service `src`, shared, frontend, mobile, ADRs, guides, concepts and service `CONTEXT.md`, and every test holding `enabled_request_types: []`. Found the two validators (service, planned; frontend, missed) and ADR-030 `:165` (planned). The page's own checks (`new.tsx:125-145`, `ProfileTab.tsx:152-158`) do not reject `[]`; the editor's last-type guard (`CommunityConfigEditor.tsx:343`) only stops a click from emptying the list; every other test with `[]` treats it as no restriction. Fix: section E and the frontend list say both validators accept `[]`; note 11 lists the frontend test's two assertions; plan Task 5 changes both validators. Check: the updated frontend unit test. |

### Implementation corrections

Codex stopped six times and reported a contradiction between the plan and the code, a gate or a hard limit: at Task 2
(`9ed66746`), at Task 9 (`c52c32e1`) and four times at Task 13 (`604416b0`, `1e5a8c4d`, `0a3df348`, `7780700a`).
Claude verified each and fixed the plan. No decision changed.

| # | Problem | Verdict and evidence | Rule; sweep; fix |
|---|---|---|---|
| C1 | Acceptance 4 and plan Task 2 said a custom-schema request type is still accepted after a `[]` save, but the request route refuses every non-built-in type first | Confirmed: `requests.ts:1786` runs `validateRequest`, the shared discriminated union of the five built-in types (`packages/shared/src/schemas/requests/index.ts:48-54`, `:104`), before it reads the community list at `:1864-1875`. Run against the current `packages/shared/dist`, `generic` passes and `sprint_155_custom` fails with "Invalid discriminator value". The wizard still lists published custom schemas (`RequestWizard.tsx:71-88`). | Rule: verify before you assert. The claim about which types the route accepts was read from the allowlist alone, not the route's whole path. Sweep: every statement in the spec, plan and handoff about which types `[]` admits (*Current state*, section E, acceptance 4, plan Task 2, the handoff's Task 2 evidence) and every request-type gate in `requests.ts` (only `:1786` and `:1864`). No production code depends on the claim. Fix: those passages now say `[]` adds no community restriction, and acceptance 4 uses a `generic` request as the positive control. D16 is unchanged. BUG-138 (Task 11) logs the wizard offering types the route refuses; accepting them is out of scope (ADR-032 Phase 4). Check: acceptance 4's `generic` request. |
| C2 | The planned bug IDs collided: a separate uncommitted entry in the working tree's `docs/BUGS.md` took BUG-134 (the landing header) before Task 11 ran | Confirmed: `git diff docs/BUGS.md` adds `BUG-134` for the landing header; `origin/master`'s last entry is BUG-133. | Rule: a plan does not reserve shared IDs; the first one written keeps its number. Sweep: every BUG-134 to BUG-136 in the spec, plan and handoff (the only files that name them). Fix: this sprint's bugs moved to BUG-135 to BUG-137, and C1 adds BUG-138. If a number is taken when Task 11 runs, Task 11 uses the next free one and updates every reference. The landing-header entry was left untouched. |
| C3 | F4 said absolute paths are interpolated into the `bash -c` body and told the implementer to pass them as positional arguments; they already are, and the alert stays open | Confirmed: every `-c` script in the file is a constant or the `ci.yml` heredoc, and paths go in as `"$1"`/`"$2"`. The SARIF of the master analysis (`ca81a827`, CodeQL 2.27.7) traces `path.resolve(__dirname, '..', '..')` (`:21`) through `LIB` and `toPosix` into the argument arrays at `:236`, `:254` and `:277`, then `args` (`:56`) to `execFileSync` (`:63`). The query's sink includes every element of a `bash`/`sh -c` argument array (`isIndirectCommandArgument` in `IndirectCommandArgument.qll`; `isSinkWithHighlight` in `ShellCommandInjectionFromEnvironmentQuery.qll`); its sources are `__dirname`, `process.cwd()`, `process.execPath` and path-resolving calls. Sandbox paths from `path.join(os.tmpdir(), …)` are not sources, so they are not flagged. | Rule: mechanism claims are traced to source. F4 was written from the alert's one-line message, not its data flow. Sweep: every statement of the F4 mechanism (spec F4, plan Task 9 and its red case, the handoff's Task 9 evidence) and every `bash -c` call in the test (`:150`, `:204`, `:208`, `:236`, `:254`, `:263`, `:277`, `:290`, `:301`, `:314`, `:318`); only `toPosix(LIB)` carries a source. Fix: F4 now passes the lib path in the environment, keeping D1's code fix. The alert is a false positive in substance; the change moves the path to a channel the query does not model as shell input. Check: the PR head's CodeQL analysis reports #680 fixed (Task 13); the test file gives the same results before and after, run on Linux. |
| C4 | Tasks 10 and 11 rewrote ADR-011's status line and moved BUG-118 and BUG-119 to fixed, but did not list the Sprint 152 gate that pins both records, or ADR-011's index line | Confirmed: `tests/regression/sprint-152-adr-record.test.ts:34` pins ADR-011's old status text in the header (`:97`) and in the index (`:104`), and `:118` and `:128` require every audit bug except BUG-117 to read "open". The header now reads `Implemented` (`ADR-011-reputation-decay.md:6`) and `docs/BUGS.md:3236` and `:3258` read `fixed in Sprint 155 (not deployed)`. Codex's report named the header and bug assertions and missed a third record: `docs/adr/README.md:83` still says "the per-community setting is not read", false after this PR. The graph's index check compares only the base status (`tests/knowledge-graph/documents.js:419`), so `kg check` stayed green, and Jest stopped at `:97`, so `:104` never ran. | Rule: a change to a recorded fact updates every gate and index line that pins it, and the plan lists them. Sweep: every test reading `statusRaw` or a bug state (the Sprint 150, 151 and 154 suites use synthetic fixtures; only the Sprint 152 gate pins live records); every ADR this branch edits, header against index line (nine: only ADR-011 differs in substance; 044, 056, 057, 058 and 066 differ only by the index's `**Implemented**` bold, as 64 of 110 ADRs do, so a general exact-text check is not feasible); BUG-118 and BUG-119's sections still name their ADRs and Sprint 152 (`:130-131`, unreached behind `:128`). The README's index rows do not feed the landing docs (`scripts/generate-docs.ts:455` reads only the Status Lifecycle table, `tests/knowledge-graph/adr-status.js:106-108`), so no page hash changes. Fix: README:83 reads `Implemented`, like the header; the gate's ADR-011 row becomes `'Implemented'`; `FIXED_LATER` gains `/\bfixed in Sprint 155\b/i` for BUG-118 and BUG-119. No assertion is removed or loosened. Check: a read-only probe of the live graph (`buildGraph(collectInputs(ROOT))`, the gate's own inputs) yields exactly those values and no `ADR_STATUS_INDEX_MISMATCH`; the old README:83 text fails `:104`, and a bug reading "open" fails `:128`. |
| C5 | Task 13 runs `tsc --noEmit` in each changed workspace. The root `tests` workspace exits 2, and two of its errors are in this sprint's integration test | Confirmed: at `1e5a8c4d`, `tsc --noEmit -p tests/tsconfig.json` reports 68 errors. 66 are in files this branch does not change: Playwright specs under `tests/e2e/`, which the workspace's `**/*.ts` include takes in, and five older `tests/tdd/` files. No CI job type-checks this workspace (`.github/workflows/ci.yml:74-78`). Two are this sprint's: `sprint-155-community-decay.integration.test.ts:122-123` types the notice listener's `message` as `string`, but pg's is `string | undefined` (`pg-protocol/dist/messages.d.ts:141`); `:178` infers `ids` from `randomUUID()` as a UUID-template array, so `:320` cannot push the split's `string` ids. They are not cosmetic: ts-jest 29.4.12 reads `tests/tsconfig.json` (`strict`) under the inline options (`ts-jest/dist/legacy/config/config-set.js:509-534`), throws on diagnostics by default (`:287-307`) and leaves `isolatedModules` off, so CI's root integration job would fail to compile the suite before any migration proof ran. | Rule: a suite that cannot run locally still has to compile; when its workspace is already red, check it by file. Sweep: every test file this branch changes that `npm test` does not run (the branch diff filtered to `integration`, `e2e` and `tdd/`: the two Sprint 134 integration tests, the two Sprint 117 `tdd/` files and this one); only this file has errors. Service `tsconfig.json`s include only `src/`, and no service integration or `tdd` test changed. Where the rule is stated (`claude.md:302`, the PR template `:26`), nothing mentions a workspace that is red before the branch; BUG-139 records it. Fix: `:122` takes `{ message?: string }` and pushes only a defined message; `:178` declares `ids: string[]`. Task 13's check for `tests` becomes: no `tsc` error in a file this branch changes. Check: an untracked patched copy type-checks with 0 errors while the original keeps its 2, and the total stays 68 (66 + 2), so the fix adds none elsewhere. |
| C6 | Task 13's forced suite failed in community-service: the Sprint 134 export schema-truth gate rejects the settings export query Task 4 rewrote | Confirmed: `services/community-service/src/routes/export.ts:191-203` (from `3add650b`) joins `communities.community_configs cc USING (community_id)` and leaves `request_ttl_days`, `offer_ttl_days`, `message_ttl_days`, `notification_ttl_days` and `activity_types` bare. The gate (`services/community-service/tests/regression/sprint-134-export-schema-truth.test.ts:140`) forbids a bare column in a joined query and reads the `USING` keyword after a join as an unqualified table: seven problems. The plan named the file and the exported key (Task 4), not the SQL shape, so this is a code defect an existing gate caught, not a plan conflict. The root `test` script is `turbo run test` without `--continue`, so the forced run stopped at this task with eleven tasks never run. | Rule: run the existing gates on a changed file before its checkpoint, and let a full run continue past the first failure so one stop surfaces every failure. Sweep: Claude ran `npm test -- --force --continue --summarize` at `0a3df348`: 26 of 27 Turbo tasks passed with none cached, and this one test is the only failure in any workspace (root `tests`: 76 suites and 2083 tests passed, the Sprint 152 gate included). No other changed service source uses a `USING` join. The query predates `f863371a`, so it is the likely third unexplained task in that hook's 24/27 run; that run's log was not kept. Fix: qualify the five columns with the existing `settings` alias and join `ON cc.community_id = settings.community_id`. The gate stays as it is, and the exported keys do not change: PostgreSQL names a qualified column by its column name. Check: with the fix applied in the working tree, the gate passed 12/12 and community-service `tsc --noEmit` exited 0; the file was then restored. |
| C7 | Task 13 stopped before the normal pre-push hook's TDD phase: that phase runs the Sprint 117 reset integration test, and the next-chat prompt said never to run a root integration test locally | Confirmed that the hook runs it; it is not a hazard on this machine. `.husky/pre-push:93` runs `npm run test:tdd` on every push, and `tests/package.json:38` selects `tests/tdd/sprint-117-demo-reset.integration.test.ts`. That file calls `executeReset({ apply: true })` (`:357`) with the reset's fingerprint, backup and lock stubbed (`:65-67`). Its database is `tests/setup.ts:54`'s default, `localhost:5432/karmyq_db`, set before the file loads, so the file's own `:44` default is never used. Here `DATABASE_URL` and `POSTGRES_HOST` are unset, neither `.env.demo` nor `.env.production` exists (`setup.ts:12-13` would load them), nothing listens on 5432 or 5433, and the reset's first database call is a catalog read (`resetCoordinator.ts:108`, `:205`). The hook keeps every TDD log (`pre-push:92`): 22 of the 85 kept on this machine ran this file, and all 22 failed with `connect ECONNREFUSED` at that read, including this branch's own `daac2683` push. The conflict is with the prompt's wording, which named an action, not the hazard. CI already runs the file against its own disposable Postgres (`ci.yml:358-361`). The rest of the report holds: `86e0535d` is C6 exactly; the forced suite there passed 27/27 with none cached (`3NYmNABvWDe5JAhKggOVzuNXNCA.json`); the first hook push failed only on a Windows `EPERM` in the cleanup at landing's `docs-generation.test.ts:86` (BUG-141), which passed on retry; and the empty pre-commit log is that script's success output, since it prints only failures. | Rule: a hard limit names the hazard and the check that rules it out, not only an action. Sweep: the wording appears only in the handoff's next-chat prompt. In the last kept hook log, four TDD tiers tried a database (root `tests`, community, request and social-graph), all at port 5432, and every attempt was refused; 18 tracked `tdd/` files mention a database client or URL. The hook's integration step already skips without `DATABASE_URL` or `POSTGRES_HOST` (`pre-push:34-35`). Fix: the prompt now forbids running a root integration suite on purpose (`npm run test:integration`, or Jest on `tests/integration/` or on an `*.integration.test.ts` file) and running any test command with `DATABASE_URL` or `POSTGRES_HOST` set. The normal hook stays required, after a check before each push: both variables unset, neither env file present, nothing listening on 5432 or 5433 (plan Task 13). Codex's proposal to drop integration files from the local TDD tier is not taken in this sprint: no task names the hook or the TDD selection, and the case it protects against, a machine with a reachable local database, is logged as BUG-140. Check: the 22 kept hook logs and the port check (no listener). |
