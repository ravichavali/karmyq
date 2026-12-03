# Sprint 148: Reliable invitation codes — Design Spec

**Date**: 2026-12-02

**Status**: Claude approved `7ec7ebed` to execute (maintainer-pasted re-review); four clarifications
recorded here. Maintainer accepted the frontend expansion, required a pre-merge catalog check and
retained abort-on-owner-mismatch on 2026-12-02; implementation follows the clarification commit.

**Version**: v11.121.0 allocated by the maintainer on 2026-12-03 (`package.json:3`); release pending admin merge and deployment.

**Sprint Branch**: `agent/codex/next-product`

## Overview

An inviter whose name contains no ASCII letters or digits cannot currently generate an invitation
(BUG-111). New codes also have a guessable suffix, copied whitespace breaks lookup, and a person whose
account was created but whose invitation was refused is silently sent to discovery.

This sprint fixes code generation and lookup and makes signup outcomes explicit. It retains issued
links and the invited landing's inviter/community preview. The maintainer delegated the remaining
choices to Codex on 2026-12-02 and requested a committed spec/plan for Claude to review read-only.
These choices are recorded for review, not represented as separate maintainer policy answers.

### Core principle: State what actually completed

Creating an account, accepting an invitation and refreshing a session are separate outcomes.

### Frontend scope expansion — explicit bundle

The automatic 401 path for all frontend requests, login-generation marker, safe login return and
login secret-log cleanup expand the invitation-code scope. They belong in this product PR because
the invite page is wrapped by authenticated providers (`apps/frontend/src/pages/_app.tsx:63-66`),
which issue concurrent calls (`apps/frontend/src/contexts/NotificationContext.tsx:73-74`,
`apps/frontend/src/contexts/ProviderContext.tsx:53`). Switching account on invite can therefore replay
a provider's old request as the new account unless refresh/retry coordination covers the shared client.
The larger regression surface is ordinary authenticated requests and sign-in; the shared-flight,
generation and login tests cover it. Record this expansion and why it is bundled in the eventual PR
Summary. **Maintainer accepted this expansion on 2026-12-02** in response to the explicit scope question.
Post-merge CodeQL review must include both `api.ts` and `pages/login.tsx` (new redirect).

## Verified baseline

Repository citations describe product source re-read at `e5417116` (unchanged from `652313fd`).

| Evidence | Current behavior |
|---|---|
| `infrastructure/postgres/migrations/009_social_graph.sql:29`, `:232`, `:234` | CHECK requires four alphanumeric suffix characters; generator uses four hex characters from `MD5(RANDOM())` and strips non-ASCII name characters without a fallback. |
| `services/social-graph-service/src/services/invitationGeneration.ts:80`, `:89` | Generation already retries insertion collisions at most three times; do not replace this arbitration with a preflight existence check. |
| `services/social-graph-service/src/routes/invitations.ts:46`, `:52`; `src/services/invitationAcceptance.ts:88` in the same service | Blank detection trims, but acceptance looks up the original code. |
| `services/social-graph-service/src/index.ts:58`, `:82`, `:95`, `:110` | Public preview uses untrimmed input, distinguishes used codes, and returns inviter/community identity on success. |
| `services/social-graph-service/src/index.ts:20`, `:45`, `:135`, `:138` | Exactly one trusted proxy hop; global limiter before auth; invitation standard limiter after auth. |
| `packages/shared/middleware/rateLimit.ts:91`, `:125`; `node_modules/express-rate-limit/dist/index.cjs:864` | Factory supports limits/environment controls, keys authenticated callers by user and others by normalized IP, counts successful/failed requests, and uses the library's default MemoryStore. |
| `apps/frontend/src/pages/invite/[code].tsx:86`, `:95`, `:97`, `:129` | Registration stores a session first; acceptance and re-login share one catch that redirects to discovery. |
| `apps/frontend/src/lib/api.ts:915`, `:918`; `apps/frontend/src/lib/socialGraphUrls.ts:6` | Preview uses raw axios (nested envelope); acceptance uses the service client (unwrapped payload); URL builder encodes the path segment. |
| `tests/jest.integration.config.js:17`, `:38`; `.github/workflows/ci.yml:321`, `:330`; `.npmrc:4` | CI replays migrations and runs the root integration config; lifecycle scripts are disabled. Explicitly promote new workspace tests; do not rely on posttest. |

