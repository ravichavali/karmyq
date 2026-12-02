# Sprint 148: Reliable invitation codes — Design Spec

**Date**: 2026-12-02  
**Status**: Codex design checkpoint; Claude read-only review pending; implementation not started  
**Version**: current v11.120.0 (`package.json:3`); next version unallocated  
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

## Verified baseline

All repository citations below describe source at `652313fd`, before this planning-only checkpoint.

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
new service or dependency change. Keep Sprint 145/147 membership, consent, locking, rollback, attribution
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

## Data model and migration

Create **`infrastructure/postgres/migrations/20261202-invitation-code-hardening.sql`** (proposed new file).
Apply atomically and make reruns safe: drop the named CHECK with `IF EXISTS`, recreate it with
`^KARMYQ-[A-Z0-9]+-[0-9]{4}-([A-Z0-9]{4}|[A-F0-9]{32})$`, and `CREATE OR REPLACE` the existing
`auth.generate_invitation_code(TEXT, INTEGER)` signature, parameter names and year default.

Name segment: `COALESCE(NULLIF(UPPER(REGEXP_REPLACE(p_inviter_name, '[^A-Za-z0-9]', '', 'g')), ''), 'MEMBER')`.
Suffix: `upper(replace(gen_random_uuid()::text, '-', ''))`. Return one candidate per function call;
remove the old unbounded existence loop. The existing application's unique-index insertion and three
attempts remain authoritative. New output matches only the new branch of the CHECK.

No new table, column, index, extension, ownership or grants. Do not rewrite migration 009 or any issued
row. Preflight existing rows against the expanded CHECK and fail on unexpected data; never auto-repair.
Test legacy alphanumeric suffixes containing letters outside A–F, not only old hex examples.

Regenerate `init.sql` from the complete chain with `scripts/regenerate-init-sql.sh`; its default output
is `init.sql.generated`, so explicitly target `OUTPUT_INIT_SQL`. This script resets a scratch database
(`scripts/regenerate-init-sql.sh:68`, `:149`); use only a dedicated disposable PostgreSQL 15 container.
Windows has no local Docker: use the approved disposable-host workflow after maintainer authorization.
No demo data or live DB mutation is authorized by this design checkpoint. Preserve a pre-migration
fixture containing legacy invitations; apply the migration twice and compare its rows exactly.
The plan provides a dedicated upgrade rehearsal script and a separate fresh-init phase. The drift
runner uses `TEST_PG_CONTAINER`, `TEST_PG_USER`, `TEST_PG_DB` (`scripts/ci-apply-full-schema.sh:51`),
not the generator's `REGEN_PG_*`; explicitly set both groups and match Jest's `DATABASE_URL` to the
fresh DB. Load the newly generated init into an empty fresh DB before drift replay.

Rollback must retain the expanded CHECK once any new-format row exists. Do not restore the old narrow
CHECK or generator as a deployment rollback; prefer a forward correction compatible with both formats.

## API endpoints and error contract

| Endpoint | Auth / input | Result or change |
|---|---|---|
| POST `/invitations/generate` | Existing authenticated caller/community context | Same response keys; new code format; no admission-policy change. |
| GET `/invitations/validate/:code` | Public; trim decoded string; reject blank/non-string before SQL | Same successful preview `{inviter_name, community_id, community_name}`; missing and used both use generic unavailable response. Preview is advisory and does not grant/reserve admission. |
| POST `/invitations/accept` | JWT required; trim `body.invitation_code`; reject blank/non-string before SQL | Same successful admission/D1 payload; map known refusal classes at the public boundary as below. |

Define service-local `normalizeInvitationCode(value: unknown): string | null`: string `.trim()`, else NULL;
empty result NULL. Do not uppercase, strip interior whitespace, impose a new format check at lookup,
or normalize stored rows. Use it in public preview, acceptance route and defensively in the exported
acceptance operation. Direct invalid service input throws its existing validation-class error before
connecting; the route still handles its own malformed-input response before calling the operation.

All errors use `{success:false, error:string, message:string}`. Success uses the existing ADR-074 envelope.

