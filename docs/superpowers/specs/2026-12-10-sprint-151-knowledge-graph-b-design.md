# Sprint 151: Knowledge graph Sprint B — Design Spec

**Date**: 2026-12-10
**Status**: Scope and six policy decisions approved by the maintainer on 2026-12-10 (listed under *Decisions*). The design detail below is a draft awaiting Codex's adversarial planning review; it is not approved for execution until that review is resolved and the maintainer confirms.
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
Ontology, vocabularies, deterministic build, advisory checks, three registry fixes. Master CI/CD run 48679812325 was
in progress on 2026-12-11 00:3x UTC; deploy evidence is owed before this spec is approved (Blocker B-1).

### Sprint 151 — Knowledge graph B (this sprint)
Hardening follow-ups, impact queries, agent wiring, `describes:` declarations and stale-page warnings, ADR tags, ADR
number report. One PR (maintainer decision).

### Sprint 152 — Knowledge graph C (upcoming)
Demo-to-concept links, generated CONTEXT/landing sections, release-note node diffs, shared metric definitions, and any
proposal to promote advisory checks to blocking (`docs/IDEAS.md:1168`).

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
| H1 | Operational errors hide their cause. `scripts/kg-build.js:11-13` turns any load failure into `KG_OPERATIONAL_ERROR`; `tests/knowledge-graph/cli.js:24-31` does the same for any error whose message is not a known code | Errors carry `code`, repo-relative `path`, `line` and a closed-vocabulary `type` (D7), e.g. `KG_INPUT_INVALID docs/ontology.yaml:12 (yaml: DUPLICATE_KEY)`. The type comes from an allow-list keyed on error class and library error code, never from `error.message`. Unknown errors print `KG_OPERATIONAL_ERROR (type: unclassified)`. The launcher distinguishes loader failure (`KG_LOADER_ERROR`) from CLI failure |
| H2 | CLI suite flakes under Turbo load: child timeout `30000` at `tests/regression/sprint-150-kg-cli.test.ts:65` equals Jest's `testTimeout: 30000` (`jest.config.js:54`, `tests/jest.config.js:41`) | Exit-class and output fixtures call `main()` in-process with injected streams. Keep a small, named set of real-subprocess wiring tests with an explicit per-test timeout above the child timeout. Record measured durations |
| H3 | `buildDocRoutes` lists ADR/concept/guide pages from disk: `buildDocRoutes` (`scripts/generate-docs.ts:229-248`) takes ADRs from `listAdrFiles` (disk selector), concepts from `listConceptFiles` (`readdirSync`, `:222-226`), and guides and service CONTEXT files from `fs.existsSync` (`:236`, `:243`) | Optional injected file lister; the graph passes its indexed inventory. Generator defaults unchanged. `describes:` facts (B3) depend on this |
| H4 | Every CI run prints ~255 `::warning` annotations (`cli.js:45`), most of which GitHub does not display | In GitHub Actions, emit one annotation per diagnostic code with its count and first evidence, capped; the full list stays in the plain log. Graph bytes and exit codes unchanged. Verify GitHub's current per-step annotation limit during execution; do not assume a number |
| H5 | The graph imports TypeScript helpers (`tests/knowledge-graph/io.js:5` → `regression/helpers/workspaces`; `documents.js:7` → `scripts/generate-docs`), so every run needs the tsx loader | Move `trackedAt` and `rewriteDocLinks` into plain JS modules that the TS files re-export, so callers keep working. Then decide with evidence whether the launcher still needs tsx (other loaded modules may). Not a dependency change either way |
| H6 | `(shared.publishEvent)(...)` on a recognized receiver is reported as unresolved: `isRecognizedPublishCall` does not strip parentheses | Strip parentheses/`as`/non-null the same way callee detection already does. Keep every existing S133 negative fixture red |

### Part 2 — Knowledge graph B

| ID | Item | Contract summary |
|---|---|---|
| B1 | `npm run kg -- impact <target> [--json]` | Target is a node ID (`adr:108`, `service:request-service`, …) or a repo-relative path. A path resolves to nodes whose evidence is in that file, the service that owns its directory, and gotcha `scoped-to` globs that match it. Output groups: services, governing ADRs, gotchas, events published/subscribed with their other consumers, schemas, bugs, public pages, demo stories, plus a coverage line. Deterministic order; every item has evidence. Exit 0 for any valid target, including one with no relations (it says so, with coverage); 2 for bad arguments or malformed node IDs; 1 for operational failure (H1 rules). No writes |
| B2 | Agent wiring (D5) | `claude.md` Session Bootstrap step 5 and `AGENTS.md` tell agents to run `kg impact` for the paths they will touch. `.claude/agents/process-reviewer.md` step 3 runs it over the branch's changed files and checks that governing ADRs, CONTEXT files and described pages were considered. Hook untouched |
| B3 | `describes:` declarations | P1 below. Validated against the ontology's `describes` endpoints (`docs/ontology.yaml:52-54`: PublicPage → Concept, ADR). `review_by` at most 6 months after `checked` (D6). Unknown targets and overdue reviews are named warnings |
| B4 | Stale-page warning | `feedback:check` (`scripts/feedback-loop.js`) reports, advisory only, each page whose declared targets' source files are in the change set. Reads sidecars with a small dependency-free reader, not a full graph build, so the pre-commit hook stays fast |
| B5 | ADR tags | Each ADR gains a `**Tags**:` metadata line (the generator already treats `**Key**:` paragraphs as metadata, `scripts/generate-docs.ts:303`). Ontology gains a tag vocabulary with group labels and order. `ADR_GROUPS` (`scripts/generate-docs.ts:766-898`, 5 groups) is derived from tags. Generated navigation must be identical to today's except for deliberate, listed changes |
| B6 | ADR number report | `npm run kg -- adrs` prints numbers in use, the highest, and gaps, and states that open branches are not visible. Allocation stays with the maintainer |

