# Architecture Decision Records (ADRs)

This directory contains Architecture Decision Records (ADRs) for the Karmyq project.

## What is an ADR?

An Architecture Decision Record (ADR) captures an important architectural decision made along with its context and consequences.

## Format

Each ADR is plain words first, builders second ([ADR-107](ADR-107-plain-language-decision-records.md);
start from [`template.md`](template.md)). A record is one `# ADR-NNN: Title` heading, the metadata lines
(**Status**: Proposed → Accepted → Implemented | Superseded | Deprecated), then exactly two `##` sections, in this order:

1. **`## In plain words`**: what we decided, why it matters to people, what it means for the reader, and whether it
   still holds. Prose or a short list; no headings, code or tables. Aim for 100 to 250 words (hard cap 300). It never
   says a change is in place unless the Status is Implemented.
2. **`## For builders`**: every technical section nests here at `###` or deeper: Context, Decision (numbered),
   Consequences, Alternatives considered, References, amendments.

**Writing rule** (ADR-107 decision 3): short sentences (flag anything over 25 words), everyday words, define a term at
first use, no unexplained acronym, speak to the reader. `node scripts/readability-check.js` warns; it never blocks.

**Trim rule** (ADR-107 decision 4): converting an older record keeps every decision and its number, every constraint,
amendment and rejected alternative, and the status. It cuts repetition, logs, CI-run lists and SQL that lives in
migrations, and links the full earlier text by commit. A trim never changes a decision. Check one with
`node scripts/adr-trim-audit.js --before <sha> <file>` (advisory). A blocking format gate covers every record.

## Status Lifecycle

| Status | Meaning |
|--------|---------|
| **Proposed** | Under discussion, not yet committed to |
| **Accepted** | Decision made, implementation pending or in progress |
| **Implemented** | Code shipped and deployed |
| **Superseded** | Replaced by a newer ADR |
| **Deprecated** | No longer relevant |

When code implementing an ADR is deployed, update the status from `Accepted` → `Implemented`.

## Index

### Core Architecture
- [ADR-107: Plain-Language Decision Records](ADR-107-plain-language-decision-records.md) — **Implemented** (Sprint 149: PR A v11.122.0 built the gate and converted 12 records; PR B converted the other 92, and the gate covers every ADR)
- [ADR-105: Platform Admin Is a Granted Role, Separate from Community Admin](ADR-105-platform-admin-role.md) — Implemented
- [ADR-103: Listings Trust the Authenticated Caller, "All" Is an Explicit Status, and a Security Fix Must Not Switch On Dormant Simulation](ADR-103-authenticated-listings-and-simulation-containment.md) — Proposed
- [ADR-102: Authorization Re-derives the Role from Live Membership](ADR-102-live-membership-authorization.md) — Implemented (Sprint 147 amendment: invitation generation reads locked live membership, BUG-109)
- [ADR-101: Per-Consumer Event Queues](ADR-101-per-consumer-event-queues.md) — Implemented
- [ADR-100: Skill Visibility and Endorsements](ADR-100-skill-visibility-and-endorsements.md) — Implemented
- [ADR-099: Inventories and Directed Requests](ADR-099-inventories-and-directed-requests.md) — Implemented
- [ADR-003: Multi-Tenant RLS Database Design](ADR-003-multi-tenant-rls.md) — Accepted
- [ADR-004: Microservices Event-Driven Architecture](ADR-004-microservices-event-driven.md) — Accepted
- [ADR-006: Standardized API Response Format](ADR-006-standardized-api-response.md) — Accepted
- [ADR-074: Canonical Error Response Contract](ADR-074-canonical-error-response-contract.md) — **Accepted**
- [ADR-007: Polymorphic Request System ("Everything App")](ADR-007-polymorphic-request-system.md) — Implemented (v9.0.0 - 2026-02-05)
- [ADR-010: JWT-Based Multi-Community Authentication](ADR-010-jwt-multi-community-auth.md) — Accepted
- [ADR-013: Monorepo with Turborepo](ADR-013-monorepo-turborepo.md) — Accepted

### User Experience
- [ADR-001: Natural Language Parsing for Location Input](ADR-001-natural-language-location-parsing.md) — Accepted
- [ADR-002: 3-Tier Geocoding Cache Architecture](ADR-002-geocoding-cache-architecture.md) — Accepted
- [ADR-005: Minimalist Dashboard Design](ADR-005-minimalist-dashboard.md) — Accepted
- [ADR-008: 3-Column Dashboard Layout (V7)](ADR-008-three-column-dashboard.md) — Superseded

