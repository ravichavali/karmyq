# ADR-068: Community Page Information Architecture (warm four-tab model)
**Nav group**: requests-matching
**Nav order**: 170

**Status**: Implemented
**Date**: 2026-06-06
**Sprint**: 89
**Version**: 10.13.0

## In plain words

We decided to cut the community page from about ten tabs to four, plus a fifth for group communities. Home and People are for everyone. How we're connected and Stewardship are for members. Activities is for group community members only. Home opens first for every role, admins included. It shows member faces, a line saying the community is capped at 150 members, on purpose, and a "this week" summary. The summary counts exchanges finished this week, new members and open requests, and how many are time-sensitive (urgent or high urgency, open, not expired). It names recent helpers. Below it sits the community feed.

Why it matters: the record says members never saw the redesigned feed. The tab that showed it was visible only to admins and moderators.

What it means for you: members land on Home. Community admins reach management one step down, under Stewardship. Old tab links still work, and an unknown one opens Home.

Does it still hold? The record is Implemented. Later records:

- [ADR-102](ADR-102-live-membership-authorization.md), Implemented: access decisions check current membership, not the community list in the pass you get at sign-in. This record gates the summary on that list. ADR-102 does not mention the summary.
- [ADR-099](ADR-099-inventories-and-directed-requests.md), Implemented: the summary's counts and named helpers leave out private asks to borrow listed items.
- [ADR-082](ADR-082-reputation-disclosure-boundary.md), Implemented, stops sending another member's numbers. Its Sprint 130 note removed the People tab's score for each member.
- [ADR-081](ADR-081-belonging-graph-system.md), Implemented: the picture in How we're connected moved to one shared network view. [ADR-083](ADR-083-contextual-belonging-graph-rendering.md), Implemented, redraws community pictures.
- [ADR-078](ADR-078-community-connection-reconciliation.md), Implemented: each counted exchange would also appear in How we're connected.
- [ADR-079](ADR-079-visual-design-system-v2.md), Implemented, spreads its design from this page and gave it a light polish. It does not mention the tabs.

## For builders

