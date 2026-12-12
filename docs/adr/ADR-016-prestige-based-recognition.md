# ADR-016: Prestige-Based Recognition System
**Nav group**: trust-reputation
**Nav order**: 120

**Date**: 2025-12-29
**Status**: Implemented (partial: Phase 1 badges, `6e5d4d7a` Sprint 14, written since Sprint 134; Phase 2 and Phase 3 not built)
**Amended**: 2026-12-12 (Sprint 153): status re-checked against the code at `a36684b1`; evidence in the status line and in *Status re-check (Sprint 153)* below
**Deciders**: Development Team
**Related**: ADR-011 (Reputation Decay), docs/philosophy/prestige-systems.md

## In plain words

We decided to recognise people for what they contribute, not for how many points they collect. Karma means points for giving and getting help. The record names five kinds of recognition: the Connector, the Reliable, the Teacher, the Catalyst and the Caregiver. The record plans for members to nominate each other and tell the story of what the person did. The record says recognition fades unless you keep contributing, with a six-month half-life like karma.

Why it matters: the record says points reward collecting, while recognition from peers is harder to game. It also says high recognition brings more duty, not more privilege. You are expected to help, to mentor newcomers and to take part in governance.

What it means for you: as a member, the record's Phase 1 gives you thank-yous, appreciation posts and simple badges. Its amendment says no screen shows a badge yet. As a community steward, the record plans for recognition, together with how recently someone contributed, to weigh in community decisions.

Does it still hold? Partly. The record is marked Implemented in part. Phase 1 was built in Sprint 14. A Sprint 134 amendment says no badge was actually written until that sprint fixed a bug. No notification announces a badge, and no screen shows one. Phase 2 (nominations, stories and weighted decisions) has not been built. We found no later record that changes it. It is related to [ADR-011](ADR-011-reputation-decay.md), which fades karma the same way.

## For builders

