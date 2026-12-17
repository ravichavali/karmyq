# ADR-078: Community Connection Reconciliation from `request_communities`
**Nav group**: trust-reputation
**Nav order**: 250

**Date**: 2026-06-15
**Status**: Implemented (Sprint 100, `4c2af914`, v11.9.0)
**Amended**: 2026-12-11 (Sprint 152): status reconciled with the code; evidence in the status line and in `docs/superpowers/research/2026-12-11-adr-accuracy-audit.md`
**Deciders**: Ravi Chavali (maintainer), Claude (Sprint 100)
**Related**: [ADR-068 Community Page Information Architecture (pulse)](ADR-068-community-page-information-architecture.md), [ADR-077 Trust Path Topology](ADR-077-trust-path-platform-topology.md), Sprint 100 audit `docs/bugs/sprint-100-pulse-truth-actionability.md`

## In plain words

We decided how a finished exchange turns into a connection between two neighbors. The community page counts completed exchanges. The "How we're connected" view draws relationships. They should agree, but on the demo site they did not. Two communities each counted 9 exchanges and showed none of them as connections.

The record traces the cause to a small gap. The announcement that a match was complete did not say which community it belonged to. A request can also be posted to several communities, so naming one community on the announcement would be wrong anyway.

The record decides that the communities come from the request itself, at the moment the exchange completes. Each community the request was posted to gets its own connection. A one-time repair script fills the gaps from past exchanges. The record says it is safe to run twice.

What it means for you: each exchange counted on your community page also becomes a connection. It shows between those two neighbors, in every community the request was shared with.

Does it still hold? The record is marked Implemented. We found no later record that changes it. [ADR-077](ADR-077-trust-path-platform-topology.md) is listed beside it as related. Who can see a connection is a separate question. See [ADR-084](ADR-084-context-bound-connection-visibility.md) and [ADR-082](ADR-082-reputation-disclosure-boundary.md).

## For builders

> Trimmed in Sprint 149 for readability. Full earlier text: [ADR-078 at f32086f3](https://github.com/ravichavali/karmyq/blob/f32086f356330aef0b47aa94174efcb13e92f227/docs/adr/ADR-078-community-connection-reconciliation.md)

### Context

The community pulse counts completed exchanges ("N neighbours helped each other this week"), and the
"How we're connected" surface draws relationships from `social_graph.trust_edges`. These two should
agree: an exchange the pulse counts should be visible as a connection between the two neighbours.

They did not agree. On the live demo, two communities whose pulses each counted **9 completed
exchanges** had **0** per-community `social_graph.trust_edges` rows for those exchanges (776 trust
edges existed globally, none for these communities). A handful of `social_graph.connections` rows
were also missing.

Root cause: when a match completes, request-service publishes a `match_completed` event. The
publisher ([`matches.ts`](../../services/request-service/src/routes/matches.ts)) includes
`request_id`, `requester_id`, `responder_id` — but **not** `community_id`. The social-graph
subscriber created a per-community trust edge only inside an `if (payload.community_id)` guard, so
the edge was essentially never created. The exchange was counted, but no connection formed.

A request can also be **cross-posted to several communities** (`requests.request_communities` is a
join table), so even a single `community_id` on the payload would be wrong — it could only ever name
one of them.

### Decision

**The set of communities a completed exchange belongs to is derived from
`requests.request_communities`, at completion time — never from the event payload.**

- The subscriber's match-completed handler calls `reconcileMatchCompletedCommunities({ requestId,
  requesterId, responderId })`, which looks up every `community_id` in `request_communities` for the
  request and upserts a per-community trust edge for each (via the existing `processMatchCompleted`).
- The `social_graph.connections` upsert remains unconditional (the relationship exists regardless of
  community).
- The handler logic is extracted into an exported `handleMatchCompleted(payload)` so the
  reconciliation is integration-testable without Redis/Bull.
- Historical gaps are repaired by an **idempotent backfill script**
  (`scripts/backfill-community-connections.sql`), not a migration: for every completed match, ensure
  the connection + a per-community trust edge for each of the request's communities. The script
  prints BEFORE/AFTER counts and is safe to re-run (`ON CONFLICT DO NOTHING`).
- `social_graph.trust_edges_live` is a **VIEW** — all writes go through the trust-edge service/store,
  never the view.

### Consequences

#### Positive Consequences

- Every counted exchange is reachable: the pulse number and "How we're connected" agree.
- Cross-posted requests correctly form edges in **all** their communities, not just one.
- The fix is at the source (event path + a one-time backfill), not a client-side patch.
- `handleMatchCompleted` is now unit/integration-testable.

#### Negative Consequences

- Each completed match now does one extra `request_communities` lookup plus one trust-edge upsert per
  community (was: at most one, almost always zero). Volume is small (matches are low-frequency).
- The backfill touches every historical completed match once; it is idempotent but should be run with
  before/after counts recorded.

#### Neutral Consequences

- The payload `community_id` field is now ignored for reconciliation. It is left in the
  `MatchCompletedPayload` type as optional/legacy; the publisher need not start sending it.

### Alternatives Considered

#### Alternative 1: Add `community_id` to the `match_completed` payload

- Description: Have request-service include the community on the event.
- Cons: A request can belong to multiple communities, so a single field is wrong; couples the
  publisher to social-graph concerns; does nothing for the historical backlog.
- Rejected: the request's communities are already authoritative in `request_communities`.

#### Alternative 2: Recompute trust edges lazily when "How we're connected" is read

- Description: Derive edges on read instead of on completion.
- Cons: Pushes graph computation into a hot read path; trust edges are also consumed by clustering
  (fission) and path computation, which expect materialized rows.
- Rejected: write-time reconciliation keeps reads cheap and the graph consistent for all consumers.

### Implementation Notes

- Code: `services/social-graph-service/src/events/subscriber.ts` (`handleMatchCompleted`) and
  `services/social-graph-service/src/services/trustEdgeService.ts`
  (`reconcileMatchCompletedCommunities`); the backfill is `scripts/backfill-community-connections.sql`
  (one-time, idempotent, not a migration).
- Tests: `services/social-graph-service/tests/db-wip/sprint-100-connection-reconcile.test.ts` (moved from `tests/tdd/` in Sprint 156).
- Rollback: revert the subscriber/service change; the backfilled rows are valid edges and can stay.

### References

- Sprint 100 audit log: `docs/bugs/sprint-100-pulse-truth-actionability.md`
- `requests.request_communities`, `social_graph.trust_edges`, `social_graph.connections`
