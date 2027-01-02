# Social Graph Service Context

> **Quick Start**: `cd services/social-graph-service && npm run dev`
> **Port**: 3010 | **Health**: http://localhost:3010/health

## Purpose

Manages invitation tracking, social graph computation, and trust path visualization. Enables users to see how they're connected through invitation chains and prioritize help requests from their extended network.

**Sprint 164 PR A (ADR-115).** Tokens are checked against their live account, and a consumed job is logged by its id, never its
payload.

## Core Principles

**"Trust flows through relationships"** - The service makes social connections visible and uses invitation paths as a primary trust signal for feed ranking and request matching.

## Database Schema

### Sprint 148 generator migration (deployed v11.121.0)

`20261202-invitation-code-hardening.sql` keeps the positional generator API but uses `MEMBER` when
ASCII name stripping is empty, and a full uppercase 32-hex random UUID-v4 suffix. The CHECK accepts
issued four-character alphanumeric suffixes and new 32-hex suffixes; issued rows are never rewritten.
One DO block drops/recreates the function safely across stale parameter names and checks routine,
owner/default ACL (before and after creation), and the unique code CHECK in live catalogs. Unknown
drift aborts atomically with fixed `S148_INVITATION_GUARD` diagnostics; custom ownership is not restored
silently. Application INSERT collision arbitration remains three attempts. Real SQL/rollback cases
are in root `tests/integration/sprint-148-invitation-codes.integration.test.ts`; regeneration is via
the existing Actions artifact workflow. The v11.121.0 deploy applied it on the demo on 2026-12-03.

### Sprint 148 lookup and refusal boundary (deployed v11.121.0)

Preview and acceptance trim surrounding Unicode whitespace, preserving case and interior text. Empty/
non-string input is 400 `VALIDATION_ERROR` before SQL; a direct operation uses internal
`INVITATION_INPUT_INVALID`, distinct from self-invitation. Public preview returns identity only for
an unused code with an active community and an active inviter membership (NULL role allowed). Preview
does not check capacity or caller-specific state and does not reserve admission.

Missing/used/self/bound-to-another codes, missing/inactive community and missing/inactive inviter
all serialize as 400 `INVITATION_UNAVAILABLE`: "This invitation cannot be used. Ask the person who
invited you for a new link." Internal reasons and transaction/rollback ordering remain intact; the
route logs fixed internal reason/code without the bearer value. Capacity/restoration/conflict/retry
errors remain actionable. The standard response helpers append timestamp metadata.

Residual disclosure: successful preview is a validity oracle, preserved legacy codes retain their
short suffix search space, and the shared request logger still logs the **full preview code in
req.path**, despite removing the explicit success field. Shared/proxy request-log redaction is
deferred; service logs are not claimed redacted. The old service integration `invitations.test.ts`
is a known-stale pre-transaction harness with wrong relative imports/non-UUID callers; it is not CI
coverage. Blocking Sprint 145/148 regression and root DB tests own current proof.

Dedicated acceptance quotas are 30 attempts/IP and 10 attempts/verified user per 15 minutes, counting
successes and failures. The POST-only IP limiter is before auth; the user limiter is before acceptance
body validation after auth. Anonymous attempts consume IP quota, invalid bodies consume both applicable
quotas, and blocked calls never reach SQL. Stores are separate process-local MemoryStores and reset on
restart; existing disable/multiplier environment controls remain. RATE_LIMIT_MULTIPLIER defaults to 1
even in test mode. Public preview remains 10/IP/15 minutes, the tighter shared-network signup cap;
the existing global/standard limits also remain. A 429 carries RATE_LIMIT_EXCEEDED and Retry-After.

### Tables Owned by This Service

```sql
-- Invitation tracking
auth.user_invitations
auth.inviter_stats

-- Precomputed paths (cache)
auth.social_distances

-- User table extensions
auth.users.invited_by
auth.users.invitation_accepted_at
auth.users.show_connection_path
auth.users.show_who_invited_me
auth.users.show_who_i_invited

-- Sprint 65: Trust graph (weighted, community-scoped edges)
social_graph.trust_edges (
  id, user_id_a, user_id_b,         -- normalized: user_id_a < user_id_b
  community_id,                      -- community scope
  match_completed_count,             -- per-type interaction counts
  endorsement_count,
  karma_given_count,
  event_count,
  raw_weight,                        -- peak weight (never decayed; grows with interactions)
  stability,                         -- Sprint 68: multiplier for effective fade time (starts 1.0, grows 20%/interaction)
  last_interaction_at,               -- used for Ebbinghaus decay computation
  created_at, updated_at
)

-- Sprint 68: Live view — computes current_weight via Ebbinghaus decay at query time
-- Formula: raw_weight × e^(-days_since_interaction / (stability × bond_fade_time))
-- NEVER INSERT or UPDATE this view — it is read-only.
social_graph.trust_edges_live (
  ... all trust_edges columns ...,
  current_weight                     -- computed column: effective weight right now
)

-- Sprint 68: Per-community decay tuning
social_graph.trust_decay_config (
  id, community_id,                  -- NULL community_id = global default
  base_half_life_days,               -- default: 30 days
  stability_growth_rate,             -- default: 0.20 (20% per interaction)
  disappearance_threshold,           -- default: 0.5 (edge swept when current_weight falls below)
  created_at, updated_at
)

social_graph.interaction_weights (
  id, community_id,                  -- NULL community_id = platform default
  interaction_type,                  -- match_completed | endorsement | karma_given | event
  weight                             -- platform defaults: 10, 5, 3, 2
)

social_graph.community_trust_edges (
  id, community_id_a, community_id_b,  -- normalized pair
  cross_interaction_count,
  weight,
  last_interaction_at
)
```

See [migration 009_social_graph.sql](../../infrastructure/postgres/migrations/009_social_graph.sql) and [migration 20260525-trust-graph-foundation.sql](../../infrastructure/postgres/migrations/20260525-trust-graph-foundation.sql) for complete schema.

### Tables Read by This Service

- `auth.users` - User information for path display
- `communities.members` - Community membership for RLS
- `reputation.karma_records` - Karma scores for trust path calculation
- `requests.matches` + `requests.help_requests` - completed-help topology for reciprocal relationship
  context (Sprint 116; platform-wide under ADR-077)
