# Knowledge graph Sprint B Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development
> (recommended) or superpowers:executing-plans to implement this plan task-by-task.
> **Subagent models:** implementers and per-task reviewers run on `sonnet` (`haiku` for a
> one-file mechanical task); only the final whole-branch review runs on `opus`. Pass the
> model on every dispatch; SDD's fix-loop escalation still applies.
> **Maintainer roles (2026-12-10):** Claude executes; Codex reviews. Execution stops before PR creation
> with a clean, tested branch unless the maintainer says otherwise.

**Status:** Draft, revision 2. Scope and decisions D1–D7 approved by the maintainer on 2026-12-10. Codex's planning
review rounds 1 (R1-1..R1-13, at `d04f0ef0`) , 2 (R2-1..R2-5, at `c0d8b3aa`), 3 (R3-1..R3-2, at `fa91f06c`) and 4 (R4-1..R4-2, at `98c501df`) are
addressed here; the spec's
*Planning review* tables map each finding.
Not approved for execution until Codex confirms the fixes and the maintainer confirms.

**Goal:** Make the Sprint A graph answer impact questions for agents and flag possibly stale public pages, after fixing
the Sprint A follow-ups those features depend on.

**Architecture:** New `impact` and `adrs` commands sit in the existing CLI (`tests/knowledge-graph/cli.js`) over the
same in-memory graph. `describes:` sidecars and ADR `**Tags**:` lines are new explicit sources read by the existing
document scanner; `feedback:check` reads sidecars through a small dependency-free reader.

**Tech Stack:** the canonical stack in `CLAUDE.md` → *System Architecture*. No dependency changes.

**Spec:** `docs/superpowers/specs/2026-12-10-sprint-151-knowledge-graph-b-design.md`. Read it in full first.

