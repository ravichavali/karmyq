# Knowledge graph Sprint B Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development
> (recommended) or superpowers:executing-plans to implement this plan task-by-task.
> **Subagent models:** implementers and per-task reviewers run on `sonnet` (`haiku` for a
> one-file mechanical task); only the final whole-branch review runs on `opus`. Pass the
> model on every dispatch; SDD's fix-loop escalation still applies.
> **Maintainer roles (2026-12-10):** Claude executes; Codex reviews. Execution stops before PR creation
> with a clean, tested branch unless the maintainer says otherwise.

**Status:** Draft. Scope and decisions D1–D7 approved by the maintainer on 2026-12-10. Awaiting Codex's planning
review; not approved for execution until that review is resolved and the maintainer confirms.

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
| `tests/regression/sprint-151-kg-describes.test.ts` | B3, B4 |
| `tests/regression/sprint-151-adr-tags.test.ts` | B5 navigation equivalence |
| `docs/concepts/*.describes.json`, `apps/landing/src/app/{how-it-works,principles,research}/describes.json` | Seeded only from explicit links already in each page (Task 9) |
| `docs/adr/ADR-109-*.md` | Maintainer-allocated; recheck for collision first |

### Existing files to modify

| File | Change |
|------|--------|
| `scripts/kg-build.js` | Loader vs CLI failure codes (H1); tsx registration kept or removed on evidence (H5) |
| `tests/knowledge-graph/cli.js` | H1 error format, H4 grouped annotations, `impact`/`adrs` commands and argument parsing |
| `tests/knowledge-graph/io.js`, `documents.js`, `build.js`, `events.js` | H5 imports, H3 inventory routes, H6 parens, sidecars and tags as sources |
| `tests/regression/helpers/workspaces.ts` | Re-export `scripts/lib/tracked-files.js`; existing callers unchanged |
| `scripts/generate-docs.ts` | Re-export `rewriteDocLinks`; injectable lister for `buildDocRoutes` (H3); `ADR_GROUPS` derived from tags (B5) |
| `tests/regression/sprint-150-kg-cli.test.ts` | In-process exit-class tests; named subprocess set with explicit timeouts (H2); launcher vocabulary test updated if H5 changes the launcher |
| `tests/regression/sprint-133-pr-q-event-routes.test.ts` | Parenthesized-callee fixture (H6); all negative fixtures stay red |
| `docs/ontology.yaml` | ADR tag vocabulary with group labels and order (B5); sidecar contract notes |
| `docs/adr/ADR-*.md` (only those in `ADR_GROUPS`) | Add one `**Tags**:` line each, matching current group |
| `docs/adr/README.md`, `docs/adr/ADR-108-*.md` | ADR-109 index entry; pointer in ADR-108 *Later boundaries* |
| `scripts/feedback-loop.js` | Advisory stale-page section (B4) |
| `claude.md`, `AGENTS.md`, `.claude/agents/process-reviewer.md` | `kg impact` in bootstrap step 5 and review step 3 (B2, D5) |
| `docs/guides/testing-guide.md`, `docs/concepts/how-karmyq-learns.md` | Commands, error format, sidecars, B limits |
| `scripts/claude.md`, `tests/claude.md` | Module ownership and test placement |
| `apps/landing/src/data/docs/` | Regenerated from sources only |
| `docs/IDEAS.md` | Dated note: Sprint B planned/executed; follow-ups closed |
| `package.json`, `package-lock.json` | Version 11.125.0 at PR time only (two root version lines in the lockfile) |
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
9. B5 must reproduce today's ADR navigation exactly, except for changes listed in the PR. Do not retag ADRs outside `ADR_GROUPS`.
10. No dependency, lockfile, demo-data, live database, RLS or role changes. `package.json` changes only scripts and version.
11. ADR-109 is maintainer-allocated; recheck for a collision before creating it.
12. Root graph tests start in `tests/regression/` per `tests/claude.md`; service or app tests start in that workspace's `tests/tdd/`.

---

## Task 1: Baseline and preconditions

**Files:** none modified; evidence goes in the handoff.

- [ ] Confirm the Sprint 150 deploy (master CI/CD run on `ee0840f4`, job count, Deploy job result; karmyq.org docs
  header shows `ee0840f4` and lists ADR-108). If it failed, stop and report: Sprint B does not start on an undeployed A.
