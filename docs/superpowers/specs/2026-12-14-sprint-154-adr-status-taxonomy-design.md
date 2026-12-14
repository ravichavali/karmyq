# Sprint 154: ADR status taxonomy — Design Spec

**Date:** 2026-12-14
**Status:** Scope approved; draft pending independent planning review
**Branch:** feature/sprint-154-adr-status-taxonomy
**Base:** bcf71b0c; v11.127.0 → proposed v11.128.0 (re-derive before release)

## Outcome

A public reader, contributor, agent, and CI can interpret the same ADR status consistently. Continue the taxonomy work after Knowledge Graph A–C; defer the ADR-003 tenant-isolation sprint without assigning a new number. This is one implementation PR, not a graph redesign.

## Maintainer decisions (2026-12-14)

D1. Validate the whole tracked ADR corpus on every `kg check`. Missing or unknown header status blocks; index disagreement remains advisory.
D2. Partial is a structured qualifier on Implemented, not a sixth lifecycle label. Retain the five labels in `docs/ontology.yaml:62` and preserve raw status/detail.
D3. Amend ADR-108 decisions 5 and 8 and its rejected-alternative discussion to record this narrow exception to advisory drift. Do not create a new ADR.

## Design

- Use `docs/ontology.yaml:62` as the vocabulary and `normalizeAdrStatus` as the shared interpreter. Collapse the parallel sources in graph build/schema validation, document header/index parsing, generator extraction, landing badges, and index grouping. Normalize the observed leading checkmark explicitly as presentation; do not search prose for a second lifecycle label.
- Preserve exact raw status, qualifiers, and provenance. Allow documented qualifiers without turning them into lifecycle states. A decorative legacy prefix can be normalized only by an explicit documented mapping. Supersession links come from explicit, verified references, never inferred. Implemented does not mean deployed.
- `node scripts/kg-build.js check` validates every tracked ADR header and fails for `ADR_STATUS_UNKNOWN` or `ADR_STATUS_HEADER_MISSING`. It already runs in CI (`.github/workflows/ci.yml:36`); verify final pre-commit wiring. No Git ancestry is required. Preserve advisory index disagreement and unrelated findings, and preserve existing operational failures.
- No database, service API, runtime authorization, migration, or dependency changes. No event-name or bug-label taxonomy, new connector, or new public route.

## Baseline inventory

At round 1 (74b47662), the reviewer reported 109 ADRs and zero unknown, missing or index-mismatch diagnostics; rechecked at 59d5e3ec with the same result. Observed: Proposed 1, Accepted 6, Superseded 5, Deprecated 0; six Implemented (partial: …) headers; two headers also mention an Implemented Sprint 147 amendment; one leading checkmark on Implemented; ADR-021 names ADR-022 and ADR-030. Re-run before enabling the gate.

## Human and agent artifacts

- Public docs: reuse the existing ADR concept pages and concepts index. Display the lifecycle label and plain-language meaning, retain the raw qualifier, and link verified successors. Add a discoverable legend in the existing public browse flow.
- Contributors: update the ADR index and template; document the command, statuses, examples, and remediation in the testing guide.
- Agents: extend `npm run kg -- adrs --json` additively. `tests/knowledge-graph/adrs.js:5–7` intentionally inventories files, not graph nodes; parse headers per file to preserve duplicate-number visibility. Preserve raw/detail, add structured partial, and retain status-merge consumers. Expose every explicitly named, resolved successor in public output, including both successors of ADR-021.

## Acceptance

1. A qualified ADR is discoverable through the public index, readable on its page, and returned by the CLI with the same status and qualifier.
2. A qualified valid header passes and exposes structured partial; missing and unknown headers anywhere fail with file and line. Index mismatch and other semantic warnings alone exit zero. Test both ADR-021 successors and prove that an amendment label does not override the header lifecycle state.
3. Verify the production-rendered public page, not only generated JSON. Record exact commands, results and final SHA in the PR ledger.

## Critical Implementation Notes

1. Preserve raw metadata and existing CLI consumers; never infer a deployment or promote an ADR based on a commit mention.
2. Use ontology.yaml and one status normalizer across graph, generator and CI; author source documents and regenerate derived output.
3. On kg check only ADR_STATUS_UNKNOWN and ADR_STATUS_HEADER_MISSING block as semantic findings; ADR index disagreement and all other graph warnings remain advisory. Existing operational failures still block.
4. Codex owns planning and read-only PR review; Claude reviews the plan and owns implementation. Maintainer alone authorizes merge/deploy.

## Planning review

Round 1: **FAIL, 4 P1**, reviewed at `74b47662`. The following revision fixes are pending independent confirmation.

| Finding | Verified evidence and rule | Sweep, fix and regression check |
| --- | --- | --- |
| P1-1: plan described wrong code; duplicate status sources, filename inventory and consumers | Confirmed: ontology.yaml:62, build.js:49, documents.js:15/181/198, generator:258, landing status helper and concepts index, adrs.js:5–7. One interpreter, preserve per-file inventory. | Swept graph, generation, landing and all three planning artifacts. Tasks 3/5 check structured partial, duplicate filenames, existing status-merge consumers, and public/CLI parity. |
| P1-2: new gate conflicts with ADR-108 | Confirmed: ADR-108 decisions 5/8 and rejected alternative. Change policy at its source. | D3 and Task 6 amend the record; Task 4 names kg check and proves only the two header diagnostics block. Sprint-150 CLI warning and index-drift exit-zero tests stay green. |
| P1-3: changed-only gate depends on history unavailable to push CI | Confirmed: ci.yml:3–7/24/36 and deploy dependency at :391/:424. The deploy path cannot rely on PR history. | D1; swept all critical notes and acceptance/tasks for comparison-base assumptions. Re-run clean corpus, then prove a bad tracked header fails via the same command without history. |
| P1-4: missing version bump | Confirmed in original draft; fixed in 59d5e3ec. Match #355 root manifest/lock entries. | Rechecked Task 9 and handoff checkpoint; keep release version derived from current master. |
| P2: multiple successors, inventory, production display check and task evidence | Confirmed first-only match in documents.js:474; concepts index puts superseded and deprecated in other; CI selects sprint-149 display regression. | Baseline and acceptance now cover both ADR-021 successors, qualifier variants and production display. Tasks 3–5 carry file lists and red cases. |
| P2/P3: handoff audit, plan header, base and leftover worktree | Confirmed leftover worktree exists separately; no cleanup authorized. | Added audit anchor, decisions, recommended execution skill and dispatch guidance; Quick Start reuses the branch or starts from origin/master. Left the unrelated worktree untouched. |

Step 5e: the policy boundary and duplicate-parser traps are recorded in the handoff and the ADR-108 amendment task, where the implementation can document the actual failure mode beside the rule. Red checks are specified above for Claude to implement; no product checks were added in this planning revision.
