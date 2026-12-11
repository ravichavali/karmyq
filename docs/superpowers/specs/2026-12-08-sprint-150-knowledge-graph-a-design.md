# Sprint 150: Knowledge graph Sprint A — Design Spec

**Date**: 2026-12-08
**Status**: Approved by maintainer 2026-12-08, including the final N1/N2 clarifications below; ready for Kimi execution
**Version**: base v11.123.0; derive the release version from origin/master when authorized to ship
**Sprint Branch**: `agent/codex/sprint-150-knowledge-graph-a`
**Roles**: Codex plans and reviews; Kimi executes. Execution ends before PR creation, ready for Codex review.

## Overview

The repo describes the same decisions, services and events in several places. Those descriptions can disagree while looking authoritative. Sprint A builds a local, typed inventory with evidence for each fact and warns when the sources disagree. It does not decide whether a historical deployment happened or whether a public explanation is true.

The graph is a generated developer artifact, not a database or a product graph. It reads checked-out source files without importing service modules, contacting services, querying a database or running the curated demo. New semantic drift checks advise only. Existing security and correctness gates retain their blocking behavior.

### Core principle: Every relationship has evidence

An explicit source declaration supports each edge; an unresolved or ambiguous declaration produces a diagnostic rather than an invented relationship.

## Sequence and authority

