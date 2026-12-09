# Knowledge graph Sprint A Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:executing-plans` task by task. **Maintainer override:** Kimi executes; Codex plans and reviews. Do not substitute Claude/sonnet implementers or let Codex implement product code. Steps use checkboxes. Execution ends **before PR creation**, with a clean committed branch ready for Codex adversarial review.

**Status:** Draft; maintainer design approval pending. Sequence confirmed and ADR-108 allocated under the maintainer's next-available-number authorization on 2026-12-08. Do not begin product implementation until design approval is recorded in the handoff.

**Goal:** Generate an evidence-backed local repo graph and advisory drift report, reconcile the three proposal defects, and leave a verifiable foundation for knowledge graph B/C.

**Architecture:** A root Node/tsx launcher delegates to CommonJS modules in the existing tests workspace, which already declares the TypeScript and YAML parsers. Import-safe existing registry/gotcha/docs readers feed deterministic nodes, edges, diagnostics and coverage without executing scanned application or fixture code.

**Tech Stack:** Canonical stack in `CLAUDE.md` → System Architecture; installed Node, root-declared tsx, test-workspace-declared TypeScript/yaml. No dependency changes.

**Spec:** `docs/superpowers/specs/2026-12-08-sprint-150-knowledge-graph-a-design.md` — read it in full before this plan.

**Branch/base:** Reuse `agent/codex/sprint-150-knowledge-graph-a`, cut from local records tip `f38ff283`, based on origin/master `ec1942b8` on 2026-12-08. Preserve `b40c8f3e` and `f38ff283`. No new worktree or branch reset.

**Deployment:** `no-deploy` for this execution handoff. A later maintainer-authorized ship phase creates the PR, allocates the merge slot/release version, and deploys. This tag does not make the product non-deployable; it sets the current authorization boundary.

## File Map

### New files to create

| File | Responsibility |
|---|---|
| `docs/ontology.yaml` | Versioned types, edge endpoints and vocabularies; no executable configuration |
| `scripts/kg-build.js` | Thin Node argv launcher with root-declared tsx CJS loader |
| `scripts/lib/adr-files.js` | One dependency-free ADR selector shared by generator, graph and gates |
| `tests/knowledge-graph/io.js` | Indexed inventory, safe reads, stable evidence and fixed output boundary |
| `tests/knowledge-graph/events.js` | Static AST event/router/transport extraction |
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
| `tests/regression/doc-context-drift-gate.test.ts` | Reuse selector; keep existing blocking gate semantics |
| `apps/landing/tests/regression/sprint-149-doc-links.test.ts` | Replace duplicated ADR file filtering only |
| `apps/landing/tests/regression/sprint-149-adr-split.test.ts` | Replace duplicated ADR file filtering only |
| `services/registry.json` | Event retirement/observed set reconciliation; explicit simulation dependencies; explanatory notes |
| `packages/shared/events/routes.ts` | Remove unpublished karma_awarded route, preserve all other classifications |
| `packages/shared/src/events/__tests__/routes.test.ts` | Adjust exact expected routed set; retain negative classifications |
| `services/notification-service/src/events/subscriber.ts` | Remove only dormant karma event registration |
| `services/notification-service/CONTEXT.md`, `README.md`; `services/reputation-service/README.md` | Remove claims of an active karma publisher/consumer; distinguish templates from transport |
| `services/simulation-service/CONTEXT.md`, `.claude/README.md` | Verified explicit dependency descriptions, no behavior/weights changes |
| `packages/shared/CONTEXT.md`, `docs/adr/ADR-101-per-consumer-event-queues.md` | Event retirement contract/amendment |
| `docs/adr/README.md` | Six header/index base-status corrections + new architectural record |
| `scripts/pre-commit-check.sh`, `.github/workflows/ci.yml` | Explicit advisory kg check, operational failures retained |
| `package.json` | Add only `kg: node scripts/kg-build.js` command; no dependency/version changes in this execution |
| `.gitignore` | Ignore only graph artifact directory |
| `docs/concepts/how-karmyq-learns.md`, `docs/guides/testing-guide.md` | Public explanation and contributor CLI instructions |
| `scripts/claude.md`, `tests/claude.md` | Tool/source ownership, boundaries and test tiers |
| `services/dependency-graph.md`, `services/impact-analysis.md` | Regenerate after service dependency correction |
| `apps/landing/src/data/docs/` | Regenerate relevant docs/navigation from authored sources; inspect timestamp noise |
| `docs/IDEAS.md` | Append source-verified dispositions for A and deferred inputs; preserve PR 348 work |
| `.claude/handoff/CURRENT_HANDOFF.md` | Ownership, progress, approvals, evidence and next reader |

