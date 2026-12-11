# ADR-041: Two-Layer Mutual Aid + Professional Services
**Nav group**: requests-matching
**Nav order**: 60

**Status**: Implemented (`89d2cbe2`, 2026-02-27)
**Amended**: 2026-12-11 (Sprint 152): status reconciled with the code; evidence in the status line and in `docs/superpowers/research/2026-12-11-adr-accuracy-audit.md`
**Date**: 2026-02-27
**Supersedes**: —
**Related**: ADR-042 (Provider Trust Score), ADR-095 (Authenticated Provider Directory and Reach-Gated Standing)

> **Note (Sprint 125, 2026-08-17) — narrowed by [ADR-095](ADR-095-authenticated-provider-directory-and-reach-gated-standing.md), NOT superseded.**
> Two clauses below have moved:
> - **"Publicly visible" is now "visible to any authenticated user."** The directory routes require
>   auth. It is still global, not community-gated — cross-community discovery is the point.
> - **Self-registration is unchanged.** Community standing gates a provider's *reach* into a
>   community, never their ability to register or appear in the global directory.
>
> Everything else in this ADR — the two-layer separation of karma and paid services — stands as written.

## In plain words

The record decided that Karmyq would have two layers. Layer 1 is mutual aid, a gift economy. Members earn karma, points for giving and getting help, inside their communities. Layer 2 is professional services: people who work for pay, such as rickshaw operators, handypeople and tutors. Any signed-in user could create a provider profile. Layer 2 would involve no karma. Prices would be advisory, a free-text note, and Karmyq would never process payment or take a cut. Trust would come from star ratings and a completion record. [ADR-042](ADR-042-provider-trust-score.md) scores it, apart from mutual-aid trust. A community could switch provider listings on and set a minimum personal trust score. That score measures how much a community can rely on you as a neighbour.

Why it matters: the record says mixing the layers would corrupt both. Karma would lose its gift meaning, and paid providers would be held to community access rules.

What it means for you: you could find a provider without joining a community, or register as one yourself.

Does it still hold? The record is marked Implemented and narrowed by [ADR-095](ADR-095-authenticated-provider-directory-and-reach-gated-standing.md), not superseded. Its Sprint 125 note says ADR-095 changes "publicly visible" to visible to any signed-in user, and registering stays open to anyone. ADR-095 is marked Implemented. It makes a community's listing switch, minimum personal trust score and allowed kinds of service decide which providers its own list shows. An unknown score counts as 0. Other records:

- [ADR-092](ADR-092-agpl-licensing-and-manifesto-audit.md), marked Implemented, records that the community listing settings shipped but were not enforced, and that open registration was deliberate.
- [ADR-073](ADR-073-provider-community-linkup.md), marked Implemented, lists providers you share a community with first.
- [ADR-082](ADR-082-reputation-disclosure-boundary.md), marked Implemented, keeps opted-in public provider ratings as an exception to hiding exact numbers.

## For builders

> Trimmed in Sprint 149 for readability. Full earlier text: [ADR-041 at f32086f3](https://github.com/ravichavali/karmyq/blob/f32086f356330aef0b47aa94174efcb13e92f227/docs/adr/ADR-041-two-layer-mutual-aid-services.md)

### Context

Karmyq is a mutual aid platform built on a gift economy: karma, reciprocity, community scoping. But real neighborhoods also contain people who *do* provide services for pay — rickshaw operators, handypeople, tutors. These providers benefit from the same coordination infrastructure (matching, messaging, community context) without fitting the karma model.

The two systems don't conflict if kept clearly separate. Mixing them would corrupt both: karma would lose its gift-economy meaning, and paid providers would be awkwardly constrained by community access rules.

---

### Decision

Karmyq adopts a **two-layer model**:

#### Layer 1 — Mutual Aid (existing)
- Karma-based, gift economy
- Community-scoped (village model)
- Trust via ADR-037 personal trust score
- Request/match/feedback loop

#### Layer 2 — Professional Services (new)
- No karma earned or spent
- Publicly visible (not community-gated) — a rickshaw stand serves the neighborhood, not one community
- Trust via star ratings + completion record (ADR-042), separate from Layer 1 trust
- Advisory pricing only: `pricing_notes` free text; Karmyq never processes payment
- Self-registration: any user can create a provider profile
- Planned coordination, not instant dispatch

---

### Key Design Decisions

#### Public visibility
Provider profiles are publicly visible without community membership. A neighborhood service provider shouldn't require someone to join a community to discover them.

#### No karma
Karmyq is coordination infrastructure for Layer 2, not a marketplace. Awarding karma for paid work would conflate gift giving with commercial exchange.

#### Advisory pricing
`pricing_notes` is free text ("~500/hr negotiable"). Karmyq never processes or validates pricing, never takes a cut.

#### Generic base + typed extensions
`provider_profiles` stores generic fields (display_name, bio, service_type, pricing_notes). `provider_ride_details` is the Phase 1 extension for ride providers. Tradespeople and tutors get their own extension tables in Phase 2.

#### Self-registration
Any authenticated user can create a provider profile. Communities can gate visibility with `provider_services_enabled` and `provider_min_personal_trust_score`.

---

### Database Tables

```sql
requests.provider_profiles         -- Generic base (all service types)
requests.provider_ride_details     -- Ride-specific extension (Phase 1)
reputation.provider_reviews        -- Stars + text, tied to match_id
reputation.provider_trust_scores   -- Computed cache (ADR-042 formula)
```

---

### API Endpoints

| Service | Method | Path | Auth |
|---------|--------|------|------|
| request-service | GET | `/requests/providers` | Public |
| request-service | GET | `/requests/providers/:id` | Public |
| request-service | POST | `/requests/providers` | Required |
| request-service | PUT | `/requests/providers/:id` | Owner only |
| request-service | DELETE | `/requests/providers/:id` | Owner only |
| reputation-service | POST | `/reputation/provider-reviews` | Required |
| reputation-service | GET | `/reputation/provider-trust/:id` | Public |
| reputation-service | GET | `/reputation/provider-reviews/:id` | Public |

---

### Consequences

**Positive**
- Clear separation prevents karma inflation from commercial activity
- Public profiles serve the neighborhood without community join friction
- Generic + extension table pattern scales to new service types without schema migration

**Negative / Risks**
- Two trust systems (ADR-037 personal trust vs ADR-042 provider trust) require clear UI differentiation
- No payment processing means Karmyq can't arbitrate disputes about pricing

---

### Phase 2 Notes

- `provider_tradesperson_details` (tools, licenses, service area)
- `provider_tutor_details` (subjects, level, format)
- Community-level provider discovery (surface in community search)
