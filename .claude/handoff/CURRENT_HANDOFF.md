# Sprint 154 — ADR status taxonomy

**Branch:** feature/sprint-154-adr-status-taxonomy from bcf71b0c. **Goal:** Make ADR lifecycle status browseable for people and queryable/checkable for agents using one vocabulary.
**Ownership:** Codex plans and reviews the PR; Claude reviews the plan then owns implementation. Maintainer approved scope, not merge or deploy.
**Arc:** Sprint 152 graph C → Sprint 153 member privacy → Sprint 154 ADR status taxonomy. ADR-003 tenant isolation is deferred without renumbering it.
**State:** Planning complete; round 3 PASS at 3d499b97 (0 P1). Ready for Claude implementation. All three maintainer decisions are settled below. PR #356 merged at bcf71b0c; [run 49406034338](https://github.com/ravichavali/karmyq/actions/runs/49406034338) succeeded (14/14, including Deploy to Demo). Separate live smoke check not run. Previous #356 handoff is retained in the base commit.

- [Design spec](../../docs/superpowers/specs/2026-12-14-sprint-154-adr-status-taxonomy-design.md)
- [Implementation plan](../../docs/superpowers/plans/2026-12-14-sprint-154-adr-status-taxonomy.md)

## Maintainer decisions (2026-12-14)

D1. Validate the whole tracked ADR corpus on every `kg check`. Missing or unknown header status blocks; index disagreement remains advisory. Clarification: this includes files with duplicate ADR numbers.
D2. Partial is a structured qualifier on Implemented, not a sixth lifecycle label. Retain the five labels in `docs/ontology.yaml:62` and preserve raw status/detail.
D3. Amend ADR-108 decisions 5 and 8 and its rejected-alternative discussion to record this narrow exception to advisory drift. Do not create a new ADR. Clarification: amend In plain words to reflect the same exception.

## Quick Start

1. In a fresh Claude chat, reuse `feature/sprint-154-adr-status-taxonomy`, open the [implementation plan](../../docs/superpowers/plans/2026-12-14-sprint-154-adr-status-taxonomy.md), and run `superpowers:subagent-driven-development` (recommended) or `superpowers:executing-plans`. Checkpoint after at most three tasks and before long tests or reviews; record task state, SHA and evidence.
2. Start with `git status --short --branch` and `git rev-parse HEAD`; confirm the pushed execution SHA. Use the verified #356 deploy run, and keep any separate live health check distinct. No demo data operations.
3. Execute Tasks 1–9 and incorporate the build notes below. Re-derive the release version in Task 9.
4. Codex reviews the PR at a named pushed SHA: one full round, then P1-only, at most three rounds. Maintainer authorizes merge/deploy separately.

## Critical Implementation Notes

1. Preserve raw metadata and existing CLI consumers. The graph never infers deployment from status or a commit mention; read lifecycle meanings from the ADR index and keep proof separate.
2. Use ontology.yaml and one status normalizer across graph, generator and CI. Cover the docs home, concepts index and ADR detail; author sources and regenerate outputs with snapshot verification.
3. On kg check only ADR_STATUS_UNKNOWN and ADR_STATUS_HEADER_MISSING block as semantic findings. Validate every tracked ADR record before deduplication. Index disagreement and all other graph warnings remain advisory; existing operational failures still block.
4. Codex owns planning and read-only PR review; Claude reviews the plan and owns implementation. Maintainer alone authorizes merge/deploy.

## Carry-forward and evidence

- Preserve #356 open items (source: bcf71b0c handoff): uppercase links to claude.md in 19 files; a thin-AGENTS check; ADR JSON baseline growth (Task 5 handles only this sprint’s safe migration); maintainer decision on Codex worktree use; pre-commit failure-summary truncation; and the earlier unexplained red regression run that did not recur. No unrelated cleanup is authorized.

- Sprint 153 closeout owed by the next PR: verify and then mark ADR-111 Implemented in the ADR and index, and BUG-113/BUG-117 deployed in the bug log; regenerate affected pages. Preserve Sprint 153 archive.
- Demo story rotation is a separate per-operation authorization; see issue #353. Workflow tooling and the remaining taxonomy work are captured in IDEAS.
- Graph impact on planning paths ran successfully; it reported the scoped license gotcha and no substantive graph edges. Self-audit: planning review: 3 rounds, PASS at 3d499b97, 5 notes carried into the build. The leftover PR #356 worktree is unrelated and was not changed.

## Build notes from planning round 3

1. Keep D1 and D3 synchronized. D1 includes duplicate-number files and D3 includes the ADR-108 plain-words amendment; these are clarifications, not scope changes.
2. Load ontology vocabulary inside the generator function, not at module load. Verify pure-helper imports under landing Jest in docs-generation, sprint-149-adr-format-gate, sprint-149-adr-split and sprint-149-doc-links.
3. Follow the execution-first Quick Start above; planning review is complete.
4. After Task 4, consider replacing the new gotcha's review date with a declarative verify block if a supported check reliably catches the trap.
5. Leave the spec's round-1 Step 5e record (line 61 at 3d499b97) as historical.
