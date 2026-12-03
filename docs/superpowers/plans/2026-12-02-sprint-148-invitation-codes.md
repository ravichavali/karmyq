# Sprint 148: Reliable invitation codes — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this
> plan task-by-task in a later chat after checkpoint review. If the maintainer instead selects
> superpowers:subagent-driven-development, use that skill's routing; Claude's implementers and
> per-task reviewers use sonnet (haiku for mechanical one-file work), final whole-branch review opus.
> Codex uses available model identifiers and the session model for judgment reviews; do not copy
> unsupported provider model names into a dispatch. Steps use checkbox tracking.

**Goal:** Make invitation generation work for every name, strengthen new codes while retaining issued
links, normalize copied input and explain signup/admission outcomes.

**Architecture:** One additive PostgreSQL migration replaces the generator and widens its CHECK.
Social-graph owns normalization, refusal presentation and acceptance quotas; the existing invite page
separates registration, admission and refresh with explicit recovery actions.

**Tech Stack:** Canonical stack in `CLAUDE.md` → System Architecture; no dependency changes.

**Spec:** [Sprint 148 design](../specs/2026-12-02-sprint-148-invitation-codes-design.md).
**Status:** Claude approved `7ec7ebed` to execute; four clarifications added. Maintainer accepted the
frontend expansion, required the pre-merge catalog check and retained abort-on-owner-mismatch on 2026-12-02.
**Base evidence:** Product source re-read at `e5417116`; citations and policy rationale are in the spec.

## Global constraints

- Reuse `agent/codex/next-product`; bundle the existing Sprint 147 records; one task branch and one eventual PR.
- No new dependencies, expiry/revocation policy, registration transaction redesign or distributed store.
- Preserve issued codes byte-for-byte and Sprint 145/147 authority, locking, rollback, attribution and D1/D2/D3.
- New suffix is `upper(replace(gen_random_uuid()::text, '-', ''))`; empty ASCII-stripped name falls back to `MEMBER`.
- Acceptance limits are 10/user and 30/IP per 15 minutes; preview retains its existing quota and successful identity preview.
- Read local contexts and path-scoped gotchas before edits. Keep git hooks; no worktrees, rebases, force pushes or master commits.
- Version/ADR/dependency/merge resources remain unallocated. No live DB or demo-data operation without maintainer authorization.
- Frontend automatic 401 handling, session-generation marker, safe login return and log cleanup are an
  explicit scope expansion accepted by the maintainer on 2026-12-02. Bundle justification is the spec's provider
  concurrency evidence; eventual PR Summary must name the expansion and its wider regression surface.
- Maintainer requires a pre-merge read-only catalog snapshot and retained abort-on-owner-mismatch.
  No agent demo-host action or disposable-host DB authorization is implied.

## Review focus

1. A response lost after server commit must not become a false "you did not join" claim — Task 1/5 uncertain-outcome UI case.
2. Legacy suffix `Z9QX` must survive the hex-focused widening — Task 2 real CHECK and upgrade snapshot cases.
3. Separate accounts behind one IP must share the IP quota while one user across IPs shares the user quota — Task 1/4 real middleware cases.
4. Session refresh failing after a confirmed admission must never consume/register again — Task 1/5 retry counts and D1 case.
5. Stored demo or shared-device accounts must not consume an invitation implicitly — Task 1/5 demo signup, displayed identity, switch-account and late-response cases.

## File map

All new paths below are proposed; searches during planning found no Sprint 148 artifacts before this checkpoint.

| New file | Responsibility |
|---|---|
| `infrastructure/postgres/migrations/20261202-invitation-code-hardening.sql` | Expanded CHECK and replacement generator. |
| `services/social-graph-service/src/services/invitationCode.ts` | `normalizeInvitationCode(value: unknown): string \| null`. |
| `services/social-graph-service/src/services/invitationErrors.ts` | Presenter for known typed acceptance errors; shared unavailable copy. |
| `services/social-graph-service/src/middleware/invitationRateLimits.ts` | Two existing-factory limiter instances. |
| `services/social-graph-service/tests/tdd/sprint-148-invitation-codes.test.ts` | Normalization, preview, acceptance presentation and rollback; then promote to regression. |
| `services/social-graph-service/tests/tdd/sprint-148-invitation-rate-limits.test.ts` | Real limiter behavior/auth placement; then promote to regression. |
| `apps/frontend/tests/tdd/sprint-148-invitation-recovery.test.tsx` | Invite recovery states, request payloads and retries; then promote to regression. |
| `apps/frontend/tests/tdd/sprint-148-auth-refresh.test.ts` | Actual client refresh coordination, persistence and identity checks; then promote. |
| `apps/frontend/tests/tdd/sprint-148-login-return.test.tsx` | Safe invitation return target after login; then promote. |
| `tests/integration/sprint-148-invitation-codes.integration.test.ts` | Real DB CHECK/function/legacy compatibility and full route round trips. |