> Trimmed in Sprint 149 for readability. Full earlier text: [ADR-068 at f32086f3](https://github.com/ravichavali/karmyq/blob/f32086f356330aef0b47aa94174efcb13e92f227/docs/adr/ADR-068-community-page-information-architecture.md)

### Context

Sprint 88 shipped the warm "warm-commons" shell (the relationship-led `RequestCard`, the `.kq-*` shell,
`TrustPathBadge`, finite "caught up" states) on the **feed surface** only. The community **page**
(`/communities/[id]`) was deliberately left untouched, and two problems followed:

1. **The warm feed was hidden from members.** On the live page the warm feed (`BrowseTab` →
   `UnifiedFeed`) rendered only on the `requests` tab, and that tab button was gated behind
   `isAdminOrMod`. A regular member who opened a community landed on the old `overview` tab and
   **never saw the redesigned feed at all** — the S88 work was unreachable for the people it was
   built for.

2. **The page was a ~10-tab sprawl in pre-shell styling** — `overview · people · requests ·
   providers · settings · activities · trust · governance · fission · fusion` — none of it using a
   shell class, and "overview" led with empty KPI tiles instead of meaning.

The approved mockup (`docs/design/sprint-87/mockups/community-home.html`) defines a warmer target: a
community is *a place you belong to, not a dashboard you administer*.

### Decision

**1. Collapse the sprawl into four warm tabs**, plus a group-only Activities:

| Warm tab | Source today | Audience |
|----------|--------------|----------|
| **Home** (default) | warm hero + "this week" pulse + `BrowseTab`'s **member `UnifiedFeed` only** (was the admin-gated `requests`; `overview` retired) | Everyone |
| **People** | `ActiveTab` | Everyone |
| **How we're connected** | `TrustGraphTab` | Members |
| **Stewardship** | `GovernanceTab` + `FissionTab` + `FusionTab` + admin-only `StewardRequestsAdmin` (extracted from `BrowseTab`) + admin `ProfileTab(settings\|providers)` under one warm sub-nav | Members (admin tools gated within) |
| **Activities** (5th) | `ActivitiesTab`, `community_type === 'group'` only | Group members |

**2. Warm Home is the default for every role.** Initial `activeTab` is `'home'`; the `overview`
default is removed. Admins reach management one altitude down, via **Stewardship** — they no longer
*land* on management.

**3. `BrowseTab` was two surfaces; split it.** `BrowseTab` carried BOTH the member `UnifiedFeed` AND
an admin steward-request manager (all-status list, triage/boost/propose/insights/export). The member
feed stays in `BrowseTab` and becomes Home for everyone; the admin block is **extracted** into
`StewardRequestsAdmin` and relocated under Stewardship (admin-only). Rendering the whole `BrowseTab`
on Home would re-strand admins in management; rendering only `UnifiedFeed` without extracting would
silently lose the admin tools — so the split is mandatory, not cosmetic. This is a *relocation*, not
a rewrite (carries the S88 "don't rewrite admin management" rule).

**4. Preserve every deep link through one centralized resolver.** `lib/communityTabs.ts` exports
`resolveCommunityTab(raw)` mapping every legacy alias into the four-tab model so nothing 404s or
dead-ends: `overview`/`requests` → `home`; `trust` → `connected`;
`governance`/`fission`/`fusion`/`settings`/`config`/`links`/`providers`/`stats`/`insights`/`export`
→ `stewardship`; `manage`/`pending`/`members`/`norms` → `people`; unknown → `home`. The page and the
redirect test both import this one function — the map is never copied.

**5. The pulse reuses the S86 texture aggregation — it does not add a second query.** request-service
already computed the community's weekly numbers (`exchanges_completed_week`, `new_members_count`,
`open_requests_count` with `expired = FALSE`, `recent_helpers`) for the in-feed `ActivityCard`. That
aggregation was extracted into one shared helper (`fetchCommunityPulse`) feeding **both** the
in-feed card and the new `GET /requests/community/:communityId/pulse` endpoint, with one new field
`timeSensitive` (`urgency IN ('urgent','high')` among open, non-expired asks). `recentJoins` is
returned by the endpoint (server already reads `members.joined_at`) — there is **no** client-side
member-recency seam. The in-feed `ActivityCard` is **suppressed on community Home** (`suppressActivity`)
so the weekly summary is rendered once (in the hero pulse), not twice.

### Consequences

- **Members finally reach the warm feed** — the headline bug is fixed: Home renders the member
  `UnifiedFeed` for every role.
- **The page reads as a neighbourhood**: serif hero, member faces, a visible Dunbar cap bar ("capped
  at 150, on purpose"), and a real "this week in the neighbourhood" pulse instead of empty KPI tiles.
  Pulse rows with no meaningful data are suppressed; the cap line always renders.
- **Management still exists, one altitude down.** Stewardship composes the existing governance /
  split / fusion / steward-requests / settings / providers components under a sub-nav. `CommunityHeader`
  is retired in favour of `CommunityHero`. `/communities/[id]/admin` remains a back-compat redirect.
- **The pulse and the in-feed card can never diverge** — one aggregation, one helper. The pulse
  endpoint is members-only (gated on the JWT `communities` claim, not `communityMemberships`).
- No schema change; the pulse is read-only over existing tables.

### Related

- [ADR-066: Unified Feed Model](ADR-066-unified-feed-model.md) — the feed model Home renders.
- [ADR-067: request_type vs payload_type Vocabulary](ADR-067-request-type-payload-vocabulary.md) — the card seam S86 fixed.
- [ADR-018: Community Splitting Mechanics](ADR-018-community-splitting-mechanics.md) — Split/Fusion now live under Stewardship.
