# Sprint 150 planning adversarial review

**Date:** 2026-12-08
**Current status:** Approved for Kimi execution by the maintainer, including final N1/N2 clarifications. Earlier pending-approval statements below describe historical review snapshots and are superseded by the finalization entry.
**Reviewer:** fresh-context Codex, read-only; planner remains sole editor of planning artifacts
**Snapshot:** planning draft committed as `c2fad059` (the two reviewed contract gaps are unchanged in that snapshot)
**Scope:** spec/plan versus actual source and IDEAS inputs; no product implementation or runtime test claim

## Findings and verification

### R1 — Endpoint identity without a method

> Endpoint identity requires a method that many sources omit.

**CONFIRMED.** `services/registry.json:20` begins bare string endpoint declarations. The reviewed spec's ID rule required a METHOD, without defining an absent method. A source inventory read confirmed both bare paths and method-prefixed strings coexist with objects.

**Correction:** unknown methods use `UNKNOWN` in endpoint IDs and `method:null`, retain the raw declaration and produce `ENDPOINT_METHOD_UNKNOWN`. Explicit methods remain separate nodes. Task 4 pins a three-declaration fixture for one path: bare, GET and POST. The source is not rewritten to fit the graph.

**Symptom proof:** planning-contract inspection verifies the spec and owning task now state the same exact identity/attribute/diagnostic rule. The actual fixture must run red/green during Kimi execution; no implementation exists yet.

### R2 — Reused gotcha loader bypasses safe discovery/reads

> The reused gotcha loader bypasses the proposed inventory and safe-read boundary.

**CONFIRMED.** `scripts/gotcha-registry.js:21` enumerates directory JSON files; `:32` and `:45` read JSON/Markdown directly, and `:34` includes parse exception text. The old plan's safe `readSource` alone did not mediate those reads.

**Correction:** extend existing loader compatibly with an optional indexed inventory/safe-reader mode, retaining default caller behavior. Graph mode reads only indexed sidecars through the safe reader, sanitizes JSON syntax diagnostics and propagates unsafe/read failures as exit 1. Preflight fixed directories/files before reused registry/gotcha/docs-route readers run. Add directory/JSON/Markdown symlink escape and malformed JSON cases through collection and actual CLI. The registry loader also receives a safe-reader callback.

**Symptom proof:** planning-contract inspection verifies File Map, Interfaces, Task 2 and spec source contract agree. Boundary tests remain implementation obligations, not asserted passes.

## Planner self-audit

- Read cited source locations before drafting. Corrected the blocking event-gate citation to its violations function, kept lifecycle/test-tier caveats explicit, and rechecked the six index input identities against current headers/index.
- Made Kimi's stopping order explicit: implementation/docs → final checks and PR draft → one clean tested pre-PR checkpoint → Codex review. Codex-only gates may be pending at transfer; Kimi never self-certifies them.
- Task 1 now names the validation module it creates before Task 5 extends it. Parser dependencies remain owned by the workspace that declares them; no dependency edits or fixture execution are planned.
- The maintainer confirmed the extended initiative sequence and authorized the next available ADR number. Current records end at 107; live open PR #348 changes only IDEAS, so ADR-108 is allocated under that authorization. Detailed design approval remains pending.

**Result:** two reviewer findings confirmed and corrected in planning contracts. No product behavior has been tested. Design approval, runtime red/green evidence, full implementation review and shipping remain separate steps.

The same fresh-context Codex reviewer re-read both corrections and reported R1/R2 closed in the planning contract,
with no material remaining gaps. Focused existing documentation gates passed 68/68 cases across two suites with
`--no-cache`; this validates current repo documentation invariants, not the unimplemented graph's behavior.

## Claude review of b32abfed — findings 1–14

The maintainer supplied Claude's read-only review in this chat. Its findings supersede the earlier review's
"no material remaining gaps" assessment. Codex verified each item before editing; only this review record, spec,
plan and handoff change. The revised design remains unapproved. Checkmarks below mean source verification and
planning disposition are complete, **not** that Kimi has implemented or tested the future behavior.

### 1 — Shared event scanner

> There would be two event scanners for the same facts.

