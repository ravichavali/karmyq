# ADR-095: Authenticated Provider Directory and Reach-Gated Standing
**Nav group**: requests-matching
**Nav order**: 80

**Status**: Implemented (Sprint 125, `f1197a17`)
**Amended**: 2026-12-11 (Sprint 152): status reconciled with the code; evidence in the status line and in `docs/superpowers/research/2026-12-11-adr-accuracy-audit.md`
**Date**: 2026-08-17
**Supersedes**: —
**Related**: ADR-041 (Two-Layer Mutual Aid + Professional Services), ADR-037 (Trust Scores), ADR-042 (Provider Trust Score), ADR-074 (API Response Contract)

---

## In plain words

The record decided two things about service providers. It is marked Implemented.

- The provider directory would need sign-in, narrowing [ADR-041](ADR-041-two-layer-mutual-aid-services.md)'s "publicly visible" directory without replacing that record. It would stay global, so you could still find providers outside your communities. Registering as a provider would stay open to anyone, as ADR-041 sets. This record's review note says two reputation routes would also need sign-in; one gave out reviewers' real names.
- Each community would get its own list of providers who are its current members, filtered by three community settings. They are a listing switch (off by default), a minimum personal trust score (default 0) and the allowed kinds of service (empty means all). Personal trust score measures how much a community can rely on you as a neighbour. A provider with no score there would count as 0, so any minimum above 0 would leave them out. Only current members could see the list. It would be ordered by the separate provider trust score ([ADR-042](ADR-042-provider-trust-score.md)), which rates how reliable you are as a service provider.

Why it matters: the record says stewards could switch provider services on and nothing changed, and anyone online could list every provider without an account.

What it means for you: a community steward's settings would take effect for that community's list.

Does it still hold? The record is marked Implemented. Later records:

- [ADR-096](ADR-096-canonical-completed-match-standing-projection.md), Implemented, is credited in the record's resolved note. It stores a starting score of 0, matching the missing-score rule here, which it leaves unchanged.
- [ADR-102](ADR-102-live-membership-authorization.md), Implemented, re-checks current membership, as this record does. It leaves that check unchanged.

## For builders

