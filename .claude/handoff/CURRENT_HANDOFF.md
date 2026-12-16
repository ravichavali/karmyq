# Sprint 155: Community decay settings that scoring honours — PLANNING CLOSED (Codex implements next)

**Date:** 2026-12-15
**Status:** spec, plan and handoff drafted by Claude, self-audited (Step 5b), and revised after Codex planning review
rounds 1 (FAIL, 7 P1; maintainer decisions D13 and D14), 2 (FAIL, 6 P1 and 2 P2; maintainer decisions D15 and D16)
and 3, the last (FAIL, 2 P1; maintainer decision D17). Every finding was confirmed and fixed. Under the maintainer's
rule there is no round 4: the round-3 P1s went to the maintainer, who decided D17. Codex implements next. No code
written.
**Branch:** `feature/sprint-155-community-decay-settings`, made from `chore/sprint-154-closeout` (`88f10483`), which
is `origin/master` `ca81a827` plus the Sprint 154 closeout commit. That commit rides with this sprint's PR; name it in
the PR body.
**Version:** v11.128.0 → v11.129.0 (re-derive from `origin/master` at merge time).
**Editor:** Claude (planning). **Next editor:** Codex (implementation).
**Authorization pending:**
- Merge, which waits for the maintainer's explicit word.
- D9: the migration changes stored values on the demo at deploy. This may be authorized together with the merge.

No other demo data operation, and no demo data read, is authorized.

## Sprint goal

Every decay setting a community can see is the setting its scores use, with today's behaviour preserved at deploy; a
merged community's bonds keep their carried strength; merged and split communities inherit their parents' decay
settings (BUG-118, BUG-119). Plus four ride-alongs.

- **Spec:** [docs/superpowers/specs/2026-12-15-sprint-155-community-decay-settings-design.md](../../docs/superpowers/specs/2026-12-15-sprint-155-community-decay-settings-design.md)
  (maintainer decisions D1–D17, the *effective value* rule, verified current state, design sections A–G, acceptance
  1–11)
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
half-life; formula unchanged · D15 a split child's founder (`creator_id`) is the admin promoted in it · D16 an empty
`enabled_request_types` is valid and means no restriction (ADR-030 amended), in both validators · D17 split children
made before this PR keep their recorded founder: no repair, no broader gate, so where that founder is not a member
the config editor stays unusable, as today, while any live admin still sets the decay settings (BUG-137). The full
text is in the spec.

## Quick Start