| Existing files | Change |
|---|---|
| `services/social-graph-service/src/index.ts` | Preview trim/live eligibility/envelope/logging; acceptance-only pre-auth IP limiter. |
| `services/social-graph-service/src/routes/invitations.ts` | Acceptance user limiter, trim and public error presenter. |
| `services/social-graph-service/src/services/invitationAcceptance.ts` | Defensive normalization only; preserve transaction and internal reasons. |
| `apps/frontend/src/pages/invite/[code].tsx` | Separate outcome states, stored-session continuation and explicit actions. |
| `apps/frontend/src/lib/api.ts`, `src/lib/socialGraphUrls.ts` in that app | Trim wrapper/body and encoded preview input. |
| `apps/frontend/src/lib/api.ts` | Add shared-flight token refresh used by invite and automatic interceptor; retain response contract. |
| `apps/frontend/src/lib/session.ts` | Login-generation marker for original-request/refresh identity; set/clear helpers invalidate it, refresh preserves it. |
| `apps/frontend/src/pages/login.tsx` | Validated local invitation return target; ordinary login still opens dashboard. |
| `services/social-graph-service/tests/regression/sprint-145-invitation-routes.test.ts` | Update public error expectations; keep exact no-write and success assertions. |
| `services/social-graph-service/tests/integration/invitations.test.ts` | Update affected legacy expectations; document that its fake-DB tier is not CI coverage. |
| `apps/frontend/tests/regression/sprint-145-admission-feedback.test.tsx` | Replace automatic refusal navigation assertions with explicit-action behavior. |
| `apps/frontend/tests/regression/sprint-118-invited-arrival.test.tsx` | Verify existing invitation success/session side-effect coverage; modify only if a proven expectation changes. |
| `tests/integration/sprint-145-admission-integrity.integration.test.ts` | Update only route-envelope assertions affected by new presentation; retain real transaction proofs. |
| `docs/guides/joining-karmyq-guide.md`, `apps/frontend/src/lib/onboarding/workflows.ts` | Joining and recovery instructions. |
| `services/social-graph-service/CONTEXT.md`, `services/registry.json` | Code/API/limits/BUG-111 contract. |
| `apps/frontend/CONTEXT.md`, `docs/BUGS.md` | Frontend outcome contract and verified fix record. |
| `infrastructure/postgres/init.sql`, `apps/landing/src/data/docs/` | Generated output only, via canonical generators. |
| `.claude/handoff/CURRENT_HANDOFF.md` | Progress, evidence, review and next-chat routing. |

Do not edit `packages/shared`, migration 009, dependency manifests/lockfile, another agent's files or
unrelated generated artifacts. Root version bump is a later maintainer allocation.

## Critical implementation notes

1. Reuse `agent/codex/next-product`; Claude and the maintainer approved execution after the clarification commit. Keep one editor and a clean tree at role handoff.
2. Preserve issued codes and the Sprint 145/147 admission transaction. New generation uses a full UUID-v4 suffix; legacy links retain their guessing risk.
3. Put migration DDL/catalog assertions in one DO block, with no file BEGIN/COMMIT. Drop/recreate the generator; fail closed on unknown catalog drift with fixed S148_INVITATION_GUARD errors that avoid CI-filtered phrases. Regenerate via Actions on Windows; disposable-host rehearsal and pre-PR failing-first/root DB runs require explicit maintainer authorization.
4. Trim outer whitespace only at both lookup boundaries. Keep case, interior text, bound SQL parameters and frontend URL encoding.
5. Preview remains a validity oracle and checks live inviter/community eligibility. Group unusable-code refusals; distinguish invalid input internally. Remove explicit code logs but document that shared request logs still contain the preview code.
6. Acceptance limits are 10/user and 30/IP per 15 minutes, process-local, using separate existing-factory instances before/after auth; preserve existing environment controls.
7. Use shared-flight `/auth/refresh`, no retained password; refresh/retry acceptance once on 401 only. Demo may register; real accounts require explicit identity choice. Never re-register during recovery, retry uncertain acceptance automatically or re-accept confirmed success; reconcile membership without inventing a bond.
8. Explicitly promote workspace TDD tests, run root real-DB integration cases, update source and landing docs, and complete all four quality gates before push. No version, ADR number, dependency lane, merge or deploy is allocated here.

