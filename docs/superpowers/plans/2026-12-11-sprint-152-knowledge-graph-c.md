# Knowledge graph Sprint C (re-scoped): ADR and demo links to code — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development
> (recommended) or superpowers:executing-plans to implement this plan task-by-task.
> **Subagent models:** implementers and per-task reviewers run on `sonnet` (`haiku` for a
> one-file mechanical task); only the final whole-branch review runs on `opus`. Pass the
> model on every dispatch; SDD's fix-loop escalation still applies.
> **Maintainer roles (2026-12-11):** Claude implements; Codex reviews. Each PR stops at a clean, tested branch and an
> open PR. No merge or deploy without the maintainer's explicit word.

**Status:** Revision 1, before Codex's planning review. Scope decisions D1–D4 approved by the maintainer on 2026-12-11;
proposals P1–P5 pending (spec, *Proposals*).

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

### PR A — existing files to modify (no new code)

| File | Change |
|------|--------|
| `docs/adr/ADR-*.md` (the audit's section 4 list, plus 003, 108, 109) | Status lines with evidence; status sentences in plain words; ADR-003 isolation text |
| `docs/adr/README.md` | Index rows matching the new Status lines |
| `claude.md`, `infrastructure/claude.md` | RLS sentences (A4) |
| `docs/BUGS.md` | Four entries (A5) |
| `docs/IDEAS.md` | 2026-12-11 Sprint 152 entry (A6) |
| `apps/landing/src/data/docs/concepts/adr-*.json`, `concepts.json`, `nav.json` | Regenerated for changed ADRs only |
| `.claude/handoff/CURRENT_HANDOFF.md` | Ledger |
| `package.json`, `package-lock.json` | Version lines only, at PR time |

New file in PR A: `docs/superpowers/research/2026-12-11-adr-accuracy-audit.md` (the audit, A2; P5).

### PR B — new files to create

| File | Responsibility |
|------|---------------|
| `scripts/lib/realizes.js` | Dependency-free ADR link-file reader: schema, date rules (reuses `scripts/lib/describes.js` date helpers), path matching for `feedback:check` |
| `scripts/lib/demonstrates.js` | Dependency-free demo link-file reader |
| `tests/knowledge-graph/symbols.js` | Symbol declared/referenced scan with the TypeScript parser (P1) |
| `tests/knowledge-graph/status-merge.js` | `ADR_STATUS_BEHIND_MERGE` from `git log` with `--as-of` (P2), outside `graph.json` |
| `tests/knowledge-graph/demos.js` | `kg demos` report |
| `docs/adr/ADR-*.realizes.json` | Seeded link files (Task B9) |
| `docs/demo/curated-stories.demonstrates.json` | Demo links (Task B9) |
| `docs/adr/ADR-110-adr-and-demo-links-to-code.md` | ADR-110 |
| `tests/regression/sprint-152-realizes.test.ts`, `sprint-152-symbols.test.ts`, `sprint-152-status-merge.test.ts`, `sprint-152-demonstrates.test.ts`, `sprint-152-impact-governs.test.ts`, `sprint-152-feedback-realizes.test.ts` | TDD suites |
| `tests/regression/fixtures/sprint-152/…` | Fixture repos and link files |

### PR B — existing files to modify

| File | Change |
|------|--------|
| `docs/ontology.yaml` | Edge `realized-in: from [ADR] to [Path]` |
| `tests/knowledge-graph/build.js` | Ontology edge list; collect link files; status check hook in `check` |
| `tests/knowledge-graph/documents.js` | Read link files and demo links; edges; warnings; coverage |
| `tests/knowledge-graph/impact.js` | `realized-in` resolution; walk rows; `EDGE_STARTS`; `KNOWN_LIMITS` |
| `tests/knowledge-graph/cli.js` | `demos` subcommand; usage |
| `tests/knowledge-graph/errors.js` | New codes and types in the allow-list |
| `scripts/feedback-loop.js` | ADR link warnings and overdue list |
| `.claude/agents/process-reviewer.md`, `claude.md`, `AGENTS.md` | Wiring text (B8) |
| `docs/adr/ADR-109-…md`, `docs/adr/README.md`, `docs/adr/template.md`, `docs/adr/nav-groups.json` (if a group list needs it) | Docs |
| `docs/guides/testing-guide.md`, `docs/concepts/how-karmyq-learns.md` (+ sidecar), `scripts/claude.md`, `tests/claude.md`, `docs/IDEAS.md` | Docs |

---

## ⚠️ Critical Implementation Notes (read before Task A2)

1. Claude implements; Codex reviews. Each PR stops at a clean, tested branch and an open PR. No merge or deploy
   without the maintainer's explicit word. PR B starts only after PR A has merged and master CI/CD has passed.
2. PR A changes documentation and generated landing JSON only. No code, test, migration, dependency, RLS, role or demo
   data change. ADR-003's fix is to its words, not to the database.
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
9. `graph.json` never depends on the date or on Git history. Overdue reviews and `ADR_STATUS_BEHIND_MERGE` are computed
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

## Task A2: Commit the audit record

**Files:** Create: `docs/superpowers/research/2026-12-11-adr-accuracy-audit.md`

- [ ] Copy the audit report unchanged, adding one header line: "Checked against `ee0840f4`; Sprint 152 PR A acts on
      sections 4 and 2 (D2). Later code may differ." Skip this task if the maintainer declines P5; then A3 cites
      commits only and A6 summarises the findings.
- [ ] Run the repository's Markdown link gate on the file (the same check CI runs on docs) and fix only broken
      relative links, by turning them into plain code spans.

## Task A3: Status reconciliation

**Files:** Modify: the listed `docs/adr/ADR-*.md`, `docs/adr/README.md`, generated landing JSON

- [ ] For each ADR in the audit's section 4 list (except ADR-033) plus ADR-108 and ADR-109, re-read the evidence at
      `origin/master` (`git log --oneline -S` / `git show --stat <sha>`, the shipping PR, BUGS.md, deploy runs) and
      record one ledger row: ADR, old status, new status, evidence, verified yes/no.
- [ ] Edit the Status line and the README row together; keep a phase qualifier the audit gives; add an
      `**Amended**: 2026-12-11 (Sprint 152): status reconciled; evidence <citation>` line where the ADR has none for it.
- [ ] Edit only plain-words sentences that state the status (template line 27). Where the audit marked another claim
      of that ADR stale, add the single P3 sentence instead of rewriting.
- [ ] Superseded ADRs (001, 005, 021, 027): `Superseded by <ADR or commit>` exactly in the form the graph's
      `normalizeAdrStatus` reads (`tests/knowledge-graph/documents.js:176-186`), so a `supersedes` edge forms where an
      ADR is named.
- [ ] Regenerate landing docs (critical note 5).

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
      in the application. Link the new BUGS.md entry and the gotcha.
- [ ] Regenerate ADR-003's page JSON.

## Task A5: BUGS.md entries (D2)

**Files:** Modify: `docs/BUGS.md`

- [ ] For ADR-003, ADR-019, ADR-011/044 and ADR-058: search BUGS.md for an entry on the same behavior; extend it if
      found, else add a new entry with the next free number. Each states the record's claim, the code's behavior with
      `file:line` re-verified at `origin/master`, the impact, "open, logged by Sprint 152, not scheduled", and a
      proposed severity marked "proposed, maintainer to confirm".
- [ ] `npm run kg -- check`: the new bugs appear as Bug nodes with a known severity and area (no new
      `BUG_SEVERITY_UNKNOWN` / `BUG_AREA_UNKNOWN` from these entries).

## Task A6: IDEAS.md entry

**Files:** Modify: `docs/IDEAS.md`

- [ ] Add `## [2026-12-11] architecture — Sprint 152 scope and the ADR audit's open items` (spec A6 list), and a dated
      note under the Sprint C section saying which of its items moved where.

## Task A7: Quality gates and verification (PR A)

- [ ] Testing: `npm test` green at the clean head (docs-only change; record SHA, command, exit status, cache state).
- [ ] `/simplify`, `/code-review`, `/security-review` on the PR A diff, or, if the skills cannot run in this session
      (Sprint 151 ledger, Task 14), the same three rubrics applied by hand with each finding recorded.
- [ ] process-reviewer on the full PR A diff, including one `git diff -z --name-only origin/master...HEAD | npm run kg -- impact --stdin -z` run.
- [ ] `bash scripts/pre-commit-check.sh` exit 0, silent; tree clean afterwards.

## Task A8: Version and PR A

- [ ] Re-derive the version from `origin/master` (patch bump for documentation): `package.json` line 3 and
      `package-lock.json` lines 3 and 9 only.
- [ ] Push and open PR A against `master` using the repository PR template. Stop. Codex reviews; merge and deploy wait
      for the maintainer.

---

# PR B — links and checks

## Task B1: Baseline

- [ ] Confirm PR A merged and its master CI/CD run passed (record ids). Cut `feature/sprint-152-knowledge-graph-c-links`
      from `origin/master`. Move this handoff's ledger forward (the handoff merged with PR A).
- [ ] `npm run kg -- check` and `npm run kg -- build`: record exit, warning counts by code, coverage, graph SHA-256.
- [ ] Recheck ADR-110 is free.

## Task B2: Ontology edge and error vocabulary (TDD)

**Files:** Modify: `docs/ontology.yaml`, `tests/knowledge-graph/build.js`, `tests/knowledge-graph/errors.js`;
Test: `tests/regression/sprint-152-realizes.test.ts`

- [ ] Failing tests first: the ontology validator accepts `realized-in` ADR → Path and rejects it from any other type;
      the error allow-list contains `schema.REALIZES`, `schema.DEMONSTRATES` and the new codes; the vocabulary pin test
      lists them.
- [ ] Add the edge to `docs/ontology.yaml` and to the built-in edge table in `build.js` (beside `describes`,
      `build.js:43`).

## Task B3: Link-file readers (TDD)

**Files:** Create: `scripts/lib/realizes.js`, `scripts/lib/demonstrates.js`; Test: `sprint-152-realizes.test.ts`,
`sprint-152-demonstrates.test.ts`

- [ ] Failing tests first for every B1-contract row: each key's valid and invalid cases (paired), `..`, absolute and
      backslash paths, a symbol outside `paths`, a duplicate entry, `review_by` past six months and month-end clamping,
      unknown key reported as `unknown-key` with no key text, invalid JSON with a line number and no parser text.
- [ ] Implement both readers with no dependency beyond `scripts/lib/describes.js` (`addMonthsClamped`,
      `latestReviewBy`, `parseAsOf`, `isOverdue`) and `scripts/lib/json-error-line.js`.

## Task B4: Link files in the graph (TDD)

**Files:** Modify: `tests/knowledge-graph/documents.js`; Create: `tests/knowledge-graph/symbols.js`;
Test: `sprint-152-realizes.test.ts`, `sprint-152-symbols.test.ts`

- [ ] Failing tests first (fixture repos): `realized-in` and `governs` edges with link-file line evidence; Path nodes
      shared with gotcha scopes (no `GRAPH_ID_CONFLICT`); `ADR_REALIZES_PATH_UNKNOWN`; `REALIZES_TARGET_UNKNOWN`;
      `KG_REALIZES_ORPHAN`; malformed file exits 1 with the D7 line; coverage line `realizes: N ADRs`.
- [ ] Symbol scan (P1) tests: declared forms (function, class, enum, interface, type, const, `export { x as name }`);
      not declared when only nested; referenced by import, call, property name and JSX tag in a product-code root;
      not referenced from `tests/`, `__tests__`, `*.test.*`, Markdown or a root script; the ADR-001 shape
      (declared, only a type imported from the file by an unused component, a mention in `test-parser.js`) gives
      `ADR_SYMBOL_UNREFERENCED`, and adding one product-code caller removes it.
- [ ] Implement. Parse each candidate file once per build; record the scan cost (files, ms) in the ledger.
- [ ] Byte-determinism test: two builds give identical `graph.json`.

## Task B5: Impact through governs and realized-in (TDD)

**Files:** Modify: `tests/knowledge-graph/impact.js`; Test: `sprint-152-impact-governs.test.ts`

- [ ] Failing tests first: a path inside a `realized-in` scope resolves to the ADR with via `realizes` and the link
      file's evidence (AC4); the ADR's `governs` targets are listed with per-hop direction and evidence; `service:<x>`
      lists governing ADRs (AC5); the link file itself resolves to its ADR; no chaining beyond one row; a Path or
      DemoStory is never a start.
- [ ] Implement: resolution beside gotcha scopes (`impact.js:229-241`); walk rows and `EDGE_STARTS` per the B1
      contract; replace the first `KNOWN_LIMITS` line with the precise remaining limit ("ADRs without a link file are
      not shown as governing anything").

## Task B6: Status-vs-merge check (TDD)

**Files:** Create: `tests/knowledge-graph/status-merge.js`; Modify: `tests/knowledge-graph/cli.js`;
Test: `sprint-152-status-merge.test.ts`

- [ ] Failing tests first with fixture Git repos (AC8): 15 days → warning; 13 days → none; Implemented → none; subject
      naming the ADR's Sprint number → warning; a merge commit's second parent is ignored; shallow repository →
      coverage gap and exit 0; Git failure → coverage gap, no Git stderr passed through (reuse
      `scripts/lib/tracked-files.js`'s captured-stderr pattern).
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

- [ ] Failing tests first: a staged change to a declared path or symbol file prints the ADR line and exits 0 (AC6); a
      deletion is reported as deleted; overdue link files are listed (AC7); paths are escaped like the describes report
      (Sprint 151 Task 14 fix); no graph build is triggered (spy on `buildGraph`).
- [ ] Implement next to `detectStaleDescribedPages` (`scripts/feedback-loop.js:129`).

## Task B9: Seed link files

**Files:** Create: `docs/adr/ADR-*.realizes.json`, `docs/demo/curated-stories.demonstrates.json`

- [ ] For each ADR, from the audit appendix's file citations, re-checked at the branch head: write the link file, or
      record "no link file: <reason>" in the ledger (process or philosophy only, or Superseded/Deprecated). Owner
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

## Task B11: ADR-110, guides and concept page

**Files:** Create: `docs/adr/ADR-110-adr-and-demo-links-to-code.md`; Modify: ADR-109, `docs/adr/README.md`,
`docs/adr/template.md`, `docs/guides/testing-guide.md`, `docs/concepts/how-karmyq-learns.md` and its sidecar,
`docs/adr/nav-groups.json` only if needed

- [ ] ADR-110 from `docs/adr/template.md`, plain words first; nav lines `**Nav group**: infrastructure` and a
      `**Nav order**` below ADR-109's 5, so it lists first and ADR-109 second (order comes from the lines,
      `scripts/generate-docs.ts:589-604` → `deriveAdrNavigation`). Update the Sprint 151 navigation test's expectation
      for exactly that one change. ADR-110 gets its own link file.
- [ ] ADR-109 decision 9: one pointer sentence to ADR-110; nothing else changes.
- [ ] Testing guide, template and concept page per the spec's doc list. Regenerate landing docs (critical note 5).

## Task B12: Module notes and IDEAS

- [ ] `scripts/claude.md`, `tests/claude.md`: new modules, readers, suites, fixtures, the `demos` command.
- [ ] `docs/IDEAS.md`: dated note in the Sprint C section; seeding findings from B9.

## Task B13: SDLC quality gates

- [ ] Testing: `npm test` green at the clean head (record SHA, command, exit, cache state; Redis note).
- [ ] `/simplify` on the PR B diff (verification: findings applied or justified in the ledger).
- [ ] `/code-review` on the branch diff (verification: correctness findings resolved).
- [ ] `/security-review` on the branch diff (verification: real findings resolved, dismissals justified). If any of
      the three skills cannot run in this session, apply its rubric by hand and record each finding.
- [ ] process-reviewer once on the full branch diff.

## Task B14: Final verification

- [ ] Type checks as in Sprint 151 Task 15; `bash scripts/pre-commit-check.sh` exit 0, silent, tree clean after.
- [ ] AC1–AC13 each mapped to a passing test or a recorded live run in the ledger.

## Task B15: Version and PR B

- [ ] Re-derive the version from `origin/master` (minor bump): version lines only.
- [ ] Push and open PR B. Stop. Codex reviews; merge and deploy wait for the maintainer's explicit word. Merge and
      deploy, when authorized, follow the `/deploy` skill.
