# ADR-040: Community Trust Score
**Nav group**: trust-reputation
**Nav order**: 60

**Status**: Implemented
**Date**: 2026-02-27
**Author**: Karmyq Core Team

## In plain words

We decided that a community gets its own trust score, from 0 to 100, next to the personal trust score in [ADR-037](ADR-037-multi-signal-trust-score.md). It measures how reliably a community does mutual aid. It has three parts. Member quality is worth up to 40 points and comes from the average trust of members active in the last 90 days. Bonding is worth up to 30 points and shows how well members help each other. Bridging is worth up to 30 points and shows how much the community helps people across community lines.

Why it matters: before this, someone judging an unfamiliar community had no signal to go on.

What it means for you: if you run a community, you can set how much bonding and bridging count. The record's default is 0.60 for bonding and 0.40 for bridging.

Does it still hold? The record is marked Implemented. Its visibility section says trust scores are public. A later record, [ADR-082](ADR-082-reputation-disclosure-boundary.md), changed that. It says your exact reputation numbers are private to you. It also says community totals appear only when at least five different members make them up. [ADR-045](ADR-045-network-cohesion-score.md) adds a separate score and keeps this one unchanged.

## For builders

> Trimmed in Sprint 149 for readability. Full earlier text: [ADR-040 at f32086f3](https://github.com/ravichavali/karmyq/blob/f32086f356330aef0b47aa94174efcb13e92f227/docs/adr/ADR-040-community-trust-score.md)

### Context

Karmyq computes trust scores for individual users (ADR-037), but communities themselves have no trust signal. A user considering whether to post a request in a new community — or whether to trust an offer from a member of an unfamiliar community — has no way to assess the community's reliability as a mutual aid network.

Communities vary in how they operate: some are tightly-knit groups focused on helping their own members (bonding social capital), others are open networks that reach across community lines to help anyone (bridging social capital). Putnam's distinction (from "Bowling Alone") is the framework: **bonding capital** deepens ties within a group, while **bridging capital** creates connections across groups. The individual trust formula (ADR-037) already reflects this via `depth_weight` (bonding) and `breadth_weight` (bridging). This ADR applies the same principle at the community level.

### Decision

Introduce a **Community Trust Score** (0–100) that measures how reliably a community fulfills its mutual aid purpose. The score has three components:

#### 1. Member Quality (40 pts)

The average trust score of members who have been active in the last 90 days. Measures: *are the people in this community trustworthy?*

```
member_quality_score = (avg_member_trust_score / 100) × 40
```

#### 2. Bonding Score (up to 30 pts, scaled by bonding_weight)

Internal cohesion — how well the community helps *each other*.

Two sub-signals:
- **Completion rate**: % of matched requests completed in the last 90 days
- **Retention rate**: % of members with 2+ completed interactions ever

```
bonding_raw = completion_rate × 0.5 + retention_rate × 0.5
bonding_score = bonding_raw × bonding_weight × 30
```

#### 3. Bridging Score (up to 30 pts, scaled by bridging_weight)

External reach — how much the community engages *across* community lines.

Two sub-signals:
- **Cross-community interaction rate**: fraction of interactions involving members from other communities
- **External help rate**: fraction of help provided to people outside this community

```
bridging_raw = cross_community_rate × 0.5 + external_help_rate × 0.5
bridging_score = bridging_raw × bridging_weight × 30
```

#### Final Formula

```
community_trust_score = clamp(0, 100, member_quality_score + bonding_score + bridging_score)
```

#### Community Configuration

Communities control the bonding/bridging balance via two configurable weights (new columns in `communities.community_configs`):

| Field | Default | Meaning |
|-------|---------|---------|
| `community_trust_bonding_weight` | 0.60 | Weight toward internal cohesion |
| `community_trust_bridging_weight` | 0.40 | Weight toward external reach |

Weights are independent (not required to sum to 1.0), consistent with ADR-037's approach to depth/breadth weights.

**Example configurations**:
- Neighborhood mutual aid group: `bonding=0.8, bridging=0.2`
- Open cross-community helpdesk: `bonding=0.3, bridging=0.7`
- Default (balanced): `bonding=0.6, bridging=0.4`

### Consequences

#### Positive
- Communities have a trust signal visible to members and potential members
- The bonding/bridging distinction prevents communities from being penalized for being either highly internal or highly external — both are valid
- Configurable weights let community admins tune to their identity
- The 90-day window ensures the score reflects current community health, not historical activity
- Scores are computed daily (alongside existing health metrics) — no new cron infrastructure needed

#### Negative / Trade-offs
- Member quality score (40%) means a community of high-trust users scores well even with low activity — acceptable because trustworthy members are a key community asset
- Cross-community interaction rate approximation may undercount bridging in multi-community requests — acceptable for Phase 1

### Implementation

The `reputation.community_trust_scores` table and the new config columns live in `infrastructure/postgres/migrations/021-community-trust-scores.sql`.
Code: `communityTrustDb.ts` (`getCommunityTrustScore()`, `upsertCommunityTrustScore()`) and `communityTrustService.ts`
(`calculateCommunityTrustScore()`, `calculateAllCommunityTrustScores()`) in `services/reputation-service`; wired into the daily
cron in `healthMetricsService.ts`.

**Endpoint**: `GET /reputation/community-trust/:communityId`

Returns:
```json
{
  "community_id": "...",
  "score": 72,
  "member_quality_score": 30,
  "bonding_score": 25,
  "bridging_score": 17,
  "active_member_count": 14,
  "last_calculated": "2026-02-27T..."
}
```

### Visibility Decision (Resolved — Sprint 17)

Trust scores are **public signals** — visible to anyone who interacts with a user or community.

**Shown publicly:**
- Provider profile pages: trust score visible to anyone browsing providers
- Match context: both requester and helper see each other's trust score on match cards
- Community admin views: admins see member trust scores
- Community discovery: community trust score shown on community cards (helps prospective members evaluate communities)

**Not shown:**
- General member directory (avoids stigmatizing new or low-activity members)
- Feed items (keeps the feed reputation-neutral)

**Rationale:** Mutual aid depends on informed consent. When someone accepts help from a stranger, they deserve signal about that person's track record. This mirrors how trust works in real-world community networks — reputation is inherently social and visible.

### Open Questions (Phase 3)

1. **Minimum activity floor**: Should communities with fewer than N active members (e.g. 3) be excluded from scoring? (Deferred — not blocking provider leaderboard)
2. **Trust decay for communities**: Should inactive communities see their score decay over time (similar to individual trust)? (Deferred)
