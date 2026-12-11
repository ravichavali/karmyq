# ADR-080: Retain Geocoding Cache as External API Policy Boundary
**Nav group**: infrastructure
**Nav order**: 130

**Status:** Implemented
**Date:** 2026-06-22
**Sprint:** 109

## In plain words

We decided to keep the geocoding service, a small program on our servers that turns an address into a place on the map. It calls Nominatim, a public address lookup service, and applies that service's usage policy on our side. [ADR-071](ADR-071-service-consolidation-feed-service.md) had listed the service as a candidate for removal. We then rechecked Nominatim's usage policy. Our address search suggests places as you type, and many users can trigger it.

So the service keeps three jobs. It holds a shared cache, a store of past answers that all users share. It limits, in one place, how often Karmyq calls Nominatim. And it tells Nominatim which app is calling. The web app checks its own saved answers first, then the service, before any direct call to Nominatim as a fallback.

Why it matters: the record says direct browser calls would weaken four things. They are the shared cache, the app-wide limit, switching to another provider of address lookups and keeping to Nominatim's policy.

What it means for you: the record names no change for members. For contributors, Karmyq keeps 10 server programs. The geocoding service is no longer a near-term removal candidate, and it must carry tests and docs like any production service. The address provider can be swapped on the server without browser code knowing which provider it is.

Does it still hold? Yes: the record is Implemented, and no later record changes it. [ADR-098](ADR-098-trusted-proxy-and-rate-limit-keys.md), Proposed, would change how the service's own limits on incoming requests tell callers apart. It does not mention the limit on calls out to Nominatim.

## For builders

> Trimmed in Sprint 149 for readability. Full earlier text: [ADR-080 at f32086f3](https://github.com/ravichavali/karmyq/blob/f32086f356330aef0b47aa94174efcb13e92f227/docs/adr/ADR-080-geocoding-cache-policy-boundary.md)

### Context

ADR-071 listed geocoding-service as a candidate for removal after feed-service was folded into
request-service. During Sprint 109 planning, we rechecked the public Nominatim usage policy. Karmyq's
frontend address search is autocomplete-like and can be triggered by many users; direct browser calls
would weaken shared caching, app-wide throttling, provider switching, and policy compliance.

### Decision

Keep `geocoding-service` as a small backend cache and external geocoder policy boundary. The service
continues to own shared PostgreSQL geocoding cache reads/writes, centralized outbound throttling, and
Nominatim application identification. The frontend remains local-cache-first and uses the backend cache
before any direct fallback.

### Consequences

- Backend service count remains 10.
- `geocoding-service` is no longer a near-term decommission candidate.
- The service must carry tests and docs like any other production service.
- A future provider swap can happen server-side without requiring browser code to know provider details.

### Alternatives Considered

Delete the backend and call Nominatim directly from the browser.

Rejected because it weakens app-wide policy compliance and shared caching.

Fold geocoding into request-service or community-service.

Deferred. It would reduce service count but increase ownership ambiguity and blast radius for a small,
optional, externally-facing utility.
