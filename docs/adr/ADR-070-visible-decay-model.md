# ADR-070: Visible Decay Model (decay tiers + re-warming nudge)
**Nav group**: trust-reputation
**Nav order**: 230

**Status**: Implemented
**Date**: 2026-06-07
**Sprint**: 90
**Version**: 10.14.0

## In plain words

We decided that members should be able to see a bond fade. A bond is the connection between two members. Under [ADR-056](ADR-056-intrinsic-trust-decay.md), bonds already faded in the math. But a bond about to vanish looked the same as a strong one until it was gone.

This record sorts every bond into one of four tiers by how close it is to being deleted. The cutoff is the strength below which a community's cleanup job deletes a bond. A bond at 3 times the cutoff or more is strong. From 2 to 3 times it is warm. From 1.3 to 2 times it is fading. From 1 to 1.3 times it is nearly forgotten. The lines and faces that show a bond get fainter as it moves down the tiers. Nearly forgotten is only the name of the last tier. It describes a bond, not erased words. Erasing words is a separate step in [ADR-069](ADR-069-data-retention-and-forgetting.md). For bonds in that tier, Karmyq shows a gentle nudge to reconnect. The nudge is easy to ignore, on purpose. Your profile also shows what is held and what is fading.

What it means for you: if you step away, you can see your bonds fade and reconnect before they go. The tiers are fixed, and the record says communities cannot tune them yet, beyond the cutoff.

Does it still hold? Partly. The record is marked Implemented. When it was written, the server sent each bond's exact weight, cutoff and tier. [ADR-082](ADR-082-reputation-disclosure-boundary.md), dated later, replaced the exact numbers other people could see. Members now see another person's bond only as a state: strong, warm, fading or nearly forgotten, taken from these tiers. The record lists mobile support and tunable tiers as follow-ups. [ADR-079](ADR-079-visual-design-system-v2.md) and [ADR-081](ADR-081-belonging-graph-system.md) build on the tiers.

## For builders

> Trimmed in Sprint 149 for readability. Full earlier text: [ADR-070 at f32086f3](https://github.com/ravichavali/karmyq/blob/f32086f356330aef0b47aa94174efcb13e92f227/docs/adr/ADR-070-visible-decay-model.md)

### Context

The trust graph already decays: `trust_edges_live.current_weight` falls exponentially
([ADR-056], Sprint 68 half-life), and `trustEdgeSweepJob` deletes an edge once its decayed weight drops
below the community's `disappearance_threshold`. But a member could not **see** any of this. A bond
about to disappear looked identical to a thriving one until it silently vanished. The "relationships
that fade when they go quiet" promise was ranking math with no perceptible surface.

### Decision

Introduce a qualitative **decay tier** derived from each edge's decayed weight relative to its
disappearance threshold, and render it consistently so bonds **perceptibly fade**.

#### The tier model

Let `r = current_weight / disappearance_threshold`:

| Tier | Condition | Meaning |
|------|-----------|---------|
| `strong` | `r ≥ 3` | Active, well-tended |
| `warm` | `2 ≤ r < 3` | Healthy |
| `fading` | `1.3 ≤ r < 2` | Going quiet; visibly faded |
| `nearly_forgotten` | `1 ≤ r < 1.3` | About to be swept — **triggers the re-warming nudge** |
| `swept` | `r < 1` | Already deleted by `trustEdgeSweepJob`; not normally returned |

No new decay math — only a classification over values the live view already exposes. The band math
lives in **one shared pure helper**, `classifyDecayTier(currentWeight, threshold)` in `@karmyq/shared`,
consumed by the social-graph endpoints and their tests so backend and UI never drift.

#### Where it surfaces

1. **Graph + relationship faces fade.** The `/trust/graph/:communityId(/full)` routes attach
   `currentWeight`, `disappearanceThreshold`, and `decayTier` per edge. The shared `TrustPathBadge`
   (the relationship-face element) and the HEB graph edges fade via an opacity/desaturation ramp keyed
   on the tier (`.kq-decay-*` tokens), with the tier label on hover.
2. **Re-warming nudge.** `GET /trust/relationships/fading` returns `nearly_forgotten` bonds. The
   `ReWarmingNudge` component gently invites the member to reconnect ("You and {name} used to help each
   other often — reconnect before it fades"). It renders nothing when there are none.
3. **Profile memory section.** `GET /trust/me/memory` returns `activeCount` + `fading[]` +
   `nearlyForgotten[]`. The profile `MemorySection` shows what's held and what's fading, suppressing
   rows with no data (no empty placeholder tiles).

### Consequences

- **Positive:** members can feel bonds fading and act before they vanish; one shared helper guarantees
  backend/UI agreement.
- **Negative / trade-offs:** tier bands are a fixed heuristic (not yet community-tunable beyond the
  threshold); the nudge is gentle and easily ignored (intentional — not a growth-hack).
- **Follow-ups:** per-community tunable bands; mobile parity (Sprint 91).

### Related

- [ADR-069: Data Retention and Forgetting](ADR-069-data-retention-and-forgetting.md) — the content half.
- [ADR-056], Sprint 68 interaction half-life; manifesto §7.
