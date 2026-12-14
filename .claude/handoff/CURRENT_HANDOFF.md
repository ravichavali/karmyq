# Sprint 154 — ADR status taxonomy

**Branch:** feature/sprint-154-adr-status-taxonomy from bcf71b0c. **Goal:** Make ADR lifecycle status browseable for people and queryable/checkable for agents using one vocabulary.
**Ownership:** Codex plans and reviews the PR; Claude reviews the plan then owns implementation. Maintainer approved scope, not merge or deploy.
**Arc:** Sprint 152 graph C → Sprint 153 member privacy → Sprint 154 ADR status taxonomy. ADR-003 tenant isolation is deferred without renumbering it.
**State:** Round 1 on 74b47662 reported FAIL (4 P1); revision in progress. Gate scope, partial semantics and ADR recording await maintainer decisions. PR #356 merged at bcf71b0c; [run 49406034338](https://github.com/ravichavali/karmyq/actions/runs/49406034338) succeeded (14/14, including Deploy to Demo). Separate live smoke check not run. Previous #356 handoff is retained in the base commit.

- [Design spec](../../docs/superpowers/specs/2026-12-14-sprint-154-adr-status-taxonomy-design.md)
- [Implementation plan](../../docs/superpowers/plans/2026-12-14-sprint-154-adr-status-taxonomy.md)

## Quick Start

1. Confirm branch and clean review SHA with git status --short --branch and git rev-parse HEAD. Use the verified deploy run above; verify any separate live health claim without demo data operations.
2. **Claude, review first; do not implement yet.** At the pushed review SHA read the linked spec and plan, this handoff, and sprint-planning Steps 4, 5b, 5c and 5e. Review read-only. Round 2 is full: report findings by severity with file:line evidence and smallest fix. P1 means wrong implementation, broken gate or missed required process. Report unavailable checks separately. End PASS or FAIL and count of P1s. Rounds 3–4 are P1-only. Escalate after round 4 if P1 remains. Apply the Step 5e sweep before resubmission.
3. After plan PASS, open the implementation plan in a fresh Claude chat and use superpowers:executing-plans or superpowers:subagent-driven-development. Checkpoint after at most three tasks and before long tests or reviews. Record task state, SHA and evidence; re-derive the release version in Task 9.
4. Codex reviews the PR at a named pushed SHA: one full round, then P1-only, maximum three. Maintainer authorizes merge/deploy separately.

## Critical Implementation Notes

1. Preserve raw metadata and existing CLI consumers; never infer a deployment or promote an ADR based on a commit mention.
2. Use one parser/vocabulary across graph, generator and CI; author source documents and regenerate derived output.
3. Keep advisory graph findings separate from blocking changed-record vocabulary failures.
4. Codex owns planning and read-only PR review; Claude reviews the plan and owns implementation. Maintainer alone authorizes merge/deploy.

## Carry-forward and evidence

- Sprint 153 closeout owed by the next PR: verify and then mark ADR-111 Implemented in the ADR and index, and BUG-113/BUG-117 deployed in the bug log; regenerate affected pages. Preserve Sprint 153 archive.
- Demo story rotation is a separate per-operation authorization; see issue #353. Workflow tooling and the remaining taxonomy work are captured in IDEAS.
- Graph impact on planning paths ran successfully; it reported the scoped license gotcha and no substantive graph edges. Plan citations and deliverables self-checked in the working tree; cross-agent verdict pending.