## Goals and boundaries

- Generate a valid code for ASCII, mixed-script, non-Latin, emoji-only, empty and NULL name inputs.
- Strengthen all newly generated suffixes; keep old links and invitation history byte-for-byte.
- Trim surrounding whitespace in both server lookups and frontend requests; preserve case and interior text.
- Explain refusals with safe next actions, and distinguish a successful admission whose refresh failed.
- Add focused acceptance throttles and document their limits.

No expiry/revocation policy, transliteration dependency, bulk rewrite of issued codes, new authorization
policy, admission-transaction rewrite, registration atomicity redesign, distributed limiter store,
new service or dependency change. Frontend session refresh reuses the existing auth endpoint and
membership read; auth-service/community-service behavior is unchanged. Keep Sprint 145/147 membership, consent, locking, rollback, attribution
and collision guarantees. No ADR is proposed: this extends the existing invitation contract within one
service. If implementation requires an architectural change, stop and obtain an allocated ADR number.

## Choices and alternatives

| Decision | Selected approach and reason | Alternatives considered |
|---|---|---|
| Name fallback | Preserve existing ASCII stripping and uppercase; use `MEMBER` when empty, including NULL. Works without language assumptions or a dependency. | Transliteration adds policy/dependencies; identifier-derived names expose unnecessary identity. |
| Random suffix | `upper(replace(gen_random_uuid()::text, '-', ''))`: full random UUID-v4 rendered as 32 hex characters. PostgreSQL 15 provides the function directly. | Shorter suffix trades guessing resistance for typing convenience; links/copy already carry codes. Reissuing all links breaks compatibility. |
| Issued codes | CHECK accepts legacy four-character alphanumeric suffix OR new 32-character hex suffix. Never update issued rows. | Invalidating legacy links would remove their residual guessing risk but breaks the agreed preservation choice. |
| Disclosure | Retain successful public preview; group unusable-code failures, preserve actionable admission errors. | Retaining all reasons reveals more state; an opaque preview would remove existing invited-arrival context and is a larger product change. |
| Acceptance limits | 10/user plus 30/IP per 15 minutes. Reuse the factory twice across the auth boundary. | User-only permits account rotation; existing 60/minute standard limit is too broad. A distributed store is separate infrastructure work. |

PostgreSQL documents `gen_random_uuid()` as a random version-4 UUID in its
[PostgreSQL 15 UUID functions reference](https://www.postgresql.org/docs/15/functions-uuid.html).
The UUID version/variant contain fixed bits; do not claim 128 random bits merely because there are 32 hex digits.
Successful preview remains a validity oracle. Grouping failures does not eliminate that oracle, and retained
legacy links retain their small suffix search space. Limits are per process and reset on process restart.
Public preview's unchanged **10 requests/IP per 15 minutes** remains the tighter shared-network
onboarding cap; 30 acceptance attempts/IP does not promise 30 complete signups from that network.

## Data model and migration

Create **`infrastructure/postgres/migrations/20261202-invitation-code-hardening.sql`** (proposed new file).
Use one `DO $migration$ ... $migration$` statement, with **no file-level BEGIN/COMMIT**, so DDL and
assertions are atomic under both appliers. Deploy wraps each file; CI/regeneration autocommits statements
and strips ordinary file wrappers (`scripts/apply-migrations.sh:83`,
`docs/gotchas/migration-appliers-disagree-on-transaction-wrapping.md`). Within the block:

1. Preflight existing invitation rows against the expanded regex. Never repair/rewrite them.
2. `DROP FUNCTION IF EXISTS auth.generate_invitation_code(TEXT, INTEGER)` without CASCADE, then create
   that function with `p_inviter_name`, `p_year` and the existing year default. Use nested dollar quoting
   for the function body. This handles legacy parameter names; CREATE OR REPLACE alone cannot
   (`infrastructure/postgres/migrations/009_social_graph.sql:213-220`). Unknown dependencies fail closed.
3. Drop the named `invitation_code_format` with IF EXISTS and add the validated CHECK
   `^KARMYQ-[A-Z0-9]+-[0-9]{4}-([A-Z0-9]{4}|[A-F0-9]{32})$`.
4. Before the block ends, query live catalogs: `pg_proc` joined to `pg_namespace` must contain exactly
   one routine named `auth.generate_invitation_code`, with `(TEXT, INTEGER) -> TEXT`; `pg_constraint`
   on `auth.user_invitations` must contain exactly one CHECK referencing the `invitation_code`
   attribute (identify it via `pg_attribute.attnum` and `conkey`), named `invitation_code_format`,
   validated, carrying the new expression. Compare the CHECK definition and prove old/new positive
   and malformed negative examples in real DB tests; count/name alone is insufficient.

A renamed or extra old CHECK is **not silently removed**: the final catalog check raises, rolling
back the whole block and deploy ledger insert. Report its catalog definition for maintainer review.
Likewise abort on extra generator overloads. This is the selected safe response to unknown live drift;
the demo catalog was UNVERIFIED during planning. The maintainer-supplied 2026-12-03 read-only snapshot
now supports the unchanged migration's guards (runner/owner `karmyq_prod`, default ACL, one legacy
code CHECK, no dependents/overloads, zero invitation rows); see the handoff's attributed record.
A read-only demo query is optional during implementation, not a prerequisite to
writing this migration. Rehearse both drifted and canonical schemas; a healthy HTTP endpoint alone
cannot establish generation works.