| Condition | Public status / error | Message / handling |
|---|---|---|
| Invalid authentication | 401 `UNAUTHORIZED` | Existing auth contract; no lookup. |
| Read-only demo session attempts acceptance | 403 `FORBIDDEN` | Existing shared write guard; no lookup (`packages/shared/middleware/auth.ts:57`, `:157`). |
| Empty/non-string input | 400 `VALIDATION_ERROR` | `Invitation code must be a non-empty string`. |
| Preview: missing or used | 400 `INVITATION_UNAVAILABLE` | `This invitation cannot be used. Ask the person who invited you for a new link.` |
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
caller, internal code and reason; never log the bearer code. Remove the existing preview success log's
`invitationCode` field (`services/social-graph-service/src/index.ts:103`); also omit raw code from new logs.
This addresses explicit invitation logs, not a claim that every HTTP/proxy log redacts URL paths.

### Limiter placement

Keep current global, standard and preview limiters. Before `authMiddleware`, mount an acceptance-path-only
POST middleware using `createRateLimiter({windowMs:900000,max:30,message:...})`; it sees IP identity and
counts unauthenticated attempts too. After auth, attach a separate `max:10` factory instance only to
`router.post('/accept', ...)`. Put it before body validation so invalid bodies count. Existing auth
middleware decides unauthenticated requests; the user quota is never keyed on unverified request input.
Each instance owns its store. Reuse disable/multiplier semantics and normalized IPv6 IP behavior;
do not trust a client-supplied user ID or change `trust proxy`.

## Frontend changes

Keep the existing invitation page and account/session helpers. Trim the route value before preview
and acceptance; trim in API wrappers too so all frontend callers receive the same behavior. Preserve
path encoding and the preview's nested axios response (`response.data.data`); acceptance remains
`response.data`. No general API-client rewrite.

Separate registration, acceptance and session-refresh try/catch scopes. After registration, hide the
registration form and retain the account session. Offer the following state-specific recovery panel
in the existing card (`role="alert"` for the message; disable pending actions):

```text
Your account is ready
This community is full. Your account is ready, but you haven't joined this community.
[Explore communities]

You joined the community
We couldn't refresh your session. Refresh your sign-in to continue.
[Try refreshing again]  [Sign in again]
```

| Outcome | Recovery behavior |
|---|---|
| Registration refused | Existing form/error; no acceptance call, account-success claim or navigation. |
| Acceptance 401 | `Your session has expired. Sign in again to continue.` Offer `/login`; no automatic registration, acceptance retry or arrival bond. Do not assume the client will refresh invitation requests. |
| Acceptance 403 from auth guard | Show safe auth message and `/login` action. Demo copy: `This demo session is read-only. Sign in to use an invitation.` Never claim this session created an account. |
| Known admission refusal | Show account-created text plus mapped reason. `Explore communities` explicitly navigates to `/communities?welcome=true`; no automatic redirect or arrival bond. |
| Generic unavailable | Generic copy above plus ask-for-new-link guidance; no retry for that code. |
| 409 `CONFLICT`, 503 `ADMISSION_RETRY`, 429 | Explicit `Try invitation again` plus discovery. For 429 disable retry until Retry-After seconds elapse (fallback 900 seconds); retries only call acceptance. |
| Network failure or unexpected 500 during acceptance | Outcome is uncertain: `Your account is ready. We couldn't confirm whether you joined. Sign in again to check your communities.` Offer `/login` and discovery; no automatic acceptance retry, no assertion that admission rolled back. |
| Acceptance success, refresh fails | Store acceptance result in component state; retries call `/auth/login` only, never accept/register. Keep credentials only in component memory; offer `/login` if retry unavailable. |
| Actual acceptance + refresh success | Existing invitation arrival context and `/welcome`, derived from confirmed response and fresh session. |
| D1 already-member + refresh success | Open response `community_id`; no arrival bond. Refresh failure uses the same refresh-only recovery with `You're already a member` copy. |

After account creation, repeated submits cannot call registration again. If an authenticated session
exists on mount/reload, hide registration and show an explicit `Continue with this account` action
to accept only after a successful preview; do not auto-accept. A failed preview still displays the
safe unavailable message with sign-in/discovery actions. This is recovery via the existing session,
not persistent storage of passwords or speculative acceptance receipts. A reload loses the local
confirmed result; a used-code preview then cannot distinguish successful admission from other use.
The member can sign in and inspect their communities; do not fabricate a bond or membership.

For existing-session continuation, confirmed acceptance/D1 shows `You joined the community` /
`You're already a member` and `Sign in again to continue`, with a `/login` action only; it does not
call `/auth/login` with absent credentials or create arrival context. Refresh retry and the automatic
post-refresh welcome flow above apply to the freshly registered account while its credentials remain
in component memory. Distinguish "account created in this flow" from "stored session exists" in state
and copy. Invitation 401 deliberately bypasses automatic client refresh
(`apps/frontend/src/lib/api.ts:111`, `:162`), so the explicit sign-in panel is required.

