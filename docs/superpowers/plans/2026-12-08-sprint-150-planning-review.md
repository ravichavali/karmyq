# Sprint 150 planning adversarial review

**Date:** 2026-12-08
**Reviewer:** fresh-context Codex, read-only; planner remains sole editor of planning artifacts
**Snapshot:** planning draft committed as `c2fad059` (the two reviewed contract gaps are unchanged in that snapshot)
**Scope:** spec/plan versus actual source and IDEAS inputs; no product implementation or runtime test claim

## Findings and verification

### R1 — Endpoint identity without a method

> Endpoint identity requires a method that many sources omit.

**CONFIRMED.** `services/registry.json:20` begins bare string endpoint declarations. The reviewed spec's ID rule required a METHOD, without defining an absent method. A source inventory read confirmed both bare paths and method-prefixed strings coexist with objects.

**Correction:** unknown methods use `UNKNOWN` in endpoint IDs and `method:null`, retain the raw declaration and produce `ENDPOINT_METHOD_UNKNOWN`. Explicit methods remain separate nodes. Task 4 pins a three-declaration fixture for one path: bare, GET and POST. The source is not rewritten to fit the graph.

**Symptom proof:** planning-contract inspection verifies the spec and owning task now state the same exact identity/attribute/diagnostic rule. The actual fixture must run red/green during Kimi execution; no implementation exists yet.

### R2 — Reused gotcha loader bypasses safe discovery/reads

> The reused gotcha loader bypasses the proposed inventory and safe-read boundary.

**CONFIRMED.** `scripts/gotcha-registry.js:21` enumerates directory JSON files; `:32` and `:45` read JSON/Markdown directly, and `:34` includes parse exception text. The old plan's safe `readSource` alone did not mediate those reads.

**Correction:** extend existing loader compatibly with an optional indexed inventory/safe-reader mode, retaining default caller behavior. Graph mode reads only indexed sidecars through the safe reader, sanitizes JSON syntax diagnostics and propagates unsafe/read failures as exit 1. Preflight fixed directories/files before reused registry/gotcha/docs-route readers run. Add directory/JSON/Markdown symlink escape and malformed JSON cases through collection and actual CLI. The registry loader also receives a safe-reader callback.

**Symptom proof:** planning-contract inspection verifies File Map, Interfaces, Task 2 and spec source contract agree. Boundary tests remain implementation obligations, not asserted passes.

## Planner self-audit

- Read cited source locations before drafting. Corrected the blocking event-gate citation to its violations function, kept lifecycle/test-tier caveats explicit, and rechecked the six index input identities against current headers/index.
- Made Kimi's stopping order explicit: implementation/docs → final checks and PR draft → one clean tested pre-PR checkpoint → Codex review. Codex-only gates may be pending at transfer; Kimi never self-certifies them.
- Task 1 now names the validation module it creates before Task 5 extends it. Parser dependencies remain owned by the workspace that declares them; no dependency edits or fixture execution are planned.
- The maintainer confirmed the extended initiative sequence and authorized the next available ADR number. Current records end at 107; live open PR #348 changes only IDEAS, so ADR-108 is allocated under that authorization. Detailed design approval remains pending.

**Result:** two reviewer findings confirmed and corrected in planning contracts. No product behavior has been tested. Design approval, runtime red/green evidence, full implementation review and shipping remain separate steps.

The same fresh-context Codex reviewer re-read both corrections and reported R1/R2 closed in the planning contract,
with no material remaining gaps. Focused existing documentation gates passed 68/68 cases across two suites with
`--no-cache`; this validates current repo documentation invariants, not the unimplemented graph's behavior.
