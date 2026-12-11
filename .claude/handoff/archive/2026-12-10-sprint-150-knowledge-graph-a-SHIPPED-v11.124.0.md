# Sprint 150 — Knowledge graph Sprint A — SHIPPED v11.124.0

**Archived**: 2026-12-11 by Claude, at the start of Sprint 151 execution. **Outcome**: **Sprint 150 is complete.**
PR #350 merged as `ee0840f4` (v11.124.0) and deployed. *Sprint 150 closeout* at the end of this file is the final record,
and it supersedes the pending text in the snapshot below ("Codex round 10 next", *Next-chat prompt*). The snapshot's
original title was: Sprint 150 — Knowledge graph Sprint A: PR #350 open (v11.124.0), round 9 fixed, Codex round 10 next.

**Date**: 2026-12-10
**Current state**: Codex's review rounds 1–6 (ten, five, four, two, two and one findings) are fixed in `e8ca66a6`,
`656c8ae2`, `0c727f48`, `9a6a62cf`, `746efa23` and `549e4e80`. Its round-7 re-review of `13682f5c` found R6-1 fixed and
**no new code finding**. Its simplify, code and security rubrics found nothing further. The process-reviewer passed
three of its four rows. The fourth failed on one gap:
- A8: this handoff did not yet record round 7. Codex reviews read-only, so it could not record its own round.

Claude, still the editor, confirmed A8 and recorded round 7 in `422aef38` (*Review round 7* below). On 2026-12-10 the
maintainer told Claude to open the PR, so the separate A8 confirmation folds into Codex's review of the PR head.
Claude merged `origin/master` (`d7988404`, `docs/IDEAS.md` both sides kept) and bumped the version to **11.124.0**
(`34c6b7f8`). The final-head cold focused run then caught **PR-1**: the root CLI wiring test pinned version,
dependencies and lockfile to `origin/master`, which fails every version bump and cannot run in CI's shallow PR
checkout. `296b48fd` fixes it (*PR preparation finding* below). Claude then pushed the branch and opened
**PR #350**. Its body on GitHub is the evidence ledger of record.

Codex's round-8 review of `22c8a0c2` confirmed A8, the merge and the bump, and failed on two findings. **R8-1:** CI
run 48644485084 failed one test, because the `escape.md` gotcha case never reached the Markdown read. **R8-2:** the
PR-1 import check missed a double-quoted `require("yaml")`. Both are fixed in `37b08a0c` (*Review round 8* below),
and CI run 48653725897 passed on `6a3ee53f`, with `escape.md` run on Linux.

Codex's round-9 review of `6a3ee53f` confirmed R8-1 and failed on one finding. **R9-1:** the launcher check missed
`module['require']('yaml')`. `db46c3f6` fixes the whole class by pinning the launcher's vocabulary (*Review round 9*
below). In reply to Claude's proposal, the maintainer relayed Codex's "yes, commit the drafted gotcha", so
`700c4895` adds `docs/gotchas/ci-pull-request-checkouts-have-no-origin-master`. Next action is **Codex's read-only
round-10 review** of the new head, including its CI run. Then the maintainer's explicit merge authorization is
needed. Merge and deploy are not authorized.