## Task 1: Resume branch and pin failing workspace behavior

**Files:** Create the five workspace TDD files in the file map; read `tests/claude.md` and local contexts first.
**Interfaces:** Consume existing app/router exports and fake invitation DB; produce regression contracts for Tasks 3–5.

- [ ] Run `git status -sb`, fetch origin, read handoff and confirm checkpoint approval and exclusive editor ownership.
  Reuse the branch; merge origin/master only if advanced and reconcile conflicts within assigned ownership.
- [ ] Write normalization cases: outer spaces/tabs/newlines/NBSP stripped; case/interior spaces preserved;
  non-string/empty rejected. Exercise actual preview and acceptance routes and inspect bound SQL parameters.
- [ ] Write exact error/status/message cases for every spec matrix row, paired with valid admission and D1.
  Unknown exceptions must stay opaque; grouped typed errors must retain operator reason with no raw code.
  Include inactive community/inviter preview refusals (including NULL-role active success), direct blank
  operation input versus self-invitation, and a previously usable preview whose inviter leaves before acceptance.
- [ ] Write limiter tests with the actual shared factory/middleware, fresh modules/stores, explicit
  `RATE_LIMIT_DISABLED=false`, `RATE_LIMIT_MULTIPLIER=1` and restored environment per suite. Use separate
  IP/user inputs, first allowed and next blocked calls, success/failure counting, unauthenticated IPs,
  IPv6 /56 normalization, window expiry and existing disable/multiplier controls. Mock only JWT verification
  and DB effects, not quota logic. Assert actual index/router placement, not only a toy middleware ordering.
  The actual default multiplier is 1 even in NODE_ENV=test (`rateLimit.ts:25`); test that default and
  explicit multiplier values. Do not expect the misleading comment's automatic 10x behavior or fix shared
  limiter configuration in this sprint.
- [ ] Write UI cases for every recovery row in the spec, the five review-focus cases, whitespace payloads,
  registration rejection, delayed double submit, disabled retry actions and response-envelope differences.
  On refusal assert no navigation until explicit action. On post-success refresh retry assert one register,
  one accept, two refresh calls and **zero login calls**. Add existing-session success/D1, one 401→refresh→retry,
  second 401 termination, no refresh on 403, demo signup and named-account switch before consumption.
- [ ] In the client test, exercise actual helper/interceptor with mocked HTTP transport, not a mocked
  refresh helper: concurrent explicit/automatic refresh shares one request, all failures settle, malformed
  tokens do not mutate session, rotated tokens and decoded communities persist, and an account switch
  discards the old response. Also dispatch as A, setAuthSession(B), then deliver A's delayed 401: assert
  zero B refresh, original-request replay, session clearing or navigation. Verify retried ordinary
  same-session responses are still unwrapped. No credential logging.
- [ ] In login-return tests accept encoded `/invite/{code}` and reject external/protocol-relative URLs,
  backslashes, controls, extra segments or non-invite destinations; no return target retains dashboard.
- [ ] Verify red for the intended missing behavior, not syntax/import failures. Commit the tests with hooks.

Verification (each command run from its named workspace):

```powershell
# services/social-graph-service
npx jest --runTestsByPath tests/tdd/sprint-148-invitation-codes.test.ts tests/tdd/sprint-148-invitation-rate-limits.test.ts --runInBand --no-cache
# apps/frontend
npx jest --runTestsByPath tests/tdd/sprint-148-invitation-recovery.test.tsx tests/tdd/sprint-148-auth-refresh.test.ts tests/tdd/sprint-148-login-return.test.tsx --runInBand --no-cache
```

Expected: recorded assertion failures demonstrating old untrimmed lookup, detailed refusals,
missing dedicated quotas and silent UI fallback. Missing proposed helpers may initially fail imports;
reach behavioral red with minimal declarations before implementation.

## Task 2: Migrate generator and CHECK with real SQL proof

**Files:** Create migration and root integration file; regenerate `infrastructure/postgres/init.sql` through Actions.
**Interfaces:** Preserve positional `auth.generate_invitation_code(TEXT, INTEGER) RETURNS TEXT`, with
`p_inviter_name`, `p_year` and the existing year default in the new definition. No new migration runner.