> Trimmed in Sprint 149 for readability. Full earlier text: [ADR-016 at f32086f3](https://github.com/ravichavali/karmyq/blob/f32086f356330aef0b47aa94174efcb13e92f227/docs/adr/ADR-016-prestige-based-recognition.md)

### Context

Traditional karma/reputation systems often create extractive dynamics (accumulation-focused) rather than generative ones (contribution-focused). We need a recognition system that:
- Rewards ongoing contribution, not just accumulation
- Creates intrinsic motivation through social recognition
- Prevents gaming and status competition
- Reflects cultural evolution research on prestige systems

Joseph Henrich's work in "The Secret of Our Success" shows that prestige-based systems (freely conferred deference based on contribution) were crucial for human cultural evolution, unlike dominance (power through force).

### Decision

**Implement prestige-based recognition system inspired by anthropological gift economies.**

#### Prestige Categories

**The Connector**
- Introduces people who can help each other
- Organizes community events and gatherings
- Facilitates cross-community relationships
- Badge: "Bridge Builder"

**The Reliable**
- Consistently follows through on commitments
- Available during community emergencies
- Maintains tools/resources for community use
- Badge: "Steady Hand"

**The Teacher**
- Shares skills and knowledge freely
- Mentors newcomers to the community
- Creates learning opportunities
- Badge: "Wisdom Keeper"

**The Catalyst**
- Initiates community improvements and projects
- Turns ideas into reality through organizing
- Mobilizes community action
- Badge: "Community Architect"

**The Caregiver**
- Provides emotional support during difficult times
- Checks on vulnerable community members
- Creates inclusive, welcoming environment
- Badge: "Heart of the Community"

#### Recognition Mechanics

**Peer Nomination**: Community members nominate others for prestige categories
**Story-Based**: Recognition includes specific stories of contribution
**Rotating Focus**: Different prestige categories highlighted seasonally
**Temporal**: Prestige requires ongoing contribution (6-month half-life like karma)

#### The Humility Principle

High prestige comes with **greater responsibility**, not greater privilege:
- More responsibility to help others
- Expectation to mentor newcomers
- First call for community emergencies
- Obligation to participate in governance

#### Prestige-Weighted Governance

- Community decisions weighted by prestige + recency of contribution
- Prevents new member manipulation while avoiding entrenched oligarchy
- Transparent calculation visible to all members

### Consequences

#### Positive

- **Intrinsic Motivation**: Social recognition more powerful than points
- **Anti-Gaming**: Story-based recognition harder to manipulate
- **Cultural Transmission**: Communities learn what they value through recognition
- **Sustainable Leadership**: Rotating prestige prevents burnout
- **Virtuous Cycle**: Pursuing prestige benefits everyone

#### Negative

- **Popularity Contest Risk**: Could favor charismatic over genuinely helpful
- **Exclusion Risk**: Newcomers may feel intimidated by high-prestige members
- **Gaming Potential**: People may perform "visible help" over quiet support
- **Implementation Complexity**: Requires cultural design, not just code

### Alternatives Considered

#### Alternative 1: Pure Karma Points

- **Why rejected**: Encourages accumulation, not contribution; can be gamed

#### Alternative 2: No Recognition System

- **Why rejected**: Lacks intrinsic motivation; doesn't reward consistent contributors

#### Alternative 3: Algorithmic Reputation

- **Why rejected**: Black-box calculations; doesn't tell stories; centralized

### Implementation Notes

#### Phase 1: Basic Recognition (v9.0)
- Thank-you system for completed exchanges
- Community-visible appreciation posts
- Simple badges for consistent participation

#### Phase 2: Prestige Categories (v10.0)
- Peer nomination system
- Story collection for each badge
- Prestige-weighted governance

#### Phase 3: Cultural Evolution (v11.0+)
- Community-specific prestige norms
- Cross-community prestige transfer
- Recognition rituals and ceremonies

#### Database Schema

```sql
CREATE TABLE reputation.prestige_categories (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(100) NOT NULL,
    description TEXT,
    badge_icon VARCHAR(50),
    community_id UUID REFERENCES communities.communities(id)
);

CREATE TABLE reputation.prestige_nominations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    nominee_id UUID NOT NULL REFERENCES auth.users(id),
    nominator_id UUID NOT NULL REFERENCES auth.users(id),
    category_id UUID NOT NULL REFERENCES reputation.prestige_categories(id),
    story TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE reputation.prestige_awards (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES auth.users(id),
    category_id UUID NOT NULL REFERENCES reputation.prestige_categories(id),
    awarded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMP, -- 6-month half-life
    story_ids UUID[] -- Array of nomination story IDs
);
```

### References

- Henrich, J. "The Secret of Our Success" (2015)
- Potlatch systems (Pacific Northwest indigenous cultures)
- Big Man systems (Melanesian cultures)
- Gift economy research (Marcel Mauss, Lewis Hyde)

### Amendment — Sprint 134 BUG-077: Phase 1 badges are written (2026-10-29)

Phase 1 was marked implemented in Sprint 14, but no badge was ever written. Migration 024 created the table with
`CREATE TABLE IF NOT EXISTS`, and an older `reputation.badges` (2025, with `name VARCHAR(255) NOT NULL`) already
existed, so 024 only added `badge_type`, `community_id` and the `(user_id, badge_type)` key. The insert supplied no
`name`, so it failed on every completion, and the failure also aborted the rest of the completion job (BUG-077).

From Sprint 134 the insert supplies a display name for each Phase 1 type (`BADGE_NAMES` in
`services/reputation-service/src/services/badgeService.ts`), and a badge failure no longer fails the job. There was no
backfill: a helper's next completed exchange awards every badge whose threshold their history already crossed, dated
at that award. No notification announces a badge, and no screen shows one yet.

### Status re-check (Sprint 153)

Re-read at `a36684b1` (2026-12-12). Phase 1 badges: `6e5d4d7a` (Sprint 14) added them, and
`services/reputation-service/src/services/badgeService.ts` writes them since the Sprint 134 fix above. No frontend
component reads them (the one that did, `OfferItem.tsx`, had no importer and Sprint 153 deleted it). Phase 2 has no
code: no peer nomination or story for recognition exists. Split and fusion votes carry a `prestige_weight`, but it is
taken from the voter's trust score (`services/community-service/src/routes/fusions.ts:194`), not from recognition.
Phase 3 has no code.