**Previous sprint**: Sprint 149 is complete. PR A shipped as v11.122.0 (#347, `f32086f3`) and PR B as v11.123.0
(#349, `ec1942b8`). Claude declared it complete as orchestrator on 2026-12-08. Prior deployment evidence is in:
[`archive/2026-12-08-sprint-149-pr-b-adr-rewrites-SHIPPED-v11.123.0.md`](archive/2026-12-08-sprint-149-pr-b-adr-rewrites-SHIPPED-v11.123.0.md)
(*Sprint 149 closeout*, plus *Task 12 deployment evidence*). PR A's record is
[`archive/2026-12-04-sprint-149-pr-a-plain-language-adrs-SHIPPED-v11.122.0.md`](archive/2026-12-04-sprint-149-pr-a-plain-language-adrs-SHIPPED-v11.122.0.md).

> The handoff carries **state between sessions**. It is branch-local, so it can reserve nothing; see
> `.claude/handoff/README.md` → *Parallel development rules* for how contended resources are allocated.

---

## Ownership and base

| Field | Value |
|---|---|
| **Branch** | `agent/codex/sprint-150-knowledge-graph-a`, pushed 2026-12-10; cut from local records tip `f38ff283` |
| **Base** | `origin/master` `6813b67e` (#348, `docs/IDEAS.md` only), merged in by merge commit `d7988404`; the IDEAS conflict keeps both sides verbatim in date order. If master moves before merge, update with another merge commit, never a rebase |
| **Carried records** | `b40c8f3e` and `f38ff283` from `agent/codex/sprint-149-deploy-records`; bundle with next product PR |
| **Active editor** | None at transfer. Claude edited the round-1 to round-6 fixes and the round-7 record (maintainer request, 2026-12-09) in place of Kimi; Codex is read-only reviewer. One editor at a time |
| **Reviewer role** | Codex; compare implementation against both approved spec and plan, with adversarial fixtures |
| **Owned paths** | Planning now: spec, plan, this handoff. Execution: exact File Map in plan, one editor at a time |
| **Shared resources needed** | ADR-108 allocated under maintainer's explicit next-available authorization; collision recheck before creation. Dependency work excluded. Version 11.124.0 re-derived from `origin/master` (11.123.0) at PR time; re-derive again if master moves before merge. Merge slot needs the maintainer's authorization |

## Goal and artifacts

Generate a local evidence-backed repo graph with advisory drift checks, reconcile three registry proposal defects,
and provide a verifiable foundation for knowledge graph B/C.

- [Design spec](../../docs/superpowers/specs/2026-12-08-sprint-150-knowledge-graph-a-design.md)
- [Implementation plan](../../docs/superpowers/plans/2026-12-08-sprint-150-knowledge-graph-a.md)
- [Planning adversarial review and dispositions](../../docs/superpowers/plans/2026-12-08-sprint-150-planning-review.md)
- PR: [#350](https://github.com/ravichavali/karmyq/pull/350), opened 2026-12-10 from this branch. #348 merged
  earlier and is merged into this branch.
- Arc: A taxonomy/build/checks → B queries/public semantic links → C demo links/generated sections/metrics.
  Maintainer confirmed the later extension: site review/shared tokens → site redesign → community skins → belonging
  redesign. Keep site review/redesign separate; their possible combination was not approved.

## Quick Start

1. Read this handoff and [claude.md](../../claude.md). First check `git status -sb`; then reconcile `git fetch origin`,
   `gh pr list`, `git log --oneline origin/master -3`. Reuse `agent/codex/sprint-150-knowledge-graph-a`; do not create
   a second branch or lose the carried records.
2. **Next action is Codex's read-only round-10 review of PR #350's head.** It covers `db46c3f6` (R9-1), `700c4895`
   (the gotcha), the record commit after them, and the PR body's refreshed ledger. Round 9 already passed `296b48fd`
   and `37b08a0c`. No product file changed after `549e4e80`. So the round-1 to round-6 reproducers need no re-run,
   and the simplify/code/security rubrics apply to `db46c3f6` and `700c4895`.
   Read CI on the exact head (`gh run list --commit <full head SHA>`, then conclusion and job count): the `escape.md`
   case runs only on Linux, so CI is its evidence.
3. **After the review passes, merge needs the maintainer's explicit authorization**, and so does any `--admin`
   override. Re-derive the version from `origin/master` first; if master moved, update with a merge commit.
4. Fix evidence names `549e4e80` (tested tree `40478420` = committed tree). Later commits are records, the merge,
   the version bump, the PR-1, round-8 and round-9 test fixes and the gotcha; the final head's cold focused run and exact-HEAD `npm test`
   are in the PR body and in
   `.superpowers/sdd/2026-12-08-sprint-150-knowledge-graph-a/progress.md`. Check current `git rev-parse HEAD` and
   clean status rather than assuming a SHA from this document.
5. Report findings with acceptance ID, evidence, reproducer and expectation. The maintainer routes fixes to an editor.
   Do not merge or deploy.

## Blockers and decisions

- **Approved (2026-12-08):** maintainer finalized the design/plan with Claude's last N1/N2 clarifications. Kimi is
  authorized to execute through the clean tested pre-PR checkpoint; no additional design confirmation is pending.
- **N1:** S133 deliberately gains a blocking rule for unclassified Bull queue sites. Known event transports take
  precedence; exclude only declared and census-verified same-service internal work queues. Current internal case is
  karmyq-community-evolution in reputation-service; constants and finite completion templates must resolve. The
  dispatcher remains an event despite same-service endpoints. Exact policy/evidence are in the spec/review ledger.
- **N2:** Task 2 must run all nine current tracked-helper consumer gates directly before its commit, plus new-source
  and landing checks, with a fresh caller inventory. Waiting for Task 12 is insufficient.
- **Confirmed (2026-12-08):** A → B → C plus site review/shared tokens → redesign → skins → belonging redesign.
  ADR-108 allocated under the maintainer's "next available number is fine" authorization. Source record inventory ends
  at 107; open #348 changes only IDEAS. No authority to combine the site review and redesign sprints was given.
- **Maintainer instruction (2026-12-08):** Codex planning/review, Kimi execution; adversarial review must verify the
  implementation meets the plan. During execution stop before PR creation, ready for review.
- **Revised implementation:** in-process root tsx registration, parsers in existing tests workspace, one scanner
  extracted from S133 and one existing tracked-file helper extended for NUL/root support. S133 alone retains the
  blocking registry-event comparison; new semantic checks warn, with escaped CI annotations.
- **Approved registry dispositions:** retire unpublished karma consumer consistently, document intentional
  `match_accepted` drop instead of adding a consumer based on template existence, replace simulation dependency
  wildcard with source-verified direct consumers. See spec for evidence and approval boundary.
- **Historical ADR inputs:** detect/source-index discrepancies in A; do not infer deployment or promote statuses.
  Five safe index corrections; ADR-032 header/index stay unchanged with a visible warning pending evidence-backed
  amendment. Glossary/public status explanation are B candidates. Full input disposition is in the spec.
- **Review decisions:** no all-services README generation; manually edit seven dependency/consumer sections. Ignored
  analysis reports are local outputs only. Cite simulation's gateway routes and postgres client, leaving its unused
  dashboard method unchanged. Permit fictional names in demo descriptions, exclude subjects/person objects/emails/UUIDs.
  Indexed ADR sources govern graph facts; disk-only/index-only differences warn explicitly. Codex manually owns
  simplify/code/security/process judgment; Kimi owns implementation/testing and marks Codex gates pending at transfer.
- **No pending work for #347/#349.** Preserve their closeout records; neither may be merged or deployed again.
- **Maintainer instruction (2026-12-10):** "Open the PR." This authorized PR preparation and creation after round 7.
  The separate A8 confirmation folds into Codex's review of the PR head. Merge and deploy stay unauthorized.
- **Gotcha approved (2026-12-10):** Claude proposed `ci-pull-request-checkouts-have-no-origin-master`, and the
  maintainer replied with Codex's round-9 "yes, commit the drafted gotcha to this PR". Committed in `700c4895`.

## Critical Implementation Notes

1. Codex plans and performs adversarial review; Kimi executes. Kimi stops before PR creation with a clean committed branch and evidence ledger; no merge or deploy is authorized.
2. No demo-data operations, dependency edits, live RLS or role changes. Parsing fixture source is read-only; never import or run the demo manifest, seed/reset/verify scripts or service modules.
3. Keep parsers in the tests workspace; root registers its declared tsx in-process and calls cli.main. Share S133's scanner and the existing tracked-file helper; no second event comparison or git lister. No dependency/lockfile edits; root manifest changes only add kg, with release version deferred.
4. New semantic drift findings warn and exit 0. Operational extraction errors exit 1; bad arguments exit 2. Existing blocking gates remain blocking. Never equate incomplete extraction with no drift.
5. Every edge needs source file/line evidence. Preserve unresolved declarations as diagnostics; never infer historical deployment, governance policy, semantic page/story links or SQL role ownership.
6. One ADR selector serves generator, graph and tests; indexed sources govern graph facts, disk-only/index-only ADRs warn. Canonical header status preserves phase detail; correct five safe index entries and defer ADR-032 unchanged with a warning. ADR-108 is maintainer-allocated; recheck for collisions.
7. Inventory indexed files with NUL-delimited git argv, including direct src children and JavaScript. Stage new source inputs before CLI checks. Reject symlink escapes and .git reads; graph output is ignored and separate from input discovery.
8. Root graph tests cover repo-wide invariants and start directly in tests/regression per tests/claude.md. Service tests start in that service's tests/tdd, then move only the new green tests to regression explicitly; npm lifecycle promotion is disabled by ignore-scripts=true.
9. All three registry problems need written dispositions backed by current source; templates do not prove subscriptions and intentional drops do not require new consumers. Retire only the unpublished karma consumer, never introduce a new karma publication.
10. Preserve the two Sprint 149 records commits on this branch. No worktrees, rebase, force-push, direct master push or separate records PR. PR 348 overlaps IDEAS; cross-agent conflicts require maintainer reassignment.
11. Never regenerate all service READMEs. Edit simulation dependency sections and the six reverse-consumer sections/counts by hand; preserve custom content. Analysis reports are ignored local outputs. Add postgres metadata only; do not connect to live infrastructure.
12. Allow fictional names in expectation keys/descriptions; exclude subjects, fixture-person/community objects, emails and UUIDs. Reject YAML parse warnings/unsupported tags. Codex owns all three judgment review gates and manually follows their documented rubrics; Kimi owns execution/testing.
13. S133 gains an approved blocking rule for unclassified Bull queue sites. Known event transports win over locality; only declared, census-verified same-service work queues are excluded. Resolve endorsement constants and finite completion fanout. Run all nine tracked-helper consumer gates directly in Task 2 before its commit.

## Task and review state

| Work | State | Evidence |
|---|---|---|
| Branch preparation | Done | Fetch succeeded 2026-12-08; master `ec1942b8`; records branch was ahead 2/behind 0; new branch cut from `f38ff283` |
| Spec + plan | Approved; ready to execute | Maintainer approval 2026-12-08, with final N1/N2 clarifications; linked artifacts and A1–A8 matrix |
| Earlier planning self-audit | Historical | Two findings fixed after `c2fad059`; its no-more-gaps assessment is superseded by Claude's review of `b32abfed` |
| Claude review response | Planning review closed | Claude accepted 1–14; N1 queue-classification policy and N2 all-nine helper checks verified and incorporated during approved finalization; runtime evidence remains Kimi's work |
| Product Task 1 | Done | `2cb6d6fe`; ontology and 19 graph-validation tests |
| Product Task 2 | Done | `4dbc7427`; safe readers/inventory, 298 direct tests + 49 landing tests |
| Product Task 3 | Done | `0af60158`; unchanged extraction passed before upgrades, then 46 focused tests |
| Product Task 4 | Done | `ebf09c13`; document/schema/page/story extraction, 55 direct source + graph tests |
| Product Task 5 | Done | `a365ab8f`; deterministic graph and advisory comparisons, 65 direct source + graph tests plus live structural smoke |
| Product Task 6 | Done | `0809d4aa`; real CLI and output/exit contracts, 78 direct CLI + source + graph tests and byte-identical real builds |
| Product Task 7 | Done | `4b0e30c7`; retired dormant karma transport, reconciled six simulation dependencies and five ADR index entries; 122 notification + 20 shared + 84 focused root tests |
| Product Task 8 | Done | `ebb68ecb`; real pre-commit subprocess and parsed CI wiring, 46 direct tests with `--no-cache` |
| Product Task 9 | Done | `625fbcbd`; ADR-108, public/contributor docs, generated ADR route/nav; 184 landing + 41 root documentation tests with `--no-cache` |
| Product Task 10 | Done | `fb24c38e`; complete temporary-repository advisory/fatal/restored sequence, 100 focused root tests and real graph build |
| Product Task 11 | Author self-audit done; Codex gates pending | `2cc5041a`; two dynamic-handler gaps fixed; four direct suites, 102 tests with `--no-cache`; no Codex judgment claimed |
| Product Task 12 | Kimi verification/handoff done | Type/syntax checks and clean-HEAD pre-commit passed at `2cc5041a`; final post-commit `npm test` evidence is in the execution ledger; local PR draft below |
| Codex review round 1 | Done; **FAIL, 10 findings** | Read-only review of `baff47b5` (2026-12-09): simplify/code/security complete; process-reviewer 1 PASS / 3 FAIL; A2/A3/A4/A6 needed fixes, A8 unsatisfied |
| Round 1 fixes | Done | `e8ca66a6`; Kimi's drafts verified + three residual gaps closed by Claude; 11 tests red on reviewed code; dispositions below |
| Codex re-review (round 2) | Done; **FAIL, 5 findings** | Read-only review of `418280bb` (2026-12-09): F1–F10 reproducers pass; R2-1–R2-5 found by new probes; process-reviewer: coverage and ledger/handoff FAIL, docs and same-HEAD evidence PASS |
| Round 2 fixes | Done | `656c8ae2`; all five confirmed, 6 new/changed tests red on reviewed code, plus one editor-found false positive; dispositions below |
| Codex re-review (round 3) | Done; **FAIL, 4 findings** | Read-only review of `3d6a7da7` (2026-12-09): earlier reproducers pass; R3-1–R3-4 in the closed-world queue rule; simplify/security no further finding; process-reviewer: coverage and ledger/handoff FAIL, docs and same-HEAD evidence PASS |
| Round 3 fixes | Done | `0c727f48`; all four confirmed, red on reviewed code (2 S133 tests + 45-case probe), plus same-class `this.add` false positive; dispositions below |
| Codex re-review (round 4) | Done; **FAIL, 2 P1 findings** | Read-only review of `2a87a52c` (2026-12-09): 118 focused tests and the graph hash reproduced; R4-1 key resolution, R4-2 non-queue identity proof; simplify/security no further finding; process-reviewer: coverage and ledger/handoff FAIL |
| Round 4 fixes | Done | `9a6a62cf`; both confirmed, Codex reproducers red on reviewed code (2 S133 tests + 60-case probe), plus same-class gaps (queue-variable writes, `.map` parameter writes, prototype swaps, global rebinding); dispositions below |
| Codex re-review (round 5) | Done; **FAIL, 2 P1 findings** | Read-only review of `69b7cd01` (2026-12-09): round-4 reproducers pass; 119 focused tests and the graph hash reproduced; 19 extra scope/write/built-in/private-field checks as expected; R5-1 call unwrapping, R5-2 default-parameter scope; simplify/security no further finding; process-reviewer: coverage and gates/ledger/handoff FAIL |
| Round 5 fixes | Done | `746efa23`; both confirmed, all 7 cases of the new S133 test red on reviewed code, 26-case probe plus register check; same-class gaps (rebound or mixed-return getters, rebound `register`, rewritten built-ins); dispositions below |
| Codex re-review (round 6) | Done; **FAIL, 1 P1 finding** | Read-only review of `a1d58f7d` (2026-12-09): round-5 reproducers pass; 120 focused tests, 33 additional checks and the graph hash reproduced; exact-HEAD `npm test` evidence (1251 tests) reused; R6-1 literal receivers bypass the prototype/opacity checks; process-reviewer: coverage and gates/ledger/handoff FAIL |
| Round 6 fixes | Done | `549e4e80`; confirmed, all 7 cases of the new S133 test red on reviewed code; same-class cross-file prototype swap closed by one program-wide tamper verdict; earlier probes byte-identical; dispositions below |
| Codex re-review (round 7) | Done; **no code finding; process 3 PASS / 1 FAIL (A8)** | Read-only review of `13682f5c` (2026-12-10): R6-1 fixed; round-1 to round-6 reproducers pass in the cold four-suite run (121 tests) and S133 alone (31/31); simplify/code/security no further finding; process-reviewer: coverage, docs and same-HEAD evidence PASS, gates/ledger/handoff FAIL (A8: handoff lag only) |
| A8 record | Done | Record-only commit after `13682f5c`, changing only this handoff; disposition below |
| PR preparation | Done (maintainer: "Open the PR", 2026-12-10) | Merge `d7988404` (IDEAS both sides), version 11.124.0 `34c6b7f8`, PR-1 fix `296b48fd`, this handoff, push, PR opened; evidence in the PR body |
| PR-1: wiring test pinned to `origin/master` | Fixed | `296b48fd`; red on the bump at `105259fc`; four injected violations red, passes with `origin/master` deleted; disposition below |
| Codex review of the PR head (round 8) | Done; **FAIL, 2 findings** | Read-only review of `22c8a0c2` (2026-12-10): A8, the IDEAS merge and the bump pass; CI run 48644485084 failed 1 of 1252 (R8-1); PR-1's import check false-green on `require("yaml")` (R8-2); zero open CodeQL alerts; process-reviewer: coverage and gates/ledger/handoff FAIL, docs and same-HEAD evidence PASS |
| Round 8 fixes | Done | `37b08a0c`; both confirmed and reproduced on `22c8a0c2`; dispositions below |
| Codex re-review (round 9) | Done; **FAIL, 1 finding** | Read-only review of `6a3ee53f` (2026-12-10): CI run 48653725897 passed, `escape.md` ran and passed on Linux; R8-1 confirmed fixed; R9-1 launcher check misses `module['require']('yaml')`; zero open CodeQL alerts; process-reviewer: coverage and gates FAIL, docs and same-HEAD evidence PASS |
| Round 9 fix | Done | `db46c3f6`; R9-1 plus `module.constructor._load` and the `Function` constructor reproduced on `6a3ee53f`; disposition below |
| Gotcha entry (`origin/master` lesson) | Committed | `700c4895`, after the maintainer's approval; `node scripts/gotcha-check.js` clean (17 entries) |
| Codex re-review (round 10) | **Next** | Read-only: `db46c3f6`, `700c4895`, the record after them, the refreshed PR ledger and CI on the exact head |
| Merge/deploy | Not authorized | Needs the maintainer's explicit merge authorization after round 10 |

## Review round 1 dispositions

All ten findings were **CONFIRMED**: each new test fails on the reviewed `baff47b5` production code and passes at
`e8ca66a6`. *Residual* marks a same-class gap Claude found after Kimi's draft.

| # | Finding (acceptance) | Fix | Symptom proof |
|---|---|---|---|
| F1 | Unclassified Bull sites escape S133 (A3/A4, N1) | `events.js`: transport identity only from `routes.ts` + finite dispatcher fanout; every operation classified independently. Dynamic add/process on a transport is allowed only in the shared consumer/publisher adapters (`publishEvent`, guarded by `hasOwn(EVENT_ROUTES, …)`) | S133 case flags all four reproducers; live S133 still passes. Overlap fixture moved to a routed queue, and a new assertion keeps the old unrouted case blocked (3 sites + census violation) |
| F2 | Newline paths disappear (A2) | `s` flag on path predicates; test asserts explicit identities. *Residual:* `build.js` had a copied event-file filter without the flag, so both now share `isEventSource` from `io.js` | Inventory and event-source selection both keep `services/example/src/a\nfile.ts` |
| F3 | Provenance misses the declaration (A3) | Gotcha scope/see_also cite their array values. *Residual:* endpoints still used first-text-match, so they now cite `apis.provides[i]` from the parsed registry | Live audit: endpoint mismatches 22 → 0 of 206 (trust-evolution GET → `registry.json:800`); 0 of 56 gotcha edges cite line 1; GRAPH_ID_CONFLICT now names both 427 and 462; dependencies 0/16, schemas 0/11 already exact |
| F4 | SQL comments/strings mint schemas (A2/A3) | `maskSql` blanks comments, quoted literals and dollar bodies. *Residual:* backslash escapes only in `E''` strings (standard_conforming_strings) | `schema:if` gone; live schemas 15; fixture covers both backslash cases |
| F5 | Missing families report complete (A2/A3) | `DEMO_STORY_UNRESOLVED`, `BUG_/SCHEMA_/DEMO_SOURCE_MISSING`; those families `complete:false` | Fixture shows named gaps; live repo unchanged at 8/9 (events only) |
| F6 | Event syntax errors accepted (A4) | `parseSource` throws sanitized `KG_EVENT_SOURCE_INVALID path:line` | Real CLI: exit 1, no summary/artifact, no source text |
| F7 | Gotcha schema bypassed (A2/A4) | Existing pure `validateSchema` runs in `collectInputs`; `KG_GOTCHA_SCHEMA_INVALID` | Real CLI: exit 1, no validator detail or content |
| F8 | Amendments become ADR status (A3/A6) | Header ends at the first `##`; `ADR_STATUS_HEADER_MISSING` | Fixture: status `unknown` + diagnostic |
| F9 | PR discussion becomes fix evidence (A3) | `fixed-by` needs an explicit Fix/Fixed declaration line | Live BUGS.md keeps all 3 edges; 0 lost against the old predicate |
| F10 | `.git` alias bypasses read boundary (A4/security) | `readSource` refuses any real target with a `.git` segment | Real junction fixture throws `UNSAFE_SOURCE_PATH` without contents |

No doc change was needed: the testing guide already promised exit 1 on unparsable input, incomplete missing families
and per-line evidence; the code now meets it. `feedback:check`: no context updates needed.

## Review round 2 dispositions

All five findings were **CONFIRMED**. The six new or changed tests were written and run before any fix: all six
failed on the reviewed `418280bb` production code. They pass at `656c8ae2`. *Residual* marks a gap Claude found in
its own fix.

| # | Finding (acceptance) | Fix | Symptom proof |
|---|---|---|---|
| R2-1 | Queue aliases bypass S133; regression from F1 (A3/A4, N1) | `events.js` `collectEscapes`: Bull values are a closed world. A queue may be constructed, bound to a non-exported local, used as a receiver, tested, iterated (`for…of`, `.map` over names), returned from a non-exported getter or cached in a local Map. Any other reference is an `UNCLASSIFIED_QUEUE_SITE … escape`, as are `require('bull')`, `import('bull')`, re-exports, import-equals and subclassing. In a file that can hold a queue, an `add`/`process` with no resolved queue is an escape too. `for…of` over known queues attributes its operations | Codex's alias reproducer reports `escape :3` (was `[]`). S133 covers eight escape shapes plus the loop. A 23-shape scratch probe (chained, direct receiver, `as`, element access, destructuring, `export default`, `module.exports`, Map round trip, arrow getter, spread, mixed loop, conditional, factory alias …): the reviewed scanner reports an escape or operation site for 0/23, the new one 23/23. Live S133 still passes |
| R2-1 *residual* | The E1 net flagged any `.add`/`.process` in a Bull file, e.g. a local `Set.add` | Excluded only by binding evidence (spec line 110): every in-file declaration of the receiver is a non-Bull `new X()` or a literal. A queue can enter such a variable only through a position already reported as an escape | Red first (`set-probe.ts:3`); a shadowing parameter of the same name is still flagged |
| R2-2 | Unresolved dispatcher targets become trusted transports (A3/A4) | Only a resolved fanout target name enters `knownTransports`; the per-target flag write is gone (line 730 recomputes it from the set) | Codex's reproducer reports `constructor :3` and `add :4` (was `[]`) |
| R2-3 | S133 keeps a newline-sensitive copied filter (A2) | S133 selects sources with `isEventSource` from `io.js` | `services/…/a\nfile.ts` is selected and its dynamic `process` flagged |
| R2-4 | SQL extraction fabricates schemas (A2/A3) | `documents.js`: a SQL tokenizer (nested comments, standard and `E''` strings, dollar quotes, quoted identifiers) replaces `maskSql`. `CREATE SCHEMA [IF NOT EXISTS] x` and `CREATE TABLE [IF NOT EXISTS] x.y` match across whitespace; unquoted names fold to lower case | `SELECT 1 AS "CREATE SCHEMA phantom"` mints nothing. Split declarations are found at the name's line (`split_name` :16, `another` :18/:20). `IF NOT EXISTS\n another` gives `another`, not `schema:if`. Live schemas unchanged (15) |
| R2-5 | `Fix options` becomes fix evidence (A3) | `fixed-by` needs a landed-fix label at line start: `Fix:`, `Fixed:`, `Fix (…`, `Fixed (…` or `Fixed by`, optionally bold | `Fix options`, `Fix direction` and an imperative `Fix by` give no edge. Bold `Fix (Sprint …, PR #349)` and `Fixed by PR #350` do. Live BUGS.md keeps all 3 edges, loses 0 |

The live graph is byte-identical to round 1 (SHA-256 `c2e833ed…cf96c`), so no live fact changed. Docs:
`packages/claude.md` → *Event routing* now says which queue usages S133 refuses and what to use instead.
`feedback:check`: no context updates needed. The 30-second CLI spawn timeout is unchanged; Codex classed it as a
separate test-reliability follow-up (see *Follow-ups*).

## Review round 3 dispositions

All four findings were **CONFIRMED** against `tests/knowledge-graph/events.js` at `3d6a7da7`. The two new or changed
S133 tests were written and run before any fix: both failed on the reviewed code. A scratch harness then ran 45
shapes against both scanners: 34 must be escapes, 11 must stay clean. The reviewed scanner missed 17 and falsely
flagged 5; `0c727f48` gets all 45 right. *Residual* marks a same-class gap Claude found.

| # | Finding (acceptance) | Fix | Symptom proof |
|---|---|---|---|
| R3-1 | The cache exception trusts any `.set` (A3/A4, N1) | `cacheOnly` first proves the cache: one non-exported `const m = new Map()` over the global `Map` | Codex's `{ set: capture }` and imported-cache reproducers report `escape :5` / `:4` (were `[]`). Probe: a `let` Map, a shadowing `class Map` and a Map read into an untracked name are escapes. The live publisher's real Map cache stays clean |
| R3-2 | `addBulk` bypasses publication checks (A3/A4, N1) | A known queue accepts reviewed members only. `add`/`process` must be direct calls. `on`, `once`, `off`, `removeListener`, `removeAllListeners` and `isReady` return the queue, so their result must be discarded. `close`, `count`, `getJob`, `getJobCounts`, `getJobs`, `pause` and `resume` are data members. Anything else, including `addBulk`, is an escape | `q.addBulk(...)` reports `escape :3`, also through a getter or a loop. A kept `q.on(...)` result, `q.process.call(...)` and `q.client` are escapes. Discarded listeners, `await q.isReady()`, `getJob` and `close` stay clean |
| R3-3 | Computed access bypasses the in-file net (A3/A4, N1) | The main-loop net is replaced by an operation-access pass. In a file with Bull evidence, every access that can reach `add`/`addBulk`/`process` is checked: `.add` in any position, a literal, template or constant key, an invoked member with a dynamic key, and destructured `{ add }`. It must resolve to a known queue or a receiver provably not a queue | Codex's `job.queue['add'](…)` reports `escape :4` (was `[]`). Constant, template and concatenated keys, a dynamic invoked key, `.add.call`, optional chaining, a comma callee and renamed or parameter destructuring are all escapes |
| R3-4 | Obvious non-queue receivers are blocked (A3/A4) | `provablyNotQueue` proves values: literals; a non-Bull `new X()` used directly; variables whose every declaration and write is provable; class fields `this.x` whose declarations and every in-file write to a member `x` are provable. A class field never qualifies with `extends`, computed members, parameter properties or reflective writes (`Object.assign`, `Reflect.*`) | `new Set().add(…)` and a `new Set()` class field are clean (were `escape :2` / `:4`). A field or `let` rewritten from `job.queue` is still an escape, as are `Object.assign`, aliased or dynamic writes, `extends`, `function`-scoped `this`, getters and parameter properties |
| R3-4 *residual* | `this.add(…)` calling a class's own method was blocked | `this` is provable in an instance member of a class without `extends` (arrow functions only) | Red first; clean in a class, still an escape in a plain function or a subclass |

The receivers of extracted operations are now unwrapped through `as`, parentheses and `!`, so `(q as any).process(…)`
is attributed to `q` instead of being reported as an escape. Live S133 still passes, and the live graph is
byte-identical (SHA-256 `c2e833ed…cf96c`). Docs: `packages/claude.md` → *Event routing* names the reviewed member lists
and the refused forms. **Declared model boundary:** a member selected by a runtime-computed key and only *stored or
passed* before it is invoked, reflection (`Reflect.get`, property descriptors), and Bull objects handled only in
another file (e.g. `job.queue` inside an imported handler) are outside the static model.

## Review round 4 dispositions

Both findings were **CONFIRMED** against `tests/knowledge-graph/events.js` at `2a87a52c`. Each traced to a name-keyed
table or a structural guess.

**Red evidence.** The S133 tests were written and run before any fix: the new R4 test and the changed R3-4 block failed
on `2a87a52c` (the R4 test returned `[]` for the reassigned key). After the regression cases were added, the swapped-in
old scanner failed the same two tests again. That case loop stops at its first failure, so per-case red evidence comes
from a scratch harness: 46 shapes must be escapes and 14 must stay clean. The reviewed scanner missed 32 and falsely
flagged 1 (a private field read on another instance). `9a6a62cf` gets all 60 right. The harness also re-ran the
round-2 (23 shapes) and round-3 (45 shapes) probes. All still pass except three round-3 "clean" cases, which R4-2
deliberately withdraws: two public-field `this.x` shapes in the 45-shape harness, plus the separate `this.add` probe.

| # | Finding (acceptance) | Fix | Symptom proof |
|---|---|---|---|
| R4-1 | Key resolution ignores reassignment and shadowing (A3/A4, N1) | Names resolve by lexical binding (`bindingOf`: block, function, module, loop and catch scopes; null for a global or a duplicate). Constant, string and array tables hold **const** bindings only, keyed by declaration. Exported constants are module-level consts. The same binding resolution keys queue variables, getters, loop and `.map` variables, caches and the publish/consumer/register recognizers | Codex's reassigned key, outer `const` shadowed by a parameter and `let key` field write report escapes (were `[]`). A reassigned event name reports `process :5` |
| R4-1 *residual* | Queue variables were tracked by name, so a write could retarget them | A queue variable may only be assigned a construction, a cache read or `null`/`undefined`. Any other write is an escape: `q = job.queue`, a destructuring write, `\|\|=` or a rewritten `.map` parameter. `x = new Queue()` binds only as a statement. A name array expands only if the file only ever maps it | A parameter shadowing the queue, a rewritten queue variable and `g(r = new Queue(…))` are escapes; a mutated name array leaves the queue unnamed (`constructor`). The live lazy singleton (`let q: any = null`) stays clean |
| R4-2 | Constructor spelling and lexical `this` do not prove non-queue identity (A3/A4) | `new X()` proves only for a built-in (`Array`, `Date`, `Error`, `Map`, `RegExp`, `Set`, `URL`, `URLSearchParams`, `WeakMap`, `WeakSet`) that the file neither declares nor overwrites. `this` and public fields prove nothing. **This withdraws the R3-4 class-field and `this.add` exemptions.** An ES `#private` field proves through its brand check if it is one undecorated field whose initializer and every in-file write are provable | Codex's constructor returning the queue and rebound method report escapes (were `[]`), as do a rebound public field, `new Object`/`new Proxy`, an anonymous class and a local or imported `Set`. `#cache` reads stay clean, including on another instance |
| R4-2 *residual* | A provable value could still inherit a queue's methods | Every proof is off in a file that can reach the global object or run unread code (`eval`, `Function`, `globalThis`, `global`, `self`, `window`, `Reflect`), uses `with`, or names `__proto__` or `setPrototypeOf` | `Object.setPrototypeOf(new Set(), job.queue)`, `{ __proto__: job.queue }`, a computed `'__proto__'` key and `globalThis.Set = …` are escapes. A local named `self` and a read of `holder.Set` stay clean |

Live S133 passes, and the live graph is byte-identical (SHA-256 `c2e833ed…cf96c`). Docs: `packages/claude.md` →
*Event routing* now says that names resolve by binding and which receivers qualify (a local built-in or a `#private`
field; never `this` or a public field). **Declared model boundary**, unchanged from round 3: a member selected by a
runtime-computed key that is stored or passed before invocation, reflection, and Bull objects handled only in another
file. A runtime-computed `'__proto__'` key (for example `o[k] = v`) is a runtime-computed key and falls inside that
boundary; the literal spellings are refused.

## Review round 5 dispositions

Both findings were **CONFIRMED** against `tests/knowledge-graph/events.js` at `69b7cd01`.

**Red evidence.** The new S133 test was written before any fix. It evaluates all seven cases before asserting, so a
failure lists every case that misses. With the `69b7cd01` scanner swapped in, the test listed all seven, and the
other 29 S133 tests passed. The new scanner was backed up and restored; its SHA-256 prefix `69d498bab963ac97`
matched before and after.

A scratch harness then ran 26 shapes (18 must flag, 8 must stay clean) plus a check that a rebound `register` yields no
subscription. The `69b7cd01` scanner failed 15 of them; `746efa23` passes all. In that harness the queue is not a known
transport, so every named operation is flagged. The S133 test, run against the live sources, is therefore the
authority for the name-fabrication cases. The round-2 to round-4 probes give the same results as at round 4.

| # | Finding (acceptance) | Fix | Symptom proof |
|---|---|---|---|
| R5-1 | Unwrapping arbitrary calls invents receiver identity (A3/A4, N1) | `unwrap` is syntax-only: parentheses, `as`, `satisfies`, plus `!` in `stripValue`. It sees through no call. The route-policy parser alone reads `Object.freeze(x)` (`unwrapFrozen`), and only when the file declares no `Object` and cannot rewrite built-ins | Codex's `wrapper.freeze(new Set())` and a shadowed `Object(…)` report `escape :6` (were `[]`). `q.process(wrapper.freeze('match_completed'), …)` reports `process :4`, so the name is no longer fabricated. `routes.ts` still parses: live S133 passes |
| R5-2 | Body `var`s were visible to default parameters (A3/A4, N1) | A function body's hoisted `var`s live on the body block, not the function scope, so parameter initializers resolve outward. A body `var` named like a parameter is ambiguous (it starts with the parameter's value), so it proves nothing | Codex's `send(result = q.add('not_a_real_event', {}))` reports `direct queue add of non-dedicated not_a_real_event` (was `[]`), as does the arrow form. `function f(s) { var s; s.add(…) }` stays an escape |
| R5 *residual* | Calls whose identity was assumed | A getter must never be rebound, and every return in it must give the one queue binding or nothing. A `register` function declaration counts only if it is never rebound | A rebound getter or one with a second `return job.queue` reports an escape (was attributed to the queue). A rebound `register` yields no subscription (was `not_a_real_event`) |
| R5 *residual* | Built-in behaviour trusted without evidence | Built-in constructor proofs, `Array` `map` name expansion, queue arrays and `for…of` attribution require that the file cannot rewrite a relied-on built-in. A file can if it writes or deletes a member reached through `Array`, `Map`, `Set`, `Object` and the like, or through `.prototype` or `.constructor`. It also can if it lets one of those values escape: stored, passed or returned. `getPrototypeOf` makes a file opaque | Rewriting `Array.prototype.map` (directly, through an alias or through `.constructor`), the array iterator or `Set.prototype.add`, deleting `Map.prototype.get`, passing `Object` out and `getPrototypeOf` all report escapes. A `hasOwnProperty` read through `Object.prototype`, `e.constructor.name`, `extends Error`, `instanceof` and `typeof` stay clean |

Live S133 passes, and the live graph is byte-identical (SHA-256 `c2e833ed…cf96c`). One live scan takes about 10%
longer (≈706 ms vs ≈616 ms warm, 294 files). The S133 suite went from 48 s to 60 s, mostly because the new test runs
seven more full scans. Docs: `packages/claude.md` → *Event routing* says only syntax is seen through, never a call, and
that a file rewriting a built-in loses its proofs. The declared model boundary is unchanged.

## Review round 6 dispositions

The finding was **CONFIRMED** against `tests/knowledge-graph/events.js` at `a1d58f7d`. `provablyNotQueue` (line 836)
returned true for any object, array, string, template, number or regular-expression literal before any opacity or tamper
check. Bull's `add`, `process` and `addBulk` are defined on `Queue.prototype` (`node_modules/bull/lib/queue.js:668,761,807`).
So an object whose prototype chain reaches a queue inherits them, and its reads of queue state resolve through the chain.

**Red evidence.** The new S133 test was written before any fix and evaluates all seven cases before asserting. On the
unfixed scanner (the `a1d58f7d` file) it listed all seven. A variant of the new scanner without the program-wide verdict
(per-file gate only) misses exactly one case, the cross-file plant, so each half of the fix has its own failing case. The
new scanner was backed up for that run and restored; its SHA-256 prefix `96c1417ea0b5e3f7` matched before and after.
The round-3 to round-5 and escape harnesses give byte-identical output on `a1d58f7d` and `549e4e80`. Round 3 still
reports its two withdrawn public-field cases.

| # | Finding (acceptance) | Fix | Symptom proof |
|---|---|---|---|
| R6-1 | Literal receivers bypass the prototype/opacity checks (A3/A4, N1) | A literal is proven on the same terms as a built-in construction: only while built-ins are trusted (`builtinsUntrusted`). Trust fails if any file is opaque (`__proto__`, `getPrototypeOf`, `setPrototypeOf`, global handles, `with`), or writes, deletes or lets escape a member reached through a relied-on built-in, `.prototype` or `.constructor` | Codex's `({ __proto__: job.queue }).add(…)` reports `escape :4` and `[].add(…)` after `Object.setPrototypeOf(Array.prototype, job.queue)` reports `escape :5` (both were `[]`). A quoted `'__proto__'` key, a swapped `RegExp.prototype`, a `String.prototype.add` write and a number variable after `Object.assign(Number.prototype, …)` report escapes too |
| R6-1 *residual* | Trust was judged per file, but built-in prototypes are shared by every module in a process | `scanEvents` runs `builtinsTampered` on every file it scans and records one verdict for all of them (`programTamper`). Literal and built-in-construction proofs, `Array` `map` name expansion, queue arrays and `for…of` attribution use it. `unwrapFrozen` (route policy only, called outside the proofs) stays per-file | One file planting `job.queue` into `Array.prototype` makes another file's `[].add(…)` report `escape :3` (was `[]`, and still `[]` with a per-file gate). A clean control keeps `new Set()`, object-literal and string receivers provable. 0 of 235 live event sources is opaque or tampered, so live results are unchanged |

Live S133 passes (31/31), and the live graph is byte-identical (SHA-256 `c2e833ed…cf96c`). A warm live scan takes the
same time on both scanners (about 0.72–0.85 s, 294 files). The S133 suite went from 60 s to 74 s because the new test
runs eight more full scans. Docs: `packages/claude.md` → *Event routing* says built-ins are shared by the whole process,
so once any scanned file rewrites one or swaps a prototype, no file keeps the proofs, literals included. The declared
model boundary is unchanged. A prototype reached only through a runtime-computed key (for example `Object[k](…)` with `k`
built at run time) is reflection. Code outside the scanned event sources, such as dependencies, is not read.

## Review round 7 dispositions

Codex's read-only re-review of `13682f5c` (2026-12-10, pasted into Claude's chat) found R6-1 fixed and **no new code
finding** in `a1d58f7d..549e4e80`. It re-ran the round-1 to round-6 reproducers in the cold four-suite command (4 suites,
121 tests, exit 0) and S133 separately (31/31). It confirmed that `scanEvents` computes one tamper verdict across the
scanned files before collecting queues (`tests/knowledge-graph/events.js:1081-1083`). The literal and built-in
constructor proofs, `Array` `map` expansion, queue arrays and `for…of` attribution read that verdict; `unwrapFrozen`
stays per-file. It found no counterexample inside the declared boundary. Its simplify, code and security rubrics found
nothing further.

| Process-reviewer check | Codex result | Disposition |
|---|---|---|
| Meaningful coverage and tiers | PASS | — |
| CONTEXT, registry and docs accuracy | PASS | — |
| Same-HEAD test evidence | PASS | Execution ledger: `npm test` exit 0 at `13682f5c`, status clean before and after |
| Four gates, ledger and handoff | FAIL (A8) | Confirmed; fixed by `422aef38` |

| # | Finding (acceptance) | Verdict | Evidence | Fix |
|---|---|---|---|---|
| A8 | "The checked-in handoff does not yet record this round-7 review or its disposition." (A8) | **CONFIRMED** | At `13682f5c` the task table listed round 7 as **Next** (line 148). *Current state* and Quick Start step 2 named round 7 as the next action (lines 12–13, 56). The PR draft's three gates read *Pending Codex* (lines 564–566) | Record-only `422aef38` records round 7 in *Current state*, Quick Start, the task table, this section, the then-local PR draft's gates, ledger and follow-ups (now carried by the PR body), and the next-chat prompt. Only this handoff changes |

Codex's state claims were checked against the live repo before recording: HEAD `13682f5c` with a clean
untracked-inclusive status, no remote branch and no open PR, `origin/master` `6813b67e` after `git fetch`, and the
ledger's exact-HEAD `npm test` at `13682f5c`. The 121-test and 31/31 counts are Codex's runs. They match this branch's
round-6 results, and no product or test file changed after `549e4e80`, so Claude did not re-run them.

## PR preparation finding

Claude's cold four-suite run at `105259fc`, after the bump and before any push, failed one test:
`sprint-150-kg-cli.test.ts` › *Sprint 150 root CLI wiring* › *changes only the kg script and fixed ignore rule, never
dependencies or the lockfile* (expected version `11.123.0`, received `11.124.0`).

| # | Finding | Verdict | Evidence | Fix | Proof it is gone |
|---|---|---|---|---|---|
| PR-1 | The wiring test compared the working tree with `origin/master`: version, `dependencies`, `devDependencies`, `overrides` and an empty lockfile diff | **CONFIRMED** | The test read `git show origin/master:package.json` and `git diff origin/master -- package-lock.json` (`sprint-150-kg-cli.test.ts:311-315` at `105259fc`). As a permanent regression test it fails every later version bump or dependency PR. CI's test checkouts are `actions/checkout@v7` defaults, and the only `git fetch` is in the deploy job (`.github/workflows/ci.yml:458`). A PR-style shallow clone (one fetched merge ref, detached) has no `origin/master`: `git show origin/master:package.json` exits 128. The branch had never been pushed, so CI had never run it | `296b48fd`: the test now asserts durable wiring only. It checks the `kg` script, the single ignore rule, and that the launcher's only package import is `tsx/cjs/api`, declared by root (`scripts/claude.md`: no undeclared root parser import). The branch-only claim moves to the PR ledger | The cold four-suite run passes at the final head. Four injected violations each fail on their own assertion: a changed `kg` script, a duplicated ignore line, an added `require('yaml')` in the launcher, and `tsx` removed from root `devDependencies`. With `refs/remotes/origin/master` deleted, the test passes. The ref was restored to `6813b67e`, and the tree is clean. Branch evidence against `origin/master`: the lockfile changes only its two root version lines. `package.json` changes only `version` and `scripts.kg`, with dependencies, devDependencies, overrides, workspaces and engines equal |

That CI's own checkout lacks the ref is **UNVERIFIED** until the PR's first CI run. The shallow-clone check
reproduces the documented default; the CI run is the real evidence. Codex's seven rounds did not catch PR-1,
because the version never moved and the branch never reached CI.

## Review round 8 dispositions

Codex's read-only review of PR #350 at `22c8a0c2` (2026-12-10, pasted into Claude's chat) found A8, the IDEAS merge
(+53/−0 and +76/−0) and the three-line bump correct, and zero open CodeQL alerts on the PR head and merge refs. It
failed on two findings, both **CONFIRMED** and reproduced on `22c8a0c2` before any fix.

| # | Finding (acceptance) | Verdict | Evidence | Fix | Proof it is gone |
|---|---|---|---|---|---|
| R8-1 | The `escape.md` gotcha case fails in CI (A8) | **CONFIRMED, wider than reported** | [CI run 48644485084](https://github.com/ravichavali/karmyq/actions/runs/48644485084) on `22c8a0c2`: failure, 8 jobs (3 success, 1 failure, 4 skipped); backend 1 of 1252 failed with `SOURCE_READ_ERROR: docs/gotchas/escape.json`. On Linux only the body was linked, so the sidecar read failed first (`scripts/gotcha-registry.js` reads `<slug>.json`, then `<slug>.md`). On Windows the directory junction made the sidecar escape first, so the case passed even with a loader that reads bodies without the safe reader (reproduced: 1 passed). The case never reached the Markdown read on either platform | `37b08a0c`: separate cases. `escape.json` asserts the exact error `UNSAFE_SOURCE_PATH: docs/gotchas/escape.json` and that it was the only read. `escape.md` reads a contained sidecar, then asserts `UNSAFE_SOURCE_PATH: docs/gotchas/escape.md` after exactly those two reads. Only a file symlink isolates the body read, and Windows refuses file symlinks here (`EPERM`), so `escape.md` is skipped on Windows with that reason and runs in Linux CI | Windows: 4 passed, `escape.md` pending (skipped). A loader reading the sidecar without the safe reader turns `escape.json` red. **The `escape.md` case is proven by CI on the new head only**: WSL here has no Node, and no Linux run of an injected unsafe body read was made |
| R8-2 | PR-1's import check passes an undeclared double-quoted `require("yaml")` (A8) | **CONFIRMED** | The regex at `sprint-150-kg-cli.test.ts:319` (`22c8a0c2`) matched only `require('…')`; with `require("yaml")` injected the test passed | `37b08a0c`: the launcher is parsed with TypeScript. Its loads must be exactly `path`, `tsx/cjs/api` and `../tests/knowledge-graph/cli`, in order, and root must declare `tsx`. Any quote style, `import`/`export … from` and `import()` are named. A non-literal specifier, or a `require`, `eval` or `Function` reference other than a direct one-literal `require(…)`, is `<dynamic>` | Eight injected spellings each fail: double-quoted, backtick, aliased `require`, `module.require`, concatenated, `import("yaml")`, `createRequire` (adds `module`) and `eval`. A comment naming `require("yaml")` stays green |

Codex's process note also recommends a gotcha for the `origin/master` lesson. The `learned` skill requires proposing
an entry before committing one, so the draft waited for the maintainer, who approved it in round 9.

## Review round 9 dispositions

Codex's read-only review of PR #350 at `6a3ee53f` (2026-12-10, pasted into Claude's chat) found CI run 48653725897
green, with `escape.md` run and passed on Linux, and R8-1 fixed. It found zero open CodeQL alerts and no simplify or
runtime security finding in `296b48fd` and `37b08a0c`. It failed on one finding.

| # | Finding (acceptance) | Verdict | Evidence | Fix | Proof it is gone |
|---|---|---|---|---|---|
| R9-1 | The launcher check misses `module['require']('yaml')` (A8) | **CONFIRMED, same class wider** | The visitor flagged identifiers named `require`, `eval` or `Function`; in `module['require']` the name is a string. Reproduced on `6a3ee53f`: the wiring test passed with that line added, and also with `module.constructor._load('yaml', module)` and `({}).constructor.constructor('return process')()` (both functions in Node). No list of forbidden names covers every route to a loader | `db46c3f6`: the test pins the launcher's whole vocabulary, each identifier and each JSON-quoted string, plus markers for template and regex literals (14 identifiers, 6 strings). Any new route names something new. The module-specifier list stays for reuse of approved names. The `eval`/`Function` blacklist is gone, covered by the vocabulary | 15 injected changes each fail: round 8's eight spellings, `module['require']`, `module.constructor._load`, the `Function` constructor, `Reflect.get(module, 'require')`, and three reuses of approved names (`require('..')`, `require(process.argv[2])`, `main = require`). The reuses fail on the specifier list (`..`, `<dynamic>`), the rest on the vocabulary. A comment and a blank line stay green |

The pin makes any launcher edit update the test in the same review. For a 16-line launcher whose job is to load
exactly three modules, that is the intended cost.

## Carry-forward

- **PR #348 merged** to master as `6813b67e` (2026-12-09; `docs/IDEAS.md` only). Its IDEAS conflict with this branch
  is resolved in merge commit `d7988404`, keeping both sides' entries verbatim.
- **CodeQL on master:** one open alert, medium [#680](https://github.com/ravichavali/karmyq/security/code-scanning/680)
  at `tests/regression/sprint-149-deploy-rollback-point.test.ts:63`, observed on 2026-12-08. Its follow-up is the
  IDEAS entry at [`docs/IDEAS.md:1474`](../../docs/IDEAS.md#L1474). After every merge, read
  `gh api 'repos/ravichavali/karmyq/code-scanning/alerts?state=open&ref=refs/heads/master'`: master-only alerts
  (#681 in PR A) block the deploy.
- **Read CI every review round** (`gh run list --commit <pushed head>`). PR A's CI was red on every head through
  four review rounds while local runs were green.
- **Owed by the maintainer**, since no test can prove them:
  - **Human visual checks from PR A's deploy:** solid dark-orange DELETE and `critical` badges and teal GET on the
    landing pages; the app's muted and subtle text (`#714a38` / `#8b5b3f`) on the dashboard, community and profile
    pages; one converted ADR page (metadata, then plain words, then a closed "For builders"). Codex's 2026-12-08
    checks were HTML checks, not visual judgments.
  - **From PR B's `/security-review`, not findings:** ADR-098's plain words repeat its builders part
    (`ADR-098:222-225`): the demo runs with rate limits off, so sign-in has no limit on password guesses. Check
    whether that is still true. ADR-092's commit-author table (`ADR-092:116-119`) publishes contributors' email
    addresses; it predates Sprint 149.
- **Dead source links:** 37 entries remain in
  `apps/landing/tests/regression/fixtures/sprint-149-known-dead-doc-links.json`. The test requires an exact match,
  so a fixed link drops its entry.
- **Open bugs, low:** BUG-112 (migration-009 tables lack RLS) and BUG-113 (member-state sign-in link). BUG-109 is
  fixed and deployed (Sprint 147), but its severity is still untriaged.
- **For the community-skins sprint:** `apps/frontend/src/contexts/ThemeContext.tsx` applies community colour tokens at
  runtime with no contrast check.
- **Not authorized:** demo-data operations, dependency work, live RLS or role changes, automatic image rollback.

## Verification references

**Sprint 150 planning, 2026-12-08:** `git fetch origin` succeeded; `gh pr list` returned only #348;
`git log --oneline origin/master -3` returned `ec1942b8`, `f32086f3`, `d800110c`. Windows host verified with Git's
`uname.exe -s` (`MSYS_NT-10.0-26300`). No merge was needed before branching. Initial sandbox restrictions were
resolved with approved elevated fetch/PR reads/branch operations. Product tests have not been run for the planning draft.

Final live reconciliation again showed only #348 and unchanged master `ec1942b8`. `gh pr view 348 --json files`
confirmed it changes only `docs/IDEAS.md`. ADR record inventory's highest number is 107, so ADR-108 follows the
maintainer's next-available allocation. The root manifest still reads 11.123.0.

Focused planning validation: `npm exec --workspace=tests -- jest --runTestsByPath
regression/doc-context-drift-gate.test.ts regression/sprint-123-license-consistency-gate.test.ts --runInBand --no-cache`
exited 0: 2 suites, 68 tests. This ran on draft parent `c2fad059` plus uncommitted planning corrections, before final
review/handoff documentation changes; it is not reusable exact-HEAD full-suite evidence. No product code, tests,
dependency declarations or lockfile changed. `git diff --check` passed, and the critical notes match byte-for-byte
after trimming across spec, plan and handoff. Normal git pre-commit feedback hook ran for the draft commit.

**Review-response evidence, parent `b32abfed`:** installed yaml 2.9.1 parseDocument accepted the custom-tag toy
value with TAG_RESOLVE_FAILED in warnings and no errors; duplicate keys produced DUPLICATE_KEY. Installed tsx
4.23.13 register() loaded the TS workspace helper and main-guarded docs generator in-process and returned an
unregister function, without generating files. Git confirmed both analysis reports ignored/untracked. Source searches
verified all 14 dispositions, including the unused getDashboard method and ADR-032's unresolved conflict. These are
read-only probes of existing mechanisms, not tests of the future graph implementation.

Final staged verification: `bash scripts/pre-commit-check.sh` exited **0**, including required unit + regression
suites, at parent `b32abfed` with the four planning/handoff files staged. Tested index tree
`198149a8e18d4f6ce0a940d840236691a1d9e04c` is exactly the committed tree of **`a187617c`**; normal pre-commit feedback
hook passed at commit. Default Turbo/Jest caches were enabled; the quiet wrapper does not expose per-task cache
counts. This is staged-tree evidence, **not** reusable clean exact-HEAD evidence. Subsequent changes only record
validation in this handoff/review ledger; no product/test/dependency implementation changed. See review ledger for
limitations. Final live reconciliation again showed only #348 and unchanged origin/master `ec1942b8`; tree was
clean after the planning commit. No push or Sprint 150 PR.

**Approved finalization, parent `3994617c`:** source verification closed Claude's N1/N2 clarifications; all nine
current tracked-helper call sites and actual queue forms are listed in the review ledger. The maintainer approved
finalization in this chat. Fresh staged `bash scripts/pre-commit-check.sh` exited **0**, including required unit +
regression suites, with default Turbo/Jest caches. Tested tree `2f856274a14c44a0053d366c2c2166f23c894373` was committed
unchanged as **`08bec491`**; its normal documentation hook passed and tree was clean afterward. Earlier evidence
was not reused. Only validation/ownership records follow that tested tree; no reusable clean exact-HEAD test result
is claimed for later record commits or Kimi's future implementation. Final reconciliation: only PR #348 open,
origin/master still `ec1942b8`. No push or Sprint 150 PR. Planning is finalized; first product task remains Task 1.

**Sprint 150 implementation checkpoint, 2026-12-08:** live reconciliation again showed only #348 and unchanged
origin/master `ec1942b8`. Task 1 commit `2cb6d6fe` passed `regression/sprint-150-kg-graph.test.ts` (19 tests,
`--no-cache`). Task 2 commit `4dbc7427` passed the exact ten-file tracked-helper/source command (298 tests,
`--no-cache`) and landing doc-link/ADR-split suites (49 tests, `--no-cache`). Task 3 commit `0af60158` first passed
all unchanged S133 cases after extraction, then passed S133 + source suites after the AST upgrade (46 tests,
`--no-cache`), including live internal-queue census, removed handlers, cross-service/stale/overlap/unresolved queues,
static route parsing and self-retry versus dispatcher fanout. These are focused commit-time results, not the final
full-suite/pre-commit evidence owed in Task 12. Windows file symlinks require unavailable privilege; tests use real
junctions and a synthetic staged newline path with fixture-local `core.protectNTFS=false`.

**Sprint 150 Tasks 4–6 checkpoint, 2026-12-09:** Task 4 `ebf09c13` passed the direct source + graph suites (55
tests, `--no-cache`), including strict ADR references/index/header parsing, generated-output freshness, static schema
ownership and non-executing demo extraction. Task 5 `a365ab8f` passed those suites (65 tests, `--no-cache`) and live
structural smoke with independently enumerated ADR identities, no dangling edges, intentional `match_accepted` drop,
and preserved non-ASCII demo descriptions. Task 6 `0809d4aa` passed all three direct CLI/source/graph suites (78 tests,
`--no-cache`), `npm run kg -- check`, and two real `npm run kg -- build` runs with identical graph SHA-256
`1d4b945d2e84636da7d2f3aedf10640658b0b75fbcebd9ed855647406151de18`; graph output was ignored and no tracked file
changed between builds. The real check then reported 793 nodes, 586 edges, 261 warnings and 8/9 complete families;
only event coverage was incomplete because dynamic publications remain in cleanup-service and request-service. These
are focused results, not final full-suite evidence. Real-process adversarial cases cover exit 0/1/2, unsupported argv,
custom YAML tags, malformed JSON, a containing-directory junction, both ADR presence differences, invocation from
another cwd, and percent/comma/colon/CR/LF/workflow-command injection through a synthetic staged filename. A missing
fixture copy of `scripts/lib/exemption-registry.js` was diagnosed with temporary fixture-only stack output, fixed, and
the disclosure instrumentation removed before the green runs.

**Sprint 150 Tasks 7–9 checkpoint, 2026-12-09:** Task 7 `4b0e30c7` passed 13 notification suites/122 tests,
3 shared suites/20 tests and 3 root suites/84 tests, all with `--no-cache`. The real graph reported 792 nodes, 591
edges, 256 warnings and 7/9 complete families; ADR-032 remains the sole header/index mismatch. Task 8 `ebb68ecb`
passed 2 wiring suites/46 tests with `--no-cache`, plus launcher and shell syntax checks. Real disposable-repository
runs prove one direct graph check, warning exit 0 followed by mandatory npm tests, operational exit preservation,
and clean-tree validation before graph invocation. Parsed CI YAML places the unmasked check between `npm ci` and
`npm test`. Task 9 staged ADR-108, source/public docs and generated route/nav after rechecking unchanged
origin/master `ec1942b8`, only open PR #348 and no ADR-108 collision. Landing link/split/format suites passed 184
tests and root doc-context passed 41 tests with `--no-cache`; ADR-108 itself had zero readability findings. Existing
concept/guide prose still has warn-only findings. `build.json` timestamp/HEAD noise was restored, while reviewed
source-linked generated changes and the new ADR JSON were explicitly staged. Final full-suite evidence remains Task 12.

**Sprint 150 Tasks 10–11 author checkpoint, 2026-12-09:** Task 10 `fb24c38e` passed four direct graph/S133 suites
(100 tests, `--no-cache`) and the promoted notification regression (2 tests). Real `npm run kg -- build` produced 794
nodes, 595 edges, 255 warnings and 8/9 complete families; only ignored `docs/generated/knowledge-graph/graph.json`
was written. Programmatic artifact inspection found no raw source/runtime keys, emails, UUIDs or absolute paths.
Cleanup-service/request-service dynamic publication sites remain unresolved and event coverage remains incomplete.

Task 11's author self-audit then proved two scanner gaps red before fixing them: a dynamic handler on a resolved routed
queue was accepted, and the first path-wide consumer-adapter exemption also hid an unrelated planted handler. The final
scanner reports dynamic handlers everywhere except the actual `eventsFor(consumer)` iteration in the shared adapter;
that adapter validates exact handler names before attaching workers (`packages/shared/events/consumer.ts:17-27`). The
adapter-tampering fixture initially failed with no queue-site violation; after narrowing, it exposed only a fixture
line-number error, which was corrected without weakening the assertion. Final direct command:

```bash
npm exec --workspace=tests -- jest --runTestsByPath regression/sprint-133-pr-q-event-routes.test.ts regression/sprint-150-kg-sources.test.ts regression/sprint-150-kg-graph.test.ts regression/sprint-150-kg-cli.test.ts --runInBand --no-cache
```

exited 0 with 4 suites and **102 tests**. This is author self-audit evidence, not Codex simplify/code/security/process
approval.

**Sprint 150 Task 12 verification, 2026-12-09:** at clean implementation HEAD
`2cc5041a118d3cfd54501afa93f0245b8c73b233`, all three affected TypeScript commands exited 0:

```bash
npm run type-check --workspace=@karmyq/shared
npm exec --workspace=karmyq-notification-service -- tsc --noEmit
npm exec --workspace=karmyq-landing -- tsc --noEmit
```

Landing has no `type-check` script, so its declared compiler was invoked directly. `node --check` passed for every
changed JavaScript module and `bash -n scripts/pre-commit-check.sh` passed. The first final
`bash scripts/pre-commit-check.sh` run passed `npm test` but correctly rejected generated
`apps/landing/src/data/docs/build.json` churn. Only that file was restored from the script-supplied pre-test index tree
`9e8f90c55ba92cddc02bb452024347992fcd42af`; the permitted single retry exited **0** with a clean tree. Graph output
remained 794 nodes, 595 edges, 255 advisory warnings and 8/9 complete families. Default Turbo/Jest caching applied;
the retry could reuse the successful landing build, and this local result is not CI evidence. The four focused graph
suites above used cold Jest `--no-cache` and independently cover the changed scanner.

The final handoff/PR-draft commit is record-only. Its exact HEAD and post-commit `npm test` result are recorded in
`.superpowers/sdd/2026-12-08-sprint-150-knowledge-graph-a/progress.md`; this document deliberately does not claim its
own commit SHA. Final live reconciliation on 2026-12-09 found `origin/master` unchanged at `ec1942b8`, only open PR
#348, and that PR still changes only `docs/IDEAS.md`. Root version remains 11.123.0; dependencies/lockfile are unchanged.

**Sprint 150 review round 1 fixes, 2026-12-09 (Claude):** Codex's findings were recovered from its local review
session, since none had been written to the repo. Kimi's uncommitted drafts (seven files, last edited 12:48 PT) were
backed up as a patch before any test run. With those drafts, the four focused suites passed 112 tests cold. Stashing
only the four `tests/knowledge-graph/*.js` files reproduced the reviewed production code: 3 suites failed, 11 tests
red, one per finding plus the rewritten F2 inventory assertion. The drafts were then restored byte-identical. The
residual F2/F3/F4 gaps were each shown red first (F3: `POST /shared` cited line 7, not 9; F4: `after_backslash`
hidden). The final command, at the staged tree later committed as `e8ca66a6`:

```bash
npm exec --workspace=tests -- jest --runTestsByPath regression/sprint-133-pr-q-event-routes.test.ts regression/sprint-150-kg-sources.test.ts regression/sprint-150-kg-graph.test.ts regression/sprint-150-kg-cli.test.ts --runInBand --no-cache
```

exited 0 with 4 suites and **112 tests**. `node --check` passed for all graph modules. Two real `npm run kg -- build`
runs gave identical SHA-256 `c2e833ed586c1824da574b506d56d3b7742150f226a9312c7b653f57039cf96c`: 793 nodes, 595 edges,
255 warnings, 8/9 families (events incomplete, as before). The graph output is ignored, and no tracked file changed.
`bash scripts/pre-commit-check.sh` on the staged tree exited **0**. It runs `npm test` and confirmed the index and
tree were unchanged afterwards (`scripts/pre-commit-check.sh:106-129`). Its quiet wrapper does not expose Turbo task
or cache counts, and default caches applied. Tested index tree `c005876553f42dc3fcd1d05496e198d71d50b898` equals the
committed tree of **`e8ca66a6`**, and the commit hook reported no context updates. This is local evidence, not CI.

**Sprint 150 review round 2 fixes, 2026-12-09 (Claude):** Codex's round-2 review was pasted into the chat. Its
reproducers were turned into S133 and source tests first; those six tests failed on the reviewed `418280bb` code
(R2-1 alias `[]`, R2-2 fanout `[]`, R2-3 newline path dropped, R2-4 phantom/split schemas, R2-5 `Fix options` edge, plus
the `for…of` attribution case). The E1 false positive was then shown red on its own before its fix. The same
four-suite cold command as above, on the staged tree later committed as `656c8ae2`, exited 0 with 4 suites and
**117 tests**. `node --check` passed for all graph modules. Two real `npm run kg -- build` runs exited 0 with the
round-1 SHA-256 `c2e833ed…cf96c` (793 nodes, 595 edges, 255 warnings, 8/9 families). `bash scripts/pre-commit-check.sh`
on the staged tree exited **0**, and the index tree `cd8223dd72d14995d14d55cb213d22a49b57d029` was the same before and
after; it equals the committed tree of **`656c8ae2`**. The commit hook reported no context updates. Local evidence,
not CI.

**Sprint 150 review round 3 fixes, 2026-12-09 (Claude):** Codex's round-3 review was pasted into the chat. Before
designing the fix, a live inventory of the nine files with Bull evidence showed their queues use only `add`, `process`,
`on` (always as a statement) and `getJob`; the one Map cache is a real `const … = new Map()`; there are no classes;
dynamic element accesses are data reads. The two round-3 S133 tests failed on `3d6a7da7` before any fix. The 45-shape
harness and the `this.add` probe are recorded in *Review round 3*. The four-suite cold command above, on the staged
tree later committed as `0c727f48`, exited 0 with 4 suites and **118 tests**. `node --check` passed for all graph
modules. Two real `npm run kg -- build` runs exited 0 with the unchanged SHA-256 `c2e833ed…cf96c`.
`bash scripts/pre-commit-check.sh` on the staged tree exited **0**, and the index tree
`89b81231d3c994e934bf1b56e78edd786d0eff46` was the same before and after; it equals the committed tree of
**`0c727f48`**. The commit hook reported no context updates. Local evidence, not CI.

**Sprint 150 review round 4 fixes, 2026-12-09 (Claude):** Codex's round-4 review was pasted into the chat. The R4
regression test and the private-field change to the R3-4 block were written first and failed on `2a87a52c`. The
60-shape harness and the swapped-scanner rerun are recorded in *Review round 4*. During the swapped run the new
scanner was backed up and restored, and its SHA-256 prefix `3490d1e8a7964899` matched before and after. The same
four-suite cold command, on the staged tree later committed as `9a6a62cf`, exited 0 with 4 suites and **119 tests**;
S133 alone is 29/29, including the live-source check. `node --check` passed. Two real `npm run kg -- build` runs exited
0 with the unchanged SHA-256 `c2e833ed…cf96c` (793 nodes, 595 edges, 255 warnings, 8/9 families). `npm run
feedback:check` on the staged diff reported no context updates. `bash scripts/pre-commit-check.sh` on the staged tree
exited **0**; it runs `npm test` and prints its output only on failure (`scripts/pre-commit-check.sh:106-113`). The
index tree `1037807f6609589a3b63666fdcf881a13322a9c4` was the same before and after, and it equals the committed tree
of **`9a6a62cf`**. Remote state on 2026-12-09 after `git fetch`: `origin/master` is still `6813b67e`, `gh pr list`
shows no open PRs, and `git merge-tree` conflicts in `docs/IDEAS.md` only. Local evidence, not CI.

**Sprint 150 review round 5 fixes, 2026-12-09 (Claude):** Codex's round-5 review was pasted into the chat. The new
S133 test was written first and failed on the unfixed scanner. The per-case swapped-scanner run and the 26-shape harness
are recorded in *Review round 5*. The same four-suite cold command, on the staged tree later committed as `746efa23`,
exited 0 with 4 suites and **120 tests**; S133 alone is 30/30, including the live-source check. `node --check`
passed. Two real `npm run kg -- build` runs exited 0 with the unchanged SHA-256 `c2e833ed…cf96c` (793 nodes, 595
edges, 255 warnings, 8/9 families). `npm run feedback:check` on the staged diff reported no context updates.
`bash scripts/pre-commit-check.sh` on the staged tree exited **0**. The index tree
`ca41677a0d854e8377ee2e87b476d581cfab7990` was the same before and after, and it equals the committed tree of
**`746efa23`**. Remote state after `git fetch`: `origin/master` `6813b67e`, no open PRs, `docs/IDEAS.md` the only
merge-tree conflict. Local evidence, not CI.

**Sprint 150 review round 6 fixes, 2026-12-09 (Claude):** Codex's round-6 review was pasted into the chat. The new
S133 test was written first and failed on the unfixed scanner, listing all seven cases. The per-file variant run and
the probe harnesses are recorded in *Review round 6*. The same four-suite cold command, on the staged tree later
committed as `549e4e80`, exited 0 with 4 suites and **121 tests**; S133 alone is 31/31, including the live-source check.
`node --check` passed. Two real `npm run kg -- build` runs exited 0 with the unchanged SHA-256 `c2e833ed…cf96c` (793
nodes, 595 edges, 255 warnings, 8/9 families). `npm run feedback:check` on the staged diff reported no context updates.
`bash scripts/pre-commit-check.sh` on the staged tree exited **0**. The index tree
`4047842071aba22bdc8062fc9660ec3d69bf5349` was the same before and after, and it equals the committed tree of
**`549e4e80`**. Remote state after `git fetch`: `origin/master` `6813b67e`, no open PRs, `docs/IDEAS.md` the only
merge-tree conflict. Local evidence, not CI.

**Sprint 150 review round 7 record, 2026-12-10 (Claude):** Codex's round-7 review was pasted into the chat. Its one
finding, A8, is a handoff gap, so `422aef38` changes only this handoff. `git diff --stat 549e4e80..13682f5c` shows
only this handoff too, so the product and test tree Codex reviewed is the tree tested at `549e4e80`. Remote state after
`git fetch`: `origin/master` `6813b67e`, no open PRs, and `git merge-tree --write-tree origin/master HEAD` still
conflicts in `docs/IDEAS.md` only. The record HEAD's exact-HEAD `npm test` is in the execution ledger. Local evidence,
not CI.

**Sprint 150 PR preparation, 2026-12-10 (Claude, maintainer-authorized):** after `git fetch`, `origin/master` was
`6813b67e` and no PR was open. `git diff --stat ec1942b8 origin/master` showed only `docs/IDEAS.md`. Merge commit
`d7988404` keeps both sides of its one conflict verbatim, in date order: master's 2026-12-05 to 12-07 entries, this
branch's 12-08 and 12-09 entries, then master's 12-09 process entry. Against `origin/master` the file only gains
lines (+53/−0), and against `422aef38` likewise (+76/−0). Entry headings: base 109, master 115, branch 111, merged
117 (= 109 + 6 + 2). `34c6b7f8` bumps the root version 11.123.0 → 11.124.0 in `package.json` and both root entries of
`package-lock.json`, three lines in all; `npm ci --dry-run` exited 0. Two `npm run kg -- build` runs at `34c6b7f8`
gave the unchanged SHA-256 `c2e833ed…cf96c`; the graph reads neither IDEAS nor the version.
`security/audit-exemptions.json` holds no exemptions. The cold four-suite run at `105259fc` then failed one test
(PR-1, *PR preparation finding*); `296b48fd` fixes it, with the injected-violation and missing-ref proofs recorded
there. The final head's cold focused run and exact-HEAD `npm test` are in the PR body and the execution ledger.
Local evidence, not CI.

**Prior Sprint 149 deployment evidence (carried record, not re-verified this session):**

- Deploy: [CI/CD 48191184716](https://github.com/ravichavali/karmyq/actions/runs/48191184716). Observed 2026-12-08:
  success, 14/14 jobs, attempt 1, on `ec1942b87fd3bcc1278ef2e6367c5f2e54368c47`. Deploy job 147924281422 logged
  nine services healthy.
- Live site: karmyq.com and the karmyq.org concepts index, ADR-107 and ADR-037 returned 200 with BuildStamp
  `ec1942b8` (read-only fetches, 2026-12-08 PT).
- Version: root `package.json` 11.123.0 at `ec1942b8`.

## PR body

PR #350's body on GitHub replaced the local draft that stood here. It holds the summary, the evidence ledger at the
final head, the docs and quality-gate checklists, and the follow-ups. Read it with `gh pr view 350 --json body`;
update it there, not here.

## Next-chat prompt

**For Codex read-only re-review (round 10) of PR #350:** "Read bootstrap and `.claude/handoff/CURRENT_HANDOFF.md`.
- **Start.** Run `git fetch origin`, `git status -sb` and `git rev-parse HEAD`, and check that the local HEAD equals
  PR #350's head. Reuse `agent/codex/sprint-150-knowledge-graph-a` and preserve the carried Sprint 149 records.
- **What changed since your round 9 (`6a3ee53f`).** `db46c3f6` fixes R9-1 by pinning the launcher's whole vocabulary
  (identifiers and JSON-quoted strings) beside the module-specifier list; *Review round 9 dispositions* records the
  reproduction and proof. `700c4895` adds the approved gotcha `ci-pull-request-checkouts-have-no-origin-master`. A
  record commit follows. The PR body's ledger is refreshed.
- **Check.**
  - R9-1: try loads the editor did not, including ones that reuse only the 20 approved names and strings. A comment
    or whitespace change must stay green.
  - The gotcha: accurate against `.github/workflows/ci.yml` and the PR-1 history, valid under
    `node scripts/gotcha-check.js`, and its `verify` watches the premise it claims to.
  - Apply the simplify, code and security rubrics to `db46c3f6` and `700c4895`.
  - The PR body: every claim has a ledger row naming the commit it ran on, and the rows hold for the head.
  - CI on the exact head: `gh run list --commit <full head SHA>`, then `gh run view <id> --json conclusion,jobs`
    (conclusion and job count), that `escape.md` ran and passed on Linux, and the open CodeQL alerts on the PR refs.
- **Not owed.** No product file changed after `549e4e80`, so the round-1 to round-6 reproducers need no re-run
  unless you find a reason. Run the process-reviewer's four-row output once on the full PR.

Do not edit files, push, merge or deploy. Report PASS or each finding with acceptance ID, evidence, reproducer and
expectation; the maintainer routes fixes to an editor. Merge needs the maintainer's explicit authorization."

## Sprint 150 closeout (2026-12-11, Claude, Sprint 151 execution)

- **Merge.** PR [#350](https://github.com/ravichavali/karmyq/pull/350) merged 2026-12-11T00:14:36Z as
  `ee0840f45d711323b22cb5b6bcf35fb7f4f966fc`; root `package.json` on master says 11.124.0. `origin/master` was still
  `ee0840f4` when Sprint 151 execution started (fetched 2026-12-11 04:00 UTC), and no PR was open.
- **Deploy run re-read.** [CI/CD 48679812325](https://github.com/ravichavali/karmyq/actions/runs/48679812325), push to
  master at `ee0840f4`: conclusion **success**, **14 jobs, all 14 success** (Lint & Type Check, unit + regression,
  Security Audit, Code Scanning Gate, Build Landing Page, Integration Tests, seven image builds, Deploy to Demo),
  finished 2026-12-11T00:33:15Z.
- **Deploy log** (job 149633528067): `Rollback point: 6813b67e`, `All migrations already applied`, nine
  `<service> is healthy` lines (auth, community, request, reputation, notification, messaging, cleanup, geocoding,
  social-graph) and `All services healthy`. No server or data operation was run.
- **Live site.** During Sprint 151 planning (2026-12-11 after 00:33 UTC), karmyq.org/docs showed
  "ee0840f4 · Updated Dec 11, 2026 · 106 ADRs" with ADR-108 under Infrastructure. Not re-fetched at archive time.
- **CodeQL on master: UNVERIFIED.** The code-scanning alerts API returned 403 to this cloud session; alert #680
  (carried from Sprint 149) was not re-read. The maintainer can read it with
  `gh api 'repos/ravichavali/karmyq/code-scanning/alerts?state=open&ref=refs/heads/master'`.
- **Records.** The four Sprint A follow-ups (H1–H6 in Sprint 151's spec) and Knowledge graph Sprint B ride in
  Sprint 151's one PR on `feature/sprint-151-knowledge-graph-b`, with this archive; there is no docs-only push.