## Critical Implementation Notes

1. Codex plans and performs adversarial review; Kimi executes. Kimi stops before PR creation with a clean committed branch and evidence ledger; no merge or deploy is authorized.
2. No demo-data operations, dependency edits, live RLS or role changes. Parsing fixture source is read-only; never import or run the demo manifest, seed/reset/verify scripts or service modules.
3. Keep parsers in the tests workspace, which declares typescript and yaml; the root Node launcher uses argv without a shell. No package-lock.json changes or new dependencies. Root package.json changes are limited to the kg command, with release version deferred to authorized shipping.
4. New semantic drift findings warn and exit 0. Operational extraction errors exit 1; bad arguments exit 2. Existing blocking gates remain blocking. Never equate incomplete extraction with no drift.
5. Every edge needs source file/line evidence. Preserve unresolved declarations as diagnostics; never infer historical deployment, governance policy, semantic page/story links or SQL role ownership.
6. One ADR selector serves generator, graph and affected tests. Parse only the ADR header for canonical status, preserving phase/amendment detail. The maintainer allocates the new ADR number before its file is created.
7. Inventory indexed files with NUL-delimited git argv, including direct src children and JavaScript. Stage new source inputs before CLI checks. Reject symlink escapes and .git reads; graph output is ignored and separate from input discovery.
8. Root graph tests cover repo-wide invariants and start directly in tests/regression per tests/claude.md. Service tests start in that service's tests/tdd, then move only the new green tests to regression explicitly; npm lifecycle promotion is disabled by ignore-scripts=true.
9. All three registry problems need written dispositions backed by current source; templates do not prove subscriptions and intentional drops do not require new consumers. Retire only the unpublished karma consumer, never introduce a new karma publication.
10. Preserve the two Sprint 149 records commits on this branch. No worktrees, rebase, force-push, direct master push or separate records PR. PR 348 overlaps IDEAS; cross-agent conflicts require maintainer reassignment.

## Interfaces

CommonJS exports below use JSDoc types matching the spec's exact graph shape. No public shared-package export is added. Parsers accept text/inventory arguments so fixture tests exercise real code without mocking it.

| Module | Interface |
|---|---|
| `scripts/lib/adr-files.js` | `listAdrFiles(rootDir): string[]` — sorted basenames, preserving existing `ADR-*.md` selection |
| `scripts/generate-service-context.js` | `loadRegistry(rootDir = repositoryRoot, {readSource} = {}): object` — graph injects its safe reader; guard main, no writes on require |
| `scripts/gotcha-registry.js` | `loadRegistry(rootDir, {paths,readSource}?)` — optional mode restricts sidecars to indexed paths and routes every read through supplied reader; graph-mode parse errors sanitized, default API unchanged |
| `io.js` | `listSources(rootDir): string[]`; `readSource(rootDir, relativePath): string`; `writeGraph(rootDir, graph): void` — fixed ignored artifact target |
| `events.js` | `scanEvents(files: {path,text}[]): {published, subscribed, classifications, diagnostics, coverage}` — records carry service/name/transport/evidence; no AST evaluation |
| `documents.js` | `scanDocuments({rootDir,files,registry,gotchas,docRoutes}): {nodes,edges,diagnostics,coverage}`; `normalizeAdrStatus(raw): {base,detail,raw}`; `parseAdrIndex(text)` |
| `build.js` | `validateOntology(value): string[]`; `buildGraph(inputs): Graph`; `collectInputs(rootDir, {docRoutes}): Inputs` — all source readers explicit; fixtures supply docRoutes, production uses actual buildDocRoutes |
| `cli.js` | `main(argv, {rootDir,stdout,stderr}): number` — functions return status; only entrypoint sets process exitCode |

