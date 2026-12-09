# Sprint 150: Knowledge graph Sprint A — Design Spec

**Date**: 2026-12-08
**Status**: Draft for maintainer design review; sequence confirmed and ADR-108 allocated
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

**Proposed: a Node launcher with the parser/graph engine owned by the existing test workspace.** `scripts/kg-build.js` invokes `tests/knowledge-graph/cli.js` using the current Node executable, `--require tsx/cjs` and argv, without a shell, anchored at the repository root. Root already declares tsx (`package.json:45`); its CJS loader permits importing the existing, main-guarded docs generator for `buildDocRoutes()` without generating docs (`scripts/generate-docs.ts:1026`). The test workspace already declares `typescript` and `yaml` (`tests/package.json:64`). AST parsing handles comments, aliases and dedicated transports without executing scanned code. Root scripts import no undeclared parser package. The tradeoff is that the developer tool needs installed development dependencies.

A root script importing hoisted parsers would violate the dependency contract. Adding parser dependencies is excluded by the maintainer. A new handwritten TypeScript/YAML parser would add a second language implementation and weaker source discovery. A graph database, RDF/OWL and MCP server add infrastructure that Sprint A does not need.

These are planning proposals until the maintainer approves this document. No product implementation is authorized by the draft alone.

## Acceptance contract

| ID | Requirement | Evidence required before review |
|---|---|---|
| A1 | Controlled vocabularies and typed ontology | Real YAML parses; invalid/unknown types are rejected by schema validation; fixtures cover legacy status qualifiers and event exceptions |
| A2 | Deterministic graph from every source family below | Two builds have identical bytes; inventory identities match independent source enumeration, including direct children of `src/` |
| A3 | Evidence-backed edges and honest gaps | Exact file/line provenance; unresolved declarations produce diagnostics; no dangling edges or fabricated semantic links |
| A4 | Advisory drift checks in CLI, final pre-commit check and CI | Injected semantic drift is named and exits 0 in the actual CLI and wiring; unreadable/malformed required inputs exit 1 |
| A5 | Three proposal defects reconciled against current code | Dormant karma route retired consistently; intentional match_accepted drop documented; simulation dependencies name verified services |
| A6 | ADR metadata consistency | One ADR file selector; normalized header/index comparison; six known index mismatches corrected without promoting record statuses |
| A7 | Public and contributor documentation | Updated source concept and testing guide, regenerated landing outputs/navigation, architectural ADR using allocated number |
| A8 | Planned behavior survives adversarial review | Requirement-to-task/test matrix, negative fixtures, evidence ledger, four quality gates and clean pre-PR handoff |

## Data model and CLI

No SQL migrations, API changes or frontend application changes. `docs/ontology.yaml` defines `formatVersion: 1`, node types, allowed edge endpoints and vocabularies. YAML is data only; reject duplicate keys, unsupported tags and invalid shapes.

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
| Event observations | All indexed production `.ts`, `.tsx`, `.js`, `.jsx` under registry service source trees plus `packages/shared/events/`; AST calls/imports and router declarations | Include direct `src/index.*`; exclude tests, declarations, dist and node_modules. Scan `publishEvent`, aliases/import bindings, `register`, queue `.add`/`.process`, dedicated completion/endorsement/outbox transports and dispatcher fanout. Record dynamic/unresolved sites; templates and type unions are not publishers or subscribers |
| ADRs | Same file list the landing generator uses (`scripts/generate-docs.ts:215`), metadata before `## In plain words`, index entries in `docs/adr/README.md` | First header status is canonical; amendment/body statuses do not overwrite it. Resolve bare ADR numbers and Markdown targets in Related metadata; ambiguous/missing numbers warn, never create a dummy ADR |
| Gotchas | `scripts/gotcha-registry.js` `loadRegistry`, `validateSchema`, scope/see_also data (`:15`, `:51`, `:537`); add an optional indexed safe-reader mode | Existing loader reads directly, so wrapping its output is insufficient. In graph mode enumerate only indexed sidecars, read JSON/Markdown through the safe reader, sanitize parse errors and make malformed JSON operational exit 1. Preserve the default API's behavior for other callers; never execute gotcha commands |
| Bugs | Every BUG section in `docs/BUGS.md` | Preserve raw status/severity/area text; normalize explicit labels only, otherwise `unknown`. PR links/numbers count as fixed-by only in explicit fix evidence, not unrelated discussion. No severity inference |
| Schemas | Static migrations, registry `database_schemas`, infrastructure schema documentation | Migrations show declared schema presence, not runtime ownership or SQL role ownership. Registry supports service-owner edges; preserve shared owners. `all` is a wildcard, never a Schema node. Mark reserved federation using its explicit source; do not invent a service owner |
| Concepts/public pages | `docs/concepts/*.md`, guide sources, and `buildDocRoutes()` from `scripts/generate-docs.ts:227`; actual generated JSON, when present, is a secondary observation | Generator routes/source lists are primary; absent or stale output warns without building it. Never import a generated JSON module as executable code or infer page meaning from prose. Ignore build timestamps and commit stamps |
| Demo stories | AST read of `CURATED_EXPECTATIONS` and its `expectedBehaviors` reference (`services/simulation-service/src/fixtures/curatedDemo/manifest.ts:500`, `:538`) | Extract only expectation key/kind/description and source evidence. Do not import/compile the manifest or serialize people, emails, UUIDs or story subjects. A key is an identity, not proof the demo currently works. Concept/ADR links wait for explicit declarations in C |

