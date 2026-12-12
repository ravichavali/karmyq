# ADR-019: Referral Chain Trust System
**Nav group**: community-scale
**Nav order**: 30

**Date**: 2025-12-29
**Status**: Implemented (Phase 1 — invitation tracking and trust path integration)
**Amended**: 2026-12-11 (Sprint 152): plain words now name the open bug BUG-117 in `docs/BUGS.md`; the decision is unchanged
**Amended**: 2026-12-12 (Sprint 153): [ADR-111](ADR-111-member-data-disclosure.md) sets who sees the inviter (the member, the inviter and the community's admins); the referral tables and endpoints below were never built; see *Sprint 153 amendment*
**Deciders**: Development Team
**Related**: ADR-010 (JWT Multi-Community Auth), ADR-016 (Prestige Recognition)

## In plain words

We decided that new members would be vouched for by existing members. The record's reason: open platforms attract bad actors.

The record describes growth in waves from a founding group of 5 to 7 people. To refer someone, you would need three months of membership, five finished exchanges and a prestige score above baseline. Prestige is recognition for contributions ([ADR-016](ADR-016-prestige-based-recognition.md)). You could have at most 2 to 3 active referrals. If the person you vouched for earns negative karma in their first six months, your karma would drop by 20 percent. Karma means points for giving and getting help.

What it means for you: if you invite someone, you would stand behind them for six months. If you are invited, the record said your voucher stays private. Any member could flag a referral. A flagged referral would need 3 existing members to vouch, and the community could reject it by majority vote.

Does it still hold? In part. The Status marks the first phase as implemented: invitation tracking and trust path integration. A trust path shows how two members are connected. Later phases, such as shared reputation, the community veto and gradual privileges, are not marked built. Under [ADR-111](ADR-111-member-data-disclosure.md), accepted in Sprint 153 and not yet deployed, only the member, the inviter and the community's admins see who invited a member. Before it, anyone signed in could see it (BUG-117 in [BUGS.md](../BUGS.md)).

[ADR-085](ADR-085-invited-arrival-and-edge-lifecycle.md) changed how an invitation counts: it records who introduced you and is not trust. It kept chains of who invited whom in trust paths. [ADR-082](ADR-082-reputation-disclosure-boundary.md) keeps exact karma visible only to its owner, so only the voucher would see the karma drop. [ADR-102](ADR-102-live-membership-authorization.md)'s Sprint 147 amendment, marked Implemented, lets any current active member create an invitation code. It sets no three-month or five-exchange requirement.

## For builders

> Trimmed in Sprint 149 for readability. Full earlier text: [ADR-019 at f32086f3](https://github.com/ravichavali/karmyq/blob/f32086f356330aef0b47aa94174efcb13e92f227/docs/adr/ADR-019-referral-chain-trust.md)

### Context

Open community platforms face the "bad actor" problem. Traditional solutions:
- Centralized KYC/identity verification (privacy invasive, excludes marginalized)
- Algorithmic risk scoring (black box, discriminatory)
- Zero-trust design (assumes everyone is malicious, creates hostile environment)

Karmyq's philosophy: **people are fundamentally good**. We need safeguards that protect vulnerable members without recreating surveillance systems.

### Decision

**Implement referral chain accountability where new members are vouched for by existing members.**

#### Referral Chain Model

**Seed Group (Founders)**:
- 5-7 trusted individuals who start the community
- High trust, shared vision, in-person relationships
- Responsible for setting culture and initial norms
- Each can invite 2-3 people in first wave

**Wave-Based Growth**:
```
Wave 1 (Seed): 5-7 people (founders)
Wave 2: 10-21 people (2-3 invites each)
Wave 3: 20-63 people (2-3 invites each)
Wave 4: 40-189 people (2-3 invites each)
```

**Referral Requirements**:
- Must be community member for 3+ months
- Must have completed 5+ successful exchanges
- Must have prestige score above baseline
- Limited to 2-3 active referrals at a time

#### Accountability Chain

**Vouching Commitment**:
```javascript
{
  referrerId: "alice-uuid",
  refereeId: "bob-uuid",
  communityId: "portland-tools",
  vouchStatement: "Bob is my neighbor of 5 years. He's reliable and kind.",
  dateVouched: "2025-01-15",
  accountabilityPeriod: 6, // months
  status: "active"
}
```

**Voucher Responsibilities**:
- Introduce referee to community norms
- Available to answer referee's questions for first 3 months
- Share reputation risk if referee behaves harmfully (first 6 months)
- Help resolve conflicts involving referee

**Shared Reputation**:
- If referee accumulates negative karma, voucher's karma affected (-20%)
- Encourages vouchers to truly know who they're inviting
- Reputational risk, not permanent penalty
- Fades after 6-month accountability period

#### Protection Mechanisms

**Progressive Trust**:
- New members start with limited privileges
- Can make basic requests after 1 exchange
- Can access higher-stakes requests after 5 exchanges
- Full privileges after 3 months + positive karma

**Community Veto**:
- Any member can flag a concerning referral
- Flagged referrals require 3 existing members to vouch
- Community can reject referral by majority vote
- Transparent process visible to all members

**Referral Suspension**:
- If 2+ referees cause problems, voucher loses referral privileges (temporary)
- Requires community review to restore
- Prevents serial bad vouching

#### Privacy Considerations

**What's Visible**:
- That you were referred (not by whom, unless you choose to share)
- Number of successful referrals you've made
- Your own referral chain (who you vouched for)

**What's Private**:
- Your voucher's identity (unless they choose to reveal)
- Specific vouch statements (only to admins if needed)
- Referral rejection reasons (only to voucher)

### Consequences

#### Positive

- **Natural Accountability**: Vouchers have skin in the game
- **Quality Over Quantity**: Slower growth ensures cultural coherence
- **Trust Scaffold**: Chain of personal relationships extends trust
- **Protects Vulnerable**: Bad actors less likely to gain access
- **Community Ownership**: Members decide who joins

#### Negative

- **Slow Growth**: Limited to exponential waves, not viral
- **Exclusion Risk**: May recreate homogeneous social networks
- **Voucher Pressure**: Fear of reputation loss may prevent healthy invites
- **Gaming Potential**: Coordinated bad actors could vouch for each other

### Alternatives Considered

#### Alternative 1: Open Registration

- **Why rejected**: Vulnerable to bad actors; loses cultural coherence

#### Alternative 2: Admin-Only Approval

- **Why rejected**: Centralized gatekeeping; doesn't scale; creates power imbalance

#### Alternative 3: Algorithmic Screening

- **Why rejected**: Black box; discriminatory; violates "people are good" principle

#### Alternative 4: Paid Membership

- **Why rejected**: Excludes low-income; commercializes relationships

### Implementation Notes

#### Phase 1: Basic Referrals (v9.0)
- Invitation code system
- Track who invited whom
- Display referral chain in profile

#### Phase 2: Accountability (v10.0)
- Shared reputation during accountability period
- Community veto process
- Progressive trust for new members

#### Phase 3: Advanced Features (v11.0+)
- Referral analytics (diversity metrics)
- Automated privilege escalation
- Cross-community referral transfer

#### Database Schema

```sql
CREATE TABLE communities.referrals (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    community_id UUID NOT NULL REFERENCES communities.communities(id),
    referrer_id UUID NOT NULL REFERENCES auth.users(id),
    referee_id UUID NOT NULL REFERENCES auth.users(id),
    vouch_statement TEXT,
    vouch_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    accountability_end_date TIMESTAMP, -- vouch_date + 6 months
    status VARCHAR(50) DEFAULT 'active', -- active, completed, suspended
    shared_reputation_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE communities.referral_flags (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    referral_id UUID NOT NULL REFERENCES communities.referrals(id),
    flagger_id UUID NOT NULL REFERENCES auth.users(id),
    reason TEXT NOT NULL,
    flagged_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    resolved BOOLEAN DEFAULT FALSE,
    resolution TEXT
);

CREATE TABLE communities.invitation_codes (
    code VARCHAR(20) PRIMARY KEY,
    community_id UUID NOT NULL REFERENCES communities.communities(id),
    created_by UUID NOT NULL REFERENCES auth.users(id),
    max_uses INTEGER DEFAULT 1,
    current_uses INTEGER DEFAULT 0,
    expires_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

#### API Endpoints

```typescript
// POST /communities/:id/referrals
{
  "email": "bob@example.com",
  "vouchStatement": "Bob is my neighbor...",
  "sendInviteEmail": true
}

// GET /communities/:id/referrals/my-chain
{
  "referredBy": "alice-uuid",
  "myReferrals": ["bob-uuid", "carol-uuid"],
  "accountabilityActive": true,
  "referralsRemaining": 1
}

// POST /communities/:id/referrals/:referralId/flag
{
  "reason": "Concerning behavior in first interaction..."
}
```

#### UI Components

**Referral Modal**:
- Explain accountability commitment
- Write vouch statement
- Preview invitation email
- Confirm understanding of shared reputation

**Referral Chain Visualization**:
- Tree diagram showing your referral network
- Badges for successful referrals
- Accountability period countdown

### References

- Six degrees of separation research
- Social network theory (strong vs weak ties)
- Dunbar's Number and referral chains
- Vouching systems in mutual credit networks
- Traditional apprenticeship models

### Sprint 153 amendment (2026-12-12): who sees the inviter

[ADR-111](ADR-111-member-data-disclosure.md) decisions 2 and 5 replace *Privacy Considerations* above where they differ:

- A member's inviter (`invited_by`, `invited_by_name`) goes to that member, to the inviter, and to the community's
  live admins (maintainer decision D2). Moderators and other members do not see it. There is no share or hide setting.
- The invitee sees who invited them on the invitation preview, and the inviter sees whom they invited in their own
  invitation list (P5).
- A connection path shown in context ([ADR-084](ADR-084-context-bound-connection-visibility.md) as amended by ADR-111)
  can carry invitation-chain names, because the maintainer chose that a requester sees the full path to each offerer.
- The `communities.referrals`, `communities.referral_flags` and `communities.invitation_codes` tables and the
  `/communities/:id/referrals` endpoints in *Implementation Notes* were never built. Invitations live in
  `auth.user_invitations` and social-graph's `/invitations` routes. BUG-117 is fixed by this sprint.
