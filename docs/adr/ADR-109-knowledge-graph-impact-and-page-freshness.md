# ADR-109: Knowledge Graph Impact and Page Freshness
**Nav group**: infrastructure
**Nav order**: 5

**Status**: Implemented (Sprint 151, #351 `a39ae1f`, v11.125.0, deployed 2026-12-11, CI/CD 48801928499)
**Amended**: 2026-12-11 (Sprint 152): status reconciled with the code; evidence in the status line and in `docs/superpowers/research/2026-12-11-adr-accuracy-audit.md`
**Date**: 2026-12-11
**Sprint**: 151 (Knowledge graph B)
**Deciders**: Maintainer (scope and decisions D1 to D9); Codex (planning and adversarial review); Claude (implementation)
**Related**: [ADR-108](ADR-108-repository-knowledge-graph.md), [ADR-107](ADR-107-plain-language-decision-records.md), [ADR-104](ADR-104-agent-process-economy.md)

## In plain words

We decided to let the repository map from ADR-108 answer one question: what else might this change touch? You give it files or map entries. It lists the services, events, decisions, pages and lessons that written evidence connects to them.

Every answer shows its proof. Each route names the file and line behind every step. The map never guesses a link from similar words. When a part of the map is incomplete, the answer says so.

Concept pages can now say which decisions and concepts they explain. Each page names an owner and a review date within six months. When a source changes, the pre-commit advice warns that the page may be stale. It never blocks a commit.

The decision record menu now comes from two lines in each record. A small groups file holds the menu headings. Published pages hide those two lines.

A new report lists the decision numbers in use and the gaps. The maintainer still chooses each new number.

This decision is current and marked Implemented. It was deployed in Sprint 151.

## For builders

### Context

ADR-108 built an evidence-backed inventory but left impact questions, page-to-decision links and decision record grouping to this sprint (its decision 8). Agents and reviewers had no fast way to see which services, events, decisions and public pages a change reaches. The landing generator kept the ADR menu as a hand-written list of 106 slugs, and concept pages had no machine-readable link to the decisions they explain.

### Decision

1. **Impact from evidence only.** `npm run kg -- impact <target>...` resolves paths and node ids to starting nodes through stated rules, then walks only a fixed table of edge types and directions. Every route lists its stored edges, each hop's direction and its evidence. A co-publisher of an event is never an impact. Output includes per-target coverage and the global gaps; `--json`, `--stdin` and `-z` are supported. Invalid targets exit 2; operational failures exit 1.
2. **Page links as sidecars.** `docs/concepts/<slug>.describes.json` declares the ADRs and concepts a page explains, with `owner`, `checked` and `review_by`. `review_by` is at most six calendar months after `checked`, clamped to the month end. A target with no node is the warning `DESCRIBES_TARGET_UNKNOWN`; a malformed tracked sidecar is an input error.
3. **Overdue is not a graph fact.** The graph stores the dates; `kg check` and `feedback:check` compute overdue reviews against `--as-of`, printing the date used. A page is overdue on the day after `review_by`. Graph bytes never depend on the date.
4. **Advisory stale pages.** `feedback:check` warns when a staged change touches a source that a sidecar names. It never blocks.
5. **ADR navigation from the records.** Each ADR carries two navigation lines directly under its H1: its menu group key and its position in that group. `docs/adr/nav-groups.json` holds the group keys, labels and order. The generator derives the menu from them and removes the two lines before reading anything else from an ADR; the graph does the same in its freshness check and validates every ADR's lines. ADR-109 is first in Infrastructure; every other entry keeps its place.
6. **ADR number report.** `npm run kg -- adrs` lists the numbers in tracked filenames, the highest, gaps and duplicates. It cannot see open branches, so allocation stays with the maintainer.
7. **Agent wiring.** Session bootstrap and the process reviewer run `kg impact`. The per-edit hook is unchanged.
8. **Error grammar.** Operational failures print only `<CODE> <path>:<line> (<type>)`, with types from an allow-list and never message text or source excerpts.
9. **Boundaries.** No producer exists for `governs`, `realized-by` or `demonstrates` edges, so impact never presents an ADR as governing a service. Inference from keywords or names stays out, as in ADR-108 decision 2. [ADR-110](ADR-110-adr-and-demo-links-to-code.md) (Sprint 152) gives `governs` and `demonstrates` their first producers, from hand-written link files; `realized-by` still has none.

### Consequences

- Positive: a contributor can list what a change reaches, with proof, in one command.
- Positive: concept pages carry owners and review dates, and drift shows up as a warning.
- Positive: the ADR menu cannot drift from the records it lists.
- Negative: new ADRs and concept sidecars must be staged before a real-repository check, as in ADR-108.
- Negative: coverage stays incomplete where event names are dynamic; answers say so instead of hiding it.

### Alternatives considered

- **`**Tags**:` lines for grouping** were rejected: ADR-024 already uses `**Tags**:` for other words, and one tag cannot keep curated order.
- **Grouping in `docs/ontology.yaml`** was rejected: the landing generator would need a YAML parser.
- **Headers inside concept Markdown** were rejected: concept pages publish as written, so a header would need a render change.
- **Wiring the per-edit hook** was rejected (D5): it runs on every edit and would cost more than it saves.
- **Inferring impact from names or shared events** was rejected: a co-publisher of an event, or an ADR that mentions a service, is not evidence that a change reaches it (ADR-108 decision 2).

### References

- Design: `docs/superpowers/specs/2026-12-10-sprint-151-knowledge-graph-b-design.md` (decisions D1 to D9, the B1 contract and the acceptance contract).
- Plan: `docs/superpowers/plans/2026-12-10-sprint-151-knowledge-graph-b.md`.
- Commands, exit codes and the sidecar format: [Testing Guide](../guides/testing-guide.md).
- Navigation baseline: `tests/fixtures/sprint-151/adr-nav-baseline.json` (the menu at `ee0840f45d711323b22cb5b6bcf35fb7f4f966fc`).