`listSources(rootDir)` uses git argv with NUL-delimited indexed paths, not shell globs. New inputs are staged before real-repo checks. Fixture APIs accept a root and explicit inventory; CLI root is derived from its own location. Never walk `.git`, node_modules or an arbitrary output directory. Validate realpath containment and reject symlink escapes; warn/fail without echoing file contents or credentials. Generated JSON is read-only input; graph output is a distinct ignored directory. Do not recurse from graph output back into input discovery.

Preflight fixed source directories and discovered file paths before invoking reused readers, including docs/ADRs/gotchas and registry paths used by the docs route builder. Extend the registry and gotcha loaders compatibly to accept the graph's indexed inventory/safe-read callback; do not let a reused helper bypass containment. A gotcha directory, JSON sidecar or Markdown body symlink pointing outside the fixture root must fail through the real collection/CLI path without disclosing its contents. Loader read failures propagate as operational failures; JSON syntax diagnostics in graph mode name only a code/path/line, never the parser exception text or input excerpt.

## Taxonomy decisions proposed for approval

- New event names use `lower_snake_case` (`^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$`). Keep the two existing `community.config.created`/`community.config.updated` wire names as explicit legacy exceptions with evidence, not global dotted-name permission. Do not rename runtime events in this sprint.
- ADR base statuses: `proposed`, `accepted`, `implemented`, `superseded`, `deprecated`. Normalize case, emphasis, leading status emoji and trailing qualifiers; retain raw text and phase/amendment qualifiers. `partially implemented` is a legacy alias only where its source actually says so; do not convert Accepted to Implemented because a phase was built. Unknown values warn. The six known index corrections (007, 016, 019, 029, 032, 042) follow each record's current canonical base status, preserving phase explanations (`docs/IDEAS.md:1687`).
- Bug severities: `critical`, `high`, `medium`, `low`, `unknown`. Proposed severity stays proposed metadata. Areas: `security`, `auth`, `community`, `request`, `reputation`, `notification`, `messaging`, `social-graph`, `cleanup`, `geocoding`, `simulation`, `frontend`, `mobile`, `landing`, `infrastructure`, `ci`, `docs`, `unknown`. Preserve raw labels; absent area is unknown, never a guessed mapping. These are vocabulary definitions, not a BUGS.md rewrite or triage.

## Advisory checks and exit contract

1. Registry publish/subscribe sets versus code observations, including dedicated transports. Compare both directions. Distinguish dropped events from missing consumers. A dynamic source site is a coverage warning, not evidence of no publisher.
2. Related metadata targets resolve: number identity, exact tracked path/case and fragment when a fragment is supplied. A label/title mismatch is reported separately from a missing target. External references are retained without network verification.
3. Every service dependency names a registry service. Reject pseudo-service `all`, unknown strings and self-dependencies as warnings. Missing required registry structure is an operational error.
4. ADR header/index base statuses agree, with phase qualifiers preserved as detail. Unknown or absent status is diagnostic, never an automatic promotion.
5. Taxonomy, unresolved source expressions and schema/public-output gaps are named, evidence-backed warnings.

Semantic findings return 0; invalid invocation returns 2; unreadable/malformed required input, failed git inventory, parser failure or unsafe path returns 1 and no success banner. Partial extraction must identify `complete:false`; syntax failures cannot masquerade as a complete graph. The real CLI tests prove all three exits. Existing blocking event-route and doc gates continue unchanged in policy (`tests/regression/sprint-133-pr-q-event-routes.test.ts:86`; `.github/workflows/ci.yml:36`). Tests enforce the checker implementation and wire-up, not a zero-warning live repository. No broad `continue-on-error` or `|| true` hiding operational failures.

## Three registry problems: evidence and proposed resolution