- [x] **CONFIRMED.** `tests/regression/sprint-133-pr-q-event-routes.test.ts:46` defines its scan; `:70` consumes it,
  and `:90`–`:99` compares each registry service's event sets with source-derived sets. The old Task 3 introduced a
  separate scanner and Task 5 repeated this comparison. The old "investigate disagreement" instruction accepted
  an unnecessary second account of the same facts.
- **Fix:** extract S133's source-fact helpers/scan into `tests/knowledge-graph/events.js`, initially intact, then
  upgrade that shared implementation for AST/evidence/dedicated transport coverage. Both clients use its facts.
  Keep S133's existing validators, blocking registry comparison and negative cases. Remove the advisory graph
  registry-event comparison entirely. File Map, Interfaces, Tasks 3/5/7/10 and A4 now agree.
- **Symptom proof:** contract inspection finds one scanner and one registry comparison. Task 3 requires unchanged
  S133 fail cases plus graph-projection parity; Kimi must supply runtime proof during implementation.

### 2 — All-services README overwrite

> Regenerating the simulation README would overwrite hand-written context in other services.

- [x] **CONFIRMED.** `scripts/generate-service-context.js:342`–`:386` has no single-service mode; it iterates registry
  services and writes each non-deprecated README. `services/geocoding-service/.claude/README.md:4`–`:5` and `:27`
  contain custom application-consumer context absent from its template. Auth's latest README commit is Sprint 91
  (`git log -1 -- services/auth-service/.claude/README.md`: `df9027c1`).
- **Fix:** forbid the all-services run. Manually edit simulation's dependency sections plus reverse-consumer lists
  and derived counts in auth/community/request/reputation/messaging/social-graph READMEs. Those six exact paths
  are now in File Map. Preserve every unrelated/custom section; no new generator mode is needed.
- **Symptom proof:** Task 7 requires a seven-README scoped diff and prohibits the destructive generator invocation.
  No README was regenerated in this planning revision.

### 3 — ADR-032's unresolved status

> The ADR-032 index fix would copy a stale status into the public index.

- [x] **CONFIRMED as an unresolved-evidence conflict.** `docs/adr/ADR-032-server-driven-ui-dynamic-schemas.md:3` says
  Accepted, `:554` reports phases 1/2 deployed, and `docs/adr/README.md:91` says Implemented. `docs/IDEAS.md:1680`
  explicitly puts 032 in the group awaiting deploy evidence. This review does not independently prove deployment.
- **Fix:** correct only 007/016/019/029/042. Leave ADR-032 header and index unchanged until a verified amendment or
  explicit maintainer decision; preserve a visible advisory mismatch, without suppressing or allowlisting it.
- **Symptom proof:** spec A6, taxonomy and Tasks 4/7 now name five corrections and ADR-032 deferral. Task 4 requires
  the exact conflicting-status fixture; runtime proof remains for Kimi.

### 4 — Fictional names versus excluded subject data

> The demo-story rule contradicts itself.

- [x] **CONFIRMED.** `services/simulation-service/src/fixtures/curatedDemo/manifest.ts:501`–`:513` includes fictional
  names in keys/descriptions and a separate `subjects` array. "No people" was too broad alongside required descriptions.
- **Fix:** permit fictional persona/community names in key/kind/description. Exclude subjects, person/community
  fixture objects, emails and UUIDs. Keep static AST extraction without importing/compiling the manifest.
- **Symptom proof:** Task 4 now pins `onehop.maria` and the exact Maria/Elena description as positive cases alongside
  excluded fields and the unexecuted-sentinel case. No fixture was executed in this review.

### 5 — Disk and index source authority

> The ADR file list has two sources of truth.

- [x] **CONFIRMED.** `scripts/generate-docs.ts:215`–`:217` enumerates disk; `:17` fixes ROOT and `:227`–`:246`
  builds routes from that disk root. `tests/regression/helpers/workspaces.ts:44`–`:48` inventories indexed paths.
  "Stage inputs first" did not define what the checker does when the sets differ.
