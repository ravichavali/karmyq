# Sprint 151 — Knowledge graph Sprint B — SHIPPED v11.125.0

**Archived**: 2026-12-11 by Claude, at the start of Sprint 152 planning. **Outcome**: **Sprint 151 is complete.**
PR #351 merged as `a39ae1f` (v11.125.0). Master CI/CD run
[48801928499](https://github.com/ravichavali/karmyq/actions/runs/48801928499) completed with `success` at
2026-12-11 14:41 UTC, 14 of 14 jobs, *Deploy to Demo* included. The live site was not read from the planning session;
Sprint 152 Task A1 records it. This header supersedes the pending text in the snapshot below ("Codex round 3 confirms
it", "merge and deploy wait for the maintainer"). The snapshot's original title was:
Sprint 151 — Knowledge graph Sprint B: built, PR #351 in Codex review


**Date**: 2026-12-10 (planning); 2026-12-11 (build, PR #351, Codex rounds 1–2)
**Outcome**: planning approved. Codex rounds 1–6 and the Step 5b self-audit found 13 + 5 + 2 + 2 + 8 + 5 and 29 issues, all fixed by revision 8 (`47cfec2f`); Codex's round 7 confirmed R6-1..R6-5 with no new findings. On 2026-12-10 19:55 PT the maintainer approved implementation, stopping after the adversarial review and PR creation; Codex reviews the PR.
**Current state (2026-12-11)**: all plan tasks are done and PR #351 is open. Codex round 1 (FAIL, 1 P1 + 3 P2) was fixed in `67ef4ae`; round 2 at `be90aed` confirmed all four fixes and found one P2, this Quick Start still pointing at Task 1, fixed in the commit after it. Next: Codex confirms that fix, then the maintainer decides on merge and deploy.

> The handoff carries **state between sessions**. It is branch-local, so it can reserve nothing; see
> `.claude/handoff/README.md` → *Parallel development rules* for how contended resources are allocated.

---

## Ownership and base

| Field | Value |
|---|---|
| **Branch** | `feature/sprint-151-knowledge-graph-b` |
| **Base** | `origin/master` `ee0840f4` (#350, v11.124.0), fetched 2026-12-10 PT |
| **Active editor** | Claude (planning, then execution, per the maintainer's 2026-12-10 decision); now only fixes Codex review findings |
| **Reviewer role** | Codex: adversarial review of PR #351 (planning review finished at round 7). Read-only |
| **Owned paths** | Planning: the spec, the plan, this handoff, the archived Sprint 150 handoff. Execution: the plan's File Map |
| **Shared resources needed** | ADR-109 (maintainer allocated it on 2026-12-10; recheck for a collision before creating it). Version 11.125.0, re-derived from `origin/master` at PR time. Merge slot needs the maintainer's authorization |

## Goal and artifacts

Make the Sprint A graph answer impact questions for agents and flag possibly stale public pages, after fixing the
Sprint A follow-ups those features depend on.

- [Design spec](../../docs/superpowers/specs/2026-12-10-sprint-151-knowledge-graph-b-design.md)
- [Implementation plan](../../docs/superpowers/plans/2026-12-10-sprint-151-knowledge-graph-b.md)
- Previous sprint record: [Sprint 150 handoff, archived as shipped](archive/2026-12-10-sprint-150-knowledge-graph-a-SHIPPED-v11.124.0.md)
  (its last state predates the merge; PR #350 merged as `ee0840f4` on 2026-12-10)
- Arc: A (Sprint 150) → **B (this sprint)** → C, then site review + tokens → karmyq.org redesign → community skins →
  belonging-graph redesign (`docs/IDEAS.md:1767`).

## Quick Start

1. Read this handoff and [claude.md](../../claude.md). Confirm live state: `git fetch origin`, `gh pr list`,
   `git log --oneline origin/master -3`, `git status -sb`.
2. Reuse `feature/sprint-151-knowledge-graph-b`. If `origin/master` moved, merge it in (no rebase, no force-push).
3. **Next action: none for Claude unless a review finds something.** Every plan task is done (see the task table);
   do not restart execution. PR #351 waits on Codex confirming the round-2 handoff fix, then on the maintainer's
   explicit word to merge and deploy (plan Task 16, second step). A new Codex finding is checked at the PR head,
   fixed under TDD on this branch, recorded in the ledger below, and pushed to PR #351; a change to behavior,
   safety or scope goes back to the maintainer. In a cloud session, `npm test` needs a local `redis-server`.
4. Execution used the plan's tasks in order; there is no `/execute-plan` command. The ledger sections below record
   each task's commit and evidence.
5. Checkpoint: after every group of at most 3 tasks, and before any long-running suite or subagent review, commit and
   update this handoff's task table (task, state, SHA, evidence) and say what you are waiting on. A mid-sprint pickup
   reads this handoff, never `git log`.

**Next unchecked task**: none for Claude. Codex round 1 (FAIL, 1 P1 and 3 P2) is fixed; Codex round 2 at `be90aed` confirmed all four and found one P2 (this Quick Start), now fixed. Codex round 3 confirms it. Merge and deploy wait for the maintainer's explicit word (plan Task 16, second step).

## Blockers and decisions

- **Sprint 150 deployed (B-1 cleared).** Master CI/CD run
  [48679812325](https://github.com/ravichavali/karmyq/actions/runs/48679812325) on `ee0840f4` completed with
  `success`, *Deploy to Demo* included (finished 2026-12-11 00:33 UTC). karmyq.org/docs then showed
  "ee0840f4 · Updated Dec 11, 2026 · 106 ADRs" with ADR-108 under Infrastructure. Task 1 re-read this
  before coding.
- **Sprint 150 closeout written (Task 1).** The archived handoff had ended at "Codex round 10 next"; Task 1 recorded
  the merge and deploy and renamed the archive file from `MERGED` to `SHIPPED`.
- **Maintainer decisions, 2026-12-10 (planning thread):**
  - D1 deploy gate: plan while the v11.124.0 deploy runs.
  - D2 one PR for follow-ups and all of B.
  - D3 Claude executes, Codex reviews.
  - D4 new ADR-109.
  - D5 `kg impact` in session bootstrap and process-reviewer only; `scripts/service-context-hook.js` unchanged.
  - D6 `describes:` review window 6 months.
  - D7 operational errors show code, file, line and error type; never parser text or source excerpts.
- **Decided by the maintainer, 2026-12-10 (after the self-audit):**
  - D8: ADR-109 joins the ADR menu, first in Infrastructure (that group lists newest first), above ADR-108.
  - D9: hand-written landing pages get no `describes:` sidecars this sprint; deferred to the karmyq.org redesign.
- **Proposals (not maintainer-approved):** P1 JSON sidecars for concept pages; P2 the *B1 contract* output shape.
  B5 now uses `**Nav group**:`/`**Nav order**:` lines and `docs/adr/nav-groups.json` (not `**Tags**:`, which ADR-024
  already uses; `docs/ontology.yaml` unchanged).
- **Scope narrowed by round 1 (R1-5), for the maintainer to note:** the graph has no `governs` producer, so `kg impact`
  will not list "governing ADRs" for a service. Producing `governs` needs explicit per-ADR declarations; it is out of
  scope here and a candidate for Sprint C.
- **Not authorized:** dependency or lockfile changes (version lines aside at PR time), demo-data operations, live RLS
  or role changes, merge or deploy without the maintainer's explicit word.

## Critical Implementation Notes

1. Claude executes; Codex reviews. Execution stops before PR creation with a clean, tested branch unless the maintainer says otherwise. No merge or deploy without the maintainer's explicit authorization.
2. Part 1 (H1–H6) lands before B1, and B1 builds on it (H1's error format, H3's routes, H5's plain-JS modules).
3. Evidence before inference (ADR-108): impact, describes and stale warnings use only explicit, evidenced edges. Every result prints per-target coverage and the global gaps.
4. Error output (D7) never includes `error.message`, parser messages or source excerpts. Types come from an allow-list.
5. The per-edit hook `scripts/service-context-hook.js` is not changed (D5).
6. `describes:` targets are limited to the ontology's existing endpoints (PublicPage → Concept, ADR). Widening them is an ontology change that needs its own decision.
7. `review_by` is at most 6 calendar months after `checked` (D6), clamped to month end; overdue means the as-of date is after `review_by`. Overdue is a warning, never a failure.
8. `feedback:check` stays advisory and must not build the full graph.
9. B5 reproduces `ee0840f4`'s ADR navigation exactly, plus ADR-109 first in Infrastructure (D8). `stripAdrNavLines` runs before every generator step and in the graph's freshness check. Leave ADR-024's `**Tags**:` line alone.
10. No dependency, demo-data, live database, RLS or role changes. `package.json` changes only scripts and version; `package-lock.json` changes only its two root version lines, at PR time.
11. ADR-109 is maintainer-allocated; recheck for a collision before creating it.
12. Root graph tests start in `tests/regression/` per `tests/claude.md`; service or app tests start in that workspace's `tests/tdd/`.
13. `graph.json` never depends on the current date. Overdue reviews are computed by `kg check` and `feedback:check` against an explicit, printed `--as-of`.
14. Follow the spec's *B1 contract* exactly: its resolution rules decide starts, only its walk table is walked, every route carries stored edges with a `direction` per hop and edge evidence. A co-publisher is never an impact. Never present an ADR as governing a service.
15. Verification commands never pipe a tested command into `head`/`tail` without capturing its exit status (`claude.md:222`). Save the full log, then print the excerpt.
16. Gotcha scopes are matched with `scopeMatches` from `scripts/gotcha-registry.js`, never a glob library.
17. The graph reads only tracked files (`git ls-files`, `regression/helpers/workspaces.ts:47-50`); the docs generator's ADR selector reads disk (`scripts/lib/adr-files.js:10-23`). Stage every new input file before a live `kg` check, or the two will disagree.

## Task and review state

| Work | State | Evidence |
|---|---|---|
| Scope and decisions D1–D7 | Done | Maintainer answers in the Claude Duet planning thread, 2026-12-10 16:19–16:29 PT |
| Spec + plan drafted | Done | This branch's first commit |
| Step 5b self-audit | Done at `c6caa6ee` (after round 4): 29 findings (S5-1..S5-29), all accepted | Fresh-context subagent against `ee0840f4`, run on the maintainer's request 2026-12-10 PT; key claims re-checked by hand |
| Codex planning review round 1 | Done: 13 findings (R1-1..R1-13), all accepted | Reviewed `d04f0ef0`; findings relayed by the maintainer 2026-12-10 16:42 PT. Each was re-checked against `ee0840f4` before fixing; mapping in the spec's *Planning review* table |
| Round-1 fixes | Done | Spec and plan revision 2, the commit after `d04f0ef0` |
| Codex planning review round 2 | Done: R1-6/8/10/12 partial; 5 findings (R2-1..R2-5), all accepted | Reviewed `c0d8b3aa`; relayed 2026-12-10 16:53 PT; re-checked against `ee0840f4` |
| Round-2 fixes | Done | Revision 3, the commit after `c0d8b3aa` |
| Codex planning review round 3 | Done: all R1/R2 confirmed; 2 findings (R3-1, R3-2), both accepted | Reviewed `fa91f06c`; relayed 2026-12-10 18:48 PT |
| Round-3 fixes | Done | Revision 4, the commit after `fa91f06c` |
| Codex planning review round 4 | Done: R3-2 fixed, R3-1 partial; 2 findings (R4-1, R4-2), both accepted | Reviewed `98c501df`; relayed 2026-12-10 18:53 PT |
| Round-4 fixes | Done | Revision 5, the commit after `98c501df` |
| Self-audit fixes | Done | Revision 6, the commit after `c6caa6ee`; B1 rewritten as one contract; plan reordered (sidecars in the graph, Task 7, before `kg impact`, Task 8) |
| Maintainer decisions D8, D9 | Done: both kept | The maintainer sent the round-5 prompt that stated them as decided, 2026-12-10 PT |
| Codex planning review round 5 | Done: R4-1/R4-2, S5-1, S5-3 confirmed; 8 findings (R5-1..R5-8), all accepted | Reviewed `3b7ca706`; relayed 2026-12-10 19:26 PT; re-checked against `ee0840f4` |
| Round-5 fixes | Done | Revision 7, the commit after `3b7ca706` |
| Codex planning review round 6 | Done: R5-1..R5-8 confirmed; 5 findings (R6-1..R6-5), all accepted | Reviewed `a030d1a4`; relayed 2026-12-10 19:37 PT; re-checked against `ee0840f4` |
| Round-6 fixes | Done | Revision 8, the commit after `a030d1a4` |
| Codex planning review round 7 | Done: R6-1..R6-5 confirmed, no new findings | Reviewed `47cfec2f`; relayed 2026-12-10 19:55 PT |
| Maintainer approval to execute | Done | 2026-12-10 19:55 PT: implement, stop after adversarial review and PR creation |
| Task 1: baseline and preconditions | Done | See *Execution ledger* → Task 1 |
| Tasks 2–3: H1 operational errors, H2 stable CLI tests | Done | Ledger below |
| Task 4: H3 tracked doc routes, H5 plain-JS helpers | Done | Ledger below |
| Task 5 (H4, H6) | Done | — |
| Task 6 (describes and nav contracts) | Done | — |
| Task 7 (B3 sidecars in the graph) | Done | — |
| Task 8 (B1 `kg impact`) | Done | — |
| Task 9 (B6 `kg adrs`, B4 stale pages) | Done | — |
| Task 10 (B5 ADR navigation from metadata) | Done | — |
| Task 11 (B2 agent wiring) | Done | — |
| Task 12 (guides, concept page, ADR-109 finish) | Done | — |
| Task 13 (module and test notes, IDEAS) | Done | — |
| Task 14 (SDLC quality gates) | Done | `e81d166` review fixes |
| Task 15 (final verification) | Done | `e81d166` |
| Task 16 (version, PR) | PR open; **merge and deploy not authorized** | — |
| Codex round 1 on PR #351 at `3e6acd7` | FAIL, 1 P1 + 3 P2; **all four fixed** in `67ef4ae` | See *Codex round 1 fixes* |

## Carry-forward

- **From #350's description (follow-ups / known issues):** the CLI 30-second timeout flake (now H2); 255 advisory
  warnings by design, including ADR-032's header/index mismatch, a missing ADR-026 relation and one endpoint identity
  conflict (`GET /requests/:id`, registry lines 427 and 462); dynamic event publications in cleanup-service and
  request-service unresolved. The pre-push hook's report-only TDD tier showed four red workspaces on the Sprint 150
  branch; their status on master is unchecked.
- **From the #350 reviews (not on GitHub; recorded in the planning thread):** hidden operational errors (H1),
  annotation volume (H4), tsx-dependent helper imports (H5), `buildDocRoutes` disk reads (H3), parenthesized
  `publishEvent` callee (H6).
- **Carried from Sprint 150's handoff, not re-verified:** CodeQL alert #680 at
  `tests/regression/sprint-149-deploy-rollback-point.test.ts:63` (IDEAS `docs/IDEAS.md:1474`); after every merge read
  `gh api 'repos/ravichavali/karmyq/code-scanning/alerts?state=open&ref=refs/heads/master'`. Human visual checks owed
  from Sprint 149 PR A. 37 known dead doc links in
  `apps/landing/tests/regression/fixtures/sprint-149-known-dead-doc-links.json`. Open low bugs BUG-112, BUG-113.
  Community-skins note: `ThemeContext.tsx` applies colour tokens without a contrast check.

## Verification references

- 2026-12-10 PT: `git fetch origin`; `origin/master` = `ee0840f4`; `gh api …/pulls?state=open` returned no open PRs.
- ADR inventory on master: highest ADR-108 (`ls docs/adr`), so ADR-109 is free as of this date.
- karmyq.org/docs read 2026-12-11 00:18 UTC showed `6813b67e`, 105 ADRs (pre-#350); after the deploy job finished it
  showed `ee0840f4`, 106 ADRs, ADR-108 listed.
- No tests were run for this planning commit: documentation only.

## Execution ledger

### Task 1 — baseline and preconditions (2026-12-11, cloud session, Node 22.23.5, npm 10.9.9)

- Base: branch head `2ffa7bcf`; `origin/master` still `ee0840f4` (fetched 2026-12-11 ~04:00 UTC); open PRs: none.
- ADR-109 free: highest tracked ADR on master and this branch is ADR-108; no open PR; no branch name claims it.
- Sprint 150 closeout written and the archive renamed `MERGED` → `SHIPPED`
  (`archive/2026-12-10-sprint-150-knowledge-graph-a-SHIPPED-v11.124.0.md`): CI/CD 48679812325, 14/14 jobs success,
  nine services healthy. CodeQL alerts API returned 403 to this session: **UNVERIFIED**.
- `npm ci` (maintainer's yes, 2026-12-11 03:57 UTC): 1,710 packages, exit 0. This session runs Node 22.23.5; the repo
  declares `engines.node >=24` (warning only, no engine-strict).
- `npm run kg -- check`: exit 0; 794 nodes, 597 edges, 255 warnings (115 BUG_AREA_UNKNOWN, 94 BUG_SEVERITY_UNKNOWN,
  41 ENDPOINT_METHOD_UNKNOWN, 2 EVENT_NAME_DYNAMIC, 1 each ADR_RELATED_TARGET_MISSING, ADR_STATUS_INDEX_MISMATCH,
  GRAPH_ID_CONFLICT). Coverage: adrs 106, bugs 115, demoStories 14, endpoints 206, events 39 (incomplete), gotchas 17,
  publicPages 168, schemas 15, services 10; 8/9 families complete.
- `npm run kg -- build`: exit 0; graph SHA-256 `207a72b7692b70bd64be28fb27f6ac057b29c371cff8d6c8214d546e0777062b`.
- ADR navigation baseline committed: `tests/fixtures/sprint-151/adr-nav-baseline.json`, extracted from `ee0840f4`'s
  `ADR_GROUPS` with the TypeScript parser (Foundation 19, Trust & Reputation 31, Community & Scale 7,
  Requests & Matching 18, Infrastructure 31; 106 slugs).
- H2 baseline: `npm test` exit 0 in 247 s (Turbo, cold cache); `regression/sprint-150-kg-cli.test.ts` passed in
  24.5 s, no timeouts. Root `@karmyq/tests` suite: 1,266 tests passed.

### Tasks 2–3 — H1 honest operational errors, H2 stable CLI tests (2026-12-11)

- **H1 throw-site inventory** (`git grep -n "throw\|new Error\|Error(" -- tests/knowledge-graph scripts/kg-build.js scripts/gotcha-registry.js scripts/generate-service-context.js scripts/lib` plus `buildDocRoutes`): 57 hits in `io.js`, `build.js`, `documents.js`, `events.js`, `gotcha-registry.js:18`, `adr-files.js:12`, and the gotcha-registry error strings. `generate-service-context.js:206` is inside a template string. `buildDocRoutes` can throw from `readdirSync` and `JSON.parse`.
- **Formatter**: new `tests/knowledge-graph/errors.js`. Output is `<CODE> <path>:<line> (<type>)`; code from a closed pattern, path only when safe and repo-relative (control characters escaped as `\xNN`), line only a positive integer, type from a closed allow-list (`yaml.*` = the `yaml` package's `ErrorCode` union plus `PARSE_FAILED`/`CONVERSION_FAILED`; `fs.*` = Node file-system codes; `json`, `typescript`, `path`, `git`, `schema`, `graph`, `input`, `loader`, `ontology` families). Anything else prints `-` or `unclassified`; a foreign error prints `KG_OPERATIONAL_ERROR -:- (unclassified)`. `error.message` is never read.
- **Producers**: `io.js` (`inputError`, Git enumeration now `KG_SOURCE_LIST_FAILED -:- (git.LS_FILES)`, `fs.<code>` on read and write failures, `writeGraph` directory checks wrapped), `build.js` (`OntologyInputError` carries path, the YAML parser's own `linePos` line and `yaml.<code>`; validation is `ontology.VALIDATION` with line `-`; registry and gotcha JSON lines come from the new text scanner `scripts/lib/json-error-line.js`, never a parser message; `buildDocRoutes` failures become `KG_DOC_ROUTES_FAILED`), `documents.js` (`inputError` line is `-` when unknown instead of a fixed `1`), `events.js`, `gotcha-registry.js` (indexed mode also returns structured `problems`; no new `require`, so the Sprint 127 hermetic allow-list is unchanged). Developer message text is unchanged where Sprint 150 tests read it.
- **Launcher**: `KG_LOADER_ERROR <requiring module>:- (loader.MODULE_NOT_FOUND|loader.REQUIRE|loader.REGISTER)`, separate from CLI failures. Launcher vocabulary pin updated in the same change.
- **Found during H1**: on failed Git enumeration the base passed Git's own stderr through (`execFileSync` inherits stderr). New `scripts/lib/tracked-files.js` captures it (also the first H5 module; `workspaces.ts` re-exports it in Task 4).
- **Order note**: the H1 tests were written alongside the producers rather than strictly before them.
- **H2**: fixture helpers moved to `tests/regression/helpers/kg-cli.ts`. Exit-class and output fixtures run `main()` in-process with injected streams and environment, each under `GITHUB_ACTIONS` unset and `true` (outputs must differ only by annotation lines). Four named subprocess tests remain (`subprocessIt`): cwd-independent build (2 runs), gotcha junction through the launcher, annotation escaping, loader failure. Each Jest timeout is `runs × 30000 + 15000` ms, a test asserts the ordering, and another fails if a CLI suite starts the launcher outside `subprocessIt`.
- **Evidence**: hardening suite 23/23; Sprint 150 CLI + hardening 43/43 in 5.9 s (Task 1: CLI suite alone 24.5 s); 250/250 across the KG, gotcha-gate and pre-commit suites. `npm test` twice: exit 0 in 132 s and 122 s (Turbo: 25 of 27 tasks cached; `@karmyq/tests` 1,291 tests in 126.8 s and 115.8 s, no timeouts). `npm run kg -- build` graph SHA-256 unchanged: `207a72b7692b70bd64be28fb27f6ac057b29c371cff8d6c8214d546e0777062b`.

### Task 4 — H3 tracked doc routes, H5 plain-JS helpers (2026-12-11)

- **H3 red, then green**: a tracked concept page links an ADR that exists on disk but is untracked, and its tracked generated JSON was rewritten with the disk routes. Before the change `kg check` showed no `PUBLIC_OUTPUT_STALE` for it (run log: 1 failed, 1 passed); after, it reports `PUBLIC_OUTPUT_STALE … /docs/concepts/linking-page`. A second test keeps the generator's default disk behavior.
- **H3**: `collectInputs` reads `git ls-files` once and passes the full list to `buildDocRoutes(rootDir, { paths })` (not `listSources`, which omits `services/*/CONTEXT.md`). With `paths`, ADRs, concepts, guides, service CONTEXT files and `services/registry.json` count only when tracked. The generator passes nothing and reads disk as before.
- **H5**: new `scripts/lib/doc-links.js` (`rewriteDocLinks`, `mapDocTarget`, `maskCode`, `GITHUB_BLOB`) and `scripts/lib/doc-routes.js` (`buildDocRoutes`, `listConceptFiles`, `GUIDE_ORDER`, `GUIDE_SLUGS`); `scripts/generate-docs.ts` re-exports `rewriteDocLinks` and `buildDocRoutes`. `tests/regression/helpers/workspaces.ts` re-exports `trackedAt` from `scripts/lib/tracked-files.js`. Callers (live search): `apps/landing/tests/regression/sprint-149-doc-links`, `sprint-149-adr-format-gate`, `sprint-149-adr-split`, `docs-generation`; `tests/regression/sprint-150-kg-sources`; 27 importers of `workspaces.ts`.
- **tsx decision**: the launcher's local `require` closure is now plain JavaScript only (tested), and `node -e "require('./tests/knowledge-graph/cli')…"` runs `check` with exit 0 and no loader. The launcher no longer registers tsx. `tsx` stays a root devDependency (the landing `generate-docs` script uses it); no dependency change. The scratch CLI fixture now copies exactly the launcher's require closure (no `.ts` files), and a test pins that equality.
- **Turbo**: `karmyq-landing#build` now hashes `scripts/lib/**`; the Sprint 122 input gate derives `generate-docs.ts`'s local require closure and requires each file to be hashed (the closure already included `scripts/lib/adr-files.js`, which was not hashed before).
- **Evidence**: hardening + Sprint 150 CLI/sources 95/95; Sprint 122 turbo gate + Sprint 127 gotcha gate 112/112; landing generator suites 213/213. Generator output into a scratch directory is byte-equal before and after H5 apart from `build.json` `generatedAt`. Graph SHA-256 after H3 and after H5: unchanged, `207a72b7…062b` (a clean checkout has no untracked docs, so tracked and disk routes agree).

### Task 5 — H4 grouped annotations, H6 parenthesized callee (2026-12-11)

- **Annotation limit source**: actions/toolkit `docs/problem-matchers.md`, "Limitations": 10 warning, 10 error and 10 notice annotations per step, 50 per job (read 2026-12-11). GitHub's own Actions limits page names no annotation limit; a GitHub community discussion (orgs/community #68471) cites the same 10-per-step, 50-per-job figures and calls them undocumented.
- **H4**: `tests/knowledge-graph/cli.js` prints every `WARNING` line first, then (only under `GITHUB_ACTIONS=true`) one annotation per code with its count and first diagnostic, most frequent first, ties by code. With more codes than `ANNOTATION_CAP` (10), it prints 9 groups and one `::warning::N more warning codes (M warnings) are in the step log` line, so a step never exceeds 10. Escaping reuses `formatAnnotation`. The in-process both-environments helper now treats `::warning::` (no location) as an annotation too, and asserts at most 10 per run.
- **H4 red, then green**: 7 H4 tests fail against the old CLI and pass now. Live `GITHUB_ACTIONS=true kg check`: exit 0, 255 `WARNING` lines, 7 grouped annotations (was 255).
- **H6**: `isRecognizedPublishCall` strips parentheses, `as`, `satisfies` and `!` from the callee and the receiver, as `calleeName` already did. Tests in the Sprint 133 gate: a recognized receiver or named import called through parentheses, nested parentheses, `!`, `as` or a parenthesized receiver resolves; parenthesized namespace, require, destructured-require and unknown-receiver forms still fail as unresolved; comma and conditional callees still fail as `value`. Red on the old recognizer (`(shared.publishEvent)(…)` was `unresolved member call`).
- **Fixture note**: a fixture with no import is parsed as a script, where `await (x)(…)` calls a function named `await`; the parenthesized fail-closed fixtures therefore omit `await`.
- **Evidence**: Sprint 133 gate 55/55; hardening + Sprint 150 CLI 55/55. Graph SHA-256 after H6: unchanged, `207a72b7…062b`. No tracked service or package source wraps a `publishEvent` callee, so no edge changes.

### Task 6 — sidecar reader and ADR navigation contract (2026-12-11)

- **Red first**: both new suites failed with `Cannot find module` before the modules existed.
- **`scripts/lib/describes.js`** (requires only `./exemption-registry` and `./json-error-line`, both dependency-free): `parseDescribes` returns `{ sidecar, problems }`; each problem is `{ code, type, line, field }` (`KG_DESCRIBES_JSON_INVALID`/`json.SYNTAX` with the line of the first syntax error, or `KG_DESCRIBES_INVALID`/`schema.DESCRIBES` naming the field), never input text. Targets must match `adr:NNN` or `concept:<slug>` (the ontology's PublicPage → ADR, Concept); whether a target names a node is the graph's check (Task 7). `review_by` must be on or after `checked` and at most 6 calendar months after it, clamped to month end in UTC (`2026-08-31` → `2027-02-28`; `2027-08-31` → `2028-02-29`). `isOverdue` is true only after `review_by`. `parseAsOf` parses `--as-of` as UTC and defaults to today in UTC.
- **`scripts/lib/adr-nav.js`**: `parseNavGroups` (array order is group order; keys lower-case kebab and unique; labels non-empty and unique; no other fields), `readAdrNav` (group on line 2, order directly after it or on line 2 when the group line is missing; order a positive integer without a leading zero), `stripAdrNavLines` (removes up to two navigation lines directly under the H1 with their line endings; CRLF and LF byte-exact; ADR-024-style `**Tags**:` and lines elsewhere untouched), `validateAdrNav` (`ADR_NAV_MISSING`, `ADR_NAV_ORDER_INVALID`, `ADR_NAV_GROUP_UNKNOWN`, `ADR_NAV_ORDER_DUPLICATE`, in path order) and `deriveAdrNavigation` (throws on any problem; groups in file order, ADRs by numeric nav order, empty groups left out).
- **Evidence**: `sprint-151-kg-describes` 32/32 and `sprint-151-adr-nav` 39/39, on fixtures only. The live ADRs gain their lines in Task 10.

### Task 7 — B3 sidecars in the graph (2026-12-11)

- **Red first**: 15 of the new graph and `--as-of` tests failed before the change (`/tmp`-logged run: 15 failed, 37 passed).
- **Sources**: `listSources` adds exactly tracked `docs/concepts/<slug>.describes.json` (`isSidecarPath`; no nested, guide, ADR or dot-file sidecars). Reads go through `readSource`'s containment; a symlinked sidecar that escapes the root is `UNSAFE_SOURCE_PATH … (path.UNSAFE)`.
- **Graph**: `scanDocuments` parses each sidecar; a malformed one is exit 1 (`KG_DESCRIBES_JSON_INVALID <path>:<line> (json.SYNTAX)` or `KG_DESCRIBES_INVALID <path>:- (schema.DESCRIBES)`, no input text). Each target that names an existing ADR or Concept node becomes `page → describes → target`, evidenced at the target's line in the sidecar. Otherwise `DESCRIBES_TARGET_UNKNOWN` (page and target named); a sidecar with no published concept page is `DESCRIBES_PAGE_MISSING`. Either marks the new `describes` coverage family incomplete. `checked` and `review_by` are PublicPage attributes; nothing in `graph.json` depends on the date.
- **CLI**: `build|check [--as-of YYYY-MM-DD]` (default: today in UTC; one flag at most; anything else exits 2 with usage). After the graph warnings it prints `Describes reviews as of <date>: <n> overdue` and one `WARNING DESCRIBES_REVIEW_OVERDUE` per page whose `review_by` is before the date. Overdue items join the grouped annotations. Never a failure.
- **Seeded sidecars** (13; owner `ravichavali`, checked 2026-12-11, review by 2027-06-11), each target cited by the explicit link already in the page (relative `.md` links and published-route links, resolved through the graph's own page → source `describes` edges; no link left unresolved; the page's own node excluded). The other 21 concept pages stay undeclared.
  - community-and-provider-two-facets.md: adr:072 (line 37)
  - community-home.md: adr:078 (line 21)
  - community-identity.md: adr:062 (line 22)
  - community-scale.md: adr:017 (line 4); adr:018 (line 4)
  - governance.md: adr:055 (line 54)
  - how-karmyq-learns.md: adr:108 (line 111)
  - inventories.md: concept:sharing-your-things-guide (line 40)
  - skill-endorsements.md: adr:100 (line 61); concept:profile-guide (line 15, 60); concept:trust-and-karma (line 59)
  - time-boxed-exemptions.md: adr:094 (line 63)
  - trust-and-karma.md: adr:043 (line 72); concept:neighborhood-service-layer (line 71); concept:skill-endorsements (line 39)
  - unified-feed.md: adr:066 (line 42); adr:067 (line 36, 42); concept:dashboard-home (line 42)
  - ux-design-principles.md: adr:079 (line 75)
  - what-is-karma.md: concept:neighborhood-service-layer (line 79); concept:trust-and-karma (line 79)
- **Landing**: `npm run generate-docs` with the sidecars staged changes no generated file because of them (only two pre-existing environment differences: `architecture.json` `dependencyGraph`, from the untracked `services/dependency-graph.md`, and ADR-022's committed CRLF content; both restored). Landing doc gates (docs-generation, sprint-149 doc-links, adr-format-gate, adr-split, build-regenerates-docs): 217/217.
- **Evidence**: describes 52/52; with adr-nav, hardening, Sprint 150 CLI/sources/graph, Sprint 133 and Sprint 122: 280/280; Sprint 127 gotcha gate 106/106. Live `kg check`: exit 0, 794 nodes, 618 edges (was 597: the 21 seeded targets), `describes: 13 records, 13 files, complete`, 0 overdue as of 2026-12-11. `build --as-of 2026-12-11` and `--as-of 2028-01-01` write identical bytes (13 overdue on the later date). Graph SHA-256 after Task 7: `e8e2cdfa…a01a1` (the 21 edges, 13 page attributes and the `describes` coverage entry).

### Task 8 — B1 `kg impact` (2026-12-11)

- **Red first**: with `tests/knowledge-graph/impact.js` absent, the new suite failed to load (`Cannot find module '../knowledge-graph/impact'`). Two of my own test expectations were then wrong and fixed: `git rm` of a staged fixture file needs `-f`, and walk routes sort by their first hop's `from` (`service:a-service` before `service:c-service`), as the spec's signature rule says.
- **Code**: `tests/knowledge-graph/impact.js` holds the walk table (`WALKS`), the edge-evidence start table (`EDGE_STARTS`) and the node-evidence start types, each one constant. `impactOf(graph, targets, { tracked, sources })` is pure; `renderImpact` is the text form. `cli.js` routes `impact [--json] [--stdin [-z]] [--] <target>...`: targets are validated before any build (exit 2 with usage and the reason, control characters escaped), one `collectInputs` + `buildGraph` per run, no writes. `collectInputs` now also returns `tracked` (the one `git ls-files` list it already reads), so impact needs no second listing. A stdin read failure is `KG_IMPACT_STDIN_FAILED -:- (fs.<code>)`, exit 1.
- **Choices inside the contract** (not behavior, safety or scope changes):
  - A trailing-`/` directory becomes one target per tracked file beneath it; with none tracked it stays one untracked target (owner and scope only).
  - `--stdin` and positional targets together, `-z` without `--stdin`, a repeated or unknown option: exit 2. `--` ends options, so a path may start with `-`.
  - `governs`, `realized-by` and `demonstrates` have no row in the edge-evidence table, so a file evidencing one starts nothing (none is produced today).
  - A gotcha's `.md` resolves to its paired gotcha as `node-evidence`, with the paired JSON's node evidence.
  - A file under `packages/shared/events/` gets the event-definition note and resolves no Event. The spec's example calls `packages/shared/events/publisher.ts` "not a graph source", but `isEventSource` lists `packages/shared/events/*.ts`, so live it reads `graph source, no evidence here` plus the note. The rule (outside `listSources` = not a graph source) is unchanged; only that example is off.
- **Tests** (`sprint-151-kg-impact.test.ts`, 58): every exit-table row (prefix alone, absolute, `C:\`, `..` escape, NUL, empty, no targets; missing node exit 0 `no such node`; untracked exit 0); stdin newline vs `-z` (a tracked fixture path containing a newline); the walk table on a synthetic graph with every `EDGE_TYPES` entry (the observed (start type, hop sequence) set equals the table exactly; co-publisher, dependency and governs never walked); the edge-evidence start table per edge type, both `describes` cases; fixture-repo resolution (subscriber not co-publisher by `service:` and by file; `event:` lists both publishers; event definition note; superseded ADR start; page source starts at its concept without walking its sidecar; sidecar starts at the page; BUGS.md and `bug:` fill `fixingPrs` with the `fixed-by` evidence; whole-segment owner; gotcha scope and `.md` pairing; unrelated nodes absent; resolved nodes in their groups; directory expansion; untracked owner-only); deleted declared ADR lists `DESCRIBES_TARGET_UNKNOWN` in coverage; duplicate ADR number makes `adrs` an incomplete family; output (stored hop edges, replay ends at the node, route sort, twelve groups in order, counts first, `adr:002 ← describes ← page:…`, identical `--json` bytes, one build per run, no repository writes; H1 exit 1 without the error message).
- **Evidence**: impact 58/58; with hardening, describes, adr-nav, Sprint 150 CLI/sources/graph, Sprint 133 and Sprint 127 gate: 438/438 (the H5 closure test includes `impact.js`, added to `TOOL_MODULES`). `tests` type-check: 67 errors before and after, none in the changed files.
- **Live smoke** (all exit 0, about 1.4 s each):
  - `services/request-service/src/routes/dibs.ts`: 31 nodes (services 5, events 21, schemas 3, gotchas 2). Resolved: four `dibs_*` events (direct, not starts), `gotcha:dotenv-config-must-pass-quiet` (scope), `service:request-service` (edge-evidence, owner). `service:notification-service` via `service:request-service → publishes → event:dibs_expired ← subscribes ← service:notification-service`. `service:cleanup-service` is not listed at all.
  - `docs/adr/ADR-008-three-column-dashboard.md`: 4 nodes. `adr:008` (edge-evidence, node-evidence; start); `adr:005` via `adr:008 ← supersedes ← adr:005` and `adr:008 → related-to → adr:005`; its page (direct); `gotcha:license-gate-flags-claim-phrases-in-any-tracked-file` (scope).
  - `infrastructure/postgres/migrations/20261003-inventory-schema.sql`: 4 nodes. `schema:inventory` (node-evidence, start), then `service:request-service` via `schema:inventory ← owns ← service:request-service`; two migration gotchas by scope.
  - `infrastructure/postgres/migrations/20261106-matches-offer-id-index.sql`: coverage `graph source, no evidence here`; no services, schemas or events. The plan expected it empty, but the contract's scope rule applies to every path, so the two gotchas scoped to the migrations directory are listed (`database-roles-bypass-rls-so-rls-is-not-an-isolation-proof`, `migration-appliers-disagree-on-transaction-wrapping`).
  - `service:request-service`: 29 nodes: services 5, events 21, schemas 3, everything else 0 (Codex measured 259 nodes and nine services with unrestricted traversal).
  - Also: `path:docs/concepts/` resolves directly with no walk; `docs/gotchas/` expands to 34 targets; `adr:` alone exits 2.

### Task 9 — B6 `kg adrs` and B4 stale-page warning (2026-12-11)

- **Red first**: B6 with `tests/knowledge-graph/adrs.js` absent (`Cannot find module './adrs'`); B4 against the old `scripts/feedback-loop.js` (21 failed, 52 passed).
- **B6** (`tests/knowledge-graph/adrs.js`, `kg adrs [--json]`): reads tracked `docs/adr/ADR-*.md` filenames through `listAdrFiles` with the tracked list, no graph build. Every tracked number is occupied; gaps run from 1 to the highest; duplicates list each file; an `ADR-*.md` with no number is listed separately; the caveat says open branches are not visible and the maintainer allocates. A failed `git ls-files` is `KG_SOURCE_LIST_FAILED -:- (git.LS_FILES)`, exit 1. **Live**: `ADR numbers in use: 106 (001–024, 027–108)`, `Highest: 108`, `Gaps: 025, 026`, `Duplicates: none` (B-A9: 108 before ADR-109).
- **B4** (`scripts/feedback-loop.js`): `getStagedChanges` reads `git diff --cached --name-status -z` (every status, deletions included; `-z`, so a path Git would quote arrives as is); `getChangedFiles` keeps dropping deletions for the CONTEXT checks. `readSidecars` reads the tracked sidecars with the dependency-free reader (no graph build); a malformed one is a warning naming code, line or field, never its text. `detectStaleDescribedPages(changed, deleted, sidecars)` maps `docs/adr/ADR-NNN-*.md` to `adr:NNN` and `docs/{concepts,guides}/<slug>.md` to `concept:<slug>`, and lists each page declaring a changed or deleted target. `main(argv, injectables)` takes `[--as-of YYYY-MM-DD]` (exit 2 with usage otherwise), runs the stale section only when something is staged, and prints `📅 Describes reviews as of <date>: <n> overdue` and each overdue page on every run, last, so the hook's `tail -15` keeps it. The hook calls it with no arguments, so it never sees exit 2.
- **Tests**: B6 in `sprint-151-kg-impact.test.ts` (tracked filenames only; a shared number occupied, never a gap; render; empty set; CLI on a fixture whose graph drops the duplicate, plus an untracked ADR-009 not counted; exit 2 and exit 1). B4 in `sprint-151-kg-describes.test.ts` (node-ID mapping; tracked sidecars only; supplied non-empty change set; staged deletion warns for the declaring page; malformed sidecar a warning without its text; review boundary 06-01 vs 06-02; `main` with nothing staged prints the date and the overdue page, default today UTC; CONTEXT checks still drop deletions; usage exit 2; two real CLI runs in a committed fixture repository, one with nothing staged and one with a staged `git rm`).
- **Evidence**: impact 66/66, describes 73/73; with hardening, adr-nav, Sprint 150 CLI/sources/graph, Sprint 133, Sprint 127 gate, Sprint 123 hooks, feedback-loop skip detection and Sprint 149 readability: 530/530. `adrs.js` added to `TOOL_MODULES` (H5 closure test green). Live `npm run feedback:check`: `No staged changes detected` then `Describes reviews as of 2026-12-11: 0 overdue`; with `--as-of 2027-06-12`, all 13 seeded pages overdue.

### Task 10 — B5 ADR navigation from metadata (2026-12-11)

- **ADR-109 free**: absent from `origin/master` (`ee0840f4`), from all 10 remote branches and from open PRs (none open). First draft `docs/adr/ADR-109-knowledge-graph-impact-and-page-freshness.md` (finished in Task 12), indexed in `docs/adr/README.md` (the doc/context drift gate requires it). `docs/adr/nav-groups.json`: keys `foundation`, `trust-reputation`, `community-scale`, `requests-matching`, `infrastructure`, with the exact `ee0840f4` labels. Both staged before any live `kg` run.
- **Red first**: 18 of 60 failed (`deriveAdrGroups` and `buildAdrPage` absent; all 106 generated ADR pages differed from `ee0840f4` because they published the two lines; fixture ADR pages stale; no navigation validation).
- **Lines**: added mechanically from `ADR_GROUPS` positions (position × 10; ADR-109 order 5 in Infrastructure): every ADR diff is exactly +2 lines under the H1. ADR-024's `**Tags**:` line is untouched.
- **Generator** (`scripts/generate-docs.ts`): `buildAdrPage(raw, file)` strips the lines first, then title, status, description, link rewrite and `splitAdr` (same key order as before); `deriveAdrGroups()` reads `nav-groups.json` and every ADR and replaces `ADR_GROUPS`; invalid navigation stops generation naming the first problem.
- **Graph**: `listSources` gains `docs/adr/nav-groups.json`; ADR freshness compares against `stripAdrNavLines(source)`; navigation is validated once the groups file or any line exists (input errors `KG_ADR_NAV_GROUPS_MISSING` (input.MISSING), `KG_ADR_NAV_GROUPS_INVALID` (json.SYNTAX or schema.ADR_NAV), `KG_ADR_NAV_MISSING`, `KG_ADR_NAV_GROUP_UNKNOWN`, `KG_ADR_NAV_ORDER_INVALID`, `KG_ADR_NAV_ORDER_DUPLICATE` (schema.ADR_NAV)); a tree with neither, like the older fixtures, has nothing to check. `scripts/lib/adr-nav.js` added to `TOOL_MODULES`.
- **Byte-equality baseline**: `tests/fixtures/sprint-151/adr-json-baseline.json` holds the SHA-256 of each `concepts/adr-*.json` that `ee0840f4`'s own generator wrote in a clean worktree of that commit (106 files). The test regenerates into a scratch directory and requires all 106 to match except ADR-108 (amended in Task 12), ADR-107 asserted by name. The committed `adr-022` JSON differs from a fresh run at `ee0840f4` too (generated from a CRLF checkout), so it is left as committed.
- **Regenerated output committed**: `concepts.json`, `nav.json` (ADR-109 first under Infrastructure) and the new `adr-109` page (force-added: the directory is gitignored, as in #350). `architecture.json`, `build.json` and `adr-022` restored (environment-only differences). Every other committed ADR page is unchanged.
- **Tests**: `sprint-151-adr-nav.test.ts` 60/60 (live menu equals baseline plus ADR-109 first, above ADR-108; teeth: Foundation is not in number order; every ADR in exactly one group; lines on 2–3 of every ADR; ADR-024 Tags on its page; byte-equality; no field of any ADR page contains `Nav group` or `Nav order`; synthetic unconverted ADR keeps `meta: null`; graph freshness, stale output, evidence line, pre-B5 tree accepted, seven exit-1 cases in the H1 grammar). `sprint-150-kg-graph` live ADR-032 status evidence updated from line 3 to line 5 (the intended shift). Wide run (Sprint 151, Sprint 150 KG, 133, 127, 123, 122, feedback-loop, Sprint 149 units, doc/context drift gate): 800/800. Landing suites (including the ADR format gate on all 107 records): 282/282.
- **Graph**: live `kg check` exit 0, 255 warnings (unchanged), no `PUBLIC_OUTPUT_*` or `ADR_NAV` findings. SHA-256 `5e71a944ff478197943840a56a3180bfc4bf0f5666f0bae55d22a371d98a6730` (was `e8e2cdfa…a01a1`). Difference, checked field by field against a build of the previous commit: 2 new nodes (`adr:109`, its page), 4 new edges (`adr:109` related-to 104, 107, 108; page describes `adr:109`), 181 evidence entries moved down exactly two lines within ADR files, `adrs` and `publicPages` coverage +1 file each; diagnostics identical; nothing else.

### Task 11 — B2 agent wiring (2026-12-11)

- `claude.md` Session Bootstrap step 5 and `AGENTS.md` (new step 5, pointing at the same section): after local context, **one** `npm run kg -- impact <path>...` for the paths you will touch; advisory; governing ADRs stay the agent's judgment.
- `.claude/agents/process-reviewer.md` step 3: one branch-wide run of `git diff -z --name-only origin/master...HEAD | npm run kg -- impact --stdin -z`; check CONTEXT files, linked ADRs, reported public pages and any `DESCRIBES_TARGET_UNKNOWN` page; the branch-wide stale-page check, since `feedback:check` sees only staged files; no `governs` producer, so governing ADRs stay the reviewer's judgment.
- D5: `git diff --quiet origin/master -- scripts/service-context-hook.js` exit 0 (hook unchanged).
- **Dry run on this branch** (HEAD `6e81c60`): exit 0; 160 changed paths, `Impact: 160 targets, 253 nodes` (adrs 107, publicPages 120, concepts 17, gotchas 8, schemas 1); 35 targets `not a graph source`. The drift gate's playbook scan (no direct-to-master push recipe) still passes.

### Task 12 — guides, concept page, ADR-109 finish (2026-12-11)

- `docs/guides/testing-guide.md`: exit-2 row covers `impact`, `adrs` and one `--as-of`; the H1 one-line failure format; new subsections for `kg impact`, `kg adrs`, `describes:` sidecars (six-month rule, `--as-of`, overdue from the day after `review_by`, the `feedback:check` warning) and the ADR menu lines. Readability findings 33 before and after.
- `docs/concepts/how-karmyq-learns.md` and its sidecar: three plain paragraphs on impact, page owners and review dates, and what the graph still does not guess; sidecar now `adr:108`, `adr:109`, checked 2026-12-11, review by 2027-06-11.
- ADR-109: "Inferring impact from names or shared events" alternative and References (spec, plan, guide, baseline fixture). ADR-108 decision 8: one pointer sentence to ADR-109, nothing else.
- Regenerated from source; only `adr-108`, `adr-109` and `how-karmyq-learns` JSON changed (staged with `git add -f`); `architecture.json`, `build.json` and `adr-022` restored as environment-only differences. The adr-nav suite's named exception (ADR-108) holds.
- Checks: 27 suites, 800/800; landing 11 suites, 282/282; `kg check` exit 0, 255 warnings, 0 overdue; `kg build` SHA-256 `8faa1787d884608f83d867bada9a11ed4de30cc46055f479ff748b56a3ef8296`. `feedback:check` exit 0 and warns that `how-karmyq-learns` describes the two changed ADRs; the page was reread and updated in this task.

### Task 13 — module and test notes, IDEAS (2026-12-11)

- `scripts/claude.md`: `impact`, `adrs`, `--as-of`; the H1 failure line; `scripts/lib/` helper ownership; `deriveAdrGroups` and `buildAdrPage`; `feedback:check` sees only the staged diff, branch-wide stale pages come from `process-reviewer`.
- `tests/claude.md`: `errors.js`, `impact.js`, `adrs.js`, `cli.js` ownership; `TOOL_MODULES`; the four Sprint 151 suites; fixture sidecars and `nav-groups.json`; the ADR JSON baseline fixture.
- `docs/IDEAS.md`: dated 2026-12-11 notes on the KG sequence item and the Sprint B section; new 2026-12-11 entry closing H1–H6 on this branch and listing what is deferred (landing sidecars, `governs`/`realized-by`/`demonstrates` producers, MCP, ADR-032 amendment, dynamic publications, agent-framework audit). Review, PR merge and deployment remain pending.

### Task 14 — SDLC quality gates (2026-12-11)

- **Testing:** `npm test` at clean `e81d166` (status empty before and after): exit 0, Turbo 27/27 tasks, 5m41s; `@karmyq/tests` 177 unit and 1513 regression, landing and tests forced (`cache bypass`), landing build a cache miss, 25 workspace test tasks replayed from cache (inputs unchanged on this branch). Limitation: run in a cloud container with a local `redis-server` started first. Without Redis the first attempt (at `671482b`) finished every unit suite (177 passed) but Jest never exited, because a reputation-service unit import keeps an ioredis client retrying; that run was stopped and is not evidence.
- **Code review and security review:** the `/code-review`, `/simplify` and `/security-review` skills fork into this session's start folder, which is not the repository, so they could not run here. The review was done directly on the branch diff, with the plan's attention areas: H1 disclosure (`errors.js` formatter, every producer), target normalization (absolute, `..`, NUL, empty, prefix-only), `--stdin`/`-z` splitting, sidecar paths and parsing, annotation escaping. Two findings, fixed with failing-first tests in `e81d166`:
  1. An unknown `describes:` key name was printed by `feedback:check` as the field: input text (D7), and a key holding a newline could forge a line. Now named only when it looks like a field name (`[a-z][a-z0-9_]{0,31}`), otherwise `unknown-key`.
  2. `feedback:check`'s describes report printed tracked sidecar and changed-file paths raw; a path with a newline could forge a report line. Now escaped like the graph's `oneLine`.
- **Simplify:** the graph modules' four copies of the control-character escape (`errors.js`, `impact.js`, `adrs.js`, `cli.js`) are one exported `oneLine` in `errors.js`; `feedback-loop.js` keeps its own because `scripts/` does not require `tests/`. Graph suites 327/327 after.
- **Step 5b self-audit:** every plan task's verification is recorded above. Justified, not changed: the sprint-149 ADR format gate reads ADR source with the two navigation lines, which it already accepts; the published page strips them, and `sprint-151-adr-nav` checks the page.

### Task 15 — final verification (2026-12-11)

- Type checks at `e81d166`: `npm exec --workspace=karmyq-landing -- tsc --noEmit` exit 0; `scripts/generate-docs.ts` with `tsc --noEmit` exit 0; `tests/tsconfig.json` has 67 errors, all in `e2e/` files this branch does not touch (none in a changed file). The root has no `type-check` script. `node --check` passes for every changed JavaScript module.
- `bash scripts/pre-commit-check.sh` at `e81d166`: exit 0, silent, tree clean after (no generated-doc churn).
- process-reviewer checklist on the full branch diff: one `kg impact --stdin -z` run, exit 0, 170 targets, 253 nodes (all 107 ADRs through their new lines; 17 concepts; 120 public pages; 8 gotchas by scope; `schema:federation` through ADR-093). Only `how-karmyq-learns` declares a changed ADR (108, 109) and was updated in Task 12; no `DESCRIBES_TARGET_UNKNOWN`. No `services/*/src` file changed, so no service CONTEXT applies. Same-HEAD evidence as above. Result: PASS, ready to open the PR.

### Task 16 — version and PR (2026-12-11)

- `origin/master` still `ee0840f4` (v11.124.0), so 11.125.0: `package.json` line 3 and `package-lock.json` lines 3 and 9 only.
- PR opened against `master`; no merge, no deploy, no review comments. Next: Codex's independent review of the PR head.

### Codex round 1 fixes (2026-12-11)

Ravi pasted Codex's round-1 review of `3e6acd7` (FAIL). Each finding was checked at that commit and holds; each fix has a failing test first (11 red before the code change). Fixed in `67ef4ae`:

1. **P1, walk proof in text output.** `renderWalk` (`tests/knowledge-graph/impact.js`) printed hops without the stored edge evidence that the JSON route holds; B1, ADR-109 and the testing guide promise evidence on every route. Each hop is now followed by its edge's `path:line` list. Test: every walk route in a fixture result appears in the text output line for line, with its proof.
2. **P2, ordinary unknown sidecar keys.** `e81d166` still named an unknown key that looked like a field (`secret_token`). `parseDescribes` now reports every unknown key as `unknown-key`; known keys are still named, because their names come from `KEYS`. Tests: an ordinary and an unusual key, through the reader and the `feedback:check` report.
3. **P2, exit-2 echo.** `TargetError` messages carried the raw target. They are now a fixed reason with the target's 1-based position (`kg impact: target 2: absolute path`). Tests: `../`, absolute, a Windows drive, an empty normalized path, a bare prefix, and a NUL from stdin; none echoes the target.
4. **P2, Windows fixtures.** `regression/helpers/kg-cli.ts` exports `NEWLINE_FILE_NAMES` (false on Windows) and `FILE_SYMLINKS` (a one-time probe), and `itWhen(supported)`. The newline-name fixture file and its `--stdin -z` test, and the two file-symlink containment tests, run only where the host allows them and are skipped by name elsewhere; Linux CI runs all of them. The output-directory link is now a `'junction'`, which needs no privilege on Windows. With both flags forced false locally: 179 passed, 3 skipped, 0 failed. Not run on a real Windows host.

Docs: the testing guide says text routes carry evidence and exit-2 reasons give the position, not the text; `tests/claude.md` names the helpers.

Evidence at `67ef4ae`: focused graph suites (`sprint-151-*`, `sprint-150-kg-*`) 335/335. `bash scripts/pre-commit-check.sh`: the first run's `npm test` passed but regenerated three landing files (`architecture.json`, `build.json`, `adr-022`), so it failed as designed; those were restored from the script's pre-test index tree and the one permitted retry exited 0, tree clean. `npm test` again at clean `67ef4ae`: exit 0, Turbo 27/27, 177 unit, 1521 regression (was 1513; 8 new tests), landing 282; local `redis-server` running. The commit after it changes only this handoff.

Process-reviewer rows after the fixes: coverage PASS (text proof, ordinary-key and echo cases added; Windows handling explicit); docs accuracy PASS (text output now matches B1, ADR-109 and the guide); same-HEAD evidence PASS locally at `67ef4ae`, CI pending at the pushed head; gates, ledger and handoff PASS once Codex confirms round 2.

### Codex round 2 (2026-12-11)

Ravi pasted Codex's round 2 of `be90aed`: all four round-1 fixes confirmed (text routes carry proof; `unknown-key`; fixed target reasons; Windows 239 passed, 3 named skips; Linux CI 1,521 regression with no skips). One new P2: this handoff's heading and Quick Start still said execution was next from Task 1, against the *Next unchecked task* line. Verified at `be90aed` (lines 1, 39, 50) and fixed in the next commit, which changes only this file: heading, a current-state line, the editor and reviewer rows, Quick Start steps 3–4, the two Sprint 150 lines under *Blockers and decisions* (now past tense), and this section. Process-reviewer rows: coverage, docs accuracy and same-HEAD evidence PASS in round 2; four gates, ledger and handoff PASS once Codex confirms this fix.

