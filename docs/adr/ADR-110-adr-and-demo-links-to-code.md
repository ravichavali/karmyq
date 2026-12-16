# ADR-110: ADR and Demo Links to Code
**Nav group**: infrastructure
**Nav order**: 3

**Status**: Implemented
**Date**: 2026-12-11
**Sprint**: 152 (Knowledge graph C)
**Deciders**: Maintainer (scope, the re-scope around the ADR audit, and question O1); Codex (planning and adversarial review); Claude (implementation)
**Related**: [ADR-109](ADR-109-knowledge-graph-impact-and-page-freshness.md), [ADR-108](ADR-108-repository-knowledge-graph.md), [ADR-107](ADR-107-plain-language-decision-records.md)

## In plain words

We decided that each decision record, called an ADR (architecture decision record), can name the code it lives in. A small file beside the record lists those files and folders. It can also name functions the decision depends on, and the services or ideas it governs.

This matters because records went stale without anyone noticing. A December 2026 audit found that 61 of 106 records no longer matched the code. When a record names its code, the tools can warn us at the moment the code changes.

For you, it means three things. When you change a file that a record names, the pre-commit advice says which record describes it and asks you to check it still holds. The impact report names the records that govern a service, but only where a link file says so. The repository check warns when a named function no longer exists or no product code uses it.

The demo stories get the same kind of file. It says which ideas and records each story shows, and a new report lists the ideas no story shows yet.

Every link is written by a person and checked by the tools. Nothing is guessed from names or words. A record with no link file says nothing about code.

This decision is current. It is accepted and not yet deployed.

## For builders