- [ ] Before SQL changes, add real DB tests for all six spec name inputs, exact name segment, 32 uppercase
  hex suffix, version nibble `4`, accepted legacy/new CHECK branches and rejected malformed strings. Record red
  against the old schema. Test `Z9QX` as a valid legacy suffix. Reuse the root Sprint 147 fixture/cleanup pattern.
  Pre-PR failing-first/root DB execution on Windows requires separate explicit disposable-host authorization;
  the scope-acceptance decision alone is not that authorization.
- [ ] Read the migration-applier gotcha. Implement all migration DDL and postconditions in **one DO block**,
  no file BEGIN/COMMIT. Preflight rows; inventory supported function owner/default ACL before dropping;
  DROP exact signature without CASCADE, then CREATE with nested function-body dollar quoting. Supported
  baseline is owner=current_user and effective ACL=`acldefault('f', proowner)` (NULL ACL is default);
  abort custom owner/ACL rather than discard it. Remove unbounded generator loop; leave INSERT arbitration.
- [ ] Drop/add the named CHECK, then query `pg_proc`/`pg_namespace` for exactly one same-name routine with
  the expected signature/result and `pg_constraint`/`pg_attribute` for exactly one code-column CHECK,
  canonical name, validated state and new expression. A renamed/additional CHECK, extra generator
  overload or failed definition check raises before the DO block ends. No CASCADE or unknown-CHECK removal.
  Use only the spec's fixed `S148_INVITATION_GUARD:` messages/reason tokens, no free-form catalog text in
  ERROR lines. Avoid every phrase suppressed at `scripts/ci-apply-full-schema.sh:132`; verify a forced
  guard survives the actual replay error filter and produces failure, paired with a successful replay.
  Wrap other DO-block DDL exceptions as fixed `S148_INVITATION_GUARD:E_DDL`, original SQLSTATE in
  DETAIL, so native dependency wording cannot be silently allowlisted either; test that negative case.
- [ ] Add real-DB red/green cases for stale `(user_name, year)` parameter names; renamed/additional legacy
  CHECK (expected failure/full rollback); extra overload; custom ACL; and a forced postcondition failure.
  These run in the CI-selected root file on one checked-out client per case: BEGIN → drift fixture →
  snapshot → SAVEPOINT before_migration → execute migration DO. After an expected error, ROLLBACK TO
  SAVEPOINT, compare exact function definition/constraints/rows with the drift snapshot, then outer
  ROLLBACK in finally. Successful fixture/replay cases also outer-rollback. No pool.query for these DDL
  cases; no connection release until cleanup. CI root files are serial. Real-runner/ledger cases remain
  host-only and need their own approved disposable DB; do not invoke that runner against shared CI.
- [ ] **Upgrade rehearsal, approved disposable host only:** load fetched base init into a dedicated DB,
  seed accepted/unconsumed legacy invitations plus dependent stats and snapshot complete rows. Execute
  `scripts/apply-migrations.sh` with POSTGRES_CONTAINER/POSTGRES_USER/POSTGRES_DB pointing to that DB.
  Assert exactly `Applied 1 migration(s) successfully.` and ledger delta containing only this migration;
  rerun and assert `All migrations already applied. Database is up to date.` and byte-identical fixtures.
  Replay the migration text twice directly in that isolated DB for DDL idempotence. Drive the existing
  runner from the test/rehearsal; do not copy its transaction/ledger logic into a new shell script.
- [ ] Have migration-validator review the migration before committing. Resolve findings against current
  source/global rules; do not copy stale schema names from that agent's historical examples.
- [ ] **Windows regeneration, no demo authorization needed:** first commit migration/tests with normal
  focused checks/hooks and push this feature branch with pre-push enabled. Keep branch init unchanged
  until artifact generation; prove its git blob equals fetched origin/master's init blob. Dispatch the
  existing workflow on this branch, identify its exact run/head SHA, wait for success and download
  `regenerated-init-sql` to a fresh empty directory. Inspect changes and byte-copy artifact over init.
  Commit generated init and prove its committed blob hash equals the artifact hash. The one product PR
  later runs the independent base-seeded byte comparison; manual success alone does not prove that.
- [ ] Do not open a planning-only PR or add a hand-made fresh-Docker phase. The product PR's existing
  regeneration job proves deterministic output, fresh boot, exact ledger, replay and byte equality.
  Run root DB integration through the approved disposable-host tunnel; record role flags and exact
  predicates, not an RLS isolation claim. Checkpoint handoff before long runs.

