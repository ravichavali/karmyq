# Sprint 154: ADR status taxonomy — Design Spec

**Date:** 2026-12-14
**Status:** Ready to execute; planning review round 3 passed at 3d499b97 (0 P1, 5 build notes)
**Branch:** feature/sprint-154-adr-status-taxonomy
**Base:** bcf71b0c; v11.127.0 → proposed v11.128.0 (re-derive before release)

## Outcome

A public reader, contributor, agent, and CI can interpret the same ADR status consistently. Continue the taxonomy work after Knowledge Graph A–C; defer the ADR-003 tenant-isolation sprint without assigning a new number. This is one implementation PR, not a graph redesign.

## Maintainer decisions (2026-12-14)

D1. Validate the whole tracked ADR corpus on every `kg check`. Missing or unknown header status blocks; index disagreement remains advisory. Clarification: this includes files with duplicate ADR numbers.
D2. Partial is a structured qualifier on Implemented, not a sixth lifecycle label. Retain the five labels in `docs/ontology.yaml:62` and preserve raw status/detail.
D3. Amend ADR-108 decisions 5 and 8 and its rejected-alternative discussion to record this narrow exception to advisory drift. Do not create a new ADR. Clarification: amend In plain words to reflect the same exception.

## Design

- Use `docs/ontology.yaml:62` as the vocabulary and `normalizeAdrStatus` as the shared interpreter. Collapse the parallel sources in graph build/schema validation, document header/index parsing, generator extraction, landing badges, and index grouping. Normalize the observed leading checkmark explicitly as presentation; do not search prose for a second lifecycle label.
- Preserve exact raw status, qualifiers, and provenance. Allow documented qualifiers without turning them into lifecycle states. A decorative legacy prefix can be normalized only by an explicit documented mapping. Supersession links come from explicit, verified references, never inferred. The graph never infers deployment from status; use the ADR index Status Lifecycle table as the source for public meanings.
- `node scripts/kg-build.js check` validates every tracked ADR header and fails for `ADR_STATUS_UNKNOWN` or `ADR_STATUS_HEADER_MISSING`. It already runs in CI (`.github/workflows/ci.yml:36`); verify final pre-commit wiring. No Git ancestry is required. Preserve advisory index disagreement and unrelated findings, and preserve existing operational failures.
- No database, service API, runtime authorization, migration, or dependency changes. No event-name or bug-label taxonomy, new connector, or new public route.

The shared Node module lives under tests/knowledge-graph/ so YAML is loaded from its declaring workspace. The landing generator imports that module at build time, not YAML or the graph CLI directly. Wire the module into the fixture closure and list all new root inputs in Turbo. The advisory adr-trim-audit.js status extraction remains out of scope.

## Baseline inventory

At round 1 (74b47662), the reviewer reported 109 ADRs and zero unknown, missing or index-mismatch diagnostics; rechecked at 59d5e3ec with the same result. Observed: Proposed 1, Accepted 6, Implemented 96, Superseded 5, Deprecated 1 (ADR-023); six Implemented (partial: …) headers; two headers also mention an Implemented Sprint 147 amendment; one leading checkmark on Implemented; ADR-021 names ADR-022 and ADR-030. Re-run before enabling the gate.

## Human and agent artifacts

- Public docs: reuse the existing docs home, concepts index and ADR detail pages. Display the lifecycle label and plain-language meaning, retain the raw qualifier, and link verified successors. Add a discoverable legend sourced from the ADR index Status Lifecycle table. Prove generated per-ADR JSON changes are limited to taxonomy fields and separately authorized source-record edits before refreshing the baseline.
- Contributors: update the ADR index and template; document the command, statuses, examples, and remediation in the testing guide.
- Agents: extend `npm run kg -- adrs --json` additively. `tests/knowledge-graph/adrs.js:5–7` intentionally inventories files, not graph nodes; parse headers per file to preserve duplicate-number visibility. Preserve raw/detail, add structured partial, and retain status-merge consumers. Expose every explicitly named, resolved successor in public output, including both successors of ADR-021.

## Acceptance

1. A qualified ADR is discoverable through the public index, readable on its page, and returned by the CLI with the same status and qualifier.
2. A qualified valid header passes and exposes structured partial; missing and unknown headers, including on duplicate-number records, fail with file and line. Index mismatch and other semantic warnings alone exit zero. Test both ADR-021 successors and prove that an amendment label does not override the header lifecycle state.
3. Verify the production-rendered public page, not only generated JSON. Record exact commands, results and final SHA in the PR ledger.

## Critical Implementation Notes

1. Preserve raw metadata and existing CLI consumers. The graph never infers deployment from status or a commit mention; read lifecycle meanings from the ADR index and keep proof separate.
2. Use ontology.yaml and one status normalizer across graph, generator and CI. Cover the docs home, concepts index and ADR detail; author sources and regenerate outputs with snapshot verification.
3. On kg check only ADR_STATUS_UNKNOWN and ADR_STATUS_HEADER_MISSING block as semantic findings. Validate every tracked ADR record before deduplication. Index disagreement and all other graph warnings remain advisory; existing operational failures still block.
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

