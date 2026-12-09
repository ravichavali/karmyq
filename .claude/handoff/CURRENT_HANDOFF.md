# Sprint 150 — Knowledge graph Sprint A: planning draft, not yet approved

**Date**: 2026-12-08
**Current state**: Codex has revised Sprint 150's draft against Claude's 14 review findings; each has a verified
disposition in the linked review ledger. No product code changed, no push or PR creation. Maintainer design approval
is pending; sequence confirmed and ADR-108 allocated on 2026-12-08.
Kimi will execute after approval; Codex performs adversarial review. Execution stops before PR creation.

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
| **Branch** | `agent/codex/sprint-150-knowledge-graph-a`, local only; cut from local records tip `f38ff283` |
| **Base** | `origin/master` at `ec1942b8`, fetched 2026-12-08; master had not moved, so no merge was needed |
| **Carried records** | `b40c8f3e` and `f38ff283` from `agent/codex/sprint-149-deploy-records`; bundle with next product PR |
| **Active editor** | Codex owns planning files in this session; Kimi takes execution ownership only after clean committed handoff and approval |
| **Reviewer role** | Codex; compare implementation against both approved spec and plan, with adversarial fixtures |
| **Owned paths** | Planning now: spec, plan, this handoff. Execution: exact File Map in plan, one editor at a time |
| **Shared resources needed** | ADR-108 allocated under maintainer's explicit next-available authorization; collision recheck before creation. Dependency work excluded. Release version/merge slot deferred to later authorized shipping |

## Goal and artifacts

Generate a local evidence-backed repo graph with advisory drift checks, reconcile three registry proposal defects,
and provide a verifiable foundation for knowledge graph B/C.

- [Design spec](../../docs/superpowers/specs/2026-12-08-sprint-150-knowledge-graph-a-design.md)
- [Implementation plan](../../docs/superpowers/plans/2026-12-08-sprint-150-knowledge-graph-a.md)
- [Planning adversarial review and dispositions](../../docs/superpowers/plans/2026-12-08-sprint-150-planning-review.md)
- PR: none for Sprint 150. Only #348 was open at the 2026-12-08 live PR reconciliation.
- Arc: A taxonomy/build/checks → B queries/public semantic links → C demo links/generated sections/metrics.
  Maintainer confirmed the later extension: site review/shared tokens → site redesign → community skins → belonging
  redesign. Keep site review/redesign separate; their possible combination was not approved.

## Quick Start

1. Read this handoff and [claude.md](../../claude.md). First check `git status -sb`; then reconcile `git fetch origin`,
   `gh pr list`, `git log --oneline origin/master -3`. Reuse `agent/codex/sprint-150-knowledge-graph-a`; do not create
   a second branch or lose the carried records.
2. **Next action is maintainer design review of the revised spec/plan and numbered 1–14 dispositions.** The maintainer confirmed A → B → C and the
   extension at [`docs/IDEAS.md:1395`](../../docs/IDEAS.md#L1395). The maintainer authorized the next available ADR
   number; ADR-108 is available after checking the current records and #348's files. Design approval is still pending.
3. After approval, Kimi reads both artifacts and invokes `superpowers:executing-plans` in the next execution chat.
   First unchecked task is **Task 1: Confirm approved inputs and establish the red contract**. No product task is done.
4. After at most three tasks, and before long suites/reviews, commit progress with normal hooks and update this
   handoff with task state, SHA and evidence. Never reconstruct unrecorded work from the log.
5. Kimi continues through implementation, docs and final checks without routine approval stops. Stop at a clean,
   committed, tested **pre-PR** checkpoint for Codex adversarial review. Do not run `gh pr create`, merge or deploy.
   If Codex review gates have not run, mark them pending; a test pass does not stand in for review.

## Blockers and decisions

- **Pending:** maintainer design review/approval of the planning draft. This is not permission to change dependencies
  or operate demo data.
- **Confirmed (2026-12-08):** A → B → C plus site review/shared tokens → redesign → skins → belonging redesign.
  ADR-108 allocated under the maintainer's "next available number is fine" authorization. Source record inventory ends
  at 107; open #348 changes only IDEAS. No authority to combine the site review and redesign sprints was given.
- **Maintainer instruction (2026-12-08):** Codex planning/review, Kimi execution; adversarial review must verify the
  implementation meets the plan. During execution stop before PR creation, ready for review.
- **Revised implementation:** in-process root tsx registration, parsers in existing tests workspace, one scanner
  extracted from S133 and one existing tracked-file helper extended for NUL/root support. S133 alone retains the
  blocking registry-event comparison; new semantic checks warn, with escaped CI annotations.
- **Proposed registry dispositions:** retire unpublished karma consumer consistently, document intentional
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

## Task and review state

| Work | State | Evidence |
|---|---|---|
| Branch preparation | Done | Fetch succeeded 2026-12-08; master `ec1942b8`; records branch was ahead 2/behind 0; new branch cut from `f38ff283` |
| Spec + plan | Draft | Linked artifacts, A1–A8 acceptance matrix and adversarial cases; awaiting maintainer approval |
| Earlier planning self-audit | Historical | Two findings fixed after `c2fad059`; its no-more-gaps assessment is superseded by Claude's review of `b32abfed` |
| Claude review response | Revised draft; design approval pending | Findings 1–14 verified/disposed; follow-up Codex pass also fixed scanner-fixture binding, observed dedicated subscriptions and early-test sequencing. Linked ledger records scope/evidence; no product behavior implemented |
| Product Tasks 1–12 | Not started | No product source or dependency edits |
| PR/ship | Not started, outside execution boundary | No Sprint 150 PR; no push, merge or deploy |

## Carry-forward

- **PR #348 is open** (`docs(ideas)`, branch `ccr-a26c300a-nwrdit`, last updated 2026-12-07). It changes only
  `docs/IDEAS.md`, as does this branch. Whichever merges second resolves the conflict.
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

**Prior Sprint 149 deployment evidence (carried record, not re-verified this session):**

- Deploy: [CI/CD 48191184716](https://github.com/ravichavali/karmyq/actions/runs/48191184716). Observed 2026-12-08:
  success, 14/14 jobs, attempt 1, on `ec1942b87fd3bcc1278ef2e6367c5f2e54368c47`. Deploy job 147924281422 logged
  nine services healthy.
- Live site: karmyq.com and the karmyq.org concepts index, ADR-107 and ADR-037 returned 200 with BuildStamp
  `ec1942b8` (read-only fetches, 2026-12-08 PT).
- Version: root `package.json` 11.123.0 at `ec1942b8`.

## Next-chat prompt

**For the maintainer now:** Review the revised Sprint 150 spec/plan and the numbered 1–14 Claude-review dispositions
in the planning-review ledger. Approve/correct the revised design; sequence and ADR-108 allocation remain confirmed.

**For Kimi after approval:** "Read bootstrap and `.claude/handoff/CURRENT_HANDOFF.md`. First run `git status -sb`,
reuse `agent/codex/sprint-150-knowledge-graph-a` and preserve the two Sprint 149 records commits. Verify the maintainer's
design approval and allocated ADR number are recorded; if absent, those inputs remain pending. Read the linked Sprint
150 spec/plan and use `superpowers:executing-plans` from Task 1. Keep this handoff current after at most three tasks and
before long checks. Execute through implementation, docs and tests, then stop with a clean committed branch BEFORE PR
creation for Codex adversarial review. Codex review gates remain pending until Codex actually runs them. No demo-data
operations, dependency work, live RLS/role changes, release-version bump, PR creation, merge or deploy."
