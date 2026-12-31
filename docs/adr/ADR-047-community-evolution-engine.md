# ADR-047: Community Evolution Engine
**Nav group**: trust-reputation
**Nav order**: 100

**Status**: Implemented
**Amended**: 2026-12-31 (Sprint 163): the longest trust path no longer evolves, and a nudge starts from the settings as they are when it is written.
**Date**: 2026-03-20
**Sprint**: 31

## In plain words

We decided that a community's trust settings can drift on their own, guided by how its members' own trust settings have changed. [ADR-046](ADR-046-trust-model-evolution.md) lets each member's settings adjust to their experience. This record sends that signal back up to the community level. It looks at how far each member's settings have moved, not at where they stand now.

Why it matters: without this, members' adjustments had no destination. The community's settings stayed fixed.

What it means for you: the record says users and communities can each opt out, and both default to opted in. If you are a community steward, the record says you need a screen to see the history and switch it off. It also says the engine slows down when interaction is falling, so it does not drift toward settings that go with people disengaging. Two settings move: how open the community is to outsiders, and how karma is shared between helper and asker. If the community's founder saves settings at the same moment, both changes count and neither overwrites the other.

Does it still hold? Yes, with one change. At first a third setting could move: the most steps a trust path, a chain of people, may take. Sprint 163 stopped that. Earlier moves stay in the community's history.

## For builders

> Trimmed in Sprint 149 for readability. Full earlier text: [ADR-047 at f32086f3](https://github.com/ravichavali/karmyq/blob/f32086f356330aef0b47aa94174efcb13e92f227/docs/adr/ADR-047-community-evolution-engine.md)

### Context

Sprint 30 introduced individual trust evolution — each user's trust parameters calibrate
based on lived experience. This creates a source of signal that had no destination: individual
calibrations happened but didn't feed back into the community-level trust model.

### Decision

Build a Community Evolution Engine that aggregates member trust deltas to drift community config.

Key design decisions:
1. **Delta-based, not absolute**: The signal is the change in each member's trust since
   they began evolving — not their current values. A community of uniformly trusting members
   who never evolved has no signal to contribute.
2. **Two opt-out levels, no middle state**: Users opt in/out of personal evolution.
   Communities opt in/out of community evolution. If a user's trust evolves, their delta
   contributes to the community — there is no third flag.
3. **Interaction rate as a health validator**: Before applying evolution, we check whether
   interaction rate is declining. Declining interaction dampens the nudge, preventing the
   system from drifting toward configurations that correlate with disengagement.
4. **Direction consensus for hop count** (until Sprint 163): `trust_path_max_hops` only changed after 3
   consecutive evolution cycles agreed on direction, preventing oscillation on a high-impact
   parameter.
5. **Pluggable by design**: `communityEvolutionService.ts` checks the evolution flag at
   every entry point and is removable without touching core karma/trust logic.
6. **Default opt-out**: Both user and community evolution default to TRUE. Consent is given
   at account/community creation.

### Parameters That Evolve

- `cross_community_prior` (0.05–0.95): Direct delta aggregation × 0.30 damping
- `karma_split_helper` (0–100): Follows prior direction, ±1 per cycle
- `trust_path_max_hops` (1–5): no longer evolves (Sprint 163). Its earlier rows in `community_evolution_log` stay readable.

### Amendment, Sprint 163 (BUG-154)

- A nudge rereads the community's configuration row `FOR UPDATE`, and checks the opt-out and the cooldown again, in the
  transaction that writes the values and their log rows. A save that crosses it waits for it or is what it starts from,
  and the log names only values that were stored.
- `trust_path_max_hops` is not nudged: no request uses it as a limit, so its drift changed a number and nothing else.

### Consequences

- Community configs are no longer static — they require a history audit log (`community_evolution_log`)
- Admins need a UI surface to observe evolution history and toggle it off
- Sprint 32 (fractal feed) can now blend individual + community evolved params in the matching model