### Round 2 — FAIL at 3cf96345: 3 P1, 7 P2, 5 P3

Searches below are whole-tree `git grep` patterns (or exact history / file inventory commands). Historical records were left as historical. The gotcha [ADR status checks follow source headers](../../gotchas/adr-status-checks-follow-source-headers.md) captures the operational traps; editorial/handoff findings use a manual consistency check rather than product tests.

| Finding | Verdict, rule and repository evidence | Search; fix and check |
| --- | --- | --- |
| P1-A: docs-home and snapshot consumers missed | Confirmed: docs home:10–12/125–126 and sprint-151-adr-nav:273–279. Sweep rendered consumers and generated-data pins. | `status ===\|adrStatusClasses\|amendedBySprint153\|adr-json-baseline`; Task 5 adds home parity, payload comparison before rehash, amendment ledger and snapshot regression. |
| P1-B: three stale advisory assertions | Confirmed: tests/claude.md:74, scripts/claude.md:120, ADR-108:20. Amend every live statement together. | `Semantic warnings exit 0\|graph warnings exit 0\|turn warnings into blocking\|exit 0.*warnings`; Task 6 includes both contexts, guide and ADR plain/technical text; Task 4 tests blocking and advisory exits. |
| P1-C: stale changed-file/diff wording | Confirmed at plan Tasks 2/8. D1 does not consume a Git diff. | `unknown changed status\|verify diff inputs\|changed-record\|comparison base`; replaced active instructions and checked critical notes; Task 4 proves bad headers fail without diff history. |
| P2-1: wrong baseline and missing Deprecated display | Confirmed: ADR-023 header and index entry. Inventory from source, not assumptions. | `^\*\*Status\*\*:\|Deprecated`; corrected counts and added ADR-023 browser fixture. |
| P2-2: generator must not depend on hoisted YAML | Confirmed: tests manifest declares YAML; landing generator entry and root/Turbo inputs are separate. Module dependencies and caches must be explicit. | `"yaml"\|generate-docs\|TOOL_MODULES\|TURBO_ROOT`; choose tests workspace module, fixture closure and Turbo gate. |
| P2-3: duplicates escape checks | Confirmed: documents.js uniqueAdrRecords and build.js node warning. Validate the corpus before grouping. | `uniqueAdrRecords\|ADR_STATUS_UNKNOWN\|ADR_STATUS_HEADER_MISSING`; Task 4 validates all raw records and adds duplicate-number red case. |
| P2-4: Implemented meaning disagrees | Confirmed: ADR index lifecycle table and prior spec wording. Meaning and deploy proof are different. | `Code shipped and deployed\|Implemented does not mean deployed\|Status Lifecycle`; use index for legend and never infer proof; parity fixture covers output. |
| P2-5: no automatic promotion for root suites | Confirmed: tests context and .npmrc suppress promotion. Check the actual CI tier. | `ignore-scripts=true\|posttest\|test:tdd`; Task 2 places root fixtures directly in regression, manually moves new green landing fixtures; Task 7 confirms CI execution. |
| P2-6: missing gotcha and sweep searches | Confirmed: prior table lacks searches and gotcha discovery has no taxonomy entry. | `git ls-files docs/gotchas` plus scoped gotcha discovery; add the scoped entry and this ledger, verify discovery. |
| P2-7: lost #356 follow-ups | Confirmed: base handoff and archive inventory. Preserve unresolved work even when switching lanes. | `git show bcf71b0c:.claude/handoff/CURRENT_HANDOFF.md`; carry open items forward without taking ownership of cleanup; manual handoff comparison. |
| P3-1: file map/tasks incomplete | Confirmed by comparing task files and map. | `Files:\|Task [12679]\|ADR-111\|ADR-108`; filled blocks and map; manual task audit. |
| P3-2: advisory trim parser | Confirmed in scripts/adr-trim-audit.js:31. | `git grep -n Status -- scripts/adr-trim-audit.js`; explicitly out of scope because it is advisory; no new check required. |
| P3-3: stale handoff state | Confirmed revision wording conflicts with review state. | `revision in progress\|verdict pending`; reconciled Quick Start and status; manual state check. |
| P3-4: Quick Start omits Step 5 | Confirmed against sprint-planning review packet. | `Steps 4, 5b\|Step 5:`; include Step 5; manual packet check. |
| P3-5: Turbo test not named | Confirmed in apps/claude.md and sprint-122 regression. | `sprint-122-turbo-test-inputs\|TURBO_ROOT`; explicitly require gate in Task 5. |

### Round 3 — PASS at 3d499b97

0 P1, 5 notes carried into the build; see the handoff. Planning review closed after three rounds.
