# Sprint 152 — Knowledge graph C (re-scoped) — SHIPPED v11.126.0

**Archived**: 2026-12-12 by Claude, at the start of Sprint 153 planning. **Outcome**: **Sprint 152 is complete.**
PR A #352 merged as `fa225e56` (v11.125.1) and deployed on 2026-12-11. PR B #354 passed Codex's last check at
`cea1933a` and was squash-merged as `a36684b1` (v11.126.0) on the maintainer's word ("Merge it", 2026-12-12). Master
CI/CD run [48925734572](https://github.com/ravichavali/karmyq/actions/runs/48925734572) on `a36684b1` completed with
`success` at 2026-12-12 03:49 UTC, 14 of 14 jobs, *Deploy to Demo* included. This header supersedes the pending text
in the snapshot below ("merge waits for the maintainer", "the maintainer decides whether to merge #354"). The
snapshot's original title was:
Sprint 152 — Knowledge graph C (re-scoped): PR A merged (#352); PR B open (#354), Codex rounds 1 to 3 fixed and checked, merge waits for the maintainer


**Date**: 2026-12-12
**Outcome so far**: scope decisions D1–D4 approved by the maintainer; spec, plan and this handoff at revision 11, with
all Codex findings from rounds 1 to 8 accepted and fixed; PR A built (A1–A10), reviewed (rounds 1–3 and a narrow
check, every P1 fixed) and merged; PR B built (B1–B14) and opened as #354.
**Current state**: PR A (#352) was squash-merged to master as `fa225e56` on the maintainer's word ("Merge PR A",
2026-12-11 22:34 UTC) and deployed. PR B is built (B1–B14) and open as #354 from
`feature/sprint-152-knowledge-graph-c-links` (v11.126.0). Codex round 1 (4 P1s) and round 2 (3 P1s) are fixed, with the
code review, security review and simplify gates re-run in full on the branch diff (*PR B review* below); waiting for
Codex round 3 under `sprint-planning` Steps 5d and 5e. The head's verification evidence is in the PR description's *Validation* section. Merge and deploy
wait for the maintainer.

> The handoff carries **state between sessions**. It is branch-local, so it can reserve nothing; see
> `.claude/handoff/README.md` → *Parallel development rules* for how contended resources are allocated.

---

## Ownership and base

| Field | Value |
|---|---|
| **Branch** | PR B: `feature/sprint-152-knowledge-graph-c-links`, cut from `origin/master` `fa225e56`. PR A: `feature/sprint-152-knowledge-graph-c`, merged as #352 |
| **Base** | PR B: `origin/master` `fa225e56` (#352, v11.125.1), fetched 2026-12-11 22:40 UTC. PR A was based on `a39ae1f` (#351, v11.125.0) |
| **Active editor** | Claude (planned and implemented PR A; now implements PR B), per the maintainer's 2026-12-11 decision |
| **Reviewer role** | Codex: planning review done (approved 2026-12-11 18:58 UTC); PR #352 reviewed and merged; now adversarial review of PR B (#354). Read-only |
| **Owned paths** | Planning: the spec, the plan, this handoff, the Sprint 151 archive. Execution: the plan's File Map |
| **Shared resources needed** | ADR-110 (maintainer allocated it on 2026-12-11; recheck for a collision before creating it). Next free BUG numbers (BUG-116 on `a39ae1f`; recheck). Versions re-derived from `origin/master` at PR time. Merge slots need the maintainer's authorization |

## Goal and artifacts

Put the ADR record straight where no judgment is needed, then link each ADR and curated demo story to the code and
concepts it covers so the graph warns when they drift apart.

- [Design spec](../../../docs/superpowers/specs/2026-12-11-sprint-152-knowledge-graph-c-design.md)
- [Implementation plan](../../../docs/superpowers/plans/2026-12-11-sprint-152-knowledge-graph-c.md)
- Previous sprint record: [Sprint 151 handoff, archived as shipped](2026-12-10-sprint-151-knowledge-graph-b-SHIPPED-v11.125.0.md)
- Evidence source: the ADR accuracy audit of 2026-12-11 (checked against `ee0840f4`). Committed by PR A Task A2 as
  `docs/superpowers/research/2026-12-11-adr-accuracy-audit.md` (O1 settled as public).
- Arc: A (Sprint 150) → B (Sprint 151) → **C, re-scoped (this sprint)**, then site review + tokens → karmyq.org
  redesign → community skins → belonging-graph redesign (`docs/IDEAS.md:1776`); an ADR-003 security sprint is to be
  placed by the maintainer (D2).

## Quick Start

1. Read this handoff and [claude.md](../../../claude.md). Confirm live state: `git fetch origin`, open PRs,
   `git log --oneline origin/master -3`, `git status -sb`.
2. PR A (#352) is merged as `fa225e56`; do not reopen it. Reuse PR B's branch
   `feature/sprint-152-knowledge-graph-c-links` (pushed); if it is missing, cut it from `origin/master`. Never branch off
   a stale local master: unpushed local-master commits leak in via the squash-merge.
3. PR B is open as #354 with every plan task done (*PR B execution ledger* below). Read the PR description for the
   head's verification evidence and the build notes.
4. When the maintainer pastes a Codex review, follow `sprint-planning` Steps 5d and 5e: verify each finding at the PR
   head, name the rule it breaks, sweep the whole repo for that rule, add a check where feasible, record a gotcha
   when it is a trap, rerun the affected gates, push, record the round and its sweep in this handoff, and update the
   PR description's *Validation ledger*.
5. Merge and deploy only on the maintainer's explicit word, then follow the `/deploy` skill.

**Next action**: the maintainer decides whether to merge #354 or send it to Codex once more (PASS unless a P1, Step
5d). Merge and deploy wait for his word. No merge or deploy without the
maintainer's word.

## Blockers and decisions

- **Sprint 151 deployed.** Master CI/CD run
  [48801928499](https://github.com/ravichavali/karmyq/actions/runs/48801928499) on `a39ae1f` completed with
  `success` at 14:41 UTC, 14 of 14 jobs, *Deploy to Demo* included. karmyq.org was not readable from the planning
  session; Task A1 records it.
- **Maintainer decisions, 2026-12-11 (Claude Duet planning thread):**
  - D1 sprint shape: Knowledge graph C re-scoped around the ADR audit (ADR and demo links to code, status fixes first).
  - D2 possible code bugs: record the ADR-003, ADR-019, ADR-011/044 and ADR-058 findings; fix none; ADR-003 RLS gets
    its own security sprint.
  - D3 two PRs: PR A documentation only; PR B the graph work after PR A merges.
  - D4 new ADR-110.
  - Roles: Claude plans and implements; Codex reviews.
- **O1 settled:** the maintainer answered "Put them in the repo" on 2026-12-11 15:30 UTC. The audit is committed (A2) and ADR-003, ADR-019, ADR-011/044 and ADR-058 all get BUGS.md
  entries (A5).
- **Proposals (not maintainer-approved):** P1 symbol rules (resolved value imports); P2 status lead evidence and
  14-day grace; P3 one caution sentence, linking IDEAS.md, instead of rewrites for stale Implemented ADRs; P4 one demo
  link file. P5 replaced by O1, now settled. ADR-110 placed first in Infrastructure, above ADR-109.
- **Left for the maintainer, not in this sprint:** ADR-033 (finish or retire the offer workflow); the audit's
  substantive amendments; every section-2 code fix; dead-code deletion; shared metric definitions.
- **Not authorized:** code, dependency or lockfile changes in PR A; dependency changes in PR B (version lines aside);
  demo-data operations; live database, RLS or role changes; merge or deploy without the maintainer's explicit word;
  `npm ci` in a cloud session without the maintainer's yes.

## Critical Implementation Notes

Copied verbatim from the spec (sprint-planning skill; Codex R6-5).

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
18. Task order follows the sprint-planning skill's table (`.claude/skills/sprint-planning/SKILL.md:185-199`; Codex
    R3-4, R4-3). Task N-3 is the closing docs work: in PR A, regenerating the landing pages for every changed ADR, the
    page-hash fixture and its guard, and the IDEAS entry (A6; A3 and A4 edit the ADR text, which is PR A's core work);
    in PR B, ADR-110, guides, the concept page, module notes and IDEAS (B11). Task N-2 is CONTEXT.md, `registry.json`
    and the TDD integration test, plus the version bump, which must come before the gates so the reviews see it (Codex
    R2-8) (A7, B12). Neither PR changes a service, a route or the registry, so CONTEXT.md and `registry.json` do not
    apply; N-2 records that with `git diff --name-only origin/master...HEAD` showing no `services/*/CONTEXT.md` or
    `registry.json` path. PR A's integration test is `tests/regression/sprint-152-adr-record.test.ts`, which builds
    the live graph in process (`buildGraph(collectInputs(ROOT))`, as `sprint-151-adr-nav.test.ts:202` imports them) and
    asserts each reconciled ADR's full Status line (`statusRaw`, so phase qualifiers and superseding targets count) and
    each finding's Bug node and its BUGS.md section; it is written failing before the A3 and A5 edits
    and run whole in A7 (Codex R5-1, R5-2). PR B's integration test
    is `tests/regression/sprint-152-integration.test.ts`, written failing in B4 and extended, failing first, in B5 and
    B8; B12 runs it whole. SDLC gates (`/simplify`, `/code-review`, `/security-review`,
    process-reviewer) are task N-1 (A8, B13); final verification is task N and the only place `pre-commit-check` runs
    (Codex R1-5) (A9, B14). Both plans are tagged `no-deploy`, so task N+1 (Merge + Deploy) is omitted: each PR stops
    at opening the PR (A10, B15). Merge and deploy, when the maintainer authorizes them, follow the `/deploy` skill.
    After the PR opens, the handoff is reconciled (`claude.md:319-325`) in one commit that records PR state only, and
    final verification is re-run on that pushed head. Its evidence goes in the PR description's *Validation ledger*,
    edited after the run, never in another commit, so the verified SHA stays the PR head (Codex R2-9, R3-1).
19. O1 is settled as public: the audit report and all four BUGS.md entries are committed in PR A.

## Task and review state

| Work | State | Evidence |
|---|---|---|
| Scope and decisions D1–D4 | Done | Maintainer answer "Go with all four", Claude Duet planning thread, 2026-12-11 06:48 PT |
| Sprint 151 closeout archive | Done | This branch's first commit |
| Spec + plan + handoff, revision 1 | Done | This branch's first commit |
| Step 5b self-audit | Done by hand (no schema, migration, dependency or security-gate task, so no subagent pass): see *Self-audit* below | — |
| Codex planning review round 1 | Done: FAIL, 9 findings, all accepted and fixed in revision 2 | Spec *Planning review*, round 1 table |
| O1 public vs private record | Settled: public | Maintainer, 2026-12-11 15:30 UTC, planning thread |
| Codex planning review round 2 (against `4f6cf91`) | Done: FAIL, 11 findings, all accepted and fixed in revision 4 | Spec *Planning review*, round 2 table |
| Codex planning review round 3 (against `c701646`) | Done: FAIL, 6 findings, all accepted and fixed in revision 5 | Spec *Planning review*, round 3 table |
| Codex planning review round 4 (against `e93596e`) | Done: FAIL, 5 findings, all accepted and fixed in revision 6 | Spec *Planning review*, round 4 table |
| Codex planning review round 5 (against `fc07695`) | Done: FAIL, 5 findings, all accepted and fixed in revision 7 | Spec *Planning review*, round 5 table |
| Codex planning review round 6 (against `2d23846`) | Done: FAIL, 5 findings, all accepted and fixed in revision 8 | Spec *Planning review*, round 6 table |
| Codex planning review round 7 (against `fb37e93`) | Done: FAIL, 4 findings, all accepted and fixed in revision 9 | Spec *Planning review*, round 7 table |
| Planning review practice made durable | Done: `sprint-planning` Step 5c, `AGENTS.md` standing rule, `claude.md` Session Workflow line | Maintainer, 2026-12-11 18:07 UTC; spec *Process change after round 7* |
| Codex planning review round 8 (final, P1-only, against `c75fa7a`) | Done: FAIL, 3 P1s, all accepted and fixed in revision 11 | Spec *Planning review*, round 8 table |
| Plan approval | Approved for build: "If these are not big issues, let's move forward with implementation. But track these." | Maintainer, 2026-12-11 18:58 UTC, planning thread |
| PR A Tasks A1–A10 | Done: PR #352 open | PR description *Validation ledger*; *Execution ledger* below |
| Codex PR review round 1 (against `e8a81201`) | Done: FAIL, 3 P1s, all accepted and fixed | *PR A review* below |
| PR review practice made durable | Done: `sprint-planning` Step 5d, `AGENTS.md` standing rule, `claude.md` Session Workflow line | Maintainer, 2026-12-11 21:05 UTC ("yes." to making the round 2 prompt's rule part of the process) |
| Codex PR review round 2 (against `1985d3b7`) | Done: FAIL, 2 P1s, both accepted and fixed in `960dc3db` | *PR A review* below |
| Codex PR review round 3 (against `d155090f`, last round) | Done: FAIL, 2 P1s, both accepted and fixed in `7e67ccfa`; maintainer decides next | *PR A review* below |
| Narrow Codex check of the round 3 fix (against `073d428c`, maintainer's choice) | Done: FAIL, 1 P1, accepted and fixed in `9df9b0c3`; maintainer decides next | *PR A review* below |
| PR A merge | Done: squash-merged as `fa225e56`; master run 48891575678 passed, deploy health check passed | Maintainer, 2026-12-11 22:34 UTC ("Merge PR A") |
| PR B Task B1 baseline | Done | *B1 baseline* below |
| PR B Tasks B2–B15 | In progress | *PR B execution ledger* below |

### Self-audit (Step 5b), revision 1

- Citations re-opened at `a39ae1f`: `claude.md:164-165` (RLS sentence; the audit's `:159` had drifted),
  `infrastructure/claude.md:76-77`, `packages/shared/middleware/dbContext.ts:32-37`, `docs/BUGS.md:1505`,
  `scripts/gotcha-registry.js:476-480`, `tests/knowledge-graph/impact.js:229-241`, `documents.js:176-186` and `:703`,
  `build.js:43`, `scripts/feedback-loop.js:129`, `scripts/generate-docs.ts:589-604`, `docs/IDEAS.md:1776`,
  `claude.md:227`. Two drifted citations fixed in the spec (IDEAS line, `claude.md` line).
- Config: no new test tier outside `tests/regression/` and the existing landing and `@karmyq/tests` suites, which CI
  runs. No lifecycle script relied on (`ignore-scripts=true`).
- Ordering: PR B depends on PR A's statuses (superseded ADRs for `DEMONSTRATES_TARGET_SUPERSEDED`; clean baseline for
  `ADR_STATUS_SHIP_LEAD`), so PR B is cut after PR A merges. B2 (ontology, input discovery, `TOOL_MODULES`) precedes
  every fixture test; B3 readers precede B4 and B8; B9 seeding follows every check it exercises. Each PR follows the skill's
  table (revision 5, Codex R3-4): docs and ADR (N-3), integration check and version (N-2), gates (N-1), final
  verification (N); both plans are tagged `no-deploy`, so N+1 is omitted and each PR stops at opening it. The handoff
  commit after the PR opens records PR state only; the re-run's evidence goes in the PR description (Codex R3-1).
- Fail-closed: each new warning has a red case and a paired positive in its task (AC2, AC3, AC8, AC9).
- Claim scope: "every ADR" in B9 is enumerated from `ls docs/adr` at the branch head, and each ADR without a link file
  is listed with a reason. Policy choices are marked P1–P4, pending; O1 settled as public.
- Revision 2 re-opened at `a39ae1f`: `tests/knowledge-graph/io.js:31-46` and `:69` (`readSource`), `build.js:470-475`,
  `tests/regression/helpers/kg-cli.ts:13-33` and `:77-82`, `tests/regression/sprint-151-adr-nav.test.ts:220`,
  `:256-262` and `:265-272`, `docs/adr/ADR-003-multi-tenant-rls.md:57`, `:160`, `:179`, `claude.md:147`,
  `.github/workflows/ci.yml:24`, `.claude/skills/sprint-planning/SKILL.md:193-199`, `tests/package.json:37`
  (`test:regression`).
- Revision 4 re-opened at `a39ae1f`: `tests/fixtures/sprint-151/adr-json-baseline.json:110` (ends at ADR-108),
  `sprint-151-adr-nav.test.ts:271` and `:274`, `apps/mobile/tsconfig.json` (paths incl. `@/shared/*`),
  `apps/mobile/app/(tabs)/feed.tsx:14-17`, `packages/shared/package.json` `typesVersions` (`utils/logger`,
  `schemas/ui`) and `main`, `tests/knowledge-graph/cli.js:98-104`, `apps/frontend/src/lib/requestParser.ts:74`,
  `apps/frontend/test-parser.js:15`, `claude.md:319-325`, `.claude/skills/sprint-planning/SKILL.md:185-199`.
- Revision 5 re-opened at `a39ae1f`: `tests/knowledge-graph/errors.js:9` (`CODE_PATTERN`) and `:27` (`TYPES`),
  `tests/regression/sprint-151-kg-hardening.test.ts:209-234` (closure from `scripts/kg-build.js` equals
  `TOOL_MODULES`), `packages/shared/index.ts:15` (`export type { EventHandler } from`), `packages/shared/package.json`
  `typesVersions` (19 keys, no wildcard; four `schemas/…` keys), the `**Sprint**:` lines of every ADR (ADR-079, ADR-081
  and ADR-082 use arrows), the `no-deploy` tag form in the Sprint 84, 104 and 110 plans. No product file has a computed
  `import()` or `require`.
- Revision 6 re-opened at `a39ae1f`: `tests/knowledge-graph/cli.js:67-70` (`printWarning`, warning format),
  `tests/knowledge-graph/errors.js:96-98` (`formatOperationalError`, D7), `packages/shared/package.json` top-level
  `typesVersions` key `"*"`.
- Revision 7 re-opened at `a39ae1f`: `tests/knowledge-graph/cli.js:74-88` (`printGraph`: counts and warnings, no node
  ids), `tests/regression/helpers/kg-cli.ts:13-33` and `:77-92` (`kgFixture` copies `TOOL_MODULES` only),
  `tests/regression/sprint-151-kg-describes.test.ts:446-462` (separate feedback module list and copied CLI),
  `tests/knowledge-graph/documents.js:364-369` and `:536-539` (`adr:<n>` `status`; `bug:<id>` `severity`, `area`),
  `tests/regression/sprint-151-adr-nav.test.ts:202` (`buildGraph`, `collectInputs` imported in process).
- Revision 8 re-opened at `a39ae1f`: `scripts/gotcha-registry.js:422` (only local require: `lib/exemption-registry`) and
  `:575-583` (exports `scopeMatches`, no side effect on load), `tests/knowledge-graph/documents.js:364-369` (`statusRaw`).

## Carry-forward

- From Sprint 151 (deferred by design): `describes:` sidecars for the hand-written landing pages (D9); MCP serving;
  the ADR-032 amendment; dynamic event publications in cleanup-service and request-service; the agent-framework audit
  (`docs/IDEAS.md`, 2026-12-09).
- From #350: 255 advisory warnings by design, including ADR-032's header/index mismatch, a missing ADR-026 relation
  and one endpoint identity conflict (`GET /requests/:id`). The pre-push hook's report-only TDD tier showed four red
  workspaces on the Sprint 150 branch; their status on master is unchecked.
- Carried, not re-verified: CodeQL alert #680 at `tests/regression/sprint-149-deploy-rollback-point.test.ts:63`; after
  every merge read `gh api 'repos/ravichavali/karmyq/code-scanning/alerts?state=open&ref=refs/heads/master'`. Human
  visual checks owed from Sprint 149 PR A. 37 known dead doc links in
  `apps/landing/tests/regression/fixtures/sprint-149-known-dead-doc-links.json`. Open low bugs BUG-112, BUG-113.
  Community-skins note: `ThemeContext.tsx` applies colour tokens without a contrast check.

## Verification references

- 2026-12-11 14:50 UTC: `origin/master` = `a39ae1f`; open PRs: none; highest ADR on master ADR-109; highest BUG-115.
- Planning commits (before A1) ran no tests: documentation only. Execution evidence is in the *Execution ledger*.

## Execution ledger

### A1 baseline (2026-12-11 19:00 UTC)

- `origin/master` = `a39ae1f` (unchanged since planning); open PRs: none; `package.json` version 11.125.0.
- Highest bug BUG-115; ADR-110 unused on master.
- Sprint 151 deploy: CI/CD run 48801928499 succeeded, *Deploy to Demo* passed 2026-12-11 14:41 UTC. Sprint 150
  (`ee0840f`) run 48679812325 deployed 00:33 UTC.
- karmyq.org/docs could not be read from the cloud session (the network proxy returned 403), so the live build id and
  ADR count are not recorded.
- O1: maintainer, 2026-12-11 15:30 UTC: "Put them in the repo".
- `npm ci` not run in the cloud session yet (critical note 17: needs the maintainer's yes), so the knowledge-graph build
  and the vitest suites could not run at the time of A2–A3. The A3 test was written before the edits but could not be
  shown failing; it is run in A7.

### A2 audit file

- `docs/superpowers/research/2026-12-11-adr-accuracy-audit.md`, copied from the audit with a header line naming
  `ee0840f4` and D2; its one relative link is put in a code span so the doc-link gate does not rewrite it.

### A3 status ledger

Every row was verified at `a39ae1f` after `git fetch --unshallow`: each named commit is an ancestor of master, and the
key file or line still holds.

| ADR | Old status | Intended Status line | Evidence | Verified |
|---|---|---|---|---|
| ADR-001 | Accepted | Superseded by ADR-032 (Sprint 35 request wizard, `1841fd76`; the free-text location parser is no longer used) | `1841fd76` (2026-03-22, Sprint 35 Request Wizard, v9.10.0) is on master; `dashboard.tsx:15,257` renders `RequestWizard`; `requestParser` is imported only by `ExtractedDataChips.tsx`, which nothing imports | yes |
| ADR-002 | Accepted | Implemented (in place before this record was written; amended by ADR-080) | `geocoding_cache` at `init.sql:2158`; `apps/frontend/src/lib/geocoding.ts` and `services/geocoding-service/src/geocodingService.js` exist; record added in `12b6ab08` (2025-12-29) after the service | yes |
| ADR-003 | Accepted | Accepted | Status unchanged (A4 amends the text). The decision is in force as written policy: 26 `CREATE POLICY` statements and `ENABLE ROW LEVEL SECURITY` in `infrastructure/postgres/init.sql` (e.g. `:6772`, `:6788`); A4 re-verifies the isolation claims it amends | yes |
| ADR-004 | Accepted | Implemented (amended by ADR-071 and ADR-101) | Bull publisher and consumer in `packages/shared/events/{publisher,consumer}.ts`; services in `services/registry.json` | yes |
| ADR-005 | Accepted | Superseded by ADR-066 (dashboard redesigned in Sprint 34, `50879c89`, and Sprint 35, `1841fd76`) | `50879c89` (Sprint 34, v9.9.0) and `1841fd76` (Sprint 35) on master; ADR-066 Implemented; `LeftSidebar`/`RightSidebar` appear in pages only as a comment in `profile.tsx` | yes |
| ADR-009 | Accepted | Implemented (partial: expiry and deletion since `62424be7`, v5.1.0; match and session limits not built; amended by ADR-069) | `62424be7` (2025-11-15, v5.1.0) on master; `cleanup-service/src/index.ts:281-310` cron jobs; ADR-069 exists | yes |
| ADR-010 | Accepted | Implemented (amended by ADR-102) | `auth-service/src/routes/auth.ts:74` signs the token with a 1 h expiry | yes |
| ADR-011 | Accepted | Implemented (`62424be7`, v5.1.0: a fixed six-month half-life; the per-community setting is not read) | `62424be7` (2025-11-15, ephemeral data and reputation decay, v5.1.0); `karmaService.ts:79` `getUserKarmaWithDecay` | yes |
| ADR-012 | Accepted | Implemented | Socket.IO in `messaging-service/src/socket/messageHandler.ts`; SSE `text/event-stream` at `notification-service/src/routes/notifications.ts:54` | yes |
| ADR-013 | Accepted | Implemented | root `package.json:7` workspaces and `:47` turbo; `turbo.json` exists | yes |
| ADR-021 | Accepted | Superseded by ADR-022 (per-user trust-path limit, `160ca2e1`) and ADR-030 (community hop limit) | `160ca2e1` (2026-02-12) on master; no `default_trust_path_filter` in code; `community_configs` at `init.sql:1111` | yes |
| ADR-022 | Accepted | Implemented (backend, `160ca2e1`, 2026-02-12) | `160ca2e1` on master; `resolveSourceTier` imported at `request-service/src/routes/requests.ts:26` | yes |
| ADR-023 | Accepted | Deprecated (never built; the demo runs on one host) | no `/opt/karmyq` in `scripts/`, `.github/` or `infrastructure/`; `scripts/deploy.sh` deploys one demo host | yes |
| ADR-027 | Accepted | Superseded by ADR-028 (multi-stage Dockerfiles since `2f088353`, 2026-01-20) | `2f088353` (2026-01-20) on master; `services/auth-service/Dockerfile` has an `AS builder` stage | yes |
| ADR-028 | Accepted | Implemented (`4f716025`, 2026-01-23) | `4f716025` on master; `services/auth-service/Dockerfile:12,21` copies `packages/shared` | yes |
| ADR-030 | Accepted | Implemented (Phase 1, `35b0ff63`, 2026-02-02) | `35b0ff63` (Community Configuration System Phase 1) on master; migration `011_community_configuration_system.sql`; `community_configs` at `init.sql:1111` | yes |
| ADR-031 | Accepted | Implemented (backend, `160ca2e1`, 2026-02-12) | `160ca2e1` on master; `calculateFeedScore` used at `requests.ts:670,730` | yes |
| ADR-032 | Accepted | Implemented (partial: Phases 1 and 2, `483ae889` and `e15ef5fc`; Phases 3 and 4 not built) | `483ae889` and `e15ef5fc` on master; `SchemaService.ts` and `pages/admin/schemas/index.tsx` exist | yes |
| ADR-036 | Accepted | Implemented (`ba634616`, 2026-02-25) | `ba634616` on master; `POST /feedback` at `reputation-service/src/routes/reputation.ts:329` | yes |
| ADR-041 | Accepted | Implemented (`89d2cbe2`, 2026-02-27) | `89d2cbe2` on master; `requests.provider_profiles` at `init.sql:2700` | yes |
| ADR-053 | Accepted | Implemented (Sprint 64, `b637e7dc`, v9.40.0; amended by ADR-066) | `b637e7dc` on master; Community Pick badge at `RequestCard.tsx:122` | yes |
| ADR-073 | Accepted | Implemented (Sprint 93, `1c843da6`, v11.2.0) | `1c843da6` (#80) on master; `shared_communities` at `request-service/src/routes/providers.ts:59-90` | yes |
| ADR-074 | Accepted | Implemented (partial: shared helpers and middleware, Sprint 94, `4d3e7f20`; the direct-route sweep stays out of scope) | `4d3e7f20` (#82) on master; `INTERNAL_ERROR` at `packages/shared/utils/response.ts:322` | yes |
| ADR-075 | Accepted | Implemented (Sprint 95, `bceb0343`, v11.4.0) | `bceb0343` (#83) on master; `apps/landing/src/app/{principles,how-it-works,research,join}/page.tsx` exist | yes |
| ADR-076 | Accepted | Implemented (Sprint 96, `9fb3308a`, v11.5.0; review access Sprint 103, `124caea3`) | `9fb3308a` (#84) and `124caea3` (#96) on master; `/founding-circle` mounted at `auth-service/src/index.ts:67` | yes |
| ADR-078 | Accepted | Implemented (Sprint 100, `4c2af914`, v11.9.0) | `4c2af914` (#89) on master; `reconcileMatchCompletedCommunities` called at `social-graph-service/src/events/subscriber.ts:83` | yes |
| ADR-083 | Accepted | Implemented (Sprint 115, `e7880f00`, v11.22.0) | `e7880f00` (#125) on master; `components/graphs/CommunityRingGraph.tsx` exists | yes |
| ADR-084 | Accepted | Implemented (Sprint 116 PR A, `89ccf4d7`) | `89ccf4d7` (#128) on master; `request-service/src/routes/relationshipContext.ts` and `RelationshipLens.tsx` exist | yes |
| ADR-095 | Accepted | Implemented (Sprint 125, `f1197a17`) | `f1197a17` (#209) on master; `GET /community/:communityId` with `authMiddleware` at `providers.ts:110` | yes |
| ADR-096 | Accepted | Implemented (Sprint 126, `9083a79a`) | `9083a79a` (#210) on master; advisory lock at `standingProjector.ts:87` | yes |
| ADR-098 | Proposed | Implemented (Sprint 131, #257 `96ffa619`, v11.64.0) | `96ffa619` on master; `trust proxy` 1 in service entry points; `BUGS.md:1214` BUG-049 fixed and deployed v11.64.0 | yes |
| ADR-102 | Implemented (Sprint 134 PR K v11.100.0 `dd585016`, deployed 2026-10-27, CI/CD 40441255956) | Implemented (Sprint 134 PR K v11.100.0 `dd585016`, deployed 2026-10-27, CI/CD 40441255956); Sprint 147 amendment Implemented (#344 `d00212f8`, v11.120.0, deployed 2026-12-02) | `d00212f8` on master; `invitationGeneration.ts:68` takes `FOR SHARE`; `BUGS.md:2928` deployed 2026-12-02, v11.120.0 | yes |
| ADR-103 | Proposed (Sprint 140 PR A; becomes Implemented when deployed) | Implemented (Sprint 140 PR A, #334 `24bed69b`, v11.113.0, deployed 2026-11-11) | `24bed69b` on master; `BUGS.md:2742` BUG-100 fixed and deployed 2026-11-11 | yes |
| ADR-106 | Implemented (Sprint 144, v11.117.0; deployed 2026-11-23) | Implemented (Sprint 144, v11.117.0; deployed 2026-11-23); Sprint 147 amendment Implemented (#344 `d00212f8`, v11.120.0, deployed 2026-12-02) | `d00212f8` on master; `community-service/src/routes/members.ts:211` answers `MEMBER_DIRECT_ADD_RETIRED`; `BUGS.md:2910` BUG-107 deployed | yes |
| ADR-108 | Accepted | Implemented (Sprint 150, #350 `ee0840f`, v11.124.0, deployed 2026-12-11, CI/CD 48679812325) | `ee0840f` on master; CI/CD run 48679812325 success, Deploy to Demo success 2026-12-11 00:33 UTC | yes |
| ADR-109 | Accepted | Implemented (Sprint 151, #351 `a39ae1f`, v11.125.0, deployed 2026-12-11, CI/CD 48801928499) | `a39ae1f` is master; CI/CD run 48801928499 success, Deploy to Demo success 2026-12-11 14:41 UTC | yes |

Plain words: each reconciled ADR's own status sentence now states the new status. ADR-002, 009, 010, 011, 013, 022,
030, 031, 032, 073 and 075 carry the sentence pointing to IDEAS.md for the claims that no longer match. 40 sentences
in other ADRs that named a reconciled ADR as Accepted or Proposed were reworded to the new status. Ten plain-words
sections were trimmed to stay under the 300-word cap (ADR-022, 030 and 031 again in A8, after the landing format gate measured 307, 302 and 310 words); `readability-check.js docs/adr` reports no findings.

### A4 ADR-003 and module notes (re-verified at `a39ae1f`)

- `grep -c "FORCE ROW LEVEL" infrastructure/postgres/init.sql` = 0.
- Services connect as the bootstrap superuser: `infrastructure/docker/docker-compose.yml:9` (`POSTGRES_USER:
  karmyq_user`) and `:86`, `:129` (`DATABASE_URL` as `karmyq_user`); the gotcha records the live demo's
  `rolsuper`/`rolbypassrls` true (2026-12-03).
- `packages/shared/middleware/dbContext.ts:32-37`: `set_config(..., true)` through `pool.query`, outside a transaction.
- Edited: ADR-003 Amended line, plain words (policies exist but do not isolate; filter by community in the app;
  BUG-116, BUG-055, gotcha), `:160` rejected-alternative reason, notes under the `:57` and `:179` examples;
  `claude.md` *Database*; `infrastructure/claude.md` *Key Tables*. The remaining `communityMemberships` hits sit
  under the Sprint 152 notes that call them the original design.

### A5 bug entries

| Finding | Bug | ADRs | Proposed severity | Area |
|---|---|---|---|---|
| Database isolation claim | BUG-116 | ADR-003 | medium | security |
| Inviter shown to any signed-in user (first logged as "every member", low; corrected in review round 1) | BUG-117 | ADR-019 | medium | community |
| Half-life setting saved but not read | BUG-118 | ADR-011, ADR-044 | low | reputation |
| Fusion bond carry replaced on next interaction | BUG-119 | ADR-058 | low | community |

All four are new open entries (BUG-115 was the highest); none extends an earlier entry. BUG-116 names the fixed
BUG-055. Each `file:line` was re-read at `a39ae1f`. The bug rows were added to `sprint-152-adr-record` before
BUGS.md was edited; the suite ran in A7 (78 passed).

### A6 landing pages, fixture and IDEAS

- IDEAS.md: `## [2026-12-11] architecture — Sprint 152 scope and the ADR audit's open items`, plus a dated note under
  *Sprint C*. No user guide changes: PR A changes no behavior.
- Landing page regeneration, the page-hash fixture and its guard needed `npm ci` (`generate-docs` runs through `tsx`).
- `npm ci` run on the maintainer's yes (2026-12-11 19:15 UTC, "Run npm ci"), install scripts off per `.npmrc`, exit 0.
  The cloud session has Node v22.23.5; `package.json` asks for >=24, so CI's Node 24 run is the authority.
- A3/A5 red-before-green, shown after the fact: `sprint-152-adr-record.test.ts` copied onto a worktree at `1a55390`
  (before any A3 edit) gives 75 failed, 3 passed of 78; on this branch 78 passed.
- Landing pages regenerated once (`cd apps/landing && npm run generate-docs`, exit 0): 56 ADR pages changed, exactly
  the 56 ADR files this PR edits; `concepts.json` committed; `architecture.json` and `build.json` churn restored.
- Page-hash guard: a scratch `KARMYQ_DOCS_OUT_DIR` run (as `sprint-151-adr-nav.test.ts` does) is byte-identical to
  every changed committed page, ADR-109 included (`cmp`); 55 fixture hashes changed, which equals the changed pages
  with a baseline entry; the fixture still has 106 entries; the nav test differs from master only in its title.
- Plan deviation: `tests/regression/sprint-150-kg-graph.test.ts` asserted the live graph still had ADR-032's
  `ADR_STATUS_INDEX_MISMATCH`, which this PR removes. Its assertion now expects no mismatch in the live graph; the
  detector stays covered on synthetic input by `sprint-150-kg-sources.test.ts:615`.

### A7 integration check and version

- `git diff --name-only origin/master...HEAD | grep -E '(^services/.*/CONTEXT\.md|registry\.json)$'` prints nothing.
- Root suites `sprint-151-adr-nav`, `sprint-149-*`, `sprint-122-adr-060*`, `sprint-150-*`, `sprint-152-adr-record`:
  8 suites, 279 tests passed.
- `npm run kg -- check` exit 0; warnings versus master `a39ae1f`: `ADR_STATUS_INDEX_MISMATCH` 1 → 0, all other codes
  unchanged (`BUG_SEVERITY_UNKNOWN` 94, `BUG_AREA_UNKNOWN` 115).
- Version 11.125.0 → 11.125.1 (`package.json:3`, `package-lock.json:3,9`).

### A8 quality gates

- `npm test` at `3a76ec1f` (clean tree, local `redis-server`): exit 0, 27 of 27 turbo tasks, 22 cached from the run at
  `0fc1874e`. That earlier run failed only `karmyq-landing#test`: the ADR format gate counted ADR-022, 030 and 031
  over 300 words, fixed in `3a76ec1f`. Final uncached evidence is A9's.
- `/code-review` (low, branch diff): no findings; every changed file is Markdown, JSON or a test.
- `/security-review` could not run in this session (its runner looks for a git repository in the session's start
  folder). Rubric applied by hand: no code, dependency, workflow or configuration change; no secret, password or
  connection string in the added lines; BUG-116 publishes the RLS bypass, which the maintainer chose to make public
  (O1) and which the existing gotcha already states. No findings.
- `/simplify` rubric by hand: documentation and test data only; no reuse or simplification candidates.
- process-reviewer rubric by hand, with one `kg impact` run (exit 0; 131 targets: 74 ADRs, 60 public pages, 6
  gotchas, 0 services, no `DESCRIBES_TARGET_UNKNOWN`). All 56 changed ADR pages were regenerated; the six gotchas are
  linked through `package.json` and are unaffected. The RLS gotcha still quotes the old `claude.md` sentence; recorded
  in IDEAS.md for the ADR-003 security sprint. Tests: `sprint-152-adr-record` (78) covers every reconciled status and
  each bug row; tier is root regression, as for the other ADR record suites.

## PR A review

### Round 1 (Codex, against `e8a81201`, pasted by the maintainer 2026-12-11 20:48 UTC): FAIL, 3 P1s, all accepted

| # | Finding | Verified | Fix |
|---|---|---|---|
| R1-1 | ADR-003 still states the guarantee it corrects: plain words say the database "hides" other communities' rows; the builder section says RLS policies "enforce isolation" | Yes: both read as present fact | Plain words now say the record *wanted* the database to hide rows, and ADR-102's sentence no longer implies separation inside the database. Builder section: "were meant to enforce isolation" plus Sprint 152 notes under the policy, at the top of *Consequences*, and under the middleware chain (whose three functions do not exist in the code) |
| R1-2 | BUG-117 says every *member* sees inviters; an authenticated non-member does too | Yes: `members.ts:43-81` checks the live role only for non-active lists; `optionalTenantMiddleware` passes non-members (`tenant.ts:118-123`); `shapeMemberRows` keeps `invited_by`/`invited_by_name` | BUG-117 rewritten (any signed-in user; proposed severity LOW → MEDIUM, maintainer to confirm); audit rows at its section 2 table and ADR-019 evidence carry a dated correction; `sprint-152-adr-record` row now expects `medium` |
| R1-3 | Handoff Quick Start sent the next session into planning and Task A1 | Yes: steps 3–5 and *Next action* were planning-era (the *Next action* line was also cut off) | Quick Start, *Next action*, the title, *Current state*, the editor and reviewer rows, the task table and stale A5/A6 lines rewritten to the PR-review state |

Same-class sweep (Step 5c), done before pushing:

- Other docs that still said RLS isolates communities: `docs/ARCHITECTURE.md` (three places, rendered into
  `architecture.json`) and `tests/README.md` (two lines; one also said the RLS test proves hidden rows, which it does
  not assert). Fixed; BUG-116 and IDEAS list them.
- Other ADRs whose plain words describe behavior a logged bug contradicts: ADR-019 (BUG-117), ADR-044 (BUG-118) and
  ADR-058 (BUG-119) now name their bug in *Does it still hold?*, each with an `**Amended**` line; ADR-011 already said
  so and now gives the number.
  ADR-019's phase sentence was shortened after the landing format gate measured 319 words (cap 300).
- Other bug entries' scope re-checked against the code at `a39ae1f`: BUG-116, BUG-118 and BUG-119 hold as written.
- Rest of the handoff re-read for planning-era state; no other stale instruction found.

### Round 2 (Codex, against `1985d3b7`, pasted by the maintainer 2026-12-11 21:16 UTC): FAIL, 2 P1s, both accepted

| # | Finding | Verified | Fix (`960dc3db`) |
|---|---|---|---|
| R2-1 | `docs/ARCHITECTURE.md` still promised automatic, unbypassable filtering, showed a `community_id` column on `requests.help_requests`, an `X-Community-Context` header and a middleware recipe unlike the code; `claude.md` said every query filters by community | Yes: `init.sql:2528-2557` has no such column; `tenant.ts:21,47` reads `X-Community-ID`; `dbContext.ts:32-37` sets context outside a transaction; `auth.ts:38-46` reads memberships across communities | Multi-tenancy section rewritten to the code (real `karma_records` policy shown as not enforced, junction-table scoping, the real chain and what it does not do, deliberate cross-community reads); middleware example replaced (no `requireRole`; live role read in the handler); "Why RLS" marked as ADR-003's design; security, performance and convention lines and the diagram box corrected; `claude.md` qualified; landing page regenerated (content only) |
| R2-2 | `tests/README.md` still presented the isolation and RLS suites as verifying enforcement | Yes: `tenant-isolation.test.ts:174-175,445-446` accept HTTP 200; `rls-policies.test.ts` reads `relrowsecurity` without asserting it and accepts zero or more rows | Both sections now list what the suites check and what they do not; best practices say to assert the denial and not to use RLS as proof; stronger tests tracked in IDEAS.md with the ADR-003 security sprint |

Same-class sweep, done before pushing: current docs searched for `X-Community-Context`, `requireRole(`, "cannot be
bypassed", "automatically filter" and similar. Remaining hits are ADR-003 (already carries a Sprint 152 note on its
middleware chain), ADR-010 (middleware names listed in the audit and in IDEAS.md's substantive-amendments item, outside
PR A's scope) and service `CONTEXT.md` files (generated or out of scope). The RLS gotcha's old quote stays tracked in
IDEAS.md.

### Round 3 (Codex, against `d155090f`, pasted by the maintainer 2026-12-11 21:47 UTC): FAIL, 2 P1s, both accepted

| # | Finding | Verified | Fix (`7e67ccfa`) |
|---|---|---|---|
| R3-1 | The revised isolation guidance stated universal rules (every route checks membership, every query filters by community) that the code does not follow | Yes: `members.ts:68-80` returns the active list without a membership check (BUG-117); `auth.ts:38-46` reads memberships across communities on purpose | `docs/ARCHITECTURE.md` (design paragraph, `optionalTenantMiddleware` note, chain closing line, convention 5, "Why RLS" note) and ADR-003's plain words now scope the rules to queries and routes meant to touch one community's data, and name the deliberate exceptions and the BUG-117 gap; ADR-003 page regenerated and its hash updated |
| R3-2 | `tests/README.md` overstated the suite: the list test also passes on 403, and no test deletes a community | Yes: `tenant-isolation.test.ts:129-158` accepts 403 and asserts only on 200; the delete test targets a request | The guide says list assertions run only on 200, names the update and request-deletion checks, and adds that tests return early (and pass) when setup fails and that the request-view test is skipped |

Same-class sweep: the PR-edited docs were searched for "every query", "every route", "all queries" and "each query";
the remaining hits are historical (the Sprint 152 correction note) or unrelated. `claude.md` already scopes its rule to
"a query of one community's data".

### Narrow check of the round 3 fix (Codex, against `073d428c`, pasted 2026-12-11 22:19 UTC): FAIL, 1 P1, accepted

The maintainer chose a narrow check over merging. A first paste repeated round 3 word for word (Codex had reviewed the
old head); the rerun confirmed `HEAD` was `073d428c`.

| # | Finding | Verified | Fix (`9df9b0c3`) |
|---|---|---|---|
| C-1 | The architecture guide still made a membership check a rule for every route serving one community, but community details and norms are served to signed-in non-members too | Yes: `community-service/src/index.ts` mounts norms, members and other routers behind `optionalTenantMiddleware`; `GET /communities/:id` and the norms list check no membership | The rule now covers private or member-only routes; the guide names the open reads (details, norms, active member list) and keeps BUG-117 as the leak inside them (the inviter fields), in the design paragraph, the `optionalTenantMiddleware` note and convention 5 |

## PR B execution ledger

### B1 baseline (2026-12-11 22:45 UTC, `fa225e56`, v11.125.1)

- PR A merged as `fa225e56`; master CI/CD run 48891575678 passed every job, deploy included ("Health check all
  services" passed). Branch `feature/sprint-152-knowledge-graph-c-links` cut from `origin/master` `fa225e56`.
- `npm run kg -- build`: exit 0; `graph.json` SHA-256 `a2485db0347b8145e3a97a1faa97d36289e2259117118036f33a7df53b8848f6`.
- `npm run kg -- check`: exit 0; 800 nodes, 627 edges, 254 warnings: `ADR_RELATED_TARGET_MISSING` 1,
  `BUG_AREA_UNKNOWN` 115, `BUG_SEVERITY_UNKNOWN` 94, `ENDPOINT_METHOD_UNKNOWN` 41, `EVENT_NAME_DYNAMIC` 2,
  `GRAPH_ID_CONFLICT` 1.
- Coverage: adrs 107, bugs 119, demoStories 14, describes 13, endpoints 206, events 39 (incomplete), gotchas 17,
  publicPages 169, schemas 15, services 10; 9 of 10 families complete; describes reviews 0 overdue.
- ADR-110 is free: no `docs/adr/ADR-110-*` on `origin/master` and no open PR adds one.

### B2 edge, error types and input discovery (`b4f4c621`)

- `realized-in` (ADR → Path) added to `docs/ontology.yaml` and the built-in edge table; the Sprint 150 edge pin test
  gained the row. `schema.REALIZES` and `schema.DEMONSTRATES` added to the error type allow-list.
- `listSources` reaches link files, the demo link file, product files (mobile directories included) and the
  resolution config. Decision: product files and config are *scanner inputs* (`isScannerInput`); `collectInputs`
  keeps them out of `paths`, so they never become nodes and `kg impact` keeps "not a graph source" for them unless a
  scope reaches them (B5 adds `realized-in` scopes). A service source file stays an event source.
- Live `graph.json` byte-identical to the B1 baseline; root regression 64 suites, 1610 tests passed.

### B3 link-file readers

- `scripts/lib/realizes.js` (`parseRealizes`, `adrPathFor`, `matchesLink`) and `scripts/lib/demonstrates.js`
  (`parseDemonstrates`), dependency-free: `describes.js`, `exemption-registry.js`, `json-error-line.js` and
  `scopeMatches`. Every problem is `{ code, type, line, field }` with a fixed label; entries carry their own line.
- Demo link file shape (the spec left it open): `{ stories: { <expectation key>: [concept or ADR ids] }, owner,
  checked, review_by }`, the same review window as a link file.
- Not yet required by the graph, so not yet in `TOOL_MODULES`; B4 adds them when the build first requires them.

### Process change: Step 5e, fix the class, not the line (2026-12-11 23:18 UTC)

- The maintainer asked for a durable process fix after PR A, whose round 3 and narrow-check findings were siblings of
  claims round 2 had flagged, and chose "Add it to PR B".
- Added `sprint-planning` Step 5e (name the rule, sweep the whole repo, add a fail-safe check where feasible, record a
  gotcha, list the sweep in the next prompt), with pointers in `AGENTS.md`, `claude.md` and `review-response` step 4a,
  and a line in both review prompt templates asking the reviewer to check the sweep.
- Sweep of this change: every place that describes the review loops (`git grep "Step 5c\|Step 5d\|review loop"`
  outside archives). The handoff's Quick Start still described PR A's review and was rewritten for PR B.

### B4 link files in the graph and the symbol scan

- `documents.js` reads tracked link files (malformed or orphan: input error, D7 line), stores the link record on the
  ADR node (`realizes: { source, owner, checked, review_by, symbols }`, only when a link file exists), adds
  `realized-in` Path edges (shared Path nodes with gotcha scopes) and `governs` edges checked against merged nodes,
  and a `realizes` coverage family. Warnings: `ADR_REALIZES_PATH_UNKNOWN`, `REALIZES_TARGET_UNKNOWN`.
- `tests/knowledge-graph/symbols.js` (new, P1): reads product files and the resolution config only when a link file
  names a symbol; `ADR_SYMBOL_MISSING`, `ADR_SYMBOL_UNREFERENCED`. Coverage notes are not in `graph.json`: `kg check`
  prints their count, and `kg check --verbose` prints the scan cost and lists them.
- `TOOL_MODULES` gained `scripts/lib/realizes.js` and `tests/knowledge-graph/symbols.js` (closure test passes).
  `demonstrates.js` joins in B7, when the graph first requires it.
- Live tree: `graph.json` changes only by the new empty `realizes` coverage entry (with it removed, the bytes hash to
  the B1 baseline `a2485db…`); new hash `50869ce19b446c4f9000202e41058b5c253cf3c494fa7f7a1e7178bcd957aa7c`.
  Completeness reads 10/11 (was 9/10).
- Scan cost, measured by naming ADR-001's symbol against the live tree: 571 product files parsed in 413 ms (the spec's
  549 on `a39ae1f` predates the mobile directories). Result: `ADR_SYMBOL_UNREFERENCED` for `parseRequestDescription`,
  the spec's acceptance case. Coverage notes: 357, all `external-package` (a file importing a package outside the
  workspace, as the spec words it); no unresolved or computed specifier in product code. Build note for review: that
  count is large and says little, since an outside package cannot hide a workspace import.
- Tests: `sprint-152-symbols` (45), graph block in `sprint-152-realizes`, routing block in `sprint-152-inputs`,
  `sprint-152-integration` (edges, determinism, `--verbose` parsing and output). Kg suites 150-152: 531 passed.

### B5 impact through realized-in and governs

- `impact.js`: a path inside a `realized-in` scope resolves to its ADR (`via realizes`, start), beside owner and gotcha
  scope; walk rows `ADR: governs F`, `Service: governs R`, `Concept: governs R`; `EDGE_STARTS` gains `realized-in` and
  `governs` (from). First known limit now reads "ADRs without a link file are not shown as governing anything".
- Existing Sprint 151 pins updated on purpose (walk-table signature list, edge-start table, "never reaches a governed
  node from a service", the page-source case, the known-limit line); each now asserts the governs route by signature.
- Step 5e sweep for the old rule "no `governs` producer": `.claude/agents/process-reviewer.md:29` and `claude.md:27`
  (B10), `docs/guides/testing-guide.md:120` and ADR-109 decision 9 (B11, amendment). Everything else is archive.

### B6 ADR status lead in `kg check`

- `tests/knowledge-graph/status-merge.js`: `sprintNumbers` (the `**Sprint**:` header line only), `readFirstParentLog`
  (shallow clone or any Git failure is a coverage gap; Git stderr captured), `statusLeads` (Proposed or Accepted ADRs;
  `adr-id` rule, else `sprint-pr` rule; more than 14 days before `--as-of`; one lead per ADR listing every matching
  short SHA). Joined `TOOL_MODULES`.
- `cli.js`: `check` only prints `ADR status leads as of D: N lead(s)` or `...: coverage gap, <reason>`, then the leads
  as warnings; leads join the grouped annotations. `build` never computes them, so graph.json is unchanged (pinned).
- `sprint-152-status-merge.test.ts`: 27 tests over fixture repos (merge and squash subjects, 13/14/15 days, closed
  statuses, sprint-pr wording, research sprint, BUG/ADR/other-sprint subjects, no Sprint line, two SHAs, second-parent
  commit, shallow clone, no-commit repo, graph.json independence, no verdict words). Mutating `--first-parent` or the
  grace comparison fails 2 tests.
- Live: 3 leads as of 2026-12-11 (ADR-006, ADR-016, ADR-017, all `adr-id`), because PR A reconciled most statuses. CI
  checks out shallow, so CI prints the coverage gap by design (spec B5); ci.yml unchanged.
- kg suites (150, 151, 152): 567 passed.

### B7 demo links and `kg demos`

- `documents.js`: reads `docs/demo/curated-stories.demonstrates.json` (malformed when tracked is an input error with the
  D7 line). Against the merged nodes: `DEMONSTRATES_STORY_UNKNOWN` (key names no curated story; no edges),
  `DEMONSTRATES_TARGET_UNKNOWN` (no ADR or Concept; no edge), `DEMONSTRATES_TARGET_SUPERSEDED` (Superseded or Deprecated
  ADR; the edge is kept so the stale link stays visible). New coverage family `demonstrates`.
- `demos.js` (new) and `cli.js`: `kg demos [--json]` lists every story with its targets (sorted), concept pages (kind
  concept, not guides) no story demonstrates, and a count of DEMONSTRATES_* warnings. Exit 0; other arguments exit 2.
- `impact.js`: rows `ADR: demonstrates R`, `Concept: demonstrates R`; `EDGE_STARTS.demonstrates = 'to'`; new known limit
  "demo stories missing from the demo link file are not shown as demonstrating anything". Sprint 151 pins (walk
  signature list, edge-start table, synthetic-graph comment) and the B5 known-limit pin updated on purpose.
- `demos.js` and `scripts/lib/demonstrates.js` joined `TOOL_MODULES`. Live: 14 stories, all unlinked until B9 seeds the
  file; 34 concept pages undemonstrated; completeness now 11/12. kg suites: 575 passed.

### B8 `feedback:check` warnings and link file reviews

- `scripts/feedback-loop.js`: `readLinkFiles` (dependency-free `parseRealizes`), `detectRealizedChanges` (`matchesLink`:
  a scope ending in `/` matches files under it, any other entry only itself), `generateRealizesReport` ("ADR-NNN
  describes this code; check it still holds: <file> changed|is deleted (<link file>)"; unparseable link files by code
  and line only), `generateLinkReviewReport` (printed every run). Paths escaped with the existing `oneLine`.
- `kg check` and `kg build` print `ADR link file reviews as of D: N overdue` and `ADR_REALIZES_REVIEW_OVERDUE` warnings
  (AC7 names kg check; build prints it too, like describes reviews). Never in graph.json (pinned).
- `tests/regression/helpers/feedback-cli.ts`: the one module list plus `feedbackRepository`/`runFeedback`; the Sprint 151
  describes suite now uses it; the B8 suite checks it equals the entry point's require closure, which never reaches
  `tests/knowledge-graph/` (AC7a).
- Tests: `sprint-152-feedback-realizes.test.ts` (16) and two integration cases. kg suites 590 passed; feedback, hooks
  and readability suites 100 passed.
- Build note: the demo link file has a review window too, but spec B4 names only ADR link files, so its overdue
  listing is not built. Recorded for the PR description.

### B9 seeded link files and demo links

- 97 link files (`docs/adr/ADR-NNN-*.realizes.json`), owner ravichavali, checked 2026-12-11, review_by 2027-06-11. Seeded
  from the audit's file citations and each ADR's own text, re-checked at the branch head (every path is tracked).
  Paths name the implementation (routes, services, migrations, shared modules); tests, `init.sql` (except ADR-087) and
  `scripts/deploy.sh` are left out so `feedback:check` stays quiet on unrelated edits. `governs` names the service
  where the code sits in one or two services. Only ADR-001 names a symbol (AC2).
- ADRs with no link file, and why:
  - ADR-005: superseded by ADR-066; the sidebars and free-text box it decided are gone.
  - ADR-008: superseded by ADR-005; the three-column layout is gone.
  - ADR-014: testing process; the tooling it names is gone or covered by ADR-029, ADR-088 and ADR-104.
  - ADR-020: design philosophy with no single code home.
  - ADR-023: deprecated; the layout and scripts it decided were never built.
  - ADR-027: superseded by ADR-028; it deferred work and has no code of its own.
  - ADR-086: a product principle for each zoom level, applied across many screens with no single code home.
  - ADR-088: test-tier process; its tooling is ADR-029's, which has the link file.
  - ADR-091: agent process (verify before asserting); no code.
  - ADR-092: licensing and manifesto audit; LICENSE and docs, no code.
  - ADR-025 and ADR-026 do not exist; ADR-110 is written in B11 and gets its link file there.
- `docs/demo/curated-stories.demonstrates.json`: all 14 curated expectations linked, each to one concept page and the
  ADRs it shows. `kg demos`: 0 stories unlinked, 23 concept pages undemonstrated (listed by the report).
- `kg check` after seeding: exit 0, 969 nodes, 947 edges, 255 warnings (was 254). The one new warning is
  `ADR_SYMBOL_UNREFERENCED` for ADR-001's `parseRequestDescription` (AC2): a real finding, already in IDEAS.md as dead
  code from the audit, so no new IDEAS line. No `ADR_REALIZES_PATH_UNKNOWN`, `REALIZES_TARGET_UNKNOWN` or
  `DEMONSTRATES_*` warning. `realizes` and `demonstrates` families complete. kg suites: 590 passed.

### B10 agent wiring

- `.claude/agents/process-reviewer.md` step 3: governing ADRs are shown where a link file declares them; for each ADR
  reached `via realizes`, ask whether it still holds, and amend or supersede it in the same PR.
- `claude.md` and `AGENTS.md` bootstrap step 5: impact names governing ADRs only where a link file declares them.
- Step 5e sweep of the old rule ("no `governs` producer"): these three fixed here; `docs/guides/testing-guide.md:120`
  and ADR-109 decision 9 in B11; `docs/IDEAS.md:1169` is a dated log entry and stays as history.
- `git diff --quiet origin/master -- scripts/service-context-hook.js`: exit 0 (AC13). Drift-gate, pre-commit and hook
  suites: 83 passed.

### B11 ADR-110 and docs

- ADR number: `kg adrs` shows 109 highest; no remote branch has an `ADR-11x` file (checked every `origin/*` head).
- `docs/adr/ADR-110-adr-and-demo-links-to-code.md` (Accepted, Nav order 3 so it lists above ADR-109) and its link file.
  Readability check: no findings in its plain words. README index row and a Format paragraph on link files, plus step 5
  in "Creating a New ADR"; `template.md` References names the link file or "No link file: <why>".
- ADR-109 decision 9: one pointer sentence to ADR-110, nothing else.
- Step 5e sweep finished: `docs/guides/testing-guide.md` (the old "no `governs` producer" line) and
  `docs/concepts/how-karmyq-learns.md` ("no record states that yet", found by this sweep) now say governing ADRs come
  from link files. The testing guide gained sections on link files (with a code table), demo links and `kg demos`, and
  status leads. The concept sidecar gains `adr:110`.
- `scripts/claude.md` and `tests/claude.md`: Sprint 152 modules, helpers, suites and fixtures.
- `docs/IDEAS.md`: dated note in Sprint C; seeding findings (ADR-001 symbol, status leads for ADR-006/016/017, 23
  undemonstrated concept pages, ten ADRs with no link file).
- `sprint-151-adr-nav.test.ts`: the live-menu expectation now has ADR-110 then ADR-109 first in Infrastructure (the
  one change the plan names).
- Landing docs regenerated: committed `concepts.json`, `nav.json`, the ADR-109 and how-karmyq-learns pages, and the new
  ADR-110 page (`git add -f`); `build.json` restored.
- `kg check`: exit 0, 977 nodes, 958 edges, 255 warnings (same as after B9); realizes 98 records complete. Suites:
  kg 150/151/152 590 passed; adr-plain-display, adr-nav, adr-record 147 passed; landing docs-generation and sprint-149
  239 passed.

### B12 integration and version

- CONTEXT.md and `registry.json`: `git diff --name-only origin/master...HEAD | grep -E '(^services/.*/CONTEXT\.md|registry\.json)$'`
  printed nothing (exit 1). No service, route or registry change.
- `sprint-152-integration.test.ts` whole: exit 0, 20 passed (log saved outside the repository).
- Live branch, every link file staged: `kg build` twice, both exit 0, `graph.json` byte-identical (AC12). `kg check`
  exit 0, no input error, 977 nodes, 958 edges, 255 warnings, `ADR_SYMBOL_UNREFERENCED` for ADR-001 present (AC2).
  `kg impact apps/frontend/src/lib/geocodingCache.ts`: `adr:002 via realizes`, then `adr:002 → governs →
  service:geocoding-service` (AC4). `kg impact service:geocoding-service`: `← governs ← adr:002` and `adr:080` (AC5).
  `kg demos`: exit 0, 14 stories, 0 with no link, 23 concept pages undemonstrated (AC10). `feedback:check` with a
  staged one-line probe in `geocodingCache.ts`: exit 0, "ADR-002 describes this code; check it still holds" (AC6);
  probe removed, tree clean after.
- Version re-derived from `origin/master` `fa225e56` (11.125.1): minor bump to 11.126.0 (`package.json:3`,
  `package-lock.json:3,9`).

### B13 quality gates

- The three skill gates below were partial; they are superseded by the PR B review round 1 re-runs (full code review, security review and simplify on the branch diff).
- `npm test` at `35ca797d` (clean tree, local `redis-server` started for the run): exit 0, 27 of 27 turbo tasks, 24
  cached; the tests workspace ran uncached (203 s). Final run is B14's.
- `/code-review` (low, branch diff): no bugs in `feedback-loop.js`, `realizes.js`, `demonstrates.js`,
  `status-merge.js`. Its path filter skipped `tests/knowledge-graph/`, so `symbols.js`, `cli.js`, `documents.js`,
  `demos.js` and `impact.js` were reviewed by hand: no correctness finding. One build note: `originsOf` shares its
  `seen` set across sibling `export *` branches, so a runtime symbol reached first through an `export type *` branch
  and second through a value branch reads as type-only and warns `ADR_SYMBOL_UNREFERENCED`. That errs toward a
  warning (fail-safe), no such chain exists in the tree, and it is left as a note.
- `/security-review` could not run (its runner needs a git repository in the session's start folder, as in A8).
  Rubric by hand: no dependency, workflow or configuration change (only the version lines); Git runs through
  `execFileSync` with fixed arguments and no shell; no input is executed or imported; printed text carries only
  validated identifiers, tracked paths, short SHAs and numbers, never a commit subject or file excerpt; GitHub
  annotations stay escaped. One hardening change: `kg check`'s status leads read ADR text from the build's contained
  reads (`inputs.files`) instead of a second `fs.readFileSync` (ADR-108 decision 3, readers enforce containment).
- `/simplify` rubric by hand: the same change removes the second read. `matchesLink`'s symbol-file test is redundant
  with the rule that a symbol's file sits under `paths`; kept as a cheap guard. No other candidate.
- process-reviewer rubric by hand, one branch-wide `kg impact --json --stdin -z` (exit 0): 104 ADRs, 10 services (all
  through walks), 12 concepts, 118 public pages, 8 gotchas, 14 demo stories. ADRs reached `via realizes` (the B10
  rule): ADR-065 and ADR-075 (generated landing docs, regenerated by the generator; both still hold), ADR-109 (decision
  9 pointer added in B11), ADR-110 (this record) and ADR-108. ADR-108 decision 8 said C's demo links were not
  implemented and pointed only at ADR-109, so it gains one pointer sentence to ADR-110 and its page is regenerated.
  Gotchas: `landing-docs-are-generated-never-authored` (pages regenerated, none hand-edited);
  `license-gate-flags-claim-phrases-in-any-tracked-file` (license gate passed in `npm test`); the other six are
  scoped to unchanged helpers or `package.json` and are unaffected.
- After the changes: kg suites 590 passed; adr-plain-display, adr-nav, adr-record 147 passed; landing docs suites 239
  passed.

### B14 final verification

- Type check: `npx tsc -p tests --noEmit` reports 67 errors, all in 13 files this branch does not touch (pre-existing;
  no error in any `sprint-152-*`, helper or edited Sprint 151 suite). The root has no `type-check` script.
- `bash scripts/pre-commit-check.sh` at `bda61093`, first run: `npm test` passed, then the script stopped (exit 1)
  because the uncached landing tests regenerated `apps/landing/src/data/docs/build.json` (commit SHA and date only,
  the known environment churn). Restored it as the script says and re-ran: exit 0, no output, tree clean after.
- Acceptance contract:
  - AC2: `sprint-152-realizes` fixture, plus the live `kg check` in B12 (warning present for ADR-001).
  - AC3, AC3a: `sprint-152-symbols`. AC3b: `sprint-152-inputs`.
  - AC4, AC5: `sprint-152-impact-governs`, plus the live impact runs in B12 (ADR-002 and geocoding-service).
  - AC6, AC7, AC7a: `sprint-152-feedback-realizes` (AC7 also in `sprint-152-integration`), plus the live staged probe
    in B12.
  - AC8: `sprint-152-status-merge`. AC9, AC10: `sprint-152-demonstrates`, plus the live `kg demos` in B12.
  - AC11: `sprint-152-realizes`. AC12: `sprint-152-status-merge` and `sprint-152-integration` (graph bytes identical
    across as-of dates), plus the two live builds in B12.
  - AC13: `git diff --quiet origin/master -- scripts/service-context-hook.js` exit 0 at `bda61093`.

### Step 5e check for the rule this PR changes

- Rule: current docs must not say that `governs` has no producer, or that impact never names a governing ADR, now that
  ADR-110 link files produce `governs`. Sweep: `git grep -n -i "governs.*producer\|no record states"` over tracked
  Markdown. Fixed: `process-reviewer.md`, `claude.md`, `AGENTS.md` (B10), the testing guide, the concept page and
  ADR-109 decision 9's pointer (B11), ADR-108 decision 8's pointer (B13). Left as history: `docs/IDEAS.md:1169`,
  `docs/superpowers/`, archived handoffs.
- Check added: `sprint-152-impact-governs` "no current doc says `governs` has no producer" scans every tracked `.md`
  outside those history paths for the three old sentences, with a teeth case per pattern, and passes ADR-109 only
  while its ADR-110 pointer follows the old sentence. 11 passed.
- No gotcha entry: the check fails loudly on the next stale sentence, and the rule lives in ADR-110.

### B15 PR B opened

- #354 opened 2026-12-12 against `master` at `7afd891e`, with the repository template and a *Validation* section;
  subscribed to its activity. `npm test -- --force` at `7afd891e`: exit 0, 27 of 27 tasks, 0 cached. kg suites 593
  passed. This handoff update is the only commit after it; the PR description records the re-check on the new head.

## PR B review

### CI: CodeQL alert 687 (high, `js/incomplete-sanitization`), on `7afd891e` and `07c05923`

- Finding: `tests/knowledge-graph/symbols.js:191` built a tsconfig alias target with `target.replace('*', middle)`.
  The Code Scanning Gate (ADR-060) blocked the PR on it; every other CI job passed. Verified: an import path holding
  `$&` resolved to the wrong file, because `replace` reads `$&` in its second argument as a pattern.
- Rule (Step 5e): input text never goes through `String.prototype.replace` as a string pattern or a string
  replacement.
- Fix: `substituteStar` slices around the first `*`, as TypeScript substitutes it. New test in
  `tests/regression/sprint-152-symbols.test.ts` ("an alias copies a $ in the import path as written"), failing before
  the fix and passing after.
- Sweep: every `.replace(` added by the PR (`git diff fa225e56...HEAD -U0` over `*.js`, `*.ts`, `*.tsx`), then
  `git grep -nE "\.replace\((['\"])[^'\"]*\1, *[a-zA-Z_][a-zA-Z_0-9.]*\)"` over the repository. The PR had this one
  instance. Three on master, outside this PR and never flagged by CodeQL, take fixed constants
  (`services/request-service/tests/regression/sprint-134-pr-k-live-role.test.ts:207`,
  `services/request-service/tests/regression/sprint-141-platform-admin-gate.test.ts:103`,
  `services/simulation-service/src/data/realistic-data.ts:708`); left as they are.
- Check: CodeQL with the ADR-060 gate already fails on this class; no local CodeQL run is feasible.
- Gotcha: `docs/gotchas/string-replace-with-input-text-fails-codeql-only-in-ci.md`, scoped to `scripts/lib/` and
  `tests/knowledge-graph/`.

### Round 1 (Codex, against `07c05923`, pasted by the maintainer 2026-12-12 00:28 UTC): FAIL, 4 P1s, all accepted

| # | Finding | Verified at the head | Fix |
|---|---|---|---|
| R1-1 | Code scanning red: CodeQL alert 687 at `symbols.js:191` | Yes (section above) | `a043f5c5`, section above |
| R1-2 | `/code-review` skipped the graph files, `/security-review` did not run and `/simplify` was a hand rubric, yet the PR body ticked all three | Yes: B13 records all three gaps | All three re-run on the full branch diff (below); PR description's gate record corrected |
| R1-3 | `realizes.js` accepted Windows drive paths (`C:/Users/...`) in `paths` and `symbols.path` | Yes: both parsed clean | `bf3d4561`: `DRIVE_QUALIFIED = /^[A-Za-z]:/` rejected in `isRepoPath`; cases for `C:/`, `c:/`, `C:apps/...` and NUL in both fields; spec and testing guide state the rule |
| R1-4 | The Step 5e governs check collapsed line breaks, then exempted all of ADR-109 once the pointer matched | Yes: a second stale sentence elsewhere in ADR-109 passed | `bf3d4561`: `staleHits` removes only decision 9's old sentence, from the one line starting `9. **Boundaries.** `, on the original text; teeth cases for a second stale sentence, a moved pointer, a renumbered decision and a duplicated line (12 pass) |

Step 5e for each:

- R1-1: rule, sweep, check and gotcha are in the CodeQL section above.
- R1-2: rule: a gate is ticked only when it ran in full on the complete diff; a partial or hand run is written as
  partial. Sweep: the PR description and every gate line in this handoff (A8 and B13 said the same thing in their own
  text; only the PR body overstated it). Check: none is feasible for a PR body; the PR description now names each
  gate's scope and method. A worktree at the branch head (`git worktree add`) lets the skills run inside a repository
  from this kind of session, which is what blocked `/security-review` in A8 and B13.
- R1-3: rule: a repo-relative path from an input file never carries a drive letter, a leading `/`, a backslash, NUL or
  a `..` segment. Sweep: every path validator the PR adds or relies on (`git grep -n "startsWith('/')" -- scripts
  tests/knowledge-graph`). `realizes.js` was the only gap; `io.js`, `impact.js` and `errors.js` already reject drives.
  Follow-up, master code: `build.js` `pathIsAbsolute` rejects `C:/` but not `C:x`. Check: the new realizes cases.
  Gotcha: none; the rule is now in the testing guide beside the link-file format.
- R1-4: rule: an exemption names the exact text it excuses, checked on the original text, never a whole file. Sweep:
  the check's other exclusions are history directories (`docs/superpowers/`, `.claude/handoff/`, `docs/IDEAS.md`,
  `claude-sessions/`); a grep shows every hit there quotes the old rule as history. Check: the teeth test above.

Gates re-run on the full branch diff (`fa225e56...HEAD`):

- `/security-review` at `bf3d4561`, run from a worktree at the branch head so the skill built the diff itself; its
  phases were done inline, without sub-tasks (the maintainer's no-subagent rule). No high or medium finding.
- `/code-review high fa225e56...HEAD` (graph files included). Five findings; four were real and fixed in `8bb97daa`:
  1. `feedback:check` lost a renamed file's old path, so `git mv` of a declared file was silent. `getStagedChanges`
     keeps `from`; `deletedPaths` adds a rename's source (not a copy's) and both describes and realizes use it.
     Sweep for the rule "a staged rename's old path counts as deleted wherever deletions are checked":
     `git grep -n "name-status\|diff-filter\|status\[0\] === 'D'"`. `gotcha-check.js` reads only the destination
     blob, which is right for a credential screen; `pre-commit-check.sh` uses `--no-renames`. No other place.
  2. One unreadable scanner input (a tracked file deleted in the working tree, a symlink out of the repo) stopped the
     whole graph. Scanner-only inputs that throw `SOURCE_READ_ERROR` or `UNSAFE_SOURCE_PATH` are skipped with an
     `unreadable-source` note; a parse failure now leaves an `unparsed-source` note instead of being skipped silently.
     Skipping can only add warnings. Graph sources still fail closed (the only other `readSource` call).
  3. "A barrel that imports and then exports reads as unreferenced": did not reproduce. A probe showed the barrel's
     own value import counts as a reference; only a type-only import of a runtime symbol warns, which is correct.
     `export * as ns` and `import x = require` are not followed (fail-safe: they can only add a warning), and neither
     appears in product code.
  4. `sprintNumbers` read numbers from parenthesised prose and dropped ranges. It strips parenthesised notes (nested
     too) and reads `N-M` / `N–M` ranges up to 20 sprints.
  5. A non-ADR-stem link file (`README.realizes.json`) printed "null describes this code" and was skipped by the
     graph, and the two `isRealizesPath` functions disagreed. Every `docs/adr/*.realizes.json` is now a link file;
     one naming no tracked ADR is `KG_REALIZES_ORPHAN` in `kg check` and an orphan line in `feedback:check`.
     Sweep for the rule "every file matching a family's name pattern is parsed or is an error, never skipped":
     describes sidecars (`isSidecarPath`) still skip a dot-stem file such as `docs/concepts/.describes.json`. That is
     Sprint 151 master code with no such file in the tree, so it is a follow-up, not changed here.
- `/simplify` on the full branch diff (`eb3fca17`), done inline: `io.js` takes `DEMONSTRATES_PATH` from its one home
  and stops re-exporting it and `isRealizesPath`; one `throwFirstProblem` helper in `documents.js`, whose dead
  `!record` guards went with the single record lookup; `impact.js` resolves gotcha and link-file scopes in one loop.
  Skipped: memoizing `originsOf` (the whole symbol scan is 571 files in about 630 ms) and the per-entry tracked-file
  scan in `documents.js` (fast at this size).

Lesson: the Sprint 127 gotcha clean-room test reads a fresh clone of HEAD, so it only sees committed changes. Its pins
failed on `a043f5c5` because the new gotcha was first scoped to `scripts/`; pre-commit and focused runs before the
commit missed it. Commit, then run it.

Focused suites after all of the above: sprint-150, 151, 152 and the Sprint 127 gotcha suite, 719 passed at
`8bb97daa`; sprint-150, 151, 152 and Sprint 133 event routes, 668 passed after `/simplify`. `kg check`: exit 0, 979
nodes, 960 edges, 255 warnings, the same 3 status leads (ADR-006, ADR-016, ADR-017).

### Round 2 (Codex, against `4c022a3b`, pasted by the maintainer 2026-12-12 02:02 UTC): FAIL, 3 P1s, all accepted

Round 1's four P1s were confirmed fixed and CodeQL green. The three P1s are in the round 1 fix commits; all fixed in
`d1a84df8`.

| # | Finding | Verified at the head | Fix |
|---|---|---|---|
| R2-1 | The symbol scan noted `unparsed-source` only when analysis threw; TypeScript recovers from syntax errors, and a bad tsconfig or shared manifest was skipped silently | Yes: an importer with `const = ;` counted as a reference | `analyze` rejects any `parseDiagnostics`; `readConfig` notes a tsconfig with a parse `error` or a non-object, and a manifest that fails `JSON.parse` or is not an object. Syntax-error tests for importer, declaring file, tsconfig and manifest (malformed and `null`), each beside a valid control; 5 failed before |
| R2-2 | `docs/adr/.realizes.json` (empty stem) was skipped, because `LINK_FILE` required a nonempty stem | Yes | `LINK_FILE` takes `[^/]*`; the empty stem is a case in the realizes orphan table and the feedback orphan listing; 2 failed before |
| R2-3 | The code-review fix made unsafe or unreadable scanner-only inputs advisory, but `tests/claude.md` and ADR-108 still said unsafe reads exit 1 | Yes | Kept the advisory behaviour (code review asked for it) and recorded it: ADR-110 decision 3 says scanner inputs are not required inputs; ADR-108 decision 5, the testing guide's exit table and symbol-scan paragraph, `tests/claude.md` and `scripts/claude.md` name the exception beside their exit-1 rule; the spec's B1a line too. ADR-108 and ADR-110 pages regenerated |

Step 5e for each:

- R2-1: rule: a recovering parser's result is used only after its diagnostics are checked. Sweep:
  `git grep -n "createSourceFile\|parseConfigFileTextToJson\|parseJsonText\|parseDocument("` over `scripts`,
  `tests/knowledge-graph` and service sources. `events.js` and the demo manifest reader in `documents.js` already
  check `parseDiagnostics`; the ontology YAML reader checks errors and warnings; the two `parseJsonText` calls in
  `documents.js` read registry and gotcha JSON that `JSON.parse` has already validated. `symbols.js` was the only gap.
  Live tree: no product file has a parse diagnostic (571 still parsed). Check: the new tests. Gotcha:
  `typescript-parser-recovers-from-syntax-errors`, scoped to `tests/knowledge-graph/`.
- R2-2: rule: a family's file-name pattern matches every name in its directory with that suffix, empty and dot stems
  included. Sweep: the PR's name predicates (`isRealizesPath`; the demo link file is one exact path). Describes
  sidecars (`scripts/lib/describes.js`, Sprint 151 master code) still skip an empty or dot stem; already a listed
  follow-up, wording widened. Check: the new orphan cases.
- R2-3: rule: every record of the graph's exit-code contract matches the code. Sweep:
  `git grep -n -i -E "unsafe (path|read|link)|unreadable|exit(s)? 1|fail(s)? closed"` over current Markdown, plus
  ADR-110, the concept page and both module notes. Fixed the five records above; `how-karmyq-learns.md` says
  "malformed required input", which stays true now that scanner inputs are defined as not required. Check: new
  `sprint-152-inputs` cases that each exit-1 record names the symbol-scan exception within the same passage, and
  that ADR-110 decision 3 states it; all four record cases fail on the previous text.

After the fixes: sprint-149 plain display, 150, 151, 152 and the Sprint 127 gotcha suite, 738 passed; landing docs
suites 239 passed; `kg check` exit 0, 980 nodes, 961 edges (the new gotcha), 255 warnings, the same 3 status leads.

### Round 3 (Codex, against `d567dd42`, pasted by the maintainer 2026-12-12 02:34 UTC): FAIL, 1 P1

Codex confirmed the syntax-error and empty-stem fixes. One P1, accepted: the round 2 records said product files are
scanner inputs whose read or parse failures leave notes, but `isScannerInput` (`io.js:54`) leaves out event sources
(`.js`/`.ts` under `services/*/src/`, and `packages/shared/events/`). They are graph sources, and a failure there still
exits 1. Under Step 5d a round 3 P1 goes to the maintainer; the maintainer said "Push it" (2026-12-12 02:47
UTC) to the fix below.

- Fix: ADR-110 decision 3, ADR-108 decision 5, the testing guide (exit table and symbol-scan paragraph), the spec,
  `tests/claude.md`, `scripts/claude.md`, the `build.js` comments and the input-test name now say "read only by the
  symbol scan" and name the event-source exception. ADR-108 and ADR-110 pages regenerated.
- Step 5e. Rule: a rule stated for one input class names its overlap with another class. Sweep:
  `git grep -n -i -E "product (source )?files?( and| or)? (resolution )?config|scanner inputs?"` over current docs,
  code and tests; the remaining hits describe routing, beside the qualified sentence. Checks: each exit-1 record must
  name "event source" beside its symbol-scan exception, ADR-110 decision 3 must keep event sources required, and the
  guide and spec must name it beside the skip (6 cases, all failing on `d567dd42` text); a behaviour test pins that a
  deleted service event source still throws `SOURCE_READ_ERROR`. Gotcha:
  `service-sources-are-both-event-and-scanner-inputs`.
- After the fix: graph suites 740 passed, landing docs suites 239, gotcha registry clean (20), `kg check` exit 0,
  readability clean on ADR-108 and ADR-110.

### Narrow check of the round 3 fix (Codex, against `9a9b682e`, pasted 2026-12-12 03:06 UTC): FAIL, 1 P1 (process)

Codex found no defect in the fix. The P1: Step 5d rule 3 asks for `pre-commit-check` on the pushed head, and the
ledger had it at `fb987a04`, before the handoff commit. Accepted. Rule broken: every ledger row names the pushed head.
Sweep: every row of the PR's Validation ledger; several still named older commits. All were re-run on `9a9b682e`
(full suite, pre-commit, `kg check`, `kg build` twice, impact, demos, `feedback:check` probe, hook diff, `tsc`,
readability, CI), all passing. Lesson for the order of steps: commit the handoff's record of a round before final
verification, so the verified commit is the head; this entry was committed first, and the ledger then re-run on it.
