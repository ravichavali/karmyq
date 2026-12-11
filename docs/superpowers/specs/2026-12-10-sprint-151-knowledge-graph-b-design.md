# Sprint 151: Knowledge graph Sprint B — Design Spec

**Date**: 2026-12-10
**Status**: Scope and policy decisions D1–D7 approved by the maintainer on 2026-12-10 (listed under *Decisions*). Codex's planning reviews round 1 (R1-1..R1-13) round 2 (R2-1..R2-5), round 3 (R3-1..R3-2), round 4 (R4-1..R4-2) the Step 5b self-audit at `c6caa6ee` (S5-1..S5-29) Codex round 5 at `3b7ca706` (R5-1..R5-8) and round 6 at `a030d1a4` (R6-1..R6-5) are addressed in this revision (revision 8); see *Planning review* at the end. Codex's round 7 confirmed revision 8 with no new findings; the maintainer approved execution on 2026-12-10, stopping after the adversarial review and PR creation.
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
groups come from each ADR's own `**Nav group**:` and `**Nav order**:` lines instead of a hand-kept list. Before any of that, B fixes the Sprint A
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
Hardening follow-ups, impact queries, agent wiring, `describes:` declarations and stale-page warnings, ADR navigation metadata, ADR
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

**Decided by the maintainer on 2026-12-10 PT** (proposed by the Step 5b self-audit; the maintainer sent the round-5
review prompt that stated both as decisions):

| # | Area | Decision |
|---|---|---|
| D8 | ADR-109 in the ADR menu | **Yes, in Infrastructure.** All 106 ADRs at `ee0840f4` are in `ADR_GROUPS`, so leaving it out would make it the only ADR missing. Infrastructure lists newest first (`scripts/generate-docs.ts:863-866` starts with ADR-108), so ADR-109 goes first, above ADR-108. It is the one navigation change |
| D9 | `describes:` sidecars for hand-written landing pages | **Not this sprint.** `how-it-works`, `principles` and `research` link no ADR or concept, and their words live in `apps/landing/src/lib/landingContent.ts`, which links none either. Left to the karmyq.org redesign |

Proposals P1–P2 below were challenged in four Codex rounds and the self-audit; B5's navigation metadata replaces P3.

---

## Scope

### Part 1 — Sprint A follow-ups (land first; the impact query depends on them)

| ID | Problem (current source) | Change |
|---|---|---|
| H1 | Operational errors hide their cause. `scripts/kg-build.js:11-13` turns any load failure into `KG_OPERATIONAL_ERROR`; `tests/knowledge-graph/cli.js:25-32` does the same for any error whose message is not a known code. The producers carry their detail only in `message`: `io.js` `inputError` (`:9-13`) puts the path in the message text, and `build.js` `OntologyInputError` (`:76-83`) keeps ontology detail in the message with only a fixed `code` | **Producers first:** `inputError`, `OntologyInputError` and every other throw site in the graph modules **and every module they require** (`scripts/gotcha-registry.js`, `scripts/generate-service-context.js`, `scripts/lib/adr-files.js`, `buildDocRoutes`, the new `scripts/lib/*`) attach structured fields `code`, `path` (repo-relative), `line` and `type`; a live search inventories the throw sites. **Formatter second:** prints only those fields (D7) in one grammar, `<CODE> <path>:<line> (<type>)`, where `type` is `<family>.<code>` from an allow-list keyed on error class and library error code (e.g. `KG_INPUT_INVALID docs/ontology.yaml:12 (yaml.DUPLICATE_KEY)`) or the literal `unclassified`, never anything from `error.message`. With no location the output is `KG_OPERATIONAL_ERROR -:- (unclassified)`. The launcher distinguishes loader failure (`KG_LOADER_ERROR`) from CLI failure |
| H2 | CLI suite flakes under Turbo load: child timeout `30000` at `tests/regression/sprint-150-kg-cli.test.ts:65` equals Jest's `testTimeout: 30000` (`jest.config.js:54`, `tests/jest.config.js:41`) | Exit-class and output fixtures call `main()` in-process with injected streams **and an injected environment**: `cli.js:57` reads `process.env.GITHUB_ACTIONS`, which is `true` in CI, so an in-process test would otherwise print annotations locally-invisibly and fail only in CI. Keep a small, named set of real-subprocess wiring tests with an explicit per-test timeout above the child timeout (red case: a test asserts each Jest timeout exceeds its child timeout). Record measured durations |
| H3 | `buildDocRoutes` lists ADR/concept/guide pages from disk: `buildDocRoutes` (`scripts/generate-docs.ts:229-248`) takes ADRs from `listAdrFiles` (disk selector), concepts from `listConceptFiles` (`readdirSync`, `:222-226`), and guides and service CONTEXT files from `fs.existsSync` (`:236`, `:243`) | Optional injected file lister; the graph passes the **full `trackedAt(rootDir)` list**, not `listSources` output, which omits `services/*/CONTEXT.md` that `buildDocRoutes` needs (`:240-246`). Generator defaults unchanged. Red case: the tracked page gets `PUBLIC_OUTPUT_STALE` after H3 and not before. The defect is not that an untracked file becomes a page fact (`io.js:21-31` and `documents.js:579-596` already prevent that), but that disk-built routes count an untracked ADR, concept or guide as published: a **tracked** page linking to it is rewritten and checked as if the target route existed. `describes:` facts (B3) depend on this |
| H4 | Every CI run prints ~255 `::warning` annotations (`cli.js:45`), most of which GitHub does not display | In GitHub Actions, emit one annotation per diagnostic code with its count and first evidence, capped at a number of distinct codes; the full list stays in the plain log. Graph bytes and exit codes unchanged. Verify GitHub's current per-step annotation limit during execution; do not assume a number |
| H5 | The graph imports TypeScript helpers (`tests/knowledge-graph/io.js:5` → `regression/helpers/workspaces`; `documents.js:7` and `build.js:11` → `scripts/generate-docs`), so every run needs the tsx loader | Move `trackedAt`, `rewriteDocLinks` and `buildDocRoutes` into plain JS modules (`scripts/lib/`) that the TS files re-export, so callers keep working. Red case: the graph modules load with plain `node` and no tsx registration. Then decide with evidence whether the launcher still needs tsx. Not a dependency change either way |
| H6 | `(shared.publishEvent)(...)` on a recognized receiver is reported as unresolved: `isRecognizedPublishCall` does not strip parentheses | Strip parentheses/`as`/non-null the same way callee detection already does. Keep every existing S133 negative fixture red |