- **Fix:** retain one filename-selection rule with explicit disk/index candidate modes. Indexed paths govern graph
  facts; disk routes are publisher observations. Emit ADR_DISK_ONLY for disk-only files, ADR_INDEX_ONLY for indexed
  files missing on disk; omit missing parsed nodes/statuses and mark ADR coverage incomplete. Presence differences
  warn/exit 0; present unreadable/unsafe/malformed inputs remain fatal. Add optional root consistently to
  buildDocRoutes and its root-sensitive helpers, preserving default generator behavior.
- **Symptom proof:** Tasks 2/4 require both presence cases and a fixture root outside the checkout. No silent
  authority switch or dummy status is allowed; runtime evidence remains pending implementation.

### 6 — Ignored analysis reports in the PR File Map

> Two files in the file map can't be changed.

- [x] **CONFIRMED for PR deliverables.** `git ls-files -- services/dependency-graph.md services/impact-analysis.md`
  returns nothing; `git check-ignore -v` points to `.gitignore:142`–`:143`. The files can change locally, but should
  not have been listed as tracked PR modifications.
- **Fix:** remove them from the PR File Map; retain optional local regeneration/inspection, explicitly forbidding
  force-add. Spec and Task 7 distinguish those outputs from authored changes.
- **Symptom proof:** git inventory/ignore checks reproduced the stated tracking status; no reports were staged.

### 7 — Existing tracked-file helper

> `listSources` duplicates an existing helper.

- [x] **CONFIRMED.** `tests/regression/helpers/workspaces.ts:44`–`:48` already wraps git argv enumeration, but uses
  newline splitting and a fixed ROOT. Reimplementing that subprocess in io.js would duplicate discovery.
- **Fix:** add trackedAt(rootDir,...pathspecs), use `git ls-files -z`, preserve tracked(...pathspecs) as a delegating
  wrapper. listSources filters that one inventory. Add spaces/newlines/direct-src and explicit-root cases.
- **Symptom proof:** File Map, Interfaces and Task 2 now prescribe one subprocess implementation and backward
  compatibility. Existing caller regression evidence must be supplied when Kimi changes the helper.

### 8 — YAML warnings are not exceptions

> Unknown YAML tags pass silently.

- [x] **CONFIRMED.** Live installed yaml 2.9.1 probe: parseDocument('a: !custom x') yields `{a:'x'}`, zero errors
  and warning TAG_RESOLVE_FAILED. Duplicate-key input produces DUPLICATE_KEY. Thus "parse throws" is insufficient.
- **Fix:** inspect parseDocument errors and warnings before conversion; reject unsupported explicit tags and all
  parse warnings as input errors. Task 1 includes `!custom` and CLI exit-1 assertions.
- **Symptom proof:** the installed-parser probe reproduced both warning-only custom-tag acceptance and duplicate
  key error. Checker rejection is a future Kimi test, not a claimed implementation pass.

### 9 — Gateway ownership, unused dashboard and PostgreSQL

> The simulation dependency set is right, but the evidence isn't.

- [x] **CONFIRMED.** Default gateway is `services/simulation-service/src/config/default.json:38`, used by
  `src/index.ts:24`. nginx assigns auth/community/request/reputation/messaging/social-graph at
  `infrastructure/nginx/nginx.conf:154`, `:172`, `:178`, `:220`, `:258`, `:311`; matches/offers/providers/collectives
  also route to request-service (`:184`, `:190`, `:208`, `:214`). Full simulation search finds getDashboard only at
  `src/api-client.ts:307`; nginx has no /api/feed location. PostgreSQL is direct at `src/db-user-loader.ts:19`,
  initialized by `src/simulator.ts:21`, while registry infrastructure is empty at `services/registry.json:1198`.
- **Fix:** cite call paths together with routing owners; remove /feed/dashboard as evidence and leave that unused
  method unchanged. Add the missing postgres registry infrastructure metadata and manual README description.
- **Symptom proof:** read-only searches reproduce all three points. No service/DB calls, demo operations or code
  changes were performed. Task 7 requires source-inventory and metadata diff evidence from Kimi.

### 10 — Architecture documentation missed

> `docs/ARCHITECTURE.md` is missing from the file map.

- [x] **CONFIRMED.** `docs/ARCHITECTURE.md:152` calls karma_awarded published, and `:331`–`:337` describes an active
  reputation→notification event. These would become stale/misleading after retirement.