Every explicit migration guard raises a fixed message with prefix `S148_INVITATION_GUARD:` and a
controlled reason token: `E_ROWS`, `E_ROUTINE_COUNT`, `E_ROUTINE_SIGNATURE`, `E_OWNER`, `E_ACL`,
`E_CHECK_COUNT`, `E_CHECK_DEFINITION` or `E_DDL`. Do not interpolate free-form catalog text in the ERROR line.
The DO block's exception handler preserves these controlled guard errors and converts other DDL
exceptions to fixed `S148_INVITATION_GUARD:E_DDL` with original SQLSTATE in DETAIL; native errors such
as dependency failures must not slip through the same CI allowlist.
CI replay filters errors containing `already exists`, `does not exist`, `duplicate`, `multiple primary
keys`, `cannot drop`, `cannot alter`, `is not a` or `no partition`
(`scripts/ci-apply-full-schema.sh:132`); the prefix alone cannot override that filter. Fixed messages
must avoid every filtered phrase. Test actual replay rejects a forced prefixed guard, paired with a
successful replay; do not count a failure caused by an unrelated sentinel as this proof.

Name segment: `COALESCE(NULLIF(UPPER(REGEXP_REPLACE(p_inviter_name, '[^A-Za-z0-9]', '', 'g')), ''), 'MEMBER')`.
Suffix: `upper(replace(gen_random_uuid()::text, '-', ''))`. Return one candidate per function call;
remove the old unbounded existence loop. The existing application's unique-index insertion and three
attempts remain authoritative. New output matches only the new branch of the CHECK.

No new table, column, index, extension or intended ownership/grant policy. Drop/create can affect custom
live grants: inventory them before dropping; if non-default ACL/ownership differs from the supported
baseline, fail closed for maintainer reconciliation rather than silently discarding access. Do not rewrite migration 009 or any issued
row. Preflight existing rows against the expanded CHECK and fail on unexpected data; never auto-repair.
Test legacy alphanumeric suffixes containing letters outside A–F, not only old hex examples.

Drift cases live in CI-selected `tests/integration/sprint-148-invitation-codes.integration.test.ts`:
one checked-out client per case, `BEGIN`, create the drift fixture, snapshot it, `SAVEPOINT before_migration`,
execute the single-DO migration, then `ROLLBACK TO SAVEPOINT` after expected errors and compare catalogs/rows.
Always outer `ROLLBACK` in finally, including successful stale-parameter/replay cases. This restores the
canonical schema before the next case; root integration is serial (`tests/jest.integration.config.js:51`).
Real deploy-runner/ledger cases are separately host-only, require explicit disposable-host authorization,
and never run the deploy runner against CI's shared database. Pre-PR failing-first and root DB runs on
Windows also require that approved host; ordinary feature pushes do not run the main integration workflow
(`.github/workflows/ci.yml:3-7`). No DB authorization is inferred from approval of the frontend scope.

