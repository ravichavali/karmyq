# Knowledge graph Sprint B Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development
> (recommended) or superpowers:executing-plans to implement this plan task-by-task.
> **Subagent models:** implementers and per-task reviewers run on `sonnet` (`haiku` for a
> one-file mechanical task); only the final whole-branch review runs on `opus`. Pass the
> model on every dispatch; SDD's fix-loop escalation still applies.
> **Maintainer roles (2026-12-10):** Claude executes; Codex reviews. Execution stops before PR creation
> with a clean, tested branch unless the maintainer says otherwise.

**Status:** Approved, revision 8. Scope and decisions D1–D9 approved by the maintainer on 2026-12-10 (D8: ADR-109 first
in the Infrastructure menu; D9: landing pages out of Sprint B). Codex's planning rounds 1–5 (`d04f0ef0`, `c0d8b3aa`,
`fa91f06c`, `98c501df`, `3b7ca706`), round 6 (`a030d1a4`) and the Step 5b self-audit at `c6caa6ee` (S5-1..S5-29) are addressed here; the spec's *Planning review* tables map each finding. Codex's round 7 confirmed revision 8 with no new
findings; the maintainer approved execution on 2026-12-10, stopping after the adversarial review and PR creation.

**Goal:** Make the Sprint A graph answer impact questions for agents and flag possibly stale public pages, after fixing
the Sprint A follow-ups those features depend on.

**Architecture:** New `impact` and `adrs` commands sit in the existing CLI (`tests/knowledge-graph/cli.js`) over the
same in-memory graph. `describes:` sidecars, `docs/adr/nav-groups.json` and ADR `**Nav group**:`/`**Nav order**:`
lines are new explicit sources read by the existing document scanner; `feedback:check` reads sidecars through a small
dependency-free reader.

**Tech Stack:** the canonical stack in `CLAUDE.md` → *System Architecture*. No dependency changes.

**Spec:** `docs/superpowers/specs/2026-12-10-sprint-151-knowledge-graph-b-design.md`. Read it in full first; the
*B1 contract* section is normative for Task 8.

