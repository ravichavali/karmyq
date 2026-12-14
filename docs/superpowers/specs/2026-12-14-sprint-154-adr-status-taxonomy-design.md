# Sprint 154: ADR status taxonomy — Design Spec

**Date:** 2026-12-14
**Status:** Scope approved; draft pending independent planning review
**Branch:** feature/sprint-154-adr-status-taxonomy
**Base:** bcf71b0c; v11.127.0 → proposed v11.128.0 (re-derive before release)

## Outcome

A public reader, contributor, agent, and CI can interpret the same ADR status consistently. Continue the taxonomy work after Knowledge Graph A–C; defer the ADR-003 tenant-isolation sprint without assigning a new number. This is one implementation PR, not a graph redesign.

## Design

- Define one controlled lifecycle vocabulary consumed by the existing graph CLI and landing generator. Inventory tracked ADR metadata first. Proposed canonical labels: Proposed, Accepted, Implemented, Superseded, Deprecated; verify all existing labels before freezing this set. Surface any additional semantic state to the maintainer rather than guessing.
- Preserve exact raw status, qualifiers, and provenance. Allow documented qualifiers without turning them into lifecycle states. A decorative legacy prefix can be normalized only by an explicit documented mapping. Supersession links come from explicit, verified references, never inferred. Implemented does not mean deployed.
- CI validates new ADRs and edited ADRs with the same repository command contributors can run locally. Use the PR base and head to select changed ADRs, including renames; ignore deletions. Missing comparison evidence must not silently produce an empty success. Existing unsupported records outside the changed set remain visible as advisory findings. Do not introduce an exemption for newly authored invalid status.
- No database, service API, runtime authorization, migration, or dependency changes. No event-name or bug-label taxonomy, new connector, or new public route.

## Human and agent artifacts

- Public docs: reuse the existing ADR concept pages and concepts index. Display the lifecycle label and plain-language meaning, retain the raw qualifier, and link verified successors. Add a discoverable legend in the existing public browse flow.
- Contributors: update the ADR index and template; document the command, statuses, examples, and remediation in the testing guide.
- Agents: extend existing kg ADR output with structured normalized fields, retaining existing fields and raw examples. Prefer an additive change; verify existing consumers. The landing generator already extracts status (scripts/generate-docs.ts:258); the existing graph CI command is in .github/workflows/ci.yml:36.

## Acceptance

1. A qualified ADR is discoverable through the public index, readable on its page, and returned by the CLI with the same status and qualifier.
2. A qualified valid fixture passes; an unknown status in a changed ADR fails with path, line, and remediation. An untouched historical exception is reported without blocking; missing diff evidence is an error. Test an explicit successor and a status that supplies no deployment proof.
3. Verify the production-rendered public page, not only generated JSON. Record exact commands, results and final SHA in the PR ledger.

## Critical Implementation Notes

1. Preserve raw metadata and existing CLI consumers; never infer a deployment or promote an ADR based on a commit mention.
2. Use one parser/vocabulary across graph, generator and CI; author source documents and regenerate derived output.
3. Keep advisory graph findings separate from blocking changed-record vocabulary failures.
4. Codex owns planning and read-only PR review; Claude reviews the plan and owns implementation. Maintainer alone authorizes merge/deploy.

## Planning review

| Round | SHA | Finding | Verdict | Fix and sweep |
| --- | --- | --- | --- | --- |
| Pending | — | — | — | — |