**Pre-merge catalog policy — maintainer decision, 2026-12-02:** require the maintainer supplies a read-only
demo catalog snapshot (execution role/current_user, generator signature/owner/ACL/overloads and all
invitation-code CHECK definitions). Compose's `POSTGRES_USER` fallback is `karmyq_user`
(`infrastructure/docker/docker-compose.prod.yml:219`), while standing demo-data instructions name
`karmyq_prod`; neither proves the actual function owner. Existing selected policy remains **abort on
owner mismatch**, with no silent owner restoration. The maintainer approved retaining that default;
changing it needs a new explicit decision after evidence. No agent demo read or mutation is authorized here.

On Windows, generate init via **`.github/workflows/regenerate-init-sql.yml` workflow_dispatch** on
the feature branch and download `regenerated-init-sql`. Before dispatch, prove the branch's committed
init is byte-identical to fetched origin/master's init. Manual dispatch seeds from that committed file
and skips independent byte comparison (`:53-61`); the later product PR run seeds from the base revision
and performs the independent comparison (`:142`). If the precondition fails, do not use a circular
manual seed: obtain an independently base-seeded regeneration instead. No demo access or approval is
needed for this existing Actions workflow. Do not run it during this planning-only task.

Rely on the product PR's regeneration check for deterministic regeneration, fresh-init boot, exact ledger,
full-chain drift replay and byte-for-byte equality (`.github/workflows/regenerate-init-sql.yml:75-176`).
Do not duplicate it with a Windows-local Docker phase. For upgrade proof, obtain an approved disposable
host DB, load base init plus legacy rows, run **`scripts/apply-migrations.sh` itself**, assert exactly one
new migration/ledger row, then rerun and assert no pending migrations and unchanged rows. Test direct
DDL replay twice too, including stale parameter names and renamed/additional CHECK failures with
complete rollback. Do not introduce a wrapper that reimplements the migration runner.

Rollback must retain the expanded CHECK once any new-format row exists. Do not restore the old narrow
CHECK or generator as a deployment rollback; prefer a forward correction compatible with both formats.

## API endpoints and error contract

| Endpoint | Auth / input | Result or change |
|---|---|---|
| POST `/invitations/generate` | Existing authenticated caller/community context | Same response keys; new code format; no admission-policy change. |
| GET `/invitations/validate/:code` | Public; trim decoded string; reject blank/non-string before SQL | Same successful preview `{inviter_name, community_id, community_name}` only for unused code with active community and active inviter membership; all unusable cases get generic unavailable. Preview is advisory and does not grant/reserve admission. |
| POST `/invitations/accept` | JWT required; trim `body.invitation_code`; reject blank/non-string before SQL | Same successful admission/D1 payload; map known refusal classes at the public boundary as below. |

Define service-local `normalizeInvitationCode(value: unknown): string | null`: string `.trim()`, else NULL;
empty result NULL. Do not uppercase, strip interior whitespace, impose a new format check at lookup,
or normalize stored rows. Use it in public preview, acceptance route and defensively in the exported
acceptance operation. Direct invalid service input throws a typed acceptance error before
connecting; the route still handles its own malformed-input response before calling the operation.
Give that direct-operation rejection the distinct internal code `INVITATION_INPUT_INVALID`; its
presenter returns `400 VALIDATION_ERROR`. Keep self-invitation's existing internal `VALIDATION_ERROR`
mapped to unavailable; do not use one internal code for both cases.

Preview's query must require `c.status='active'` and an `EXISTS` membership row for stored inviter and
community with `status='active'` (including nullable member role). Check those before returning identity.
Absent/used/missing or inactive community/inactive inviter all receive identical unavailable responses.
Do not check capacity or invitee-specific state publicly; admission still rechecks everything under locks.

All errors use `{success:false, error:string, message:string}`. Success uses the existing ADR-074 envelope.

