# ADR-046: Trust Model Evolution
**Nav group**: trust-reputation
**Nav order**: 90

**Status**: Implemented
**Date**: 2026-03-19
**Deciders**: Platform team
**Relates to**: ADR-037 (Multi-Signal Trust Score), ADR-040 (Community Trust Score), ADR-043 (Three-Score Model)

## In plain words

We decided that the settings behind trust can adjust themselves to what really happens. Before, they stayed fixed after a community was set up. The record names these settings. One is how much repeat help counts (depth). One is how much helping many people counts (breadth). One is a starting assumption about people from other communities. The record builds on the trust scores in [ADR-037](ADR-037-multi-signal-trust-score.md), [ADR-040](ADR-040-community-trust-score.md) and [ADR-043](ADR-043-three-score-model.md).

Why it matters: the record says a community can drift away from its first settings without anyone noticing. It also says people with good experiences elsewhere had no way to show that in their trust model.

What it means for you: if you are a member, the record made adjusting your own settings opt-in. A later record, [ADR-047](ADR-047-community-evolution-engine.md), made it on by default: you consent when you create your account, and you can opt out. The record says each change is logged. The guiding rule is accuracy over direction. High trust is not better than low trust. An accurate low-trust model is healthier than an inaccurate high-trust one. If you are a community steward, the record says community settings can drift too, through ADR-047's engine. That is on by default as well.

Does it still hold? The record is marked Implemented. It says the three-sprint plan was complete as of Sprint 32. It lists known limits from Sprint 30. Its notes say one of them, personal settings not yet affecting shown scores, was wired in during Sprint 32. ADR-047 is the one later record that changes it, as described above.

## For builders

> Trimmed in Sprint 149 for readability. Full earlier text: [ADR-046 at f32086f3](https://github.com/ravichavali/karmyq/blob/f32086f356330aef0b47aa94174efcb13e92f227/docs/adr/ADR-046-trust-model-evolution.md)

### Context

Trust parameters (depth/breadth weights, carry factor, decay) are currently configured once at community setup and remain static. This means users with consistently positive cross-community experiences have no way to reflect that in their trust model. Communities whose actual behavior diverges from their initial config drift silently.

### Decision

Introduce a bidirectional trust evolution system with three layers:

1. **Sprint 30 — Individual layer**: per-user trust config table (`reputation.user_trust_configs`) with opt-in auto-evolution. Five behavioral signals nudge parameters. An audit log (`reputation.user_trust_evolution_log`) tracks every adjustment.

2. **Sprint 31 — Community evolution**: aggregate individual signals to drive community-level config drift.

3. **Sprint 32 — Fractal feed interface**: feed and request ranking use blended `(user_personal, community, blend_factor)` weights.

### Core Principle

**Accuracy over direction.** The system calibrates toward what is real for this user or community. High cross-community trust is not better than low cross-community trust. An accurate low-trust model is healthier than an inaccurate high-trust model. Trust grows on honest foundations.

### New Parameter: `cross_community_prior`

A Bayesian prior (0.05–0.95, default 0.50) representing the starting trust assumption for people from other communities, before interaction history exists. Distinct from depth/breadth weights (which measure interaction patterns). Calibrates based on actual experience, in either direction.

### Known Limitations (Sprint 30)

- `getUserEffectiveParams()` exists but is not yet wired into `updateTrustScore()` — individual parameters don't yet affect displayed scores. Wired in Sprint 32.
- Cross-community membership check uses current membership, not historical. A user who left a community after submitting feedback will be classified as cross-community. Acceptable approximation for Sprint 30.
- 7-day cooldown is application-level, not DB-level. Duplicate nudges during concurrent events are bounded-harmless (clamped to same value at bound).

### Evolution Signals

| Signal | Code path | What it calibrates |
|--------|-----------|-------------------|
| `cross_community_positive_feedback` | Inline, `POST /feedback` | `cross_community_prior` +0.02, `breadth_weight` +0.01 |
| `cross_community_negative_feedback` | Inline, `POST /feedback` | `cross_community_prior` −0.02 |
| `cross_community_match_completed` | `match_completed` event | `cross_community_prior` +0.01 |
| `repeat_interaction_same_person` | `match_completed` event | `depth_weight` +0.01 |
| `diverse_community_interactions` | `match_completed` event | `breadth_weight` +0.02, `cross_community_prior` +0.01 |

### Implementation Notes

The three-sprint arc is complete as of Sprint 32 (2026-03-20):
- **Sprint 30** — Individual trust config + evolution engine + history report deployed
- **Sprint 31** — Community Evolution Engine deployed (ADR-047)
- **Sprint 32** — Fractal Feed deployed: `updateTrustScore()` uses evolved `depth_weight`/`breadth_weight` from `getCachedEffectiveParams()`; curated feed uses `cross_community_prior` for null-degree requesters; global opt-out toggle available in trust page UI; Redis cache (TTL 4h) for effective params.