1. **Unpublished karma_awarded.** Current handler exists (`services/notification-service/src/events/subscriber.ts:117`), route exists (`packages/shared/events/routes.ts:18`), and notification CONTEXT calls it future (`:515`). Retire that dead registration, its route key and registry subscription together. Keep notification templates/type support used independently of event transport. Amend ADR-101 to record retirement; update shared/notification/reputation descriptions that imply an active publisher. Do not create a new karma publisher or milestone behavior. The existing routed-consumer set test must still pass with every remaining handler.
2. **Published events without consumers.** `match_accepted` is deliberately in `UNCONSUMED_EVENTS` (`packages/shared/events/routes.ts:47`); its template at `services/notification-service/src/templates/notificationTemplates.ts:67` is not a subscription. Reconcile all registry event sets to actual observations, document intentional drops and correct the stale proposal premise. Do not add notifications or consumers just to eliminate a warning. Preserve dedicated transport distinctions.
3. **Simulation depends on all.** Replace only `dependencies.services:["all"]` (`services/registry.json:1196`) with verified direct HTTP consumers: auth, community, request, reputation, messaging and social-graph. Evidence: `services/simulation-service/src/api-client.ts:40`, `:239`, `:67`, `:426`, `:209`, `:575`; verify the full source inventory before editing. `/feed/dashboard` remains a request-service dependency (ADR-071), not a new feed-service. Do not reinterpret `apis.consumes:["all"]` or cleanup's schema wildcard as fake services; report their limited precision separately. Regenerate service analysis and the simulation local README; inspect generated diffs for unrelated churn.

## Sprint 149 input disposition

Inputs are `docs/IDEAS.md:1480` and `:1675`, not blanket authorization to rewrite ADR history.

| Input class | Sprint A treatment |
|---|---|
| Header/index discrepancies and duplicated ADR file selectors | Normalize vocabulary, correct six index base statuses, extract one selector; expose a reusable advisory comparison |
| Missing Related documents/ADR-026, wrong ADR labels, moved targets | Detect explicit metadata references; retain actual unresolved warnings. Existing whole-body doc-link gate still owns ordinary Markdown links. Correcting unrelated history is deferred |
| Claims of deployment, stale Accepted/Proposed statuses, amendment statuses, deployment-pending claims | Retain raw values and link evidence; a separate evidence-backed amendment is required. No status promotion from git ancestry or prose alone |
| Numerical/schema/JWT samples, contradictory governance/privacy/defaults, ADR-106 decision numbering, stale runtime templates and source pointers | Leave factual/policy amendments for maintainer-scoped follow-up. Graph extraction does not settle contradictions. In particular no live RLS/role action or demo operation |
| Common status meaning on public pages, glossary, hover definitions, ADR tags and semantic public links | B candidate work; not A's frontend scope |
| Fixed ADR-066 link | Verify current source; do not reintroduce or claim a new fix |

## User guide and documentation updates

- Extend `docs/concepts/how-karmyq-learns.md` with the graph's evidence model, advisory limits and A/B/C boundaries. Update `docs/guides/testing-guide.md` with `npm run kg -- build|check`, exit meanings and warning examples. These existing pages avoid a redundant guide.
- Add the maintainer-numbered ADR from `docs/adr/template.md`, plain words first; index it and add its slug to `ADR_GROUPS`. Amend ADR-101 for the dead consumer retirement. Mark new decisions Accepted until deployment is verified, not Implemented during coding.
- Update `scripts/claude.md`, `tests/claude.md`, affected service CONTEXT/README files and `packages/shared/CONTEXT.md` for source ownership and the event change. Update registry notes and generated service analysis. No shared-package export is added.
- Regenerate landing docs from source and review output; never hand-edit generated JSON. New ignored generated pages need explicit staging as the app instructions require (`apps/claude.md`, Authoring docs).
- Onboarding workflows are N/A: no application journey changes. The tool's contributor instructions and public concept are the relevant guides.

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

## Review protocol

Kimi maintains the acceptance matrix in the plan with actual test names and commit-specific evidence. Codex reviews the whole branch against this spec, the plan and source, trying known-bad inputs rather than only reading green output. Findings identify a violated acceptance ID, file/line, reproducer and expected behavior. Verify findings with `.claude/skills/review-response/SKILL.md`; Kimi fixes confirmed findings, Codex re-reviews. Do not weaken an acceptance criterion to fit implementation without a recorded maintainer decision.

Required adversarial cases: comments/templates counted as events; a missing dedicated publisher/consumer; alias and dynamic names; missing direct src files; repeated ADR status lines; phase qualifiers; bad Related target/case/fragment; pseudo-service dependency; stale/absent generated docs; duplicate graph IDs; CRLF/order nondeterminism; symlink/outside-root input; executable fixture code; and a semantic warning accidentally returning nonzero in CI/pre-commit.

No visual check is required for a new UI because there is no application UI change. A maintainer can judge whether the new public explanation is understandable; automated tests prove its publication and links.