**Branch/base:** `feature/sprint-151-knowledge-graph-b`, cut from `origin/master` `ee0840f4` (#350, v11.124.0).

---

## File Map

### New files to create

| File | Responsibility |
|------|---------------|
| `tests/knowledge-graph/errors.js` | Closed error-type allow-list and formatter for H1 (code, path, line, type) |
| `tests/knowledge-graph/impact.js` | Target resolution, grouping and output for `kg impact` (B1) |
| `tests/knowledge-graph/adrs.js` | ADR number report (B6) |
| `scripts/lib/describes.js` | Dependency-free sidecar reader shared by the graph and `feedback:check` (B3/B4) |
| `scripts/lib/tracked-files.js` | Plain-JS NUL-delimited tracked-file lister moved from `workspaces.ts` (H5) |
| `scripts/lib/doc-links.js` | Plain-JS `rewriteDocLinks` moved from `generate-docs.ts` (H5) |
| `tests/regression/sprint-151-kg-hardening.test.ts` | H1, H3–H6 |
| `tests/regression/sprint-151-kg-impact.test.ts` | B1, B6 |
| `tests/regression/sprint-151-kg-describes.test.ts` | Created in Task 6 (reader contract); extended in Task 9 (B3, B4) |
| `tests/regression/sprint-151-adr-tags.test.ts` | Created in Task 6 (tag vocabulary); extended in Task 10 (B5 navigation equivalence) |
| `docs/concepts/*.describes.json`, `apps/landing/src/app/{how-it-works,principles,research}/describes.json` | Seeded only from explicit links already in each page (Task 9) |
| `docs/adr/ADR-109-*.md` | Maintainer-allocated; recheck for collision first |

### Existing files to modify

| File | Change |
|------|--------|
| `scripts/kg-build.js` | Loader vs CLI failure codes (H1); tsx registration kept or removed on evidence (H5) |
| `tests/knowledge-graph/cli.js` | H1 error format, H4 grouped annotations, `impact`/`adrs` commands and argument parsing |
| `tests/knowledge-graph/io.js`, `documents.js`, `build.js`, `events.js` | H1 structured fields at throw sites (`io.js` `inputError`, `build.js` `OntologyInputError`, others found by search); H5 imports; H3 inventory routes; H6 parens; sidecar patterns and the three exact `page.tsx` paths in `listSources`; PublicPage nodes for the three hand-written routes; tags as sources |
| `tests/regression/helpers/workspaces.ts` | Re-export `scripts/lib/tracked-files.js`; existing callers unchanged |
| `scripts/generate-docs.ts` | Re-export `rewriteDocLinks`; injectable lister for `buildDocRoutes` (H3); `ADR_GROUPS` derived from tags (B5) |
| `tests/regression/sprint-150-kg-cli.test.ts` | In-process exit-class tests; named subprocess set with explicit timeouts (H2); launcher vocabulary test updated if H5 changes the launcher |
| `tests/regression/sprint-133-pr-q-event-routes.test.ts` | Parenthesized-callee fixture (H6); all negative fixtures stay red |
| `docs/ontology.yaml` | ADR tag vocabulary with group labels and order (B5); sidecar contract notes |
| `docs/adr/ADR-*.md` (only those in `ADR_GROUPS`) | Add a `**Tags**:` line (current group) and a `**Nav order**:` line (current position ×10) each |
| `docs/adr/README.md`, `docs/adr/ADR-108-*.md` | ADR-109 index entry; pointer in ADR-108 *Later boundaries* |
| `scripts/feedback-loop.js` | Advisory stale-page section (B4), taking its change set as an argument; overdue-review section with `--as-of` that runs even when nothing is staged |
| `claude.md`, `AGENTS.md`, `.claude/agents/process-reviewer.md` | `kg impact` in bootstrap step 5 and review step 3 (B2, D5) |
| `docs/guides/testing-guide.md`, `docs/concepts/how-karmyq-learns.md` | Commands, error format, sidecars, B limits |
| `scripts/claude.md`, `tests/claude.md` | Module ownership and test placement |
| `apps/landing/src/data/docs/` | Regenerated from sources only |
| `docs/IDEAS.md` | Dated note: Sprint B planned/executed; follow-ups closed |
| `package.json`, `package-lock.json` | Version 11.125.0 at PR time only: `package.json` `version` and the lockfile's two root version lines (the one lockfile exception, critical note 10) |
| `.claude/handoff/CURRENT_HANDOFF.md` | Progress, evidence, next reader |

`scripts/service-context-hook.js` is **not** modified (D5).

---

## ⚠️ Critical Implementation Notes (read before Task 2)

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

## Task 1: Baseline and preconditions

**Files:** none modified; evidence goes in the handoff.

- [ ] Re-read the Sprint 150 deploy (planning saw master CI/CD run 48679812325 on `ee0840f4` succeed, *Deploy to
  Demo* included, 2026-12-11 00:33 UTC, and karmyq.org/docs show `ee0840f4` with ADR-108). Write the Sprint 150
  closeout into the archived handoff and rename it from `MERGED` to `SHIPPED`.
- [ ] `git fetch origin`; confirm `origin/master` is still `ee0840f4` or merge it in (no rebase). `gh pr list`.
- [ ] Recheck that ADR-109 is free on master and in open PRs.
- [ ] `npm ci` (in a cloud session, installing project packages needs the maintainer's yes first), then record `npm run kg -- check` counts,
  per-family coverage, and `npm run kg -- build` graph SHA-256. This is the byte baseline for B-A3.
- [ ] Record `npm test` duration and any CLI-suite timeouts as the H2 baseline.

```bash
git rev-parse HEAD
npm run kg -- check > /tmp/kg-check-baseline.log 2>&1; echo "kg check exit=$?"; head -20 /tmp/kg-check-baseline.log
npm run kg -- build > /tmp/kg-build-baseline.log 2>&1; echo "kg build exit=$?"
sha256sum docs/generated/knowledge-graph/graph.json
```

## Task 2: H1 honest operational errors (TDD)

**Files:** Create `tests/knowledge-graph/errors.js`, `tests/regression/sprint-151-kg-hardening.test.ts`. Modify `scripts/kg-build.js`, `tests/knowledge-graph/cli.js`, `tests/knowledge-graph/io.js`, `tests/knowledge-graph/build.js`, and any other graph throw site the inventory finds.

- [ ] Inventory every throw site in `tests/knowledge-graph/` and `scripts/kg-build.js` with a live search
  (`git grep -n "throw\|new Error\|Error(" -- tests/knowledge-graph scripts/kg-build.js`); record the list.
- [ ] Write failing tests first: each failure class (YAML duplicate key, unsupported tag, JSON syntax, TS parse error,
  unsafe path, missing tracked file, loader failure) prints `code path:line (type)`; each input plants a
  secret-looking marker that must not appear in stdout or stderr; a foreign error with no location prints
  `KG_OPERATIONAL_ERROR -:- (type: unclassified)`.
- [ ] Producers: `inputError` (`io.js:9-13`), `OntologyInputError` (`build.js:76-83`) and each inventoried site attach
  `code`, `path`, `line`, `type` as fields. The message text may stay for developers but is never printed.
- [ ] Formatter: reads only those fields, with the allow-list keyed on error class and library error code.
- [ ] Launcher: `KG_LOADER_ERROR` for a failed `require`/register, separate from CLI failures.

```bash
npm exec --workspace=tests -- jest --runTestsByPath regression/sprint-151-kg-hardening.test.ts regression/sprint-150-kg-cli.test.ts --runInBand --no-cache
```

## Task 3: H2 stable CLI tests

**Files:** Modify `tests/regression/sprint-150-kg-cli.test.ts`.

- [ ] Move exit-class and output fixtures to in-process `main()` with injected streams.
- [ ] Keep a named list of real-subprocess wiring tests; give each an explicit Jest timeout above its child timeout.
- [ ] Run the root suite under Turbo twice and record timings.

```bash
npm test > /tmp/npm-test-run1.log 2>&1; echo "npm test exit=$?"; tail -20 /tmp/npm-test-run1.log
```

## Task 4: H3 tracked doc routes and H5 plain-JS helpers

**Files:** Create `scripts/lib/tracked-files.js`, `scripts/lib/doc-links.js`. Modify `tests/regression/helpers/workspaces.ts`, `scripts/generate-docs.ts`, `tests/knowledge-graph/io.js`, `documents.js`.

- [ ] Failing test first, proven red before the change: a **tracked** concept page links an **untracked** ADR file
  present on disk. Today the disk-built routes treat that ADR as published, so the link is rewritten to its route
  and the page passes. After H3 the inventory-built routes leave the link unrewritten and the graph reports it.
  A second case keeps the generator's default disk behavior unchanged. (An untracked file alone already creates no
  page fact, `io.js:21-31` and `documents.js:579-596`, so that is not a red case.)
- [ ] Move `trackedAt` and `rewriteDocLinks` to plain JS; TS files re-export them. Inventory every caller with a live
  search and run each caller's suite before committing (as Sprint 150's N2 did for the tracked helper).
