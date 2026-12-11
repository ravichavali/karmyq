# Sprint 151 — Knowledge graph Sprint B: Codex planning round 4 fixed, round-5 confirmation next

**Date**: 2026-12-10
**Outcome**: in progress (planning). Codex's round 1 (`d04f0ef0`) found 13 issues; round 2 (`c0d8b3aa`) confirmed 9 fixes, found R1-6/8/10/12 partial and raised R2-1..R2-5. Round 3 (`fa91f06c`) confirmed every R1 and R2 item and raised R3-1..R3-2 on impact traversal. Round 4 (`98c501df`) confirmed R3-2, found R3-1 partial and raised R4-1..R4-2. All are accepted and fixed in revision 5. Next is Codex's read-only round-5 confirmation.

> The handoff carries **state between sessions**. It is branch-local, so it can reserve nothing; see
> `.claude/handoff/README.md` → *Parallel development rules* for how contended resources are allocated.

---

## Ownership and base

| Field | Value |
|---|---|
| **Branch** | `feature/sprint-151-knowledge-graph-b` |
| **Base** | `origin/master` `ee0840f4` (#350, v11.124.0), fetched 2026-12-10 PT |
| **Active editor** | Claude (planning, then execution, per the maintainer's 2026-12-10 decision) |
| **Reviewer role** | Codex: planning review now, adversarial PR review later. Read-only |
| **Owned paths** | Planning: the spec, the plan, this handoff, the archived Sprint 150 handoff. Execution: the plan's File Map |
| **Shared resources needed** | ADR-109 (maintainer allocated it on 2026-12-10; recheck for a collision before creating it). Version 11.125.0, re-derived from `origin/master` at PR time. Merge slot needs the maintainer's authorization |

## Goal and artifacts

Make the Sprint A graph answer impact questions for agents and flag possibly stale public pages, after fixing the
Sprint A follow-ups those features depend on.

- [Design spec](../../docs/superpowers/specs/2026-12-10-sprint-151-knowledge-graph-b-design.md)
- [Implementation plan](../../docs/superpowers/plans/2026-12-10-sprint-151-knowledge-graph-b.md)
- Previous sprint record: [Sprint 150 handoff, archived at merge](archive/2026-12-10-sprint-150-knowledge-graph-a-MERGED-v11.124.0.md)
  (its last state predates the merge; PR #350 merged as `ee0840f4` on 2026-12-10)
- Arc: A (Sprint 150) → **B (this sprint)** → C, then site review + tokens → karmyq.org redesign → community skins →
  belonging-graph redesign (`docs/IDEAS.md:1767`).

## Quick Start

1. Read this handoff and [claude.md](../../claude.md). Confirm live state: `git fetch origin`, `gh pr list`,
   `git log --oneline origin/master -3`, `git status -sb`.
2. Reuse `feature/sprint-151-knowledge-graph-b`. If `origin/master` moved, merge it in (no rebase, no force-push).
3. **Next action: Codex's read-only round-5 planning review.** Confirm R4-1 (spec *Impact resolution rules*) and R4-2
   (fixing-PRs group) against the spec's *Planning review* tables. Report new findings as R5-n with spec/plan location,
   evidence and the expected change. The maintainer routes fixes to Claude.
4. After the review is resolved and the maintainer confirms, Claude executes with
   `superpowers:subagent-driven-development` (or `superpowers:executing-plans`). There is no `/execute-plan` command.
5. Checkpoint: after every group of at most 3 tasks, and before any long-running suite or subagent review, commit and
   update this handoff's task table (task, state, SHA, evidence) and say what you are waiting on. A mid-sprint pickup
   reads this handoff, never `git log`.

**Next unchecked task**: Codex round-5 planning confirmation; then plan Task 1 (baseline and preconditions).

## Blockers and decisions

- **Sprint 150 deployed (B-1 cleared).** Master CI/CD run
  [48679812325](https://github.com/ravichavali/karmyq/actions/runs/48679812325) on `ee0840f4` completed with
  `success`, *Deploy to Demo* included (finished 2026-12-11 00:33 UTC). karmyq.org/docs then showed
  "ee0840f4 · Updated Dec 11, 2026 · 106 ADRs" with ADR-108 under Infrastructure. Plan Task 1 re-reads this before
  coding.
- **Sprint 150 closeout not yet written.** The archived handoff ends at "Codex round 10 next"; #350 has since merged
  and deployed. Task 1 records the closeout and renames the archive file from `MERGED` to `SHIPPED`.
- **Maintainer decisions, 2026-12-10 (planning thread):**
  - D1 deploy gate: plan while the v11.124.0 deploy runs.
  - D2 one PR for follow-ups and all of B.
  - D3 Claude executes, Codex reviews.
  - D4 new ADR-109.
  - D5 `kg impact` in session bootstrap and process-reviewer only; `scripts/service-context-hook.js` unchanged.
  - D6 `describes:` review window 6 months.
  - D7 operational errors show code, file, line and error type; never parser text or source excerpts.
- **Proposals after round 1 (not maintainer-approved):** P1 JSON sidecars with inventory and page-identity wiring;
  P2 impact entries with per-hop edge evidence; P3 group tag plus `**Nav order**:` so navigation stays byte-equal.
- **Scope narrowed by round 1 (R1-5), for the maintainer to note:** the graph has no `governs` producer, so `kg impact`
  will not list "governing ADRs" for a service. Producing `governs` needs explicit per-ADR declarations; it is out of
  scope here and a candidate for Sprint C.
- **Navigation choice from round 2 (R2-4), for the maintainer to note:** ADR-109 stays out of the ADR menu this
  sprint so navigation stays byte-equal. Adding it is a one-line deliberate change if the maintainer wants it.
- **Not authorized:** dependency or lockfile changes (version lines aside at PR time), demo-data operations, live RLS
  or role changes, merge or deploy without the maintainer's explicit word.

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

## Task and review state

| Work | State | Evidence |
|---|---|---|
| Scope and decisions D1–D7 | Done | Maintainer answers in the Claude Duet planning thread, 2026-12-10 16:19–16:29 PT |
| Spec + plan drafted | Done | This branch's first commit |
| Step 5b self-audit | Partial | Citations re-opened at `ee0840f4` while drafting; no fresh-context reviewer pass yet (planning ran in a cloud session without the local agent setup) |
| Codex planning review round 1 | Done: 13 findings (R1-1..R1-13), all accepted | Reviewed `d04f0ef0`; findings relayed by the maintainer 2026-12-10 16:42 PT. Each was re-checked against `ee0840f4` before fixing; mapping in the spec's *Planning review* table |
| Round-1 fixes | Done | Spec and plan revision 2, the commit after `d04f0ef0` |
| Codex planning review round 2 | Done: R1-6/8/10/12 partial; 5 findings (R2-1..R2-5), all accepted | Reviewed `c0d8b3aa`; relayed 2026-12-10 16:53 PT; re-checked against `ee0840f4` |
| Round-2 fixes | Done | Revision 3, the commit after `c0d8b3aa` |
| Codex planning review round 3 | Done: all R1/R2 confirmed; 2 findings (R3-1, R3-2), both accepted | Reviewed `fa91f06c`; relayed 2026-12-10 18:48 PT |
| Round-3 fixes | Done | Revision 4, the commit after `fa91f06c` |
| Codex planning review round 4 | Done: R3-2 fixed, R3-1 partial; 2 findings (R4-1, R4-2), both accepted | Reviewed `98c501df`; relayed 2026-12-10 18:53 PT |
| Round-4 fixes | Done | Revision 5, the commit after `98c501df` |
| Codex planning review round 5 | **Next** | — |
| Execution Tasks 1–16 | Not started | — |

## Carry-forward

- **From #350's description (follow-ups / known issues):** the CLI 30-second timeout flake (now H2); 255 advisory
  warnings by design, including ADR-032's header/index mismatch, a missing ADR-026 relation and one endpoint identity
  conflict (`GET /requests/:id`, registry lines 427 and 462); dynamic event publications in cleanup-service and
  request-service unresolved. The pre-push hook's report-only TDD tier showed four red workspaces on the Sprint 150
  branch; their status on master is unchecked.
- **From the #350 reviews (not on GitHub; recorded in the planning thread):** hidden operational errors (H1),
  annotation volume (H4), tsx-dependent helper imports (H5), `buildDocRoutes` disk reads (H3), parenthesized
  `publishEvent` callee (H6).
- **Carried from Sprint 150's handoff, not re-verified:** CodeQL alert #680 at
  `tests/regression/sprint-149-deploy-rollback-point.test.ts:63` (IDEAS `docs/IDEAS.md:1474`); after every merge read
  `gh api 'repos/ravichavali/karmyq/code-scanning/alerts?state=open&ref=refs/heads/master'`. Human visual checks owed
  from Sprint 149 PR A. 37 known dead doc links in
  `apps/landing/tests/regression/fixtures/sprint-149-known-dead-doc-links.json`. Open low bugs BUG-112, BUG-113.
  Community-skins note: `ThemeContext.tsx` applies colour tokens without a contrast check.

## Verification references

- 2026-12-10 PT: `git fetch origin`; `origin/master` = `ee0840f4`; `gh api …/pulls?state=open` returned no open PRs.
- ADR inventory on master: highest ADR-108 (`ls docs/adr`), so ADR-109 is free as of this date.
- karmyq.org/docs read 2026-12-11 00:18 UTC showed `6813b67e`, 105 ADRs (pre-#350); after the deploy job finished it
  showed `ee0840f4`, 106 ADRs, ADR-108 listed.
- No tests were run for this planning commit: documentation only.