**Now: [PR #358](https://github.com/ravichavali/karmyq/pull/358) is open.** Sprint 155 ends at Task 13.
Read the PR Validation ledger on the exact GitHub head before Claude's Step 5d review. Task 14 waits for the maintainer;
no merge, deployment or demo access authorized.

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

## Task status

| Task | State | SHA | Evidence |
|---|---|---|---|
| Planning (spec, plan, handoff) | closed: drafted at `126652f4`; self-audit fixes at `bbd447c2`; round-1 fixes at `90405253`; round-2 fixes at `6d3d2bfd`; round-3 fixes at `daac2683`; implementation corrections C1 and C2 after `9ed66746`, C3 after `c52c32e1`, C4 after `604416b0`, C5 after `1e5a8c4d`, C6 after `0a3df348`, C7 after `7780700a` | `daac2683` | Step 5b: 13 findings fixed; round 1: 7 P1 + 5 others fixed, D13 and D14 added; round 2: 6 P1 + 2 P2 fixed, D15 and D16 added; round 3: 2 P1 fixed, D17 added |
| 1 — Branch, context and baseline | complete; baseline red/incomplete on Windows | `daac26830f7aea8a3431bcea5b2f06b7061bb24f` (tested head) | Clean at start; fetched `origin/master` at `ca81a827`, closeout `88f10483` is an ancestor. Gotcha discovery found 9; graph impact exited 0. Baseline: exit 1, 26/27 Turbo tasks successful, 0 cached. |
| 2 — Red tests | C1 implemented; database execution deferred | `ab674bb1` (red suite `48c3fed2`) | The integration suite now posts a supported generic request after the founder saves a config with `[]`. PostgreSQL/HTTP integration execution still requires the disposable CI stack. |
| 3 — Migration and seed | SQL and seed checkpointed; generated artifact pending | `ab674bb1` | Applied migration-validator checklist directly (qualified objects, no new FKs, guarded drops/DDL, one DO block). No executable PostgreSQL check yet. The mandated regeneration workflow waits for the first permitted push after the red root gate passes. |
| 4 — Karma decay | implemented; focused tests passed | `3add650b` | Reputation decay and summary: 37 passed; cleanup report: 1 passed. |
| 5 — Settings and D16 | implemented; focused tests passed | `3add650b`, rechecked at `6f45efca` | Settings, frontend save/refresh, unrestricted validator and questionnaire cases exercised; DB path still unrun. |
| 6 — Bond fading | implemented; focused tests passed | `3add650b`, rechecked at `6f45efca` | Live path consumer and decay-config PUT gate pass; real view still requires regenerated schema and PostgreSQL. |
| 7–8 — Bond carry and inheritance | implemented; focused tests passed | `6f45efca` | Community 26, social graph 52, projection equivalence 4 tests passed. Integration unrun. |
| 9 — Ride-alongs | implemented; Linux and CodeQL evidence owed | `af95a47c` | C3 passes only the lib path through ROLLBACK_LIB (including the missing-lib proof); assertions unchanged. Updated live Step 5d rules; the ship skill and bundle guidance mention review rounds but do not state the rules. |
| 10 — ADR, guides and landing docs | implemented; focused gates passed | `86639dd6` | Generated landing docs, omitted unrelated stamps, rehashed exactly seven baseline pages and pinned ADR-112 navigation. Root decay gate and Sprint 151/153 docs checks passed. |
| 11 — CONTEXT, registry, bugs and promotion | implemented; focused gates passed | `86639dd6` | Promoted six tests via git mv; documented APIs and BUG-135–138, marked BUG-118/119 fixed, and left BUG-134 unchanged. Feedback check 0; no service topology changed. |
| 12 — Quality gates | direct reviews applied; release validation owed | `f863371a` reviewed; `41c69921` fixes | See review ledger below. Landing ADR format 139 tests passed; root docs/decay checks 124 passed. |
| 13 — Final verification and PR | PR #358 open; final-head CI validation pending | `cc222f19` opened | Schema regenerated and committed; see PR Validation ledger for the final head, CI jobs and alert #680. |
| 14 — Merge and deploy | maintainer only | — | Do not merge or deploy. |

### Tasks 9–11 validation (carry into the PR Validation ledger)

- Focused Jest command (Sprint 155 decay gate, Sprint 151 ADR nav, CONTEXT drift and Sprint 153 guide claims) returned 0 with no Turbo cache. Earlier runs caught the exact navigation expectation and Windows line-ending differences; corrected source generation and fixture at `86639dd6`.
- `npm run generate-docs --workspace=karmyq-landing`, `npm run kg -- check`, and `npm run feedback:check` returned 0. KG reported zero ADR status leads. Registry dependencies were not changed.
- Not run: Linux before/after Sprint 149 rollback suite (Windows WSL launcher stalled at baseline); run both revisions on Linux. Not run: CodeQL #680 status on the final head; read PR CodeQL analysis, never dismiss. DB/replay and integration remain owed on disposable Linux CI. No demo read or operation.

### Task 12 review ledger

| Gate | Evidence and disposition |
|---|---|
| Simplify (direct equivalent, `f863371a`) | Retained one shared community effective-value helper for Settings, creation, fission and fusion; no additional runtime abstraction justified. Shortened amended ADR summaries and removed the retired cleanup formula duplicate at `41c69921`. |
| Code review (direct equivalent, `f863371a`) | Live bond view, restart of fusion timestamps, carry across recalculation, row-less projection and D17 behavior inspected against ADR-112. Fixed the unconditional karma-fade claim and clarified config visibility in the fusion guide at `41c69921`. Landing gate 139 passed; root doc and decay gates 124 passed, both direct Jest/no Turbo. |
| Security review (direct equivalent, `f863371a`) | Settings validates integer ranges after the live-admin check and writes transactionally; social graph PUT denies nonadmins before the retired field check. D15 changes only newly created children and D17 retains earlier founders. Constraints, replay guards, D16 and C3 reviewed. Runtime migration proof and final CodeQL still owed; no dismissals. |
| Process reviewer (protocol applied directly, `f863371a`) | Full-branch review: six promoted workspace tests, root invariant gate and DB integration assertions cover different failure modes. Branch-wide KG impact returned 0 (126 paths); checked service CONTEXT, API registry, governing ADRs and affected guidance. Landing format failures fixed and rerun; same-final-HEAD forced suite/pre-commit and CI remain release gates, not claimed passed. |

### Task 13 blocker and validation ledger

- PR #358 actual head cc222f197ca663f695042fb955416e7c865e9863: pipeline 49848244827 failed (8 jobs, 4 passed, 2 failed, 2 skipped). Integration ran Sprint 155, 37 suites passed/one failed: Settings cases 500 at test :235/:269; split/fusion report integer column vs text expression (decaySettings.ts :30); cleanup :225 violates fusion proposal FK. Sprint 117 dedicated reset step skipped after integration failure. Code scanning gate failed on new high alerts #708–712 at sprint-155 integration :91, :93, :98, :124 and :155, including execution of migration text required by the data-step proof. Stop; do not suppress or dismiss findings.
- PR regeneration run 49848244813 success (one job): replay and byte comparison both passed. PR Contract 49848244834 success (one job); Tests 49848244731 success (three jobs). CodeQL 49848232823 success (two jobs); JS analysis 2417180203 on cc222f19 reports no #680 instance on refs/pull/358/head. C3 Linux before/after not run; exact-head follow-up verification owed after fixes.
- Local documentation-only PR Quick Start commit 71ebf40a: C7 checks passed before pre-commit; canceled that check on finding the PR blocker; no push started at this SHA. Current PR Validation ledger records cc222f19, not the local handoff SHA. No demo access, merge or dismissal.


- PR #358 opened at cc222f19 after a clean pre-commit exit 0 and normal hook 27/27. Before this push both DB variables were unset, both env files absent, and no ports 5432/5433 listening. Advisory TDD 19/23, four DB-backed failures. C3 Linux before/after still not run here; disposable Linux replay passed on manual workflow, and PR byte-compare, root integration and #680 must be read on the final head. The PR ledger holds final-head evidence so it can be updated without invalidating the head.


- C7 resumed at clean a5fe7344; fresh fetch confirms master ca81a827 (11.128.0), release remains 11.129.0. Documentation-only changes since the 86e0535d forced suite and projection check; reused those results. At 0a7448cf, pre-commit exited 0, and same-shell push preflight confirmed both DB variables unset, both env files absent, and no listeners on 5432/5433. Normal hook 27/27 required tasks (25 cached, run 3NYxcILmlhBzgyHg2jUyikQooKG); advisory TDD 19/23 with four DB-backed tasks failing. Push succeeded. Workflow 49844349724 passed determinism, fresh DB boot, migration ledger and replay drift checks; byte comparison skipped on dispatch by design. Committed the verified artifact byte-for-byte. Final PR-head coverage and CodeQL remain pending.

- C6 at `86e0535d`: Sprint 134 export gate passed 12/12; community-service no-emit exited 0. Master remains `ca81a827` at 11.128.0, branch stays at 11.129.0. init.sql Git blob matched master before the push attempt.
- At clean `86e0535d`, forced `npm test -- --force --continue --summarize` passed 27/27 (12 builds, 15 tests, zero cached; summary `3NYmNABvWDe5JAhKggOVzuNXNCA.json`). Root regression: 76 suites passed, 2083 passed and 4 skipped. Restored generated landing stamps. Direct projection equivalence passed 4/4. Pre-commit check exited 0.
- First normal push hook exited 1 (26/27, 25 cached; summary `3NYoHWtekAXTx5zPSw055zmHeT8.json`): landing docs-generation :86 hit Windows EPERM cleaning its scratch directory. Removed only that leftover. Retry passed that landing test, then was interrupted during root regressions before the TDD phase.
- **Hard-limit conflict:** the normal hook invokes root `npm run test:tdd` unconditionally at .husky/pre-push:93, even with the DB env unset. Root package.json:20 invokes all Turbo TDD tasks; tests/package.json:38 and tests/jest.config.js:6 select the Sprint 117 root integration test in tdd/. That test constructs a database connection (test :44, :355) and invokes reset with apply:true (:357). No verified disposable database; the maintainer forbids running root integration locally. Stopped before this phase, without bypassing the hook. Resolve by making local TDD reporting exclude integration suites while retaining the separate Linux CI coverage.
- Not run: complete retry hook, Task 3 workflow and artifact, Linux C3 before/after, disposable DB replay and root integration, PR validation/CodeQL #680, Claude packet. No branch push, PR, local root integration or demo access.
- **Resolved (Claude, spec C7):** confirmed that the hook runs the Sprint 117 reset file; not a hazard here.
  `tests/setup.ts:54` points it at `localhost:5432/karmyq_db` before it loads (its own `:44` default is never used).
  `DATABASE_URL` and `POSTGRES_HOST` are unset, neither `.env.demo` nor `.env.production` exists, nothing listens on
  5432 or 5433, and the reset's first call is a catalog read (`resetCoordinator.ts:108`, `:205`). The hook keeps
  each TDD log (`pre-push:92`): all 22 kept runs of this file failed with `connect ECONNREFUSED` at that read, the
  latest being this branch's `daac2683` push. CI runs the file against its own disposable Postgres
  (`ci.yml:358-361`). Fix: the hard limit now forbids running a root integration suite on purpose and running any
  test command with `DATABASE_URL` or `POSTGRES_HOST` set; the normal hook stays required, after a check before
  each push (plan Task 13). Codex's proposal to change the local TDD selection is not taken (no task names it); the
  hazard on a machine with a reachable local database is BUG-140. The EPERM is BUG-141. The empty pre-commit log is
  that script's success output: it prints only failures. The evidence at `86e0535d` stands. The commits since are
  documentation only, so the hook run on the final head is the same-head suite evidence; the forced suite is owed
  again only if master moves.


- C5 applied at `0b4d88a7`. Master fetched at `ca81a827` (11.128.0); branch version stays 11.129.0. Eight changed app/service no-emit checks exited 0; root tests exited 2 with exactly 66 BUG-139 diagnostics, zero overlapping changed files.
- Forced `npm test -- --force --summarize` on `0b4d88a7` exited 1 (0 cached; 13/25 successful). Failed: community-service test, Sprint 134 export-schema-truth :140. The Task 5 export SQL at export.ts :191–201 leaves TTL/activity columns unqualified and uses JOIN USING, which the existing schema gate parses as an unqualified table. Proposed correction: qualify the settings projections and use an explicit ON equality; keep the schema gate strict. Stop per maintainer instruction.
- Passed Turbo builds: shared, cleanup, simulation, social graph, auth, community, messaging, notification, reputation and request. Passed Turbo test tasks: mobile, shared and geocoding. Other tasks did not complete successfully and are not certified. Turbo summary: `3NYhhUtKkw3jITKqgyrrKHmGcYl.json`. Restored only generated landing stamps.
- Not run this head: direct projection equivalence, final pre-commit, normal push hook (preceding forced suite failed). No push or PR; Task 3 workflow, Linux C3 before/after, disposable DB replay/integration, PR ledger and exact-head CodeQL #680 verification remain owed. No demo access.
- **Resolved (Claude, spec C6):** confirmed; a code defect, not a plan conflict. `export.ts:191-203` (Task 4,
  `3add650b`) joins `community_configs cc USING (community_id)` with five bare `communities.settings` columns; the
  Sprint 134 gate (`sprint-134-export-schema-truth.test.ts:140`) reports seven problems, including `USING` read as an
  unqualified table. Codex's run stopped at this task because the root `test` script has no `--continue`. Claude ran
  `npm test -- --force --continue --summarize` at `0a3df348`: 26/27 Turbo tasks passed, 0 cached; this is the only
  failing test in any workspace (root `tests` 76 suites, 2083 tests; community-service 622 of 623 tests). Summary
  `.turbo/runs/3NYjgoV5dqZKIjHFfqG7xrV39QZ.json`; the generated landing stamps were restored. Fix: qualify the five
  columns with the existing `settings` alias and join `ON cc.community_id = settings.community_id`; exported keys are
  unchanged. Dry run with the fix in the working tree: gate 12/12, community-service `tsc --noEmit` exit 0; restored.
  The fix changes code, so the final head still needs the full forced suite, the projection-equivalence file, the
  pre-commit check and the normal hook. The query predates `f863371a`, so it is the likely third unexplained task in
  that hook's 24/27 run.


- C4 committed at `76a8ac4e`: direct Jest passed 78/78; reverting only the old index line in the working tree after the commit failed the exact ADR-011 index assertion (77 passed, one failed); restored the file. No landing regeneration or hashes needed for C4.
- Fetched `origin/master`: still `ca81a827`, version 11.128.0; branch version remains 11.129.0. At `76a8ac4e`, no-emit type checks passed for frontend, landing, community, reputation, request, social graph, cleanup and simulation. Root tests workspace exited 2. Sprint 155's integration test at :123 passes a notice listener requiring a message when pg permits undefined; :320 pushes string IDs into an array inferred as UUID-template strings at :178. Root tsc also reports unrelated existing test errors, e.g. e2e/admin/schema-management.spec.ts:1. Task 13 requires each changed workspace typecheck; stopped per maintainer instruction without changing the test or gate.
- Forced suite started by the validation command but was interrupted after identifying the Sprint 155 type failures; no full result or Turbo task totals. Rerun on the final clean head along with projection equivalence, final pre-commit and the normal push hook. No push or workflow dispatch, so schema regeneration, disposable Linux replay/integration, Linux C3 before/after, PR Validation ledger and exact-head CodeQL #680 remain owed. No demo access.
- **Resolved (Claude, spec C5):** confirmed. At `1e5a8c4d`, `tsc --noEmit -p tests/tsconfig.json` reports 68 errors:
  66 in files this branch does not change (Playwright specs under `tests/e2e/` and five older `tdd/` files; logged as
  BUG-139) and two in `sprint-155-community-decay.integration.test.ts` (`:122-123`: pg types the notice `message` as
  `string | undefined`; `:178`/`:320`: a UUID-template array cannot take plain strings). ts-jest type-checks this file
  strictly in CI (`tests/tsconfig.json` under the inline options, diagnostics thrown, `isolatedModules` off), so the
  root integration job would have failed to compile it. Fix: `:122` takes `{ message?: string }` and pushes only a
  defined message; `:178` declares `ids: string[]`. Dry run: an untracked patched copy has 0 errors, the original keeps
  2, and the total stays 68. Sweep: the other four changed test files that `npm test` skips have no errors; service
  `tsconfig.json`s cover `src/` only, and no service integration or `tdd` test changed. The `tests` check is now by
  file: no error in a file this branch changes.


- Normal pre-push attempt on `f863371a`, using Git for Windows Bash, exited 1 (24/27 tasks successful, 10 cached; root regressions 75 suites passed, one failed). There was no remote update. It found `tests/regression/sprint-152-adr-record.test.ts` failing: line 34 requires ADR-011's old claim that per-community karma is not read (assertion :97); lines 118 and 128 require BUG-118 and BUG-119 to stay open. This conflicts with plan :389 and :432 and the records in ADR-011 :6 and BUGS.md :3236 and :3258. Stop per maintainer instruction. Suggested plan correction: update the exact ADR-011 status expectation and add fixed-in-Sprint-155 expectations for BUG-118 and BUG-119; do not weaken the remaining assertions.
- **Resolved (Claude, spec C4):** confirmed, with one addition. `tests/regression/sprint-152-adr-record.test.ts:34`
  pins ADR-011's old status in the header (`:97`) and the index (`:104`); `:118`/`:128` require BUG-118 and BUG-119
  to read "open". Codex's Task 10 dropped the caveat from the header only: `docs/adr/README.md:83` still says "the
  per-community setting is not read". `kg check` compares base status only (`tests/knowledge-graph/documents.js:419`)
  and Jest stopped at `:97`, so neither showed it. Fix: README:83 reads `Implemented`; the gate's ADR-011 row becomes
  `'Implemented'`; `FIXED_LATER` gains `/\bfixed in Sprint 155\b/i` for both bugs. No page hash changes (README index
  rows do not feed the landing docs, `scripts/generate-docs.ts:455`). Proof before the fix: a read-only probe of the
  live graph, using the gate's own inputs, gives header `Implemented`, both bugs matching the new pattern, both bug
  sections still naming their ADRs and Sprint 152, and no `ADR_STATUS_INDEX_MISMATCH`. Sweep: only the Sprint 152 gate
  pins live ADR status text or bug state; of the nine ADRs this branch edits, only ADR-011's index line differs in
  substance. C3 rechecked: `toPosix(LIB)` occurs only inside `sandboxEnv` calls (`:238`, `:256`, `:279`, `:292`,
  `:303`, `:320`). Unverified: which three Turbo tasks were not successful in the 24/27 hook run (`.turbo/runs` holds
  no summary of it); the final-head hook run answers it.
- The same hook found three landing ADR word-count failures, since fixed at `41c69921` (direct landing gate 139 passed, focused root docs 124 passed). The hook did run the after version of the C3 rollback suite under Git Bash successfully; matched before/after coverage is still owed on Linux.
- The pre-commit checklist on `ce998009` stopped with four findings: missing request/simulation CONTEXT updates and no direct test imports of the two new decay helpers. All four addressed at `ca1c33cd`; direct community (13) and reputation (10) helper regressions passed. Full pre-commit rerun still owed.
- Not run on the release head: changed-workspace no-emit type checks, forced all-workspace suite, direct projection equivalence rerun and final pre-commit. Run on the eventual final clean head after the contradiction is resolved. The PR does not exist, so its Validation ledger, exact-head Linux integration and replay, init.sql workflow artifact and byte comparison, and CodeQL #680 verification are all still owed. No hook bypass, push, demo read or operation.

### Tasks 3–9 validation evidence (carry into the PR Validation ledger)

- Focused Jest suite results above are local execution, not PR CI. The root decay gate returned 1 with 8/9 cases
  passing: carry, fixed decay, retired identifiers and all planted cases pass; only the legacy bond wording in
  docs remains red (Tasks 10–11). No push was attempted.
- PostgreSQL, migration replay and data preservation checks were not run locally: no verified disposable database.
  Regenerate `init.sql` only with the Task 3 workflow after a permitted push; run replay and the root integration
  suites in Linux CI. No demo data was accessed. Final suite/type-check/PR validation has not been reached.
- F4 contradiction: the open CodeQL alert at `tests/regression/sprint-149-deploy-rollback-point.test.ts:63` is on
  `execFileSync(cmd, args, …)`. The concrete shell commands already put filesystem paths in argument slots
  (`:236`, `:254–263`, `:277–301`, `:314–318`); the heredoc path at `:150` passes extracted YAML source as
  the body, not a body with interpolated absolute paths. The plan's proposed substitution therefore does not
  identify an actual change in this checkout. Resolve the alert's source-to-sink path or explicitly defer F4 before
  changing the test harness. Do not infer the alert was fixed. The standalone before/after check was not rerun:
  Task 1's Windows run stalled in WSL Bash; run the unchanged and revised test under Linux once F4 is clarified.
- **Resolved (Claude, spec C3):** confirmed. The SARIF of the master analysis (`ca81a827`, CodeQL 2.27.7) traces
  `path.resolve(__dirname, '..', '..')` (`:21`) through `LIB` and `toPosix` into the `bash -c` argument arrays at
  `:236`, `:254` and `:277`. CodeQL counts every element of a `bash -c` argument array as shell input, positional
  arguments included, so the existing `"$1"` is what it flags. F4 now passes the lib path in the spawn's environment
  (`sandboxEnv(sb, { ROLLBACK_LIB: toPosix(LIB) })`, scripts `source "$ROLLBACK_LIB"`), which keeps D1's code fix.
  Claude also reran the focused suites at `9762b921`: community 84, social graph 52, reputation 37, cleanup 1 and
  frontend 75 passed (community included `config-validation` and `sprint-77-idempotent-create`); the root gate
  fails only its bond-wording test, on the ADR-056/066, guide and social-graph `CONTEXT.md` lines Task 10 rewrites.

### Task 1 validation evidence (carry into the PR Validation ledger)

- `npm test -- --force` on the clean starting SHA first exited 1 in the sandbox: landing's `tsx` launcher failed at
  `uv_os_get_passwd` before the suites could run. The same forced command outside the sandbox reached the suites
  and exited 1. Root regressions failing before interruption: `sprint-122-adr-060-code-scanning-gate` (Windows
  backslashes lost in the temporary script path), `sprint-123-git-hooks-installed` (`basename`/`tr` unavailable
  in the test shell), and `sprint-139-prepush-tdd-report` (hook installer exited nonzero).
- Not completed: `sprint-149-deploy-rollback-point` stalled in the Windows WSL Bash launcher; only the identified
  baseline Jest process tree was stopped. Recheck all four suites on a Linux checkout of this baseline and on the
  final PR head in CI. No demo data was accessed. The two tracked landing files regenerated by the test build were restored.
- Task 13 must verify alert #680 directly against the CodeQL analysis for the exact PR head, separately from the
  code-scanning gate result. A green gate alone does not establish that #680 was fixed.
- Separate working-tree edit observed during the baseline: `docs/BUGS.md` uses BUG-134 for a landing-header report.
  It was left untouched. Resolved by spec C2: this sprint's bugs moved to BUG-135 to BUG-138. Claude committed the
  landing-header entry at `9762b921` with the maintainer's approval; it rides with this PR, and `docs/BUGS.md` is
  clean for Task 11.

### Task 2 validation evidence (carry into the PR Validation ledger)

- Focused Jest runs (`--runInBand --runTestsByPath`) on the staged-equivalent tests at the Task 2 checkpoint produced
  the expected reds for Settings GET/PATCH, D16 in both validators, fusion/fission, karma scoring and summary,
  bond path scoring, carry recomputes, the decay-config route/read/write, cleanup reporting and the Settings UI.
  The root decay regression gate saw all four live violations and passed its five planted-input/allowlist checks.
- Not run: PostgreSQL/HTTP integration assertions, including migration replay, because this Windows surface has no
  Docker/psql and no verified disposable test stack. Jest `--listTests` found all three touched integration suites;
  discovery is not execution. Run them in the disposable Linux CI test stack. The Q5 post-migration questionnaire
  fixture still needs wiring once the migration SQL exists. No demo data was accessed.
- Blocking contradiction: plan Task 2 and spec acceptance 4 say a custom-schema request type is accepted after
  saving `enabled_request_types: []`. The request route validates the type before consulting community config
  (`services/request-service/src/routes/requests.ts:1786` vs. `:1864`). The shared discriminated union
  (`packages/shared/src/schemas/requests/index.ts:48`, `:104`) accepts only five built-in type IDs. Direct
  validation accepted `generic` and rejected `sprint_155_custom` as an invalid discriminator. No request schema
  behavior or Sprint decision was changed. Recommend a positive-control request using a supported type while
  verifying that `[]` imposes no additional community restriction, unless a dynamic request-validation change is
  explicitly intended and scoped by the maintainer.
- **Resolved (Claude, spec C1):** confirmed. `validateRequest` (`requests.ts:1786`) refuses any type outside the five
  built-in types before the community list is read (`:1864-1875`); rerun against the current `packages/shared/dist`,
  `generic` passes and `sprint_155_custom` fails on the discriminator. Acceptance 4 and plan Task 2 now use a
  `generic` request as the positive control: `[]` adds no community restriction. D16 is unchanged. The wizard lists
  published custom-schema types the route refuses (`RequestWizard.tsx:71-88`): Task 11 logs that as BUG-138, and
  accepting them stays out of scope (ADR-032 Phase 4). Update the red integration case to match.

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
    sources (BUG-136, logged, not fixed).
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
- **Round 2 (Codex) at `90405253`: FAIL, 6 P1 and 2 P2.** All eight findings were confirmed against the repo and
  fixed; two needed the maintainer (D15, D16). Rule, sweep and fix per finding are in the spec's round-2 table. In
  short:
  - R2-1: the config GET, PUT, public list and community page read raw stored values, and community creation stores
    an omitted decay field as NULL (`communities.ts:640-652`, `:686-731`) → spec section G: the migration resolves
    NULLs and makes both decay columns `NOT NULL` (step 4a); creation stores effective values. The sweep of every
    writer and reader added four row-less readers to note 15 (self summary, decay preview, export, cleanup report).
  - R2-2: the global bond value is an unbounded `double precision` (`init.sql:2956`) → migration step 2a rounds and
    clamps it to whole days 30–365 with a notice and adds a CHECK on the global row; the proof runs at 45, 45.5, 400.
  - R2-3: a created row's `enabled_request_types` `[]` fails the validator (`config-validator.ts:137-141`) → **D16**
    (`[]` valid, no restriction; ADR-030 amended). Every other column default passes the validator.
  - R2-4: a split gives both children the executing admin as creator, who joins only one (`fissionService.ts:211-221`)
    → **D15** (each child's founder is its promoted admin). Fusion has no gap.
  - R2-5: both save handlers only alert (`ProfileTab.tsx:160-187`) → refetch config and settings after a successful
    save (note 18, acceptance 11).
  - R2-6: acceptance 3 demanded equal weights for rows built to change, and fixtures re-inserted rows CI holds → equal
    where representable, exact where rounded or clamped; upserts on the unique keys.
  - P2: standing backfill joins the no-row inventory; the D14 re-sweep found ADR-066, ADR-056's plain words, the whole
    fade-time guide, the trust-model guide's Q5 header, three code comments and two more social-graph `CONTEXT.md`
    lines. Seven baseline ADR pages are now rehashed (011, 030, 044, 056, 057, 058, 066).
  - Checks added: the database refuses NULL decay values and an out-of-range global value; acceptance 7's gate gains a
    formula case, red on 12 lines of today's tree; the row-presence gotcha now covers D15 and D16.
- **Round 3 (Codex) at `6d3d2bfd`: FAIL, 2 P1, the last round.** Both were verified against the repo and fixed.
  Rule, sweep and fix per finding are in the spec's round-3 table. Under the maintainer's rule the P1s went to the
  maintainer, not to a round 4:
  - R3-1, confirmed: D15 fixes new splits only. A split child made before this PR keeps the executing admin as
    founder, who joined only the other child, so a row created for it has no founder who passes the config PUT
    (`config.ts:138-139`). Nothing regresses, since the gate runs before the row lookup and already refuses every
    caller there. A repair cannot be exact: the split record stores no promoted admin (`init.sql:1541-1560`), a
    child's members share one `joined_at`, and splits before Sprint 103 promoted none. → **D17** (keep the recorded
    founder; no repair, no broader gate; BUG-137). The sweep of every community writer found no other community whose
    founder never joined it. Check: acceptance 6's existing-child case, where the PUT stays 403 after the row exists.
  - R3-2, confirmed with a lower severity: the frontend's `config-validation.ts:46-53` also rejects `[]`, and its unit
    test pins it (`config-validation.test.ts:64-68`, `:333-349`). No production file imports the module, so the plan
    as written broke nothing, but two copies of the D16 rule disagreed. Plan Task 5 now changes both validators, and
    note 11 lists the frontend assertions. The sweep of every request-types validator and every `[]` test fixture
    found no other copy.
- Planning review: 3 rounds, closed by the maintainer's D17 after round 3 at `6d3d2bfd`; no P2/P3 notes carried.

## PR review

Not started. Claude reviews; every non-P1 finding is logged as a bug in `docs/BUGS.md`.

## Carry-forward

Open items from the Sprint 154 closeout that this sprint does **not** take:

- **CodeQL #680 triage** is due 2026-12-18 (two-week SLA). This sprint fixes it in code (ride-along F4, corrected by
  C3: a false positive in substance, since the flagged path is passed to bash as data) but likely merges later. The maintainer records the triage decision; agents never dismiss alerts.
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
  (BUG-135), config copy-from selects a column `communities.communities` lacks, so every copy fails (BUG-136), and
  split children made before this sprint have a founder who never joined one of them (BUG-137, D17). Found at
  Task 2: the request wizard lists custom-schema types that `POST /requests` refuses (BUG-138, spec C1). Plan Task 11
  logs all four; none is fixed this sprint. BUG-134 is the landing-header entry, committed at `9762b921` with the maintainer's approval (spec C2). `docs/IDEAS.md:1165` (derive ADR grouping from the ADRs) was
  done in Sprint 151 and can be marked so. The sprint-planning skill's Quick Start template has no graph-impact step;
  `claude.md` bootstrap step 5 covers it, so it is left as a possible follow-up.