### Part 2 — Knowledge graph B

| ID | Item | Contract summary |
|---|---|---|
| B1 | `npm run kg -- impact <target>... [--stdin] [--json]` | What a file or node touches, with evidence. Full contract in *B1 contract* below |
| B2 | Agent wiring (D5) | `claude.md` Session Bootstrap step 5 and `AGENTS.md` tell agents to run `kg impact` once for the paths they will touch. `.claude/agents/process-reviewer.md` step 3 runs **one** invocation, `git diff -z --name-only origin/master...HEAD \| npm run kg -- impact --stdin -z` (NUL-delimited, because Git paths may contain newlines, the reason Sprint A lists files with NUL separators, `io.js:15`; one graph build, not per file; `process-reviewer.md:6-7` asks reviewers not to work file by file), and checks that CONTEXT files, the ADRs the graph links, the public pages reported and any `DESCRIBES_TARGET_UNKNOWN` pages were considered. That run is the branch-wide stale-page check (B4). Which ADRs *govern* a change stays a reviewer judgment until a `governs` producer exists. Hook untouched |
| B3 | `describes:` sidecars for concept pages | P1. Targets validated against `docs/ontology.yaml:52-54` (PublicPage → Concept, ADR); a target that names no node is the named warning `DESCRIBES_TARGET_UNKNOWN`, which is how a deleted ADR or concept that a page still declares shows up (see *Deletions* in the B1 contract). `review_by` is at most 6 calendar months after `checked` (D6), clamped to month end (`08-31` + 6 months = last day of February), using the gotcha registry's UTC date parsing. **Overdue is not a graph diagnostic:** the graph stores `checked` and `review_by` as PublicPage attributes, so `graph.json` bytes stay independent of the calendar (ADR-108 decision 1). `kg check` and `feedback:check` compute overdue against `--as-of YYYY-MM-DD`, defaulting to the current UTC date and always printing the date used; a page is overdue when the as-of date is **after** `review_by` (the day itself is not overdue). `feedback:check` reports overdue reviews on every run, including when nothing is staged (today `main()` returns early at `scripts/feedback-loop.js:421-426`). A malformed tracked sidecar is an input error (exit 1), which fails the blocking CI step `node scripts/kg-build.js check` (`ci.yml:35-36`) exactly as malformed gotcha JSON does today. That is intended |
| B4 | Stale-page warning | `feedback:check` (`scripts/feedback-loop.js`) reports, advisory only, each page whose declared targets' source files are in the change set. Reads sidecars with a small dependency-free reader, not a full graph build, so the pre-commit hook stays fast. Its change set is the staged diff (`getChangedFiles`, `:77-88`), so it warns per commit; the stale-page logic takes the file list as an argument so tests supply a non-empty set. Branch-wide detection is B2's `kg impact` run. Staged deletions of declared targets also warn (*Deletions*) |
| B5 | ADR navigation metadata | Each ADR gains `**Nav group**:` and `**Nav order**:` lines. Not `**Tags**:`: ADR-024 already has `**Tags**: #demo #testing #automation` (`docs/adr/ADR-024-synthetic-user-simulation.md:6`), which stays untouched. Group keys, labels and order live in a new plain-JSON file, `docs/adr/nav-groups.json`, so the landing generator needs no YAML parser and the ontology is unchanged; the graph adds that file to its inputs and validates every ADR's two lines against it. The two lines sit directly under each ADR's H1 line, and one shared plain-JS function, `stripAdrNavLines` in `scripts/lib/adr-nav.js`, removes exactly those lines with their line endings. The generator applies it to the ADR source **before** anything else (`description`, the link rewrite, `splitAdr`, `meta`/`plain`/`builders` and the full `content` field, `scripts/generate-docs.ts:529-555`), and the graph applies it before computing the expected `content` in its freshness check (`documents.js:571-575`), so the two stay in step. Published ADR JSON for every existing ADR is byte-equal to `ee0840f4`'s output, except ADR-108, which this sprint amends with a pointer to ADR-109. All 106 ADRs at `ee0840f4` are converted (none publishes `meta: null`), so the unconverted branch of `splitAdr` (`:357-363`) is tested with a synthetic ADR. `ADR_GROUPS` (`:766-898`, 5 groups, all 106 ADRs at `ee0840f4`) is replaced by derivation (group order, then nav order). The derived structure must equal a committed baseline fixture of `ee0840f4`'s labels and slug order, plus exactly one change: ADR-109 first in Infrastructure, above ADR-108 (D8) |
| B6 | ADR number report | `npm run kg -- adrs` prints numbers in use, the highest, gaps and duplicates, and states that open branches are not visible. It reads every tracked `docs/adr/ADR-*.md` filename (through `listAdrFiles` with the tracked list), not the graph's ADR nodes: the graph drops duplicate-numbered ADRs from its nodes (`documents.js:314-329`), which would make an occupied number look free. Every tracked number counts as occupied; each duplicate is listed with its files. Allocation stays with the maintainer |