- [ ] Decide on evidence whether the launcher still needs tsx; record the finding. Update the launcher vocabulary test
  only if the launcher changes.
- [ ] Compare graph SHA-256 with Task 1; explain any difference.

## Task 5: H4 grouped annotations and H6 parenthesized callee

**Files:** Modify `tests/knowledge-graph/cli.js`, `tests/knowledge-graph/events.js`, `tests/regression/sprint-133-pr-q-event-routes.test.ts`.

- [ ] Failing tests: diagnostics with **more distinct codes than the cap** produce exactly `cap` annotations (plus one
  summary line if the design adds one; assert the exact count), each with its code's count and first evidence; every
  diagnostic still prints in the plain log; A's escape tests still pass. Check GitHub's current annotation limits
  and cite the source.
- [ ] Failing test: `(shared.publishEvent)(...)` on a recognized receiver is recognized; parenthesized unrecognized
  forms still fail S133.

## Task 6: Ontology tag vocabulary and sidecar contract (TDD)

**Files:** Modify `docs/ontology.yaml`, `tests/knowledge-graph/build.js`. Create `scripts/lib/describes.js`, `tests/regression/sprint-151-adr-tags.test.ts`, `tests/regression/sprint-151-kg-describes.test.ts`.

- [ ] Failing tests in `sprint-151-adr-tags.test.ts`: tag vocabulary validates (labels, group order, unique tags);
  unknown tag rejected; `**Nav order**:` must be a positive integer, unique within its group.
- [ ] Failing tests in `sprint-151-kg-describes.test.ts`: the reader rejects malformed JSON, unknown keys, non-ISO
  dates, `review_by` more than 6 months after `checked`, and targets outside PublicPage → Concept/ADR. Overdue is
  computed from an explicit `asOf` argument (one day before `review_by`: not overdue; one day after: overdue).
