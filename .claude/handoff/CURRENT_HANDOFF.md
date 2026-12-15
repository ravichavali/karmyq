# Sprint 154 — ADR status taxonomy

**Branch:** feature/sprint-154-adr-status-taxonomy from bcf71b0c. **Goal:** Make ADR lifecycle status browseable for people and queryable/checkable for agents using one vocabulary.
**Ownership:** Codex plans and reviews the PR; Claude reviews the plan then owns implementation. Maintainer approved scope, not merge or deploy.
**Arc:** Sprint 152 graph C → Sprint 153 member privacy → Sprint 154 ADR status taxonomy. ADR-003 tenant isolation is deferred without renumbering it.
**State:** Round 2 at 3cf96345 reported FAIL (3 P1, 7 P2, 5 P3); revision committed for round 3, verdict pending. All three maintainer decisions are settled below. PR #356 merged at bcf71b0c; [run 49406034338](https://github.com/ravichavali/karmyq/actions/runs/49406034338) succeeded (14/14, including Deploy to Demo). Separate live smoke check not run. Previous #356 handoff is retained in the base commit.

- [Design spec](../../docs/superpowers/specs/2026-12-14-sprint-154-adr-status-taxonomy-design.md)
- [Implementation plan](../../docs/superpowers/plans/2026-12-14-sprint-154-adr-status-taxonomy.md)

## Maintainer decisions (2026-12-14)

D1. Validate the whole tracked ADR corpus on every `kg check`. Missing or unknown header status blocks; index disagreement remains advisory.
D2. Partial is a structured qualifier on Implemented, not a sixth lifecycle label. Retain the five labels in `docs/ontology.yaml:62` and preserve raw status/detail.
D3. Amend ADR-108 decisions 5 and 8 and its rejected-alternative discussion to record this narrow exception to advisory drift. Do not create a new ADR.

## Quick Start

1. Reuse the sprint branch and confirm its clean review SHA with git status --short --branch and git rev-parse HEAD. If no task branch exists, fetch and branch from origin/master, not local master. Use the verified deploy run above; verify any separate live health claim without demo data operations.
2. **Claude, review first; do not implement yet.** At the pushed review SHA read the linked spec and plan, this handoff, and sprint-planning Steps 4, 5, 5b, 5c and 5e. Review read-only. Round 3 is P1-only: return PASS unless there is a P1, and list P2/P3 as notes under PASS. For FAIL list only P1s. For each blocking finding, report findings by severity with file:line evidence and smallest fix. P1 means wrong implementation, broken gate or missed required process. Report unavailable checks separately. End PASS or FAIL and count of P1s. Rounds 3–4 are P1-only. Escalate after round 4 if P1 remains. Apply the Step 5e sweep before resubmission.
3. After plan PASS, open the implementation plan in a fresh Claude chat and use superpowers:executing-plans or superpowers:subagent-driven-development. Checkpoint after at most three tasks and before long tests or reviews. Record task state, SHA and evidence; re-derive the release version in Task 9.
4. Codex reviews the PR at a named pushed SHA: one full round, then P1-only, maximum three. Maintainer authorizes merge/deploy separately.

## Critical Implementation Notes

1. Preserve raw metadata and existing CLI consumers. The graph never infers deployment from status or a commit mention; read lifecycle meanings from the ADR index and keep proof separate.
2. Use ontology.yaml and one status normalizer across graph, generator and CI. Cover the docs home, concepts index and ADR detail; author sources and regenerate outputs with snapshot verification.
3. On kg check only ADR_STATUS_UNKNOWN and ADR_STATUS_HEADER_MISSING block as semantic findings. Validate every tracked ADR record before deduplication. Index disagreement and all other graph warnings remain advisory; existing operational failures still block.
4. Codex owns planning and read-only PR review; Claude reviews the plan and owns implementation. Maintainer alone authorizes merge/deploy.

## Carry-forward and evidence

- Preserve #356 open items (source: bcf71b0c handoff): uppercase links to claude.md in 19 files; a thin-AGENTS check; ADR JSON baseline growth (Task 5 handles only this sprint’s safe migration); maintainer decision on Codex worktree use; pre-commit failure-summary truncation; and the earlier unexplained red regression run that did not recur. No unrelated cleanup is authorized.

- Sprint 153 closeout owed by the next PR: verify and then mark ADR-111 Implemented in the ADR and index, and BUG-113/BUG-117 deployed in the bug log; regenerate affected pages. Preserve Sprint 153 archive.
- Demo story rotation is a separate per-operation authorization; see issue #353. Workflow tooling and the remaining taxonomy work are captured in IDEAS.
- Graph impact on planning paths ran successfully; it reported the scoped license gotcha and no substantive graph edges. Self-audit against 3cf96345 (round-2 input): 3 P1, 7 P2 and 5 P3 dispositions recorded in the spec. Round-3 verdict pending. The leftover PR #356 worktree is unrelated and was not changed.
