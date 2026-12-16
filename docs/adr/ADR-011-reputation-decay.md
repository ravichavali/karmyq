# ADR-011: Reputation Decay System (Social Karma v2)
**Nav group**: trust-reputation
**Nav order**: 110

**Date**: 2025-12-29
**Status**: Implemented
**Amended**: 2026-12-11 (Sprint 152): status reconciled with the code; evidence in the status line and in `docs/superpowers/research/2026-12-11-adr-accuracy-audit.md`
**Amended**: 2026-12-16 (Sprint 155): ADR-112 makes the community karma setting effective (default 180 days; 0 disables decay). ADR-039 still governs the separate trust rating fade.
**Deciders**: Development Team
**Related**: services/reputation-service, docs/DEVELOPMENT_ROADMAP.md

## In plain words

We decided that karma, points for giving and getting help, should fade over time. The fade follows the community’s karma half-life, 180 days by default. After one half-life the contribution counts for half. A setting of zero keeps all of it.

Why it matters: the record worries about early joiners ruling forever, quiet members keeping high scores, and people hoarding karma. It wants recent helpfulness to count more than old help.

What it means for you: if you are a member, you keep your place by taking part, not by living on old points. The record admits a downside. People may ask "where did my karma go?" If you are a community steward, the record says each community can switch decay on or off and change the half-life.

Does it still hold? Yes, with the Sprint 155 changes in [ADR-112](ADR-112-community-decay-settings.md). ADR-112 makes the community karma setting effective (default 180 days; 0 disables decay). ADR-039 still governs the separate trust rating fade.

## For builders

> Trimmed in Sprint 149 for readability. Full earlier text: [ADR-011 at f32086f3](https://github.com/ravichavali/karmyq/blob/f32086f356330aef0b47aa94174efcb13e92f227/docs/adr/ADR-011-reputation-decay.md)

### Context

Karma/reputation systems often suffer from:
- Early adopters dominating forever
- Inactive users retaining high scores
- No incentive to keep helping
- "Karma hoarding" behavior

We needed a system where **recent helpfulness matters more than past contributions**.

### Decision

**Time-based karma decay using the community’s half-life; see ADR-112.**

#### Decay Formula

```javascript
current_karma = base_karma * (0.5 ^ (months_since_earned / 6))
```

**Example:**
- Earned 100 karma today → 100 karma
- After 6 months → 50 karma
- After 12 months → 25 karma
- After 18 months → 12.5 karma

#### Implementation

**Reputation Service (Port 3004):**
- Calculates decayed karma on-the-fly
- Stores `base_karma` and `earned_at` in database
- Returns `current_karma` (decay applied)

```sql
SELECT
  SUM(points * POW(0.5, EXTRACT(EPOCH FROM (NOW() - created_at)) / (6 * 30 * 24 * 60 * 60))) as current_karma
FROM reputation.karma_records
WHERE user_id = $1 AND community_id = $2;
```

#### Configurable Per Community

```javascript
{
  karma_decay_enabled: true,
  karma_decay_half_life_days: 180  // 0 disables decay
}
```

### Consequences

#### Positive

- **Fair**: Recent helpers rank higher than inactive veterans
- **Incentive**: Must keep helping to maintain score
- **Realistic**: Matches how human memory works
- **Prevents Hoarding**: Can't "retire" on old karma
- **Community Health**: Encourages ongoing participation

#### Negative

- **Query Complexity**: Decay calculation on every query
- **User Confusion**: "Where did my karma go?"
- **Migration**: Existing high-karma users will see drops
- **Performance**: More complex SQL queries

### Alternatives Considered

#### Alternative 1: No Decay (Permanent Karma)

- **Why rejected**: Creates permanent hierarchies, discourages new helpers

#### Alternative 2: Hard Expiration (Delete After X Months)

- **Why rejected**: Too harsh, loses all history

#### Alternative 3: Linear Decay

- **Why rejected**: Exponential decay more realistic (half-life model)

### References

- Reputation service: `services/reputation-service/src/services/karmaService.ts`
- Decay preview: `services/community-service/src/routes/settings.ts`
- Database: `infrastructure/postgres/init.sql` (karma_records table)
