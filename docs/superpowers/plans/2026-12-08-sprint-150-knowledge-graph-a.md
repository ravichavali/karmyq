# Knowledge graph Sprint A Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:executing-plans` task by task. **Maintainer override:** Kimi executes; Codex plans and reviews. Do not substitute Claude/sonnet implementers or let Codex implement product code. Steps use checkboxes. Execution ends **before PR creation**, with a clean committed branch ready for Codex adversarial review.

**Status:** Approved for Kimi execution by the maintainer on 2026-12-08, including final N1/N2 clarifications. Sequence and ADR-108 allocation remain confirmed. Codex reviews; execution stops before PR creation.

**Goal:** Generate an evidence-backed local repo graph and advisory drift report, reconcile the three proposal defects, and leave a verifiable foundation for knowledge graph B/C.

**Architecture:** A root Node launcher registers its declared tsx in-process and calls the CLI in the existing tests workspace, which declares TypeScript/YAML. Extract S133's existing scanner for both gate and graph, and extend the existing tracked-file helper; import-safe readers feed deterministic facts without executing scanned application/fixture code.

**Tech Stack:** Canonical stack in `CLAUDE.md` → System Architecture; installed Node, root-declared tsx, test-workspace-declared TypeScript/yaml. No dependency changes.

**Spec:** `docs/superpowers/specs/2026-12-08-sprint-150-knowledge-graph-a-design.md` — read it in full before this plan.

**Branch/base:** Reuse `agent/codex/sprint-150-knowledge-graph-a`, cut from local records tip `f38ff283`, based on origin/master `ec1942b8` on 2026-12-08. Preserve `b40c8f3e` and `f38ff283`. No new worktree or branch reset.

**Deployment:** `no-deploy` for this execution handoff. A later maintainer-authorized ship phase creates the PR, allocates the merge slot/release version, and deploys. This tag does not make the product non-deployable; it sets the current authorization boundary.

## File Map

### New files to create

| File | Responsibility |
|---|---|
| `docs/ontology.yaml` | Versioned types, edge endpoints, vocabularies and reviewed internal-work-queue intent; no executable configuration |
| `scripts/kg-build.js` | In-process tsx registration, argv-to-main call and process.exitCode |
| `scripts/lib/adr-files.js` | One filename rule with explicit disk/index modes, shared by generator, graph and gates |
| `tests/knowledge-graph/io.js` | Filtering of existing tracked-file helper, safe reads, evidence/output boundary |
| `tests/knowledge-graph/events.js` | Extracted S133 scanner, improved once for both S133 gate and graph |
| `tests/knowledge-graph/documents.js` | ADR/bug/schema/page/story extraction and taxonomy normalization |
| `tests/knowledge-graph/build.js` | Ontology validation, graph merge/sort and diagnostic comparisons |
| `tests/knowledge-graph/cli.js` | CLI build/check, summaries and exit semantics |
| `tests/regression/sprint-150-kg-sources.test.ts` | Source reuse, inventory, security boundaries and static parsing |
| `tests/regression/sprint-150-kg-graph.test.ts` | Ontology, exact graph, taxonomy and drift comparisons |
| `tests/regression/sprint-150-kg-cli.test.ts` | Real CLI exit codes, deterministic output and wiring |
| `services/notification-service/tests/tdd/sprint-150-event-retirement.test.ts` → `tests/regression/` in that service | Runtime registration set after dormant karma retirement |
| `docs/adr/ADR-108-repository-knowledge-graph.md` | Next available number authorized by maintainer, verified 2026-12-08; template + index + ADR_GROUPS |

ADR-108 is allocated under the maintainer's explicit next-available-number authorization; recheck live state for a collision before creating it, and ask for reassignment if one appears. Search for all proposed paths first; extend existing modules/tests if equivalent work has appeared. `docs/generated/knowledge-graph/graph.json` is an ignored build artifact, never a hand-authored source file.

### Existing files to modify