### Data & Infrastructure
- [ADR-106: Database-Owned Community Member Count](ADR-106-database-owned-member-count.md) — **Implemented** (Sprint 144, v11.117.0; Sprint 147 amendment: decision 10 staff direct-add retired, BUG-107)
- [ADR-009: Ephemeral Data Design](ADR-009-ephemeral-data.md) — Accepted
- [ADR-011: Reputation Decay System](ADR-011-reputation-decay.md) — Accepted
- [ADR-012: Real-Time Communication Stack (WebSocket + SSE)](ADR-012-realtime-communication.md) — Accepted

### Development & Operations
- [ADR-109: Knowledge Graph Impact and Page Freshness](ADR-109-knowledge-graph-impact-and-page-freshness.md) — **Accepted** (Sprint 151 B: evidence-only impact queries, concept-page review dates, ADR navigation from each record; deployment not verified)
- [ADR-108: Repository Knowledge Graph](ADR-108-repository-knowledge-graph.md) — **Accepted** (Sprint 150 A: evidence-backed inventory and advisory drift checks; deployment not verified)
- [ADR-014: Testing Strategy (Integration + E2E + Unit)](ADR-014-testing-strategy.md) — Accepted
- [ADR-015: Observability Stack (Grafana/Loki/Prometheus)](ADR-015-observability-stack.md) — Implemented
- [ADR-023: Infrastructure Standardization and Environment Management](ADR-023-infrastructure-standardization.md) — Accepted
- [ADR-024: Synthetic User Simulation for Demo Environment](ADR-024-synthetic-user-simulation.md) — **Implemented** (Sprint 117: hybrid deterministic baseline + guarded reset)
- [ADR-027: Docker Image Size Optimization (Deferred Technical Debt)](ADR-027-docker-image-optimization-deferred.md) — Accepted
- [ADR-028: NPM Workspace Docker Build Pattern](ADR-028-npm-workspace-docker-build.md) — Accepted
- [ADR-029: TDD Test Framework](ADR-029-tdd-test-framework.md) — Implemented
- [ADR-104: Agent Process Economy — Mechanical Checks Are Scripts, Judgment Runs Once per PR, and Context and Model Fit the Task](ADR-104-agent-process-economy.md) — Implemented