- **Fix:** add that exact authored document to File Map and Task 9 for focused retirement/actual transport wording.
- **Symptom proof:** all karma_awarded occurrences in the architecture source are located; editing them and
  regenerated publication checks are Kimi's future work, not performed here.

### 11 — In-process launcher

> The launcher doesn't need a child process.

- [x] **CONFIRMED; proposed simplification adopted.** Installed tsx 4.23.13 exports register() from tsx/cjs/api
  (`node_modules/tsx/dist/cjs/api/index.d.cts:20`). A live in-process registration loaded both the TS tracked-file
  helper and main-guarded docs generator; register returned an unregister function.
- **Fix:** register in root launcher, call cli.main(argv, location-derived root), set process.exitCode and release
  the loader after synchronous main. Remove subprocess/signal forwarding, retaining real CLI 0/1/2 and argv/cwd tests.
- **Symptom proof:** installed API/import probe succeeded with no generated writes. No new launcher code exists yet.

### 12 — CI warning visibility

> Advisory output in CI is effectively invisible.

- [x] **PARTIAL.** "Effectively invisible" is a usability judgment, not a measured PR result. The old plan only
  specified plain log diagnostics, while `.github/workflows/ci.yml:105` already uses ::warning annotations.
- **Fix:** adopt GitHub warning annotations in GITHUB_ACTIONS mode alongside summary output. Escape message and
  property control characters; test that a crafted diagnostic cannot inject a workflow command. Status remains 0
  for advisory findings and deterministic graph bytes are unchanged.
- **Symptom proof:** Tasks 6/8 explicitly require annotation bytes, escaping and status tests. Actual GitHub display
  will require a later authorized push/CI run; none is claimed in this local planning revision.

### 13 — Advisory versus blocking ADR status check

> The index/header check could block.

- [x] **PARTIAL; deliberate advisory choice retained.** `docs/IDEAS.md:1685`–`:1689` proposes adding a case to the
  existing blocking drift gate, but does not mandate promoting all A checks. `docs/IDEAS.md:1176` puts promotion in C.
  Finding 3 leaves a genuine status-evidence conflict, so this revision cannot first eliminate all six mismatches.
- **Fix:** explicitly keep the header/index check advisory in A, leave ADR-032 visible and revisit blocking only
  after evidence-backed amendments resolve remaining findings. No suppression/allowlist is added.
- **Symptom proof:** spec advisory contract and Task 7 now give the reason; runtime warning/exit fixtures remain
  mandatory. This policy is part of the revised draft awaiting maintainer approval.

### 14 — Review ownership and tool equivalents

> The review gates have no clear owners or equivalents.

- [x] **PARTIAL.** Code/security were assigned to Codex, but simplify lacked an owner and command equivalents were
  missing. ADR-104 (`docs/adr/ADR-104-agent-process-economy.md:130`) describes absent automatic agent/frontmatter
  routing; it does not prevent manually reading `.claude/agents/process-reviewer.md` and following its rubric.
- **Fix:** Kimi owns implementation/testing; Codex owns simplify/code/security/process judgment, manually. Task 11
  defines each gate's scope and written output; Task 12 requires explicit reading of process-reviewer's five checks
  and four-row output. Direct bash pre-commit verification replaces an assumed slash command. Kimi records review
  gates pending at the single clean tested pre-PR transfer; Codex does not co-edit product code.
- **Symptom proof:** owners, direct procedures and acceptance evidence now exist in Tasks 11/12 and spec. No review
  gate is marked as executed on unimplemented product behavior.

## Revision validation and remaining confidence

All 14 review items have source-backed dispositions above. No product/dependency/test implementation, push or PR
is authorized by this revision. The most important remaining uncertainty is implementation behavior: shared scanner
parity, path/loader boundaries, YAML rejection, ADR presence diagnostics and CI annotations still need the planned
red/green and adversarial tests. Historical deployment truth for ADR-032 remains unverified and deferred.

### Follow-up Codex adversarial pass on the revised contract

The fresh-context Codex reviewer checked the revised 1–14 dispositions read-only and identified three further
implementation traps. They are confirmed and corrected in the planning text:

- **Binding-aware extraction versus synthetic legacy fixtures.** S133's snippets use bare publishEvent/register
  or an undeclared q receiver (`tests/regression/sprint-133-pr-q-event-routes.test.ts:122`, `:164`, `:175`). Requiring
  every literal snippet unchanged while demanding bound receivers was contradictory. Task 3 now preserves the
  initial extraction baseline, then allows only binding-setup normalization while retaining each threat scenario
  and exact violation expectation. This does not permit deleting a protection.
- **Declared versus observed dedicated subscriptions.** S133 currently derives subscriptions from declarations
  at `:93`–`:96`; removing `completionQueue.process` from notification `subscriber.ts:114` can escape that check.
  Task 3 explicitly switches the single retained comparison to shared observed subscriber facts and separately
  validates declared dedicated consumer identities, including a removed-handler case with matching registry edits.
  The graph still has no independent event comparison.
- **Tests scheduled before their interfaces exist.** Earlier Tasks 1/2 demanded CLI/collectInputs outcomes before
  their Tasks 5/6 implementations. Early tasks now prove validation/reader/inventory unit boundaries only;
  collection and graph-projection parity assertions belong to Task 5, actual CLI/security/exit cases to Task 6.
  Each earlier commit must have its own implemented regression cases green, without premature scaffolding.

The reviewer found no additional material contradictions beyond those three; runtime verification still belongs
to Kimi execution after maintainer approval.

Final closure review: the same read-only Codex reviewer re-read all three corrections and reported them closed,
with no remaining contradiction in those corrections. This is planning review, not runtime proof.

### Final validation ledger for the review response

| Claim | Commit / snapshot | Command | Outcome | Cache | Limitation |
|---|---|---|---|---|---|
| Required final pre-commit, unit + regression | Parent b32abfed, staged tree 198149a8e18d4f6ce0a940d840236691a1d9e04c; committed unchanged as a187617c | bash scripts/pre-commit-check.sh | Exit 0 | Default Turbo/Jest caches enabled; quiet wrapper omits per-task cache counts | Staged-tree result is not reusable clean exact-HEAD evidence; proves no future graph behavior |
| Tested tree committed without content change | a187617c | git rev-parse HEAD^{tree}; git status --short | Tree equals tested index; clean | n/a | Validation records added afterward to handoff/this ledger only |
| Normal documentation hook retained | a187617c | git commit | Exit 0; feedback hook reported no context updates needed | n/a | Advisory feedback is not product correctness review |
| Live state reconciled | a187617c, 2026-12-08 observation | gh pr list; git log --oneline origin/master -3 | Only PR 348; master ec1942b8 | n/a | No push, CI run, PR creation or deploy for Sprint 150 |

**Changes after the tested tree:** validation-record text in this ledger and CURRENT_HANDOFF only. Design approval
remains pending; no exact-HEAD full-suite reuse is claimed for later commits or Kimi execution.

## Final Claude re-review and maintainer approval — 2026-12-08

Claude re-reviewed implementation-plan commit a187617c and records commit 3994617c, accepting/closing all 14 prior
dispositions and asking for two last clarifications. The maintainer supplied that review and explicitly approved
finalization: **"I am okay to finalize this."** Codex closes the requested clarifications below as part of that
approval; no further design approval is pending. Kimi executes, Codex reviews, and execution stops before PR creation.

### N1 — Queue classification and deliberate blocking-rule change

> S133, a blocking gate, gains a rule but has no policy for queues it can't classify.

**CONFIRMED.** The prior shared-scanner contract required observed subscribers but did not settle unknown Bull
handler classification or the internal-work/event distinction. Current queue-site inventory shows:

- Internal community evolution: constructor and unnamed add in reputation `trustEvolutionService.ts:20`, `:152`;
  constructor/unnamed handler in reputation `events/subscriber.ts:36`, `:37`. Full production service/shared search
  finds those queue-name declarations only in reputation-service. No live queue or Redis inspection was performed.
- Endorsement queue: auth `endorsementEvents.ts:10`, `:18` and social-graph `events/subscriber.ts:15`, `:16`.
  **Qualifier:** the current ENDORSEMENT_QUEUE declarations are local exported constants, not imported constants.
  The plan requires both those actual forms and a synthetic imported-constant case.