## User guide and doc updates

- `docs/guides/joining-karmyq-guide.md`: invited path, copied-code whitespace, preserved issued links,
  unavailable-link guidance, explicit post-signup recovery, uncertain outcomes and refresh-only retry.
  Remove the automatic-discovery statement at line 40. Document the existence of rate limits without
  making a distributed guarantee.
- `apps/frontend/src/lib/onboarding/workflows.ts`: Communities → Your arrival explains explicit refusal
  recovery and that account creation does not prove joining.
- `services/social-graph-service/CONTEXT.md`: generation format/examples, lookup and public error matrix,
  limits/diagnostics, BUG-111 moved to Recent Fixes after implementation and verification.
- `services/registry.json`: the three invitation endpoint descriptions and social-graph notes.
- `apps/frontend/CONTEXT.md`: recovery states and wrapper changes. Create
  `apps/frontend/.claude/API_CHANGES.md` as the service-local workflow requires for frontend consumers;
  that file is absent at the planning base, so it is a proposed new document.
- Landing docs: author the guide/service sources above, then explicitly run `npm run generate-docs
  --workspace=apps/landing` and build. Commit relevant generated updates; discard only proven unrelated
  generated churn. No new nav slug is needed for the existing guide (`scripts/generate-docs.ts:320`).
- `docs/BUGS.md`: mark BUG-111 fixed in this sprint only after proof; release version stays pending until allocated.

## Acceptance and verification

1. Real SQL produces valid new-format candidates for `Mike Chen`, `José`, `李明`, `😀`, empty and NULL
   names; exact name segments include `MIKECHEN`, `JOS`, and `MEMBER`. Version nibble is 4; suffix contains
   only uppercase hex. A repeated-generation uniqueness check is a smoke check, not an entropy proof.
2. The migrated CHECK accepts old `KARMYQ-LEGACY-2026-Z9QX` and a new 32-hex suffix, rejects empty names,
   wrong lengths and non-hex long suffixes. Upgrade/rerun preserves rows; regenerated fresh-init works.
3. Preview and acceptance trim ASCII/Unicode outer whitespace, preserve interior whitespace and case,
   and bind SQL parameters. Old and new codes both validate/accept; all refusal paths preserve DB state.
4. Exact error matrix and internal diagnostic assertions pass; unknown errors stay opaque.
5. Real middleware allows first 10/user then blocks 11th across IPs; permits up to 30/IP across users then
   blocks 31st; a different IP/user remains usable. Test success/failure counting, unauthenticated IP
   attempts, IPv6 normalization, expiry, and disable/multiplier controls with explicit test environment.
6. UI tests cover every recovery row, no unsolicited navigation, retry payloads/call counts, delayed
   double submit, existing sessions, refresh-only retries, and old/new successful arrival paths.
7. New workspace tests start in `tests/tdd/`, run red, then promote explicitly to `tests/regression/`.
   Real DB cases use root `tests/integration/sprint-148-invitation-codes.integration.test.ts`, selected by CI.

## Critical implementation notes

1. Reuse `agent/codex/next-product`; planning only until Claude reviews this checkpoint. Keep one editor and a clean tree at role handoff.
2. Preserve issued codes and the Sprint 145/147 admission transaction. New generation uses a full UUID-v4 suffix; legacy links retain their guessing risk.
3. Add a new migration and regenerate `init.sql`; never hand-edit generated SQL or rewrite migration 009. A dedicated disposable DB requires maintainer authorization on this Windows host.
4. Trim outer whitespace only at both lookup boundaries. Keep case, interior text, bound SQL parameters and frontend URL encoding.
5. Preview remains a validity oracle. Group unusable-code refusals at serialization; retain internal diagnostic reasons without logging bearer codes.
6. Acceptance limits are 10/user and 30/IP per 15 minutes, process-local, using separate existing-factory instances before/after auth; preserve existing environment controls.
7. Account creation, acceptance and refresh have separate outcomes. Never re-register during recovery, retry acceptance after an uncertain result automatically, or re-accept after confirmed success.
8. Explicitly promote workspace TDD tests, run root real-DB integration cases, update source and landing docs, and complete all four quality gates before push. No version, ADR number, dependency lane, merge or deploy is allocated here.
