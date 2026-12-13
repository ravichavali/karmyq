# ADR-098: Trusted Proxy Hop and Rate Limit Key Derivation
**Nav group**: infrastructure
**Nav order**: 310

**Status:** Implemented (Sprint 131, #257 `96ffa619`, v11.64.0)
**Amended**: 2026-12-12 (Sprint 153): path and trust-card limiters moved to internal routes under [ADR-111](ADR-111-member-data-disclosure.md); not yet deployed
**Amended**: 2026-12-11 (Sprint 152): status reconciled with the code; evidence in the status line and in `docs/superpowers/research/2026-12-11-adr-accuracy-audit.md`
**Date:** 2026-09-22
**Deciders:** ravichavali
**Supersedes:** none
**Related:** [ADR-074](ADR-074-canonical-error-response-contract.md), [ADR-097](ADR-097-ecosystem-knowledge-registry.md)

## In plain words

The record proposes how rate limits, caps on each caller's requests in a set time, would tell callers apart.

First, a limit would count a request by its internet address unless it can tie it to a signed-in person. The record says most limits run before the sign-in check, so that is almost every request.

Second, the record says eight of our services, our server programs, sit behind our proxy, which passes requests on to them. Each would trust exactly one proxy, ours, to report your address, so a caller could not fake one. Services no proxy reaches, such as the cleanup service, would trust none.

Why it matters: the record says the old code put all those requests into one shared count. Turning limits on, it says, would have throttled the whole demo site. The fix would rely on a server settings file outside our code. If that file stopped passing on addresses, callers would silently share one count again.

What it means for you: the record's change would make limits safe to switch on but would not switch them on. It says the demo site runs with them off, so sign-in there has no limit on repeated password guesses. Once on, people sharing one internet address, such as a home or office, would share a count. Only six limits in one service, which run after the sign-in check, would count each person instead. If you run our servers, the record warns that anything put in front of our proxy would make this unsafe.

Does it still hold? The record is marked Implemented: our bug list records the shared-count fix as deployed in version 11.64.0. Since Sprint 153 ([ADR-111](ADR-111-member-data-disclosure.md)), the connection-path and trust-card limits count the viewer request-service names; the relationship-context limit counts the calling service's address.

## For builders

> Trimmed in Sprint 149 for readability. Full earlier text: [ADR-098 at f32086f3](https://github.com/ravichavali/karmyq/blob/f32086f356330aef0b47aa94174efcb13e92f227/docs/adr/ADR-098-trusted-proxy-and-rate-limit-keys.md)

### Context

`packages/shared/middleware/rateLimit.ts` is the one rate limiter every HTTP service uses. Its
`keyGenerator` returned `user:<userId>` for authenticated requests and `undefined` for everyone
else, with a comment stating that `undefined` selected express-rate-limit's "default IP-based key
generation".

No such fallback exists. In both 7.5.1 and 8.7.0 the library does `const key = await
config.keyGenerator(...)` and passes the result straight to `store.increment(key)`. An `undefined`
key is simply a key named `undefined`, shared by every caller that produces it. This was found
during Sprint 131 D3 and filed as BUG-049.

Three facts discovered while fixing it turned out to matter more than the original report.

**The `user:<userId>` branch was almost never reached.** Across all 1024 tracked JS/TS files there
are 66 limiter references in nine services. In eight of them every limiter is positioned ahead of
`authMiddleware`, and `app.use(globalRateLimiter)` is app-level in seven, so `req.user` is not set
when the key is computed.

**social-graph-service is the one counterexample**, and an earlier draft of this ADR wrongly denied
it existed. `app.use(authMiddleware)` at `src/index.ts:135` is app-level and precedes six route
limiters — `/invitations`, `/paths`, `/network`, `/trust-card` and `/trust` (two routers) — so those
*do* key by `user:<userId>`. Its `globalRateLimiter` (`:43`), the public
`/invitations/validate/:code` limiter (`:56`) and `/internal/relationship-context` (`:127`) all run
before that line and remain IP-keyed. So one service is mixed and the rest are purely IP-keyed.

**Sprint 153 amendment (ADR-111):** `/paths`, `/network` and `/trust-card` are gone from the member
router. The internal mounts differ. `/internal/paths` and `/internal/trust-card` run `internalAuth`, then
`internalViewer`, then `rateLimiters.readLight`; `internalViewer` sets the viewer from `x-viewer-id`, so those
limiters key by `user:<viewerId>`. `/internal/relationship-context` runs `internalAuth`, then `readLight`, with
no viewer, so it stays keyed by the calling service's address. The `user:<userId>`-keyed limiters left after
`authMiddleware` are `/invitations` and `/trust` (two routers).

Before this fix, none of that mattered: the anonymous branch returned `undefined`, so every
anonymous request in every service — the overwhelming majority — keyed to the same bucket.

**So the exposure was site-wide throttling, not just a login lockout.** `rateLimiters.standard` is
a module-level singleton; request-service mounts it on roughly twelve route groups
(`src/index.ts:76-181`), all sharing one 60-per-minute bucket across the entire user base. Turning
rate limiting on without fixing this would have throttled the whole demo. That is the likeliest
reason `RATE_LIMIT_DISABLED=true` was set on the demo host in the first place — the flag masked a
defect rather than merely relaxing a limit.

**Keying by IP is only meaningful if `req.ip` is the client.** No service set `trust proxy`, so
`req.ip` was the Docker gateway address for every proxied request. The original report concluded
that nginx also needed a forwarded-for header. It does not: every `location` block in
`infrastructure/nginx/nginx.conf` ends with `include /etc/nginx/proxy_params;`, a host file outside
this repository. Read read-only on the demo host on 2026-09-22, it sets `X-Real-IP` and
`X-Forwarded-For $proxy_add_x_forwarded_for`, and `nginx -T` confirms it is included in all 25
proxying location blocks.

### Decision

Derive rate limit keys from the client IP when the request is anonymous, and trust exactly one
proxy hop in every service nginx proxies — and in no other service.

#### 1. The key generator falls back to `ipKeyGenerator`, never `undefined`

```ts
keyGenerator: (req: Request) => {
  const userId = (req as any).user?.userId;
  if (userId) {
    return `user:${userId}`;
  }
  return ipKeyGenerator(req.ip ?? 'unknown');
},
```

`ipKeyGenerator` is express-rate-limit's own exported helper. It returns IPv4 unchanged and narrows
IPv6 to a `/56`, so a host cannot escape its bucket by rotating addresses inside its own prefix.

`req.ip` is undefined only when the socket has no remote address. `'unknown'` is then a single
fail-closed bucket, not an escape from limiting. An earlier draft also tried
`req.socket.remoteAddress` in between; that term is unreachable, because Express derives `req.ip`
from exactly that value (`proxy-addr` seeds its address list with the socket address), so whenever
`req.ip` is undefined the socket address is too.

The `user:<userId>` branch is kept, and it is not dead code: social-graph-service's six post-auth
limiters use it today (see Context). It is simply unreachable in the other eight services, whose
limiters all run before authentication. Where the presets promise "per user", that promise holds in
exactly one service; `packages/shared/CONTEXT.md` and `docs/IDEAS.md` record which is which rather
than leaving the reader to infer it from the preset comments.

#### 2. Every service nginx proxies — and only those — trusts exactly one hop

```ts
app.set('trust proxy', 1);
```

Applied to the eight services nginx has an upstream for: auth, community, geocoding, messaging,
notification, reputation, request, social-graph.

**The rule is the topology, not the presence of a limiter**, and the difference is not academic.
This ADR first said "every limiter-mounting service", which put `trust proxy` on
**cleanup-service** — a service with no upstream or `location` in
`infrastructure/nginx/nginx.conf`, so no nginx route reaches it at all. It is still reachable: it
publishes `127.0.0.1:3008:3008` (`docker-compose.yml:269`, not removed by the production
override), so anything on the host's loopback interface can call it, as can any container on the
Docker network. What it never has is a proxy in front, so there is no hop to trust. There `req.ip`
had been the unforgeable socket address. Trusting a hop that does not exist turned it into a
client-supplied header, and cleanup's `adminRateLimiter` (10/hour) is mounted *ahead* of
`adminAuthMiddleware` on destructive routes such as `/jobs/hard-delete`, so any caller on that
network could have reset its own bucket at will. That is strictly worse than the behaviour before
this ADR. cleanup-service therefore sets nothing, and the gate now asserts both directions.

Nine services mount a limiter; eight of them are proxied. The ninth is cleanup-service, whose
limiter keys on the socket address via express-rate-limit's built-in default — correct, and
unforgeable, precisely because no hop is trusted.

geocoding-service was nearly missed, and how is worth recording. It is plain JavaScript and
deliberately does not consume `@karmyq/shared` (`packages/shared/CONTEXT.md:56`), so the key
generator above never applied to it — its two limiters at `src/geocodingApp.js:17-18` use
express-rate-limit's built-in default, which is already per-IP. But it *is* proxied
(`infrastructure/nginx/nginx.conf:270`) and set no `trust proxy`, so both limiters keyed every
caller to the Docker gateway: the BUG-049 shape, reached by a different route. The first draft of
this ADR asserted "geocoding-service mounts none and is excluded", and the first draft of the gate
scanned `.ts` only, so neither the prose nor the machine could see it. A language-shaped hole in a
discovery gate is indistinguishable from a pass.

**Why `1` and not `true`.** `true` trusts the entire chain, so Express takes the leftmost
`X-Forwarded-For` entry — which the client controls. That would let any caller spoof `req.ip` and
escape its bucket at will, turning a correctness fix into a security regression.

**Why `1` and not `'loopback'`.** nginx runs on the host, not in a container (it is absent from
`docker-compose.prod.yml`), and proxies to `127.0.0.1:300X` published ports. From inside the
container the peer is the Docker gateway, e.g. `172.18.0.1`. `'loopback'` would not match it, and
the header would be ignored.

**Why one hop is spoof-proof here.** `karmyq.com` resolves to a single A record with no CNAME, so
nothing fronts nginx. `$proxy_add_x_forwarded_for` *appends* the real client to whatever the client
sent, so the trustworthy value is always last. Probed against the installed express 5.2.1 and
proxy-addr 2.0.7:

| `X-Forwarded-For` sent by the client | resulting `req.ip` |
|---|---|
| *(none)* | socket address |
| `203.0.113.9` | `203.0.113.9` |
| `9.9.9.9, 203.0.113.9` | `203.0.113.9` |
| `1.1.1.1, 2.2.2.2, 9.9.9.9, 203.0.113.9` | `203.0.113.9` |

A forged chain of any length cannot move `req.ip` off the client nginx observed.

**This value is topology-bound.** If anything is ever placed in front of nginx — a CDN, a load
balancer, Cloudflare — the hop count changes and `1` becomes wrong in the spoofable direction.
`docs/ARCHITECTURE.md` lists a CDN as a future consideration, so this is a live risk, not a
hypothetical. Any such change must revisit this ADR.

#### 3. No nginx change, and the dependency that creates

`infrastructure/nginx/nginx.conf` is already correct via `proxy_params`. Adding duplicate
`proxy_set_header` lines would be redundant at best, and at worst would shadow the host file with a
copy that drifts from it.

**The cost of that decision is an out-of-repo dependency, and it is worth stating plainly.** The
repo's own `nginx.conf` sets `X-Forwarded-For` zero times. All per-IP keying therefore rests on
`/etc/nginx/proxy_params`, a file this repository does not track, test or deploy. If that file
loses the header — a host rebuild, a distro change, or a move to an nginx container image that
ships no Debian `proxy_params` — then `req.ip` silently becomes the gateway again for every
service, and BUG-049 returns in full. Nothing would fail: the limiters still work, they simply
share a bucket.

The repo can only gate its own half, and now does: the regression gate asserts that **every**
`location` block proxying to a service upstream either includes `proxy_params` or sets
`X-Forwarded-For` to a value the client cannot dictate — `$proxy_add_x_forwarded_for` or
`$remote_addr`. Checking only for *presence* is not enough, and two review rounds were needed to
get this right: the first version matched raw text, so a commented-out include passed; the second
split on newlines and compared the header name case-sensitively, so
`proxy_set_header x-forwarded-for $http_x_forwarded_for;` alongside an intact include passed,
while a valid directive wrapped across two lines was wrongly rejected. Directives are now split on
`;`, nginx's actual terminator, the header name is matched case-insensitively, values are
unquoted, and an unterminated directive invalidates the block rather than being skipped. The host
file remains unverifiable from here. If nginx is ever containerised, the headers should move into
`nginx.conf` and this section should be revisited.

#### 4. Both halves are gated

`tests/regression/sprint-131-rate-limit-trust-proxy.test.ts` derives the proxied set at run time
from two live arbiters — nginx's `upstream` blocks and `services/registry.json`'s ports — and reads
the services' own **tracked `.ts` and `.js`** source. It asserts the `trust proxy` call by
TypeScript AST, checking the call shape and the literal, so a commented-out line, `true`, or the
words inside a string all fail. Deriving both sides rather than hard-coding them means a new
service, or a service that gains or loses an nginx upstream, is checked without anyone remembering
to update this test.

**It asserts both directions**: proxied services must trust exactly one hop, and non-proxied
services must trust none. The second half exists because its absence produced a real regression
(§2).

Every assertion was proven able to fail by injection, reverted after each:

1. `true` in auth-service → that service's case fails.
2. The line commented out in request-service → that service's case fails.
3. `return undefined` restored in the shared middleware → the key-generator case fails.
4. The line removed from geocoding's `.js` app → proves the non-TypeScript path is really covered.
5. The file pathspec reverted to `services/*/src/**/*.ts` → git expands that without matching any
   `src/index.ts`, so the gate would have checked nothing; **all eight** proxied cases fail rather
   than passing vacuously.
6. `trust proxy` added back to cleanup-service → the "must not trust any hop" case fails. This is
   the guard against repeating the §2 regression.
7. The `proxy_params` include deleted from the `/api/auth` location → the forwarded-header case
   fails.

The forwarded-header check carries its own matrix, because its first two versions each passed a
broken configuration. Seventeen variants of the `/api/auth` location, each applied to the real
file and reverted: **eleven must be rejected** — include deleted; include commented out;
`$http_x_forwarded_for`; `""`; include plus an unsafe override; a lowercase header name with and
without the include; the same wrapped across two lines; a quoted unsafe value; and an unterminated
directive — and **six must still be accepted**, so the check is shown to discriminate rather than
to reject anything unfamiliar: an explicit `$proxy_add_x_forwarded_for`, the same wrapped across
two lines, a lowercase safe spelling, a quoted safe value, `$remote_addr`, and the untouched
baseline. All seventeen behave correctly.

Per-IP behaviour itself is proven behaviourally in
`packages/shared/src/middleware/__tests__/sprint-131-rate-limit-key.test.ts`: two client IPs get two
buckets, a spoofed `X-Forwarded-For` prefix cannot escape, IPv6 keys by `/56`, and the authenticated
branch keys by user independent of IP.

### Consequences

**Rate limiting becomes safe to enable.** It is not enabled by this decision. The demo still runs
`RATE_LIMIT_DISABLED=true`, sourced from `~/karmyq/.env.demo` where an archived seed script appended
a second assignment that overrides the first. Flipping it is a demo operation requiring its own
authorization, and until it happens login has no brute-force limit.

**Limits are per-IP in eight services and per-user in one.** Everywhere except social-graph-service's
six post-auth limiters, callers behind one NAT share a bucket and one user on two networks gets two.
That is a real behavioural difference from what `RateLimitPresets` documents, and the presets' "per
user" wording is accurate only for those six mounts. Making per-user keying live elsewhere requires
moving limiters after `authMiddleware` in seven services, which would also stop them protecting
those routes against anonymous floods. Deferred to its own design pass, recorded in `docs/IDEAS.md`
[2026-09-22].

**`trust proxy` is now load-bearing.** A service that mounts a limiter without it silently collapses
to one bucket again. The gate exists precisely because that failure is invisible at runtime until
someone is wrongly throttled.

**Local development is unaffected.** With no proxy and no `X-Forwarded-For`, `req.ip` is the socket
address, which is the correct per-client key in that topology.