- Sprint 149 shipped v11.123.0; its closeout is recorded in the carried archive `.claude/handoff/archive/2026-12-08-sprint-149-pr-b-adr-rewrites-SHIPPED-v11.123.0.md`.
- The maintainer confirmed knowledge graph A → B → C in this session (2026-12-08), following the original order at `docs/IDEAS.md:1317`.
- The maintainer also confirmed the extension proposed at `docs/IDEAS.md:1395`: site review/shared tokens → site redesign → community skins → belonging-graph redesign. Combining site review and redesign remains undecided; keep them separate.
- B owns impact queries, bootstrap/hook integration, public `describes:` declarations and ADR tag grouping (`docs/IDEAS.md:1157`). C owns demo-to-concept curation, generated CONTEXT sections, metric definitions and promotion of advisory checks (`docs/IDEAS.md:1168`).
- This is one product PR carrying the two Sprint 149 records commits `b40c8f3e` and `f38ff283`. No separate records PR or master push.
- The maintainer authorized the next available ADR number on 2026-12-08. The current record inventory ends at ADR-107; the only open PR (#348) changes IDEAS only. Allocate **ADR-108**, `docs/adr/ADR-108-repository-knowledge-graph.md`, under that explicit authorization; recheck for a collision before creation.

## Approaches

**Proposed: an in-process Node launcher with the parser/graph engine owned by the existing test workspace.** `scripts/kg-build.js` registers root-declared `tsx/cjs/api`, calls `cli.main()` with argv and sets `process.exitCode`; no child process or shell is needed. The installed API returns an unregister function (`node_modules/tsx/dist/cjs/api/index.d.cts:20`). The loader permits importing the existing, main-guarded docs generator and test helpers without generating docs (`scripts/generate-docs.ts:1026`). The test workspace already declares `typescript` and `yaml` (`tests/package.json:64`). Extract and improve the existing S133 scanner in one tests-owned module used by both S133 and the graph; do not build an independent event scanner or advisory registry-event comparison. Root scripts import no undeclared parser package. The tradeoff is that the developer tool needs installed development dependencies.

A root script importing hoisted parsers would violate the dependency contract. Adding parser dependencies is excluded by the maintainer. A new handwritten TypeScript/YAML parser would add a second language implementation and weaker source discovery. A graph database, RDF/OWL and MCP server add infrastructure that Sprint A does not need.

The maintainer approved finalization on 2026-12-08 ("I am okay to finalize this"), following Claude's re-review. That approval covers this design with N1's explicit blocking-scanner rule and N2's complete helper-consumer verification. Kimi may execute the plan; Codex remains the reviewer. PR creation, merge/deploy and excluded operations remain outside this approval.

## Acceptance contract

| ID | Requirement | Evidence required before review |
|---|---|---|
| A1 | Controlled vocabularies and typed ontology | Real YAML parses; invalid/unknown types are rejected by schema validation; fixtures cover legacy status qualifiers and event exceptions |
| A2 | Deterministic graph from every source family below | Two builds have identical bytes; inventory identities match independent source enumeration, including direct children of `src/` |
| A3 | Evidence-backed edges and honest gaps | Exact file/line provenance; unresolved declarations produce diagnostics; no dangling edges or fabricated semantic links |
| A4 | Advisory drift checks in CLI, final pre-commit check and CI | New semantic drift is named and exits 0, with escaped CI annotations; S133 remains the single blocking registry-event comparison; unreadable/malformed required inputs exit 1 |
| A5 | Three proposal defects reconciled against current code | Dormant karma route retired consistently; intentional match_accepted drop documented; simulation dependencies name verified services |
| A6 | ADR metadata consistency | One selector, explicit disk/index discrepancy warnings, advisory header/index comparison; five safe index corrections, ADR-032 unchanged pending its evidence-backed amendment |
| A7 | Public and contributor documentation | Updated source concept and testing guide, regenerated landing outputs/navigation, architectural ADR using allocated number |
| A8 | Planned behavior survives adversarial review | Requirement-to-task/test matrix, negative fixtures, evidence ledger, four quality gates and clean pre-PR handoff |

## Data model and CLI

No SQL migrations, API changes or frontend application changes. `docs/ontology.yaml` defines `formatVersion: 1`, node types, allowed edge endpoints and vocabularies. YAML is data only; use `parseDocument` and inspect both errors and warnings before conversion. Unresolved tags produce a warning rather than an exception in installed yaml 2.9.1; any parse warning (including TAG_RESOLVE_FAILED), parse error, unsupported explicit tag, duplicate key or invalid shape is an operational input error. Include an explicit `!custom` test; do not rely on `parse()` throwing.

`npm run kg -- build` computes the graph and writes only ignored `docs/generated/knowledge-graph/graph.json`. `npm run kg -- check` computes the same graph/diagnostics without writing. Unknown commands exit 2. No `impact` command this sprint. A successful run prints per-family counts, warnings and a completeness summary even when there are no findings. Missing families must never print an unqualified clean result.

Graph shape:

```text
{ formatVersion: 1, nodes: Node[], edges: Edge[], diagnostics: Diagnostic[], coverage: Coverage[] }
Node = { id, type, label, attributes, evidence: Evidence[] }
Edge = { from, type, to, evidence: Evidence[] }
Evidence = { path: repo-relative POSIX path, line: positive integer }
Diagnostic = { code, severity: "warning", message, evidence: Evidence[] }
Coverage = { family, files: sorted repo-relative paths[], records: number, complete: boolean }
```

IDs are stable: `service:<registry-key>`, `event:<literal-name>`, `schema:<name>`, `adr:<zero-padded-number>`, `bug:BUG-NNN`, `gotcha:<slug>`, `path:<repo-path-or-glob>`, `concept:<source-slug>`, `endpoint:<service>:<METHOD>:<path>`, `page:<public-route>`, `demo-story:<expectation-key>`, `pr:<number>`. A migration is evidence for a Schema node, not a deployed-state assertion. Sort nodes by ID, edges by `(from,type,to)`, all evidence by `(path,line)`, diagnostics by `(code,first-evidence,message)`, coverage by family. Dedupe by those identities while merging evidence. Exclude timestamps, absolute paths, HEAD and working-directory-specific fields from graph bytes. Normalize CRLF for parsing; locations are source line numbers.

Endpoint declarations may be objects, method-prefixed strings or bare path strings (`services/registry.json:20`). Objects and strings with an explicit GET/POST/PUT/PATCH/DELETE/OPTIONS/HEAD retain that uppercase method. A bare path uses `UNKNOWN` in its ID and `method:null` in its attributes, retains the raw declaration, and emits `ENDPOINT_METHOD_UNKNOWN`. Never infer a verb from a route name. Unknown, GET and POST declarations for the same path remain three distinct nodes. Malformed endpoint shapes are required-input errors; absence of a declared method is advisory metadata uncertainty.

Edge types: `depends-on` Service→Service; `publishes`/`subscribes` Service→Event; `owns` Service→Schema; `provides` Service→Endpoint; `related-to` ADR→ADR; `governs` ADR→Service|Concept; `supersedes` ADR→ADR; `fixed-by` Bug→PR; `scoped-to` Gotcha→Path; `see-also` Gotcha→Gotcha; `realized-by` Concept→Endpoint; `describes` PublicPage→Concept|ADR; `demonstrates` DemoStory→Concept|ADR. Reserve the last semantic relationships when no source explicitly declares them; do not guess from keywords. In A, page-to-own-source links and declared ADR references are useful even if later semantic edge kinds have zero instances.

## Source contracts

| Family | Source and extraction | Limits and diagnostics |
|---|---|---|
| Services/endpoints | `services/registry.json`; reuse an import-safe `loadRegistry(rootDir)` extracted from `scripts/generate-service-context.js:13` | Validate keys/arrays before use; dependencies are literal service names; API `consumes` strings remain raw metadata until service ownership is explicit |
| Event observations | Extract S133's scan (`tests/regression/sprint-133-pr-q-event-routes.test.ts:46`) into the single shared `tests/knowledge-graph/events.js`; both gate and graph consume it | Include indexed production TS/JS/direct src children. Upgrade parsing and change S133's subscription comparison from declared routes (`:93`–`:96`) to observed handler facts, also validating declared dedicated consumers against observations. Preserve every negative scenario/violation expectation; normalize synthetic fixture bindings when needed. Graph links only project shared facts, never rescan or compare registry events |
| ADRs | Shared ADR filename rule, applied to the indexed source inventory for graph facts and to disk for publisher observations (`scripts/generate-docs.ts:215`); metadata before plain words; ADR README index | Git inventory is authoritative for graph source eligibility. Compare disk/index sets explicitly; warn ADR_DISK_ONLY/ADR_INDEX_ONLY. First header status is canonical metadata, not evidence of historical deployment; ambiguous/missing references warn, never create a dummy ADR |
| Gotchas | `scripts/gotcha-registry.js` `loadRegistry`, `validateSchema`, scope/see_also data (`:15`, `:51`, `:537`); add an optional indexed safe-reader mode | Existing loader reads directly, so wrapping its output is insufficient. In graph mode enumerate only indexed sidecars, read JSON/Markdown through the safe reader, sanitize parse errors and make malformed JSON operational exit 1. Preserve the default API's behavior for other callers; never execute gotcha commands |
| Bugs | Every BUG section in `docs/BUGS.md` | Preserve raw status/severity/area text; normalize explicit labels only, otherwise `unknown`. PR links/numbers count as fixed-by only in explicit fix evidence, not unrelated discussion. No severity inference |
| Schemas | Static migrations, registry `database_schemas`, infrastructure schema documentation | Migrations show declared schema presence, not runtime ownership or SQL role ownership. Registry supports service-owner edges; preserve shared owners. `all` is a wildcard, never a Schema node. Mark reserved federation using its explicit source; do not invent a service owner |
| Concepts/public pages | Indexed concept/guide sources and `buildDocRoutes(rootDir)` adapted from `scripts/generate-docs.ts:227`; generated JSON is a secondary observation | Preserve generator defaults, add an optional root for fixtures. Disk routes describe publisher discovery; only indexed, present sources create graph facts/page links. Report ADR set discrepancies separately. Missing/stale output warns without building it; ignore timestamps/commit stamps |
| Demo stories | AST read of `CURATED_EXPECTATIONS` and its `expectedBehaviors` reference (`services/simulation-service/src/fixtures/curatedDemo/manifest.ts:500`, `:538`) | Extract only key/kind/description and evidence. Fictional persona/community names already present in those fields are allowed. Exclude subjects, person/community fixture objects, emails and UUIDs. Never import/compile the manifest. A key is identity, not demo verification; semantic links wait for C |

Extend `tracked()` in `tests/regression/helpers/workspaces.ts:44` with one shared NUL-delimited, root-parameterized implementation; preserve existing callers. `listSources(rootDir)` filters that inventory, never runs a second git file lister. New inputs are staged before real-repo checks. Fixture APIs accept a root and explicit inventory; CLI root is derived from its own location. Never walk `.git`, node_modules or arbitrary output. Validate realpath containment and reject symlink escapes without echoing contents or credentials. Generated JSON is read-only input; graph output is separate and excluded from discovery.

After modifying that shared helper, run **all nine current blocking consumers directly before the Task 2 commit**, in addition to the new source and landing suites. Inventory their call sites at execution time so a new consumer cannot be omitted; the current exact file list and command are in Task 2. Do not wait for Task 12 to discover a helper regression.

Use the shared filename selector in both modes: graph ADRs come from indexed paths, while the generator retains its existing disk behavior. `ADR_DISK_ONLY` identifies an untracked/on-disk ADR excluded from graph facts; `ADR_INDEX_ONLY` identifies an indexed ADR absent on disk, omitted from parsed nodes with ADR coverage marked incomplete. These presence mismatches warn and exit 0 rather than silently changing authority. A present but unreadable, unsafe or malformed source remains operational exit 1. Do not fabricate a status for an absent file. `buildDocRoutes(rootDir = ROOT)` and its directory helpers use the supplied root consistently; graph compares its disk ADR routes with indexed ADR eligibility before minting public-page links. Test both differences without requiring staging as a hidden correctness precondition.

Preflight fixed source directories and discovered file paths before invoking reused readers, including docs/ADRs/gotchas and registry paths used by the docs route builder. Extend the registry and gotcha loaders compatibly to accept the graph's indexed inventory/safe-read callback; do not let a reused helper bypass containment. A gotcha directory, JSON sidecar or Markdown body symlink pointing outside the fixture root must fail through the real collection/CLI path without disclosing its contents. Loader read failures propagate as operational failures; JSON syntax diagnostics in graph mode name only a code/path/line, never the parser exception text or input excerpt.

## Approved taxonomy decisions

- New event names use `lower_snake_case` (`^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$`). Keep the two existing `community.config.created`/`community.config.updated` wire names as explicit legacy exceptions with evidence, not global dotted-name permission. Do not rename runtime events in this sprint.
- ADR base statuses: `proposed`, `accepted`, `implemented`, `superseded`, `deprecated`. Normalize case, emphasis, leading emoji and trailing qualifiers; retain raw text and phase/amendment qualifiers. `partially implemented` is a legacy alias only where present. Correct index entries 007, 016, 019, 029 and 042 to their headers, preserving phase explanations. **Defer ADR-032:** its header is Accepted but its conclusion reports phases 1/2 deployed (`ADR-032:3`, `:554`; `docs/IDEAS.md:1680`). Leave both header and index unchanged until an evidence-backed amendment or explicit maintainer decision; retain the visible mismatch warning without a suppression entry.
- Bug severities: `critical`, `high`, `medium`, `low`, `unknown`. Proposed severity stays proposed metadata. Areas: `security`, `auth`, `community`, `request`, `reputation`, `notification`, `messaging`, `social-graph`, `cleanup`, `geocoding`, `simulation`, `frontend`, `mobile`, `landing`, `infrastructure`, `ci`, `docs`, `unknown`. Preserve raw labels; absent area is unknown, never a guessed mapping. These are vocabulary definitions, not a BUGS.md rewrite or triage.

## Advisory checks and exit contract

1. Related metadata targets resolve: number identity, exact indexed path/case and fragment when supplied. Label/title mismatch differs from a missing target. External references are retained without network verification.
2. Every service dependency names a registry service. Pseudo-service `all`, unknown strings and self-dependencies warn. Missing required registry structure is operational error.
3. ADR header/index base statuses agree, with qualifiers preserved. Keep this deliberately advisory in A: ADR-032's unresolved evidence conflict remains a real finding, not an allowlisted false positive. Consider blocking only after evidence-backed amendments settle remaining findings, in C as originally scoped.
4. ADR disk/index presence, taxonomy, unresolved extraction and schema/public-output gaps produce named evidence-backed warnings.

S133 alone performs the **blocking** registry-event comparison and routing checks using the shared scanner. Do not duplicate it as an advisory graph check; source-reader coverage diagnostics are not a second registry comparison. Retain and strengthen existing fail cases when upgrading the scanner.

### Approved S133 classification policy (N1)

**This sprint deliberately adds a blocking rule:** every Bull-bound publisher/handler candidate must resolve to a known event transport or a verified same-service work queue. Unresolved queue identity, handler shape or transport classification produces `UNCLASSIFIED_QUEUE_SITE` in shared facts and fails S133; it is never silently skipped. The graph can display the same located coverage diagnostic as advisory, but the final verification/CI still runs S133 and blocks. Unrelated non-Bull methods are excluded by binding evidence, not by guessing from `.add`/`.process` spelling.

Known event transports take precedence over locality. In particular `karmyq-completion-dispatch` is an event dispatcher even though its publisher and dispatcher handler both live in request-service. Resolve named literal constants (and equivalent imported constants) and finite templates without executing source:

- `ENDORSEMENT_QUEUE = 'karmyq-skill-endorsement-social-graph'` is currently declared locally in both auth and social-graph (`services/auth-service/src/events/endorsementEvents.ts:10`, `services/social-graph-service/src/events/subscriber.ts:15`), used at `:18`/`:16`; do not misdescribe the current declarations as imports. Test an imported-constant fixture too.
- `TARGETS = ['reputation','notification','social-graph']` and the queue template in `services/request-service/src/events/completionEvents.ts:3`, `:20` resolve to exactly three completion target queues. Fanout is transport evidence, not extra application publication; dispatch itself remains a known event transport.

A queue with all observed producers and consumers in one service, **and no event-transport role**, is internal work rather than an inter-service event. Declare reviewed internal intent in ontology `internalWorkQueues: [{name, service}]`, and have the shared scanner verify the complete producer/consumer census against it. Neither name alone nor same-service coincidence is an exclusion. Unknown, stale, conflicting or cross-service declarations fail S133; a new unclassified queue needs a reviewed declaration or transport adapter, not silent skipping. Both S133 and the graph use this one ontology policy and the same scanner facts.

Current source-backed internal queue inventory:

| Queue | Owner | Producer | Consumer | Treatment |
|---|---|---|---|---|
| `karmyq-community-evolution` | reputation-service | `services/reputation-service/src/services/trustEvolutionService.ts:20` constructor, `:152` unnamed add | `services/reputation-service/src/events/subscriber.ts:36` constructor, `:37` unnamed handler | Internal work; exclude from Event nodes/edges and registry event subscriptions, retain census evidence in shared internal-queue facts |

The current inventory follows a complete service/shared queue-site search, not a blanket queue-name exemption. Tests must show this real internal pattern is accepted without event facts; the known dispatcher/constants/fanout resolve; an unresolved Bull handler fails S133; and a producer added in another service invalidates the internal declaration.

When `GITHUB_ACTIONS=true`, emit each graph diagnostic as a GitHub `::warning file=…,line=…::` annotation in addition to the summary. Escape percent/CR/LF in message data and percent/CR/LF/colon/comma in annotation properties; normalize relative filenames and keep diagnostics single-line. Annotation bytes are presentation only and do not alter graph bytes or exit codes. Test warning text/path characters that could otherwise inject another workflow command.

Semantic findings return 0; invalid invocation returns 2; unreadable/malformed required input, failed git inventory, parser failure or unsafe path returns 1 and no success banner. Partial extraction must identify `complete:false`; syntax failures cannot masquerade as complete. Real CLI tests prove all three exits. Existing gates retain blocking status and every original protected invariant (`tests/regression/sprint-133-pr-q-event-routes.test.ts:70`; `.github/workflows/ci.yml:36`); shared-scanner improvements strengthen actual-handler coverage without relaxing rules. Graph tests enforce implementation/wiring, not a zero-warning live repository. No broad continue-on-error or error swallowing hides operational failures.

## Three registry problems: evidence and approved resolution

1. **Unpublished karma_awarded.** Current handler exists (`services/notification-service/src/events/subscriber.ts:117`), route exists (`packages/shared/events/routes.ts:18`), and notification CONTEXT calls it future (`:515`). Retire that dead registration, its route key and registry subscription together. Keep notification templates/type support used independently of event transport. Amend ADR-101 to record retirement; update shared/notification/reputation descriptions that imply an active publisher. Do not create a new karma publisher or milestone behavior. The existing routed-consumer set test must still pass with every remaining handler.
2. **Published events without consumers.** `match_accepted` is deliberately in `UNCONSUMED_EVENTS` (`packages/shared/events/routes.ts:47`); its template at `services/notification-service/src/templates/notificationTemplates.ts:67` is not a subscription. Reconcile all registry event sets to actual observations, document intentional drops and correct the stale proposal premise. Do not add notifications or consumers just to eliminate a warning. Preserve dedicated transport distinctions.
3. **Simulation depends on all.** Replace its dependency wildcard (`services/registry.json:1196`) with auth, community, request, reputation, messaging and social-graph. Simulation's default API base is one gateway (`services/simulation-service/src/config/default.json:38`); prove owners through nginx routing (`infrastructure/nginx/nginx.conf:154`, `:172`, `:178`, `:220`, `:258`, `:311`), paired with client call sites. `/matches`, `/offers`, `/providers` and `/collectives` also route to request-service (`nginx.conf:184`, `:190`, `:208`, `:214`). `getDashboard()` at `api-client.ts:307` is unused and its `/feed/dashboard` path lacks an nginx route; it is **not** dependency evidence. Leave that unused method unchanged. Add the missing `postgres` infrastructure dependency, evidenced by `db-user-loader.ts:19` and `simulator.ts:21`, without connecting to it. Do not reinterpret API/schema wildcards as services.

Manually update only simulation's README dependency sections and the reverse-consumer lists/counts in the six named services' `.claude/README.md` files, deriving counts from the edited registry. Preserve handwritten sections. **Do not run the all-services context generator:** it rewrites every non-deprecated README (`scripts/generate-service-context.js:342`). `npm run analyze:services` may regenerate local ignored analysis reports for inspection; `services/dependency-graph.md` and `services/impact-analysis.md` are untracked/ignored (`.gitignore:142`), not PR deliverables and never force-added. Correct the stale karma publisher/event descriptions in `docs/ARCHITECTURE.md:152` and `:331` as part of the retirement's documentation feedback.

## Sprint 149 input disposition

Inputs are `docs/IDEAS.md:1480` and `:1675`, not blanket authorization to rewrite ADR history.

| Input class | Sprint A treatment |
|---|---|
| Header/index discrepancies and duplicated ADR file selectors | Normalize vocabulary; correct five safe index statuses, defer ADR-032 visibly; one selector plus disk/index diagnostics and deliberate advisory comparison |
| Missing Related documents/ADR-026, wrong ADR labels, moved targets | Detect explicit metadata references; retain actual unresolved warnings. Existing whole-body doc-link gate still owns ordinary Markdown links. Correcting unrelated history is deferred |
| Claims of deployment, stale Accepted/Proposed statuses, amendment statuses, deployment-pending claims | Retain raw values and link evidence; a separate evidence-backed amendment is required. No status promotion from git ancestry or prose alone |
| Numerical/schema/JWT samples, contradictory governance/privacy/defaults, ADR-106 decision numbering, stale runtime templates and source pointers | Leave factual/policy amendments for maintainer-scoped follow-up. Graph extraction does not settle contradictions. In particular no live RLS/role action or demo operation |
| Common status meaning on public pages, glossary, hover definitions, ADR tags and semantic public links | B candidate work; not A's frontend scope |
| Fixed ADR-066 link | Verify current source; do not reintroduce or claim a new fix |

## User guide and documentation updates

- Extend `docs/concepts/how-karmyq-learns.md` with the graph's evidence model, advisory limits and A/B/C boundaries. Update `docs/guides/testing-guide.md` with `npm run kg -- build|check`, exit meanings and warning examples. These existing pages avoid a redundant guide.
- Add the maintainer-numbered ADR from `docs/adr/template.md`, plain words first; index it and add its slug to `ADR_GROUPS`. Amend ADR-101 for the dead consumer retirement. Mark new decisions Accepted until deployment is verified, not Implemented during coding.
- Update `scripts/claude.md`, `tests/claude.md`, affected CONTEXT/README files, `packages/shared/CONTEXT.md` and `docs/ARCHITECTURE.md` for source ownership/event retirement. Update simulation's dependency and reverse-consumer sections manually; ignored analysis reports are local verification only. No shared-package export is added.
- Regenerate landing docs from source and review output; never hand-edit generated JSON. New ignored generated pages need explicit staging as the app instructions require (`apps/claude.md`, Authoring docs).
- Onboarding workflows are N/A: no application journey changes. The tool's contributor instructions and public concept are the relevant guides.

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

## Review protocol

Kimi maintains the acceptance matrix in the plan with actual test names and commit-specific evidence. Codex reviews the whole branch against this spec, the plan and source, trying known-bad inputs rather than only reading green output. Findings identify a violated acceptance ID, file/line, reproducer and expected behavior. Verify findings with `.claude/skills/review-response/SKILL.md`; Kimi fixes confirmed findings, Codex re-reviews. Do not weaken an acceptance criterion to fit implementation without a recorded maintainer decision.

Slash-command names identify gate requirements, not assumed tools. Codex owns simplify (duplication/complexity), code review (A1–A8 correctness/adversarial reproduction), security review (boundaries/static parsing/output injection) and process judgment. Codex reads `.claude/agents/process-reviewer.md` explicitly and performs its five checks/four-row output manually; agent-folder frontmatter is not auto-discovered by Codex/Kimi (`docs/adr/ADR-104-agent-process-economy.md:130`). Kimi runs checks and records those judgments pending at the single pre-PR transfer; Codex records findings/dispositions without editing product code.

Required adversarial cases: shared scanner loses an old S133 fail case or yields different graph facts; comments/templates counted as events; missing dedicated endpoints; alias/dynamic names; omitted direct src files; repeated statuses/phase qualifiers; ADR-032 improperly downgraded; disk-only/index-only ADRs; bad Related targets; unknown dependency; absent generated docs; duplicate IDs; CRLF/order nondeterminism; unsafe reads; executable fixture code; allowed fictional names versus excluded subjects; unknown YAML tags; annotation injection; and a new advisory warning accidentally blocking CI/pre-commit.

No visual check is required for a new UI because there is no application UI change. A maintainer can judge whether the new public explanation is understandable; automated tests prove its publication and links.