**Branch/base:** `feature/sprint-151-knowledge-graph-b`, cut from `origin/master` `ee0840f4` (#350, v11.124.0).

---

## File Map

### New files to create

| File | Responsibility |
|------|---------------|
| `tests/knowledge-graph/errors.js` | Closed error-type allow-list and formatter for H1 (`<CODE> <path>:<line> (<type>)`) |
| `tests/knowledge-graph/impact.js` | B1 contract: target parsing, resolution, walk table (one constant), routes, coverage, output |
| `tests/knowledge-graph/adrs.js` | ADR number report (B6) |
| `scripts/lib/describes.js` | Dependency-free sidecar reader and D6 date arithmetic, shared by the graph and `feedback:check` (B3/B4) |
| `scripts/lib/tracked-files.js` | Plain-JS NUL-delimited tracked-file lister moved from `workspaces.ts` (H5) |
| `scripts/lib/doc-links.js` | Plain-JS `rewriteDocLinks` moved from `generate-docs.ts` (H5) |
| `scripts/lib/doc-routes.js` | Plain-JS `buildDocRoutes` with an optional injected lister (H3, H5) |
| `scripts/lib/adr-nav.js` | Parse `nav-groups.json` and ADR navigation lines; `stripAdrNavLines`, shared by the generator and the graph (B5) |
| `docs/adr/nav-groups.json` | ADR navigation group keys, labels and order (B5, Task 10) |
| `tests/fixtures/sprint-151/adr-nav-baseline.json` | `ee0840f4`'s ADR navigation (labels and slug order), generated once in Task 1 and committed (B5) |
| `tests/regression/sprint-151-kg-hardening.test.ts` | H1, H3–H6 |
| `tests/regression/sprint-151-kg-impact.test.ts` | B1, B6 |
| `tests/regression/sprint-151-kg-describes.test.ts` | Created in Task 6 (reader contract); extended in Task 7 (graph) and Task 9 (B4) |
| `tests/regression/sprint-151-adr-nav.test.ts` | Created in Task 6 (fixture-based contract); extended in Task 10 (live navigation, published output) |
| `docs/concepts/*.describes.json` | Seeded only from explicit links already in each concept page (Task 7) |
| `docs/adr/ADR-109-*.md` | Maintainer-allocated; recheck for collision first |

### Existing files to modify

| File | Change |
|------|--------|
| `scripts/kg-build.js` | Loader vs CLI failure codes (H1); tsx registration kept or removed on evidence (H5) |
| `tests/knowledge-graph/cli.js` | H1 error format, H4 grouped annotations, `impact`/`adrs` commands, argument parsing, `--stdin` and `-z`, `--as-of` |
| `tests/knowledge-graph/io.js`, `documents.js`, `build.js`, `events.js` | H1 structured fields at throw sites; H5 imports (incl. `build.js:11`); H3 full `trackedAt` list to `buildDocRoutes`; H6 parens; `listSources` gains `docs/concepts/*.describes.json` and `docs/adr/nav-groups.json`; sidecar `describes` edges; navigation lines validated |
| `scripts/gotcha-registry.js`, `scripts/generate-service-context.js`, `scripts/lib/adr-files.js` | H1 structured fields at throw sites the graph reaches (inventory decides) |
| `tests/regression/helpers/workspaces.ts` | Re-export `scripts/lib/tracked-files.js`; existing callers unchanged |
| `scripts/generate-docs.ts` | Re-export `rewriteDocLinks` and `buildDocRoutes`; `ADR_GROUPS` derived from navigation lines and `nav-groups.json`; navigation lines hidden from published ADR pages (B5) |
| `tests/regression/sprint-150-kg-cli.test.ts` | In-process exit-class tests with injected env; named subprocess set with explicit timeouts (H2); launcher vocabulary test updated if H5 changes the launcher |
| `tests/regression/sprint-133-pr-q-event-routes.test.ts` | Parenthesized-callee fixture (H6); all negative fixtures stay red |
| `docs/adr/ADR-*.md` (all 106 at `ee0840f4`, plus ADR-109) | Add `**Nav group**:` and `**Nav order**:` lines; ADR-024's existing `**Tags**:` line untouched |
| `docs/adr/README.md`, `docs/adr/ADR-108-*.md` | ADR-109 index entry; pointer in ADR-108 *Later boundaries* |
| `scripts/feedback-loop.js` | Advisory stale-page section (B4), taking its change set as an argument; overdue-review section with `--as-of` that runs even when nothing is staged |
| `claude.md`, `AGENTS.md`, `.claude/agents/process-reviewer.md` | `kg impact` in bootstrap step 5 and review step 3 (B2, D5) |
| `docs/guides/testing-guide.md`, `docs/concepts/how-karmyq-learns.md` | Commands, error format, sidecars, B limits |
| `scripts/claude.md`, `tests/claude.md` | Module ownership and test placement |
| `apps/landing/src/data/docs/` | Regenerated from sources only |
| `docs/IDEAS.md` | Dated note: Sprint B planned/executed; follow-ups closed |
| `package.json`, `package-lock.json` | Version 11.125.0 at PR time only: `package.json` `version` and the lockfile's two root version lines (the one lockfile exception, critical note 10) |
| `.claude/handoff/CURRENT_HANDOFF.md` | Progress, evidence, next reader |

Not modified: `scripts/service-context-hook.js` (D5), `docs/ontology.yaml` (B5 uses `nav-groups.json`), the
hand-written landing pages and `apps/landing/src/lib/landingContent.ts` (D9).

---

## ⚠️ Critical Implementation Notes (read before Task 2)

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

## Task 1: Baseline and preconditions

**Files:** `tests/fixtures/sprint-151/adr-nav-baseline.json` (new, committed); evidence goes in the handoff.

- [ ] Re-read the Sprint 150 deploy (planning saw master CI/CD run 48679812325 on `ee0840f4` succeed, *Deploy to
  Demo* included, 2026-12-11 00:33 UTC, and karmyq.org/docs show `ee0840f4` with ADR-108). Write the Sprint 150
  closeout into the archived handoff and rename it from `MERGED` to `SHIPPED`.
- [ ] `git fetch origin`; confirm `origin/master` is still `ee0840f4` or merge it in (no rebase). `gh pr list`.
- [ ] Recheck that ADR-109 is free on master and in open PRs.
- [ ] `npm ci` (in a cloud session, installing project packages needs the maintainer's yes first), then record
  `npm run kg -- check` counts, per-family coverage, and `npm run kg -- build` graph SHA-256. This is the byte
  baseline for B-A3.
- [ ] Generate the ADR navigation baseline fixture from `ADR_GROUPS` at the base commit (labels and slug order per
  group) and commit it before any B5 change. Record the base SHA in the fixture.
- [ ] Record `npm test` duration and any CLI-suite timeouts as the H2 baseline.

```bash
git rev-parse HEAD
npm run kg -- check > /tmp/kg-check-baseline.log 2>&1; echo "kg check exit=$?"; head -20 /tmp/kg-check-baseline.log
npm run kg -- build > /tmp/kg-build-baseline.log 2>&1; echo "kg build exit=$?"
sha256sum docs/generated/knowledge-graph/graph.json
```

## Task 2: H1 honest operational errors (TDD)

**Files:** Create `tests/knowledge-graph/errors.js`, `tests/regression/sprint-151-kg-hardening.test.ts`. Modify `scripts/kg-build.js`, `tests/knowledge-graph/cli.js`, `io.js`, `build.js`, and the required modules the inventory finds.

- [ ] Inventory every throw site in the graph modules **and every module they require**:
  `git grep -n "throw\|new Error\|Error(" -- tests/knowledge-graph scripts/kg-build.js scripts/gotcha-registry.js scripts/generate-service-context.js scripts/lib`,
  plus the `buildDocRoutes` path; record the list.
- [ ] Write failing tests first: each failure class (YAML duplicate key, unsupported tag, JSON syntax, TS parse error,
  unsafe path, missing tracked file, loader failure) prints `<CODE> <path>:<line> (<family>.<code>)`; each input plants
  a secret-looking marker that must not appear in stdout or stderr; a foreign error with no location prints
  `KG_OPERATIONAL_ERROR -:- (unclassified)`.
- [ ] Producers: `inputError` (`io.js:9-13`), `OntologyInputError` (`build.js:76-83`) and each inventoried site attach
  `code`, `path`, `line`, `type` as fields. The message text may stay for developers but is never printed.
- [ ] Formatter: reads only those fields, with the allow-list keyed on error class and library error code.
- [ ] Launcher: `KG_LOADER_ERROR` for a failed `require`/register, separate from CLI failures.

```bash
npm exec --workspace=tests -- jest --runTestsByPath regression/sprint-151-kg-hardening.test.ts regression/sprint-150-kg-cli.test.ts --runInBand --no-cache
```

## Task 3: H2 stable CLI tests

**Files:** Modify `tests/regression/sprint-150-kg-cli.test.ts`.

- [ ] Move exit-class and output fixtures to in-process `main()` with injected streams **and injected environment**;
  run each with `GITHUB_ACTIONS` set to `true` and unset (`cli.js:57` reads it).
- [ ] Keep a named list of real-subprocess wiring tests; give each an explicit Jest timeout above its child timeout,
  and assert that ordering in a test.
- [ ] Run the root suite under Turbo twice and record timings.

```bash
npm test > /tmp/npm-test-run1.log 2>&1; echo "npm test exit=$?"; tail -20 /tmp/npm-test-run1.log
```

## Task 4: H3 tracked doc routes and H5 plain-JS helpers

**Files:** Create `scripts/lib/tracked-files.js`, `scripts/lib/doc-links.js`, `scripts/lib/doc-routes.js`. Modify `tests/regression/helpers/workspaces.ts`, `scripts/generate-docs.ts`, `tests/knowledge-graph/io.js`, `documents.js`, `build.js`.

- [ ] Failing test first, proven red before the change: a **tracked** concept page links an **untracked** ADR file
  present on disk. Before H3 the disk-built routes rewrite the link and the page passes; after H3 the graph reports
  `PUBLIC_OUTPUT_STALE` for that page. A second case keeps the generator's default disk behavior unchanged.
- [ ] The graph passes `buildDocRoutes` the full `trackedAt(rootDir)` list, not `listSources` output (which omits
  `services/*/CONTEXT.md`, needed at `generate-docs.ts:240-246`).
- [ ] Move `trackedAt`, `rewriteDocLinks` and `buildDocRoutes` to plain JS; TS files re-export them. Inventory every
  caller with a live search and run each caller's suite before committing.
- [ ] Failing test: `tests/knowledge-graph/*.js` load with plain `node` and no tsx registration. Then decide on
  evidence whether the launcher still needs tsx; record the finding. Update the launcher vocabulary test only if the
  launcher changes.
- [ ] Record graph SHA-256 after H3 and after H5; explain any difference from Task 1.

## Task 5: H4 grouped annotations and H6 parenthesized callee

**Files:** Modify `tests/knowledge-graph/cli.js`, `tests/knowledge-graph/events.js`, `tests/regression/sprint-133-pr-q-event-routes.test.ts`.

- [ ] Failing tests: diagnostics with **more distinct codes than the cap** produce exactly `cap` annotations (plus one
  summary line if the design adds one; assert the exact count), each with its code's count and first evidence; every
  diagnostic still prints in the plain log; A's escape tests still pass. Check GitHub's current annotation limits
  and cite the source.
- [ ] Failing test: `(shared.publishEvent)(...)` on a recognized receiver is recognized; parenthesized unrecognized
  forms still fail S133.
- [ ] Record graph SHA-256 after H6; explain any difference (a newly recognized publication is expected to add edges).

## Task 6: Sidecar reader and navigation contract (TDD)

**Files:** Create `scripts/lib/describes.js`, `scripts/lib/adr-nav.js`, `tests/regression/sprint-151-kg-describes.test.ts`, `tests/regression/sprint-151-adr-nav.test.ts`.

- [ ] Failing tests in `sprint-151-adr-nav.test.ts`, on **fixture** ADRs and a fixture groups file only (the live
  ADRs gain their lines in Task 10): the groups file validates (unique keys, labels, group order); `**Nav group**:`
  must name a key; `**Nav order**:` must be a positive integer, unique within its group; an ADR missing either line
  is a named error. `stripAdrNavLines` turns a fixture ADR with the two lines under its H1 back into the exact bytes
  without them, for a converted ADR (with `## In plain words`) and an unconverted one.
- [ ] Failing tests in `sprint-151-kg-describes.test.ts`: the reader rejects malformed JSON, unknown keys, non-ISO
  dates, and targets outside PublicPage → Concept/ADR. D6 arithmetic: `review_by` up to 6 calendar months after
  `checked` passes, one day more fails; `2026-08-31` + 6 months is `2027-02-28`; dates parsed in UTC the way the
  gotcha registry does. Overdue from an explicit `asOf`: the day before and the day of `review_by` are not overdue,
  the day after is.

## Task 7: B3 sidecars in the graph (TDD)

**Files:** Modify `tests/knowledge-graph/io.js`, `documents.js`, `build.js`, `cli.js`, `tests/regression/sprint-151-kg-describes.test.ts`. Create concept sidecars.

- [ ] Failing tests: `listSources` gains exactly `docs/concepts/*.describes.json` (`docs/adr/nav-groups.json` follows in Task 10);
  an untracked sidecar is ignored; reads go through `sourcePath` containment; sidecar `describes` edges are evidenced
  in the sidecar file; an unknown target is a named warning; a sidecar for a page with no node is a warning; a
  malformed tracked sidecar is exit 1 in `kg` (this fails CI's blocking `node scripts/kg-build.js check`, as
  intended); `checked` and `review_by` are stored as PublicPage attributes.
- [ ] Failing tests for time: `graph.json` bytes are identical for two `--as-of` dates; `kg check --as-of` reports
  overdue only after `review_by` and prints the date used.
- [ ] Confirm the landing build and the doc-link gates ignore the new JSON (run them; record the result).
- [ ] Seed sidecars only where a concept page already links an ADR or concept explicitly; cite each link as evidence.
  `git add` each new sidecar before any live `kg` check (critical note 17).
  Leave other pages undeclared and let coverage report the count.

## Task 8: B1 `kg impact` (TDD)

**Files:** Create `tests/knowledge-graph/impact.js`, `tests/regression/sprint-151-kg-impact.test.ts`. Modify `tests/knowledge-graph/cli.js`.

Implement the spec's *B1 contract* (Targets, Resolution, Walks, Output, Coverage). Tests first, in this order:

- [ ] **Targets:** every row of the exit table, including `adr:` alone (exit 2), absolute path and `..` (exit 2),
  `adr:999` (exit 0, `no such node`), a deleted path (exit 0, owner and scope only, `not tracked`; deleting a declared
  ADR lists the declaring page as `DESCRIBES_TARGET_UNKNOWN` in that target's coverage), a directory with
  a trailing `/` expanding to tracked files, several arguments, `--stdin` with the same results as arguments, and
  `--stdin -z` keeping a fixture path that contains a newline; `path:` and `demo-story:` node IDs (live example:
  `path:docs/concepts/`).
- [ ] **Edge-table test on a synthetic in-memory graph** holding at least one edge of every `EDGE_TYPES` entry
  (`build.js:28-43`), including `governs`, `realized-by` and `demonstrates`, which no producer emits: each listed
  (start type, edge, direction) yields at least one entry; every other combination yields none.
- [ ] **Resolution, fixture repo:** two publishers and one subscriber of an event: impact of publisher A, by `service:A`
  and by A's publication file, lists the subscriber and not publisher B; `event:<name>` lists both publishers; an
  event definition file resolves no Event and coverage says so; a file evidencing `supersedes` starts at the
  superseded ADR; a generated page's source markdown starts at the ADR or concept and lists the page as a direct
  resolution without walking its sidecar; a sidecar-only change starts at the page and walks to its targets;
  `docs/BUGS.md` and `bug:<id>` fill the fixing-PRs group with the `fixed-by` edge's evidence; owner matching is
  whole-segment (`services/a-x/` is not `services/a/`); a gotcha scope matches through `scopeMatches`; a gotcha's
  `.md` resolves to its paired gotcha; an existing unrelated node is never listed; every node in a target's
  `resolved` also appears in its type's group (a resolved Endpoint in `endpoints`, a resolved Bug in `bugs`).
- [ ] **Output:** each walk route's `path` hops are `{ edge, direction }` with the stored edge unchanged; replaying
  `path` from `start` ends at `node`; routes deduplicated and sorted by the spec's rule (direct before walk; direct by
  target, via, evidence; walk by start, then path signature); all twelve groups present in order; text prints
  per-group counts first; a reverse
  `describes` hop renders as `adr:N ← describes ← page:/route`; `--json` bytes identical across two runs.
- [ ] **Coverage:** per-target lines (`not a graph source`, `graph source, no evidence here`, `not tracked`,
  `no such node`, event-definition note); `gaps.knownLimits` always printed; `gaps.incompleteFamilies` derived from
  the build's coverage, tested with an incomplete non-event family (a fixture with a duplicate ADR number makes
  `adrs` incomplete).
- [ ] Implement. No writes. One graph build per invocation. The walk table and the edge-evidence start table are each
  one constant in `impact.js`.
- [ ] Live smoke with expected results, outputs pasted into the ledger:
  `services/request-service/src/routes/dibs.ts` (notification-service reached through `dibs_expired`; cleanup-service
  never reached through `publishes`), `docs/adr/ADR-008-three-column-dashboard.md` (ADR-005 through `supersedes`),
  `infrastructure/postgres/migrations/20261003-inventory-schema.sql` (`schema:inventory`, then request-service),
  `infrastructure/postgres/migrations/20261106-matches-offer-id-index.sql` (empty, `graph source, no evidence here`),
  and `service:request-service` with counts per group recorded (Codex measured 259 nodes and nine services with
  unrestricted traversal in round 3).

## Task 9: B6 ADR number report and B4 stale warning

**Files:** Create `tests/knowledge-graph/adrs.js`. Modify `cli.js`, `scripts/feedback-loop.js`, `sprint-151-kg-impact.test.ts`, `sprint-151-kg-describes.test.ts`.

- [ ] B6 failing fixture with gaps and two files sharing one number: the report reads tracked `docs/adr/ADR-*.md`
  filenames (not graph ADR nodes, which drop duplicates, `documents.js:314-329`), counts the shared number as
  occupied and never as a gap, lists it under duplicates with both files, and prints the highest and the
  open-branch caveat.
- [ ] B4: `feedback:check`'s stale-page function takes the changed-file list as an argument; tests supply a non-empty
  set. The CLI path still uses the staged diff and does not build the graph. A malformed sidecar is a warning only.
  Staged deletions are kept for this section only: a fixture deleting a declared ADR warns for the declaring page;
  the existing CONTEXT checks still drop deletions.
- [ ] Failing CLI test with **nothing staged**: `feedback:check --as-of <date>` still prints the date used and the
  overdue page (today `main()` returns early at `feedback-loop.js:421-426`); stale-page warnings stay staged-only.

## Task 10: B5 ADR navigation from metadata

**Files:** Create `docs/adr/nav-groups.json`, `docs/adr/ADR-109-*.md` (first draft). Modify `scripts/generate-docs.ts`, `tests/knowledge-graph/io.js`, `documents.js`, all ADRs, `tests/regression/sprint-151-adr-nav.test.ts`.

- [ ] Recheck ADR-109 is free, then draft `docs/adr/ADR-109-*.md` from the template (finished in Task 12), so the live
  navigation test below can see it. Create `docs/adr/nav-groups.json`. `git add` both before any live `kg` check
  (critical note 17).
- [ ] Failing test: derived navigation (group order from `nav-groups.json`, then `**Nav order**:`) equals the committed
  Task 1 baseline plus exactly ADR-109 first in Infrastructure, above ADR-108 (D8; Infrastructure lists newest
  first, `generate-docs.ts:863-866`). Red case: ordering Foundation numerically (ADR-004, ADR-010, …) fails, since
  the baseline starts ADR-107, ADR-004, ADR-010.
- [ ] Failing test: after regeneration, every existing ADR's generated JSON is byte-equal to its `ee0840f4` output,
  asserted by name for ADR-107; a synthetic unconverted ADR (no `## In plain words`) keeps `meta: null`, since no ADR
  at `ee0840f4` is unconverted; no published field
  (`description`, `meta`, `plain`, `builders`, `content`) contains `Nav group` or `Nav order`; ADR-024's page still
  shows its `**Tags**:` line.
- [ ] Failing test: the graph reports no `PUBLIC_OUTPUT_STALE` for ADR pages after regeneration, because its expected
  content (`documents.js:571-575`) also applies `stripAdrNavLines`; without that change it reports every ADR stale.
- [ ] `listSources` gains `docs/adr/nav-groups.json`; the graph validates every ADR's two lines against it.
- [ ] Add the two lines directly under each H1, mechanically from `ADR_GROUPS` positions (×10; ADR-109 gets 5);
  replace the list with derivation; call `stripAdrNavLines` first in the ADR loop (`generate-docs.ts:529-555`);
  regenerate. Record the graph SHA (evidence line numbers shift by two) and explain the difference.

## Task 11: B2 agent wiring (D5)

**Files:** Modify `claude.md`, `AGENTS.md`, `.claude/agents/process-reviewer.md`.

- [ ] Bootstrap step 5 and AGENTS.md: run `npm run kg -- impact <path>...` once for the paths you will touch.
- [ ] process-reviewer step 3: one run of
  `git diff -z --name-only origin/master...HEAD | npm run kg -- impact --stdin -z`; check CONTEXT files, linked ADRs and
  reported public pages (the branch-wide stale-page check). State that governing ADRs remain the reviewer's judgment,
  because the graph has no `governs` producer.
- [ ] Confirm `scripts/service-context-hook.js` is unchanged (`git diff --quiet origin/master -- scripts/service-context-hook.js`).

## Task 12: User guides, concept page and ADR-109

**Files:** `docs/guides/testing-guide.md`, `docs/concepts/how-karmyq-learns.md` (+ sidecar), `docs/adr/ADR-109-*.md`, `docs/adr/README.md`, `docs/adr/ADR-108-*.md`, `apps/landing/src/data/docs/`.

- [ ] Finish ADR-109 (drafted in Task 10), plain words first; index entry; ADR-108 pointer only; keep its navigation
  lines; re-run the Task 10 navigation and published-output tests. The only existing ADR whose published JSON may
  now differ from `ee0840f4` is ADR-108, through its new pointer; the test names that exception.
- [ ] Regenerate landing docs from source; never hand-edit generated JSON; stage new ignored pages as `apps/claude.md` requires.

## Task 13: CONTEXT, claude.md files, IDEAS

**Files:** `scripts/claude.md`, `tests/claude.md`, `docs/IDEAS.md`.

- [ ] Module ownership (`errors.js`, `impact.js`, `adrs.js`, `scripts/lib/*`), test placement, sidecar convention, `nav-groups.json`.
- [ ] IDEAS: dated note on the sequence entry; Sprint A follow-ups closed by this sprint; landing-page sidecars deferred (D9).
- [ ] Note in `scripts/claude.md` that `feedback:check` sees only the staged diff; branch-wide stale pages come from
  process-reviewer's `kg impact` run.

## Task 14: SDLC quality gates

- [ ] **Testing:** `npm test` green on a clean tree; record SHA, command, exit, cache state.
- [ ] **Simplify:** `/simplify` on the branch diff. Verification: findings applied or justified in the ledger.
- [ ] **Code review:** `/code-review` on the branch diff. Verification: correctness findings resolved.
- [ ] **Security review:** `/security-review` on the branch diff, with attention to H1 disclosure, target and sidecar
  path handling, `--stdin` input and annotation escaping. Verification: real findings fixed, dismissals justified.
- [ ] Step 5b self-audit of this plan's citations against the final code.

## Task 15: Final verification

- [ ] `npm run type-check`.
- [ ] `/pre-commit-check` once (`bash scripts/pre-commit-check.sh`); git pre-commit feedback check and pre-push hooks retained.
- [ ] process-reviewer once on the full branch diff.
- [ ] Handoff updated: task table, evidence ledger, next reader is Codex's review.

## Task 16: Ship (only with the maintainer's explicit authorization)

- [ ] Re-derive version from `origin/master` (11.125.0 if unchanged); open the PR with the ledger; Codex reviews the PR head.
- [ ] Merge and deploy only on the maintainer's explicit word, using the `/deploy` skill; read master CodeQL alerts after merge.