### B1 contract

**Core rule.** An impact result lists only relationships with evidence, and always says what it could not see.
Every entry carries its route back to a target. The graph has no `governs`, `realized-by` or `demonstrates`
producer, so B1 never presents an ADR as governing a service.

**Targets.** One or more targets as arguments, or on stdin with `--stdin`: newline-separated, or NUL-separated with
`-z` (B2 uses `-z`). One in-memory graph build per invocation (`graph.json` is untracked, `.gitignore:31`). No writes.

- A target that starts with a node-type prefix (`adr:`, `bug:`, `concept:`, `demo-story:`, `endpoint:`, `event:`,
  `gotcha:`, `page:`, `path:`, `pr:`, `schema:`, `service:`) is a **node ID**, matched exactly as the graph spells it:
  `adr:054` (zero-padded), `bug:BUG-112`, `endpoint:request-service:GET:/requests/:id`,
  `page:/docs/concepts/trust-score`, `path:docs/concepts/` (a declared gotcha scope, `docs/gotchas/landing-docs-are-generated-never-authored.json:5`; Path nodes exist only for declared scopes, `documents.js:535-542`),
  `demo-story:<key>` (`documents.js:653`). Every ontology node type has a prefix.
- Anything else is a **path**, normalized with the `sourcePath` rules in `io.js`: a leading `./` is stripped and
  backslashes become `/`. A path ending in `/` expands to the tracked files beneath it.

| Case | Result |
|---|---|
| Valid node ID or path, with or without relations | Exit 0; coverage says what was and was not seen |
| Well-formed node ID with no such node | Exit 0; coverage line `no such node` |
| Path not tracked at HEAD (e.g. deleted on the branch) | Exit 0; resolves by owner and gotcha scope only; coverage `not tracked`, plus any `DESCRIBES_TARGET_UNKNOWN` pages (see *Deletions*) |
| Prefix with nothing after it; absolute path; `..` escape; NUL inside a target (outside `-z` separators); no targets | Exit 2 |
| Operational failure | Exit 1, H1 format |

**Resolution.** Each target resolves to entries `{ node, via, start, evidence }`, listed under that target's
`resolved`. `via` is one or more of `node-id`, `node-evidence`, `edge-evidence`, `owner`, `scope`. `start` says
whether walks begin there.

- `node-id`: the node itself. It is a start when its type has a row in the walk table; a PR, Path or DemoStory
  node-id target is a direct resolution only.
- `node-evidence`: nodes whose own evidence cites the file. ADR, Concept, Service, Schema, Endpoint, Gotcha and Bug
  nodes are starts. Event, PR, PublicPage, Path and DemoStory nodes are **not** starts; they appear in their group as
  direct resolutions. Why: Sprint A evidences an Event with every publication and subscription site
  (`build.js:271-286`), so a publisher file would otherwise reach co-publishers; and a generated page node is
  evidenced at line 1 of its source markdown (`documents.js:556-558`), so a prose edit lists the page as changed
  without walking its sidecar's declarations.
- `edge-evidence`: for each edge evidenced in the file, one endpoint, chosen by edge type, becomes a start. The other
  endpoint is reported only if a walk from the start reaches it.

  | Edge type | Start |
  |---|---|
  | `depends-on`, `provides`, `owns`, `related-to`, `fixed-by`, `scoped-to`, `see-also`, `publishes`, `subscribes` | `from` |
  | `supersedes` | `to`: the superseded ADR's status line carries the evidence (`documents.js:402`). ADR-008's file evidences `adr:005 supersedes adr:008`, so ADR-008 is the start |
  | `describes` evidenced in a sidecar | `from` (the page) |
  | `describes` evidenced in source markdown (generated pages) | `to` (the ADR or concept) |

