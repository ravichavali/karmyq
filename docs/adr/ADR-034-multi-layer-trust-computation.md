# ADR-034: Multi-Layer Trust Path Computation
**Nav group**: requests-matching
**Nav order**: 50

**Date**: 2026-02-24
**Status**: Implemented
**Amended**: 2026-12-12 (Sprint 153): path routes moved to internal-only routes under [ADR-111](ADR-111-member-data-disclosure.md); not yet deployed
**Deciders**: Development Team
**Related**: ADR-019 (Referral Chain Trust), ADR-020 (Trust-First Design), ADR-021 (Trust Path Filtering)

## In plain words

We decided to work out how you are connected to a person in three layers, and to show the strongest link found. First comes a chain of people who completed exchanges together, up to 4 steps long. Second comes a shared community: you are both active members, linked through its admin or creator. Third, as a last resort, comes the invitation chain, meaning who invited whom, up to 3 steps long. If no layer finds a link, no badge (the small label on a feed item) shows. Found paths are saved for 7 days, and cleared when you and that person complete a new exchange.

Why: many new members have no completed exchanges yet, so an exchange-only badge would be missing for them.

What it means for you: a feed item can show how you connect to the requester.

Does it still hold? Partly. The record is marked Implemented. A bond is a connection between two members, built from helping, endorsing, thanking and attending the same events. Karma means points for giving and getting help. [ADR-054](ADR-054-trust-graph-architecture.md), later, replaced the record's karma-sum path strength with strength from bond weights. [ADR-077](ADR-077-trust-path-platform-topology.md) says that when a community is given, path strength and the karma of people along the path count only inside it. Otherwise it uses the whole platform. The path itself stays platform-wide. [ADR-085](ADR-085-invited-arrival-and-edge-lifecycle.md) changed the first layer. It follows current bonds between active members, not every past completed exchange. It kept paths platform-wide and both fallbacks; an invitation records who introduced you, not trust. [ADR-082](ADR-082-reputation-disclosure-boundary.md) keeps the numeric path strength internal. [ADR-100](ADR-100-skill-visibility-and-endorsements.md) adds a case where a pair's saved paths are cleared: when an endorsement changes their bond. From Sprint 153, [ADR-111](ADR-111-member-data-disclosure.md) shows a path only where you meet: a match, an offer, a readable request or a provider page.

## For builders

> Trimmed in Sprint 149 for readability. Full earlier text: [ADR-034 at f32086f3](https://github.com/ravichavali/karmyq/blob/f32086f356330aef0b47aa94174efcb13e92f227/docs/adr/ADR-034-multi-layer-trust-computation.md)

### Context

When a user sees a request in the feed, we want to show them how they're connected to the requester. The challenge: not all users have completed exchanges yet. New members, recently joined communities, and sparse graphs mean that a pure exchange-based trust path would return no connection for many feed items — making the feature useless for users who need it most.

Additionally, "trust" on Karmyq is multi-dimensional:
- **Exchange trust**: You've actually worked together (or through intermediaries who have)
- **Community trust**: You've both been accepted into the same space
- **Invitation trust**: Someone vouched for both of you through the referral chain

These represent genuinely different signals, not just fallbacks for data sparsity.

### Decision

Compute trust paths in three layers with ordered fallback. Return the **strongest available connection type**:

#### Layer 1: Exchange Graph (Primary)

- Build a platform-wide bidirectional graph from completed exchanges (`requests.matches` with `status = 'completed'`)
- Run BFS from source user, max depth 4
- Trust score = sum of karma of all intermediate nodes
- Connection type: `exchange`

#### Layer 2: Community Membership (Fallback)

- Check whether both users are active members of at least one shared community
- Path runs through the community admin (or creator) as anchor
- If one user IS the admin: 1° connection; otherwise 2° through admin
- Trust score: 0 (no karma signal available)
- Connection type: `community_member`

#### Layer 3: Invitation Chain (Last Resort)

- Build a bidirectional graph from accepted invitations (`auth.user_invitations` where `invitation_accepted_at IS NOT NULL`)
- Run BFS, max depth 3
- Trust score: 0
- Connection type: `invitation_chain`

If no path is found across all three layers, return null (no badge shown).

#### Caching

All computed paths are stored in `auth.social_distances` with a 7-day TTL:
- Cache key: `(user_a_id, user_b_id, community_id)`
- Cache stores: `degrees_of_separation`, `shortest_path` (full node array), `path_trust_score`, `connection_type`
- Cache is **immediately invalidated** when a new exchange completes between the two users — the direct edge now exists and any cached indirect path is stale

### Consequences

#### Positive

- **Coverage**: Nearly every feed item has a connection badge, not just for power users with many exchanges
- **Honest Signals**: Different badge colors/types communicate the strength of the connection honestly — a community membership badge doesn't pretend to be an exchange connection
- **Progressive**: New users see invitation chain badges, which strengthen to community badges, which strengthen to exchange badges as they become more active
- **Performance**: 7-day caching means the expensive BFS only runs once per user pair per week

#### Negative

- **Complexity**: Three code paths to maintain; each has its own graph query and BFS implementation
- **Community path is approximate**: Using the admin as anchor may not reflect the actual social closeness between two members
- **Invitation layer can be misleading**: Invitation chains can extend far from meaningful social proximity

#### Neutral

- The exchange graph is platform-wide, not community-scoped. A connection established in one community is recognized across all communities.

### Implementation

**Key files:**
- `services/social-graph-service/src/services/pathComputation.ts` — `computeTrustPath()` orchestrates the three layers; individual functions: `computeShortestPath()`, `computeCommunityPath()`, `computeInvitationPath()`
- `services/social-graph-service/src/routes/paths.ts` — `GET /internal/paths/:targetUserId` and `POST /internal/paths/batch` (Sprint 153: service-to-service only, behind `internalAuth` and `internalViewer`)
- `services/request-service/src/routes/pathContext.ts` — the member-facing path routes since Sprint 153; each places the viewer in a context first (ADR-111)
- `apps/frontend/src/components/TrustPathBadge.tsx` — renders compact inline badge from path data
- `apps/frontend/src/hooks/useTrustPath.ts` — fetches the path for a context (a match, offer, request or provider), not for a bare `targetUserId`, since Sprint 153

**Database:**
- `auth.social_distances` — path cache with 7-day expiry and `connection_type` column
- `auth.user_invitations` — invitation lineage used by Layer 3

### Alternatives Considered

#### Exchange-Only
Simple, but leaves most feed items without a badge. Rejected because the feature would appear broken for new users.

#### Single Unified Graph (All Edge Types)
Combine exchanges + invitations + community membership into one graph and run a single BFS. Rejected because it would conflate different trust signal strengths — a direct exchange and a distant invitation chain would be treated identically.

#### Location-Based Proximity
Use geographic distance as a proxy for trust. Rejected — geographic proximity does not imply trust, and excludes remote/digital help.