| Condition | Public status / error | Message / handling |
|---|---|---|
| Invalid authentication | 401 `UNAUTHORIZED` | Existing auth contract; no lookup. |
| Read-only demo session attempts acceptance | 403 `FORBIDDEN` | Existing shared write guard; no lookup (`packages/shared/middleware/auth.ts:57`, `:157`). |
| Empty/non-string input | 400 `VALIDATION_ERROR` | `Invitation code must be a non-empty string`. |
| Preview: missing, used, missing/inactive community, inactive/missing inviter | 400 `INVITATION_UNAVAILABLE` | `This invitation cannot be used. Ask the person who invited you for a new link.` |
| Accept: missing, used, own code, bound to another invitee, missing/inactive community, inactive/missing inviter | 400 `INVITATION_UNAVAILABLE` | Same exact generic copy. No IDs or internal refusal reason. |
| Capacity | 400 `COMMUNITY_FULL` | Retain backend message; UI: `This community is full. Your account is ready, but you haven't joined this community.` |
| Caller requires restoration | 409 `MEMBERSHIP_RESTORE_REQUIRES_STAFF` | Retain staff-restoration instruction. |
| Repeat inviter/community attribution | 409 `INVITATION_CONFLICT` | Retain different-inviter/public-rejoin guidance. |
| Concurrent membership change | 409 `CONFLICT` | Retain retry guidance. |
| Deadlock/serialization | 503 `ADMISSION_RETRY` | Retain retry guidance; no automatic retry. |
| Acceptance quota | 429 `RATE_LIMIT_EXCEEDED` | `Too many invitation attempts. Please try again later.`; preserve factory Retry-After behavior. |
| Unexpected failure | 500 `INTERNAL_ERROR` | Opaque failure; do not show raw exception text. |

Keep `InvitationAcceptanceError`'s internal reasons and the transaction's order intact. Define a
service-local presenter for known typed errors; only route serialization groups them. The existing
service `VALIDATION_ERROR` is self-invitation inside a valid route request; test that mapping explicitly.
The route's malformed-input error stays separate. Preserve precise operator diagnostics with route,
caller, internal code and reason; new explicit diagnostics omit the bearer code. Remove the existing preview success log's
`invitationCode` field (`services/social-graph-service/src/index.ts:103`); also omit raw code from new logs.
**Residual exposure:** the service still logs the full preview bearer code through the shared request
logger: it emits `req.path` in both message and metadata (`packages/shared/utils/logger.ts:289-298`),
mounted at `services/social-graph-service/src/index.ts:44`. Removing the explicit success field does
not redact these logs. State this plainly in CONTEXT and the security-review disposition. Shared request
logger/proxy redaction is deferred from this sprint; no claim of bearer-code secrecy from service logs.

### Limiter placement

Keep current global, standard and preview limiters. Before `authMiddleware`, mount an acceptance-path-only
POST middleware using `createRateLimiter({windowMs:900000,max:30,message:...})`; it sees IP identity and
counts unauthenticated attempts too. After auth, attach a separate `max:10` factory instance only to
`router.post('/accept', ...)`. Put it before body validation so invalid bodies count. Existing auth
middleware decides unauthenticated requests; the user quota is never keyed on unverified request input.
Each instance owns its store. Reuse disable/multiplier semantics and normalized IPv6 IP behavior;
do not trust a client-supplied user ID or change `trust proxy`.

## Frontend changes

Keep the invitation page and existing account/session helpers. Trim page and wrapper inputs. Preserve
encoded paths, preview's nested raw-axios response (`response.data.data`) and acceptance's unwrapped
`response.data`. Add the narrow refresh operation below; preserve other API/client behavior.

### Refresh without passwords

Use existing POST `/auth/refresh`, which returns `{token, refreshToken}` and rebuilds community claims
(`services/auth-service/src/routes/auth.ts:339-365`). Registration already stores the refresh token
(`apps/frontend/src/lib/session.ts:28`). Never retain the password after registration for recovery.

