# Sprint 152 — Knowledge graph C (re-scoped): planning, Codex rounds 1 to 7 addressed

**Date**: 2026-12-11
**Outcome so far**: scope decisions D1–D4 approved by the maintainer; spec, plan and this handoff at revision 11, with
all Codex findings from rounds 1 to 8 accepted and fixed.
**Current state**: plan approved by the maintainer on 2026-12-11 after Codex round 8; PR A is being built on this branch. PR B follows after PR A. O1 is settled: the audit and all four findings go in
the repository. Execution starts only after the maintainer approves the plan.

> The handoff carries **state between sessions**. It is branch-local, so it can reserve nothing; see
> `.claude/handoff/README.md` → *Parallel development rules* for how contended resources are allocated.

---

## Ownership and base

| Field | Value |
|---|---|
| **Branch** | `feature/sprint-152-knowledge-graph-c` (PR A). PR B: `feature/sprint-152-knowledge-graph-c-links`, cut from `origin/master` after PR A merges |
| **Base** | `origin/master` `a39ae1f` (#351, v11.125.0), fetched 2026-12-11 14:50 UTC |
| **Active editor** | Claude (planning, then implementation, per the maintainer's 2026-12-11 decision) |
| **Reviewer role** | Codex: planning review now, then adversarial review of each PR. Read-only |
| **Owned paths** | Planning: the spec, the plan, this handoff, the Sprint 151 archive. Execution: the plan's File Map |
| **Shared resources needed** | ADR-110 (maintainer allocated it on 2026-12-11; recheck for a collision before creating it). Next free BUG numbers (BUG-116 on `a39ae1f`; recheck). Versions re-derived from `origin/master` at PR time. Merge slots need the maintainer's authorization |

## Goal and artifacts

Put the ADR record straight where no judgment is needed, then link each ADR and curated demo story to the code and
concepts it covers so the graph warns when they drift apart.

- [Design spec](../../docs/superpowers/specs/2026-12-11-sprint-152-knowledge-graph-c-design.md)
- [Implementation plan](../../docs/superpowers/plans/2026-12-11-sprint-152-knowledge-graph-c.md)
- Previous sprint record: [Sprint 151 handoff, archived as shipped](archive/2026-12-10-sprint-151-knowledge-graph-b-SHIPPED-v11.125.0.md)
- Evidence source: the ADR accuracy audit of 2026-12-11 (checked against `ee0840f4`). Committed by PR A Task A2 as
  `docs/superpowers/research/2026-12-11-adr-accuracy-audit.md` (O1 settled as public).
- Arc: A (Sprint 150) → B (Sprint 151) → **C, re-scoped (this sprint)**, then site review + tokens → karmyq.org
  redesign → community skins → belonging-graph redesign (`docs/IDEAS.md:1776`); an ADR-003 security sprint is to be
  placed by the maintainer (D2).

## Quick Start

1. Read this handoff and [claude.md](../../claude.md). Confirm live state: `git fetch origin`, open PRs,
   `git log --oneline origin/master -3`, `git status -sb`.
2. Reuse the existing task branch if one exists; otherwise `git fetch origin` then
   `git switch -c feature/sprint-152-knowledge-graph-c origin/master`. Never branch off a stale local master —
   unpushed local-master commits leak in via the squash-merge. PR B's branch is cut only after PR A merges.
3. Open plan: `docs/superpowers/plans/2026-12-11-sprint-152-knowledge-graph-c.md`
4. Invoke `superpowers:subagent-driven-development` directly (or `superpowers:executing-plans`).
   There is no `/execute-plan` slash command — superpowers removed it as a deprecated stub.
5. Checkpoint: after every group of at most 3 tasks, and before starting any long-running suite or
   subagent review, commit and update this handoff's task status (task, state, SHA, evidence) and
   say what you are waiting on. A mid-sprint pickup reads this handoff, never `git log`.

**Next action**: none for Claude until the maintainer decides whether to approve or run another review round. Then verify each finding at `a39ae1f`, fix,
record it in the spec's *Planning review*, push. Execution (Task A1) waits for the maintainer's approval of the plan;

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
| Maintainer approval to execute | Waiting | — |
| PR A Tasks A1–A10 | Not started | — |
| PR B Tasks B1–B15 | Not started; after PR A merges | — |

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
- No tests were run for this planning commit: documentation only.

## Execution ledger

Empty until Task A1.