Verification (Actions commands on Windows; run only during later implementation):

```powershell
git rev-parse HEAD:infrastructure/postgres/init.sql
git rev-parse origin/master:infrastructure/postgres/init.sql
gh workflow run regenerate-init-sql.yml --ref agent/codex/next-product
gh run list --workflow regenerate-init-sql.yml --branch agent/codex/next-product --limit 3
```

The two init hashes must match **before dispatch**. Select/verify the returned run ID/head, then use
`gh run view <id>` and `gh run download <id> -n regenerated-init-sql -D <fresh-empty-directory>`.
Byte-copy with native PowerShell `Copy-Item -LiteralPath`; verify with `git hash-object <artifact>` and
`git rev-parse HEAD:infrastructure/postgres/init.sql` after the artifact commit. No host-local Docker.
For the approved host rehearsal use the real runner's POSTGRES_* variables, not the different
TEST_PG_* variables read by CI replay. Set matching tunneled Jest DATABASE_URL without printing secrets.
From `tests/`, run `npx jest --config jest.integration.config.js --runTestsByPath
integration/sprint-148-invitation-codes.integration.test.ts --runInBand --no-cache`.
Expected: exactly one deploy migration then zero, unchanged fixtures, catalog/rollback tests passing,
artifact identity proven, and independent fresh-init/drift/byte checks green on the eventual product PR.

## Task 3: Normalize lookup and present safe refusals

**Files:** Create `invitationCode.ts`, `invitationErrors.ts`; modify index, routes and acceptance operation;
update affected Sprint 145 public-route expectations.
**Interfaces:** `normalizeInvitationCode(value: unknown): string | null`;
`presentInvitationAcceptanceError(error: InvitationAcceptanceError): {status:number; code:string; message:string}`;
export `INVITATION_UNAVAILABLE_MESSAGE` from `invitationErrors.ts` with exact spec copy.

- [ ] Implement trim-only normalization. Use before preview SQL and acceptance delegation, and before the
  exported acceptance operation connects. Blank direct input throws typed `INVITATION_INPUT_INVALID`
  before connecting; presenter maps it to 400 VALIDATION_ERROR. Assert this differs from self-invitation.
- [ ] Presenter maps internal NOT_FOUND, INVITATION_ALREADY_USED, FORBIDDEN, COMMUNITY_INACTIVE and the
  operation's self-invitation VALIDATION_ERROR to the generic 400. Preserve all other typed errors exactly.
  Keep route malformed-body handling outside the presenter. Do not group unexpected exceptions as refusals.
- [ ] Preview requires stored community status active and EXISTS inviter membership status active; no
  role restriction. Missing/used/missing or inactive community/inactive inviter all get the exact generic
  response; blank input gets validation. No identity on failures, no capacity or invitee-specific disclosure.
  Keep advisory semantics and locked recheck on acceptance. Unexpected preview DB errors use opaque
  `500 INTERNAL_ERROR` through the standard response helper.
- [ ] Log internal typed refusal diagnostics without bearer values; remove `invitationCode` from preview
  success log. Assert logging content alongside outward opacity. Keep all admission transaction logic intact.
- [ ] Record residual full-code exposure from the existing shared `req.path` logger in CONTEXT/security
  review. No shared logger rewrite; do not label the service logs redacted.
- [ ] Update old public response tests intentionally, including the legacy unrun
  `services/social-graph-service/tests/integration/invitations.test.ts` assertions. If its pre-existing
  fake-pool harness cannot run against current transaction code, document it as known-stale explicitly
  and point to blocking regression/root DB cases instead of claiming coverage. Leave internal reason tests intact. Run
  prior success/no-write/race tests too. Commit after focused green, promote this TDD file with `git mv`.

Verification: direct no-cache run of `sprint-148-invitation-codes.test.ts` at its current tier plus
`tests/regression/sprint-145-invitation-routes.test.ts` and `tests/regression/invitationAcceptance.test.ts`
from social-graph. Expected: exact error matrix, bound normalized code, success and zero-persisted-refusal assertions.

## Task 4: Add acceptance-specific quotas across auth

**Files:** Create middleware module; modify index and acceptance route.
**Interfaces:** Export `invitationAcceptanceIpLimiter` (30/900000ms) and
`invitationAcceptanceUserLimiter` (10/900000ms), both created with existing `createRateLimiter`.