Export `refreshAuthSession()` from `apps/frontend/src/lib/api.ts`: use raw axios for the fixed auth
refresh URL, so a refresh 401 cannot recursively invoke the error interceptor. Share a single pending
refresh promise with the existing automatic 401 path; concurrent callers must not rotate the same
refresh token twice. Persist both returned tokens and rebuild the existing user's community display
state via `persistMembershipToken`; refresh has no `user` object, so do not call `setAuthSession` with
missing user data. Validate response/token identity before storing; an account/session switch while
refresh is pending must discard that old result. The helper has no hard redirect; callers choose recovery.
Confirmed admission uses optional `{afterPending:true}`: if a flight already exists, await it then
start/join a new rotation with its rotated token. Its membership read must start after admission;
an older provider flight can contain pre-admission claims. Failed automatic refresh on an invite
route rejects without clearing/navigation so explicit invitation recovery survives provider/read errors.
The automatic interceptor's failure clear/redirect on other routes is guarded by captured session identity so an
old request cannot log out a newer account. Preserve other interceptor behavior and response unwrapping
for retried ordinary requests. Remove existing login auth-response debug logs that print tokens or
password-bearing request configuration (`apps/frontend/src/pages/login.tsx:23-26`); test secret omission.

Bind retries to the **original request's** session at dispatch, not the session present when its 401
arrives. Capture the request-token userId and a login-generation marker; before any refresh/replay,
compare them with the current selected session. A late A response after switching to B is rejected
without refreshing B, replaying A's request, clearing B or navigating. Extend existing `session.ts`
helpers with `getAuthSessionGeneration(): string | null`: a local random generation stored as
`karmyq_session_generation`, replaced on `setAuthSession`, removed on `clearAuthSession`, lazily
established for an existing token that lacks it. Token refresh preserves that generation. It is a
client coordination marker, never an authorization credential. Both invite operations and automatic
interceptor use the captured principal/generation; pending promise cleanup cannot erase a newer flight.

An acceptance **401** occurs before the admission operation. Refresh once, then retry acceptance once
with the same normalized code. A second 401 or missing/invalid refresh token shows sign-in recovery;
never loop or retry on 403. A transport failure during refresh does not imply admission failure.
`/invitations` deliberately bypasses automatic refresh (`apps/frontend/src/lib/api.ts:111-115`),
so this bounded retry belongs to the invitation flow. Post-success refresh and explicit refresh retry
call this helper only; they never accept/register again.

For a lost acceptance response/500, refresh once and query existing
`communityService.getMyCommunities(userId)` (server identity comes from JWT; full active memberships at
`services/community-service/src/routes/communities.ts:366-395`). If the preview's community is present,
offer/open that community with **no invitation bond**: membership is confirmed, that acceptance/attribution
is not. If absent, report `We couldn't confirm an active membership in this community. You can check
again or explore communities.` The endpoint filters both member and community status; absence cannot
prove nonmembership if the community was deactivated (`services/community-service/src/routes/communities.ts:388`).
Offer check-again/discovery without inferring whether an earlier admission committed then changed. If refresh/read fails, keep
`We couldn't confirm whether you joined` plus `Check membership again` and discovery/sign-in as appropriate.
Do not retry the uncertain acceptance automatically. Refreshed JWTs contain at most 15 communities
(`services/auth-service/src/routes/auth.ts:61-65`); token absence alone is never nonmembership proof.

### Account choice and recovery states

Decode session mode only for display/flow hints, never authorization. A token carrying
`sessionMode:'demo_read_only'` is no real account for this page, even when expired: show registration
and sign-in options. On real registration `setAuthSession` replaces demo state as today. A stale
`demoContext` alone does not override a normal token (`apps/frontend/src/pages/demo.tsx:37-44`).
For a non-demo stored session, show **`Continue as {name} ({email})`** and **`Use a different account`**
before any acceptance. The latter calls `clearAuthSession`, clears local acceptance/arrival recovery
state, invalidates pending operations and displays registration/sign-in choices. Never auto-consume an
invitation using whichever account happens to be stored. Keep identity fixed across pending steps and
disable account switches while a request is pending; ignore late responses after unmount/session change.

Separate registration, acceptance, refresh and membership-read outcomes. Account-created wording is
only for registration completed in this flow. Use the existing card with an accessible alert and
disabled pending actions:

```text
Your account is ready
This community is full. Your account is ready, but you haven't joined this community.
[Explore communities]

You joined the community
We couldn't refresh your session. Try again to continue.
[Try refreshing again]  [Sign in again]
```

