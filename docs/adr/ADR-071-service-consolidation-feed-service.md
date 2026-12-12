# ADR-071: Fold Feed Service Into Request Service
**Nav group**: infrastructure
**Nav order**: 120

**Status:** Implemented
**Date:** 2026-06-07
**Sprint:** 91
**Amended**: 2026-12-12 (Sprint 153): the feed reads paths through an internal route under [ADR-111](ADR-111-member-data-disclosure.md); not yet deployed

## In plain words

We decided to remove the feed service, the separate program behind the feed, your list of requests and community activity. The request service, the program that handles help requests, now serves the feed. The record says the feed service was a pure read-and-view program, with no background work of its own. Of its nine web addresses, five were in use, and they moved to the request service. The other four had no caller in the app and were removed. Karmyq went from 11 server programs to 10.

The ranked feed asks another service for paths, chains of people between members. It passed on the caller's own proof of sign-in. Since Sprint 153 ([ADR-111](ADR-111-member-data-disclosure.md)) it calls a service-only route with a shared secret and names the viewer, after checking the viewer can read each request.

Why it matters: the record says the separate program cost more to run than it was worth. Nearly half its addresses had no user.

What it means for you: the record names no change in what members see. The feed's public web address changed. For contributors and operators, there is one fewer program to build, route, test and monitor.

Does it still hold? Yes: the record is Implemented, and no later record changes the move. [ADR-080](ADR-080-geocoding-cache-policy-boundary.md), Implemented, settled one of its follow-ups: it keeps the geocoding service, which turns an address into a place on the map. The record lists two other follow-ups. One is whether to drop or reuse a stored set of featured stories that the record left unread. The other is to keep the cleanup service separate while it runs scheduled jobs that remove old data.

## For builders

> Trimmed in Sprint 149 for readability. Full earlier text: [ADR-071 at f32086f3](https://github.com/ravichavali/karmyq/blob/f32086f356330aef0b47aa94174efcb13e92f227/docs/adr/ADR-071-service-consolidation-feed-service.md)

### Context

Karmyq entered Sprint 91 with 11 backend services. `feed-service` was a pure read/view layer: it owned no Bull queues, cron jobs, event subscribers, or durable write workflow. Its live behavior depended on request, community, reputation, and feed schema reads that are already inside request-service's operational boundary.

Only five feed endpoints were live:

- `GET /feed`
- `GET /feed/preferences`
- `PUT /feed/preferences`
- `POST /feed/dismiss/:itemId`
- `GET /feed/community-health`

Four endpoints were dead and had no frontend caller:

- `GET /feed/requests`
- `GET /feed/milestones`
- `GET /feed/featured-stories`
- `GET /feed/mixed`

### Decision

Remove `feed-service` and serve the five live feed endpoints from request-service under `/requests/feed/*`:

- `GET /requests/feed`
- `GET /requests/feed/preferences`
- `PUT /requests/feed/preferences`
- `POST /requests/feed/dismiss/:itemId`
- `GET /requests/feed/community-health`

The router is mounted before the generic `/requests` router so `/requests/feed` is not captured by `/requests/:id`. It uses the same behavior-preserving middleware shape as the removed service: relaxed/read-heavy rate limiting, auth, optional tenant context, and request-service DB context.

The ranked feed forwarded the caller's `Authorization` header to social-graph `/paths/batch`. The old `x-user-id` shortcut was not carried forward.

**Sprint 153 amendment (ADR-111):** the batch route is now `POST /internal/paths/batch`, service-to-service only. The feed sends `x-internal-secret` and the viewer as `x-viewer-id`, with no member token, and only for requesters of requests the viewer can read (`services/request-service/src/services/socialGraphContextClient.ts`).

### Consequences

- Backend service count drops from 11 to 10.
- Public feed traffic moves from `/api/feed/*` to `/api/requests/feed/*`.
- `feed.preferences` and `feed.dismissed_items` remain active tables.
- `feed.featured_stories` is intentionally left in place but unread; dropping data is deferred to a later cleanup migration.
- The four dead Social Karma feed endpoints are removed rather than migrated.
- Docker, nginx, CI, smoke tests, client API config, mobile config, and observability no longer build, proxy, test, or monitor `feed-service`.

### Alternatives Considered

Keep `feed-service` as a separate view service.

Rejected because its operational overhead was larger than its boundary value: no asynchronous work, no independent state ownership, and no active consumers for nearly half its routes.

Move all curated feed behavior into `feed-service`.

Rejected because curated request feed behavior is already tightly integrated with request-service's request schemas, matching states, and request visibility logic. This would increase coupling rather than reduce it.

### Follow-Ups

- Decide whether to drop or repurpose `feed.featured_stories`.
- Geocoding-service was re-evaluated in Sprint 109. ADR-080 keeps it as a backend cache and external
  API policy boundary rather than removing it.
- Keep cleanup-service separate while it owns scheduled retention and memory jobs.