| File | Change |
|---|---|
| `scripts/generate-service-context.js` | Export registry loader with optional root and guard main; preserve CLI output |
| `scripts/gotcha-registry.js` | Backward-compatible optional indexed safe-reader mode; default callers retain existing behavior |
| `scripts/generate-docs.ts` | Use shared ADR selector; retain public route builder and current grouping policy; register allocated ADR |
| `tests/regression/helpers/workspaces.ts` | Extend shared tracked-file listing with NUL delimiters and an explicit-root entry point; preserve callers |
| `tests/regression/sprint-133-pr-q-event-routes.test.ts` | Import the shared scanner; retain blocking registry comparison, route protections and negative fixtures |
| `tests/regression/doc-context-drift-gate.test.ts` | Reuse selector; keep existing blocking gate semantics |
| `apps/landing/tests/regression/sprint-149-doc-links.test.ts` | Replace duplicated ADR file filtering only |
| `apps/landing/tests/regression/sprint-149-adr-split.test.ts` | Replace duplicated ADR file filtering only |
| `services/registry.json` | Event retirement/observed set reconciliation; explicit simulation dependencies; explanatory notes |
| `packages/shared/events/routes.ts` | Remove unpublished karma_awarded route, preserve all other classifications |
| `packages/shared/src/events/__tests__/routes.test.ts` | Adjust exact expected routed set; retain negative classifications |
| `services/notification-service/src/events/subscriber.ts` | Remove only dormant karma event registration |
| `services/notification-service/CONTEXT.md`, `README.md`; `services/reputation-service/README.md` | Remove claims of an active karma publisher/consumer; distinguish templates from transport |
| `services/simulation-service/CONTEXT.md`, `.claude/README.md` | Verified gateway/service and postgres metadata; manual dependency-section edits, no behavior/weights changes |
| `services/auth-service/.claude/README.md`, `services/community-service/.claude/README.md`, `services/request-service/.claude/README.md`, `services/reputation-service/.claude/README.md`, `services/messaging-service/.claude/README.md`, `services/social-graph-service/.claude/README.md` | Manually update simulation reverse-consumer list/count sections only; preserve custom content |
| `packages/shared/CONTEXT.md`, `docs/adr/ADR-101-per-consumer-event-queues.md` | Event retirement contract/amendment |
| `docs/adr/README.md` | Five safe header/index corrections + new record; leave ADR-032 unchanged pending amendment |
| `docs/ARCHITECTURE.md` | Remove stale active karma_awarded publisher/consumer descriptions |
| `scripts/pre-commit-check.sh`, `.github/workflows/ci.yml` | Explicit advisory kg check, operational failures retained |
| `package.json` | Add only `kg: node scripts/kg-build.js` command; no dependency/version changes in this execution |
| `.gitignore` | Ignore only graph artifact directory |
| `docs/concepts/how-karmyq-learns.md`, `docs/guides/testing-guide.md` | Public explanation and contributor CLI instructions |
| `scripts/claude.md`, `tests/claude.md` | Tool/source ownership, boundaries and test tiers |
| `apps/landing/src/data/docs/` | Regenerate relevant docs/navigation from authored sources; inspect timestamp noise |
| `docs/IDEAS.md` | Append source-verified dispositions for A and deferred inputs; preserve PR 348 work |
| `.claude/handoff/CURRENT_HANDOFF.md` | Ownership, progress, approvals, evidence and next reader |

`services/dependency-graph.md` and `services/impact-analysis.md` are ignored, untracked local outputs. Regenerate for inspection if useful; they are not PR files and must not be force-added. Never run the all-services README generator.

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

## Interfaces

CommonJS exports below use JSDoc types matching the spec's exact graph shape. No public shared-package export is added. Parsers accept text/inventory arguments so fixture tests exercise real code without mocking it.

| Module | Interface |
|---|---|
| `scripts/lib/adr-files.js` | `listAdrFiles(rootDir, {paths} = {}): string[]` — same sorted basename rule; supplied indexed paths govern graph facts, omitted paths retain generator's disk discovery |
| `tests/regression/helpers/workspaces.ts` | `trackedAt(rootDir, ...pathspecs): string[]`; existing `tracked(...pathspecs)` delegates using ROOT; one git ls-files -z implementation |
| `scripts/generate-service-context.js` | `loadRegistry(rootDir = repositoryRoot, {readSource} = {}): object` — graph injects its safe reader; guard main, no writes on require |
| `scripts/gotcha-registry.js` | `loadRegistry(rootDir, {paths,readSource}?)` — optional mode restricts sidecars to indexed paths and routes every read through supplied reader; graph-mode parse errors sanitized, default API unchanged |
| `io.js` | `listSources(rootDir): string[]`; `readSource(rootDir, relativePath): string`; `writeGraph(rootDir, graph): void` — fixed ignored artifact target |
| `events.js` | `scanEvents(files: {path,text}[], policy: {internalWorkQueues: {name,service}[]}): EventFacts` — extracted S133 scan, retaining legacy validator fields; add observed subscriptions, classifications/evidence/coverage, internalQueues census and unclassifiedQueueSites |
| `scripts/generate-docs.ts` | `buildDocRoutes(rootDir = ROOT): DocRoutes` — use supplied root consistently in helper discovery; retain default generator behavior |
| `documents.js` | `scanDocuments({rootDir,files,registry,gotchas,docRoutes}): {nodes,edges,diagnostics,coverage}`; `normalizeAdrStatus(raw): {base,detail,raw}`; `parseAdrIndex(text)` |
| `build.js` | Task 1: `parseOntology(text): object` (typed sanitized input error), `validateOntology(value): string[]`; Task 5: `buildGraph(inputs): Graph`, `collectInputs(rootDir, {docRoutes}): Inputs` — fixtures supply routes, production uses actual builder |
| `cli.js` | `main(argv, {rootDir,stdout,stderr}): number` — functions return status; only entrypoint sets process exitCode |

`scanEvents` observations retain S133's legacy fields and add `{service,name,transport,evidence}`; classifications have `{name,kind:'routed'|'dedicated'|'dropped',consumers:string[],evidence}`. Both clients consume the same EventFacts; graph conversion only maps IDs/merges evidence, never reparses event text. S133 alone compares registry event sets. Dynamic sites retain legacy blocking-policy data and graph coverage diagnostics, not invented names. `Inputs` carries ontology, registry, indexed sources, loaded gotchas, source-set differences and docRoutes; raw text never appears in Graph. Fatal errors become CLI exit 1; known disk/index absence differences remain explicit advisory diagnostics.

