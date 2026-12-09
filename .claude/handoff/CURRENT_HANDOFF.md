# Sprint 150 — Knowledge graph Sprint A: clean pre-PR checkpoint, Codex review next

**Date**: 2026-12-09
**Current state**: Kimi completed implementation and the Task 11 author self-audit through `2cc5041a`. Four focused
suites passed 102 tests with `--no-cache`; affected type/syntax checks passed; and the final clean-HEAD
`bash scripts/pre-commit-check.sh` retry exited 0 after restoration of generated `build.json` noise. The final
record-only handoff HEAD is verified by a post-commit `npm test`, with its SHA/result in the execution ledger named
below. No push or PR creation; Codex's simplify/code/security/process review gates remain pending and are the next action.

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
| **Active editor** | None at transfer. Codex is read-only reviewer; Kimi resumes only for verified review findings. One editor at a time |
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
2. **Next action is Codex read-only adversarial review.** Review the current clean HEAD against the approved spec/plan
   and the full `origin/master...HEAD` diff, including carried records. Do not edit product files or open a PR.
3. Manually perform the simplify, code and security rubrics in plan Task 11, then read `.claude/agents/process-reviewer.md`
   and perform its five checks/four-row output once. Reproduce dangerous inputs and Review Focus failures as needed.
   Kimi's self-audit and test passes do not certify these gates.
4. Focused and clean-HEAD pre-commit evidence names `2cc5041a`; the final record-only HEAD's post-commit `npm test`
   result is in `.superpowers/sdd/2026-12-08-sprint-150-knowledge-graph-a/progress.md`. Check current `git rev-parse HEAD`
   and clean status rather than assuming a SHA from this document.
5. Report findings with acceptance ID, evidence, reproducer and expectation. Return real findings to Kimi for fixes and
   affected reruns. Do not run `gh pr create`, merge or deploy until every review gap is resolved and later authorized.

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
| Codex judgment reviews | **Next; all pending** | Codex owns simplify/code/security/process, including the explicit process-reviewer rubric; author test passes do not certify them |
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

**Prior Sprint 149 deployment evidence (carried record, not re-verified this session):**

- Deploy: [CI/CD 48191184716](https://github.com/ravichavali/karmyq/actions/runs/48191184716). Observed 2026-12-08:
  success, 14/14 jobs, attempt 1, on `ec1942b87fd3bcc1278ef2e6367c5f2e54368c47`. Deploy job 147924281422 logged
  nine services healthy.
- Live site: karmyq.com and the karmyq.org concepts index, ADR-107 and ADR-037 returned 200 with BuildStamp
  `ec1942b8` (read-only fetches, 2026-12-08 PT).
- Version: root `package.json` 11.123.0 at `ec1942b8`.

## Local PR draft — do not open before Codex review

Copy this body only after all review findings are resolved and PR creation is separately authorized.

```markdown
## Summary

Add a deterministic, evidence-backed repository knowledge graph with typed static extractors, `build`/`check` CLI commands, and advisory CI/pre-commit diagnostics. Share one event scanner and ADR selector, retire the dormant `karma_awarded` transport, reconcile simulation dependencies and five safe ADR index statuses, and publish ADR-108 plus contributor/public documentation. The branch also carries the two approved Sprint 149 deployment-record commits.

## Validation

| Claim | Commit | Command | Outcome | Cache | Limitation |
|---|---|---|---|---|---|
| Graph, CLI, source and S133 adversarial behavior | `2cc5041a` | `npm exec --workspace=tests -- jest --runTestsByPath regression/sprint-133-pr-q-event-routes.test.ts regression/sprint-150-kg-sources.test.ts regression/sprint-150-kg-graph.test.ts regression/sprint-150-kg-cli.test.ts --runInBand --no-cache` | Exit 0; 4 suites, 102 tests | Cold Jest (`--no-cache`) | Focused, not the full suite; dynamic cleanup/request publication names remain unresolved |
| Affected static types and syntax | `2cc5041a` | `npm run type-check --workspace=@karmyq/shared`; `npm exec --workspace=karmyq-notification-service -- tsc --noEmit`; `npm exec --workspace=karmyq-landing -- tsc --noEmit`; `node --check` on changed JS; `bash -n scripts/pre-commit-check.sh` | All exited 0 | n/a | Does not replace behavioral tests or prove unrelated workspaces |
| Full unit + regression and final wiring | `2cc5041a` | `bash scripts/pre-commit-check.sh` | Retry exited 0 with clean tree after restoring only generated `build.json` churn from the supplied snapshot | Default Turbo/Jest; successful landing build reusable on retry | Local, not CI; semantic graph warnings intentionally exit 0 |
| Advisory graph inspection | `2cc5041a` | `npm run kg -- check` | Exit 0; 794 nodes, 595 edges, 255 warnings, 8/9 families complete | Direct, uncached | Static extraction is incomplete for dynamic events; warnings are not repaired facts or deployment evidence |
| Final record-only handoff HEAD | Current HEAD; see execution ledger | `npm test` | Exit 0 and clean tree recorded in `.superpowers/sdd/2026-12-08-sprint-150-knowledge-graph-a/progress.md` | Default Turbo/Jest | Local full suite; focused cold evidence above remains necessary for cache-sensitive graph behavior |

**Changes after the tested commit:** Only the Task 12 handoff/PR-draft record commit follows `2cc5041a`; no product, test, dependency or lockfile changes. Its exact-HEAD result is in the ledger row above.

## Docs updated

- [x] Service `CONTEXT.md`
- [x] `services/registry.json` (endpoints/events)
- [x] ADR created/updated (ADR-108; ADR-101 retirement amendment)
- [x] `apps/landing/` docs site (guide/concept/ADR/service JSON + nav.json)
- [ ] N/A — no behavior/doc change

## Quality gates

- [x] Tests pass (unit + regression)
- [ ] `/simplify` run on the diff — **Pending Codex**
- [ ] `/code-review` run on the diff — **Pending Codex**
- [ ] `/security-review` run on the diff — **Pending Codex**

## Security dismissals

None

## Follow-ups / known issues

Codex simplify/code/security review and the explicit process-reviewer rubric remain pending before PR creation. The graph intentionally reports 255 advisory warnings, including historical bug taxonomy gaps, bare endpoint methods, ADR-032's unresolved header/index mismatch, a missing ADR-026 relation and one endpoint identity conflict. Cleanup-service/request-service dynamic event publication sites remain unresolved, so event coverage is incomplete. B/C queries, semantic inference, demo links/metrics and blocking semantic drift are out of scope. Open PR #348 also changes `docs/IDEAS.md`; whichever merges second must resolve that overlap through maintainer routing.

## Lane

codex
```

## Next-chat prompt

**For Codex read-only adversarial review:** "Read bootstrap and `.claude/handoff/CURRENT_HANDOFF.md`. First run
`git status -sb` and `git rev-parse HEAD`; reuse `agent/codex/sprint-150-knowledge-graph-a` and preserve the carried
Sprint 149 records. Review the current clean HEAD read-only against the approved Sprint 150 spec and plan, using the full
`origin/master...HEAD` diff. Manually perform the simplify, code and security review rubrics, including adversarial
reproducers; then read `.claude/agents/process-reviewer.md` and perform its five checks/four-row output once. Confirm the
102-test focused evidence at `2cc5041a` and the final post-commit exact-HEAD `npm test` result in the execution ledger.
Do not edit product files, push, open a PR, merge or deploy. Report findings with acceptance ID, source evidence,
reproducer and expectation; Kimi owns fixes and affected reruns. All Codex judgment gates remain pending until you
actually complete them."