`scanEvents` observations have `{service,name,transport,evidence}`; classifications have `{name,kind:'routed'|'dedicated'|'dropped',consumers:string[],evidence}`. Dynamic sites appear only as diagnostics/coverage, not named observations. `Inputs` carries validated ontology, registry, indexed `{path,text}` sources, loaded gotchas and docRoutes; raw text is internal, never included in Graph. A fatal read/parse error throws a typed error caught by CLI as exit 1.

## Review Focus

1. A template, comment or event type declaration masquerading as an actual consumer — Task 3 asserts an exact observation set.
2. Dedicated queue dispatch/fanout or aliased publisher omitted from discovery — Task 3 positive and missing-side fixtures, Task 5 both-way drift checks.
3. Header status confused with a later amendment, or partial implementation upgraded — Task 4 exact canonical/qualifier cases and Task 7 live index correction.
4. Generated output absent/stale, inventory missing direct src children, or platform line endings changing graph bytes — Tasks 2, 4 and 6 independent identity and byte tests.
5. An advisory finding blocking execution, or a source extractor running fixture code/reading outside the root — Tasks 2, 4, 6 and 8 real CLI/wiring tests.

## Task 1: Confirm approved inputs and establish the red contract

**Files:** spec, this plan, handoff; create `tests/regression/sprint-150-kg-graph.test.ts`, `tests/knowledge-graph/build.js` validation foundation and `docs/ontology.yaml` after approval.

- [ ] Read bootstrap/handoff; require a clean tree on the existing Sprint 150 branch. Record maintainer design approval; preserve the already-confirmed extended sequence and ADR-108 allocation. Recheck the ADR number for collisions without treating that read as a new allocation. No product implementation while design approval is pending.
- [ ] Read `tests/claude.md`, `scripts/claude.md`, affected service local context and matching gotchas. Search all proposed new paths. Confirm parser declarations in tests/package.json and root tsx; no dependency lane is transferred.
- [ ] Write ontology tests before implementation: exact five ADR base statuses; event naming rule plus the two dotted exceptions; severity/area unknown values; allowed edge endpoints; reject duplicate YAML keys, unknown type, invalid version, malformed shape. Run red because build module/validation is absent.
- [ ] Create ontology version 1 and implement only the validation foundation needed for these tests. Record proposed vocabulary choices as approved only if the maintainer actually approved the spec. Commit with normal hooks.
- [ ] **Verification:** `npm exec --workspace=tests -- jest --runTestsByPath regression/sprint-150-kg-graph.test.ts --runInBand --no-cache` — red recorded before code, then ontology cases green. Do not add a live zero-warning assertion.

## Task 2: Reuse readers and prove complete, safe inventory

**Files:** create `scripts/lib/adr-files.js`, `tests/knowledge-graph/io.js`, `tests/regression/sprint-150-kg-sources.test.ts`; modify reader/generator and three selector-using gates from File Map.

- [ ] Write failing cases for import-safe registry reader (requiring it writes nothing), identical old/new ADR selection and safe source reads. `listAdrFiles(root)` preserves the generator's broad prefix/suffix rule; numeric validation is a separate diagnostic, not a narrower inventory.
- [ ] Extract the existing JSON loader to its exported optional-root/safe-reader interface and guard `main()`. Use the shared selector in generator and affected gates. Add the optional indexed safe-reader mode to gotcha loading; default caller behavior stays unchanged. In graph mode JSON and indexed Markdown bodies are read through readSource, unindexed bodies are not opened, and syntax errors contain only a stable code/path/line. Keep IO outside JSON parsing's catch so typed containment/read failures propagate. Reuse gotcha validation, not a shadow implementation.
- [ ] Implement `listSources` via git argv/NUL paths. Compare the entire returned inventory with an independent broad git enumeration filtered by source family, not a count floor. Include `services/auth-service/src/index.ts`, a synthetic `.js` direct child, paths with spaces and a staged new source; exclude generated graph, node_modules, dist and tests.
- [ ] `readSource` validates normalized relative paths, refuses `.git`/absolute/parent traversal and realpath escapes before opening. For `writeGraph`, validate directory ancestors before creating them; reject a graph output symlink. No recursive deletion or arbitrary `--out` option.
- [ ] Preflight fixed source directories and discovered paths before any existing loader or buildDocRoutes adapter runs. Add gotcha-directory, JSON-sidecar and Markdown-body outside-root symlink fixtures through collectInputs and actual CLI, asserting exit 1 and no content disclosure; malformed gotcha JSON likewise exits 1 without parser excerpts. Registry-loader and docs-route-builder paths must not bypass preflight.
- [ ] **Verification:** direct source suite plus existing doc-context and landing doc-link/split suites. Known-bad outside-root/symlink cases must fail without returning file contents; Windows symlink cases need a functioning junction or an explicit platform limitation, never a silently skipped security claim. Commit and checkpoint.