Implemented in Sprint 152 PR B ([#354](https://github.com/ravichavali/karmyq/pull/354), `a36684b1`, v11.126.0).
The [deployment](https://github.com/ravichavali/karmyq/actions/runs/48925734572) succeeded on 2026-12-12 at 03:49:57 UTC.

### Context

ADR-109 decision 9 left three ontology edges with no producer: `governs`, `realized-by` and `demonstrates`. Impact could not name a governing ADR, and nothing tied a decision to the code it describes. The Sprint 152 audit (`docs/superpowers/research/2026-12-11-adr-accuracy-audit.md`) found 61 of 106 ADRs stale, among them ADR-001, which was marked Superseded while its parser was still in the tree. Statuses also drifted: records stayed Proposed or Accepted long after the sprint that shipped them.

### Decision

1. **ADR link files.** `docs/adr/<ADR file stem>.realizes.json` sits beside its ADR, one per ADR at most. It has `paths` (exact files, or directory prefixes ending in `/`), optional `symbols` (`{ "path", "name" }`), optional `governs` (`service:<name>` or `concept:<slug>`), and `owner`, `checked` and `review_by`, with `review_by` at most six calendar months after `checked`, clamped to month end (ADR-109 decision 2). Paths are matched with the gotcha registry's `scopeMatches`, never a glob library. A malformed tracked file is an input error (`KG_REALIZES_INVALID`, `KG_REALIZES_JSON_INVALID`, `KG_REALIZES_ORPHAN`, in the ADR-109 decision 8 grammar); unknown keys are reported as the fixed label `unknown-key`. One dependency-free reader (`scripts/lib/realizes.js`) serves the graph and `feedback:check`.
2. **Edges.** A new ontology edge `realized-in` (ADR → Path) and the first producer of `governs` (ADR → Service | Concept), each evidenced at the entry's line in the link file. Symbols are attributes of the ADR's link record, not nodes.
3. **Symbol checks.** A symbol must be declared at the top level of its file (`ADR_SYMBOL_MISSING` otherwise; a re-exported name points at the declaring module). It must be imported from its declaring module by another product file, with a value import for a runtime symbol (`ADR_SYMBOL_UNREFERENCED` otherwise, worded "no static import found"). Specifiers resolve only through tracked relative paths, each app's own `tsconfig.json` `paths`, and `@karmyq/shared` `typesVersions` (ADR-089). Only a computed `import()` or `require` with a resolvable static prefix silences the warning, and only inside that prefix's directory. Unknown paths and targets warn (`ADR_REALIZES_PATH_UNKNOWN`, `REALIZES_TARGET_UNKNOWN`). All are warnings. Product files read only by the scan, and resolution config, are scanner inputs, not required inputs: one that cannot be read safely, or has any parse error, is skipped with an `unreadable-source` or `unparsed-source` coverage note and counts nothing, so a skip can only add warnings. A `.js` or `.ts` file under `services/*/src/` or in `packages/shared/events/` is also an event source, a graph source, so it stays required. Graph sources still exit 1 (ADR-108 decision 5).
4. **Impact.** A path inside a `realized-in` scope starts from that ADR (`via realizes`). The walk table gains `governs` (forward from an ADR, backward from a Service or Concept) and `demonstrates` (backward from an ADR or Concept). Nothing else chains. This replaces ADR-109 decision 9's first boundary for `governs` and `demonstrates`; `realized-by` still has no producer.
5. **Advisory warnings.** `feedback:check` prints "ADR-NNN describes this code; check it still holds" when a staged change touches a declared path or a symbol's file, and lists link files past `review_by` against `--as-of`. `kg build` and `kg check` print the same review count. Neither blocks a commit.
6. **Status leads.** `kg check` prints `ADR_STATUS_SHIP_LEAD` when an ADR is Proposed or Accepted and a first-parent commit subject older than 14 days names it (rule `adr-id`), or names one of the sprint numbers on its `**Sprint**:` line with a PR number (rule `sprint-pr`). It is a lead to check, never a verdict, and it is computed outside `graph.json`. A shallow clone prints one coverage-gap line instead, so CI shows the gap by design.
7. **Demo links.** `docs/demo/curated-stories.demonstrates.json` maps each curated demo expectation key to the concepts and ADRs it shows and produces `demonstrates` (DemoStory → Concept | ADR). Checks: `DEMONSTRATES_STORY_UNKNOWN`, `DEMONSTRATES_TARGET_UNKNOWN`, `DEMONSTRATES_TARGET_SUPERSEDED`. `npm run kg -- demos [--json]` lists stories with no link and concept pages no story demonstrates. No runtime or simulation code changes.
8. **Who writes links.** The maintainer or an agent writes every link; the graph only checks it. Eligibility is surviving code and decision, not Status: a Superseded ADR whose code is still in the tree keeps a link file so the graph can say the code is stale. ADRs that govern only process or philosophy have none. A new ADR names its link file or says in its References why it has none ([template](template.md)).
9. **Agent wiring.** The process reviewer asks, for each ADR the branch-wide impact reaches `via realizes`, whether it still holds, and amends or supersedes it in the same PR. Session bootstrap notes that impact names governing ADRs only where a link file declares them. The per-edit hook is unchanged.

### Consequences

- Positive: a changed file names the decisions that describe it, at commit time, with proof.
- Positive: dead code that a record depends on shows up as a warning (ADR-001's `parseRequestDescription` is the first).
- Positive: records left Proposed or Accepted after they shipped show up as leads to check.
- Negative: link files are hand-written and can be wrong or incomplete; review dates and the checks limit the drift but cannot remove it.
- Negative: a record with no link file is silent, so an empty impact list is still not proof that no decision applies.
- Negative: the symbol scan parses about 570 product files on each check (under a second here); `kg check --verbose` prints the cost.

### Alternatives considered

- **Inferring links from names, keywords or audit citations** was rejected: ADR-108 decision 2 keeps inference out, and the audit's citations are a lead list, not evidence.
- **A field in each ADR's Markdown** was rejected: ADR pages publish as written, and a JSON file beside the record is read without a Markdown parser.
- **Demo links inside the simulation manifest** were rejected: that would change runtime code for a documentation link.
- **A blocking check** was rejected for now: the warnings need a few sprints of use before any of them can block.

### References

- Design: `docs/superpowers/specs/2026-12-11-sprint-152-knowledge-graph-c-design.md` (the B1 contract, proposals P1 to P4 and the acceptance contract).
- Plan: `docs/superpowers/plans/2026-12-11-sprint-152-knowledge-graph-c.md`.
- Audit: `docs/superpowers/research/2026-12-11-adr-accuracy-audit.md`.
- Commands, warning codes and both file formats: [Testing Guide](../guides/testing-guide.md).
- Link file: `ADR-110-adr-and-demo-links-to-code.realizes.json`.
