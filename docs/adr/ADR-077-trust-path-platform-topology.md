# ADR-077: Trust Path Topology is Platform-Wide; Strength is Community-Scoped
**Nav group**: trust-reputation
**Nav order**: 240

**Status**: Implemented
**Date**: 2026-06-14
**Sprint**: 98 (Trust Truth Audit)
**Amended**: 2026-12-12 (Sprint 153): path routes moved to internal-only routes under [ADR-111](ADR-111-member-data-disclosure.md); not yet deployed

## In plain words

We decided that a chain of people who have helped each other counts wherever the help happened. Say you and a neighbor are linked through two friends. When the record was written, that link was built from completed exchanges across the whole platform, not from one community. We could not do it any other way. A request can belong to several communities at once, so a finished exchange cannot be pinned to just one.

What can differ by community is the score and karma. The record says those two numbers are measured in one community's context, and every answer states whether it used one community or the whole platform. Screens label paths the same way. A missing community setting now falls back to the whole platform, and a garbled one gets a clear error instead of a crash.

What it means for you: a connection you earned in one community shows up wherever someone looks at the path between you. It stops counting once it fades away and is cleaned up, or either of you leaves that community. Another community's connection, or another chain of people, can still link you. Whether you can see a request is a separate decision, and a path never opens a request you could not otherwise see.

Does it still hold? Yes, with two changes. The record is marked Implemented. [ADR-082](ADR-082-reputation-disclosure-boundary.md), later, made exact reputation numbers visible only to their owner. So the score and karma here are no longer shown for other people. [ADR-085](ADR-085-invited-arrival-and-edge-lifecycle.md) builds paths from current connections between active members, not from every completed exchange. So a past exchange alone no longer guarantees a path. Paths still cross the whole platform. [ADR-084](ADR-084-context-bound-connection-visibility.md), marked Implemented, also keeps paths platform-wide. [ADR-111](ADR-111-member-data-disclosure.md) (Sprint 153) limits who may see a path, not how it is built.

## For builders

> Trimmed in Sprint 149 for readability. Full earlier text: [ADR-077 at f32086f3](https://github.com/ravichavali/karmyq/blob/f32086f356330aef0b47aa94174efcb13e92f227/docs/adr/ADR-077-trust-path-platform-topology.md)

### Context

Karmyq shows relationship "trust paths" on many surfaces (feed request cards, provider
pages, trust cards, dibs prompts). The Sprint 98 trust-truth audit asked a question the code
had never answered explicitly: **is a trust path community-scoped or platform-wide?**

Two facts forced the answer:

1. **The exchange graph cannot be cleanly community-scoped.** `computeShortestPath` builds its
   adjacency from completed `requests.matches`. But `requests.help_requests` has **no
   `community_id`** column — a request maps to communities many-to-many through
   `requests.request_communities`. So a completed match cannot be attributed to a single
   community without an arbitrary choice.

2. **A bug forced a decision.** `/paths/:targetUserId` and `/paths/batch` fell back to the
   literal string `'platform'` when no community context was supplied, then compared it to
   `auth.social_distances.community_id` (a `UUID` column). For a user with **no communities**
   (no `currentCommunityId` in the JWT) and no `X-Community-ID` header, this threw
   `invalid input syntax for type uuid: "platform"` → HTTP 500 before any path semantics ran.

### Decision

**Trust-path topology is platform-wide. Trust strength (score) and karma are community-scoped.**

- The exchange path graph (who is connected to whom via completed exchanges) is computed
  **platform-wide**. Trust earned from a real completed exchange is real regardless of which
  community it happened in, and the schema cannot attribute it to one community anyway.
- The `communityId` parameter scopes only the **path trust score** (community `trust_edges`
  weights) and intermediate-node **karma** (per-community `reputation.karma_records`), plus the
  **cache key** (`auth.social_distances`).
- Community context resolves via a single shared resolver
  (`social-graph-service/src/services/communityContext.ts`):
  `X-Community-ID` header → JWT `currentCommunityId` → **platform sentinel** (a fixed all-zeros
  UUID, `PLATFORM_COMMUNITY_ID`). The literal string `'platform'` is never sent to a UUID column.
  A present-but-malformed `X-Community-ID` is a `400` validation error, not a `500`.
- Every path/trust-card/batch response carries an explicit `scope` field: `'community'` when a
  real community UUID was supplied, `'platform'` otherwise. The frontend labels paths
  accordingly and passes the visible surface's community where one exists.
- Sprint 116's request-scoped relationship lens also computes its disclosed shortest path over this
  platform-wide completed-help topology. Request visibility remains a separate request-service
  authorization decision; a platform-wide path never makes an otherwise unreachable request visible.
- **Sprint 153 amendment (ADR-111):** the path, batch and trust-card routes are now internal
  (`/internal/paths`, `/internal/trust-card`). request-service places the viewer in a context first and
  sends `x-viewer-id` and, where it chose one, `x-community-id`. No member token reaches these routes,
  so the JWT `currentCommunityId` step of the resolver no longer applies to them; with no header the
  scope is the platform sentinel. Topology and the `scope` field are unchanged.

### Consequences

- No path request can 500 from a missing/garbage community context.
- The same (A, B) pair yields the same exchange topology under any community context; only the
  score/karma differ. This is intentional and now documented, not accidental.
- Community-scoped graph **membership** is a separate concern (ADR-unchanged, Sprint 98 fix):
  ego/aggregate graphs filter neighbors through active `communities.members`; trust paths do not
  claim community membership of intermediate nodes.
- The reciprocal lens may label active community affiliations around either participant, but it does
  not reinterpret the platform path as belonging to one community or use community labels as edges.

### Alternatives considered

- **Community-scoped exchange topology** (the spec's "preferred"): rejected — impossible without
  a schema change (matches are many-to-many with communities), and it would erase legitimate
  cross-community trust.
- **Keep platform-wide but unlabeled**: rejected — surfaces could imply a community-local path.
  The `scope` field makes the meaning explicit.