## Task 3: Extract events without executing application code

**Files:** create `tests/knowledge-graph/events.js`; extend `sprint-150-kg-sources.test.ts`.

- [ ] Before code, fixtures assert exact observations for direct and aliased `publishEvent`, string/no-substitution template names, routed register handlers and Bull dedicated add/process sites. Comments, log text, template dictionaries and type unions contribute zero observations.
- [ ] Read actual `packages/shared/events/routes.ts`, consumer/publisher modules, request completion dispatcher and all service event call sites. Build the adapter grammar from those files. Bind imports/receiver variables; do not count an unrelated `.add`/`.process` or local same-named function as transport.
- [ ] Extract route/dedicated/drop declarations statically. Resolve dedicated unnamed `.process(handler)` through its queue variable and the dedicated event mapping; classify dispatcher fanout as transport evidence, not multiple application publications. Cover the endorsement and directed outbox paths explicitly. Preserve fanout consumer identities from source.
- [ ] Dynamic names outside known forwarding adapters produce located coverage warnings; forwarding adapters resolve to caller observations. An unrecognized transport shape cannot silently disappear: report its site and `complete:false`. Do not weaken the existing S133 blocking event gate.
- [ ] **Verification:** direct source suite with missing dedicated publisher/consumer, alias, dynamic and unrelated-call fixtures. Independently enumerate all live production publish/subscribe sites; attach any unresolved inventory to the handoff. Commit with focused evidence.

## Task 4: Extract documents, schemas, public pages and demo identities

**Files:** create `tests/knowledge-graph/documents.js`; extend source and graph tests.

- [ ] Write failing fixtures: emoji/emphasis Status lines, header Accepted plus later Implemented amendment, phase qualifiers, unknown statuses; bare/Markdown Related ADR references, duplicate ADR numbers, absent/case-wrong/fragment-wrong target, and wrong label with valid identity. Assert exact diagnostics and original evidence lines.
- [ ] Implement header-only canonical status and index parsing; never use the first status-looking word anywhere in the body. Retain raw detail. Use selector inventory to resolve number uniqueness and tracked path case. Resolve Markdown heading fragments locally without network access.
- [ ] Parse registry endpoint objects, method-prefixed strings and bare strings. Fixture `["/thing", "GET /thing", {method:"POST",path:"/thing"}]` yields distinct UNKNOWN/GET/POST endpoint IDs, `null`/GET/POST method attributes and exactly one ENDPOINT_METHOD_UNKNOWN diagnostic. Retain raw declaration; never invent a method or merge these nodes.
- [ ] Load gotchas with existing API; bugs with explicit raw/normalized labels and fix evidence; schemas from static migration declarations plus registry service ownership. A shared schema can have multiple explicit owners, `all` remains wildcard metadata, and SQL role ownership is never inferred.
- [ ] Production docRoutes come from `buildDocRoutes()` via the root-declared tsx loader; fixture build inputs supply fixture routes. Read actual source concepts/guides; generated JSON is secondary and its absence/staleness warns. Do not generate docs during extraction or copy the generator's route lists.
- [ ] AST-extract only expectation keys/kinds/descriptions from the manifest's actual expectedBehaviors array reference. Fixture includes executable top-level code that would create a sentinel if imported: sentinel stays absent. Assert no people/emails/UUIDs/subjects in output, no inferred demonstrates edges, and all expectation identities present.
- [ ] **Verification:** direct source and graph suites; positive extracted node identities for every family, deliberate absent/stale generated JSON, malformed source and wrong-target cases. Commit; update handoff after at most three tasks since last checkpoint.

## Task 5: Assemble deterministic graph and advisory comparisons

**Files:** create `tests/knowledge-graph/build.js`; extend graph suite.

