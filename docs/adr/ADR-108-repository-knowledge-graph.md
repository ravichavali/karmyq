# ADR-108: Repository Knowledge Graph
**Nav group**: infrastructure
**Nav order**: 10

**Status**: Implemented (Sprint 150, #350 `ee0840f`, v11.124.0, deployed 2026-12-11, CI/CD 48679812325)
**Amended**: 2026-12-11 (Sprint 152): status reconciled with the code; evidence in the status line and in `docs/superpowers/research/2026-12-11-adr-accuracy-audit.md`
**Amended**: 2026-12-14 (Sprint 154): decisions 5 and 8 and the rejected blocking alternative record one narrow exception. `kg check` now blocks on an ADR header whose status is missing or not a lifecycle status
**Date**: 2026-12-09
**Sprint**: 150 (Knowledge graph A)
**Deciders**: Maintainer (scope and sequence); Codex (planning and adversarial review); Kimi (implementation)
**Related**: [ADR-097](ADR-097-ecosystem-knowledge-registry.md), [ADR-101](ADR-101-per-consumer-event-queues.md), [ADR-104](ADR-104-agent-process-economy.md)

## In plain words

We decided to build a map of facts already written in the repository. It connects services, events, decisions, known problems, lessons, public pages and demonstration stories. Every connection points to the file and line that supports it.

This matters because separate documents can disagree while both look current. The map gives you one way to find those differences. It does not decide which historical claim is true or whether something was deployed.

You can build the map locally or run its checks. A missing method, broken reference or differing status produces a warning. A broken required input stops the check. A successful warning run does not write a file. Existing tests still decide whether a change can ship.

This first part does not answer impact questions, invent links between ideas, check the live demonstration or turn most warnings into blocking failures. Those are separate later decisions. One narrow exception came later. The check now stops when an ADR header has no status or an unrecognised one. Every status reading depends on it.

The decision is current and marked Implemented. It was deployed in Sprint 150. Later work may extend the map without changing its evidence rule.

## For builders

### Context

The registry, source code, ADR headers, ADR index, gotchas, bug log, migrations and public documentation describe overlapping facts. They can drift without a failing test. Sprint A needs a deterministic inventory that distinguishes explicit evidence from unresolved references and incomplete extraction.

The tool must be safe for a public repository. It cannot execute repository application code, run gotcha commands, contact infrastructure or treat generated documentation as more authoritative than its source. No dependency or database change is in scope.

### Decision

1. **Typed, deterministic artifact.** `docs/ontology.yaml` defines format version 1, node and edge types, allowed endpoints and controlled vocabularies. `npm run kg -- build` writes only ignored `docs/generated/knowledge-graph/graph.json`. Nodes, edges, evidence, diagnostics and coverage have stable sort orders and identities. Graph bytes contain no timestamps, absolute paths or commit-specific fields.
2. **Evidence before inference.** Every node and edge carries repository-relative file and positive line evidence. Unknown references produce warnings rather than placeholder nodes or dangling edges. Bare endpoint paths retain method `null` and an `UNKNOWN` identity. Static migrations declare schemas; they do not prove deployment or SQL role ownership. Demo-story keys and descriptions do not prove demo execution.
3. **Indexed, static sources.** Indexed files govern graph facts. One tracked-file helper supplies NUL-delimited paths, and one ADR selector serves the generator and graph. Readers enforce root containment and reject unsafe links. YAML tags, parse warnings and malformed required inputs fail without exposing source excerpts. The demo manifest is parsed as syntax, never imported. Gotcha declarative checks remain inert data.
4. **Shared event facts.** `tests/knowledge-graph/events.js` is the only event scanner. The Sprint 133 regression gate retains its blocking registry and routing comparisons. The graph projects those same observations without another event-registry comparison. Known event transports and census-verified internal work queues remain distinct. Dynamic or unclassified extraction stays visible.
5. **Advisory graph checks.** `npm run kg -- check` computes the graph without writing it. Semantic drift prints counts, coverage and named warnings, then exits 0. Sprint 154 adds one exception: on `check` only, an ADR file whose header has no status (`ADR_STATUS_HEADER_MISSING`) or a status outside the five lifecycle labels (`ADR_STATUS_UNKNOWN`) is named on stderr, after the usual summary and warnings, as `Knowledge graph check failed: <CODE> <path>:<line>` and the command exits 1. Disagreement between a header and the ADR index stays a warning. Invalid arguments exit 2. Failed source inventory, malformed required input or an unsafe read exits 1 without a success banner or artifact. A separate exception is an input read only by ADR-110's symbol scan: a product file that is not an event source, or resolution config, that cannot be read or parsed leaves a coverage note instead ([ADR-110](ADR-110-adr-and-demo-links-to-code.md) decision 3). GitHub annotations escape data and properties. Final pre-commit verification and backend CI invoke the real check without suppressing errors.
6. **Honest coverage.** Every source family reports files, records and completeness. Disk-only and index-only ADRs warn explicitly. Generated public JSON is a secondary observation, so absent or stale output warns without triggering generation. Reserved semantic links remain unused unless a source explicitly declares them. Query commands and semantic inference are not part of A.
7. **Bounded reconciliation.** The dormant `karma_awarded` notification route and handler are retired with their registry subscription; template and type support remain. `match_accepted` stays intentionally unconsumed. Simulation names its six source-verified service dependencies and PostgreSQL infrastructure. Five safe ADR index statuses are corrected. ADR-032 remains unchanged and visibly mismatched pending an evidence-backed decision.
8. **Later boundaries.** B owns impact queries, bootstrap integration, explicit public semantic declarations and ADR tag grouping. C owns curated demo-to-concept links, generated context sections, shared metric definitions and any proposal to promote advisory checks; Sprint 154 promoted exactly the two header diagnostics above and no other. Neither is implemented by this record. B's impact queries, bootstrap wiring, page declarations and ADR navigation are recorded in [ADR-109](ADR-109-knowledge-graph-impact-and-page-freshness.md). C's curated demo links and the links from decisions to code are recorded in [ADR-110](ADR-110-adr-and-demo-links-to-code.md).

### Consequences

- Positive: contributors can inspect evidence-backed relationships and named drift without live infrastructure.
- Positive: deterministic fixtures can test extraction, hostile inputs, output stability and all exit classes.
- Positive: one event scanner and one ADR selector remove competing inventories.
- Negative: the tool needs installed development dependencies and a Git index; newly authored inputs must be staged before a real-repository check.
- Negative: warnings expose work but do not settle history, repair documentation or prove deployment.
- Negative: static extraction is incomplete where dynamic event names or missing source families remain, so coverage must accompany every result.

### Alternatives considered

- **Root script importing hoisted parsers.** Rejected because every workspace must declare what it imports. Root registers its declared `tsx` loader; the existing tests workspace owns the declared TypeScript and YAML parsers.
- **Independent graph event scanner.** Rejected because it would disagree with the Sprint 133 blocking gate. Both consumers use the shared scanner.
- **A handwritten parser or a graph database.** Rejected as unnecessary language and infrastructure complexity for this bounded inventory.
- **Blocking all semantic drift now.** Rejected because known historical discrepancies need evidence-backed amendments. Operational failures remain blocking; the existing Sprint 133 comparison remains blocking. Sprint 154 later accepted one narrow exception: a header status that cannot be read is not a historical discrepancy but a broken input, and the public status badges depend on it.
- **Inferring missing relationships.** Rejected because names, templates, migrations and keywords do not prove runtime behavior, deployment or semantics.

### References

- Approved design: `docs/superpowers/specs/2026-12-08-sprint-150-knowledge-graph-a-design.md`.
- Execution plan and acceptance ledger: `docs/superpowers/plans/2026-12-08-sprint-150-knowledge-graph-a.md`.
- Ontology: `docs/ontology.yaml`; launcher: `scripts/kg-build.js`; implementation: `tests/knowledge-graph/`.
- Contributor commands: `docs/guides/testing-guide.md`; public explanation: `docs/concepts/how-karmyq-learns.md`.
- Deployment is not verified by this branch. This record remains Accepted until that separate shipping step is verified.