| Outcome | Recovery behavior |
|---|---|
| Registration refused | Existing form/error; no acceptance call, account-success claim or navigation. |
| Acceptance 401 | Refresh once then accept once; on persistent auth failure show `Your session has expired. Sign in again to continue.` Preserve invitation through sign-in; no bond on failure. |
| Acceptance 403 from auth guard | No refresh/retry. Demo session shows registration/sign-in choices with `This demo session is read-only. Create an account or sign in to use an invitation.` Never claim demo created an account. |
| Known admission refusal | Show mapped reason; account-created prefix only if registration completed in this flow. `Explore communities` explicitly navigates to `/communities?welcome=true`; no automatic redirect or arrival bond. |
| Generic unavailable | Generic copy above plus ask-for-new-link guidance; no retry for that code. |
| 409 `CONFLICT`, 503 `ADMISSION_RETRY`, 429 | Explicit `Try invitation again` plus discovery. For 429 disable retry until Retry-After seconds elapse (fallback 900 seconds); retries only call acceptance. |
| Network failure or unexpected 500 during acceptance | Outcome uncertain; refresh plus full membership read as above. No speculative bond or automatic acceptance retry. Account-created prefix only when applicable. |
| Acceptance success, refresh fails | Retain confirmed result; retry `/auth/refresh` only. Sign-in uses `/login` with its default dashboard destination, avoiding a consumed invitation. No password retention. |
| Actual acceptance + refresh success | Existing invitation arrival context and `/welcome`, derived from confirmed response and fresh session. |
| D1 already-member + refresh success | Open response `community_id`; no arrival bond. Refresh failure uses the same refresh-only recovery with `You're already a member` copy. |

After account creation, repeated submits cannot call registration again. If an authenticated session
exists on mount, require explicit account confirmation; demo is excluded. Confirmed real-session
acceptance uses the normal refresh/welcome or D1 completion, without signup credentials. Key the flow
by normalized code so route changes discard receipts/recovery and require fresh confirmation.
Unavailable preview shows generic copy and sign-in/discovery choices; network/5xx previews offer
retry of the same link, and preview429 honors Retry-After (900-second fallback). Transient failures
must not imply an unusable code or advise replacement. Never render registration
as a retry of an account already created in this component.

Before confirmed admission, sign-in recovery links to `/login?returnTo=<encoded /invite/{code}>`.
After confirmed admission or D1 success, use plain `/login` and its default dashboard destination;
reloading a used code cannot restore a receipt. Update `login.tsx` to accept only
a strictly local `/invite/<one encoded code segment>` return target after successful authentication;
reject schemes, protocol-relative URLs, backslashes, control characters and any other destination.
Keep the default `/dashboard` when no valid target exists. The current unconditional dashboard redirect
(`apps/frontend/src/pages/login.tsx:39`) loses invitation context. Return to the invitation with no
automatic acceptance; show/confirm the newly signed-in identity. A used preview after reload remains
unavailable; do not persist/fabricate a receipt or bond to bypass preview. Retrying generic unavailable
code needs a new link. No password or refresh token is stored in navigation parameters.

## User guide and doc updates

- `docs/guides/joining-karmyq-guide.md`: invited path, copied-code whitespace, preserved issued links,
  unavailable-link guidance, explicit post-signup recovery, account choice/demo handling, uncertain
  membership checks and refresh-only retry.
  Remove the automatic-discovery statement at line 40. Document the existence of rate limits without
  making a distributed guarantee.
- `apps/frontend/src/lib/onboarding/workflows.ts`: Communities → Your arrival explains explicit refusal
  recovery and that account creation does not prove joining.
- `services/social-graph-service/CONTEXT.md`: generation format/examples, catalog/rollback safety, preview
  eligibility, public error matrix, limits/diagnostics and explicit full-code request-log exposure;
  BUG-111 moved to Recent Fixes after implementation and verification. Explain the preview/IP bottleneck.
- `services/registry.json`: the three invitation endpoint descriptions and social-graph notes.
- `apps/frontend/CONTEXT.md`: recovery, token-only refresh, account choice and login-return contract.
  Do not create `apps/frontend/.claude/API_CHANGES.md`: it is absent and has no reachable history; the
  lone instruction in social-graph's old local README is treated as stale for this sprint. Keep the
  consumer record in the existing canonical frontend CONTEXT. Maintainer may reconcile that old
  instruction separately; no process-file change is bundled here.