- [ ] Write a compact fixture spanning every source family. Pin exact sorted nodes/edges/evidence/coverage; duplicate observations merge evidence, duplicate incompatible identities diagnose, and unresolved references never create synthetic real nodes or dangling edges.
- [ ] Implement `collectInputs`, ontology validation and `buildGraph`. Sort/dedupe according to spec; stabilize across shuffled input enumeration and CRLF. Preserve non-ASCII descriptions but exclude raw source text and timestamps.
- [ ] Add both-way registry event comparisons, dependency existence/self-reference checks, Related resolution, index/header base-status comparison, vocab and extraction-coverage diagnostics. Assert fixture codes/messages/evidence, not only warning counts. Show intentional dropped `match_accepted` without a missing-consumer false alarm.
- [ ] Live graph smoke test compares complete inventories by identity to independent source enumeration, with no pinned stale counts or shadow list. Live semantic warnings are allowed; graph structural integrity is required.
- [ ] **Verification:** direct graph/source suites; mutate one registry publisher and subscriber in fixtures, add `all` dependency and wrong index status, and prove the named warnings appear. Two serialized builds of the same inputs must be byte-identical. Commit.

## Task 6: Deliver CLI with explicit exit and output contracts

**Files:** create `scripts/kg-build.js`, `tests/knowledge-graph/cli.js`, `tests/regression/sprint-150-kg-cli.test.ts`; modify root package.json script and `.gitignore` only as specified.

- [ ] Write real-process tests before CLI code: build writes exactly graph.json in fixed ignored directory; check writes nothing; semantic findings exit 0; malformed required input/failed git enumeration exit 1; unknown command exits 2. CLI test fixtures copy minimal trusted tool modules into a disposable repo and stage their fixture inputs; no flag allowing arbitrary production output.
- [ ] Launcher uses `spawnSync(process.execPath, ['--require','tsx/cjs', cliPath, ...args], {cwd:repoRoot,...})`, no shell; preserve child status/signal failures. Resolve the root toolchain from the root workspace. Test invocation from outside repo cwd and paths with spaces/metacharacters.
- [ ] Print counts and completeness even for zero findings. Reject unsupported arguments. Keep artifact writes separate from source reads; no manifest/service import. No mutation on check and no output artifact after failed extraction.
- [ ] Add `"kg": "node scripts/kg-build.js"` to root scripts only; prove dependency/override/lockfile sections unchanged. Add only `/docs/generated/knowledge-graph/` to ignore rules.
- [ ] **Verification:** direct CLI suite plus `npm run kg -- check`; stage new inputs first. Two `npm run kg -- build` runs yield identical graph bytes and no tracked changes. Record warning inventory, not a claim of zero drift. Commit/checkpoint.

## Task 7: Reconcile the proposal defects and ADR index

**Files:** registry, shared routes/test, notification subscriber/new service test, relevant documentation and ADR-101 listed in File Map; ADR README.

- [ ] Before changing runtime code, write notification `tests/tdd/sprint-150-event-retirement.test.ts`: spy the real subscriber's registration boundary (external queue/DB side effects mocked, registration logic real); capture all registered names, assert exact remaining routed set and no `karma_awarded`; dedicated completion/directed registration remains. Run red on current code. Read service and shared context in full first.
- [ ] Remove dormant karma handler, route key and registry subscription together; adjust exact shared route expectations. Preserve unrelated templates/types and all actual notification paths. Update CONTEXT/README/ADR-101 retirement documentation with current evidence. No publisher or milestone feature is added.
- [ ] Reconcile every registry service's event arrays against the scanner and existing S133 gate. Document `match_accepted` and other declared drops; template existence is not an active subscription. If the scanner and S133 disagree, investigate source before changing registry or either gate.
- [ ] Replace simulation dependency wildcard with exactly the verified direct HTTP service dependencies named in the spec. Search the complete simulation source for additional clients before editing; record source evidence if the proposed set needs correction. Do not touch its actions, weights, fixture contents or runtime. Regenerate service analysis and its local README through the original generator, reviewing unrelated churn.
- [ ] Normalize the six ADR index base-status discrepancies to canonical headers (007,016,019,029,032,042), preserving phase caveats. Leave record/amendment statuses unchanged without deployment evidence. Add exact mutation fixtures for the advisory comparison; do not add a new blocking live zero-mismatch gate.
- [ ] Promote only this new green service test explicitly to its regression directory. Search removed registration references and update the documentation claims that remain misleading; do not delete template support because it shares a name.
- [ ] **Verification:** new notification regression suite, shared routes suite, direct S133 event-route gate and graph/source suites. Existing notification templates still pass. Confirm git diff contains no simulation behavior, dependency or migration changes. Commit and checkpoint.