> Trimmed in Sprint 149 for readability. Full earlier text: [ADR-095 at f32086f3](https://github.com/ravichavali/karmyq/blob/f32086f356330aef0b47aa94174efcb13e92f227/docs/adr/ADR-095-authenticated-provider-directory-and-reach-gated-standing.md)

### Context

Migration `022-provider-profiles.sql` (`infrastructure/postgres/migrations/022-provider-profiles.sql`) added three columns to `communities.community_configs`: `provider_services_enabled` (BOOLEAN, default FALSE), `provider_min_personal_trust_score` (INTEGER, default 0) and `provider_services_list` (TEXT[], default empty).

The admin UI wrote all three. **No service ever read any of them.** A steward could switch on
"provider services", set a standing floor, and nothing whatsoever changed — the platform-wide
directory behaved identically for every community. The switch was decoration.

At the same time, three read routes were fully public:

| Route | Service | Before |
|---|---|---|
| `GET /providers` | request | no auth — full directory enumeration |
| `GET /providers/:providerId` | request | no auth |
| `GET /providers/:providerId/rate-cards` | request | no auth |
| `GET /reputation/provider-trust/:providerId` | reputation | no auth — returns `display_name`, `service_type`, owner `user_id` |
| `GET /reputation/provider-reviews/:providerId` | reputation | no auth — returns review text **and `reviewer_name`** |

⚠️ The last two were found in code review, after the first three had been closed. Closing only the
request-service routes would have left the directory anonymously enumerable one hop sideways — and
`provider-reviews` was the worst of the five, returning the real names of members who left reviews.
**A surface is only as private as its most permissive route**; that is why the audit is by data
exposed, not by service.

ADR-041 described the directory as "publicly visible". In practice that meant anyone on the
internet could enumerate every provider profile on the platform — display name, bio, location
notes, pricing, and the owner's `user_id` — with no account.

### Decision

#### 1. The directory requires authentication; it stays global

The three routes gain `authMiddleware`. This **narrows** ADR-041's "publicly visible" to "visible
to any authenticated user" — it does **not** community-gate the directory. Cross-community
discovery is the directory's purpose and remains intact.

Verified before changing: **no unauthenticated consumer exists.** The landing app never calls these
routes; simulation-service reaches them through a session client that always carries a token; the
frontend calls them authenticated. The change breaks no caller.

The now-dead `decodeOptionalViewer` helper is deleted rather than left in place. Dead auth-adjacent
code is the kind that gets re-wired by accident.

#### 2. Standing gates REACH, not registration

A new `GET /providers/community/:communityId` applies the three-condition reach gate:

| Condition | Rule |
|---|---|
| `provider_services_enabled` | the community opted in at all |
| `provider_min_personal_trust_score` | provider's **personal standing in this community** clears the floor |
| `provider_services_list` | provider's `service_type` is allowed — **empty means ALL types** |

**ADR-041's global self-registration stands, unamended and not superseded.** Anyone may create a
provider profile and appear in the global directory. What a community controls is whether that
provider is surfaced to *its* members. Registration and reach are different questions, and
conflating them would have made community config a platform-wide gate on who may earn a living.

#### 3. Unknown standing fails closed at 0

The trust-floor condition is `COALESCE(ts.score, 0) >= c.provider_min_personal_trust_score` over a
`LEFT JOIN`. A provider with no trust row in a community scores **0**, per ADR-037. Any floor above
0 therefore excludes members with no track record there yet — which is the intent.

✅ **RESOLVED by Sprint 126 ([ADR-096](ADR-096-canonical-completed-match-standing-projection.md)).**
This ADR originally deferred a known inconsistency: `reputation.trust_scores.score` had `DEFAULT 50`,
so a row that *existed* started at 50 while a row that *did not exist* was treated as 0 — two members
with no activity could score differently depending only on whether some earlier codepath inserted a
row. The column is now `DEFAULT 0 NOT NULL`, so stored and missing cold-start standing agree. This
ADR's fail-closed rule at 0 is unchanged; it is now simply consistent with what the table stores.

Sprint 126 also identified why this ADR's reach gate emptied the provider layer at any non-zero
floor: the live karma writer had been raising `42703` on every completed match since Sprint 62, so
`reputation.trust_scores` held **zero rows** platform-wide. The gate was correct; there was no
standing for it to admit.

### Consequences

- **The three columns finally do something.** All three are enforced together — leaving one inert
  would have recreated the exact situation this ADR closes.
- **The path is `/providers/community/:communityId`, NOT `/communities/:id/providers`.**
  `nginx.conf:172-173` routes the `/api/communities` prefix to community-service, so the obvious
  path would never reach request-service. This one rides the existing `/api/requests` rule and
  needs no nginx change and no deploy ordering.
- **Route order is load-bearing.** `GET /:providerId` would capture the literal segment
  `community`. The new route is registered above it, as `/providers/my` already relies on, and a
  test asserts the resolution.
- **Membership is re-derived live** from `communities.members` (`status = 'active'`) for both
  viewer and provider. The JWT `communities` claim is a login-time snapshot: a removed member keeps
  it until their token refreshes, so a claim-only check would leak a community's provider layer to
  someone already shown the door.
- **Non-members get 403 before the layer is queried**, not a filtered result. A non-member learns
  nothing about a community's providers, including how many exist.
- **An unconfigured community returns an empty layer, not 404.** `config.ts` returns 404 for an
  absent config row; this surface must not, or a member could probe which communities exist.
- **Two different "trust" scores.** The floor filters `reputation.trust_scores.score`
  (user × community, ADR-037). Ordering uses `reputation.provider_trust_scores.trust_score`
  (provider profile quality, ADR-042). Substituting one for the other rejects an entirely different
  set of people, and both names are plausible enough that the error would read as correct.
- **Proof obligation.** The gate's *shape* is pinned by unit tests (LEFT JOIN, COALESCE,
  cardinality-means-all — each mutation-tested to fail); its *behaviour* — that it rejects, both
  directions, per condition — is proven by an integration test against PostgreSQL with RLS on.
  Mocked-DB tests cannot prove a SQL gate rejects, and are not claimed to.