- Landing docs: author the guide/service sources above, then explicitly run `npm run generate-docs
  --workspace=apps/landing` and build. Commit relevant generated updates; discard only proven unrelated
  generated churn. No new nav slug is needed for the existing guide (`scripts/generate-docs.ts:320`).
- `docs/BUGS.md`: mark BUG-111 fixed in this sprint only after proof; release version stays pending until allocated.

## Acceptance and verification

1. Real SQL produces valid new-format candidates for `Mike Chen`, `José`, `李明`, `😀`, empty and NULL
   names; exact name segments include `MIKECHEN`, `JOS`, and `MEMBER`. Version nibble is 4; suffix contains
   only uppercase hex. A repeated-generation uniqueness check is a smoke check, not an entropy proof.
2. The migrated CHECK accepts old `KARMYQ-LEGACY-2026-Z9QX` and a new 32-hex suffix, rejects empty names,
   wrong lengths and non-hex long suffixes. Upgrade/rerun preserves rows, handles stale parameter names,
   and rolls back renamed/additional CHECKs, extra overloads, unsupported ACL and forced postcondition failure.
   Actual deploy runner applies exactly one migration then zero. PR regeneration proves fresh-init/replay.
3. Preview and acceptance trim ASCII/Unicode outer whitespace, preserve interior whitespace and case,
   and bind SQL parameters. Old and new codes both validate/accept; all refusal paths preserve DB state.
4. Exact error matrix and internal diagnostic assertions pass; unknown errors stay opaque.
5. Real middleware allows first 10/user then blocks 11th across IPs; permits up to 30/IP across users then
   blocks 31st; a different IP/user remains usable. Test success/failure counting, unauthenticated IP
   attempts, IPv6 normalization, expiry, and disable/multiplier controls with explicit test environment.
6. UI/client tests cover every recovery row, bounded 401 retry, shared-flight refresh success/failure,
   session-switch races (including old A request's delayed 401 after selecting B), no password retention,
   demo-to-signup, explicit displayed-account choice,
   login-return validation, delayed double submit, full available-membership reconciliation (including >15
   memberships and a community deactivated after admission, with absence never proving nonmembership),
   refresh-only retries, no speculative bond, and old/new successful arrival paths. Correct the stale
   service integration invitation assertions or label their coverage limitations; do not claim CI runs that tier.
7. New workspace tests start in `tests/tdd/`, run red, then promote explicitly to `tests/regression/`.
   Real DB cases use root `tests/integration/sprint-148-invitation-codes.integration.test.ts`, selected by CI.

## Critical implementation notes

1. Reuse `agent/codex/next-product`; Claude and the maintainer approved execution after the clarification commit. Keep one editor and a clean tree at role handoff.
2. Preserve issued codes and the Sprint 145/147 admission transaction. New generation uses a full UUID-v4 suffix; legacy links retain their guessing risk.
3. Put migration DDL/catalog assertions in one DO block, with no file BEGIN/COMMIT. Drop/recreate the generator; fail closed on unknown catalog drift with fixed S148_INVITATION_GUARD errors that avoid CI-filtered phrases. Regenerate via Actions on Windows; disposable-host rehearsal and pre-PR failing-first/root DB runs require explicit maintainer authorization.
4. Trim outer whitespace only at both lookup boundaries. Keep case, interior text, bound SQL parameters and frontend URL encoding.
5. Preview remains a validity oracle and checks live inviter/community eligibility. Group unusable-code refusals; distinguish invalid input internally. Remove explicit code logs but document that shared request logs still contain the preview code.
6. Acceptance limits are 10/user and 30/IP per 15 minutes, process-local, using separate existing-factory instances before/after auth; preserve existing environment controls.
7. Use shared-flight `/auth/refresh`, no retained password; refresh/retry acceptance once on 401 only. Demo may register; real accounts require explicit identity choice. Never re-register during recovery, retry uncertain acceptance automatically or re-accept confirmed success; reconcile membership without inventing a bond.
8. Explicitly promote workspace TDD tests, run root real-DB integration cases, update source and landing docs, and complete all four quality gates before push. No version, ADR number, dependency lane, merge or deploy is allocated here.
