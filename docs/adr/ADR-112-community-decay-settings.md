# ADR-112: Community Decay Settings
**Nav group**: trust-reputation
**Nav order**: 330

**Status**: Accepted
**Date**: 2026-12-16
**Sprint**: 155
**Deciders**: Karmyq maintainer
**Related**: [ADR-011](ADR-011-reputation-decay.md), [ADR-056](ADR-056-intrinsic-trust-decay.md), [ADR-057](ADR-057-fission-mechanism.md), [ADR-058](ADR-058-fusion-mechanism.md)

## In plain words

We decided that the decay settings a community sees should control how its karma and bonds actually fade. Karma is a record of giving and receiving help. A bond is the connection that grows when two people interact.

With the default karma setting, a contribution counts for half as much after 180 days. Zero means it does not fade. A bond’s fade time works differently: a bond with one interaction drops to about 37% after that many days. More interactions slow its fade.

Community admins can change both values in Settings. A new split inherits the parent’s settings. A merge keeps the slower fade for each setting and carries 70% of each pair’s current combined bond strength. Future interactions add to that carried strength instead of replacing it.

Does it still hold? Accepted for Sprint 155. It does not repair old merged bonds or change the recorded founders of older split children.

## For builders

### Decision

1. Make the two non-null days columns in `communities.community_configs` authoritative. A missing row means karma 180 and bond fade time from the bounded global row, or 30. Karma zero disables decay. The separate trust feedback rating fade is unchanged.
2. Use the community's effective bond fade time in the live view. Keep `exp(-days / (stability × bond_fade_time))`. Internal path scoring reads the same view rather than a separate decay formula.
3. The migration keeps the existing bond calculation for representable values, rounding and clamping other values with notices. Stored nonzero karma values take effect; zero and null existing karma migrate to 180. The demo migration requires explicit authorization (D9).
4. Keep the live-admin Settings gate and founder-only config editor. A new decay-only config row is an ordinary row, private to members in the config catalog, with evolution off. An empty request-type list imposes no additional restriction on supported types.
5. New split children keep their parent's effective settings and take their own promoted live admin as founder. Existing children keep their recorded founder. A merge takes the longer setting for each quantity, with zero treated as infinite karma memory.
6. Sum present weight per normalized pair, carry 70% rounded to two places, use the higher stability, and start the fade clock at merge time. Every subsequent weight recompute includes the carried contribution.

### Verification

The root Sprint 155 integration suite covers the data steps, exact live-view weights, inheritance, and carry. The root regression gate checks the production formulas and language. See the [Sprint 155 spec](../superpowers/specs/2026-12-15-sprint-155-community-decay-settings-design.md) for the full settled decisions D2–D17.

### Code links

The sibling `ADR-112-community-decay-settings.realizes.json` records the implementation paths.