- [ ] Mount IP limiter via acceptance-only POST middleware before auth, after existing global middleware.
  Mount user limiter before acceptance input validation. Keep preview auth-preset and invitation-standard
  limits. Set both dedicated messages to `Too many invitation attempts. Please try again later.`
- [ ] Run Task 1's actual wiring/quota cases. Confirm the IP instance never sees an authenticated identity
  when mounted by index; distinct users at one IP cannot bypass 30, one user across IPs cannot bypass 10.
- [ ] Assert 429 error envelope, Retry-After and no DB writes for blocked calls. Verify generation/history
  do not consume dedicated acceptance quotas. Explicitly promote the limiter test and commit.

Verification: direct no-cache run of the limiter file from social-graph; expected first 10/user and
30/IP allowed through the dedicated quotas, next blocked, independent keys allowed, window reset and controls proven.
Read the actual library store behavior when testing timers; do not replace it with a hand-written counter.

## Task 5: Explain outcomes and make recovery safe

**Files:** Modify invite/login pages, API wrappers/URL builder and affected frontend tests.
**Interfaces:** Preserve invitation wrapper signatures and existing session helpers. Add
`refreshAuthSession(options?: {afterPending?:boolean}): Promise<{token:string; userId:string; communities:Array<{id:string; name:string; role:string | null}>}>`
to `api.ts`; it persists rotated tokens and updates stored user communities but never hard-navigates.
Add `getAuthSessionGeneration(): string | null` in `session.ts`, with the exact marker lifecycle in the spec.

- [ ] Trim wrapper inputs, preserving encoded URL segments, raw preview axios envelope and unwrapped acceptance.
- [ ] Implement shared-flight raw-axios `/auth/refresh` in the existing client: explicit caller and
  automatic interceptor share the pending promise; clear it on success/failure, settle every waiting
  request, no recursive refresh request. Validate token shape/user identity against the captured session;
  reject/discard stale responses after account change. Persist rotated token and refreshToken, then use
  `persistMembershipToken`; preserve identity/profile fields. Guard all storage writes before mutation.
- [ ] Store local `karmyq_session_generation`: random marker replaced by setAuthSession, removed by
  clearAuthSession, lazily created for existing stored tokens, preserved by refresh. Capture principal
  from the original request JWT plus this generation in request metadata at dispatch. Before handling
  its 401 or replaying, reject a mismatch with current session; never refresh/replay an A action as B.
  The marker grants no authority; server JWT/live checks are unchanged. Test set/clear/refresh lifecycle.
- [ ] Reuse helper in ordinary automatic 401 handling, retaining existing optional-endpoint behavior,
  single retry markers and default logout behavior. Apply response unwrapping after an ordinary request
  retry. Guard interceptor logout/redirect against the captured session too: neither helper nor
  interceptor may clear a newer account when an old refresh fails. Assert both paths in client tests.
- [ ] Separate registration/acceptance/refresh/membership-read scopes. After registration clear password
  fields and retain no password for recovery. Guard pending submissions synchronously. Track actual account
  creation separately from stored session presence; no credentials/tokens in logs or navigation parameters.
- [ ] Implement all outcome/action rows and exact copy from the spec. Known refusal has no automatic
  navigation; discovery is explicit. Retry acceptance only for typed retryable outcomes, honor 429 delay
  with a 900-second fallback, and use the stored session. Refresh retry calls helper only.
- [ ] Demo token (including expired sessionMode demo token) shows registration and sign-in, not real-account
  continuation; real registration replaces demo through `setAuthSession`. A normal token with stale
  demoContext remains a real account hint. Real-session continuation displays name/email and requires
  explicit confirmation. `Use a different account` clears session and local recovery/arrival state before
  registration. Disable switching while pending; invalidate late responses on unmount/identity change.
- [ ] First acceptance 401: helper refresh once, accept same normalized code once. Stop after second 401;
  no refresh/retry for 403. Missing/invalid refresh shows invitation-preserving sign-in. Existing real
  sessions use normal success/D1 completion after refresh, without registration or login credentials.
- [ ] Network/500 acceptance: helper refresh then existing `getMyCommunities` full read; target present
  opens community without a bond, absent stays unconfirmed with the spec's check-again/discovery copy,
  failed read stays uncertain. The endpoint filters community status too: test acceptance committed then
  community deactivated. Add >15-membership case proving capped-token absence is not nonmembership.
  Neither absence can establish that admission never happened. Never auto-retry acceptance.