The policy comes from the same validated ontology in both clients; no second internal-queue list. `internalQueues` records resolved name, owner and all producer/consumer evidence. `unclassifiedQueueSites` records UNCLASSIFIED_QUEUE_SITE plus source evidence; S133 fails if nonempty, while graph exposes located advisory/coverage diagnostics. Validate internal declarations against the actual census and known transport roles, not a name-only allowlist. The unchanged-extraction baseline precedes this deliberate blocking-rule addition.

## Review Focus

1. A template, comment or event type declaration masquerading as an actual consumer — Task 3 asserts an exact observation set.
2. Dedicated queue dispatch/fanout or aliased publisher omitted, or old S133 protections weakened — Task 3 scanner-sharing and legacy/missing-side fixtures; retain the existing blocking comparison.
3. Header status confused with a later amendment, or partial implementation upgraded — Task 4 exact canonical/qualifier cases and Task 7 live index correction.
4. Generated output absent/stale, disk/index ADR sets differ, direct src children are omitted, or line endings change graph bytes — Tasks 2, 4 and 6 independent identities, both presence-difference cases and byte tests.
5. An advisory finding blocking execution, or a source extractor running fixture code/reading outside the root — Tasks 2, 4, 6 and 8 real CLI/wiring tests.

## Task 1: Confirm approved inputs and establish the red contract

**Files:** spec, this plan, handoff; create `tests/regression/sprint-150-kg-graph.test.ts`, `tests/knowledge-graph/build.js` validation foundation and `docs/ontology.yaml` after approval.

- [ ] Read bootstrap/handoff; require a clean tree on the existing Sprint 150 branch. Confirm the recorded 2026-12-08 design approval, including N1's new blocking classification rule and N2's direct helper-consumer checks; do not ask for approval again. Preserve the confirmed sequence/ADR-108 allocation and recheck for ADR collisions.
- [ ] Read `tests/claude.md`, `scripts/claude.md`, affected service local context and matching gotchas. Search all proposed new paths. Confirm parser declarations in tests/package.json and root tsx; no dependency lane is transferred.
- [ ] Write ontology tests before implementation: exact five ADR base statuses; event naming rule plus two dotted exceptions; severity/area unknowns; allowed edges; duplicate YAML keys, `a: !custom x`, unsupported tags, invalid version/type/shape. Unit-assert parseOntology throws a typed sanitized input error for TAG_RESOLVE_FAILED before conversion; **real CLI exit-1 proof waits for Task 6**. Run red because validation is absent; implement only this validation foundation.
- [ ] Create ontology version 1 and implement only the validation foundation needed for these tests. Use the vocabulary choices approved in the spec; do not reopen them or silently change them. Commit with normal hooks.
- [ ] Include internalWorkQueues intent for karmyq-community-evolution owned by reputation-service. Validate array/object shapes, unique queue names and service strings; complete live-census/no-transport-role checks belong to Task 3. No executable declaration or broad prefix exemption is allowed.
- [ ] **Verification:** `npm exec --workspace=tests -- jest --runTestsByPath regression/sprint-150-kg-graph.test.ts --runInBand --no-cache` — red recorded before code, then ontology cases green. Do not add a live zero-warning assertion.

## Task 2: Reuse readers and prove complete, safe inventory

**Files:** create shared ADR selector, io module/source tests; modify existing tracked helper, reader/generator and three selector-using gates from File Map.