- `auth.skill_endorsements` + `requests.matches` + `requests.request_communities` - Sprint 133 PR B
  endorsement reconcile (active vouches and the community of each vouch's qualifying match)

Sprint 116 adds no table, column, view, or migration. `relationshipContextDb.ts` reads the existing
completed-match, active-membership, trust-edge-live, and decay-config sources above.

## Architecture

### Invitation Flow

```
1. User generates invitation code
   ↓
2. Code shared via link/email/SMS/QR
   ↓
3. New user accepts code during signup
   ↓
4. Invitation recorded in graph
   ↓
5. Paths recomputed (lazy, on-demand)
```

### Path Computation Strategy

```
Cache Hit (< 7 days old):
  - Return from auth.social_distances
  - ~50ms response time

Cache Miss:
  - Run BFS algorithm
  - Max depth: 3 degrees
  - Cache result for 7 days
  - ~500ms response time (first time)
```

## API Endpoints

### POST /internal/relationship-context

Service-to-service only. Request-service supplies two participant UUIDs that it derived from an
authorized request, match, or provider offer. Requires `X-Internal-Secret`, fails closed with 503 when
`INTERNAL_SECRET` is not configured, and is mounted before member JWT auth. Returns the strict
provider-free `RelationshipContextProjection` (identity, platform path, bounded one-hop networks,
qualitative links, factual summary). It never accepts request/provider metadata or arbitrary public
member lookup. All deployed Nginx variants return 404 for the corresponding public
`/api/social[-graph]/internal/` prefix; only direct service-network traffic can reach the secret check.

### POST /invitations/generate

Generate an invitation code for a community the caller is an active member of right now.

**Request** (authenticated):
```json
{
  // No body required - uses current user from JWT
}
```

**Response**:
```json
{
  "success": true,
  "data": {
    "code": "KARMYQ-MIKE-2026-00000000000040008000000000000001",
    "url": "http://localhost:3000/invite/KARMYQ-MIKE-2026-00000000000040008000000000000001",
    "created_at": "2025-12-27T10:30:00Z",
    "expires_at": null
  }
}
```

**Implementation**: route `src/routes/invitations.ts` → `src/services/invitationGeneration.ts` (Sprint 147, BUG-109).

**Contract (Sprint 147)**:
- **Caller**: a UUID JWT `userId`, else 401 `UNAUTHORIZED` before any other check.
- **Community**: the explicit `X-Community-ID` header when present and non-empty, else the JWT `currentCommunityId`
  hint. An absent or exactly empty header uses a valid hint. A non-empty header that is not a UUID (including
  duplicate headers, which arrive comma-joined) is 400 `VALIDATION_ERROR` even with a valid hint. No usable context is
  400. There is no platform fallback. UUIDs are canonicalized (lower case).
- **Authority** (ADR-102): one transaction on one checked-out client share-locks the caller's **active** member row
  in that community, then reads `getLiveRole(communityId, userId, client)` on that client. An absent lock result is
  always 403 `FORBIDDEN`. JWT claims, the hint and memberships in other communities never authorize. Any active
  role, `NULL` included, may generate in public and private communities. A deleted or nonexistent caller has no row
  to lock, so it is 403, never a missing-user 404.
- **Write**: name → `auth.generate_invitation_code(name, year)` → `INSERT ... ON CONFLICT (invitation_code) DO
  NOTHING RETURNING`. A collision generates and inserts again on the same client, at most **3 attempts**, then 503
  `ADMISSION_RETRY`. A colliding code is never reused or changed. Only a newly inserted code adds exactly one
  `total_invitations_sent`, then COMMIT.
- **Lock order**: caller member row (FOR SHARE) → new invitation row → caller's stats row. The community row is
  never locked.
- **Response**: 200 `{code, url, created_at, expires_at: null}` only after COMMIT. A full community still generates:
  no place is reserved, and acceptance checks capacity.
- **Errors**: 40P01/40001 → 503 `ADMISSION_RETRY`. Anything unexpected → opaque 500 `INTERNAL_ERROR`, with the cause
  logged with route, caller and community. Every refusal rolls back both writes. A client whose ROLLBACK fails is
  destroyed.
- **Logging**: success is logged after commit without the bearer code.
- **Tests**: `tests/regression/sprint-147-invitation-generation.test.ts` (fake DB, 47 cases) and root
  `tests/integration/sprint-147-admission-consent.integration.test.ts` (real DB, CI).

---

### POST /invitations/accept

Accept an invitation code for the verified caller (Sprint 145, BUG-106; approved D1–D3).

**Request** (authenticated): `{ "invitation_code": "KARMYQ-MIKE-2024-A7B3" }`. A caller id that is not a UUID is 401
`UNAUTHORIZED`; a code that is not a non-empty string is 400 `VALIDATION_ERROR` before any SQL. The code is looked up
after trimming surrounding whitespace only; case and interior characters are unchanged.

**Response** (actual admission): `{ inviter_id, community_id, accepted_at }`, where `accepted_at` is the stored
acceptance timestamp. **D1, already-active invitee**: `{ inviter_id, community_id, accepted_at: null,
already_member: true }` and nothing is written. The code stays unconsumed, and attribution, statistics, membership and
count are untouched.

**Implementation**: [src/routes/invitations.ts](src/routes/invitations.ts) (validation and envelope) and
[src/services/invitationAcceptance.ts](src/services/invitationAcceptance.ts) (the transaction).

**One transaction on one checked-out client.** The following are internal classifications, retained in
operator diagnostics. At the HTTP boundary missing/used/self/other-invitee, missing/inactive community
and inactive inviter all become 400 `INVITATION_UNAVAILABLE`, with the identical generic copy above.
Blank/non-string input remains public 400 `VALIDATION_ERROR` (direct operation `INVITATION_INPUT_INVALID`).
Capacity/restoration/conflict/transient outcomes remain distinct. In order:
1. Lock the invitation `FOR UPDATE`. Missing → 404 `NOT_FOUND`. Already used, even by this caller → 400
   `INVITATION_ALREADY_USED` ("This invitation code has already been used"). The caller's own code → 400
   `VALIDATION_ERROR`, checked in code before D1, with the `no_self_invitation` CHECK as a backstop. Bound to another
   invitee → 403 `FORBIDDEN`. NULL or missing community → 404. Inactive community → 400 `COMMUNITY_INACTIVE`. All UUID
   comparisons are canonical (lower case).
2. Lock the inviter's member row `FOR SHARE` and the invitee's `FOR UPDATE`, in ascending user id, the same order
   as staff and governance writes. Then read the inviter's authority with `getLiveRole(community, inviter, client)`.
   No active inviter row in the stored community → 403 `FORBIDDEN`; JWT claims and other communities' rows never
   count. The share lock must find the row. If it finds none, the answer is 403, even when a membership commits
   before the live-role read: that row was never locked, so a removal could commit first. **D3:** any active member may admit someone to a private community without staff approval. Shared inviter
   locks let concurrent acceptances through one inviter proceed together, and a staff removal of that inviter waits.
3. Classify the locked invitee row. Before an admitting write, lock the community `FOR NO KEY UPDATE` and check that it
   is active, so that its status and cap hold until commit (Sprint 163). Missing → insert an active member (`ON CONFLICT
   DO NOTHING RETURNING`; a lost race rolls back and starts again from the invitation row, three tries in all, then 503
   `ADMISSION_RETRY`). `left` or
   `pending` (**D2**) → a conditional update to an active ordinary member, which resets role, join time and request
   message. `active` → D1. `inactive`, NULL or any other status → 409 `MEMBERSHIP_RESTORE_REQUIRES_STAFF`.
4. After an admitting write, the ADR-106 trigger has moved the community's count. Status and
   `current_members > max_members` are re-read on this client (400 `COMMUNITY_INACTIVE` / 400 `COMMUNITY_FULL`).
   Member rows are locked before the community, never after it. An invitation needs no staff approval, whatever the
   community's join rule, but the cap holds for it.
5. Consume the invitation. `update_inviter_stats_on_acceptance()` fires in this transaction, and the application
   never writes stats. Then write `users.invited_by` / `invitation_accepted_at`. A repeat admission through the same
   inviter in the same community hits the `(inviter_id, invitee_id, community_id)` unique → 409
   `INVITATION_CONFLICT`: "You previously joined this community through this inviter. Ask a different member for an
   invitation. If the community is public, rejoin from its community page." Everything rolls back and history is
   kept.
6. COMMIT, release, then log. Deadlock or serialization (40P01/40001) → 503 `ADMISSION_RETRY`, with no automatic
   retry of those. If ROLLBACK fails, the client is destroyed. Any other failure → opaque 500 `INTERNAL_ERROR`, logged with
   its route.

Every refusal persists nothing. D2's known cost: a member's invitation can admit someone whose join request staff are
still reviewing, which leaves the earlier `join_request` notification stale. Notification-service is unchanged.
Since Sprint 147 (BUG-109), generation also requires the caller's locked live membership (contract under `POST
/invitations/generate`). A code can outlive its inviter's membership, so this acceptance-time inviter check still
decides. Real-DB proof: `tests/integration/sprint-145-admission-integrity.integration.test.ts`.

---

### GET /invitations

Get invitation history for current user.

**Response**:
```json
{
  "success": true,
  "data": {
    "sent": [
      {
        "id": "uuid-789",
        "invitation_code": "KARMYQ-MIKE-2024-A7B3",
        "invited_at": "2025-12-20T00:00:00Z",
        "accepted_at": "2025-12-21T00:00:00Z",
        "invitee": {
          "id": "uuid-abc",
          "name": "Sarah Rodriguez",
          "karma": 92
        }
      }
    ],
    "received": {
      "id": "uuid-def",
      "invitation_code": "KARMYQ-JOHN-2024-X1Y2",
      "invited_at": "2025-11-15T00:00:00Z",
      "accepted_at": "2025-11-15T00:00:00Z",
      "inviter": {
        "id": "uuid-ghi",
        "name": "Mike Chen"
      }
    }
  }
}
```

**Implementation**: [src/routes/invitations.ts:170](src/routes/invitations.ts#L170)

---

### GET /invitations/stats

Get inviter statistics for current user (gamification metrics).

**Response**:
```json
{
  "success": true,
  "data": {
    "total_invitations_sent": 8,
    "total_invitations_accepted": 7,
    "acceptance_rate": 87.5,
    "avg_invitee_karma": 78.5,
    "avg_invitee_trust_score": 82.3,
    "total_invitee_exchanges": 45,
    "total_network_size": 87,
    "bridge_score": 3,
    "inviter_tier": "gold",
    "tier_updated_at": "2025-12-20T00:00:00Z"
  }
}
```

**Implementation**: [src/routes/invitations.ts:237](src/routes/invitations.ts#L237)

**Inviter Tiers**:
- **Bronze**: Default
- **Silver**: 3+ accepted, 60+ avg karma, 50%+ acceptance
- **Gold**: 5+ accepted, 70+ avg karma, 60%+ acceptance
- **Platinum**: 10+ accepted, 80+ avg karma, 70%+ acceptance

---

### GET /internal/paths/:targetUserId

Service-only since Sprint 153 (ADR-111): behind `internalAuth` and `internalViewer`, so the "current user" is the
`x-viewer-id` header that request-service sends after it has checked the context. A user token alone gets 403.
The internal mounts come before the IP-keyed global limiter and check the secret first; the limiter then keys on
the viewer, because every call comes from request-service's one address (Sprint 153 code review).
Get shortest path between the viewer and the target user.

**Parameters**:
- `targetUserId` (URL param): UUID of target user

**Response** (exchange path found — identity + topology only, ADR-082; no karma, no numeric trust_score):
```json
{
  "success": true,
  "data": {
    "degrees_of_separation": 2,
    "path": [
      { "id": "user-123", "name": "You" },
      { "id": "user-456", "name": "Mike Chen", "exchanged_at": "2024-11-15" },
      { "id": "user-789", "name": "Sarah Rodriguez" }
    ],
    "connection_type": "exchange",
    "scope": "community",
    "cached": true,
    "computed_at": "2025-12-27T10:00:00Z"
  }
}
```

**Response** (community_member path — Sprint 119 / BUG-029: two endpoints + `community_name` only;
no third person is ever inserted into the path; `degrees_of_separation` is uniformly 2, a
proximity signal for ranking, never a claimed direct bond):
```json
{
  "success": true,
  "data": {
    "degrees_of_separation": 2,
    "path": [
      { "id": "user-123", "name": "You" },
      { "id": "user-789", "name": "Sarah Rodriguez" }
    ],
    "connection_type": "community_member",
    "community_name": "Southeast PDX Helpers",
    "scope": "community",
    "cached": false
  }
}
```
Cache hits for `community_member` rows are enriched with `community_name` from live shared
membership (cached rows don't store it; the resolved request scope is preferred when the pair
shares several communities, with a deterministic fallback). Cached `community_member` rows are
also **revalidated on read** (same pattern as S118 exchange rows): a pre-fix shape (3-node path
or 1° degrees) or a pair that no longer shares any community is deleted and recomputed instead
of served.

**Response** (no path):
```json
{
  "success": true,
  "data": {
    "degrees_of_separation": null,
    "path": null,
    "connection_type": null,
    "cached": false,
    "message": "No connection found (4+ degrees or unconnected)"
  }
}
```

**Implementation**: [src/routes/paths.ts:12](src/routes/paths.ts#L12)

**Algorithm**: Bidirectional BFS (see [src/services/pathComputation.ts](src/services/pathComputation.ts))

**Performance**:
- Cache hit: ~50ms
- Cache miss: ~500ms (first computation)
- Cache TTL: 7 days
- Cached `exchange` rows are revalidated against live graph edges before return; stale or
  malformed rows are deleted and recomputed.

---

### POST /internal/paths/batch

Service-only since Sprint 153 (ADR-111), like the single route. The feed ranker calls it with the service secret and
the viewer's id, and forwards no user token. Get paths for multiple target users (optimized for feed ranking).

**Request**:
```json
{
  "target_user_ids": ["uuid-1", "uuid-2", "uuid-3", ...]
}
```

**Response** (degrees + type only, ADR-082 — no numeric trust_score; `community_name` present on
`community_member` entries, Sprint 119):
```json
{
  "success": true,
  "data": [
    {
      "target_user_id": "uuid-1",
      "degrees_of_separation": 1,
      "connection_type": "exchange",
      "cached": true
    },
    {
      "target_user_id": "uuid-2",
      "degrees_of_separation": 2,
      "connection_type": "community_member",
      "community_name": "Southeast PDX Helpers",
      "cached": false
    }
  ],
  "scope": "community"
}
```

**Implementation**: [src/routes/paths.ts:95](src/routes/paths.ts#L95)

**Limits**:
- Max 50 users per request
- Automatically caches newly computed paths
- Revalidates cached `exchange` rows against live graph edges before returning batch cache hits.
- Isolates compute/cache failures per target: a failed target returns the existing no-connection
  entry while the remaining targets and their `degrees_of_separation` ranking inputs still return.

**Use Case**: Feed Service calls this endpoint to get social proximity scores for all requesters in the feed, then ranks requests accordingly.

---

> **Canonical metric (Sprint 79 / ADR-063):** every node `trust_score` across
> the graph endpoints is the *decayed* sum — `SUM(current_weight)` from
> `social_graph.trust_edges_live` — in `getTrustGraph`, `getTrustGraphAggregate`,
> and `getFullCommunityGraph`. The earlier raw-weight node aggregate on the
> ego/aggregate endpoints was retired so node and edge values agree.

> **Removed (Sprint 83):** `getTrustGraphAggregateForCenter` and the `GET
> /trust/graph?center=` expansion path were deleted as orphaned code — Sprint 79
> dropped click-to-recenter, leaving this path unreachable. `GET /trust/graph` now
> always returns the calling user's own aggregate ego-network.

### GET /trust/graph

Aggregate ego-network across all of the calling user's communities (Sprint 67). Returns calling user + direct neighbors + edges among them, de-duplicated and summed across communities.

**Auth required**: Bearer JWT.

**Response**: `{ nodes: TrustNode[], links: TrustLink[] }` — nodes include `trust_score`, `karma`, `isCurrentUser`; links include `effective_weight`.

**Primary consumer**: `apps/frontend/src/components/NetworkGraph.tsx` (dashboard Your Network panel)

---

### GET /trust/graph/:communityId

Ego-network for the calling user in a specific community — calling user + direct neighbors + edges among them (Sprint 67 rewrite). Returns the calling user's ego-centric neighborhood, never the full community graph.

**Auth required**: Bearer JWT. Caller must be an active member of the community.

**Response**:
```json
{
  "success": true,
  "data": {
    "nodes": [{ "id": "uuid", "name": "Alice", "trust_score": 42.5, "karma": 120, "isCurrentUser": false }],
    "links": [{ "source": "uuid-a", "target": "uuid-b", "effective_weight": 10.0 }]
  }
}
```

**Primary consumer**: `apps/frontend/src/components/community/tabs/TrustGraphTab.tsx` (My Network sub-tab)

---

### GET /trust/graph/:communityId/full

Full community trust graph (Sprint 74) — up to 149 **neutrally selected** non-caller active members, UNION the calling user (always included), plus every edge between that member set. Sprint 115 (ADR-083): selection is by normalized name + ID (`ORDER BY LOWER(BTRIM(u.name)), user_id LIMIT 149`), **never** by trust score — so the member set carries no ranking. The response adds structural completeness metadata so an incomplete graph can say so. Unlike `/trust/graph/:communityId` (which returns only the caller's ego-network), this returns the whole community topology, capped at 150 nodes. Reads decay-adjusted weights from the `trust_edges_live` VIEW.

Implemented by `getFullCommunityGraph(communityId, callingUserId)` in `src/database/trustEdgeDb.ts`. Registered **before** `/trust/graph/:communityId` so Express doesn't match `full` as a communityId.

**Auth required**: Bearer JWT. Caller must be an active member of the community.

**Response** (Sprint 112 ADR-082 safe projection — no node `trust_score`/`karma`, no edge weights; Sprint 115 adds `meta`):
```json
{
  "success": true,
  "data": {
    "nodes": [{ "id": "uuid", "name": "Alice", "isCurrentUser": true }],
    "links": [{ "source": "uuid-a", "target": "uuid-b", "relationship_state": "warm" }],
    "meta": { "totalActiveMembers": 151, "truncated": true }
  }
}
```

`meta.totalActiveMembers` is the community's full active-member count (independent of the 150 cap); `truncated` is `totalActiveMembers > nodes.length`. The frontend uses this to render "Showing N of M active members. Bond counts describe only the members shown." and to suppress whole-community structural interpretation when the view is partial.

**Primary consumer**: `apps/frontend/src/components/community/tabs/TrustGraphTab.tsx` (This Community sub-tab — the `CommunityRingGraph` single-ring renderer)

---

### GET /trust/neighborhood/:userId

Sprint 111 (ADR-081) — privacy-scoped recursive ego-neighborhood backing the full-page `/network` explorer. Walks `trust_edges_live` outward from `:userId` and returns each reachable person with their shortest BFS depth.

**Query params**: `depth` = `1|2|3` (default `1`); optional `communityId` (UUID).

**Auth required**: Bearer JWT (mounted at `/trust`).

**Visibility (resolved BEFORE any traversal — `resolveNeighborhoodScope` in `routes/trustGraph.ts`)**:
- With `communityId`: the caller **and** the center user must both be active members of that community.
- Without `communityId`: the caller and center must share **at least one** active community; the traversal is scoped to that shared set.
- A center the caller can't see returns **404** (`NEIGHBORHOOD_NOT_FOUND`) — indistinguishable from a non-existent user, so it can't be used to probe account existence.

**Traversal (`getTrustNeighborhood` in `src/database/trustEdgeDb.ts`)**: a recursive CTE seeds the center at depth 0 and walks either endpoint of `trust_edges_live`, constrained to `community_id = ANY(allowed)` and **active** membership in each traversed edge's community, stopping at `depth`. Each user collapses to its minimum (shortest) depth. Capped at **80 nodes** (fetched as `maxNodes+1`, ordered closest-first, to detect truncation); links are returned only between retained nodes. `trust_edges_live` is a VIEW — read-only.

**`formed_recently` (Sprint 118, ADR-085)**: each outward link carries a qualitative boolean — the pair's **first** edge formation (`MIN(tel.created_at)` across the pair's per-community edges, aggregated in the links query) falls within the projection's 30-day window (`FORMED_RECENTLY_WINDOW_DAYS` in `disclosureProjection.ts`). Derived fail-closed at the response boundary (`isFormedRecently`); the timestamp itself never leaves the service (ADR-082). A long-standing pair adding an edge in a new community is NOT "new" (MIN semantics). Supplements — never replaces — `relationship_state`.

**Validation errors** (ADR-074 shape): `INVALID_USER_ID` / `INVALID_DEPTH` / `INVALID_COMMUNITY_ID` → 400.

**Response**:
```json
{
  "success": true,
  "data": {
    "nodes": [
      { "id": "center", "name": "Me", "trust_score": 0, "karma": 0, "isCurrentUser": true, "degrees_of_separation": 0 },
      { "id": "peer-1", "name": "Alice", "trust_score": 2.5, "karma": 4, "isCurrentUser": false, "degrees_of_separation": 1 }
    ],
    "links": [{ "source": "center", "target": "peer-1", "relationship_state": "warm", "formed_recently": false }],
    "meta": { "depth": 2, "truncated": false }
  }
}
```

Only the authenticated caller's own node is marked `isCurrentUser`, and (Sprint 111 privacy) only that node carries real `trust_score`/`karma` — every other node's are **zeroed at the data boundary** via `redactNodeMetrics` in `trustEdgeDb.ts`. This applies to **all** graph reads (`getTrustGraph`, `getFullCommunityGraph`, `getTrustGraphAggregate`, `getTrustNeighborhood`), so a member's reputation numbers never leave the API for anyone else — names and edges (structure) are still returned. The frontend additionally hides them in the UI, but the API is the real boundary.

**Primary consumer**: `apps/frontend/src/pages/network.tsx` (ego baseline + progressive expansion).

---

### GET /trust/edge

Return a single trust edge for a user pair in a community.

**Query params**: `userA`, `userB`, `communityId`

**Response**: Edge object with `effective_weight`, or `{ success: true, data: null }` if no edge exists (not 404).

---

### GET /trust/communities (Sprint 79 — inter-community depth)

Inter-community depth graph for the calling user. Nodes are the caller's active
communities plus any community reachable by an inter-community edge (organic
trust or fission lineage): `{ id, name, member_count, status, is_member }`. Links
come in two types:

- `organic` — undirected ties from `social_graph.community_trust_edges` (accrued
  as members exchange help across communities); `weight` = interaction strength and
  `active_recently` is a fail-closed qualitative boolean derived from `last_interaction_at`
  against the shared 30-day `FORMED_RECENTLY_WINDOW_DAYS` window via the semantic
  `isActiveRecently` alias (which delegates to `isFormedRecently`). The raw timestamp never
  leaves the service (Sprint 119, ADR-086).
- `fission` — directed parent→child lineage from executed
  `communities.split_proposals`; `weight` = 1.

Scoped to the caller's communities + one hop of reach, so a user only sees
communities adjacent to ones they belong to (no global enumeration). Implemented
by `getCommunityDepthGraph(callingUserId)` in `src/database/trustEdgeDb.ts`.

**Auth required**: Bearer JWT.

**Primary consumer**: `apps/frontend/src/components/graphs/BelongingGraph.tsx` →
`CommunityHubGraph.tsx` (My Network → Communities). The client normalizes
`active_recently` to `activeRecently` before rendering woven-vs-dormant bridge emphasis.

---

### GET /network (retired, Sprint 153)

Removed in Sprint 153 (ADR-111): it returned people from the materialized connections table without checking current
community membership, and no client called it. The `/network` page uses the trust-graph routes above.

---

## Key Features

### 1. Invitation Code Generation

Codes follow format: `KARMYQ-{NAME}-{YEAR}-{RANDOM}`

**Example**: `KARMYQ-MIKE-2024-A7B3`

- `KARMYQ`: Prefix
- `MIKE`: Inviter's name (sanitized, alphanumeric only)
- `2024`: Year
- `A7B3`: Preserved legacy four-character alphanumeric suffix. New codes use a full 32-character
  uppercase hex UUID-v4 suffix, for example `KARMYQ-MIKE-2026-00000000000040008000000000000001`.
- An empty ASCII-stripped name (including NULL/non-Latin/emoji-only input) becomes `MEMBER`.

**Database Function**:
```sql
SELECT auth.generate_invitation_code('Mike Chen', 2024);
-- Example: KARMYQ-MIKECHEN-2024-00000000000040008000000000000001
```

**Collision handling** (Sprint 147): the route inserts with `ON CONFLICT (invitation_code) DO NOTHING`, and a
lost race generates and inserts again, at most 3 attempts in all, then 503 `ADMISSION_RETRY`. It never reuses an
existing code (the old `DO UPDATE` returned someone else's code and still counted it as sent).

---

### 2. BFS Path Computation

**Algorithm**: `computeShortestPath(sourceUserId, targetUserId, communityId)`

**Steps** (Sprint 118 / BUG-028 — the adjacency is the SAME edge set the belonging graph
discloses, so every "connected" claim is substantiated by the graph):
1. Build adjacency list from `social_graph.trust_edges_live` (decay-adjusted view), requiring
   BOTH endpoints to be active members of the edge's community — mirrors the neighborhood links
   query. Platform-wide union across communities (ADR-077); `DISTINCT` collapses a pair's
   per-community edges to one hop.
2. Treat graph as bidirectional (trust flows both ways)
3. BFS from source to target (target check runs before the depth gate, so an exactly-3° target
   is found)
4. Max depth: 3 degrees
5. Return `null` if no path found

Fallbacks when no live-edge path exists: `computeCommunityPath` (shared active community, worded
as membership — not a trust connection) then `computeInvitationPath` (accepted-invitation chain).

**Example Output** (ADR-082: identity + topology only — no karma on path nodes):
```typescript
{
  degrees: 2,
  userIds: ['user-a', 'user-b', 'user-c'],
  path: [
    { id: 'user-a', name: 'You' },
    { id: 'user-b', name: 'Mike', exchanged_at: '2026-05-15' },
    { id: 'user-c', name: 'Sarah' }
  ],
  trustScore: 3.2, // internal ranking only (sum of community-scoped effective edge weights); never returned outward
  connectionType: 'exchange'
}
```

**Implementation**: [src/services/pathComputation.ts:23](src/services/pathComputation.ts#L23)

---

### 3. Path Caching

**Cache Table**: `auth.social_distances`

`path_trust_score` is `DOUBLE PRECISION` (Sprint 120 / BUG-030), preserving the fractional
Ebbinghaus-decay score written by single, batch, and precomputed paths without rounding.

**TTL**: 7 days

**Invalidation**:
- Automatic (expires_at timestamp)
- `match_completed` clears cache rows for the two participants
- Sprint 118 / BUG-028: cached `exchange` rows are revalidated on read against
  `trust_edges_live` with active endpoint membership for every cached hop. A stale or malformed
  exchange cache row is deleted and recomputed, so pre-fix completed-match paths cannot survive
  behind the 7-day TTL.
- Sprint 119 / BUG-029: cached `community_member` rows are ALSO revalidated on read — a pre-fix
  shape (3-node path or 1° degrees) or a pair that no longer shares any active community is
  deleted and recomputed. Cached `invitation_chain` rows keep normal TTL semantics for topology,
  but their node names are re-projected through the ADR-082 identity gate on read.

**Cache Hit Rate Target**: >95% (most paths precomputed)

**Query**:
```sql
SELECT degrees_of_separation, shortest_path, path_trust_score
FROM auth.social_distances
WHERE user_a_id = $1 AND user_b_id = $2 AND community_id = $3
  AND expires_at > NOW()
```

---

### 4. Privacy Controls

Users can control social graph visibility via `auth.users` columns:

```sql
show_connection_path BOOLEAN DEFAULT true;      -- Others can see path to me
show_who_invited_me BOOLEAN DEFAULT true;       -- Show "Invited by X" on profile
show_who_i_invited BOOLEAN DEFAULT false;       -- Hide my invitees from public
```

**Default Posture**: Transparent (all visible)

**Rationale**: Transparency builds trust, which is the core value proposition.

---

## Integration with Other Services

### Feed Service

**Use Case**: Rank feed requests by social proximity

**Integration** (service-only since Sprint 153, ADR-111):
```javascript
// request-service's feed ranker calls, with X-Internal-Secret and x-viewer-id (no user token):
POST /internal/paths/batch
{
  "target_user_ids": ["requester-1", "requester-2", ...]
}

// Social Graph Service returns degrees only:
[
  { "target_user_id": "requester-1", "degrees_of_separation": 1 },
  { "target_user_id": "requester-2", "degrees_of_separation": 3 }
]

// Feed Service uses this for ranking:
score += (degrees === 1 ? 30 : degrees === 2 ? 20 : degrees === 3 ? 10 : 0)
```

**Benefit**: Requests from 1° connections rank 30 points higher.

---

### Request Service

**Use Case**: Show "Connected through X" badge on request cards

**Integration**:
```javascript
// Request Service resolves the context, then calls the internal route (Sprint 153, ADR-111)
const path = await fetch(`/internal/paths/${requesterId}`, {
  headers: { 'x-internal-secret': INTERNAL_SECRET, 'x-viewer-id': viewerId },
});

// Returns:
{
  "degrees_of_separation": 2,
  "path": [
    { "name": "You" },
    { "name": "Mike Chen", "relation": "invited you" },
    { "name": "Sarah Rodriguez", "relation": "invited by Mike" }
  ]
}
```

**Display**: Show connection path directly on request card.

---

### Frontend / Auth Service

**Use Case**: Accept invitation code during signup

**Flow**:
1. Frontend previews a usable code publicly and registers, or asks a real account to confirm identity.
2. Frontend calls authenticated `POST /invitations/accept`; auth-service does not proxy acceptance.
3. Social Graph Service atomically admits/consumes/attributes (`invited_by`) or refuses without writes.
4. Frontend refreshes tokens through auth-service; confirmed admission proceeds to arrival, D1 opens the
   community without a bond, refusal waits for explicit recovery. Lost responses use a full membership
   read; neither absence from capped claims nor an inactive-community-filtered list proves nonmembership.

---

## Events Published

**None.** This is the current contract, not a gap. Invitation generation (Sprint 147) writes the invitation row and
the sent statistic in one transaction and publishes nothing. Acceptance publishes nothing either. No event route,
publisher or consumer exists for invitations or paths. The old "future consideration" ideas (`invitation.sent`,
`invitation.accepted`, `path.computed`) were never implemented. Adding one would need a route in
`packages/shared/events/routes.ts` (ADR-101) and its own design.

---

## Events Consumed

### match_completed

Sprint 132 PR C (2026-10-05, ADR-099): new completion jobs arrive on
`karmyq-completion-social-graph`, independently of reputation and notifications. Sprint 134 PR L
removed the legacy `karmyq-events` copy of this handler (drain check clean, 2026-10-20), so the service
attaches only to its completion and endorsement queues. Test/development compose explicitly
sets REDIS_URL and waits for Redis; otherwise Bull defaults to localhost inside this container.
Existing graph counters remain at-least-once effects: an interrupted handler retry or an
operator replay outside the queue identity retention window can increment them again.

When a match is marked complete in the Request Service.

**Listener**: [src/events/subscriber.ts](src/events/subscriber.ts) — the handler body is the exported
`handleMatchCompleted(payload)` (Sprint 100), so the reconciliation is integration-testable without
Redis/Bull.

**Actions** (in order):
1. Clear trust path cache (`auth.social_distances`) for the two users
2. Upsert `social_graph.connections` exchange edge
3. **Reconcile per-community trust edges (Sprint 100 / ADR-078):** derive the request's communities
   from `requests.request_communities` (via the payload's `request_id`) and upsert a
   `social_graph.trust_edges` weighted edge for **each** — via `reconcileMatchCompletedCommunities()`
   → `processMatchCompleted()`. **This no longer depends on the payload carrying `community_id`** (the
   request-service publisher never set it, so the old `if (payload.community_id)` guard meant a
   community trust edge essentially never formed — the live audit found 0 trust edges for two
   communities whose pulses counted 9 completed exchanges each). A request cross-posted to several
   communities now correctly forms an edge in all of them.
4. Within `processMatchCompleted`, if users have different primary communities, increment
   `social_graph.community_trust_edges` (Sprint 65)

Historical gaps are repaired by the one-time idempotent backfill
`scripts/backfill-community-connections.sql` (not a migration).

**Sprint 133 PR B (ADR-100): `upsertTrustEdge` is serialized per pair.** It runs in one transaction
holding `withPairLock` (`pg_advisory_xact_lock(hashtextextended('trust-pair:' || a || ':' || b, 0))` on the
normalized pair, `src/database/trustEdgeDb.ts`) and computes `raw_weight` inside the UPDATE from the
row's current counts (`updateRawWeightInPlace`). Counts, stability growth and the resulting weight are
unchanged; a concurrent endorsement reconcile can no longer be overwritten with a stale count.

### skill_endorsement_changed (Sprint 133 PR B, ADR-100)

**Queue**: the dedicated `karmyq-skill-endorsement-social-graph` (publisher auth-service, sole consumer
this service). Never `karmyq-events`: BUG-060 confirmed that Bull hands shared-queue jobs to workers
without a handler for them. Payload `{ endorser_id, endorsee_id, job_id }` names the pair only, never a
delta; `handleEndorsementChanged` drops malformed or self pairs as terminal (logged, not retried) ; when the
reconcile changes any edge it clears the pair's cached paths (`clearTrustPathCache`) **inside the same
transaction**, so a failed invalidation rolls the edge change back and the Bull retry redoes both.
Weights are bound as `float8` in the in-place `raw_weight` expression, so fractional weights work.

**Action**: `reconcileEndorsementPair` (`src/services/endorsementReconcile.ts`) under `withPairLock`:
read per-community distinct active endorsers for the pair (0..2) from `auth.skill_endorsements` joined to
each vouch's match request communities, `SELECT … FOR UPDATE` the pair's edges, set every edge to its
target (0 when absent), insert a missing edge only for a target above 0, move `last_interaction_at` only
on an increase, never touch `stability`, then recompute `raw_weight` in place. Idempotent: redelivery,
withdrawal, re-endorsement and tag deletion converge. `setReconcileBarrierForTests` is a test-only pause.

**Backfill** (lost-enqueue gap): `node dist/scripts/reconcileEndorsementEdges.js` in this container is a
dry run that prints drifted edges; `--apply` reconciles each drifted pair. A demo run needs its own
maintainer authorization.

**Known limitation**: a community split copies `endorsement_count` into child edges
(community-service `fissionService.ts`); the pair's next endorsement change resets that copy to the
match-derived value (0 in the child).

---

## Performance Targets

| Metric | Target | Max Acceptable |
|--------|--------|----------------|
| Path computation (cached) | <50ms | <100ms |
| Path computation (uncached) | <500ms | <1s |
| Batch path computation (50 users) | <2s | <5s |
| Invitation code generation | <100ms | <200ms |

---

## Common Tasks

### Generate Invitation Code

```bash
curl -X POST http://localhost:3010/invitations/generate \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json"
```

### Accept Invitation

```bash
curl -X POST http://localhost:3010/invitations/accept \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"invitation_code": "KARMYQ-MIKE-2024-A7B3"}'
```

### Get Path Between Users

```bash
# Service-only (Sprint 153): the app reads paths through request-service's context routes.
curl http://localhost:3010/internal/paths/{targetUserId} \
  -H "x-internal-secret: $INTERNAL_SECRET" -H "x-viewer-id: {viewerId}"
```

### Get Batch Paths (Feed Ranking)

```bash
curl -X POST http://localhost:3010/internal/paths/batch \
  -H "x-internal-secret: $INTERNAL_SECRET" -H "x-viewer-id: {viewerId}" \
  -H "Content-Type: application/json" \
  -d '{"target_user_ids": ["uuid-1", "uuid-2", "uuid-3"]}'
```

### View Service Logs

```bash
docker logs karmyq-social-graph-service -f
```

---

## Environment Variables

```bash
# Server
PORT=3010
NODE_ENV=development

# Database
DB_HOST=localhost
DB_PORT=5432
DB_NAME=karmyq_db
DB_USER=karmyq_user
DB_PASSWORD=your_password_here

# Auth
JWT_SECRET=dev_jwt_secret_change_in_production

# Frontend
FRONTEND_URL=http://localhost:3000

# Logging
LOG_LEVEL=info
```

---

## Testing

### Unit Tests

**Status**: Not yet implemented

**Planned Coverage**:
- BFS algorithm correctness
- Path selection logic (shortest path, tie-breaking by trust score)
- Privacy controls (hide path when `show_connection_path = false`)
- Invitation code generation (uniqueness, format validation)

### Integration Tests

**Status**: Not yet implemented

**Planned Coverage**:
- End-to-end path computation
- Cache hit/miss scenarios
- Batch path computation
- Invitation acceptance flow

### Manual Testing

```bash
# 1. Generate invitation code
curl -X POST http://localhost:3010/invitations/generate \
  -H "Authorization: Bearer $USER_A_TOKEN"

# 2. Accept invitation (as different user)
curl -X POST http://localhost:3010/invitations/accept \
  -H "Authorization: Bearer $USER_B_TOKEN" \
  -d '{"invitation_code": "KARMYQ-ALICE-2024-A7B3"}'

# 3. Compute path (service-only since Sprint 153: the internal secret and the viewer, no user token)
curl http://localhost:3010/internal/paths/$USER_B_ID \
  -H "X-Internal-Secret: $INTERNAL_SECRET" \
  -H "x-viewer-id: $USER_A_ID"
```

---

## Trust Decay Model (Sprint 68)

The trust decay model uses **intrinsic Ebbinghaus decay** computed live by a PostgreSQL view. No background job modifies trust weights — time and the view formula do all the work.

- `raw_weight`: Peak accumulated weight. Only grows when a new interaction is recorded. Never decayed.
- `stability`: Starts at 1.0. Grows by 20% per interaction: `stability = stability × 1.20`. A higher stability value produces a longer effective fade time.
- `current_weight`: Computed by `trust_edges_live` at query time: `raw_weight × e^(-days / (stability × bond_fade_time))`
- `trust_decay_config`: Per-community tuning table. A global row (`community_id = NULL`) acts as the platform default.

All `getTrustGraph*` functions query `trust_edges_live`, never `trust_edges` directly.

The daily trust edge sweep job (`trustEdgeSweepJob.ts`) removes edges where `current_weight < disappearance_threshold`.

See [ADR-056](../../docs/adr/ADR-056-intrinsic-trust-decay.md) for full decision record.

---

## Recent Changes

### Sprint 153: member privacy (2026-12-12, ADR-111; BUG-121, BUG-128, BUG-129, BUG-133 fixed; pending deploy)
- **Paths and trust cards are service-only (R3).** The routes moved from `/paths` and `/trust-card` to
  `/internal/paths/:targetUserId`, `POST /internal/paths/batch` and `/internal/trust-card/:targetUserId`, mounted before
  member auth behind `internalAuth` (the shared `INTERNAL_SECRET`) and `internalViewer` (`x-viewer-id`, optional
  `x-community-id`; no header means the platform scope). A user token alone gets 403. request-service is the only
  caller: it resolves the context (a match or provider-offer party, the requester of a readable open request, or a
  provider profile owner) and asks for the path in that context. The old public routes answer nothing.
- **`GET /network` retired.** No client called it, and it did not check current membership.
- **Graphs follow live membership (R1, P7).** The community aggregate, the neighbourhood walk and the
  relationship-memory reads keep only people who are active members of the community each tie belongs to. Nodes,
  links and memory peers go out through the shared person-field allowlists.
- **Relationship context** lists only communities the viewer is active in, through its allowlist.
- **Invitations (R2, P5):** the preview names the inviter to a code holder; the list shows each link to its two
  parties. Both go through the shared allowlists, the invitee and inviter objects inside each item included (nested
  rows go out at the member audience). `GET /invitations/stats` returns the caller's own counts through the
  `inviter_stats` allowlist (PR review round 1).
- Tests: `tests/regression/sprint-153-internal-paths.test.ts`, `sprint-153-graph-membership.test.ts`,
  `sprint-153-invitation-parties.test.ts`, `sprint-153-relationship-context-allowlist.test.ts`, and root
  `tests/integration/sprint-153-member-privacy.integration.test.ts`.

### Sprint 148: invitation code compatibility and recovery (2026-12-02, deployed v11.121.0 on 2026-12-03)
- **FIX (BUG-111, deployed):** MEMBER fallback and full UUID-v4 suffix through the atomic
  catalog-guarded migration; issued rows/history retained. Real SQL covers six name shapes, old/new
  CHECKs, guard rollback and idempotence; route/DB proof covers non-Latin generation, preview,
  Unicode outer whitespace, legacy acceptance and exact membership/attribution/stats/refusal snapshots.
- Trim-only lookup, grouped public unusable-code errors, eligible public preview and per-process
  acceptance quotas. Precise internal reasons and transaction admission invariants are retained.
- Frontend explicit account choice, token-only refresh and uncertain-membership recovery are documented
  in frontend CONTEXT and the joining guide. Successful public preview remains a validity oracle;
  issued short codes retain guessing risk and shared preview request paths still expose full codes.

### Sprint 147: invitation generation requires locked live membership (2026-12-01, BUG-109)
- **FIX (BUG-109, fixed; pending deploy)**: `POST /invitations/generate` minted a code for any community named by the
  header or JWT hint, with no membership check. It raised the caller's sent count there, and on a code collision
  it returned the existing (someone else's) code and still counted it. Generation is now one locked transaction
  (`src/services/invitationGeneration.ts`); the contract is under the endpoint above. Acceptance's inviter re-check
  is unchanged. `tests/helpers/fakeInvitationDb.ts` gains the generation statements. Tests:
  `tests/regression/sprint-147-invitation-generation.test.ts` and root
  `tests/integration/sprint-147-admission-consent.integration.test.ts`.

### Sprint 145: atomic invitation acceptance (2026-11-23, BUG-106; approved D1–D3)
- **FIX (BUG-106, fixed; deployed in v11.118.0 on 2026-11-24)**: `POST /invitations/accept` used to run four separate
  pool statements. It consumed the code and attributed the user before the membership insert, ignored capacity,
  silently no-op'd on existing rows and had no live check on the inviter. It is now one transaction
  (`src/services/invitationAcceptance.ts`); the contract is under the endpoint above. `getLiveRole` takes an optional
  `Queryable` client, defaulting to the pool. Tests: `tests/regression/invitationAcceptance.test.ts`,
  `sprint-145-invitation-routes.test.ts` and `sprint-145-live-role-client.test.ts` (fake DB in
  `tests/helpers/fakeInvitationDb.ts`), plus the root real-DB file named above.

### Sprint 134 PR K: live admin role (2026-10-22, BUG-069, ADR-102)
- **FIX (BUG-069)**: `PUT /trust/decay-config/:communityId` decided from the JWT `communities` claim (and a dead
  `user.role` branch), so a demoted or removed admin could still rewrite the community's decay policy until the token
  expired. It now requires a live admin row through `src/database/liveRole.ts` (`getLiveRole`, `isLiveAdmin`;
  arguments `(communityId, userId)`). The GET's local membership copy moves onto the same helper; its 404
  `DECAY_CONFIG_NOT_AVAILABLE` is unchanged. Tests: `tests/regression/sprint-134-pr-k-live-role.test.ts` and the root
  integration/static-gate tests named in ADR-102.

### Sprint 120: True Scores & Graph Polish (2026-07-17)
- **FIX (BUG-030)**: `auth.social_distances.path_trust_score` is now `DOUBLE PRECISION`, matching
  fractional decay-derived trust scores without rounding. Batch path computation isolates failures
  per target, logs the target id, and preserves all other results and ranking degrees.
- **CLARITY**: interaction recency uses `isActiveRecently`, an alias over the same single 30-day
  formation window; outward `active_recently` behavior is unchanged.

### Sprint 119: Truthful Surfaces (2026-07-10)
- **NEW (ADR-086)**: `GET /trust/communities` organic links now carry `active_recently`, derived
  fail-closed from `community_trust_edges.last_interaction_at` against the shared 30-day window.
  The timestamp remains internal. The frontend normalizes the boolean to `activeRecently` and uses
  it to distinguish recently active woven bridges from dormant ones; fission lineage is unchanged.
- **FIX (BUG-029)**: `computeCommunityPath` (`pathComputation.ts`) no longer manufactures a path
  through the community's earliest-joined admin — a `community_member` path is now EXACTLY the two
  endpoints + `community_name` (new `getSharedCommunityName`/`getSharedCommunityNames` helpers,
  scope-preferred + deterministically ordered). `connection_type` and `degrees: 2` are unchanged
  (feed proximity ranking reads `degrees_of_separation` only — now uniformly 2, including the
  former 1° admin special case). Cache-hit responses on `GET /paths/:targetUserId` +
  `POST /paths/batch` are enriched with `community_name` from live shared membership (one
  set-based query for the whole batch). Cached `community_member` rows are revalidated on read:
  pre-fix shapes (3-node path / 1° degrees) and pairs that no longer share any community are
  deleted and recomputed (extends the S118 read-time revalidation; closes the stale-claim and
  mixed-ranking TTL windows). `GET /trust-card/:targetUserId` now returns `community_name` for
  community paths so the card can name the community instead of drawing a person route.
  Identity lookups reuse `getPublicIdentities` (ADR-082 disclosure gate) — including
  `computeInvitationPath` (cross-agent review decision), and cached `invitation_chain` node
  names re-project through the gate on read (`gateCachedPathIdentities`) so a departed chain
  member never stays disclosed for the TTL.

### Sprint 118: Invited Arrival & the Living Graph (2026-07-08, ADR-085)
- **FIX (BUG-028)**: `computeShortestPath` (`pathComputation.ts`) now builds its BFS adjacency from `social_graph.trust_edges_live` with active-membership joins on BOTH endpoints — the same edge set `/trust/neighborhood` discloses — instead of all-time completed `requests.matches`. On the curated demo, 742 of 2103 completed-match pairs had no trust edge at all (seeded matches bypassed the `match_completed` event), so badges claimed connections the graph couldn't show. Topology stays platform-wide (ADR-077); community/invitation fallbacks unchanged. Also fixed: the BFS target check now runs before the depth gate, so exactly-3° paths are found. Cached `exchange` rows are revalidated against live graph edges on read; stale pre-fix rows are deleted and recomputed instead of surviving for the 7-day TTL.
- **NEW**: `/trust/neighborhood` links carry `formed_recently: boolean` (see the endpoint section) — links query gains `MIN(tel.created_at) AS formed_at` (internal), projection derives the boolean fail-closed against `FORMED_RECENTLY_WINDOW_DAYS = 30`. `SafeBelongingLinkSchema` (shared) gains the optional field.

### Sprint 98: Trust Truth Audit (2026-06-14, ADR-077)
- **NEW**: `src/services/communityContext.ts` — `resolveCommunityContext(header, jwtCurrentCommunityId)` + `PLATFORM_COMMUNITY_ID` sentinel + `isUuid`. Single resolver used by `/paths/:id`, `/paths/batch`, `/trust-card/:id`. Fixes BUG-098-002: the routes no longer pass the literal string `'platform'` into the UUID `auth.social_distances.community_id` column (which 500'd for users with no `currentCommunityId`); a malformed `X-Community-ID` is now a 400, missing context falls back to the platform sentinel. Each response carries `scope: 'community' | 'platform'`.
- **SEMANTICS (ADR-077)**: exchange-path topology is platform-wide (schema can't attribute a match to one community — `help_requests` has no `community_id`); `communityId` scopes only score/karma/cache key.
- **FIX (BUG-098-003)**: `getTrustGraph` (ego) and `getTrustGraphAggregate` now filter neighbors through an `active_neighbors` CTE (`JOIN communities.members ... status='active'`) and constrain links to the resolved node set, so departed members no longer appear under "your network in this community". `getFullCommunityGraph` already filtered active members.
- **LEGACY (BUG-098-006)**: `GET /network` marked legacy in source (frontend `getNetwork()` wrapper removed); use `/trust/graph*`. Orphaned `type='exchange'` connections cleaned by migration `20260614-trust-truth-repair.sql`.

### Sprint 90: Visible Decay Model (2026-06-07, ADR-070)
- **NEW**: `classifyDecayTier(currentWeight, threshold)` in `@karmyq/shared` (`src/trust/decayTier.ts`) — the SINGLE source of the band math (`strong` r≥3, `warm` 2–3, `fading` 1.3–2, `nearly_forgotten` 1–1.3, `swept` r<1). Consumed by the routes + tests; never inline the bands.
- **CHANGED**: `GET /trust/graph/:communityId` + `/trust/graph/:communityId/full` — each edge now also carries `currentWeight` (= live `effective_weight`), `disappearanceThreshold` (resolved via `getDecayConfig`), and `decayTier`. Enriched in `trustGraph.ts` via the pure `enrichLinksWithDecay(links, threshold)` (exported, unit-tested).
- **NEW**: `GET /trust/me/memory?communityId=` — `{ activeCount, fading[], nearlyForgotten[] }` from `trust_edges_live`; backs the profile Memory section. Members-only (DB member check).
- **NEW**: `GET /trust/relationships/fading?communityId=` — nearly-forgotten bonds for the re-warming nudge.
- **NEW**: pure helpers `buildMemoryResponse(rows, threshold)` + `enrichLinksWithDecay` exported from `src/routes/trustGraph.ts` (tested in `tests/tdd/sprint-90-decay-tier.test.ts`). Reads only — `trust_edges_live` is a VIEW.

### Sprint 68: Interaction Half-Life (2026-05-26)
- **NEW**: `stability FLOAT NOT NULL DEFAULT 1.0` column on `social_graph.trust_edges`
- **NEW**: `social_graph.trust_decay_config` table — per-community Ebbinghaus decay parameters
- **NEW**: `social_graph.trust_edges_live` VIEW — computes `current_weight` at query time
- **CHANGED**: `upsertTrustEdge` — now also grows `stability` on each interaction
- **CHANGED**: All `getTrustGraph*` functions — query `trust_edges_live`; return `raw_weight` + `effective_weight` per link
- **NEW**: `GET /trust/decay-config` — global decay config
- **NEW**: `GET /trust/decay-config/:communityId` — community-specific decay config (falls back to global)
- **NEW**: `PUT /trust/decay-config/:communityId` — admin-only: update community decay parameters
- **NEW**: `src/database/trustDecayConfigDb.ts` — decay config read/upsert helpers
- **NEW**: `src/routes/trustDecayConfig.ts` — decay config router
- **NEW**: Migration: `infrastructure/postgres/migrations/20260526-interaction-halflife.sql`

### Sprint 67: Ego-Network Rewrite + Aggregate Endpoint (2026-05-26)
- **CHANGED**: `GET /trust/graph/:communityId` — now returns ego-network (calling user + direct neighbors only), not full community graph. Response shape changed from `{ nodes, edges }` to `{ nodes, links }`.
- **NEW**: `GET /trust/graph` — aggregate ego-network across all of calling user's communities. Used by dashboard Your Network panel.
- **CHANGED**: `src/database/trustEdgeDb.ts` — `getTrustGraph` now accepts `callingUserId`; added `getTrustGraphAggregate`. New `TrustNode` (with `isCurrentUser`) and `TrustLink` interfaces.
- **CHANGED**: `src/components/NetworkGraph.tsx` — now calls `getTrustGraphAggregate` instead of deprecated `/network` endpoint.

### Sprint 65: Trust Graph Foundation (2026-05-25)
- **NEW**: `social_graph.trust_edges` — weighted, community-scoped, bidirectional user-user edges
- **NEW**: `social_graph.interaction_weights` — modular per-type weights (match_completed=10, endorsement=5, karma_given=3, event=2), overridable per community
- **NEW**: `social_graph.community_trust_edges` — community-to-community bonds (fractal level 2)
- **NEW**: `GET /trust/graph/:communityId` — graph data for Sprint 66 visualizer
- **NEW**: `GET /trust/edge` — single edge lookup
- **CHANGED**: `src/events/subscriber.ts` — now also calls `processMatchCompleted` to upsert trust edges on `match_completed`
- **CHANGED**: `src/services/pathComputation.ts` — trust score now derived from edge `effective_weight` (sum of path edge weights) instead of intermediate node karma
- **NEW**: `docs/adr/ADR-054-trust-graph-architecture.md`
- **BACKFILL**: Migration populates trust_edges from existing `requests.matches` for demo server

### Sprint 56: Logger migration (2026-05-17)
- **CHANGED**: `src/config/logger.ts` — now uses `createLogger('social-graph-service')` from `@karmyq/shared`; local 21-line winston setup removed
- **FIXED**: 12 call sites across `subscriber.ts`, `index.ts`, `invitations.ts`, `network.ts`, `paths.ts`, `trustCard.ts` updated from `logger.error('msg', { error })` to `logger.error('msg', error instanceof Error ? error : undefined)` to match shared logger signature

### Sprint 44: Structured Logging (2026-04-04)
- **NEW**: Added `createLogger` + `requestLoggingMiddleware` from `@karmyq/shared/utils/logger` to `src/index.ts`
- Route handler errors now emit `{ service: 'social-graph-service', endpoint, error.message }` structured objects via `(req as any).logger?.error()`
- `src/routes/trustCard.ts` uses module-level `logger` from `./config/logger` for catch blocks

### Sprint 38: Trust Card Endpoint (2026-03-24)
- **NEW**: Added `GET /trust-card/:targetUserId` endpoint returning trust tier, path, and invitation chain for a target user
- **Logic**: Computes primary path via `computeTrustPath` (exchange → community → invitation), then separately computes invitation path for side-by-side display
- **Karma**: Fetches target user's total karma from reputation-service via `REPUTATION_API_URL` env var
- **Trust tiers**: Emerging (0–29 karma), Trusted (30–99), Pillar (100+)
- **File**: `src/routes/trustCard.ts`

### Sprint 27: Network Graph Materialization
- **NEW**: Added `GET /network` endpoint returning materialized connection graph (nodes + edges)
- **NEW**: Subscribed to `match_completed` event to upsert exchange connections into `social_graph.connections`
- **Schema**: Added `social_graph.connections` table with `CREATE UNIQUE INDEX` for expression-based uniqueness
- **Date**: 2026-03-16

---

## Known Issues & TODOs

### Current Limitations

- No invitation code expiration
- No dedicated generation quota beyond the existing standard limiter.
- No detection of "invitation farms" (fake accounts)
- Cache invalidation is time-based only (no manual purge)

### Future Enhancements

- [ ] Invitation code expiration (30-day default)
- [ ] Single-use vs. multi-use invitation codes
- [ ] Detect and flag suspicious invitation patterns
- [ ] Precompute paths for active users (background job)
- [ ] Network visualization API (graph view)
- [ ] "Introduce me" feature (request introduction through mutual connection)
- [ ] Trust endorsements (let users vouch for connections)

---

## Related Documentation

- **Design Document**: [docs/features/SOCIAL_GRAPH_TRUST_PATHS.md](../../docs/features/SOCIAL_GRAPH_TRUST_PATHS.md)
- **Migration**: [infrastructure/postgres/migrations/009_social_graph.sql](../../infrastructure/postgres/migrations/009_social_graph.sql)
- **Feed Integration**: [services/request-service/CONTEXT.md](../request-service/CONTEXT.md) (`/requests/feed`)

---

## Sprint 112 — Privacy-safe relationship contracts (ADR-082, 2026-06-24)

Person graph/path/card/memory contracts now carry identity + structure + a qualitative
`relationship_state` only — never another member's exact reputation or raw edge weight. Internal
weights and numeric path strength are unchanged (feed ranking + decay classification still use them);
projection happens at the response boundary in `src/services/disclosureProjection.ts`.

- `GET /trust/graph`, `/trust/graph/:communityId[/full]`, `/trust/neighborhood/:userId` →
  `SafeBelongingNode` (no `trust_score`/`karma`, incl. caller's node) + `SafeBelongingLink`
  (`relationship_state`, no `raw_weight`/`effective_weight`).
- `GET /paths/:targetUserId`, `POST /paths/batch` → drop outward `trust_score` (degrees + topology +
  scope only; internal `path_trust_score` caching kept). Path intermediate-node karma removed at
  source (`pathComputation.ts`).
- `GET /trust-card/:targetUserId` → identity + path + degrees + path_type + scope; no karma / tier.
- `GET /trust/me/memory`, `/trust/relationships/fading` → keep peer identity + decay tier + dates +
  counts; drop exact `currentWeight`.
- `GET /trust/edge` → **retired** `410 TRUST_EDGE_ENDPOINT_RETIRED` (internal `getTrustEdge()` kept).
- `GET /trust/decay-config/:communityId` → active-member gated; `PUT` stays admin-only.
- `GET /invitations` drops invitee karma; `GET /invitations/stats` drops `avg_invitee_karma` +
  `avg_invitee_trust_score` (counts/acceptance/network/tier kept).

## Sprint 116 — Reciprocal relationship projection (2026-06-30, ADR-084)

`src/services/relationshipContextService.ts` builds a deterministic, reciprocal dual-ego projection
from platform-wide completed-help topology. It preserves a path up to six degrees, prioritizes mutual
and path-adjacent one-hop nodes under an eight-per-side default cap, fills by stable UUID order, and
reports truncation. Reversing the two anchors swaps orientation without changing the disclosed path,
shared-node, or unordered-link sets.

`src/database/relationshipContextDb.ts` reads active identities and active community affiliations,
uses completed `requests.matches` as topology truth, and aggregates community trust rows only long
enough to derive `relationship_state` and `bond_depth`. Exact counts, weights, timestamps, karma, and
reputation never leave the projection. The projection deliberately contains no request reachability
or provider role; request-service owns those after authorizing a concrete request/offer context.

The projection is exposed only through `POST /internal/relationship-context`; no public member-search
or arbitrary-target route is introduced.

The two request-service-authorized anchor identities may be projected even when one currently has no
active community membership (for example, a platform-scoped request participant). That exception is
passed explicitly to the identity query and applies only to those two server-derived IDs. Path and
surrounding-network identities remain active-membership-only, so this cannot become an inactive-user
browse surface; memberless anchors truthfully receive empty affiliations/topology when applicable.

Request-service is the only intended consumer. It owns public request/offer authorization, verifies
the returned anchor IDs, and treats timeout/unavailability as a non-blocking 503 for the context panel.

**Status**: ✅ MVP Complete (v9.1.0)
**Version**: 9.1.0
**Last Updated**: 2026-06-30 (Sprint 116 reciprocal projection complete)

---

## Sprint 122 — Express 5 (2026-07-29)

`@types/express` **4.17.21 → 5.0.6**. Express 5's `path-to-regexp` 8 widened route params to
`string | string[]` (a repeatable `:ids+` or wildcard `*splat` segment captures an array), which
surfaced as `TS2345` at every `req.params` read. Karmyq declares no such segment, so params are
narrowed back to `string` via **`RouteParams`** (exported from `@karmyq/shared/middleware/auth`)
rather than widened with `as any`. The invariant is enforced by
`tests/regression/sprint-122-express5-route-params.test.ts`, which fails if any route literal
introduces wildcard or repeatable syntax.

Changed: `src/routes/trustGraph.ts` (3 handlers) and `src/routes/trustDecayConfig.ts` (2),
annotated `Request<RouteParams>`.

Express **4.18.2 → 5.2.1**, supplied by the root `package.json` **production** dependency
(the Dockerfiles copy the root manifest and `npm install --omit=dev`). **No endpoint, payload,
status code or event contract changed** — `feedback:check` flags this service's `src/routes/`
diff as a "route change", but the diff is type annotations only, so the API Endpoints section
above is still accurate.

Express 5 semantics now in force: async handler rejections auto-forward to the error middleware,
`res.status()` throws `RangeError` on an out-of-range code, and `req.query` is a getter rather
than a writable own property.

**⚠️ `req.body` default restored (the bug this PR actually shipped to CI).** body-parser 1
initialised `req.body` to `{}` on every request; body-parser 2 leaves it **undefined** unless a
body was parsed, so `const { x } = req.body` throws a `TypeError` on a bodyless request and the
route's catch turns it into a **500**. `app.use(normalizeRequestBody)` is now mounted immediately
after `express.json()` in `src/index.ts` to restore the Express 4 behaviour. It fills in only a
*missing* body, so a parsed array or explicit `null` is untouched.

## Sprint 131 PR B2 — declared imports (2026-09-17)

Now declares `bull`, `cors`, `express`, `pg` in `dependencies` and `@jest/globals`, `jsonwebtoken` in
`devDependencies` (BUG-046). `bull`, `cors`, `express`, `pg` and `jsonwebtoken` use root's exact ranges;
`@jest/globals` uses `^30.4.1`, the range `packages/shared` and the `tests` workspace already declare, because root
declares it nowhere. They were imported but undeclared, resolving only through root hoisting. Resolved versions are
unchanged. `tests/regression/sprint-131-workspace-declarations.test.ts` fails on any undeclared import, and fails
when root's hoisted version stops satisfying a range declared here — so a root-only major bump (e.g. D1 dotenv 17)
must bump this manifest in the same PR. Range satisfaction alone could not enforce that: npm answers a stranded
range by nesting a satisfying older copy under the workspace, which keeps a plain satisfaction check green.

No endpoint, payload, event or schema change.

## Community decay contract (ADR-112)

The live view uses the community config's bond fade time, then the global trust-decay row, then 30 days. GET `/trust/decay-config/:communityId` returns that effective value as `baseHalfLifeDays`. PUT checks live admin membership first, rejects `baseHalfLifeDays` with 400 and directs callers to community settings; accepted writes report the same effective value. Raw weight recomputations add `carried_weight` to preserve consolidated fusion history. A new config row also enables existing row-presence branches; it is an ordinary `members_only` row with evolution off.