- `owner`: the service whose registry `path` is a whole-segment prefix of the target (`services/request-service/`
  matches; `services/request-service-x/` does not); a start, with the Service node's registry evidence.
- `scope`: gotchas whose scope matches the target through `scopeMatches` (`scripts/gotcha-registry.js:469-474`:
  exact path or trailing-slash prefix, not a glob); starts, with the `scoped-to` edge's evidence. A gotcha's `.md`
  file resolves to its paired gotcha (pairing enforced at `gotcha-registry.js:509-519`).
- Event definition files (`packages/shared/events/`) resolve no Event start; coverage says to ask with
  `kg impact event:<name>`.

**Deletions.** A deleted ADR or concept has no node at HEAD, so no walk can reach the pages that described it.
Those pages are caught by the B3 check instead: their sidecar now names a missing target, which the build reports as
`DESCRIBES_TARGET_UNKNOWN` with the page and the target. `kg impact` adds every such warning to the coverage of any
untracked target, and B2's reviewer step reads them, so the branch-wide check covers deletions. `feedback:check`
(B4) also keeps staged deletions for its stale-page section only: it maps a deleted `docs/adr/ADR-NNN-*.md` or
`docs/concepts/<slug>.md` to its node ID and warns for sidecars that declare it. Its existing CONTEXT checks still
drop deletions (`scripts/feedback-loop.js:77-88`).

**Walks.** Each row below is applied independently from each start. A two-step row's second step begins only from
what its own first step reached. Nothing else chains, and there is no global "visited" set. Arrows show the stored
edge direction; `←` means the step uses that edge in reverse. Any (start type, edge type, direction) not listed
yields nothing.

| Start | Walk | Lands in | Why it is impact |
|---|---|---|---|
| Service | `→ publishes → Event`, then `← subscribes ← Service` | events; services (consumers) | Consumers receive what it emits. Never `← publishes ←`: a co-publisher is not affected |
| Service | `→ subscribes → Event` | events | What it consumes. Other subscribers and publishers are not walked |
| Service | `← depends-on ← Service` | services | Dependents call it. Its own dependencies are not impact |
| Service | `→ owns → Schema` | schemas | Its data |
| Event (start only via `node-id`) | `← publishes ← Service`; `← subscribes ← Service` | services | Every publisher and subscriber of that event |
| Schema | `← owns ← Service` | services | The owner |
| Endpoint | `← provides ← Service` | services | The owner |
| ADR | `← describes ← PublicPage`; `→`/`←` `related-to`; `→`/`←` `supersedes` (one step each) | public pages; ADRs | Pages that explain it; directly linked decisions |
| Concept | `← describes ← PublicPage` | public pages | Pages that explain it |
| PublicPage (start only via `node-id` or sidecar edge evidence) | `→ describes → ADR` / `Concept` | ADRs; concepts | What the page says it explains |
| Gotcha | `→ see-also → Gotcha` | gotchas | Linked warnings |
| Bug | `→ fixed-by → PR` | fixing PRs | Its fixing PRs |

No walk starts at PR, Path or DemoStory nodes.