- [ ] Write failing unit cases for import-safe registry reader, shared filename rule with indexed/disk candidates, inventory set differences and safe reads. Assert raw disk/index differences without building graph/CLI yet. Task 5 assigns ADR_DISK_ONLY/ADR_INDEX_ONLY diagnostics/coverage; Task 6 proves their exit 0 versus unsafe/malformed exit 1. Preserve generator's broad prefix/suffix rule; numeric validation is separate.
- [ ] Extract the existing JSON loader to its exported optional-root/safe-reader interface and guard `main()`. Use the shared selector in generator and affected gates. Add the optional indexed safe-reader mode to gotcha loading; default caller behavior stays unchanged. In graph mode JSON and indexed Markdown bodies are read through readSource, unindexed bodies are not opened, and syntax errors contain only a stable code/path/line. Keep IO outside JSON parsing's catch so typed containment/read failures propagate. Reuse gotcha validation, not a shadow implementation.
- [ ] Extend the existing tracked helper with `trackedAt(rootDir,...pathspecs)` and git argv/NUL splitting; keep `tracked(...)` backward-compatible. `listSources` only filters its output. Compare full identities against independent broad git enumeration, not a count floor. Include direct src children, a synthetic `.js`, spaces/newlines and staged new sources; exclude graph output, node_modules, dist and tests.
- [ ] `readSource` validates normalized relative paths, refuses `.git`/absolute/parent traversal and realpath escapes before opening. For `writeGraph`, validate directory ancestors before creating them; reject a graph output symlink. No recursive deletion or arbitrary `--out` option.
- [ ] Unit-test existing-reader adapters and safe-path preflight on gotcha-directory, JSON-sidecar and Markdown-body symlinks/malformed JSON, asserting sanitized rejection without contents. **Collection tests wait for Task 5; actual CLI/exit tests wait for Task 6.** collectInputs must eventually preflight all paths before registry/gotcha/docs-route readers; do not create premature CLI scaffolding or leave this task's regression suite red.
- [ ] **Verification before this task's commit:** run the new source suite, landing doc-link/split suites and **all nine existing tracked-helper consumer gates directly**, with no Turbo cache. Rediscover callers with `rg -l '\btracked(?:At)?\(' tests/regression --glob '*.test.ts'`; include any added caller. Check the reported test-file identities against discovery, not just a count. The current nine plus new source suite run as:

```bash
npm exec --workspace=tests -- jest --runTestsByPath regression/doc-context-drift-gate.test.ts regression/sprint-123-license-consistency-gate.test.ts regression/sprint-127-gotcha-registry-gate.test.ts regression/sprint-131-dotenv-quiet.test.ts regression/sprint-131-rate-limit-trust-proxy.test.ts regression/sprint-131-workspace-declarations.test.ts regression/sprint-133-pr-q-event-routes.test.ts regression/sprint-134-pr-k-claim-gate.test.ts regression/sprint-136-test-stack-crons-gate.test.ts regression/sprint-150-kg-sources.test.ts --runInBand --no-cache
```

- [ ] Known-bad path/symlink cases reject without returning contents; on Windows use a working junction or explicitly record an unproven platform boundary. Do not silently skip a security claim. Commit/checkpoint only after all direct consumer checks above pass; Task 12's full suite remains required later.

## Task 3: Share and improve S133's existing event scanner

**Files:** extract into `tests/knowledge-graph/events.js`; modify S133 event-route gate and extend source tests.

- [ ] First move S133's scan/source-fact helpers intact into events.js and import scanEvents in its gate. Record all unchanged cases passing before AST upgrades. Then add failing binding-aware fixtures. Some legacy synthetic snippets use bare APIs or undeclared q receivers (`S133:122`, `:164`, `:175`): add their intended imports/queue declarations when upgrading, preserving every threat scenario and exact violation expectation. Never delete/weaken a case just to satisfy the new parser. Comments/logs/template dictionaries/type unions yield zero facts; no independent graph scanner is created.
- [ ] Read actual `packages/shared/events/routes.ts`, consumer/publisher modules, request completion dispatcher and all service event call sites. Build the adapter grammar from those files. Bind imports/receiver variables; do not count an unrelated `.add`/`.process` or local same-named function as transport.
- [ ] Upgrade that shared scanner for source/line provenance and route/dedicated/drop facts. Resolve unnamed `.process(handler)` through queue identity; distinguish dispatcher fanout from application publication. Cover endorsement/directed-outbox paths and preserve consumer identities. Extend S133's source inventory to the same shared helper/filter and relevant TS/JS/shared-route inputs, rather than leaving separate coverage rules.
- [ ] Implement the spec's **approved new blocking classification rule**: known event transport first, then a declared internal queue with an independently verified same-service producer/consumer census. Every other Bull-bound unresolved constructor/add/handler candidate yields UNCLASSIFIED_QUEUE_SITE and makes S133 fail; unrelated non-Bull methods are ignored only with binding evidence. Both clients read the validated ontology policy. Do not silently skip an unrecognized shape or turn the S133 violation into a warning-only result.
- [ ] Positive cases must cover the real local ENDORSEMENT_QUEUE constants (auth events:10/social subscriber:15), an imported-constant fixture, and completion TARGETS/template fanout (completionEvents.ts:3,:20). Resolve exactly reputation/notification/social-graph targets without executing code. Keep karmyq-completion-dispatch classified as event transport despite its same-service publisher/dispatcher handler.
- [ ] Prove the internal queue exclusion on karmyq-community-evolution: reputation trustEvolutionService.ts:20/:152 constructor/unnamed add and reputation subscriber.ts:36/:37 constructor/unnamed handler. It contributes internalQueues census evidence, no Event/subscription fact. Add a second-service producer, stale declaration, event-transport overlap and unresolved handler fixture; each must fail S133. Search all indexed queue sites to verify current internal inventory instead of trusting this example alone.
- [ ] Dynamic/unrecognized sites retain blocking-policy data and graph coverage diagnostics. Change S133's wanted subscriptions from inferred route/dedicated lists to **EventFacts.subscribed** and check declared dedicated consumer identities against actual handler observations, while keeping routed-registration protections. A removed completionQueue.process must violate the gate even if registry subscriptions are also edited to hide it. Forwarding adapters resolve caller observations. Unit-test shared facts and S133 violations now; **graph-edge projection parity is Task 5**, after buildGraph exists. No graph registry comparison or duplicate traversal.
- [ ] **Verification:** direct source suite plus S133 before/after extraction/upgrades. Every legacy threat scenario retains its violation; only binding setup may change. New aliases/constants/templates, verified internal-work queue, unknown Bull handler, cross-service/stale/overlapping internal declaration and removed-handler cases use the same scanner. Known valid live queue forms must pass and each blocking negative fixture must demonstrably fail. Record unresolved inventory; fix supported live forms rather than skipping them. Commit with focused evidence.

## Task 4: Extract documents, schemas, public pages and demo identities

**Files:** create `tests/knowledge-graph/documents.js`; extend source and graph tests.

- [ ] Write failing fixtures: emoji/emphasis Status lines, header Accepted plus later Implemented amendment, phase qualifiers, unknown statuses; bare/Markdown Related ADR references, duplicate ADR numbers, absent/case-wrong/fragment-wrong target, and wrong label with valid identity. Assert exact diagnostics and original evidence lines.
- [ ] Implement header-only canonical status and index parsing; never use the first status-looking word anywhere in the body. Retain raw detail. Use selector inventory to resolve number uniqueness and tracked path case. Resolve Markdown heading fragments locally without network access.
- [ ] Add ADR-032 fixture preserving its Accepted header and Implemented index with a visible advisory mismatch; no automatic rewrite or suppression. Exactly five safe index corrections remain for Task 7.
- [ ] Parse registry endpoint objects, method-prefixed strings and bare strings. Fixture `["/thing", "GET /thing", {method:"POST",path:"/thing"}]` yields distinct UNKNOWN/GET/POST endpoint IDs, `null`/GET/POST method attributes and exactly one ENDPOINT_METHOD_UNKNOWN diagnostic. Retain raw declaration; never invent a method or merge these nodes.
- [ ] Load gotchas with existing API; bugs with explicit raw/normalized labels and fix evidence; schemas from static migration declarations plus registry service ownership. A shared schema can have multiple explicit owners, `all` remains wildcard metadata, and SQL role ownership is never inferred.
- [ ] Adapt buildDocRoutes/root-sensitive helpers to `rootDir = ROOT`; production/fixture routes use the same builder. Graph eligibility stays indexed; disk routes are publisher observations, compared before creating page links. Test a fixture root different from the checkout, disk-only/index-only ADRs, and missing/stale secondary generated JSON. Do not generate docs during extraction or copy route lists.
- [ ] AST-extract only expectation keys/kinds/descriptions. Keep fictional names in `onehop.maria` and the exact "Maria and Elena see a reciprocal ≤2-degree path." description; exclude the subjects property, person/community fixture objects, emails and UUIDs. A fixture with executable top-level sentinel code is never imported, so sentinel stays absent. Assert all expectation identities and no inferred demonstrates edges.
- [ ] **Verification:** direct source and graph suites; positive extracted node identities for every family, deliberate absent/stale generated JSON, malformed source and wrong-target cases. Commit; update handoff after at most three tasks since last checkpoint.

## Task 5: Assemble deterministic graph and advisory comparisons

**Files:** create `tests/knowledge-graph/build.js`; extend graph suite.

- [ ] Write a compact fixture spanning every source family. Pin exact sorted nodes/edges/evidence/coverage; duplicate observations merge evidence, duplicate incompatible identities diagnose, and unresolved references never create synthetic real nodes or dangling edges.
- [ ] Implement `collectInputs`, ontology validation and `buildGraph`. Sort/dedupe according to spec; stabilize across shuffled input enumeration and CRLF. Preserve non-ASCII descriptions but exclude raw source text and timestamps.
- [ ] Now run collection-level rejection fixtures deferred from Task 2: unsafe gotcha directory/JSON/body and malformed JSON are rejected without contents **before** reused readers can bypass the safe path; disk/index differences receive the specified advisory codes/coverage. Add shared-event-facts→graph-edge exact parity, including dedicated transports, without another scanner/comparison.
- [ ] Project event facts from the shared S133 scanner; add no event-registry comparison. Implement new advisory dependency/self-reference, Related, index/header, disk/index presence, taxonomy and coverage checks. Assert exact codes/messages/evidence, not counts. Intentional dropped match_accepted remains classified as dropped; ADR-032 remains a visible advisory mismatch.
- [ ] Live graph smoke test compares complete inventories by identity to independent source enumeration, with no pinned stale counts or shadow list. Live semantic warnings are allowed; graph structural integrity is required.
- [ ] **Verification:** direct graph/source suites; all/bogus dependency, wrong Related/index and both ADR presence differences yield exact named warnings. Event mismatch belongs to S133's retained failing fixture. Two serialized builds of identical inputs are byte-identical. Commit.

## Task 6: Deliver CLI with explicit exit and output contracts

**Files:** create `scripts/kg-build.js`, `tests/knowledge-graph/cli.js`, `tests/regression/sprint-150-kg-cli.test.ts`; modify root package.json script and `.gitignore` only as specified.

- [ ] Write real-process tests before CLI code: build writes exactly graph.json in fixed ignored directory; check writes nothing; semantic findings exit 0; malformed required input/failed git enumeration exit 1; unknown command exits 2. CLI test fixtures copy minimal trusted tool modules into a disposable repo and stage their fixture inputs; no flag allowing arbitrary production output.
- [ ] Complete actual-CLI cases deferred from Tasks 1/2/5: custom YAML tag/malformed JSON and unsafe gotcha directory/JSON/body each exit 1 without excerpts; disk-only/index-only ADR cases exit 0 with exact diagnostics/coverage. These are now real-process tests because collection/main exist in this task; early task commits required only their unit boundaries green.
- [ ] Launcher calls `register()` from root-declared `tsx/cjs/api`, requires the tests-owned cli, calls main with process.argv.slice(2) and its location-derived root, then sets process.exitCode. Release the loader after synchronous main completes. No child-process/signal forwarding machinery. Test actual launcher from another cwd, argv containing spaces/metacharacters, and 0/1/2 status mapping. Fixture processes resolve the existing installed root/tests dependencies without installing or editing manifests (a test-only NODE_PATH is acceptable).
- [ ] Print counts/completeness even for zero findings. In GITHUB_ACTIONS mode print escaped `::warning file=…,line=…::` annotations for each diagnostic; test percent/CR/LF message escaping and percent/CR/LF/colon/comma property escaping to prevent workflow-command injection. Plain local output remains readable. No annotation affects graph bytes/status. Reject unsupported args; no manifest/service import, check writes or artifact after fatal extraction.
- [ ] Add `"kg": "node scripts/kg-build.js"` to root scripts only; prove dependency/override/lockfile sections unchanged. Add only `/docs/generated/knowledge-graph/` to ignore rules.
- [ ] **Verification:** direct CLI suite plus `npm run kg -- check`; stage new inputs first. Two `npm run kg -- build` runs yield identical graph bytes and no tracked changes. Record warning inventory, not a claim of zero drift. Commit/checkpoint.

## Task 7: Reconcile the proposal defects and ADR index

**Files:** registry, shared routes/test, notification subscriber/new service test, relevant documentation and ADR-101 listed in File Map; ADR README.

- [ ] Before changing runtime code, write notification `tests/tdd/sprint-150-event-retirement.test.ts`: spy the real subscriber's registration boundary (external queue/DB side effects mocked, registration logic real); capture all registered names, assert exact remaining routed set and no `karma_awarded`; dedicated completion/directed registration remains. Run red on current code. Read service and shared context in full first.
- [ ] Remove dormant karma handler, route key and registry subscription together; adjust exact shared route expectations. Preserve unrelated templates/types and all actual notification paths. Update CONTEXT/README/ADR-101 retirement documentation with current evidence. No publisher or milestone feature is added.
- [ ] Reconcile registry event arrays using the **single shared scanner and S133 blocking comparison**. Document intentional drops; templates do not imply subscriptions. No graph-only drift comparison or conflict between independently scanned event sets is permitted.
- [ ] Confirm six simulation service dependencies by pairing client paths with nginx owners, including request-service's matches/offers/providers/collectives aliases. Default base is one gateway (config/default.json:38), not six direct origins. getDashboard is unused and /api/feed unrouted; leave it unchanged and exclude it as evidence. Add postgres infrastructure metadata from db-user-loader:19/simulator:21 without DB access. Search all clients/imports before editing; no action/weight/fixture/runtime changes.
- [ ] Manually update simulation README's dependency sections and the six services' reverse-consumer sections/counts from current registry; preserve unrelated handwritten content. Forbid all-services context generation. Local npm run analyze:services output is ignored/untracked and not staged or force-added; inspect it as verification only.
- [ ] Correct index statuses 007,016,019,029,042, preserving phase caveats. Leave ADR-032 header/index unchanged pending an evidence-backed amendment/maintainer decision; retain its explicit warning. No record/amendment status promotions and no new blocking live zero-mismatch test.
- [ ] Promote only this new green service test explicitly to its regression directory. Search removed registration references and update the documentation claims that remain misleading; do not delete template support because it shares a name.
- [ ] **Verification:** notification regression/templates, shared routes, S133 and graph/source suites. Verify five index corrections plus unchanged ADR-032; seven README diffs touch only allowed dependency/consumer sections; registry now lists postgres. Confirm no simulation behavior, package dependency, lockfile or migration changes; ignored analysis reports absent from staged diff. Commit/checkpoint.

## Task 8: Wire checks into final verification and CI

**Files:** `scripts/pre-commit-check.sh`, `.github/workflows/ci.yml`; extend CLI/wiring suite.

- [ ] Write wiring tests first: CI invokes `node scripts/kg-build.js check` after npm ci; final pre-commit script calls it directly once. Synthetic semantic warnings exit 0 through both actual shell/wiring paths; operational failure is preserved. Existing `npm test` remains mandatory and there is no global error-swallowing flag.
- [ ] Insert the check after clean index/tree validation in final pre-commit and after installation in the backend CI job. Keep pre-push hooks unchanged. Test the original shell script in a disposable repo/process fixture rather than running a full local suite for every fixture.
- [ ] Existing security gates, CodeQL policy and doc-context drift policy are untouched. New graph tests block on implementation regressions only; the live semantic warning inventory does not block.
- [ ] Make CI diagnostic visibility explicit: workflow's graph check emits escaped GitHub annotations, without continue-on-error masking operational errors. A fixture annotation containing commas/newlines/percent cannot inject another command; CLI still exits 0 for semantic findings.
- [ ] **Verification:** direct CLI/wiring suite with a named injected unknown dependency, known clean fixture and failed read. Inspect workflow indentation and parse it with tests-workspace YAML parser. Commit.

## Task 9: Publish the architecture and contributor/public explanation

**Files:** allocated new ADR, ADR README, generator ADR_GROUPS, concept/guide source and landing generated output; IDEAS dispositions.

- [ ] Use the maintainer-allocated ADR number recorded in Task 1. Start from template, `## In plain words` first; describe evidence, advisory semantics, static parsing and A/B/C boundaries. New record remains Accepted until deploy verification. Add index and ADR_GROUPS slug.
- [ ] Update existing how-karmyq-learns concept and testing guide with purpose, commands, example warning and explicit limitations. Do not promise impact queries, inferred semantics, demo verification or blocking drift checks in A.
- [ ] Correct docs/ARCHITECTURE.md:152 and its karma_awarded event section beginning :331 to describe dormant-event retirement and actual completion transport. Do not leave an active reputation publisher claim or change unrelated architecture prose.
- [ ] Append input dispositions to IDEAS, referencing this spec's table and verified current state. Do not rewrite the historical proposal or another agent's content; PR 348 conflict requires maintainer routing rather than independent conflict resolution.
- [ ] Regenerate landing docs with `npm run generate-docs --workspace=karmyq-landing`. Stage intended generated new pages explicitly; review diffs against authored sources and discard only unrelated generated timestamp/HEAD noise using the pre-generation staged snapshot. Never blindly restore uncommitted authored work.
- [ ] **Verification:** existing landing link/split/format and root doc-context gates directly; source readability check; generated new ADR route and nav exist and point to authored content. No UI visual claim. Commit/checkpoint.

## Task 10: Close context feedback and end-to-end regression coverage

**Files:** scripts/tests local context, affected service/shared context and registry notes; three root graph regression suites; handoff.

- [ ] Reconcile context updates with actual implementation. Explain why parser imports belong to tests workspace and how root's loader uses declared tsx. Document read-only fixture handling and all exit codes.
- [ ] Run an end-to-end temporary-repo fixture: correct graph → bad Related/index/unknown dependency and disk-only/index-only ADR each warns/exits 0 → unreadable input or custom YAML tag exits 1 → restored fixture complete. S133 independently retains its blocking registry-event mismatch case using the same scanner. Require no DB, Docker, Redis or network.
- [ ] Fill acceptance ledger below with real test names, commands and tested commits. Every deferred input is labeled deferred, never counted as implemented. Every unsupported scanner site is listed and completeness qualified.
- [ ] **Verification:** all three direct root graph suites and promoted service test, then `npm run kg -- check` against staged real inputs. Inspect graph for raw source, emails and runtime values; confirm only expected ignored artifact writes. Commit.

## Task 11: Four SDLC gates and adversarial compliance review

**Files:** entire branch diff and evidence ledger; no implementation changes by Codex reviewer.

- [ ] **Testing — Kimi owns execution:** record TDD red/green and focused regressions; full unit/regression is Task 12 once with normal hooks.
- [ ] **/simplify equivalent — Codex owns judgment:** manually review the full diff for duplicated scanners/listers/selectors, needless abstractions and complexity; report findings to Kimi, who makes product edits. Slash-command invocation is not assumed.
  **Verification:** written findings/dispositions against actual diff; no repeated per-task full review.
- [ ] **/code-review equivalent — Codex owns judgment:** manually trace spec → plan → implementation → tests and reproduce Review Focus failures. Identify acceptance ID, source evidence, reproducer and expectation; Kimi verifies/fixes via review-response, Codex re-reviews. The written findings/dispositions are this gate's output.
  **Verification:** no unresolved correctness finding; no silently weakened acceptance criterion; all A1–A8 mapped to actual behavior/tests.
- [ ] **/security-review equivalent — Codex owns judgment:** manually audit extraction, path/symlink/output boundaries, YAML tags, annotation escaping, sanitized errors, static-only manifests and excluded operations; run the dangerous-input reproducers. Written findings/dispositions serve this gate; no unavailable slash command is assumed.
  **Verification:** dangerous-input cases demonstrably fail; real findings fixed, false positives justified in writing. Do not dismiss CodeQL alerts without maintainer authorization.
- [ ] Review the full diff against origin/master, including carried records. Kimi records Codex-only gates pending and continues to Task 12 final checks/PR draft, without an intermediate approval stop. At that single clean tested pre-PR checkpoint, transfer editing ownership to Codex for review. Review findings go back to Kimi for fixes and the affected verification steps; Kimi must not mark Codex gates passed merely because tests pass. Remain before PR creation throughout this loop.

## Task 12: Final verification, clean handoff and stop before PR

**Files:** handoff and a PR draft built from `.github/pull_request_template.md` when execution finishes; no PR opened.

- [ ] Run affected TypeScript checks (`npm run type-check --workspace=@karmyq/shared`; `npm exec --workspace=karmyq-notification-service -- tsc --noEmit`; landing type check if generator changes affect it). Node `.js` modules get syntax checks plus behavioral suites. No blanket root tsc claim for files it does not include.
- [ ] Kimi reads `.claude/skills/pre-commit-check/SKILL.md`, stages intended files and runs its direct equivalent `bash scripts/pre-commit-check.sh` once at final verification. Retain hooks; exit 0 means commit, otherwise follow the skill's retry policy. No slash-command support is assumed; intermediate tasks do not run this full check.
- [ ] At a clean committed execution HEAD, run/retain complete unit + regression evidence with command, SHA, exit, cache and limits. A staged parent-SHA pre-commit run is not same-HEAD evidence for future reuse. Avoid redundant runs when clean exact-HEAD evidence already qualifies; run `npm test` if it does not. Any later change needs fresh qualified evidence.
- [ ] Codex explicitly reads `.claude/agents/process-reviewer.md` and manually performs its five branch-diff checks and four-row output once: coverage/tiers, context/docs, same-HEAD evidence, gates/ledger/handoff. Do not assume Codex/Kimi auto-discover agent files or can invoke a process-reviewer agent. At Kimi transfer this is pending; Codex reviews after transfer, without product edits. No PR until gaps are fixed.
- [ ] Reconcile handoff with `gh pr list`, current branch and origin/master log. Prepare all PR template sections with lane `codex` (Codex-owned review lane, Kimi identified as executor); do not expand CI lane vocabulary without authorization. Keep the draft local/in handoff until authorized PR creation.
- [ ] **STOP:** clean committed branch, tests/evidence attached, next prompt for Codex adversarial review, **before `gh pr create`**. Do not merge, deploy, bump a release version, run demo operations or begin B. A later shipping instruction resolves release version/merge slot.

## Acceptance ledger to fill during execution

| Spec ID | Tasks | Required tests/evidence | Execution result |
|---|---|---|---|
| A1 | 1,4,5 | Ontology invalid-shape fixtures; exact vocabulary/status cases | **Focused pass:** `2cb6d6fe`, `ebf09c13`, `a365ab8f`. `npm exec --workspace=tests -- jest --runTestsByPath regression/sprint-150-kg-graph.test.ts regression/sprint-150-kg-sources.test.ts --runInBand --no-cache` exited 0 at Task 5 (65 tests); real YAML, invalid shapes/tags, legacy qualifiers and ADR-032 mismatch covered. |
| A2 | 2–6 | Independent inventory identities, every source family, deterministic CLI bytes | **Focused pass:** `4dbc7427` (298 source/helper + 49 landing tests), `a365ab8f` (live independent ADR inventory/structural smoke), `0809d4aa` (78 CLI/source/graph tests). Two real `npm run kg -- build` runs exited 0 with identical SHA-256 `1d4b945d2e84636da7d2f3aedf10640658b0b75fbcebd9ed855647406151de18`; output ignored, no tracked churn. Direct Jest used `--no-cache`. |
| A3 | 3–5 | Exact evidence, no dangling edges, explicit unresolved/dynamic sites | **Focused pass:** `0af60158` (46 S133/source tests), `ebf09c13` (55 source/graph tests), `a365ab8f` (65 tests). Exact file/line fixtures, duplicate identities/evidence, unresolved edges, dedicated transports and live structural integrity passed with `--no-cache`. Dynamic cleanup/request publication sites remain named warnings and event coverage incomplete. |
| A4 | 3,5,6,8 | Single shared S133 scanner/comparison, CLI 0/1/2, escaped CI annotations and pre-commit warnings | **Focused pass:** `ebb68ecb` (46 real CLI/shell/wiring tests, `--no-cache`); `fb24c38e` (100 graph/CLI/source/S133 tests, `--no-cache`); `2cc5041a` (102 tests, `--no-cache`). Real processes cover 0/1/2, hostile annotation filenames, one direct pre-commit invocation, mandatory npm after warnings, operational status preservation and parsed CI placement. Self-audit added resolved-queue dynamic-handler and adapter-tampering failures; only the validated `eventsFor(consumer)` iteration is exempt. S133 alone retains blocking registry comparison. |
| A5 | 7 | Runtime registered set, S133 gate, simulation caller inventory, documented drops | **Focused pass:** `4b0e30c7`. Notification regression: 13 suites/122 tests; shared events: 3 suites/20 tests; S133 + graph/source: 3 suites/84 tests, all `--no-cache`. Real subscriber registration proves sixteen routed handlers and two dedicated registrations. Six gateway-owned simulation callers plus PostgreSQL are documented; `match_accepted` remains intentionally unconsumed. |
| A6 | 2,4,7 | Shared selector, disk/index diagnostics, five fixes + deferred ADR-032 warning, header/amendment fixtures | **Focused pass:** `4dbc7427`, `ebf09c13`, `4b0e30c7`; source/graph and real CLI fixtures passed with `--no-cache`. Exactly five index entries changed; ADR-032 header/index unchanged. Live `npm run kg -- check` at Task 9 exited 0 and named only ADR-032 for `ADR_STATUS_INDEX_MISMATCH`. |
| A7 | 9,10 | Allocated ADR, source docs, generated route/nav/link/format evidence | **Focused pass:** `625fbcbd`; ADR-108 collision/PR state rechecked. `npm exec --workspace=karmyq-landing -- jest --runTestsByPath tests/regression/sprint-149-doc-links.test.ts tests/regression/sprint-149-adr-split.test.ts tests/regression/sprint-149-adr-format-gate.test.ts --runInBand --no-cache` exited 0 (184 tests); root doc-context exited 0 (41 tests). Generated ADR route/nav staged; no visual/UI claim. |
| A8 | 11,12 | Codex adversarial findings/dispositions, four gates, exact-HEAD ledger, clean tree | **Pending Codex.** Kimi's self-audit, type/syntax checks and clean-HEAD pre-commit passed at `2cc5041a`; the record-only final HEAD's post-commit `npm test` result is in the execution ledger. Kimi does not certify Codex simplify/code/security/process gates. Local PR draft and review prompt are in the handoff; no PR has been opened. |

Execution limitations: static parsing cannot resolve cleanup-service/request-service dynamic event publications; their sites stay named and completeness is not overstated. Bare endpoint methods and historical ADR/bug metadata remain advisory rather than inferred or rewritten. Deferred factual/policy amendments, public status glossary/semantic links, impact queries, demo links/metrics and promotion to blocking drift checks remain B/C or maintainer scope. No database, Docker, Redis, network or demo operation is required by the temporary-repository sequence. Windows file symlinks need unavailable privilege, so tests use real directory junctions plus synthetic staged hostile filenames. All focused evidence above is commit-specific but not a substitute for the final exact-HEAD full-suite run.