## Task 8: Wire checks into final verification and CI

**Files:** `scripts/pre-commit-check.sh`, `.github/workflows/ci.yml`; extend CLI/wiring suite.

- [ ] Write wiring tests first: CI invokes `node scripts/kg-build.js check` after npm ci; final pre-commit script calls it directly once. Synthetic semantic warnings exit 0 through both actual shell/wiring paths; operational failure is preserved. Existing `npm test` remains mandatory and there is no global error-swallowing flag.
- [ ] Insert the check after clean index/tree validation in final pre-commit and after installation in the backend CI job. Keep pre-push hooks unchanged. Test the original shell script in a disposable repo/process fixture rather than running a full local suite for every fixture.
- [ ] Existing security gates, CodeQL policy and doc-context drift policy are untouched. New graph tests block on implementation regressions only; the live semantic warning inventory does not block.
- [ ] **Verification:** direct CLI/wiring suite with a named injected unknown dependency, known clean fixture and failed read. Inspect workflow indentation and parse it with tests-workspace YAML parser. Commit.

## Task 9: Publish the architecture and contributor/public explanation

**Files:** allocated new ADR, ADR README, generator ADR_GROUPS, concept/guide source and landing generated output; IDEAS dispositions.

- [ ] Use the maintainer-allocated ADR number recorded in Task 1. Start from template, `## In plain words` first; describe evidence, advisory semantics, static parsing and A/B/C boundaries. New record remains Accepted until deploy verification. Add index and ADR_GROUPS slug.
- [ ] Update existing how-karmyq-learns concept and testing guide with purpose, commands, example warning and explicit limitations. Do not promise impact queries, inferred semantics, demo verification or blocking drift checks in A.
- [ ] Append input dispositions to IDEAS, referencing this spec's table and verified current state. Do not rewrite the historical proposal or another agent's content; PR 348 conflict requires maintainer routing rather than independent conflict resolution.
- [ ] Regenerate landing docs with `npm run generate-docs --workspace=karmyq-landing`. Stage intended generated new pages explicitly; review diffs against authored sources and discard only unrelated generated timestamp/HEAD noise using the pre-generation staged snapshot. Never blindly restore uncommitted authored work.
- [ ] **Verification:** existing landing link/split/format and root doc-context gates directly; source readability check; generated new ADR route and nav exist and point to authored content. No UI visual claim. Commit/checkpoint.

## Task 10: Close context feedback and end-to-end regression coverage

**Files:** scripts/tests local context, affected service/shared context and registry notes; three root graph regression suites; handoff.

- [ ] Reconcile context updates with actual implementation. Explain why parser imports belong to tests workspace and how root's loader uses declared tsx. Document read-only fixture handling and all exit codes.
- [ ] Run one end-to-end temporary-repo fixture through the actual launcher: correct graph → injected registry mismatch/bad Related/index status/unknown dependency each warns with evidence and exits 0 → unreadable input exits 1 → restored fixture green/complete. Fixture does not require live DB, Docker, Redis or network.
- [ ] Fill acceptance ledger below with real test names, commands and tested commits. Every deferred input is labeled deferred, never counted as implemented. Every unsupported scanner site is listed and completeness qualified.
- [ ] **Verification:** all three direct root graph suites and promoted service test, then `npm run kg -- check` against staged real inputs. Inspect graph for raw source, emails and runtime values; confirm only expected ignored artifact writes. Commit.

## Task 11: Four SDLC gates and adversarial compliance review

**Files:** entire branch diff and evidence ledger; no implementation changes by Codex reviewer.

- [ ] **Testing:** TDD red/green evidence and affected direct regression suites recorded. Full unit/regression belongs to Task 12 once, with normal hooks retained.
- [ ] **/simplify:** one full-diff pass, calibrated to this tool's size; remove duplicate selectors/parsers and unnecessary graph semantics.
  **Verification:** written findings/dispositions against actual diff; no repeated per-task full review.
