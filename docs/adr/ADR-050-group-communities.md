# ADR-050: Group Communities as a Distinct Community Type
**Nav group**: community-scale
**Nav order**: 50

**Status**: Implemented
**Date**: 2026-04-07
**Sprint**: 47

## In plain words

We decided that communities come in two kinds. When the record was written, every community was a mutual aid network that coordinated help requests. The record adds a second kind, a group community, for recurring shared activities such as sports, fitness and social events. In a group community the unit of coordination is a scheduled event, not a help request. Group communities get activity scheduling and an Activities tab.

Why: the record says users want to coordinate shared activities, and the platform had only one kind of community. It rejected two other designs. One was a single kind of community with on and off flags. The record says flags pile up and blur what a community is. The other was a separate activities service. The record says activities belong to a community, and a separate service would add cross-service queries for no benefit at current scale.

What it means for you: members of a group community see an Activities tab. In a mutual aid community nothing changes. The record defers karma and trust for group activities to Sprint 49. Karma means points for giving and getting help. A trust score, as [ADR-037](ADR-037-multi-signal-trust-score.md) defines it, is a person's score inside one community. It starts at 0, meaning nothing is known yet. It grows with finished exchanges, ratings, repeat help to the same people, and the range of people and communities helped. The record does not say whether the deferred work happened.

Does it still hold? Yes. The record is marked Implemented. [ADR-068](ADR-068-community-page-information-architecture.md), dated later, keeps a fifth Activities tab on the community page for group communities only. It leaves this decision alone. We found no other later record that changes it.

## For builders

> Trimmed in Sprint 149 for readability. Full earlier text: [ADR-050 at f32086f3](https://github.com/ravichavali/karmyq/blob/f32086f356330aef0b47aa94174efcb13e92f227/docs/adr/ADR-050-group-communities.md)

### Context

Karmyq communities have historically been uniform: all are mutual aid networks coordinating help requests. As the platform grows, users want to coordinate recurring shared activities — sports, fitness, social events — where the coordination unit is a scheduled event, not a help request.

### Decision

Introduce `community_type` as an explicit enum on the communities table (`'mutual_aid'` | `'group'`). Group communities expose activity scheduling endpoints and an Activities tab in the UI. Mutual aid communities are unchanged.

### Consequences

- **Positive**: Clear model for different coordination types; extensible to future types (e.g., `'provider_collective'`).
- **Positive**: Mutual aid behavior is entirely unchanged — no risk to existing communities.
- **Negative**: UI must branch on `community_type` — adds a conditional rendering path.
- **Neutral**: Karma/trust for group activities deferred to Sprint 49.

### Alternatives Considered

- **Single community type with flags**: e.g., `has_activities: boolean`. Rejected — flags accumulate and obscure the community's identity.
- **Separate service**: Activities as a new microservice. Rejected — activities are community-scoped and owned by community-service; a separate service adds cross-service queries for no benefit at current scale.