- Completion dispatcher: request `completionEvents.ts:3`, `:19`–`:24`, `:35` declares three finite fanout targets
  and a dispatcher produced/consumed in request-service. Same-service locality alone must not exclude this known event.

**Fix:** the approved spec plainly adds a blocking S133 rule for UNCLASSIFIED_QUEUE_SITE. Known event transports
take precedence. Only reviewed internalWorkQueues intent, validated against all observed producers/consumers in its
one owner service and no event role, excludes a queue from event facts. Both clients read one ontology policy and
scanner. Unknown identities/shapes, cross-service/stale/conflicting internal declarations fail S133; unrelated
non-Bull methods are excluded by bindings. Graph may render the same coverage finding as advisory while S133 blocks.

**Symptom proof:** source inventory verifies the real cases, and Task 3 now fixes the policy and required positive/
negative cases explicitly. Actual classification/failure behavior remains a Kimi red/green obligation; no product
scanner code was changed or claimed tested during finalization.

### N2 — Complete direct helper-consumer checks

> Task 2's checks leave out seven of the nine gates the helper change touches.

**CONFIRMED coverage gap; count qualifier:** the prior Task 2 explicitly named only the doc-context consumer plus
landing suites, so eight current consumers were omitted, rather than seven. The requested all-nine verification
is correct. Live tracked() call-site search finds exactly these current regression consumers:

| Gate | Actual call site |
|---|---|
| doc-context-drift-gate.test.ts | tests/regression/doc-context-drift-gate.test.ts:427 |
| sprint-123-license-consistency-gate.test.ts | tests/regression/sprint-123-license-consistency-gate.test.ts:232 |
| sprint-127-gotcha-registry-gate.test.ts | tests/regression/sprint-127-gotcha-registry-gate.test.ts:45 |
| sprint-131-dotenv-quiet.test.ts | tests/regression/sprint-131-dotenv-quiet.test.ts:61 |
| sprint-131-rate-limit-trust-proxy.test.ts | tests/regression/sprint-131-rate-limit-trust-proxy.test.ts:42 |
| sprint-131-workspace-declarations.test.ts | tests/regression/sprint-131-workspace-declarations.test.ts:109 |
| sprint-133-pr-q-event-routes.test.ts | tests/regression/sprint-133-pr-q-event-routes.test.ts:20 |
| sprint-134-pr-k-claim-gate.test.ts | tests/regression/sprint-134-pr-k-claim-gate.test.ts:92 |
| sprint-136-test-stack-crons-gate.test.ts | tests/regression/sprint-136-test-stack-crons-gate.test.ts:171 |

**Fix:** Task 2 includes an exact direct --runTestsByPath command for all nine plus its new source suite, retains
landing checks, and requires consumer rediscovery/identity verification before committing the helper change.
The eventual Task 12 full suite remains required; it no longer substitutes for these immediate checks.

**Symptom proof:** the complete current caller list was searched/read before being copied into the plan. The
helper itself remains unchanged; Kimi must run the direct cases after its future edit, with no Turbo cache.

### Approval and next owner

Design/spec/plan are finalized and approved, including the explicit new S133 blocking policy above. ADR-108 and
the extended sequence remain confirmed. No product implementation, dependency work, live data/role changes, push,
PR creation, merge or deploy occurred. Next owner is Kimi on the existing branch, starting Task 1 with git status -sb;
Codex performs the later adversarial pre-PR review. ADR-032's historical deployment remains unverified and deferred.

### Approved-finalization verification

`bash scripts/pre-commit-check.sh` exited **0** at parent `3994617c`, with the four finalization files staged;
required unit + regression suites passed. Default Turbo/Jest caches were enabled; the quiet wrapper gives no
per-task cache counts. Tested staged tree `2f856274a14c44a0053d366c2c2166f23c894373` is exactly the committed tree of
**`08bec491`**. Its normal pre-commit feedback hook passed; git status was clean afterward. This tests the current
repository invariants with finalized planning text, not the future scanner/classification/helper implementation.

Subsequent changes only record this evidence and execution ownership in this ledger/handoff. Staged-tree evidence
is not claimed as reusable clean exact-HEAD evidence for record commits or future product work. Final live PR/log
check still showed only #348 and master `ec1942b8`. No push, PR creation or deployment.