- [ ] **/code-review:** Codex adversarial review of spec → plan → implementation → tests, including the Review Focus cases. Findings identify acceptance ID, source evidence, a reproducer and expected behavior. Kimi fixes confirmed findings via review-response; re-review changed requirements.
  **Verification:** no unresolved correctness finding; no silently weakened acceptance criterion; all A1–A8 mapped to actual behavior/tests.
- [ ] **/security-review:** Codex checks static-only extraction, symlink/path boundaries, output confinement, no shell interpolation, sanitized diagnostics, no manifest execution and no dependency/live-data operations.
  **Verification:** dangerous-input cases demonstrably fail; real findings fixed, false positives justified in writing. Do not dismiss CodeQL alerts without maintainer authorization.
- [ ] Review the full diff against origin/master, including carried records. Kimi records Codex-only gates pending and continues to Task 12 final checks/PR draft, without an intermediate approval stop. At that single clean tested pre-PR checkpoint, transfer editing ownership to Codex for review. Review findings go back to Kimi for fixes and the affected verification steps; Kimi must not mark Codex gates passed merely because tests pass. Remain before PR creation throughout this loop.

## Task 12: Final verification, clean handoff and stop before PR

**Files:** handoff and a PR draft built from `.github/pull_request_template.md` when execution finishes; no PR opened.

- [ ] Run affected TypeScript checks (`npm run type-check --workspace=@karmyq/shared`; `npm exec --workspace=karmyq-notification-service -- tsc --noEmit`; landing type check if generator changes affect it). Node `.js` modules get syntax checks plus behavioral suites. No blanket root tsc claim for files it does not include.
- [ ] Stage intended files; run `/pre-commit-check` once at final verification (`bash scripts/pre-commit-check.sh`). Retain normal git hooks. Exit 0 means commit; fix actual failures and follow skill retry policy. Intermediate tasks do not invoke this full check.
- [ ] At a clean committed execution HEAD, run/retain complete unit + regression evidence with command, SHA, exit, cache and limits. A staged parent-SHA pre-commit run is not same-HEAD evidence for future reuse. Avoid redundant runs when clean exact-HEAD evidence already qualifies; run `npm test` if it does not. Any later change needs fresh qualified evidence.
- [ ] Codex process-reviewer judgment runs once on whole branch, using actual evidence and checking tier placement/docs/ledger. If Codex has not reviewed yet, state this as the first review action, not a pass. No PR until review gaps are fixed.
- [ ] Reconcile handoff with `gh pr list`, current branch and origin/master log. Prepare all PR template sections with lane `codex` (Codex-owned review lane, Kimi identified as executor); do not expand CI lane vocabulary without authorization. Keep the draft local/in handoff until authorized PR creation.
- [ ] **STOP:** clean committed branch, tests/evidence attached, next prompt for Codex adversarial review, **before `gh pr create`**. Do not merge, deploy, bump a release version, run demo operations or begin B. A later shipping instruction resolves release version/merge slot.

## Acceptance ledger to fill during execution

| Spec ID | Tasks | Required tests/evidence | Execution result |
|---|---|---|---|
| A1 | 1,4,5 | Ontology invalid-shape fixtures; exact vocabulary/status cases | Pending Kimi |
| A2 | 2–6 | Independent inventory identities, every source family, deterministic CLI bytes | Pending Kimi |
| A3 | 3–5 | Exact evidence, no dangling edges, explicit unresolved/dynamic sites | Pending Kimi |
| A4 | 5,6,8 | Real CLI 0/1/2 exits and actual CI/pre-commit warning propagation | Pending Kimi |
| A5 | 7 | Runtime registered set, S133 gate, simulation caller inventory, documented drops | Pending Kimi |
| A6 | 2,4,7 | Shared selector parity, six index dispositions, canonical header vs amendment fixtures | Pending Kimi |
| A7 | 9,10 | Allocated ADR, source docs, generated route/nav/link/format evidence | Pending Kimi |
| A8 | 11,12 | Codex adversarial findings/dispositions, four gates, exact-HEAD ledger, clean tree | Pending Codex/Kimi |

For each result append actual test name and tested SHA, command, exit, cache state and limitations. No metric here is satisfied by a filename, a mocked checker, a count floor or a narrative claim alone.
