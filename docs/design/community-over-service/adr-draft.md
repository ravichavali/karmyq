# ADR-XXX: Ask "Can the Community Own This?" Before Buying a Service

<!--
DRAFT. Not in docs/adr/ on purpose: the ADR number is allocated by the maintainer.
When a number is assigned, move this file to docs/adr/ADR-NNN-community-over-service.md,
replace XXX, and set Status and Date.
-->

**Status**: Proposed
**Date**: YYYY-MM-DD
**Deciders**: Ravi Chavali (maintainer)
**Related**: [ADR-092](../../adr/ADR-092-agpl-licensing-and-manifesto-audit.md) ·
[ADR-093](../../adr/ADR-093-federation-schema-reserved.md) · `docs/IDEAS.md` entries of 2026-12-05 and 2026-12-06

## In plain words

We decided to ask one question about every new feature: can the community do this itself, instead of
buying it from a company?

Many apps quietly depend on a middleman. A middleman is a company you must trust to hold your messages,
your keys or your connection. We call that a trust escrow. If the middleman fails, raises prices or
changes the rules, the community loses something it cannot get back.

So we prefer things the community can own and run. That means open code, keys held by members, and
equipment that neighbours can buy and share. Our emergency messaging idea is the clearest example. It
uses radios the community owns, not a phone company or a paid service.

Sometimes there is no way around a company today. Phone notifications must go through Apple and Google.
Apps must go through app stores. When that happens, we will say so in the open. We will not pretend
the dependency is not there.

For you, this means Karmyq should keep working for your community even if we, or anyone else, go away.

This record is current. It is a proposal until the maintainer accepts it.

## For builders

### Context

Karmyq's principles page (`apps/landing/src/lib/landingContent.ts`, `principlesContent`) already
promises open source (ADR-092) and community sovereignty ("The platform holds the infrastructure; the
community holds the power"). Neither principle says what to do when a feature is easiest to build by
renting a third-party service. Without a stated rule, each sprint decides by convenience, and
dependencies pile up one at a time.

Some parts already follow the rule. The code is AGPL-3.0-or-later (ADR-092). A `federation` schema is
reserved (ADR-093). The geocoding-service uses public Nominatim, with self-hosting noted as a future
option. There is a self-hosted Docker registry (`infrastructure/docker/registry/`).

Some do not, and cannot today. Mobile push goes through APNs and FCM (via Expo). Distribution goes
through the app stores. TLS depends on certificate authorities.

### Decision

1. Every design spec answers one question: **which part of this depends on a bought or trusted third
   party, and could the community own it instead?**
2. Prefer, in order: (a) the community owns and runs it; (b) an open, self-hostable option with a
   hosted default; (c) a third-party service behind an interface that can be swapped out.
3. When option (c) is chosen, the spec says why (a) and (b) were not possible, and the dependency
   goes on a public list of known exceptions (see 5).
4. Trust belongs with members, not intermediaries. Where cryptographic keys are involved, members or
   communities hold them. No service holds them on the community's behalf.
5. Keep a list of known exceptions in the docs, with the reason for each: APNs/FCM push,
   app-store distribution, TLS certificate authorities.

### Consequences

- Positive: communities can keep working if Karmyq or a vendor goes away. The principle is checked
  every sprint instead of remembered.
- Positive: it makes features like the emergency BLE/LoRa mesh a natural fit, not an oddity.
- Negative: community-owned options are often slower to build and harder to support than a paid API.
- Negative: self-hosted options move operational work onto communities. Hosted defaults (2b) are
  there to soften this.

### Alternatives considered

- **No written rule; decide per feature.** Not chosen: this is how dependencies accumulate unnoticed.
- **Forbid all third-party services.** Not chosen: impossible today (push, app stores, certificate
  authorities) and would block useful work. Naming exceptions honestly is better than a rule nobody
  can keep.

### References

- `docs/IDEAS.md`: "Emergency offline mesh over BLE + LoRa" (2026-12-05), "Emergency mesh as an
  opt-in" and "Can we do this as a community instead of buying a service?" (2026-12-06).
- `apps/landing/src/lib/landingContent.ts`: `principlesContent`.
