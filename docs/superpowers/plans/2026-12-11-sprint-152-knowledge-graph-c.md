# Knowledge graph Sprint C (re-scoped): ADR and demo links to code — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development
> (recommended) or superpowers:executing-plans to implement this plan task-by-task.
> **Subagent models:** implementers and per-task reviewers run on `sonnet` (`haiku` for a
> one-file mechanical task); only the final whole-branch review runs on `opus`. Pass the
> model on every dispatch; SDD's fix-loop escalation still applies.
> **Maintainer roles (2026-12-11):** Claude implements; Codex reviews. Each PR stops at a clean, tested branch and an
> open PR. No merge or deploy without the maintainer's explicit word.
> **Sprint tag: `no-deploy`.** Both PR plans omit task N+1 (Merge + Deploy) from the sprint-planning skill's table
> (Codex R3-4): each ends at opening its PR. When the maintainer authorizes a merge, it follows the `/deploy` skill.

**Status:** Revision 11, after Codex's planning review rounds 1 to 8 (all findings accepted; spec, *Planning review*) and the Step 5c review-loop practice. Approved for build by the maintainer on 2026-12-11
and the O1 answer. Scope decisions D1–D4 approved by the maintainer on 2026-12-11; proposals P1–P4 pending. **O1
settled:** the maintainer answered "Put them in the repo" on 2026-12-11 15:30 UTC: the audit is committed (Task A2) and all four findings go in BUGS.md (Task A5).

**Goal:** Put the ADR record straight where no judgment is needed, then link each ADR and curated demo story to the
code and concepts it covers so the graph warns when they drift apart.

**Architecture:** PR A edits documentation only. PR B adds two kinds of reviewed JSON link file (ADR link files beside
each ADR; one demo link file), read by the existing document scanner and by a dependency-free reader shared with
`feedback:check`. They produce one new ontology edge (`realized-in`) and the first producers for the existing
`governs` and `demonstrates` edges; `kg check`, `kg impact`, a new `kg demos` report and `feedback:check` use them.

**Tech Stack:** the canonical stack in `CLAUDE.md` → *System Architecture*. No dependency changes.

**Spec:** `docs/superpowers/specs/2026-12-11-sprint-152-knowledge-graph-c-design.md`. Read it in full first; the
*B1 contract* is normative for Tasks B3–B5.