- [ ] Add `/login?returnTo=<encoded invitation path>` recovery. Validate login's return target as exactly
  local `/invite/<one encoded segment>`; reject decoded slashes/backslashes/controls, origins, extra path
  segments, query/hash and other destinations. Default to dashboard. Successful login returns to invite
  with explicit identity confirmation, not automatic consumption. Used preview after reload stays generic.
- [ ] Remove login's existing auth-response/token/request-config debug logs at `login.tsx:23-26` while
  modifying its return path; retain safe messages only. Tests spy on console output and reject token,
  refresh-token or password values on login/refresh success/failure. Do not log raw HTTP error objects.
- [ ] Retain actual-success welcome and D1 community navigation after refresh. Exercise failed refresh
  followed by successful retry for both; assert token/session/arrival effects and exact request counts.
  Final review clarification: confirmed admission uses `afterPending:true` so pre-admission provider
  refresh claims cannot complete arrival. Failed automatic refresh on invite preserves explicit recovery.
  Remount flow by normalized code; transient/429 preview failures retry the same link (quota delay applies).
- [ ] Run new and prior invite/session tests; explicitly promote all three frontend TDD files and commit.

Verification: from frontend, direct Jest `--runTestsByPath` on the three new files at their current tier,
`tests/regression/sprint-145-admission-feedback.test.tsx` and
`tests/regression/sprint-118-invited-arrival.test.tsx` plus
`tests/regression/sprint-119-set-auth-session.test.ts`, with `--runInBand --no-cache`.
Expected: every recovery state/action, success path, no duplicate writes and session side effect assertions pass.

## Task 6: Update joining guide, onboarding and landing docs

**Files:** Guide and workflow in file map; generated landing outputs.

- [ ] Update the invited path and refusal section, removing silent discovery routing; explain generic
  unavailable links, account choice/demo signup, explicit discovery/retry, account versus membership,
  uncertain membership reconciliation, token-only refresh and invitation-preserving sign-in. State the
  public preview's 10/IP/15-minute cap is tighter than acceptance's 30/IP quota for a shared network.
- [ ] Update Communities → Your arrival onboarding copy for account creation versus joining and recovery.
  Preserve existing invitation-bond semantics.
- [ ] Read `apps/claude.md`, explicitly generate landing docs, and build. Existing guide needs no new nav slug.
  Inspect generated diff and retain only relevant source-derived guide/service changes after Task 7 regeneration.
- [ ] Commit source docs; include generated content once final service docs are ready. No new ADR is planned.

Verification: `npm run generate-docs --workspace=apps/landing`, then `npm run build --workspace=apps/landing`.
Expected: guide renders and links work; final Task 7 regeneration includes the service contract too.

## Task 7: Publish contracts and complete cross-workspace integration proof

**Files:** Existing service/frontend CONTEXT, registry, BUGS, root integration file and handoff.

- [ ] Replace invitation format/error examples and lookup semantics in social-graph CONTEXT; document quotas,
  internal versus public reasons, direct-input code, preview eligibility, catalog/rollback conditions,
  residual legacy risk, full-code shared request logs and process-local stores. Record frontend consumers
  in existing frontend CONTEXT; no new API_CHANGES file (stale local README instruction, rationale in spec).
  Move BUG-111 to Recent Fixes
  only with evidence. Update three endpoint descriptions/notes in registry; frontend docs describe recovery.
- [ ] Extend root integration tests before final route changes if any are needed: actual generation → public
  preview → authenticated acceptance for non-Latin inviter/new code and preserved legacy code, including
  surrounding Unicode whitespace. Assert membership count, consumed invitation, attribution and stats exactly;
  refusal must preserve all of them. Use real JWT verification and SQL; disable limits only in this DB suite.
- [ ] Search all invitation/code callers across services, frontend, mobile and simulation again. Update
  only proven affected expectations, including root Sprint 145 envelopes; retain service-internal assertions.
- [ ] Confirm explicitly promoted files are in the blocking regression tier; no reliance on lifecycle scripts
  or the service's unrun integration tier. Re-run all root admission files against the migrated DB.
- [ ] Regenerate landing docs again with final sources. Update handoff with task states, tested SHA, commands,
  cache status and limitations. Commit focused changes; no release version claim before allocation.

Verification: from `tests/`, run the root integration config with the Sprint 145, 147 and 148 admission files
using `--runTestsByPath --runInBand --no-cache`; run the existing doc-context drift regression directly.
Expected: real SQL and unchanged admission invariants pass; guide/service generated sources agree with contracts.

## Task 8: Run all four SDLC quality gates on the full branch diff

