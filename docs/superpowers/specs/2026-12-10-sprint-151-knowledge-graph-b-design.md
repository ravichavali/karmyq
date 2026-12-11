# Sprint 151: Knowledge graph Sprint B — Design Spec

**Date**: 2026-12-10
**Status**: Scope and policy decisions D1–D7 approved by the maintainer on 2026-12-10 (listed under *Decisions*). Codex's planning reviews round 1 (R1-1..R1-13) round 2 (R2-1..R2-5), round 3 (R3-1..R3-2) and round 4 (R4-1..R4-2) are addressed in this revision; see *Planning review* at the end. Not approved for execution until Codex confirms the fixes and the maintainer confirms.
**Version**: v11.124.0 → v11.125.0 (re-derive from `origin/master` at PR time)
**Sprint Branch**: `feature/sprint-151-knowledge-graph-b`, cut from `origin/master` `ee0840f4` (#350)
**Roles**: Claude plans and executes; Codex reviews (planning review, then adversarial PR review). Maintainer decision, 2026-12-10.

---

## Overview

Sprint A (Sprint 150, ADR-108) built a deterministic, evidence-backed graph of the repository's own facts and an
advisory `kg check`. Nothing queries it yet. Agents still orient by reading the whole handoff, BUGS.md and many ADRs,
and public pages say nothing about which decisions they explain, so they drift silently when those decisions change.

Sprint B makes the graph useful. `npm run kg -- impact <path|node>` answers "what does this file or node touch?" with
evidence. The session bootstrap and `process-reviewer` use that answer (ADR-104's economy). Public pages declare what
they describe in a reviewed sidecar, and `feedback:check` warns when something they describe changes. ADR navigation
groups come from each ADR's own `**Tags**:` line instead of a hand-kept list. Before any of that, B fixes the Sprint A
follow-ups that the impact query would otherwise inherit.

### Core principle: every answer is evidence

An impact result or staleness warning lists only relationships with file/line evidence, and always states which source
families were incomplete. An empty answer is never presented as "nothing is affected" when coverage is partial.

---

## Multi-sprint arc

### Sprint 150 — Knowledge graph A (merged #350 as `ee0840f4`, v11.124.0)
Ontology, vocabularies, deterministic build, advisory checks, three registry fixes. Deployed: master CI/CD run
48679812325 on `ee0840f4` succeeded, *Deploy to Demo* included (2026-12-11 00:33 UTC); karmyq.org/docs then showed
`ee0840f4` with ADR-108 listed. Plan Task 1 re-reads this before coding.

### Sprint 151 — Knowledge graph B (this sprint)
Hardening follow-ups, impact queries, agent wiring, `describes:` declarations and stale-page warnings, ADR tags, ADR
number report. One PR (maintainer decision).

### Sprint 152 — Knowledge graph C (upcoming)
Demo-to-concept links, generated CONTEXT/landing sections, release-note node diffs, shared metric definitions, and any
proposal to promote advisory checks to blocking (`docs/IDEAS.md:1176`; Sprint C heading at `:1168`).

Then, per the 2026-12-08 confirmation (`docs/IDEAS.md:1767`): site review + shared tokens → karmyq.org redesign →
community skins → belonging-graph redesign.

---

## Decisions (maintainer, 2026-12-10, in this planning thread)

| # | Decision | Answer |
|---|---|---|
| D1 | Deploy gate | The v11.124.0 deploy was already running; plan in parallel. Record its evidence before execution starts |
| D2 | PR shape | **One PR**: follow-ups and all B items together |
| D3 | Roles | **Claude executes, Codex reviews** |
| D4 | ADR | **New ADR-109**, allocated by the maintainer. Recheck for a collision before creating it |
| D5 | Agent wiring depth | **Session bootstrap and `process-reviewer` only.** `scripts/service-context-hook.js` stays unchanged |
| D6 | `describes:` review window | **6 months**, like the gotchas' `created`/`expires` |
| D7 | Operational error detail | **Code, file, line and error type.** Never parser message text or source excerpts |

Not decided, proposed below for Codex to challenge: the sidecar format for `describes:` (P1), the impact output shape
(P2), tag vocabulary (P3).

---

## Scope

### Part 1 — Sprint A follow-ups (land first; the impact query depends on them)

| ID | Problem (current source) | Change |
|---|---|---|
| H1 | Operational errors hide their cause. `scripts/kg-build.js:11-13` turns any load failure into `KG_OPERATIONAL_ERROR`; `tests/knowledge-graph/cli.js:24-31` does the same for any error whose message is not a known code. The producers carry their detail only in `message`: `io.js` `inputError` (`:9-13`) puts the path in the message text, and `build.js` `OntologyInputError` (`:76-83`) keeps ontology detail in the message with only a fixed `code` | **Producers first:** `inputError`, `OntologyInputError` and every other throw site the graph controls attach structured fields `code`, `path` (repo-relative), `line` and `type`; a live search inventories the throw sites. **Formatter second:** prints only those fields (D7), e.g. `KG_INPUT_INVALID docs/ontology.yaml:12 (yaml: DUPLICATE_KEY)`. `type` comes from an allow-list keyed on error class and library error code, never from `error.message`. When a producer supplies no location, or the error is not ours, the output is `KG_OPERATIONAL_ERROR -:- (type: unclassified)`: the literal `-:-` says the location is unknown, and nothing is derived from the message or stack. The launcher distinguishes loader failure (`KG_LOADER_ERROR`) from CLI failure |
| H2 | CLI suite flakes under Turbo load: child timeout `30000` at `tests/regression/sprint-150-kg-cli.test.ts:65` equals Jest's `testTimeout: 30000` (`jest.config.js:54`, `tests/jest.config.js:41`) | Exit-class and output fixtures call `main()` in-process with injected streams. Keep a small, named set of real-subprocess wiring tests with an explicit per-test timeout above the child timeout. Record measured durations |
| H3 | `buildDocRoutes` lists ADR/concept/guide pages from disk: `buildDocRoutes` (`scripts/generate-docs.ts:229-248`) takes ADRs from `listAdrFiles` (disk selector), concepts from `listConceptFiles` (`readdirSync`, `:222-226`), and guides and service CONTEXT files from `fs.existsSync` (`:236`, `:243`) | Optional injected file lister; the graph passes its indexed inventory. Generator defaults unchanged. The defect is not that an untracked file becomes a page fact (`io.js:21-31` and `documents.js:579-596` already prevent that), but that disk-built routes count an untracked ADR, concept or guide as published: a **tracked** page linking to it is rewritten and checked as if the target route existed. `describes:` facts (B3) depend on this |
| H4 | Every CI run prints ~255 `::warning` annotations (`cli.js:45`), most of which GitHub does not display | In GitHub Actions, emit one annotation per diagnostic code with its count and first evidence, capped at a number of distinct codes; the full list stays in the plain log. Graph bytes and exit codes unchanged. Verify GitHub's current per-step annotation limit during execution; do not assume a number |
| H5 | The graph imports TypeScript helpers (`tests/knowledge-graph/io.js:5` → `regression/helpers/workspaces`; `documents.js:7` → `scripts/generate-docs`), so every run needs the tsx loader | Move `trackedAt` and `rewriteDocLinks` into plain JS modules that the TS files re-export, so callers keep working. Then decide with evidence whether the launcher still needs tsx (other loaded modules may). Not a dependency change either way |
| H6 | `(shared.publishEvent)(...)` on a recognized receiver is reported as unresolved: `isRecognizedPublishCall` does not strip parentheses | Strip parentheses/`as`/non-null the same way callee detection already does. Keep every existing S133 negative fixture red |

### Part 2 — Knowledge graph B

| ID | Item | Contract summary |
|---|---|---|
| B1 | `npm run kg -- impact <target> [--json]` | Target is a node ID (`adr:108`, `service:request-service`, …) or a repo-relative path. A path resolves to (a) nodes whose evidence is in that file, (b) both endpoints of every edge whose evidence is in that file, so a sidecar-only change resolves to its page and the page's `describes` targets, (c) the service that owns its directory, and (d) gotcha `scoped-to` globs that match it. Resolution follows *Impact resolution rules* below, which decide which resolved nodes are walk **starts**. From the starts, traversal takes **only** the walks in *Impact walk rules* below; any other edge type or direction yields nothing. Some walks use an edge in reverse, e.g. an ADR or concept source change reaches the pages that declare it through their incoming `describes` edges. Output groups: services, events, schemas, ADRs, concepts, gotchas, fixing PRs (reached from a resolved bug), public pages, plus a coverage line. Resolved nodes themselves are listed in `resolved`, not in a group. **ADRs come only from edges the graph has** (`related-to`, `supersedes`, and `describes` from pages). Sprint A produces no `governs` edge (`git grep governs` finds only the ontology and the edge-type table at `build.js:35`), so B1 does not promise "governing ADRs" for a service, and the coverage line says `governs: no producer`. No demo-story group: Sprint A produces no `demonstrates` edge either. Every result carries its relationship path from the target, with each hop's edge evidence (P2). Deterministic order; every item has evidence. Exit 0 for any valid target, including one with no relations (it says so, with coverage); 2 for bad arguments or malformed node IDs; 1 for operational failure (H1 rules). No writes |
| B2 | Agent wiring (D5) | `claude.md` Session Bootstrap step 5 and `AGENTS.md` tell agents to run `kg impact` for the paths they will touch. `.claude/agents/process-reviewer.md` step 3 runs it over `git diff --name-only origin/master...HEAD` and checks that CONTEXT files, the ADRs the graph links and the described public pages were considered. That run is the branch-wide stale-page check (B4). Which ADRs *govern* a change stays a reviewer judgment until a `governs` producer exists. Hook untouched |
| B3 | `describes:` declarations | P1 below. Validated against the ontology's `describes` endpoints (`docs/ontology.yaml:52-54`: PublicPage → Concept, ADR). `review_by` at most 6 months after `checked` (D6). Unknown targets are named warnings in the graph. **Overdue is not a graph diagnostic:** the graph stores `checked` and `review_by` as PublicPage attributes, so `graph.json` bytes stay independent of the calendar (ADR-108 decision 1). `kg check` and `feedback:check` compute overdue against `--as-of YYYY-MM-DD`, defaulting to the current UTC date and always printing the date used. `feedback:check` reports overdue reviews on every run, **including when nothing is staged** (today `main()` returns early at `scripts/feedback-loop.js:421-426`); only the stale-page section depends on the staged diff |
| B4 | Stale-page warning | `feedback:check` (`scripts/feedback-loop.js`) reports, advisory only, each page whose declared targets' source files are in the change set. Reads sidecars with a small dependency-free reader, not a full graph build, so the pre-commit hook stays fast. Its change set is the staged diff (`getChangedFiles`, `:77-88`), so it warns per commit and says nothing about a committed branch; the stale-page logic takes the file list as an argument so tests supply a non-empty set. Branch-wide detection is B2's `kg impact` run in process-reviewer |
| B5 | ADR tags | Each ADR listed in `ADR_GROUPS` gains a `**Tags**:` line and a `**Nav order**:` line (the generator already treats `**Key**:` paragraphs as metadata, `scripts/generate-docs.ts:303`). The order line is needed because groups are hand-curated, not numeric: Foundation runs ADR-107, ADR-004, ADR-010 (`:766-789`), and the menu loop keeps that order (`:914-925`). Ontology gains a tag vocabulary with group labels and group order. `ADR_GROUPS` (`:766-898`, 5 groups) is derived by group order, then nav order. Generated navigation must be identical to today's, with **no** listed changes |
| B6 | ADR number report | `npm run kg -- adrs` prints numbers in use, the highest, and gaps, and states that open branches are not visible. Allocation stays with the maintainer |

### Proposals for review

- **P1 — `describes:` as JSON sidecars**, like gotchas: `docs/concepts/<slug>.describes.json` and
  `apps/landing/src/app/<route>/describes.json`, shape
  `{ "describes": ["adr:054", "concept:trust-score"], "owner": "ravichavali", "checked": "YYYY-MM-DD", "review_by": "YYYY-MM-DD" }`.
  Why not a header in the page: concept Markdown is published as-is by `generateConceptPages`, and the three
  hand-written landing pages are `.tsx`. Sidecars need no render change and follow a proven pattern. Codex's round 1
  accepted JSON on condition of this wiring:
  - **Inventory:** `io.js` `listSources` (`:21-31`) gains exactly the two sidecar patterns and the three exact paths
    `apps/landing/src/app/{how-it-works,principles,research}/page.tsx` (today it lists none of them, and `build.js:443`
    hands the scanner only what `listSources` returns). Reads go through the same `sourcePath` containment checks.
    Untracked or absent sidecars and pages are ignored and produce no node.
  - **Page identity:** today PublicPage nodes exist only for generated ADR, concept and guide routes
    (`documents.js:579-597`). Add evidenced PublicPage nodes for `/how-it-works`, `/principles` and `/research`, each
    evidenced by its tracked `apps/landing/src/app/<route>/page.tsx`. A sidecar whose page has no node is a warning.
  - **Tests:** one per hand-written route; an absent or untracked `page.tsx` produces no node; malformed tracked
    sidecars (bad JSON, unknown keys, bad dates).
  - The landing build and doc-link gates must ignore the new JSON files; Task 9 checks this.
- **P2 — impact output:** human text by default, `--json` emitting `{ target, resolved: Node[], groups: {…}, coverage }`.
  Each group entry is `{ node, start, path }`. `start` is the resolved node the walk began at. `path` is the ordered
  list of hops, each `{ edge: { from, type, to, evidence }, direction }`: `edge` is the **stored** edge exactly as in
  the graph, never reversed, with that edge's evidence (`build.js:327-355` keeps edge evidence separate from node
  evidence); `direction` is `forward` when the walk moved from `edge.from` to `edge.to`, and `reverse` when it moved
  from `edge.to` to `edge.from`. So an ADR's page reads `start: adr:108`, hop `{ edge: page:/principles describes
  adr:108, direction: reverse }`, and never claims the ADR describes the page. Text output renders a reverse hop as
  `adr:108 ← describes ← page:/principles`. A node's own evidence proves only that it exists, never that it is
  related. JSON bytes deterministic. Tests prove that an existing but unrelated node never appears, and that every
  path, replayed hop by hop from `start`, ends at `node`.
- **Impact resolution rules (R4-1).** Each resolved node records how it was resolved (`via`): `node-id`, `node-evidence`,
  `edge-evidence`, `owner` (the service owning the path's directory) or `scope` (a matching gotcha glob).
  - **Event nodes are walk starts only via `node-id`.** Sprint A evidences an Event node with every publication and
    subscription site (`build.js:271-286`), so a publisher file such as `services/request-service/src/routes/dibs.ts`
    carries `event:dibs_expired` evidence. A path never makes an Event a start: when a file's node or edge evidence
    hits an Event or a `publishes`/`subscribes` edge, the start is that edge's Service (`edge.from`), and the Event is
    reported through that Service's walk. Only `kg impact event:<name>` lists every publisher and subscriber.
  - **Other edge evidence:** the edge's `from` node becomes a start; its `to` node is reported in its group with that
    edge as a one-hop forward path and is not itself a start. A sidecar-only change therefore starts at its page.
  - Nodes resolved by `node-id`, `node-evidence` (non-Event), `owner` or `scope` are starts.
  - Event definition files (`packages/shared/events/`) resolve no Event start; the coverage line says so and names
    `kg impact event:<name>` as the way to ask.
- **Impact walk rules (R3-1).** Each walk starts at a walk start, takes exactly the listed steps, and stops. A node
  reached by a walk is not walked again. Arrows show the stored edge direction; `←` means the step uses that edge in
  reverse.

  | Start node | Walk | Lands in | Why it is impact |
  |---|---|---|---|
  | Service | `→ publishes → Event`, then `← subscribes ← Service` | events; services (consumers) | Consumers receive what it emits. **Never** `← publishes ←`: a co-publisher of the same event is not affected |
  | Service | `→ subscribes → Event` (stop) | events | What it consumes. Other subscribers and the event's publishers are not walked |
  | Service | `← depends-on ← Service` | services | Dependents call it. Its own dependencies (`→ depends-on →`) are not impact |
  | Service | `→ owns → Schema` | schemas | Its data |
  | Event | `← publishes ← Service`; `← subscribes ← Service` | services | Only when the Event is a start, which means a `node-id` target (resolution rules): every publisher and subscriber |
  | Schema | `← owns ← Service` | services | The owner |
  | Endpoint | `← provides ← Service` | services | The owner |
  | ADR | `← describes ← PublicPage`; `→`/`←` `related-to`; `→`/`←` `supersedes` (one step each) | public pages; ADRs | Pages that explain it; directly linked decisions |
  | Concept | `← describes ← PublicPage` | public pages | Pages that explain it |
  | PublicPage | `→ describes → ADR`/`Concept` | ADRs; concepts | What the page claims to explain (sidecar-only change) |
  | Gotcha | `→ see-also → Gotcha` | gotchas | Linked warnings |
  | Bug | `→ fixed-by → PR` | fixing PRs | Its fixing PRs. Each PR is its own entry `{ node: pr:N, start: bug:N, path: [one forward fixed-by hop] }` with the `fixed-by` edge's evidence; the Bug itself is in `resolved` |

  Gotchas matched by a path's `scoped-to` glob are resolved nodes, not walks. Anything not in this table, for example
  `realized-by`, `provides` forward, or a second hop from a reached node, is not walked. The table lives in one place in
  code (`impact.js`) and a test enumerates every edge type and direction against it.
- **P3 — tag vocabulary:** start from the five current group labels (Foundation; Trust & Reputation; Community & Scale;
  Requests & Matching; Infrastructure). Each ADR in `ADR_GROUPS` gets exactly its current group's tag and a
  `**Nav order**:` integer from its current position (10, 20, 30, … within the group, leaving room for inserts). ADRs
  not in `ADR_GROUPS` today get neither line, and the generator keeps today's treatment of them. Alternative rejected:
  sorting by ADR number would reorder the public menu (ADR-107 leads Foundation on purpose).

---

## Data model, API and frontend

No SQL migrations, no service API changes, no app frontend changes. Landing output changes only through B5's derived
navigation and regenerated docs. Ontology `formatVersion` stays 1 unless adding the tag vocabulary requires a bump;
decided in the plan's Task 6 with a test. `graph.json` stays date-independent: no diagnostic depends on the current date.

---

## Acceptance contract

| ID | Requirement | Evidence before review |
|---|---|---|
| B-A1 | H1: every operational failure path names code, path, line and allow-listed type from structured producer fields; none prints message text | Fixtures for YAML duplicate key, custom tag, JSON syntax, TS parse error, unsafe path, missing tracked file, loader failure, and an unlocated foreign error (`-:-`, `unclassified`); a planted secret-looking string in each input never appears in output |
| B-A2 | H2: CLI suite stable under load | In-process exit-class tests; named subprocess set with explicit timeouts; `npm test` run via Turbo twice with timings recorded |
| B-A3 | H3/H5/H6 behave as described without changing A's graph bytes, except where a test names the intended difference | H3 red case: a tracked page linking an untracked ADR fails before H3 and passes after. Graph SHA-256 before/after recorded; diff explained |
| B-A4 | H4: annotations grouped and capped; full list in the log | Test with more **distinct codes** than the cap asserts the exact annotation count, and that every diagnostic is still in the plain log; injection-escape tests from A still pass |
| B-A5 | B1 contract: resolution rules, groups, per-hop edge evidence, coverage (incl. `governs: no producer`), exit classes, determinism | Fixture repo, including an existing unrelated node that must not appear, a co-publisher of a consumed event that must not appear (both from the publisher's Service node and from the publisher's **file path**), an `event:<name>` target that does list every publisher, a resolved Bug whose fixing PR appears in the fixing-PRs group with `fixed-by` evidence, every edge type and direction outside the walk table yielding nothing, reverse-hop paths that replay from `start` to `node` with stored edges unchanged, an ADR source change that reports its declaring page through the incoming `describes` edge with that edge's evidence, and a sidecar-only change that resolves to its page and targets; plus live-repo smoke on three named paths (a service file, an ADR, a migration) |
| B-A6 | B2 wiring present and accurate | Bootstrap and process-reviewer text; process-reviewer dry run on this branch |
| B-A7 | B3/B4: sidecar inventory and schema, page nodes for hand-written routes, endpoint validation, 6-month rule, `--as-of` overdue, stale warning advisory only | Red cases: absent or untracked `page.tsx` produces no node, unknown target, overdue at a fixed `--as-of` (and not overdue a day earlier), `feedback:check --as-of` with nothing staged still prints the date and the overdue page, review window over 6 months, malformed tracked JSON (exit 1 in `kg`, warning only in `feedback:check`), untracked sidecar ignored; graph bytes identical for two `--as-of` dates; stale-page test with a supplied non-empty change set |
| B-A8 | B5: navigation identical, no listed changes | Before/after generated `nav.json` byte-equal; recorded in the ledger |
| B-A9 | B6 report correct | Fixture with gaps; live run names 108 as highest before ADR-109 is added |
| B-A10 | Docs, ADR-109, four quality gates, process-reviewer, clean handoff | Ledger rows naming tested commits |

---

## Explicitly out of scope

- All of Sprint C (demo links, generated sections, metric definitions, release-note diffs, promotion to blocking).
- Serving the graph over MCP; any change to the per-edit hook (D5).
- Inferring relationships from keywords, templates or names (ADR-108 decision 2).
- ADR-032 amendment and other historical ADR factual or policy fixes.
- Resolving the dynamic event publications in cleanup-service and request-service (coverage stays incomplete).
- Producing `governs` (ADR → Service/Concept) or `demonstrates` edges. Either needs an explicit per-ADR or per-story
  declaration; a candidate for Sprint C, proposed to the maintainer, not started here.
- The agent-framework audit (`docs/IDEAS.md:1814`).
- Dependency or lockfile changes, demo-data operations, live RLS or role changes. The one exception is the version
  bump at PR time: `package.json` `version` and the two root version lines in `package-lock.json`, as #350 did.

---

## User guide & doc updates

- `docs/guides/testing-guide.md`: `kg impact`, `kg adrs`, exit meanings, error format (H1), `describes:` sidecars.
- `docs/concepts/how-karmyq-learns.md`: what B adds, its limits, and what C still owns. Add its own sidecar.
- `docs/adr/ADR-109-*.md` from `docs/adr/template.md`, plain words first; index entry. **No `**Tags**:` or `**Nav order**:`
  line** (R2-4): it stays outside `ADR_GROUPS`, like every ADR not grouped today, so navigation stays byte-equal.
  Adding it to the menu is a later, deliberate navigation change for the maintainer. Amend ADR-108's
  *Later boundaries* with a pointer, without changing its decision.
- `scripts/claude.md`, `tests/claude.md`, `claude.md`, `AGENTS.md`, `.claude/agents/process-reviewer.md`.
- Regenerate landing docs from source; never hand-edit generated JSON.
- `docs/IDEAS.md`: mark Sprint B as planned in the sequence entry, with a dated note.

---

## Critical Implementation Notes

1. Claude executes; Codex reviews. Execution stops before PR creation with a clean, tested branch unless the maintainer says otherwise. No merge or deploy without the maintainer's explicit authorization.
2. Part 1 (H1–H6) lands before B1. B1 must not depend on behavior that H1–H5 change.
3. Evidence before inference (ADR-108): impact, describes and stale warnings use only explicit, evidenced edges. An empty result always prints coverage.
4. Error output (D7) never includes `error.message`, parser messages or source excerpts. Types come from an allow-list.
5. The per-edit hook `scripts/service-context-hook.js` is not changed (D5).
6. `describes:` targets are limited to the ontology's existing endpoints (PublicPage → Concept, ADR). Widening them is an ontology change that needs its own decision.
7. `review_by` is at most 6 months after `checked` (D6). Overdue is a warning, never a failure.
8. `feedback:check` stays advisory and must not build the full graph.
9. B5 must reproduce today's ADR navigation byte for byte, using `**Tags**:` plus `**Nav order**:`. Do not tag ADRs outside `ADR_GROUPS`, ADR-109 included.
10. No dependency, demo-data, live database, RLS or role changes. `package.json` changes only scripts and version; `package-lock.json` changes only its two root version lines, at PR time.
11. ADR-109 is maintainer-allocated; recheck for a collision before creating it.
12. Root graph tests start in `tests/regression/` per `tests/claude.md`; service or app tests start in that workspace's `tests/tdd/`.
13. `graph.json` never depends on the current date. Overdue reviews are computed by `kg check` and `feedback:check` against an explicit, printed `--as-of`.
14. Impact results are relationships, not co-occurrence: every entry carries its hop path with stored edges, a `direction` per hop and edge evidence. Only the *Impact walk rules* walks are taken; a co-publisher is never an impact. The graph has no `governs` producer; never present an ADR as governing a service.
15. Verification commands never pipe a tested command into `head`/`tail` without capturing its exit status (`claude.md:222`). Save the full log, then print the excerpt.

---

## Planning review

### Codex round 1 — `d04f0ef0`, 13 findings, all accepted

| ID | Finding | Resolution |
|---|---|---|
| R1-1 | Wrong IDEAS citation for promotion to blocking | Cited `docs/IDEAS.md:1176` |
| R1-2 | H1 had no structured data to format | Producers attach code/path/line/type; unlocated errors print `-:-` and `unclassified`; Task 2 modifies `io.js` and `build.js` |
| R1-3 | Piped verification commands could mask failures | Commands save the full log and capture the exit status; critical note 15 |
| R1-4 | H3 red fixture was already green | Red case is a tracked page linking an untracked ADR |
| R1-5 | No `governs` producer | B1 reports ADRs only through existing edges; coverage says `governs: no producer`; producing it is out of scope |
| R1-6 | P1 lacked inventory and page identity | `listSources` gains sidecar patterns; PublicPage nodes for the three hand-written routes; tests per route and for malformed sidecars |
| R1-7 | P2 lacked relationship provenance | Entries carry a hop path with edge evidence; unrelated-node test |
| R1-8 | One tag cannot keep curated order | `**Nav order**:` per tagged ADR; navigation byte-equal, no listed changes |
| R1-9 | Task 6 named tests it did not create | Task 6 creates the describes and ADR-tag suites; formatVersion decided in Task 6 |
| R1-10 | `feedback:check` sees only the staged diff | Stale logic takes a supplied file list; branch-wide check is process-reviewer's `kg impact` run |
| R1-11 | Lockfile scope contradicted the File Map | Explicit version-line exception in note 10 and out of scope |
| R1-12 | Overdue warnings would make graph bytes date-dependent | Overdue moved out of the graph to `--as-of` in `kg check` and `feedback:check` |
| R1-13 | Cap test could miss an uncapped implementation | Test uses more distinct codes than the cap and asserts the exact count |

### Codex round 2 — `c0d8b3aa`, R1-6/R1-8/R1-10/R1-12 partial, 5 findings, all accepted

| ID | Finding | Resolution |
|---|---|---|
| R2-1 | The three `page.tsx` files are not in the input inventory | `listSources` gains their exact paths; absent or untracked page produces no node |
| R2-2 | No incoming-edge traversal for pages | B1 traverses both directions; test: an ADR change reports its declaring page with edge evidence |
| R2-3 | A sidecar-only change resolved to nothing | Paths also resolve to both endpoints of edges evidenced in the file; sidecar-only fixture |
| R2-4 | ADR-109's tag would change navigation | ADR-109 gets no tag or nav order this sprint |
| R2-5 | `feedback:check` exits before overdue checks when nothing is staged | Overdue section runs every time and prints the date; CLI test with nothing staged |

### Codex round 3 — `fa91f06c`, all R1/R2 items confirmed, 2 findings, both accepted

| ID | Finding | Resolution |
|---|---|---|
| R3-1 | "Both directions" reaches co-publishers (Codex's read-only walk reached 259 of 794 nodes and nine services from `request-service`) | Replaced with the *Impact walk rules* table; publisher → event → subscriber only; co-publisher test; every edge type and direction outside the table enumerated as yielding nothing |
| R3-2 | Reverse hops were ambiguous in the path shape | Hops keep the stored edge plus `direction`; entries name `start`; replay test from `start` to `node` |

### Codex round 4 — `98c501df`, R3-2 fixed, R3-1 partial, 2 findings, both accepted

| ID | Finding | Resolution |
|---|---|---|
| R4-1 | A publisher file still resolved the Event (node and edge evidence are publication sites), reaching the co-publisher | *Impact resolution rules*: Events are starts only by node ID; file evidence on an Event or publish/subscribe edge starts at the observing Service; tests from both the Service node and the publisher file path |
| R4-2 | No defined shape for a bug's fixing PRs | A "fixing PRs" group; each PR is an entry starting at the Bug with one forward `fixed-by` hop; test from a resolved Bug |