- [ ] Decide whether `formatVersion` changes; the decision is a test in `sprint-151-adr-tags.test.ts`.

## Task 7: B1 `kg impact` (TDD)

**Files:** Create `tests/knowledge-graph/impact.js`, `tests/regression/sprint-151-kg-impact.test.ts`. Modify `tests/knowledge-graph/cli.js`.

- [ ] Failing tests on a fixture repo: node-ID target, path target (evidence file, owning service directory, gotcha
  glob), unknown path (exit 0, empty, coverage printed), malformed node ID (exit 2), operational failure (exit 1),
  deterministic text and `--json` bytes, event consumers reached through Service → Event → Service with both hops
  and each hop's edge evidence in `path`, an existing but unrelated node never listed, coverage stating
  `governs: no producer`, an ADR source path that reports its declaring page through the incoming `describes` edge
  with that edge's evidence, and a sidecar-only path that resolves to its page and the page's targets (endpoints of
  edges evidenced in the file).
- [ ] Failing tests for the walk rules (spec *Impact resolution rules* and *Impact walk rules*): with two publishers
  and one subscriber of an event, impact of publisher A lists the subscriber and **not** publisher B, both for the
  target `service:A` and for the target **file path** of A's publication site; `kg impact event:<name>` lists both
  publishers; an event definition file resolves no Event start and coverage says so; a resolved Bug lists its fixing
  PR in the fixing-PRs group, starting at the Bug, with the `fixed-by` edge's evidence; a table-driven test runs every edge type in
  both directions and asserts only the listed walks produce results; no second hop from a reached node except
  publisher → event → subscriber.
- [ ] Failing tests for path shape: each hop is `{ edge, direction }` with the stored edge unchanged; replaying `path`
  from `start` ends at `node`; a reverse `describes` hop renders as `adr:N ← describes ← page:/route` in text.
- [ ] Implement. No writes. Keep the walk table in one constant in `impact.js`. ADRs appear only through `related-to`,
  `supersedes` and `describes` edges.
- [ ] Live smoke also runs `kg impact service:request-service` and records the counts per group, as a check against
  the over-reach Codex measured in round 3 (259 nodes, nine services, with unrestricted traversal).
- [ ] Live smoke on three paths (a service source file, an ADR, a migration); paste outputs into the ledger.

## Task 8: B6 ADR number report

**Files:** Create `tests/knowledge-graph/adrs.js`. Modify `cli.js`, `sprint-151-kg-impact.test.ts`.

- [ ] Failing fixture with gaps and a duplicate number; output lists numbers, highest, gaps and the open-branch caveat.

## Task 9: B3 sidecars in the graph and B4 stale warning

**Files:** Modify `tests/knowledge-graph/io.js`, `tests/knowledge-graph/documents.js`, `tests/knowledge-graph/cli.js`, `scripts/feedback-loop.js`, `tests/regression/sprint-151-kg-describes.test.ts`. Create sidecar files.

- [ ] Failing tests: `listSources` includes tracked sidecars and the three exact `page.tsx` paths only (an untracked
  sidecar is ignored; an absent or untracked `page.tsx` produces no node); reads go through
  `sourcePath` containment; each of `/how-it-works`, `/principles`, `/research` gets a PublicPage node evidenced by
  its tracked `page.tsx`; sidecar `describes` edges carry evidence; an unknown target is a named warning; a sidecar
  for a page with no node is a warning; malformed tracked sidecars (bad JSON, unknown key, bad date) are exit 1 in
  `kg` and a warning only in `feedback:check`.
- [ ] Failing tests for time: `graph.json` bytes are identical for two `--as-of` dates; `kg check --as-of` reports
  overdue only after `review_by` and prints the date used.
- [ ] `feedback:check`'s stale-page function takes the changed-file list as an argument; tests supply a non-empty
  set. The CLI path still uses the staged diff and does not build the graph.
- [ ] Failing CLI test with **nothing staged**: `feedback:check --as-of <date>` still prints the date used and the
  overdue page (today `main()` returns early at `feedback-loop.js:421-426`); stale-page warnings stay staged-only.
