# ADR-053: Feed Design Philosophy
**Nav group**: requests-matching
**Nav order**: 130

**Status**: Implemented (Sprint 64, `b637e7dc`, v9.40.0; amended by ADR-066)
**Amended**: 2026-12-11 (Sprint 152): status reconciled with the code; evidence in the status line and in `docs/superpowers/research/2026-12-11-adr-accuracy-audit.md`
**Date**: 2026-05-25
**Deciders**: Karmyq core team

---

## In plain words

The record decided that feeds would be work surfaces, not scroll surfaces. When it was written, these were the community Browse feed and the dashboard Active tab. The Browse feed would exist for one action: someone offering help on an open request. It would show no likes, comments, follower counts, trending lists or, by default, infinite scroll. Four priority bands would order requests: ones an admin proposed you for, ones you offered on, ones fitting your skills and availability, then the rest. Only the third band would be ranked. It would use skill match, trust distance (steps along a chain of people; it would favor nearer people but hide no request), urgency and newness.

Why it matters: the record says feed screens are tempting to build with social media's engagement tricks.

What it means for you: a community admin or moderator could boost one request for 48 hours, shown with a "Community Pick" badge.

Does it still hold? The record is marked Implemented. Later records:

- [ADR-066](ADR-066-unified-feed-model.md), Implemented, puts decisions you owe above requests you can fill, with activity and story cards in the community view. It renamed critical urgency to urgent.
- [ADR-068](ADR-068-community-page-information-architecture.md), Implemented: community Home shows the feed. [ADR-079](ADR-079-visual-design-system-v2.md), Implemented, retired the standalone request feed page, which it says broke these principles.
- [ADR-099](ADR-099-inventories-and-directed-requests.md), Implemented: private asks to borrow listed items stay out of browse surfaces and boosts.
- [ADR-102](ADR-102-live-membership-authorization.md) and [ADR-105](ADR-105-platform-admin-role.md), Implemented: boosting stays a community-level action, checked against current membership and limited to the request's own communities.
- [ADR-085](ADR-085-invited-arrival-and-edge-lifecycle.md), Implemented: trust distance through exchanges uses current connections between active members; shared-community and invitation paths stay. [ADR-082](ADR-082-reputation-disclosure-boundary.md), Implemented: only you see your exact reputation numbers; ranking still uses the strength of connections internally.

## For builders

> Trimmed in Sprint 149 for readability. Full earlier text: [ADR-053 at f32086f3](https://github.com/ravichavali/karmyq/blob/f32086f356330aef0b47aa94174efcb13e92f227/docs/adr/ADR-053-feed-design-philosophy.md)

### Context

Karmyq has two types of feeds: the community Browse feed (where members find open requests) and the dashboard Active tab (where members track their commitments). Both need design principles grounded in the platform's purpose — not borrowed from social media.

Early design discussions revealed a risk: feed UIs are tempting to build as infinite scrollers with engagement mechanics because that's the dominant mental model from consumer social products. This ADR establishes the principles that prevent that drift.

---

### Decision

Karmyq feeds are designed as **work surfaces, not scroll surfaces**. Every design decision flows from this principle.

#### 1. Purpose Determines Mechanics

The Browse feed exists to generate one action: someone offering help on an open request. Nothing else. Design choices must serve that action directly.

- No likes, reactions, or comments on feed items
- No follower counts or social graph metrics visible in the feed
- No trending or popular sections — these optimize for engagement, not help
- No infinite scroll by default — the feed ends when the actionable items end

#### 2. Priority Order

Feed items are ranked in this order:
1. Requests the user has been proposed for (admin-matched) — most specific, act now
2. Requests the user has an active offer on — track these
3. Community requests matching the user's skills and availability
4. All other open community requests

Algorithmic ranking (trust-weighted scoring, urgency, recency, skill match) operates within tier 3. Tiers 1 and 2 are absolute — they are never displaced by algorithmic ranking.

#### 3. Trust-Weighted Surfacing

Within the community request tier, requests are ranked by:
- **Trust distance**: requests from people 1–2 hops away in the trust graph surface higher
- **Skill match**: requests matching the viewer's listed skills
- **Urgency**: critical > high > medium > low
- **Recency**: newer requests preferred when other factors are equal
- **Admin boost**: a `+0.3` bonus applied after normalization for requests explicitly boosted by a community admin

Trust distance is computed from the social graph service. It biases the feed toward requests within the user's trusted network — but never hides requests from outside it.

#### 4. Admin Boost Is the Only Curation Signal

Community admins and moderators can boost a request for 48 hours. This is the only human curation mechanism. Boosted requests display a "Community Pick" badge in member feeds.

There is no algorithmic trending. There is no editor's picks. There is no engagement-weighted popularity. The only signal that a request is "featured" is an explicit, time-limited decision by a community admin or mod.

#### 5. The Feed Is Not a Social Graph

Karmyq has a trust graph and a social graph service. These are inputs to feed ranking, not outputs of it. The feed does not display:

- Mutual connections ("3 people you know helped this request")
- Social proof ("12 people viewed this")
- Follow/unfollow mechanics
- Notification-driven engagement loops

Trust is surfaced through matching quality, not social pressure.

#### 6. Empty States Are Not Failures

When a user has no actionable items in their feed, the empty state should:
- Confirm the platform is working (no hidden requests)
- Suggest next actions (update skills, join more communities, post a request)
- Not manufacture urgency or fake activity

An empty feed means the user has no open obligations, which is a good state.

---

### Consequences

**Positive:**
- Feed UIs are easier to reason about — no engagement metrics to track or optimize
- Members trust the feed because it shows what's real, not what's algorithmically amplified
- Admin boost creates accountability — boosts are explicit, time-limited, and visible
- Platform stays focused on help completion, not engagement metrics

**Negative:**
- No viral mechanics — the platform grows through trust and word of mouth, not algorithmic reach
- Feed may feel "sparse" to users accustomed to social media density — this is by design

**Neutral:**
- Future feed features (e.g., member availability signals, provider-mode filtering) should be evaluated against these principles before implementation