**Output (P2).** JSON is `{ targets: [{ target, kind, resolved, coverage }], groups, gaps }`. `groups` has one key
per ontology node type, always present and in this order: `services`, `events`, `schemas`, `endpoints`, `adrs`,
`concepts`, `publicPages`, `gotchas`, `paths`, `bugs`, `fixingPrs` (PR nodes), `demoStories`. Every node in any
target's `resolved` list and every node a walk reaches appears in its type's group, so nothing in `resolved` is
missing from `groups`. Each group holds one entry per node, `{ node, routes }`. A route is either a walk,
`{ kind: "walk", start, path }`, or a direct resolution, `{ kind: "direct", target, via, evidence }`. A walk's `path` is a list of hops
`{ edge: { from, type, to, evidence }, direction }`: `edge` is the stored edge exactly as in the graph, with its own
evidence (`build.js:327-355` keeps edge evidence separate from node evidence), and `direction` is `forward` or
`reverse`. Replaying `path` from `start` ends at `node`. Routes are deduplicated, then sorted: direct routes before walks;
direct routes by `target`, then `via`, then evidence `path` and `line`; walks by `start`, then path signature (each
hop's `from`, `type`, `to`, `direction`, joined in order). Entries sort by node ID; groups keep the fixed order. JSON bytes are deterministic. Text output prints a
count per group first, then the entries; a reverse hop renders as `adr:108 ← describes ← page:/docs/concepts/x`.
A node's own evidence proves only that it exists, never that it is related.

**Coverage.** Per target, any of: `not a graph source` (the path is outside `listSources`, e.g. `apps/frontend/**`,
`apps/landing/src/lib/landingContent.ts`, `packages/shared/events/publisher.ts`); `graph source, no evidence here`
(e.g. 40 of the 85 migrations at `ee0840f4` contain no `CREATE SCHEMA` or schema-qualified `CREATE TABLE`, the only
schema evidence, `documents.js:135-151`); `not tracked`; `no such node`; the event-definition note. Global `gaps`,
always printed, has two parts. `incompleteFamilies` is derived from the build's `coverage` entries whose `complete`
is false (every family Sprint A reports: services, endpoints, adrs, bugs, gotchas, schemas, publicPages,
demoStories, events; `documents.js:700-709`, `build.js:374-395`), each with its family name and record count.
`knownLimits` is fixed: `governs`, `realized-by` and `demonstrates` have no producer; dynamic event publications in
cleanup-service and request-service; cleanup-service declares `database_schemas: ["all"]` and gets no `owns` edges.

### Proposals

- **P1 — `describes:` as JSON sidecars** for concept pages: `docs/concepts/<slug>.describes.json`, shape
  `{ "describes": ["adr:054", "concept:trust-score"], "owner": "ravichavali", "checked": "YYYY-MM-DD", "review_by": "YYYY-MM-DD" }`.
  Concept Markdown is published as-is by `generateConceptPages`, so a header would need a render change; sidecars
  follow the gotchas' pattern. `io.js` `listSources` (`:21-31`) gains exactly `docs/concepts/*.describes.json` and
  `docs/adr/nav-groups.json`, read through the same `sourcePath` containment; untracked sidecars are ignored. Seed
  sidecars only where a concept page already links an ADR or concept explicitly, and cite the link. Hand-written
  landing pages are out of this sprint (D9). The landing build and doc-link gates must ignore the new JSON.
- **P2 — impact output:** as in *B1 contract* → *Output*.

---

## Data model, API and frontend

No SQL migrations, no service API changes, no app frontend changes. Landing output changes only through B5's derived
navigation (ADR-109 added, D8) and regenerated docs. `docs/ontology.yaml` and its `formatVersion` are unchanged; the
navigation vocabulary is the new `docs/adr/nav-groups.json`. B5 adds no YAML read to the landing generator.
`graph.json` stays date-independent: no diagnostic depends on the current date.

---

## Acceptance contract

| ID | Requirement | Evidence before review |
|---|---|---|
| B-A1 | H1: every operational failure path names code, path, line and allow-listed type from structured producer fields; none prints message text | Fixtures for YAML duplicate key, custom tag, JSON syntax, TS parse error, unsafe path, missing tracked file, loader failure, and an unlocated foreign error (`-:-`, `unclassified`); a planted secret-looking string in each input never appears in output |
| B-A2 | H2: CLI suite stable under load and in CI | In-process exit-class tests with injected environment (`GITHUB_ACTIONS` set and unset); timeout-ordering assertion; named subprocess set; `npm test` run via Turbo twice with timings recorded |
| B-A3 | H3/H5/H6 behave as described without changing A's graph bytes, except where a test names the intended difference | H3 red case: a tracked page linking an untracked ADR gets `PUBLIC_OUTPUT_STALE` after H3 and not before. H5 red case: graph modules load without tsx. Graph SHA-256 recorded after each of H3, H5 and H6; any difference explained |
| B-A4 | H4: annotations grouped and capped; full list in the log | Test with more **distinct codes** than the cap asserts the exact annotation count, and that every diagnostic is still in the plain log; injection-escape tests from A still pass |
| B-A5 | B1 contract: target grammar and exit table, resolution rules, walk table, routes, coverage and gaps, determinism | Synthetic in-memory graph holding every `EDGE_TYPES` entry: each listed (start type, edge, direction) yields at least one entry, each unlisted one yields none. Fixture repo: co-publisher absent from both `service:A` and A's publisher file; `event:<name>` lists every publisher; superseded-ADR file starts at that ADR; prose edit to a concept lists its page without walking the sidecar; sidecar-only change walks to its targets; `docs/BUGS.md` and `bug:` targets fill the fixing-PRs group with `fixed-by` evidence; unrelated node absent; reverse-hop replay; every exit-table row; `path:` and `demo-story:` targets reported in `paths` and `demoStories`; a resolved Endpoint and Bug appear in `endpoints` and `bugs`; direct and walk routes sorted by the stated rule; an incomplete non-event family (a duplicate ADR number) listed under `incompleteFamilies`; a path containing a newline survives `--stdin -z`; deleting a declared ADR in a fixture lists the declaring page under the deleted path's coverage (`DESCRIBES_TARGET_UNKNOWN`). Live smoke with expected results: `services/request-service/src/routes/dibs.ts` (notification-service reached through `dibs_expired`; cleanup-service never reached through `publishes`); `docs/adr/ADR-008-three-column-dashboard.md` (ADR-005 through `supersedes`); `infrastructure/postgres/migrations/20261003-inventory-schema.sql` (`schema:inventory`, then request-service); `infrastructure/postgres/migrations/20261106-matches-offer-id-index.sql` (empty, `graph source, no evidence here`); `service:request-service` counts recorded |
| B-A6 | B2 wiring present and accurate | Bootstrap and process-reviewer text; process-reviewer dry run on this branch |
| B-A7 | B3/B4: sidecar inventory and schema, endpoint validation, D6 arithmetic, `--as-of` overdue, stale warning advisory only | Red cases: unknown target; review window over 6 months; month-end clamping; overdue the day after `review_by`, not on the day or the day before; `feedback:check --as-of` with nothing staged prints the date and the overdue page; malformed tracked JSON (exit 1 in `kg`, warning only in `feedback:check`); untracked sidecar ignored; graph bytes identical for two `--as-of` dates; stale-page test with a supplied non-empty change set |
| B-A8 | B5: navigation equals the committed `ee0840f4` baseline plus ADR-109 only; navigation lines absent from every published ADR field; graph freshness agrees; ADR-024's tags untouched | Baseline fixture test (red case: numeric reordering of Foundation); every existing ADR's generated JSON byte-equal to `ee0840f4`'s (ADR-107 asserted by name), and a synthetic unconverted ADR keeps `meta: null` with no navigation text; graph reports no `PUBLIC_OUTPUT_STALE` for ADR pages after regeneration; ADR-024 page still shows its tags; ADR-109 first in Infrastructure |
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
- `describes:` sidecars for hand-written landing pages (D9), and graph evidence for `landingContent.ts`.
- Dependency or lockfile changes, demo-data operations, live RLS or role changes. The one exception is the version
  bump at PR time: `package.json` `version` and the two root version lines in `package-lock.json`, as #350 did.

---

## User guide & doc updates

- `docs/guides/testing-guide.md`: `kg impact`, `kg adrs`, exit meanings, error format (H1), `describes:` sidecars.
- `docs/concepts/how-karmyq-learns.md`: what B adds, its limits, and what C still owns. Add its own sidecar.
- `docs/adr/ADR-109-*.md` from `docs/adr/template.md`, plain words first; index entry; `**Nav group**: infrastructure`
  and a `**Nav order**:` that puts it first, above ADR-108 (D8; this corrects R2-4's premise that ungrouped ADRs
  exist: none do at `ee0840f4`). Amend ADR-108's
  *Later boundaries* with a pointer, without changing its decision.
- `scripts/claude.md`, `tests/claude.md`, `claude.md`, `AGENTS.md`, `.claude/agents/process-reviewer.md`.
- Regenerate landing docs from source; never hand-edit generated JSON.
- `docs/IDEAS.md`: mark Sprint B as planned in the sequence entry, with a dated note.

---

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

---

## Planning review

Each row records the disposition when it was made. Where a later round or decision replaced it, the row ends
with **Superseded**, naming what now holds. The sections above are the current contract.

### Codex round 1 — `d04f0ef0`, 13 findings, all accepted

| ID | Finding | Resolution |
|---|---|---|
| R1-1 | Wrong IDEAS citation for promotion to blocking | Cited `docs/IDEAS.md:1176` |
| R1-2 | H1 had no structured data to format | Producers attach code/path/line/type; unlocated errors print `-:-` and `unclassified`; Task 2 modifies `io.js` and `build.js` |
| R1-3 | Piped verification commands could mask failures | Commands save the full log and capture the exit status; critical note 15 |
| R1-4 | H3 red fixture was already green | Red case is a tracked page linking an untracked ADR |
| R1-5 | No `governs` producer | B1 reports ADRs only through existing edges; coverage says `governs: no producer`; producing it is out of scope |
| R1-6 | P1 lacked inventory and page identity | `listSources` gains sidecar patterns; PublicPage nodes for the three hand-written routes; tests per route and for malformed sidecars. **Superseded** by D9: concept sidecars only (P1) |
| R1-7 | P2 lacked relationship provenance | Entries carry a hop path with edge evidence; unrelated-node test |
| R1-8 | One tag cannot keep curated order | `**Nav order**:` per tagged ADR; navigation byte-equal, no listed changes. **Superseded** by S5-8 and D8: `**Nav group**:`/`**Nav order**:`, ADR-109 the one change (B5) |
| R1-9 | Task 6 named tests it did not create | Task 6 creates the describes and ADR-tag suites; formatVersion decided in Task 6. **Superseded** by S5-8 and R5-5: Task 6 creates the describes and navigation suites on fixtures; ontology and `formatVersion` unchanged |
| R1-10 | `feedback:check` sees only the staged diff | Stale logic takes a supplied file list; branch-wide check is process-reviewer's `kg impact` run |
| R1-11 | Lockfile scope contradicted the File Map | Explicit version-line exception in note 10 and out of scope |
| R1-12 | Overdue warnings would make graph bytes date-dependent | Overdue moved out of the graph to `--as-of` in `kg check` and `feedback:check` |
| R1-13 | Cap test could miss an uncapped implementation | Test uses more distinct codes than the cap and asserts the exact count |

### Codex round 2 — `c0d8b3aa`, R1-6/R1-8/R1-10/R1-12 partial, 5 findings, all accepted

| ID | Finding | Resolution |
|---|---|---|
| R2-1 | The three `page.tsx` files are not in the input inventory | `listSources` gains their exact paths; absent or untracked page produces no node. **Superseded** by D9: no `page.tsx` inputs this sprint |
| R2-2 | No incoming-edge traversal for pages | B1 traverses both directions; test: an ADR change reports its declaring page with edge evidence. **Superseded** by R3-1: the *B1 contract* walk table (ADR `← describes ← PublicPage`) |
| R2-3 | A sidecar-only change resolved to nothing | Paths also resolve to both endpoints of edges evidenced in the file; sidecar-only fixture. **Superseded** by S5-1: one start endpoint per edge type (*B1 contract* → *Resolution*) |
| R2-4 | ADR-109's tag would change navigation | ADR-109 gets no tag or nav order this sprint. **Superseded** by D8: ADR-109 first in Infrastructure, above ADR-108 (`generate-docs.ts:863-866` lists newest first) |
| R2-5 | `feedback:check` exits before overdue checks when nothing is staged | Overdue section runs every time and prints the date; CLI test with nothing staged |

### Codex round 3 — `fa91f06c`, all R1/R2 items confirmed, 2 findings, both accepted

| ID | Finding | Resolution |
|---|---|---|
| R3-1 | "Both directions" reaches co-publishers (Codex's read-only walk reached 259 of 794 nodes and nine services from `request-service`) | Replaced with the *Impact walk rules* table; publisher → event → subscriber only; co-publisher test; every edge type and direction outside the table enumerated as yielding nothing. **Superseded** in part by S5-1..S5-4: the *B1 contract* replaces the *Impact walk rules* section; the co-publisher rule stands |
| R3-2 | Reverse hops were ambiguous in the path shape | Hops keep the stored edge plus `direction`; entries name `start`; replay test from `start` to `node` |

### Codex round 4 — `98c501df`, R3-2 fixed, R3-1 partial, 2 findings, both accepted

| ID | Finding | Resolution |
|---|---|---|
| R4-1 | A publisher file still resolved the Event (node and edge evidence are publication sites), reaching the co-publisher | *Impact resolution rules*: Events are starts only by node ID; file evidence on an Event or publish/subscribe edge starts at the observing Service; tests from both the Service node and the publisher file path. **Superseded** in part by S5-1: the *B1 contract* replaces *Impact resolution rules*; Events still start only by node ID |
| R4-2 | No defined shape for a bug's fixing PRs | A "fixing PRs" group; each PR is an entry starting at the Bug with one forward `fixed-by` hop; test from a resolved Bug |

### Step 5b self-audit — `c6caa6ee`, 29 findings (16 must-fix, 13 minor), all accepted

Run on the maintainer's request after round 4, from a fresh context against `ee0840f4`, using the skill's five
classes. Key claims were re-checked by hand before acceptance.

| ID | Class | Finding | Resolution |
|---|---|---|---|
| S5-1 | Invariants | Edge-evidence starts used `from` for every edge; `supersedes` and generated `describes` are evidenced at their `to` end | Per-edge-type start table in *B1 contract* → *Resolution* |
| S5-2 | Invariants | `resolved` vs groups conflicted; the fixing-PRs group was empty from a path | Non-start resolutions appear in their group as direct routes; `docs/BUGS.md` fixture |
| S5-3 | Claim scope | Any concept prose edit walked its page's sidecar declarations | PublicPage starts only via node ID or sidecar edge evidence |
| S5-4 | Ordering | Duplicates, visited rule and ordering undefined | Rows independent per start, no global visited set; routes deduplicated; fixed sort and group order |
| S5-5 | Gates | Target grammar undefined; B2 would build the graph once per file | Target grammar and exit table; multiple targets and `--stdin` |
| S5-6 | Claim scope | No per-target coverage (40 of 85 migrations have no schema evidence) | Per-target coverage lines and global gaps |
| S5-7 | Claim scope | Landing sidecars would have zero seeds; their words live in `landingContent.ts` | D9 (decided after round 5): out of Sprint B |
| S5-8 | Citations | ADR-024 already has a `**Tags**:` line | `**Nav group**:`/`**Nav order**:` keys; ADR-024 untouched |
| S5-9 | Claim scope | "ADR-109 stays out like other ungrouped ADRs" is false: all 106 are grouped | D8 (decided after round 5): ADR-109 joins Infrastructure |
| S5-10 | Ordering | B1 (Task 7) depended on sidecar wiring in Task 9 | Plan reordered: sidecars in the graph first |
| S5-11 | Gates | The every-edge-type test is vacuous for types with no producer | Synthetic in-memory graph holding every type |
| S5-12 | Invariants | H3's lister would miss `services/*/CONTEXT.md`; red case unnamed | Full `trackedAt` list; asserts `PUBLIC_OUTPUT_STALE` |
| S5-13 | Gates | In-process H2 tests inherit `GITHUB_ACTIONS` | Injected environment, both values tested |
| S5-14 | Citations | H5 missed `build.js:11` (`buildDocRoutes`) | Moved to plain JS too; no-tsx load test |
| S5-15 | Gates | Navigation baseline was not a committed artifact | Committed fixture from `ee0840f4` |
| S5-16 | Invariants | Gotcha scopes are not globs | `scopeMatches` reused (critical note 16) |
| S5-17 | Gates | Live smoke paths had no expected results | Four named paths with expected results (B-A5, plan Task 8) |
| S5-18 | Claim scope | Node types with no walk were not stated | "No walk starts at PR, Path or DemoStory nodes" under the walk table |
| S5-19 | Invariants | Owner matching could match a prefix of a service name | Whole-segment prefix match with registry evidence |
| S5-20 | Invariants | A gotcha's `.md` file resolved to nothing | Resolves to its paired gotcha (`gotcha-registry.js:509-519`) |
| S5-21 | Claim scope | A hub file's output could be unreadably long | Text output prints a count per group first |
| S5-22 | Invariants | D6 "6 months" had no arithmetic; the `review_by` day itself was ambiguous | Calendar months, end-of-month clamping, UTC parsing as the gotcha registry does; overdue only after `review_by`; boundary tests |
| S5-23 | Gates | H1 had two output formats in different places | One grammar, `<CODE> <path>:<line> (<type>)`, `-:-` and `unclassified` when unknown |
| S5-24 | Gates | H1's throw-site search missed modules the graph requires | Search widened to `gotcha-registry.js`, `generate-service-context.js`, `scripts/lib/`, `buildDocRoutes` |
| S5-25 | Claim scope | A malformed sidecar's effect on CI was unstated | Stated: exit 1 fails the blocking `kg-build.js check` step, as malformed gotcha JSON does; intended |
| S5-26 | Claim scope | Navigation lines would appear on 106 public ADR pages | Hidden from published output (extended by R5-4) |
| S5-27 | Gates | No graph SHA check after H6 | SHA recorded after H3, H5 and H6 |
| S5-28 | Citations | Plan header revision, handoff, Task 10 "Create" wording and critical note 2 were out of step; five hand-written pages, not three | Header and handoff aligned; wording fixed; note 2 rewritten; landing pages out of scope (D9) |
| S5-29 | Citations | `cli.js:24-31` and `generate-docs.ts:303` were off | Now `cli.js:25-32` and `generate-docs.ts:311` |

### Codex round 5 — `3b7ca706`, R4-1/R4-2 and S5-1/S5-3 confirmed, 8 findings, all accepted

| ID | Finding | Resolution |
|---|---|---|
| R5-1 | Path and DemoStory had no prefix or group; direct routes had no sort rule | `path:` and `demo-story:` prefixes; one group per ontology node type; direct routes carry `kind` and sort by target, via, evidence |
| R5-2 | Fixed `gaps` hid source families the build marks incomplete | `gaps.incompleteFamilies` from `coverage[].complete`; test with a duplicate ADR number |
| R5-3 | Newline-delimited stdin loses paths containing newlines | `git diff -z` with `--stdin -z`; newline-path test |
| R5-4 | Hiding navigation lines only in `meta` left them in `content` and in unconverted ADRs, and the graph's freshness check would disagree | Shared `stripAdrNavLines` runs first in the generator and in the graph's expected content; byte-equal ADR JSON for converted and unconverted ADRs |
| R5-5 | Task 10's live test needed ADR-109 from Task 12; Task 6 validated lines added in Task 10 | ADR-109 drafted at the start of Task 10; Task 6 tests use fixtures; the live check runs in Task 10 |
| R5-6 | D8 and D9 still read as pending | Recorded as decided; alternative branch removed; ADR-109 first in Infrastructure, since that group lists newest first |
| R5-7 | ADR report had no duplicate rule and could call an occupied number free | Report reads tracked filenames, counts every number as occupied, lists duplicates |
| R5-8 | S5-17..S5-29 shared one ledger row | One row each |

### Codex round 6 — `a030d1a4`, R5-1..R5-8 and S5-2/S5-5/S5-6/S5-10 confirmed, 5 findings, all accepted

| ID | Finding | Resolution |
|---|---|---|
| R6-1 | No ADR at `ee0840f4` publishes `meta: null`, so the named live unconverted case does not exist | Live comparison names ADR-107 (converted); the unconverted branch uses a synthetic ADR |
| R6-2 | `path:services/request-service/` is not a declared scope, so no such node exists | Example is `path:docs/concepts/`, a declared scope |
| R6-3 | Earlier review rows contradicted D8 and D9 | Superseded rows marked, each naming what now holds |
| R6-4 | New files are invisible to the graph until staged | Critical note 17; Tasks 7 and 10 stage new inputs before live checks |
| R6-5 | Deleted targets bypassed both stale-page checks | *Deletions*: `DESCRIBES_TARGET_UNKNOWN` reported in `kg impact` coverage and read by the reviewer; `feedback:check` keeps staged deletions for its stale-page section |