**Branches/base:** PR A `feature/sprint-152-knowledge-graph-c`, cut from `origin/master` `a39ae1f` (#351, v11.125.0).
PR B `feature/sprint-152-knowledge-graph-c-links`, cut from `origin/master` after PR A merges and master CI/CD passes.

---

## File Map

### PR A — existing files to modify (no product code)

| File | Change |
|------|--------|
| `docs/adr/ADR-*.md` (the audit's section 4 list, plus 003, 108, 109) | Status lines with evidence; status sentences in plain words; ADR-003 isolation text |
| `docs/adr/README.md` | Index rows matching the new Status lines |
| `claude.md`, `infrastructure/claude.md` | RLS sentences (A4) |
| `.claude/skills/sprint-planning/SKILL.md`, `AGENTS.md`, `claude.md` (Session Workflow) | Already done on this branch at planning time: Step 5c, the cross-agent planning review loop (maintainer, 2026-12-11). No task edits them; A8's gates and A9's final check cover them with the rest of the diff |
| `docs/BUGS.md` | Four entries: ADR-003, ADR-019, ADR-011/044, ADR-058 (A5) |
| `docs/IDEAS.md` | 2026-12-11 Sprint 152 entry (A6) |
| `apps/landing/src/data/docs/concepts/adr-*.json`, `concepts.json`, `nav.json` | Regenerated for changed ADRs only |
| `tests/fixtures/sprint-151/adr-json-baseline.json` | Test data only: hashes for the changed ADRs, one `description` sentence, `amendedBySprint152` (A3a, Codex R1-1) |
| `tests/regression/sprint-151-adr-nav.test.ts` | One test title string (A3a); no assertion change |
| `.claude/handoff/CURRENT_HANDOFF.md` | Ledger |
| `package.json`, `package-lock.json` | Version lines only, at PR time |

New file in PR A: `docs/superpowers/research/2026-12-11-adr-accuracy-audit.md` (the audit, Task A2; O1 settled as
public).

New test in PR A: `tests/regression/sprint-152-adr-record.test.ts`, the TDD integration test (Codex R5-1, R5-2).
It builds the live graph in process (`buildGraph(collectInputs(ROOT))` from `tests/knowledge-graph/build.js`, as
`sprint-151-adr-nav.test.ts:202` does) and asserts, from two tables in the test: each reconciled ADR's `adr:<n>` node
has the intended full Status line as `statusRaw` and the intended `status` (Codex R6-2), its `docs/adr/README.md`
index row's full status text (after the `—`, as `tests/knowledge-graph/documents.js:190-201` reads it) is the intended
value (Codex R7-2), and no `ADR_STATUS_INDEX_MISMATCH` names it; each D2 finding maps to a `bug:<id>` node whose `severity` and `area` are not
`unknown`, whose heading says open (Codex R7-3), and whose `## BUG-NNN` section in `docs/BUGS.md` names the
finding's ADR, both ADR-011 and ADR-044 for that finding (Codex R7-4), and "Sprint 152" (Codex R6-1).

### PR B — new files to create

| File | Responsibility |
|------|---------------|
| `scripts/lib/realizes.js` | Dependency-free ADR link-file reader: schema, date rules (reuses `scripts/lib/describes.js` date helpers), path matching for `feedback:check` |
| `scripts/lib/demonstrates.js` | Dependency-free demo link-file reader |
| `tests/knowledge-graph/symbols.js` | Symbol declared/referenced scan with the TypeScript parser: value imports resolved to the declaring module through relative paths, tsconfig `paths` aliases, workspace packages and re-export chains (P1, Codex R1-7) |
| `tests/knowledge-graph/status-merge.js` | `ADR_STATUS_SHIP_LEAD` from `git log` with `--as-of` (P2, Codex R1-8), outside `graph.json` |
| `tests/knowledge-graph/demos.js` | `kg demos` report |
| `docs/adr/ADR-*.realizes.json` | Seeded link files (Task B9) |
| `docs/demo/curated-stories.demonstrates.json` | Demo links (Task B9) |
| `docs/adr/ADR-110-adr-and-demo-links-to-code.md` | ADR-110 |
| `tests/regression/helpers/feedback-cli.ts` | Shared list of the modules a scratch `feedback:check` needs, and the copy helper (Codex R5-3); `sprint-151-kg-describes.test.ts:446-462` switches to it |
| `tests/regression/sprint-152-integration.test.ts` | End-to-end TDD integration test in a scratch repo (Codex R4-3): written failing in B4, extended in B5 and B8, run whole at N-2 (B12) |
| `tests/regression/sprint-152-inputs.test.ts`, `sprint-152-realizes.test.ts`, `sprint-152-symbols.test.ts`, `sprint-152-status-merge.test.ts`, `sprint-152-demonstrates.test.ts`, `sprint-152-impact-governs.test.ts`, `sprint-152-feedback-realizes.test.ts` | TDD suites |
| `tests/regression/fixtures/sprint-152/…` | Fixture repos and link files |

### PR B — existing files to modify

| File | Change |
|------|--------|
| `docs/ontology.yaml` | Edge `realized-in: from [ADR] to [Path]` |
| `tests/knowledge-graph/io.js` | `listSources` gains link files, the demo link file, product source files (mobile directories included) and resolution config (B1a, Codex R1-2, R2-2, R2-3) |
| `tests/regression/helpers/kg-cli.ts` | `TOOL_MODULES` gains each new module in the task that creates it (B1a, Codex R1-3) |
| `tests/knowledge-graph/build.js` | Ontology edge list; `collectInputs` routes link files, demo links and product files; status lead hook in `check` |
| `tests/knowledge-graph/documents.js` | Read link files and demo links; edges; warnings; coverage |
| `tests/knowledge-graph/impact.js` | `realized-in` resolution; walk rows; `EDGE_STARTS`; `KNOWN_LIMITS` |
| `tests/knowledge-graph/cli.js` | `demos` subcommand; `check --verbose`; usage |
| `tests/knowledge-graph/errors.js` | Two new error types in `TYPES` (`schema.REALIZES`, `schema.DEMONSTRATES`); codes need no list, `CODE_PATTERN` (`:9`) accepts them (Codex R3-5) |
| `scripts/feedback-loop.js` | ADR link warnings and overdue list |
| `.claude/agents/process-reviewer.md`, `claude.md`, `AGENTS.md` | Wiring text (B8) |
| `docs/adr/ADR-109-…md`, `docs/adr/README.md`, `docs/adr/template.md`, `docs/adr/nav-groups.json` (if a group list needs it) | Docs |
| `docs/guides/testing-guide.md`, `docs/concepts/how-karmyq-learns.md` (+ sidecar), `scripts/claude.md`, `tests/claude.md`, `docs/IDEAS.md` | Docs |

---

## ⚠️ Critical Implementation Notes (read before Task A2)

1. Claude implements; Codex reviews. Each PR stops at a clean, tested branch and an open PR. No merge or deploy
   without the maintainer's explicit word. PR B starts only after PR A has merged and master CI/CD has passed.
2. PR A changes documentation and generated landing JSON only, plus the test-data update in A3a (hashes, one
   description sentence, one array, one test title) and one new regression test, `sprint-152-adr-record.test.ts`
   (Codex R5-1). No product code, existing test logic, migration, dependency, RLS, role or demo data change. ADR-003's fix is to its words, not to the database.
3. Every A3 status change cites evidence (commit, PR, version or replacing ADR) that the implementer re-reads at
   `origin/master`; an audit line is a lead, not proof. If the evidence does not hold, leave that ADR unchanged and
   record why in the ledger.
4. Plain-words edits in A3 touch only sentences that state the status (P3). The ADR-107 format and readability gates
   must pass on every changed ADR.
5. Regenerate landing docs with `cd apps/landing && npm run generate-docs`; commit only the JSON for ADRs this PR
   changed plus `concepts.json` / `nav.json` if they change. Restore environment-only churn (`architecture.json`,
   `build.json`, `adr-022`; Sprint 151 ledger, Task 10). The ADR page directory is gitignored: stage with `git add -f`.
6. BUG numbers and ADR-110 are rechecked for collisions (open PRs, `origin/master`) immediately before use.
7. Evidence before inference (ADR-108 decision 2): link files and demo links are written by a person and reviewed on a
   six-month schedule; the graph never derives `governs`, `realized-in` or `demonstrates` from names or prose.
8. Every new check is advisory: a warning in `kg check`, a line in `feedback:check`, never a failure. Only malformed
   link files are input errors (exit 1), as malformed `describes` sidecars are.
9. `graph.json` never depends on the date or on Git history. Overdue reviews and `ADR_STATUS_SHIP_LEAD` are computed
   by `kg check` against a printed `--as-of`, outside the graph.
10. Error output follows ADR-109 D7: `<CODE> <path>:<line> (<type>)`, types from the allow-list in
    `tests/knowledge-graph/errors.js`, never message text, key names or source excerpts.
11. `feedback:check` stays advisory, reads link files through the dependency-free reader, and must not build the full
    graph (ADR-109 critical note 8). Symbol checks therefore run only in `kg check`; `feedback:check` matches paths
    and symbol files only.
12. `scripts/service-context-hook.js` is not changed.
13. The graph reads tracked files only (`git ls-files`); stage every new link file before a live `kg` run.
14. Gotcha-style scopes are matched with `scopeMatches` (`scripts/gotcha-registry.js:476-480`), never a glob library.
15. Verification commands never pipe a tested command into `head`/`tail` without capturing its exit status
    (`claude.md:227`). Save the full log, then print the excerpt.
16. Root graph tests start in `tests/regression/` per `tests/claude.md`; there is no service or app code change.
17. In a cloud session, `npm ci` needs the maintainer's yes first, and `npm test` needs a local `redis-server`
    (Sprint 151 ledger).
18. Task order follows the table at `.claude/skills/sprint-planning/SKILL.md:185-199` (Codex R3-4; spec critical note
    18; Codex R4-3): the closing docs work is task N-3 (A6: landing pages, page-hash fixture and guard, IDEAS; B11:
    ADR-110, guides, concept page, module notes, IDEAS); the TDD integration test (PR A's
    `sprint-152-adr-record.test.ts`, written failing in A3 and A5; PR B's `sprint-152-integration.test.ts`, written
    failing in B4; Codex R6-5), CONTEXT.md/registry check (not applicable: no service
    changes) and the version bump are task N-2 (A7, B12); SDLC gates are N-1 (A8, B13); final
    verification is N, the only `pre-commit-check` run (A9, B14); N+1 is omitted (`no-deploy`) and each PR stops at
    opening it (A10, B15). After the PR opens, one handoff commit records PR state only; final verification is re-run
    on that pushed head, and its evidence goes in the PR description's *Validation ledger*, not in another commit
    (Codex R1-5, R2-8, R2-9, R3-1).
19. O1 is settled as public: the audit report and all four BUGS.md entries are committed in PR A. The source copy of
    the audit is the maintainer's project file `karmyq/adr-audit-2026-12-11.md`.

---

# PR A — the record

## Task A1: Baseline and closeout check

**Files:** Modify: `.claude/handoff/CURRENT_HANDOFF.md`

- [ ] `git fetch origin`; confirm `origin/master` is `a39ae1f` or record what moved; `gh api 'repos/ravichavali/karmyq/pulls?state=open'`.
- [ ] Re-read master CI/CD for the current `origin/master` head and record the run id and *Deploy to Demo* result.
      Read karmyq.org/docs and record the build id and ADR count it shows; if unreachable, say so in the ledger.
- [ ] Confirm the Sprint 151 archive created in the planning commit is the only Sprint 151 handoff record.
- [ ] Record the next free BUG number and confirm ADR-110 is free (`ls docs/adr`, open PR titles and branches).

```bash
git log --oneline origin/master -3
grep -o '^## BUG-[0-9]*' docs/BUGS.md | sort -t- -k2 -n | tail -1
ls docs/adr | grep -c '^ADR-110' ; echo "expect 0"
```

## Task A2: Commit the audit record (O1: public)

**Files:** Create: `docs/superpowers/research/2026-12-11-adr-accuracy-audit.md`

- [ ] Record O1's answer in the ledger (maintainer, 2026-12-11 15:30 UTC: "Put them in the repo").
- [ ] Create the file as the report unchanged plus one header line ("Checked against `ee0840f4`; Sprint 152 PR A acts on sections 4
      and 2 (D2). Later code may differ."), and run the repository's Markdown link gate on it, fixing only broken
      relative links by turning them into plain code spans.

## Task A3: Status reconciliation

**Files:** Modify: the listed `docs/adr/ADR-*.md`, `docs/adr/README.md`; Create:
`tests/regression/sprint-152-adr-record.test.ts` (Codex R5-5: landing JSON belongs to A6)

- [ ] For each ADR in the audit's section 4 list (except ADR-033) plus ADR-108 and ADR-109, re-read the evidence at
      `origin/master` (`git log --oneline -S` / `git show --stat <sha>`, the shipping PR, BUGS.md, deploy runs) and
      record one ledger row: ADR, old status, intended full Status line, evidence, verified yes/no. Add a row for
      ADR-003 too, verified here in A3 (Codex R7-1, R8-1): its current Status line at `origin/master`, and evidence
      that the decision is still in force (the RLS policies it describes exist in `infrastructure/postgres/init.sql`,
      cited `file:line`). Intended Status stays Accepted. A4 separately re-verifies the isolation claims it amends.
- [ ] Failing test second (Codex R5-1, R6-3): create `sprint-152-adr-record.test.ts` with the status table (ADR,
      intended `statusRaw`, intended `status`) for exactly the ledger's verified rows (ADR-003's included).
      Check the table's ADR ids equal the verified ledger ids; run it and record that the rows for changed ADRs fail.
      An ADR whose evidence does not hold stays out of the table and unchanged.
- [ ] Edit the Status line and the README row together; keep a phase qualifier the audit gives; add an
      `**Amended**: 2026-12-11 (Sprint 152): status reconciled; evidence <citation>` line where the ADR has none for it.
- [ ] Edit only plain-words sentences that state the status (template line 27). Where the audit marked another claim
      of that ADR stale, add the single P3 sentence instead of rewriting.
- [ ] Superseded ADRs (001, 005, 021, 027): `Superseded by <ADR or commit>` exactly in the form the graph's
      `normalizeAdrStatus` reads (`tests/knowledge-graph/documents.js:176-186`), so a `supersedes` edge forms where an
      ADR is named.
- [ ] Run `sprint-152-adr-record` after the edits: every status row passes.
- [ ] Landing pages and the page-hash fixture are not touched here: Task A6 (task N-3) regenerates them once for every
      ADR that A3 and A4 change (Codex R4-3). Until then `sprint-151-adr-nav` is expected to fail on the changed
      hashes, so it is not run in this task.

```bash
npm run kg -- check > /tmp/kg-a3.log 2>&1; echo "exit $?"; grep -c ADR_STATUS_INDEX_MISMATCH /tmp/kg-a3.log
npm test --workspace=karmyq-landing -- sprint-149-adr > /tmp/adr-gates.log 2>&1; echo "exit $?"
npm run test:unit --workspace=@karmyq/tests -- sprint-149-readability-check > /tmp/readability.log 2>&1; echo "exit $?"
```

Expected: `kg check` exit 0 and no new `ADR_STATUS_INDEX_MISMATCH` (ADR-032's existing one is unchanged); the Sprint
149 ADR format and readability suites pass.

## Task A4: ADR-003 and the module notes

**Files:** Modify: `docs/adr/ADR-003-multi-tenant-rls.md`, `claude.md:164-165`, `infrastructure/claude.md:76-77`

- [ ] Re-verify at `origin/master`: no `FORCE ROW LEVEL SECURITY` in `infrastructure/postgres/init.sql`; services'
      `DATABASE_URL` users own the tables; `packages/shared/middleware/dbContext.ts:32-37` uses
      `set_config(..., true)` outside a transaction. Record each with `file:line`.
- [ ] Rewrite the three passages (spec A4). ADR-003: Status stays Accepted; add `**Amended**`; plain words say plainly
      that the database policies exist but do not isolate tenants today, and that every query must filter by community
      in the application. Link the new BUGS.md entry (A5), BUG-055 and the gotcha.
- [ ] ADR-003 builder text (Codex R1-4): rewrite the rejected-alternative reason at `:160` ("RLS provides security
      guarantee") to say the policies were meant as the guarantee and do not provide one today; add an inline note at
      the examples at `:57` and `:179` that the token field is `communities` today (`claude.md:147`) and that the
      snippets show the original design, not current code. Re-check the line numbers at `origin/master` first.
- [ ] `grep -n 'communityMemberships\|security guarantee' docs/adr/ADR-003-multi-tenant-rls.md`: every remaining hit
      sits inside a sentence or note that says it is historical.
- [ ] Run the Sprint 149 ADR format and readability suites (the A3 commands) on ADR-003. Its page JSON and fixture hash
      are updated in Task A6 with the others.

## Task A5: BUGS.md entries (D2)

**Files:** Modify: `docs/BUGS.md`

- [ ] For ADR-003, ADR-019, ADR-011/044 and ADR-058 (O1: public): search BUGS.md for an entry on the same behavior;
      decide per finding whether to extend it or add a new entry with the next free number; an entry whose heading
      says fixed is never extended, the finding gets a new open entry that links it (BUG-055 for ADR-003; Codex R7-3); and add the finding → BUG
      id row to the bug table in `sprint-152-adr-record.test.ts` first. Each row asserts the node, its known severity
      and area, an open heading, and that the `## BUG-NNN` section names the finding's ADR (both ADR-011 and ADR-044
      for that finding) and "Sprint 152" (Codex R6-1, R7-3, R7-4); run it and
      record that every row fails, extended entries included (their section check fails before the edit).
      Then edit BUGS.md. Each states the record's claim, the code's behavior with
      `file:line` re-verified at `origin/master`, the impact, "open, logged by Sprint 152, not scheduled", and a
      proposed severity marked "proposed, maintainer to confirm".
- [ ] `sprint-152-adr-record` passes: each finding's `bug:<id>` node exists with a known severity and area (Codex
      R4-4, R5-2); record the mapping in the ledger. `npm run kg -- check` shows no new `BUG_SEVERITY_UNKNOWN` /
      `BUG_AREA_UNKNOWN`.

## Task A6: Landing pages, page-hash fixture and IDEAS (PR A, task N-3; Codex R4-3)

**Files:** Modify: generated landing JSON for the changed ADRs, `tests/fixtures/sprint-151/adr-json-baseline.json`,
`tests/regression/sprint-151-adr-nav.test.ts` (title only), `docs/IDEAS.md`

- [ ] Regenerate landing docs once for every ADR that A3 and A4 changed (critical note 5); commit only their JSON plus
      `concepts.json` / `nav.json` if they change.
- [ ] Page-hash fixture (spec A3a, Codex R1-1): generate the pages into a scratch `KARMYQ_DOCS_OUT_DIR` exactly as
      `sprint-151-adr-nav.test.ts:256-262` does; for each `adr-*.json` this PR changes, replace its hash in
      `tests/fixtures/sprint-151/adr-json-baseline.json` with the new page's SHA-256 and add its name to a new sorted
      `amendedBySprint152` array; add one sentence to `description`; change the test title "as ee0840f4 did" to "as the
      committed baseline records".
- [ ] A3a guard (Codex R2-1, R5-4): every changed committed `apps/landing/src/data/docs/concepts/adr-*.json`, ADR-109
      included, is byte-identical to its scratch-generated page (`cmp`); the fixture keys whose hash changed equal the
      changed page names **that have a baseline entry** (ADR-001 to ADR-108); the fixture still has 106 entries; the
      test's assertions are byte-identical to `origin/master` apart from the title.
- [ ] Add `## [2026-12-11] architecture — Sprint 152 scope and the ADR audit's open items` (spec A6 list), and a dated
      note under the Sprint C section saying which of its items moved where.
- [ ] No user guide changes: PR A changes no behavior (record this in the ledger).

```bash
npm run test:regression --workspace=@karmyq/tests -- sprint-151-adr-nav > /tmp/adr-nav-a6.log 2>&1; echo "exit $?"
```

## Task A7: Integration check and version (PR A, task N-2)

- [ ] CONTEXT.md and `registry.json` do not apply: `git diff --name-only origin/master...HEAD | grep -E
      '(^services/.*/CONTEXT\.md|registry\.json)$'` prints nothing (record in the ledger).
- [ ] TDD integration test (Codex R5-1): run `sprint-152-adr-record.test.ts` whole (written failing in A3 and A5),
      log saved.
- [ ] Whole-branch check: `npm run kg -- check` (no new `ADR_STATUS_INDEX_MISMATCH`) and the ADR regression suites (`sprint-151-adr-nav`, `sprint-149-adr-plain-display`,
      `sprint-122-adr-060-code-scanning-gate`), logs saved (critical note 15).
- [ ] Re-derive the version from `origin/master` (patch bump for documentation): `package.json` line 3 and
      `package-lock.json` lines 3 and 9 only. Commit. It comes before the gates so they review it (Codex R2-8).

## Task A8: SDLC quality gates (PR A, task N-1)

- [ ] Testing: `npm test` green at the clean, version-bumped head (record SHA, command, exit status, cache state).
- [ ] `/simplify` on the PR A diff (verification: findings applied or justified in the ledger).
- [ ] `/code-review` on the branch diff (verification: correctness findings resolved).
- [ ] `/security-review` on the branch diff (verification: real findings resolved, dismissals justified). If any of the
      three skills cannot run in this session (Sprint 151 ledger, Task 14), apply its rubric by hand and record each
      finding.
- [ ] process-reviewer once on the full PR A diff, including one
      `git diff -z --name-only origin/master...HEAD | npm run kg -- impact --stdin -z` run.

## Task A9: Final verification (PR A, task N)

- [ ] `npm test` green (record SHA, command, exit status, cache state); `bash scripts/pre-commit-check.sh` exit 0,
      silent; tree clean afterwards.
- [ ] AC1 recorded in the ledger with the run that shows it.

## Task A10: Open PR A and reconcile the handoff (in place of task N+1, omitted: `no-deploy`; Codex R2-9, R3-1)

- [ ] Push and open PR A against `master` using the repository PR template. Its description has a *Validation ledger*
      section.
- [ ] Reconcile the handoff with the real state (`claude.md:319-325`): PR number, state "open, Codex review next", and
      that final verification evidence for the PR head is in the PR description's *Validation ledger*. It records PR
      state only, no command results, so it needs no later update. Commit only `.claude/handoff/CURRENT_HANDOFF.md`
      and push.
- [ ] Re-run Task A9's checks on that pushed head (`git diff --name-only <A9 SHA>..HEAD` lists only the handoff;
      `git rev-parse HEAD` equals the PR's head SHA from `gh api repos/ravichavali/karmyq/pulls/<n>`). Record SHA,
      commands, exit statuses and cache state in the PR description's *Validation ledger*, edited with
      `gh api -X PATCH repos/ravichavali/karmyq/pulls/<n> -F body=@<file>`. No further commit. Stop. Codex reviews;
      merge and deploy wait for the maintainer.

---

# PR B — links and checks

## Task B1: Baseline

- [ ] Confirm PR A merged and its master CI/CD run passed (record ids). Cut `feature/sprint-152-knowledge-graph-c-links`
      from `origin/master`. Move this handoff's ledger forward (the handoff merged with PR A).
- [ ] `npm run kg -- check` and `npm run kg -- build`: record exit, warning counts by code, coverage, graph SHA-256.
- [ ] Recheck ADR-110 is free.

## Task B2: Ontology edge, error vocabulary and input discovery (TDD)

**Files:** Modify: `docs/ontology.yaml`, `tests/knowledge-graph/build.js`, `tests/knowledge-graph/errors.js`,
`tests/knowledge-graph/io.js`, `tests/regression/helpers/kg-cli.ts`; Test: `tests/regression/sprint-152-realizes.test.ts`,
`tests/regression/sprint-152-inputs.test.ts`

- [ ] Failing tests first: the ontology validator accepts `realized-in` ADR → Path and rejects it from any other type;
      `errors.js` `TYPES` contains `schema.REALIZES` and `schema.DEMONSTRATES` (Codex R3-5). Codes are not listed:
      `CODE_PATTERN` (`errors.js:9`) accepts any well-formed code. Each new warning code is tested in the task that
      produces it (B4, B6, B7, B8) by its exact warning line, `WARNING <CODE> <message> (<path>:<line>)`
      (`tests/knowledge-graph/cli.js:67-70`); D7 lines (`errors.js:96-98`) are asserted only for input errors such as
      `KG_REALIZES_INVALID` (Codex R4-2).
- [ ] Add the edge to `docs/ontology.yaml` and to the built-in edge table in `build.js` (beside `describes`,
      `build.js:43`).
- [ ] Input discovery only (spec B1a, Codex R1-2, R2-6). Failing tests first in `sprint-152-inputs.test.ts`:
      `listSources` returns tracked `docs/adr/*.realizes.json`, `docs/demo/curated-stories.demonstrates.json`, product
      files under `apps/frontend/src/`, `apps/landing/src/`, `services/*/src/`, `packages/` and the mobile directories
      `apps/mobile/{app,components,config,hooks,services,store,utils}/` (Codex R2-2), `apps/*/tsconfig.json` and
      `packages/shared/package.json` (Codex R2-3); it excludes `**/tests/**`, `**/__tests__/**`, `*.test.*`,
      `*.spec.*`, `node_modules/`, `dist/`, mobile config files at the app root (`babel.config.js` and the like), an
      untracked link file and a `.realizes.json` outside `docs/adr/`. Then extend `listSources`. Routing these classes
      into readers and the scanner is tested in Task B4, where they exist.
- [ ] `TOOL_MODULES` (Codex R1-3, R2-6, R3-5): from this task on, each new module (`scripts/lib/realizes.js`,
      `scripts/lib/demonstrates.js`, `tests/knowledge-graph/symbols.js`, `status-merge.js`, `demos.js`) is added to
      `tests/regression/helpers/kg-cli.ts` `TOOL_MODULES` in the same commit that first `require`s it, before its first
      fixture test runs. No new pin test: the existing closure test
      (`tests/regression/sprint-151-kg-hardening.test.ts:209-234`) walks relative `require` calls from
      `scripts/kg-build.js` and asserts the reached set equals `TOOL_MODULES`, so a module that is required but not
      listed, or listed but never required, fails it. Run it in every task that adds a module.

## Task B3: Link-file readers (TDD)

**Files:** Create: `scripts/lib/realizes.js`, `scripts/lib/demonstrates.js`; Test: `sprint-152-realizes.test.ts`,
`sprint-152-demonstrates.test.ts`

- [ ] Failing tests first for every B1-contract row: each key's valid and invalid cases (paired), `..`, absolute and
      backslash paths, a symbol outside `paths`, a duplicate entry, `review_by` past six months and month-end clamping,
      unknown key reported as `unknown-key` with no key text, invalid JSON with a line number and no parser text.
- [ ] Implement both readers with no dependency beyond `scripts/lib/describes.js` (`addMonthsClamped`,
      `latestReviewBy`, `parseAsOf`, `isOverdue`), `scripts/lib/json-error-line.js` and, for path matching,
      `scopeMatches` from `scripts/gotcha-registry.js` (Codex R6-4). That module requires only
      `scripts/lib/exemption-registry.js` and does nothing on load (`scripts/gotcha-registry.js:422`, `:575-583`);
      all three are already in `TOOL_MODULES`.

## Task B4: Link files in the graph (TDD)

**Files:** Modify: `tests/knowledge-graph/documents.js`, `tests/knowledge-graph/build.js` (`collectInputs`),
`tests/knowledge-graph/cli.js` (`--verbose`); Create: `tests/knowledge-graph/symbols.js`;
Test: `sprint-152-realizes.test.ts`, `sprint-152-symbols.test.ts`, `sprint-152-inputs.test.ts`

- [ ] Failing tests first (fixture repos): `realized-in` and `governs` edges with link-file line evidence; Path nodes
      shared with gotcha scopes (no `GRAPH_ID_CONFLICT`); `ADR_REALIZES_PATH_UNKNOWN`; `REALIZES_TARGET_UNKNOWN`;
      `KG_REALIZES_ORPHAN`; coverage line `realizes: N ADRs`.
- [ ] Integration test, failing first (Codex R4-3): create `tests/regression/sprint-152-integration.test.ts`. In a
      scratch repo (`kgFixture` in `kg-cli.ts`) with an ADR, its staged link file naming a path and a symbol, a service it governs and
      a product file importing the symbol: `kg build` gives the `realized-in` and `governs` edges; deleting the import
      gives `ADR_SYMBOL_UNREFERENCED` in warning format. B5 and B8 each add their case to this file, failing first.
- [ ] Routing (moved from B2, Codex R2-6; AC3b): in a scratch repo (`kg-cli.ts`), a staged link file reaches the link
      reader through `collectInputs` (`build.js:470-475`); a malformed staged one fails `kg build` with the D7 line; a
      staged product file and the resolution config reach the symbol scanner and never become nodes. All reads go
      through `readSource`.
- [ ] Symbol scan tests (spec P1, AC3/AC3a; Codex R1-7, R2-2 to R2-5, R3-3): declared forms (function, class, enum,
      interface, type, const); not declared when only nested. Export specifiers: `export { x as name }` makes `name` an
      alias with `x`'s declaration and class (a runtime `x` aliased as `name` and imported only with `import type`:
      warning kept; with a value import: none); a name only re-exported with `export { name } from` or
      `export type { name } from` (the `packages/shared/index.ts:15` shape) is `ADR_SYMBOL_MISSING`, evidence naming
      the declaring module. **Runtime symbols** are
      referenced only by a resolved value import from the declaring module; **type symbols** (interface, type alias)
      also by `import type` / `import { type X }`. Resolution cases, each paired with a non-match: relative path with
      extension and `index` probing; frontend `@/*`; mobile `@/services/...` from `apps/mobile/app/` and mobile
      `@/shared/...`; `@karmyq/shared/utils/logger` (→ `packages/shared/utils/logger.ts`) and
      `@karmyq/shared/schemas/ui` (→ `packages/shared/src/schemas/ui/index.ts`) through the manifest's
      `typesVersions`; bare `@karmyq/shared`; a barrel `export *` and `export { name } from` chain; `import * as ns`
      with `ns.name`; a default import of a default export. **Not referenced**: a same-named function in an unrelated
      module that is imported; a runtime symbol imported only as a type; use only inside the declaring file; imports
      from `tests/`, `__tests__`, `*.test.*`, Markdown or a root script. **Unresolved** (Codex R2-4, R3-2):
      `` import(`./dir/${x}`) `` silences the warning for a symbol under `./dir/` and not for one in a sibling
      directory; `` import(`@karmyq/shared/schemas/${x}`) `` silences only symbols in files that a `schemas/…`
      `typesVersions` key maps to, and not one in `packages/shared/utils/logger.ts`; a static unmapped
      `@karmyq/shared/<x>`, `import(x)` with no static prefix and an unknown external package silence nothing (an
      unrelated, unimported `packages/shared` symbol keeps its warning) and add one coverage note each. The ADR-001 shape (declared at
      `requestParser.ts:74`, called only from `apps/frontend/test-parser.js:15`, plus an unrelated `import(x)` in another
      product file) gives `ADR_SYMBOL_UNREFERENCED`; adding one product file with a value import removes it.
- [ ] `kg check --verbose` (Codex R2-7): failing tests first for `parseGraphArgs` (`tests/knowledge-graph/cli.js:98-104`)
      accepting `check --verbose`, `check --as-of D --verbose` and `check --verbose --as-of D`; rejecting `build
      --verbose`, a repeated flag and an unknown flag; usage text updated. Without `--verbose` the output is unchanged.
- [ ] Implement. Parse each candidate file once per build, resolve specifiers in sorted order, and print the scan cost
      (files parsed, ms) only under `--verbose`; record it in the ledger (549 candidate files on `a39ae1f` before the
      mobile directories; record the new count).
- [ ] Byte-determinism test: two builds give identical `graph.json`.

## Task B5: Impact through governs and realized-in (TDD)

**Files:** Modify: `tests/knowledge-graph/impact.js`; Test: `sprint-152-impact-governs.test.ts`

- [ ] Failing tests first: a path inside a `realized-in` scope resolves to the ADR with via `realizes` and the link
      file's evidence (AC4); the ADR's `governs` targets are listed with per-hop direction and evidence; `service:<x>`
      lists governing ADRs (AC5); the link file itself resolves to its ADR; no chaining beyond one row; a Path or
      DemoStory is never a start. Add the integration case to `sprint-152-integration.test.ts`, failing first:
      `kg impact` on the scratch repo's declared path lists the ADR and its governed service.
- [ ] Implement: resolution beside gotcha scopes (`impact.js:229-241`); walk rows and `EDGE_STARTS` per the B1
      contract; replace the first `KNOWN_LIMITS` line with the precise remaining limit ("ADRs without a link file are
      not shown as governing anything").

## Task B6: Status lead (TDD)

**Files:** Create: `tests/knowledge-graph/status-merge.js`; Modify: `tests/knowledge-graph/cli.js`;
Test: `sprint-152-status-merge.test.ts`

- [ ] Failing tests first with fixture Git repos (AC8, Codex R1-8): an ordinary merge commit whose subject names the
      ADR, 15 days → `ADR_STATUS_SHIP_LEAD`; a squash-merge subject `… ADR-NNN … (#NNN)` → same; 13 days → none;
      Implemented → none; a subject naming the ADR's Sprint number with `(#NNN)` → lead; the same without a PR number →
      none; sprint numbers (spec B5, Codex R3-6): an ADR whose line reads `110 (research) → 111 (implementation)` with
      a subject naming Sprint 111 and `(#NNN)` → a `sprint-pr` lead naming 111, and with Sprint 110 → one naming 110;
      `104 (research) → implemented in 105` gives 104 and 105; a subject naming only `BUG-110` or `ADR-110` → none;
      an ADR with no `**Sprint**:` line → no `sprint-pr` rule; an unrelated commit naming only the same Sprint without a PR number → none; two matching subjects → one lead
      listing both short SHAs; a commit reachable only through a merge's second parent → ignored; shallow clone →
      one coverage-gap line and exit 0; Git failure → coverage gap, no Git stderr passed through (reuse
      `scripts/lib/tracked-files.js`'s captured-stderr pattern).
- [ ] Output wording is a lead and names its rule (Codex R2-10): `adr-id`, "a commit subject names ADR-NNN N days ago;
      check whether it shipped"; `sprint-pr`, "a commit subject names Sprint NNN, this ADR's sprint, with PR #NNN, N
      days ago; check whether this ADR shipped in it". A test pins the `sprint-pr` wording for a subject with no ADR id.
      Never "behind", "deployed" or "should be Implemented".
- [ ] CI's checkout is shallow (`.github/workflows/ci.yml:24`), so in CI the check prints the coverage gap by design;
      `ci.yml` is not changed. The testing guide says the lead is for local and agent runs.
- [ ] Implement; `kg check` prints the `--as-of` date it used (already printed for overdue reviews) and never writes
      this result into `graph.json` (AC12).

## Task B7: Demo links and `kg demos` (TDD)

**Files:** Modify: `tests/knowledge-graph/documents.js`, `tests/knowledge-graph/cli.js`, `tests/knowledge-graph/impact.js`;
Create: `tests/knowledge-graph/demos.js`; Test: `sprint-152-demonstrates.test.ts`

- [ ] Failing tests first: `demonstrates` edges from `demo-story:<key>` nodes (`documents.js:703`); the three
      `DEMONSTRATES_*` warnings with paired positives (AC9); `kg demos` text and `--json` output, sorted, exit 0
      (AC10); impact from an ADR or concept lists demonstrating stories.
- [ ] Implement.

## Task B8: `feedback:check` warnings (TDD)

**Files:** Modify: `scripts/feedback-loop.js`; Test: `sprint-152-feedback-realizes.test.ts`

- [ ] Failing tests first (Codex R1-9): a staged change to a declared path or symbol file prints the ADR line and
      exits 0, and a staged change to a sibling path just outside the declared scope (same prefix, different
      directory; and a file beside an exact-file entry) prints none (AC6); a deletion is reported as deleted; a link
      file with `review_by` before `--as-of` is listed as overdue and one due on `--as-of` is not (AC7); paths are
      escaped like the describes report (Sprint 151 Task 14 fix); run through the `feedback:check` CLI entry point with
      link files staged, `buildGraph` is never called and no `graph.json` is written (AC7a). Add the integration case
      to `sprint-152-integration.test.ts`, failing first: in the same scratch repo, `feedback:check` with a staged
      change to the declared path prints the ADR line and exits 0.
- [ ] Feedback fixtures (Codex R5-3): `kgFixture` copies only `TOOL_MODULES`, and adding the feedback modules there
      would break the closure test. The B8 tests and the integration case therefore copy the feedback entry point and
      its dependencies separately, as `sprint-151-kg-describes.test.ts:446-462` does (`scripts/feedback-loop.js`,
      `scripts/readability-check.js`, `scripts/lib/markdown-fences.js`, `scripts/lib/describes.js`,
      `scripts/lib/exemption-registry.js`, `scripts/lib/json-error-line.js`, `scripts/lib/tracked-files.js`) plus
      `scripts/lib/realizes.js` and `scripts/gotcha-registry.js` (Codex R6-4), and run the copied `scripts/feedback-loop.js`. Move that list into a shared helper
      (`tests/regression/helpers/feedback-cli.ts`) so both suites use one list; a test checks it against the relative
      `require` closure of `scripts/feedback-loop.js`.
- [ ] Implement next to `detectStaleDescribedPages` (`scripts/feedback-loop.js:129`).

## Task B9: Seed link files

**Files:** Create: `docs/adr/ADR-*.realizes.json`, `docs/demo/curated-stories.demonstrates.json`

- [ ] For each ADR, from the audit's file citations (a lead list, committed by Task A2), re-checked at the
      branch head: write the link file, or record "no link file: <reason>" in the ledger. Eligibility is surviving code
      and decision, not Status (Codex R1-6): a Superseded or Deprecated ADR whose code is still in the tree gets a link
      file (ADR-001 must, AC2); one whose code is gone, or a process-only ADR, gets none. Owner
      `ravichavali`; `checked` the commit date; `review_by` six months later, clamped.
- [ ] For each curated expectation in `services/simulation-service/src/fixtures/curatedDemo/manifest.ts`, name the
      concepts and ADRs it shows, from the expectation's `kind` and the concept page that explains it.
- [ ] Stage all, run `kg check`, and disposition every new warning in the ledger: a seeding mistake is fixed; a real
      finding stays and gets a line in IDEAS.md. ADR-001 must show `ADR_SYMBOL_UNREFERENCED` (AC2).

```bash
git add docs/adr/*.realizes.json docs/demo/curated-stories.demonstrates.json
npm run kg -- check > /tmp/kg-b9.log 2>&1; echo "exit $?"
npm run kg -- demos > /tmp/kg-demos.log 2>&1; echo "exit $?"
```

## Task B10: Agent wiring

**Files:** Modify: `.claude/agents/process-reviewer.md`, `claude.md`, `AGENTS.md`

- [ ] process-reviewer step 3: the B8 question for ADRs reached through `realized-in`, and the sentence that governing
      ADRs are now shown where a link file declares them (replacing "the graph has no `governs` producer").
- [ ] Bootstrap step 5 in `claude.md` and `AGENTS.md`: one sentence, same meaning.
- [ ] `git diff --quiet origin/master -- scripts/service-context-hook.js` exit 0 (AC13).

## Task B11: ADR-110, guides, concept page, module notes and IDEAS (PR B, task N-3; Codex R3-4)

**Files:** Create: `docs/adr/ADR-110-adr-and-demo-links-to-code.md`; Modify: ADR-109, `docs/adr/README.md`,
`docs/adr/template.md`, `docs/guides/testing-guide.md`, `docs/concepts/how-karmyq-learns.md` and its sidecar,
`docs/adr/nav-groups.json` only if needed

- [ ] ADR-110 from `docs/adr/template.md`, plain words first; nav lines `**Nav group**: infrastructure` and a
      `**Nav order**` below ADR-109's 5, so it lists first and ADR-109 second (order comes from the lines,
      `scripts/generate-docs.ts:589-604` → `deriveAdrNavigation`). Update the Sprint 151 navigation test's expectation
      for exactly that one change. ADR-110 gets its own link file.
- [ ] ADR-109 decision 9: one pointer sentence to ADR-110; nothing else changes.
- [ ] Testing guide, template and concept page per the spec's doc list. Regenerate landing docs (critical note 5).
- [ ] Module notes (merged from revision 4's B12): `scripts/claude.md`, `tests/claude.md`: new modules, readers,
      suites, fixtures, the `demos` command.
- [ ] `docs/IDEAS.md`: dated note in the Sprint C section; seeding findings from B9.

## Task B12: Integration test and version (PR B, task N-2)

- [ ] CONTEXT.md and `registry.json` do not apply: no service, route or registry change. `git diff --name-only
      origin/master...HEAD | grep -E '(^services/.*/CONTEXT\.md|registry\.json)$'` prints nothing (record it).
- [ ] TDD integration test: run `sprint-152-integration.test.ts` whole (written failing in B4, extended in B5 and B8;
      Codex R4-3), log saved.
- [ ] Live-branch check with the seeded link files staged: `npm run kg -- build` twice (AC12),
      `kg check` (AC2's warning present, no input errors), `kg impact` on a seeded declared path (AC4) and on a governed
      service (AC5), `kg demos` (AC10), and `npm run feedback:check` with a staged change to a declared path (AC6).
      Logs saved (critical note 15); results in the ledger.
- [ ] Re-derive the version from `origin/master` (minor bump): version lines only. Commit. It comes before the gates so
      they review it (Codex R2-8).

## Task B13: SDLC quality gates (PR B, task N-1)

- [ ] Testing: `npm test` green at the clean, version-bumped head (record SHA, command, exit, cache state; Redis note).
- [ ] `/simplify` on the PR B diff (verification: findings applied or justified in the ledger).
- [ ] `/code-review` on the branch diff (verification: correctness findings resolved).
- [ ] `/security-review` on the branch diff (verification: real findings resolved, dismissals justified). If any of
      the three skills cannot run in this session, apply its rubric by hand and record each finding.
- [ ] process-reviewer once on the full branch diff.

## Task B14: Final verification (PR B, task N)

- [ ] `npm test` green (record SHA, command, exit, cache state; Redis note); type checks as in Sprint 151 Task 15;
      `bash scripts/pre-commit-check.sh` exit 0, silent, tree clean after.
- [ ] AC2–AC13 (with AC3a, AC3b, AC7a) each mapped to a passing test or a recorded live run in the ledger.

## Task B15: Open PR B and reconcile the handoff (in place of task N+1, omitted: `no-deploy`; Codex R2-9, R3-1)

- [ ] Push and open PR B against `master` using the repository PR template, with a *Validation ledger* section.
- [ ] Reconcile the handoff with the real state (`claude.md:319-325`): PR state only, pointing to the PR description
      for the head's verification evidence. Commit only the handoff and push.
- [ ] Re-run Task B14's checks on that pushed head (`git diff --name-only <B14 SHA>..HEAD` lists only the handoff;
      `git rev-parse HEAD` equals the PR head SHA). Record the evidence in the PR description's *Validation ledger*
      with `gh api -X PATCH repos/ravichavali/karmyq/pulls/<n> -F body=@<file>`. No further commit. Stop. Codex reviews;
      merge and deploy wait for the maintainer's explicit word, and follow the `/deploy` skill when authorized.