- [ ] `git fetch origin`; confirm `origin/master` is still `ee0840f4` or merge it in (no rebase). `gh pr list`.
- [ ] Recheck that ADR-109 is free on master and in open PRs.
- [ ] `npm ci` (in a cloud session, installing project packages needs the maintainer's yes first), then record `npm run kg -- check` counts,
  per-family coverage, and `npm run kg -- build` graph SHA-256. This is the byte baseline for B-A3.
- [ ] Record `npm test` duration and any CLI-suite timeouts as the H2 baseline.

```bash
git rev-parse HEAD && npm run kg -- check | head -20 && npm run kg -- build && sha256sum docs/generated/knowledge-graph/graph.json
```

## Task 2: H1 honest operational errors (TDD)

**Files:** Create `tests/knowledge-graph/errors.js`, `tests/regression/sprint-151-kg-hardening.test.ts`. Modify `scripts/kg-build.js`, `tests/knowledge-graph/cli.js`.

- [ ] Write failing tests first: each failure class (YAML duplicate key, unsupported tag, JSON syntax, TS parse error,
  unsafe path, missing tracked file, loader failure) prints `code path:line (type)`; each input plants a
  secret-looking marker that must not appear in stdout or stderr; unknown errors print `type: unclassified`.
- [ ] Implement the allow-list keyed on error class and library error code. Never read `error.message` for output.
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
npm test 2>&1 | tail -20
```

## Task 4: H3 tracked doc routes and H5 plain-JS helpers

**Files:** Create `scripts/lib/tracked-files.js`, `scripts/lib/doc-links.js`. Modify `tests/regression/helpers/workspaces.ts`, `scripts/generate-docs.ts`, `tests/knowledge-graph/io.js`, `documents.js`.

- [ ] Failing test first: an untracked concept and ADR on disk do not create graph page facts, while the generator's
  default disk behavior is unchanged.
- [ ] Move `trackedAt` and `rewriteDocLinks` to plain JS; TS files re-export them. Inventory every caller with a live
  search and run each caller's suite before committing (as Sprint 150's N2 did for the tracked helper).
- [ ] Decide on evidence whether the launcher still needs tsx; record the finding. Update the launcher vocabulary test
  only if the launcher changes.
- [ ] Compare graph SHA-256 with Task 1; explain any difference.

## Task 5: H4 grouped annotations and H6 parenthesized callee

**Files:** Modify `tests/knowledge-graph/cli.js`, `tests/knowledge-graph/events.js`, `tests/regression/sprint-133-pr-q-event-routes.test.ts`.

- [ ] Failing tests: more diagnostics than the cap produce one annotation per code with count and first evidence;
  the full list still prints; A's escape tests still pass. Check GitHub's current annotation limits and cite the source.
- [ ] Failing test: `(shared.publishEvent)(...)` on a recognized receiver is recognized; parenthesized unrecognized
  forms still fail S133.

## Task 6: Ontology tag vocabulary and sidecar contract (TDD)

**Files:** Modify `docs/ontology.yaml`, `tests/knowledge-graph/build.js`. Create `scripts/lib/describes.js`.

- [ ] Failing tests: tag vocabulary validates (labels, order, unique tags); unknown tag rejected. Sidecar reader
  rejects malformed JSON, unknown keys, non-ISO dates, `review_by` more than 6 months after `checked`, and targets
  outside PublicPage → Concept/ADR.
- [ ] Decide whether `formatVersion` changes; test it.

## Task 7: B1 `kg impact` (TDD)

**Files:** Create `tests/knowledge-graph/impact.js`, `tests/regression/sprint-151-kg-impact.test.ts`. Modify `tests/knowledge-graph/cli.js`.

- [ ] Failing tests on a fixture repo: node-ID target, path target (evidence file, owning service directory, gotcha
  glob), unknown path (exit 0, empty, coverage printed), malformed node ID (exit 2), operational failure (exit 1),
  deterministic text and `--json` bytes, event consumers reached through Service → Event → Service.
- [ ] Implement. No writes.
- [ ] Live smoke on three paths (a service source file, an ADR, a migration); paste outputs into the ledger.

## Task 8: B6 ADR number report

**Files:** Create `tests/knowledge-graph/adrs.js`. Modify `cli.js`, `sprint-151-kg-impact.test.ts`.

- [ ] Failing fixture with gaps and a duplicate number; output lists numbers, highest, gaps and the open-branch caveat.

## Task 9: B3 sidecars in the graph and B4 stale warning

**Files:** Modify `tests/knowledge-graph/documents.js`, `scripts/feedback-loop.js`. Create `tests/regression/sprint-151-kg-describes.test.ts`, sidecar files.

- [ ] Failing tests: sidecar `describes` edges with evidence; unknown target and overdue review are named warnings;
  malformed sidecar is exit 1 in `kg` and a warning only in `feedback:check`.
- [ ] `feedback:check` lists pages whose targets' source files are in the change set, without building the graph.
- [ ] Seed sidecars only where a page already links an ADR or concept explicitly; cite the link as evidence in the PR.
  Leave other pages undeclared and let coverage report the count.

## Task 10: B5 ADR tags drive navigation

**Files:** Modify `scripts/generate-docs.ts`, ADRs in `ADR_GROUPS`, `docs/ontology.yaml`. Create `tests/regression/sprint-151-adr-tags.test.ts`.

- [ ] Before any change, save generated `nav.json` as the baseline.
- [ ] Failing test: navigation derived from tags equals the baseline.
- [ ] Add `**Tags**:` lines mechanically from `ADR_GROUPS`; replace the list with derivation; regenerate; diff equals
  the baseline except listed changes.

## Task 11: B2 agent wiring (D5)

**Files:** Modify `claude.md`, `AGENTS.md`, `.claude/agents/process-reviewer.md`.

- [ ] Bootstrap step 5 and AGENTS.md: run `npm run kg -- impact <path>` for the area you will touch.
- [ ] process-reviewer step 3: run `kg impact` over changed files; check governing ADRs, CONTEXT and described pages.
- [ ] Confirm `scripts/service-context-hook.js` is unchanged (`git diff --quiet origin/master -- scripts/service-context-hook.js`).

## Task 12: User guides, concept page and ADR-109

**Files:** `docs/guides/testing-guide.md`, `docs/concepts/how-karmyq-learns.md` (+ sidecar), `docs/adr/ADR-109-*.md`, `docs/adr/README.md`, `docs/adr/ADR-108-*.md`, `apps/landing/src/data/docs/`.

- [ ] ADR-109 from the template, plain words first, with its tag; index entry; ADR-108 pointer only.
- [ ] Regenerate landing docs from source; never hand-edit generated JSON; stage new ignored pages as `apps/claude.md` requires.

## Task 13: CONTEXT, claude.md files, IDEAS

**Files:** `scripts/claude.md`, `tests/claude.md`, `docs/IDEAS.md`.

- [ ] Module ownership (`errors.js`, `impact.js`, `adrs.js`, `scripts/lib/*`), test placement, sidecar convention.
- [ ] IDEAS: dated note on the sequence entry; Sprint A follow-ups closed by this sprint.
- [ ] `npm run feedback:check` reviewed.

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