- [ ] Confirm the landing build and the doc-link gates ignore the new JSON sidecars (run them; record the result).
- [ ] Seed sidecars only where a page already links an ADR or concept explicitly; cite the link as evidence in the PR.
  Leave other pages undeclared and let coverage report the count.

## Task 10: B5 ADR tags drive navigation

**Files:** Modify `scripts/generate-docs.ts`, ADRs in `ADR_GROUPS`, `docs/ontology.yaml`. Create `tests/regression/sprint-151-adr-tags.test.ts`.

- [ ] Before any change, save generated `nav.json` as the baseline.
- [ ] Failing test: navigation derived from tags and nav order equals the baseline byte for byte. Include Foundation's
  first three (ADR-107, ADR-004, ADR-010) as an explicit assertion, since numeric order would differ.
- [ ] Add `**Tags**:` and `**Nav order**:` lines mechanically from `ADR_GROUPS` positions (×10); replace the list with
  derivation; regenerate; `nav.json` byte-equal to the baseline.

## Task 11: B2 agent wiring (D5)

**Files:** Modify `claude.md`, `AGENTS.md`, `.claude/agents/process-reviewer.md`.

- [ ] Bootstrap step 5 and AGENTS.md: run `npm run kg -- impact <path>` for the area you will touch.
- [ ] process-reviewer step 3: run `kg impact` over `git diff --name-only origin/master...HEAD`; check CONTEXT files,
  linked ADRs and described public pages (the branch-wide stale-page check). State that governing ADRs remain the
  reviewer's judgment, because the graph has no `governs` producer.
- [ ] Confirm `scripts/service-context-hook.js` is unchanged (`git diff --quiet origin/master -- scripts/service-context-hook.js`).

## Task 12: User guides, concept page and ADR-109

**Files:** `docs/guides/testing-guide.md`, `docs/concepts/how-karmyq-learns.md` (+ sidecar), `docs/adr/ADR-109-*.md`, `docs/adr/README.md`, `docs/adr/ADR-108-*.md`, `apps/landing/src/data/docs/`.

- [ ] ADR-109 from the template, plain words first; index entry; ADR-108 pointer only. No `**Tags**:` or
  `**Nav order**:` line (R2-4); re-run the Task 10 navigation test after adding it to prove `nav.json` is unchanged.
- [ ] Regenerate landing docs from source; never hand-edit generated JSON; stage new ignored pages as `apps/claude.md` requires.

## Task 13: CONTEXT, claude.md files, IDEAS

**Files:** `scripts/claude.md`, `tests/claude.md`, `docs/IDEAS.md`.

- [ ] Module ownership (`errors.js`, `impact.js`, `adrs.js`, `scripts/lib/*`), test placement, sidecar convention.
- [ ] IDEAS: dated note on the sequence entry; Sprint A follow-ups closed by this sprint.
- [ ] Note in `scripts/claude.md` that `feedback:check` sees only the staged diff; branch-wide stale pages come from
  process-reviewer's `kg impact` run.

## Task 14: SDLC quality gates

- [ ] **Testing:** `npm test` green on a clean tree; record SHA, command, exit, cache state.
- [ ] **Simplify:** `/simplify` on the branch diff. Verification: findings applied or justified in the ledger.
- [ ] **Code review:** `/code-review` on the branch diff. Verification: correctness findings resolved.
- [ ] **Security review:** `/security-review` on the branch diff, with attention to H1 disclosure, sidecar path
  handling and annotation escaping. Verification: real findings fixed, dismissals justified.
- [ ] Step 5b self-audit of this plan's citations against the final code.

## Task 15: Final verification

- [ ] `npm run type-check`.
- [ ] `/pre-commit-check` once (`bash scripts/pre-commit-check.sh`); git pre-commit feedback check and pre-push hooks retained.
- [ ] process-reviewer once on the full branch diff.
- [ ] Handoff updated: task table, evidence ledger, next reader is Codex's review.

## Task 16: Ship (only with the maintainer's explicit authorization)

- [ ] Re-derive version from `origin/master` (11.125.0 if unchanged); open the PR with the ledger; Codex reviews the PR head.
- [ ] Merge and deploy only on the maintainer's explicit word, using the `/deploy` skill; read master CodeQL alerts after merge.