### Proposals for review

- **P1 — `describes:` as JSON sidecars**, like gotchas: `docs/concepts/<slug>.describes.json` and
  `apps/landing/src/app/<route>/describes.json`, shape
  `{ "describes": ["adr:054", "concept:trust-score"], "owner": "ravichavali", "checked": "YYYY-MM-DD", "review_by": "YYYY-MM-DD" }`.
  Why not a header in the page: concept Markdown is published as-is by `generateConceptPages`, and the three
  hand-written landing pages are `.tsx`. Sidecars need no render change and follow a proven pattern. Codex should
  check that the landing build and doc-link gates ignore the new JSON files.
- **P2 — impact output:** human text by default, `--json` emitting `{ target, resolved: Node[], groups: {…}, coverage }`
  with A's Evidence shape. JSON bytes deterministic.
- **P3 — tag vocabulary:** start from the five current group labels (Foundation; Trust & Reputation; Community & Scale;
  Requests & Matching; Infrastructure). Each ADR in `ADR_GROUPS` gets exactly its current group's tag. ADRs not in
  `ADR_GROUPS` today get no tag, and the generator keeps today's treatment of them.

---

## Data model, API and frontend

No SQL migrations, no service API changes, no app frontend changes. Landing output changes only through B5's derived
navigation and regenerated docs. Ontology `formatVersion` stays 1 unless adding the tag vocabulary requires a bump;
decide in the plan's Task 1 with a test.

---

## Acceptance contract

| ID | Requirement | Evidence before review |
|---|---|---|
| B-A1 | H1: every operational failure path names code, path, line and allow-listed type; none prints message text | Fixtures for YAML duplicate key, custom tag, JSON syntax, TS parse error, unsafe path, missing tracked file, loader failure; a planted secret-looking string in each input never appears in output |
| B-A2 | H2: CLI suite stable under load | In-process exit-class tests; named subprocess set with explicit timeouts; `npm test` run via Turbo twice with timings recorded |
| B-A3 | H3/H5/H6 behave as described without changing A's graph bytes, except where a test names the intended difference | Graph SHA-256 before/after recorded; diff explained |
| B-A4 | H4: annotations grouped and capped; full list in the log | Test with >cap diagnostics; injection-escape tests from A still pass |
| B-A5 | B1 contract: resolution rules, groups, evidence, coverage, exit classes, determinism | Fixture repo plus live-repo smoke on three named paths (a service file, an ADR, a migration) |
| B-A6 | B2 wiring present and accurate | Bootstrap and process-reviewer text; process-reviewer dry run on this branch |
| B-A7 | B3/B4: sidecar schema, endpoint validation, 6-month rule, stale warning advisory only | Red cases: unknown target, overdue review, review window over 6 months, malformed JSON (exit 1 in `kg`, warning only in `feedback:check`) |
| B-A8 | B5: navigation identical except listed changes | Before/after generated `nav.json` diff in the ledger |
| B-A9 | B6 report correct | Fixture with gaps; live run names 108 as highest before ADR-109 is added |
| B-A10 | Docs, ADR-109, four quality gates, process-reviewer, clean handoff | Ledger rows naming tested commits |

---

## Explicitly out of scope

- All of Sprint C (demo links, generated sections, metric definitions, release-note diffs, promotion to blocking).
- Serving the graph over MCP; any change to the per-edit hook (D5).
- Inferring relationships from keywords, templates or names (ADR-108 decision 2).
- ADR-032 amendment and other historical ADR factual or policy fixes.
- Resolving the dynamic event publications in cleanup-service and request-service (coverage stays incomplete).
- The agent-framework audit (`docs/IDEAS.md:1814`).
- Dependency or lockfile changes, demo-data operations, live RLS or role changes.

---

## User guide & doc updates

- `docs/guides/testing-guide.md`: `kg impact`, `kg adrs`, exit meanings, error format (H1), `describes:` sidecars.
- `docs/concepts/how-karmyq-learns.md`: what B adds, its limits, and what C still owns. Add its own sidecar.
- `docs/adr/ADR-109-*.md` from `docs/adr/template.md`, plain words first; index entry; tag line. Amend ADR-108's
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
9. B5 must reproduce today's ADR navigation exactly, except for changes listed in the PR. Do not retag ADRs outside `ADR_GROUPS`.
10. No dependency, lockfile, demo-data, live database, RLS or role changes. `package.json` changes only scripts and version.
11. ADR-109 is maintainer-allocated; recheck for a collision before creating it.
12. Root graph tests start in `tests/regression/` per `tests/claude.md`; service or app tests start in that workspace's `tests/tdd/`.
