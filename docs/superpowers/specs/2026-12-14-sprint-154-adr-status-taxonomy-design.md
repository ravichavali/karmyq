# Sprint 154: ADR status taxonomy — Design Spec

**Date:** 2026-12-14
**Status:** Scope approved; draft pending independent planning review
**Branch:** feature/sprint-154-adr-status-taxonomy
**Base:** bcf71b0c; v11.127.0 → proposed v11.128.0 (re-derive before release)

## Outcome

A public reader, contributor, agent, and CI can interpret the same ADR status consistently. Continue the taxonomy work after Knowledge Graph A–C; defer the ADR-003 tenant-isolation sprint without assigning a new number. This is one implementation PR, not a graph redesign.

## Maintainer decisions

- **Pending:** whole-corpus vs changed-ADR blocking gate.
- **Pending:** partial as a lifecycle state vs qualifier.
- **Pending:** amend ADR-108 vs create a new maintainer-allocated ADR.

Resolve all three before implementation.

## Design

- Extend `docs/ontology.yaml:62` and the existing normalizer in `tests/knowledge-graph/documents.js:179`. Preserve raw metadata; partial semantics are pending.
- Preserve exact raw status, qualifiers, and provenance. Allow documented qualifiers without turning them into lifecycle states. A decorative legacy prefix can be normalized only by an explicit documented mapping. Supersession links come from explicit, verified references, never inferred. Implemented does not mean deployed.
- Reuse diagnostics in `tests/knowledge-graph/build.js:333` and the existing CLI. Changed-only option: new, edited and renamed ADRs, explicit comparison base, deletions ignored, missing base fails, untouched legacy advisory. Whole-corpus option: reconcile legacy records before enabling blocking validation.
- No database, service API, runtime authorization, migration, or dependency changes. No event-name or bug-label taxonomy, new connector, or new public route.

## Human and agent artifacts

- Public docs: reuse the existing ADR concept pages and concepts index. Display the lifecycle label and plain-language meaning, retain the raw qualifier, and link verified successors. Add a discoverable legend in the existing public browse flow.
- Contributors: update the ADR index and template; document the command, statuses, examples, and remediation in the testing guide.
- Agents: extend `npm run kg -- adrs --json` (`tests/knowledge-graph/cli.js:221`) without breaking consumers. Migrate the independent extraction in `scripts/generate-docs.ts:258` to the shared interpretation and use `apps/landing/src/components/docs/adrStatus.ts` for the existing public ADR pages.

## Acceptance

1. A qualified ADR is discoverable through the public index, readable on its page, and returned by the CLI with the same status and qualifier.
2. A qualified valid fixture passes; an unknown status in the agreed blocking scope fails with path, line, and remediation. Exercise untouched legacy and missing base for changed-only; exercise an invalid unchanged record for whole-corpus. Test an explicit successor and a status that supplies no deployment proof.
3. Verify the production-rendered public page, not only generated JSON. Record exact commands, results and final SHA in the PR ledger.

## Critical Implementation Notes

1. Preserve raw metadata and existing CLI consumers; never infer a deployment or promote an ADR based on a commit mention.
2. Use one parser/vocabulary across graph, generator and CI; author source documents and regenerate derived output.
3. Keep advisory graph findings separate from blocking changed-record vocabulary failures.
4. Codex owns planning and read-only PR review; Claude reviews the plan and owns implementation. Maintainer alone authorizes merge/deploy.

## Planning review

| Round | SHA | Finding | Verdict | Fix and sweep |
| --- | --- | --- | --- | --- |
| 1 | 74b47662 | Reported FAIL, 4 P1 | Revision pending policy answers | Full reviewer text not supplied; verified the supplied revision instructions below. |

| Received instruction | Verdict and rule | Fix and sweep |
| --- | --- | --- |
| Decide gate scope, partial semantics and ADR recording | Confirmed unresolved; policy belongs to maintainer. | Replaced assumptions across spec, plan and handoff with pending decisions and conditional acceptance. Add selected-scope red case during implementation. |
| Correct file map and name CLI | Confirmed from documents.js:179, build.js:333, cli.js:221, ontology.yaml:62 and generator:258. Reuse live owners. | Swept spec and plan for stale parser paths; named graph, generator and landing helper, with parity verification. |
| Add version bump | Confirmed missing in original plan. Derive release from current master. | Updated version checkpoint and Task 9 with manifest/lock consistency verification. |
| Reconcile #356 deploy | Confirmed successful Deploy to Demo in run 49406034338 for bcf71b0c. Do not conflate CI deploy with live health. | Swept handoff state and quick start plus plan baseline. |