### Social Architecture
- [ADR-016: Prestige-Based Recognition System](ADR-016-prestige-based-recognition.md) — Accepted (Phase 1 implemented — Sprint 14; Phase 2 planned)
- [ADR-017: Cohort-Based Community Layers](ADR-017-cohort-based-community-layers.md) — Accepted
- [ADR-018: Community Splitting Mechanics](ADR-018-community-splitting-mechanics.md) — Accepted (Phase 1 implemented Sprint 15)
- [ADR-019: Referral Chain Trust System](ADR-019-referral-chain-trust.md) — Implemented (Phase 1 — invitation tracking and trust path integration)
- [ADR-020: Trust-First Design Philosophy](ADR-020-trust-first-design.md) — Accepted
- [ADR-021: Configurable Trust Path Filtering & Adaptive Trust Preferences](ADR-021-trust-path-filtering.md) — Accepted
- [ADR-022: Multi-Tier Feed Architecture (Explore-Exploit Balance)](ADR-022-multi-tier-feed-architecture.md) — Accepted
- [ADR-030: Community Configuration System (Phase 1)](ADR-030-community-configuration-system.md) — Accepted
- [ADR-031: Unified Trust-Scored Feed with Multi-Tier Visibility](ADR-031-unified-trust-scored-feed.md) — Accepted
- [ADR-032: Server-Driven UI / Dynamic Forms](ADR-032-server-driven-ui-dynamic-schemas.md) — Implemented
- [ADR-033: Offer Fulfillment Workflow](ADR-033-offer-fulfillment-workflow.md) — Proposed
- [ADR-034: Multi-Layer Trust Path Computation](ADR-034-multi-layer-trust-computation.md) — Implemented
- [ADR-035: Karma Allocation Strategy and Trust Score Abstraction](ADR-035-karma-allocation-trust-score-strategy.md) — Implemented
- [ADR-036: Private Feedback Model — Trust Without Rating Economies](ADR-036-private-feedback-model.md) — Accepted
- [ADR-037: Multi-Signal Trust Score — Bonding Capital, Bridging Capital, and Community-Configurable Floors](ADR-037-multi-signal-trust-score.md) — **Implemented**
- [ADR-038: Cross-Community Trust — Carry Model with Community-Configurable Decay](ADR-038-cross-community-trust.md) — **Implemented**
- [ADR-039: Trust Score Decay Consistency — Time-Weighted Signals](ADR-039-trust-score-decay-consistency.md) — **Implemented**
- [ADR-040: Community Trust Score — Bonding/Bridging Social Capital at the Community Level](ADR-040-community-trust-score.md) — **Implemented**
- [ADR-041: Two-Layer Mutual Aid + Professional Services](ADR-041-two-layer-mutual-aid-services.md) — Accepted
- [ADR-042: Provider Trust Score](ADR-042-provider-trust-score.md) — Implemented
- [ADR-043: Three-Score Model — Karma, Personal Trust, and Provider Trust](ADR-043-three-score-model.md) — **Implemented**
- [ADR-044: Community Trust Model Questionnaire](ADR-044-community-trust-questionnaire.md) — **Implemented**
- [ADR-045: Network Cohesion Score — Graph Topology Metrics for Community Health](ADR-045-network-cohesion-score.md) — **Implemented**
- [ADR-046: Trust Model Evolution](ADR-046-trust-model-evolution.md) — **Implemented**
- [ADR-047: Community Evolution Engine](ADR-047-community-evolution-engine.md) — **Implemented**
- [ADR-048: Feed Ranking v2 — 7-Signal Formula + Interaction Logging](ADR-048-feed-ranking-v2.md) — **Implemented**
- [ADR-049: Error Visibility — `error_type` Discriminator and `X-Request-Id` Convention](ADR-049-error-visibility.md) — **Implemented**
- [ADR-050: Group Communities as a Distinct Community Type](ADR-050-group-communities.md) — **Implemented**
- [ADR-051: Explore/Exploit Two-Tier Dibs Candidate Selection](ADR-051-explore-exploit-dibs.md) — **Implemented**
- [ADR-052: Security Hardening — OWASP Top 10 Baseline](ADR-052-security-hardening.md) — **Implemented**
- [ADR-053: Feed Design Philosophy](ADR-053-feed-design-philosophy.md) — **Accepted**
- [ADR-054: Trust Graph Architecture](ADR-054-trust-graph-architecture.md) — **Implemented**
- [ADR-055: Trust-Based Governance Architecture](ADR-055-trust-governance-architecture.md) — **Implemented** (Sprint 142 amendment: proportional equal-vote ratification; Sprint 143 amendment: withdraw, decline, 30-day nomination expiry and member rejoin)
- [ADR-056: Intrinsic Trust Decay (Interaction Half-Life)](ADR-056-intrinsic-trust-decay.md) — **Implemented**
- [ADR-057: Community Fission Mechanism](ADR-057-fission-mechanism.md) — **Implemented**
- [ADR-058: Community Fusion Mechanism](ADR-058-fusion-mechanism.md) — **Implemented**
- [ADR-059: Dependency Vulnerability Remediation + Blocking CI Security Gate](ADR-059-dependency-security-gate.md) — **Implemented** (Sprints 123–125: shared registry and renewal cadence; Sprint 128 amendment, deployment pending: reject unavailable audit evidence, remove image-size through SDK remediation, and patch release-time web/XML/YAML findings; Sprint 132 amendments: 7-day node-forge and braces exemptions, and a package the monitor does not watch may be exempted for at most 7 days, see BUG-058; Sprint 134: node-forge fixed upstream, exemption removed, registry empty; Sprint 146: deepmerge advisory withdrawn, #178 re-check closed; `@expo/cli` zod pin now inert, kept; no override or registry change; Sprint 147: cross-spawn critical and engine.io/ws/minimatch highs fixed in place, including three upstream repository advisories not yet in the global database; four override values move, one extraneous `ws` lock node removed; then glob/terser/node-forge residuals, glob floor bounded to `^14.0.6`, audit at 0 findings)
- [ADR-060: Code Scanning Remediation + Blocking CI Code-Scanning Gate](ADR-060-code-scanning-gate.md) — **Implemented**
- [ADR-061: Supply-Chain & Secrets Hardening](ADR-061-supply-chain-and-secrets-hardening.md) — **Implemented**
- [ADR-062: Community Identity & Idempotent Creation](ADR-062-community-identity-idempotent-creation.md) — **Implemented**
- [ADR-063: Canonical Decayed Trust Metric & Unified Graph Visualization](ADR-063-canonical-trust-metric-and-unified-graph.md) — **Implemented**
- [ADR-064: Authorize Mutations from Authenticated Identity, Not Client-Supplied IDs](ADR-064-authorize-from-authenticated-identity.md) — **Implemented**
- [ADR-065: Karmyq.org and Karmyq.com Domain Roles](ADR-065-karmyq-org-and-com-domain-roles.md) — **Implemented**
- [ADR-066: Unified Feed Model](ADR-066-unified-feed-model.md) — **Implemented**
- [ADR-067: request_type vs payload_type Vocabulary](ADR-067-request-type-payload-vocabulary.md) — **Implemented**
- [ADR-068: Community Page Information Architecture (warm four-tab model)](ADR-068-community-page-information-architecture.md) — **Implemented**
- [ADR-069: Data Retention and Forgetting (content anonymization policy)](ADR-069-data-retention-and-forgetting.md) — **Implemented**
- [ADR-070: Visible Decay Model (decay tiers + re-warming nudge)](ADR-070-visible-decay-model.md) — **Implemented**
- [ADR-071: Service Consolidation — Fold Feed Service Into Request Service (11→10 services)](ADR-071-service-consolidation-feed-service.md) — **Implemented**
- [ADR-072: Dibs Scope — the Neighbor/Provider First-Ask Seam](ADR-072-dibs-scope.md) — **Implemented**
- [ADR-073: Provider↔Community Link-Up](ADR-073-provider-community-linkup.md) — **Accepted**
- [ADR-075: karmyq.org Multi-Route Relaunch (five static public routes)](ADR-075-karmyq-org-multi-route-relaunch.md) — **Accepted**
- [ADR-076: Founding-Circle Backend Intake (public persist-only landing submissions)](ADR-076-founding-circle-intake.md) — **Accepted**
- [ADR-077: Trust Path Topology is Platform-Wide; Strength is Community-Scoped](ADR-077-trust-path-platform-topology.md) — **Implemented**
- [ADR-078: Community Connection Reconciliation from `request_communities`](ADR-078-community-connection-reconciliation.md) — **Accepted**
- [ADR-079: Karmyq Visual Design System v2 (finish the warm system + harden it into tokens)](ADR-079-visual-design-system-v2.md) — **Implemented**
- [ADR-080: Retain Geocoding Cache as External API Policy Boundary](ADR-080-geocoding-cache-policy-boundary.md) — **Implemented**
- [ADR-081: Belonging Graph System — One Engine, One Language, One Explorer](ADR-081-belonging-graph-system.md) — **Implemented**
- [ADR-082: Reputation Disclosure Boundary](ADR-082-reputation-disclosure-boundary.md) — **Implemented** (amended Sprint 129: a denied community-trust aggregate is `200 { data: null }`, identical across causes)
- [ADR-083: Contextual Belonging Graph Rendering (Earned Structure)](ADR-083-contextual-belonging-graph-rendering.md) — **Accepted**
- [ADR-084: Context-Bound Connection Visibility](ADR-084-context-bound-connection-visibility.md) — **Accepted** (amended Sprint 117: curated historical floor + API verification; amended Sprint 129: opacity binds the response, not the log)
- [ADR-085: Invited Arrival & the Edge Lifecycle](ADR-085-invited-arrival-and-edge-lifecycle.md) — **Implemented**
- [ADR-086: Scale Answers — One Question per Zoom Level](ADR-086-scale-answers-one-question-per-zoom-level.md) — **Implemented**
- [ADR-087: One Seed Path — init.sql Regeneration](ADR-087-one-seed-path-init-sql-regeneration.md) — **Implemented**
- [ADR-088: Test-Tier Truthfulness](ADR-088-test-tier-truthfulness.md) — **Implemented**
- [ADR-089: ts-jest Cannot Read `exports` Maps — `typesVersions` Is the Contract](ADR-089-ts-jest-subpath-type-resolution.md) — **Implemented**
- [ADR-090: The Container Runtime Floor Is Node 24, and It Is Enforced](ADR-090-container-runtime-floor.md) — **Implemented**
- [ADR-091: Verification Before Assertion — the Sprint 122 review-loop retrospective](ADR-091-verification-before-assertion.md) — **Implemented**
- [ADR-092: AGPL-3.0-or-later, and the Manifesto Audit That Produced It](ADR-092-agpl-licensing-and-manifesto-audit.md) — **Implemented**
- [ADR-093: The `federation` Schema Is Reserved, Not Live](ADR-093-federation-schema-reserved.md) — **Implemented**
- [ADR-094: Generalized Exemption Registries](ADR-094-generalized-exemption-registries.md) — **Implemented**
- [ADR-095: Authenticated Provider Directory and Reach-Gated Standing](ADR-095-authenticated-provider-directory-and-reach-gated-standing.md) — **Accepted**
- [ADR-096: Canonical Completed-Match Standing Projection](ADR-096-canonical-completed-match-standing-projection.md) — **Accepted**
- [ADR-097: Ecosystem Knowledge Registry](ADR-097-ecosystem-knowledge-registry.md) — **Implemented**
- [ADR-098: Trusted Proxy Hop and Rate Limit Key Derivation](ADR-098-trusted-proxy-and-rate-limit-keys.md) — **Proposed**

## Creating a New ADR

1. Copy `template.md` to a new file: `ADR-XXX-short-title.md`
2. Fill in all sections; the `## In plain words` section comes first (see Format)
3. Set status to `Proposed` or `Accepted`
4. **Update this README index** (add entry under the right category with status)
5. Submit for review
6. When code implementing the ADR is deployed, update status to `Implemented`

## References

- [ADR GitHub Organization](https://adr.github.io/)
- [Documenting Architecture Decisions](https://cognitect.com/blog/2011/11/15/documenting-architecture-decisions)