- **For D9:** at deploy, communities whose stored karma value is not 0, NULL or 180 (questionnaire 365/90/30, or the
  config editor) start decaying at that value. The migration names them in notices. No demo data was read to count
  them, since no demo read is authorized. The migration also makes both decay columns `NOT NULL`, and rounds and
  clamps the global bond row to whole days 30–365 if it is outside that (both code paths that write it write 30).

The Sprint 154 record is archived at
[archive/2026-12-15-sprint-154-adr-status-taxonomy-SHIPPED-v11.128.0.md](archive/2026-12-15-sprint-154-adr-status-taxonomy-SHIPPED-v11.128.0.md).

## Next-chat prompt (for Codex: implementation, resuming Task 13)

Written for: Codex, the implementer.

```text
Resume Sprint 155 for ravichavali/karmyq on branch feature/sprint-155-community-decay-settings at <sha>.
Confirm the branch head is <sha> and git status is clean before you edit anything.
Your push-hook blocker is resolved. Claude verified that the hook's TDD phase reaches no database on this machine: all
22 kept hook logs show the Sprint 117 reset file refused at its first read. Claude reworded the hard limit you stopped
on so that it names the hazard and the check. Read the spec's "Implementation corrections" C7, plan Task 13 (the C7
lines) and the handoff's Task 13 ledger first. C7 changes no code, no gate, no hook and no TDD selection.
Your evidence at 86e0535d stands: C6, the forced suite 27/27 with none cached, projection equivalence 4/4, and
pre-commit exit 0 (that script prints only failures, so an empty log is a pass). The commits since are documentation
only, so do not repeat the forced suite unless origin/master has moved.
Finish Task 13:
- git fetch origin; if origin/master moved past ca81a827, merge it in with a merge commit, re-derive the version, and
  run npm test -- --force --continue --summarize again.
- Update the handoff's Task 13 ledger and commit it. Then run bash scripts/pre-commit-check.sh once on the clean
  final head, and record the SHA and exit status.
- Before each push attempt, in the shell that pushes, check: DATABASE_URL and POSTGRES_HOST are unset; neither
  .env.demo nor .env.production exists at the repository root; and
  Get-NetTCPConnection -State Listen -LocalPort 5432,5433 -ErrorAction SilentlyContinue returns nothing.
  If any check fails, stop and report. Record the check in the ledger.
- Push through the normal pre-push hook (never --no-verify, never SKIP_PREPUSH). Its TDD phase reports only:
  database-backed tdd files failing with connect ECONNREFUSED are expected and are not a stop. If landing's
  docs-generation test fails again with EPERM on its apps/landing/tests/.outdir-guard-* directory (BUG-141), remove
  only that directory, confirm git status is clean, and retry once; a second failure is a stop.
- Then the Task 3 init.sql workflow, the PR and the CI reads, as the plan says.
If the plan contradicts the code or a gate again, stop and report it with file:line evidence. Decisions D1-D17 are
settled; do not reopen them.
Follow claude.md#setup-when-a-prerequisite-is-missing for missing capabilities. Record each check not run, why, and
where it must run, in the handoff and the PR's Validation ledger. Never mark one as passed. Still owed on Linux CI:
the C3 rollback suite before/after, DB replay and the root integration suites.
Hard limits: no demo data operation and no demo read (note 13); never run a root integration suite on purpose
(npm run test:integration, or Jest on tests/integration/ or on an *.integration.test.ts file), and never run a test
command with DATABASE_URL or POSTGRES_HOST set: there is no verified disposable database here, and those suites run
in Linux CI. The normal hook's TDD phase is allowed once the check before the push passes. init.sql is regenerated
only through the workflow (Task 3); never run scripts/promote-tdd-tests.js; no dependency added or upgraded (the
version bump is the only package.json change); no push to master, no force-push, no merge; never dismiss CodeQL #680.
Finish at Task 13. Open one PR, read the CI runs on its head (run conclusion and job count, not only the checks list)
and whether #680 is fixed in its CodeQL analysis, update the Validation ledger, update the handoff's Quick Start to
name the PR, and end with the Step 5d review packet for Claude at the PR head SHA. Task 14 waits for the maintainer.
```