**Files:** Whole diff from `origin/master`, including bundled Sprint 147 records.

- [ ] **Testing:** preserve focused red/green evidence and complete unit+regression evidence from final Task 9.
  Verification: every changed behavior maps to a passing blocking regression or selected root DB test; no
  claim that mock DB tests prove lock interleavings or middleware mocks prove quotas.
- [ ] **`/simplify`:** one pass on the full diff; remove duplicate recovery branches or dead error maps.
  Verification: record findings resolved/dismissed with rationale; focused cases remain green after changes.
- [ ] **`/code-review`:** high effort for bearer-code compatibility, migration and account/admission boundaries.
  Verification: no unresolved correctness findings; check the five review-focus cases and current citations.
- [ ] **`/security-review`:** inspect entropy source, retained preview oracle/legacy risk, auth placement,
  IPv6 keys, full preview-code request logs, refresh concurrency/session identity, safe return target and UI copy.
  Verification: findings resolved or explicitly justified; clearly record residual service-log exposure and
  deferred shared-log redaction; no claim that grouping errors hides code validity.
- [ ] Commit fixes and handoff before a long final suite. Reuse evidence only for its actual clean tested HEAD.

## Task 9: Final verification, checkpoint and product PR

**Files:** Final branch diff and `.github/pull_request_template.md` for eventual PR body.

- [ ] Read pre-commit-check skill. Run affected `npx tsc --noEmit` from social-graph and frontend, build shared
  exports first if required by a cold environment; record commands and actual outcomes, not inferred health.
- [ ] Stage intended final changes and run `/pre-commit-check` once (`bash scripts/pre-commit-check.sh`). It
  runs full `npm test`; keep normal git hooks. Follow the skill's bounded fix/retry behavior if it fails.
  Verification: exit 0 and no test-induced tree/index mutation; record tested SHA, staged diff, cache and limitations.
- [ ] Commit; run process-reviewer once on the full branch before PR creation. Obtain full unit+regression
  evidence for the final clean HEAD through the normal pre-push runner if earlier evidence tested a staged tree.
  Keep pre-push enabled and verify it actually ran. No `--no-verify`.
- [ ] Reconcile fetch/log/PR state; update handoff. Push and open one product PR with every template section,
  Codex lane and commit-specific validation ledger. Describe Sprint 147 record bundle in Summary and #659's
  maintainer false-positive dismissal in Security dismissals. Do not open a planning-only PR.
  Summary must explicitly describe the accepted frontend scope expansion and provider concurrency rationale.
- [ ] Stop the execution chat when the PR opens. Supply next-chat reviewer prompt and pending merge authority.

Verification: full tests/types/pre-commit results recorded without overstating local evidence as CI green;
PR template complete, clean role-handoff tree, no untracked test or generated noise left behind.

## Task 10: Authorized merge and deployment in a later ship chat

**Files:** Release records/handoff only as needed; use ship/deploy skills.

- [ ] Claude validates final checks and recommends merge. Only Admin allocates version/merge slot and
  authorizes merge; this plan grants neither. Re-derive version from origin/master at that time.
- [ ] Review CI conclusion and full job graph, migration/drift result and all required security gates.
  Merge only after explicit Admin authorization and a serialized deploy slot.
  Before merge obtain the required maintainer-supplied read-only live
  snapshot of execution role plus generator owner/ACL/overloads and all code CHECKs. Keep abort-on-owner-
  mismatch; the maintainer approved that policy. Missing catalog evidence blocks merge readiness;
  never assume compose fallback equals live ownership.
- [ ] Follow deploy skill, monitor automatic demo deploy and all service health. Check post-merge master
  CodeQL alerts/analysis SHA for both `api.ts` and `pages/login.tsx` because the shared-client edits and new
  login redirect can raise findings. Expect recurring migration-file-read alerts from integration tests too.
  Surface any alert for
  maintainer dismissal; do not dismiss it automatically or count a skipped deploy as success.
- [ ] Only with explicit authorization, perform required migration/data operations. Reconcile shipped
  BUG-111/release evidence in handoff; bundle post-merge records with the next product PR.

Verification: successful complete CI/deploy graph, health evidence and actual invitation smoke results;
no destructive data test on demo. Claude alone marks sprint complete after merge and verified deployment.

## Checkpoint cadence

After at most three tasks, and before any long suite/review, update task/status/SHA/evidence in handoff,
commit and state what is pending. Planning completion is not implementation or release completion.
