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
**Status:** Planning checkpoint only; Claude's read-only review and a later execution chat are next.
**Base evidence:** Source at `652313fd`; detailed citations and policy rationale are in the spec.

## Global constraints

- Reuse `agent/codex/next-product`; bundle the existing Sprint 147 records; one task branch and one eventual PR.
- No new dependencies, expiry/revocation policy, registration transaction redesign or distributed store.
- Preserve issued codes byte-for-byte and Sprint 145/147 authority, locking, rollback, attribution and D1/D2/D3.
- New suffix is `upper(replace(gen_random_uuid()::text, '-', ''))`; empty ASCII-stripped name falls back to `MEMBER`.
- Acceptance limits are 10/user and 30/IP per 15 minutes; preview retains its existing quota and successful identity preview.
- Read local contexts and path-scoped gotchas before edits. Keep git hooks; no worktrees, rebases, force pushes or master commits.
- Version/ADR/dependency/merge resources remain unallocated. No live DB or demo-data operation without maintainer authorization.

## Review focus

1. A response lost after server commit must not become a false "you did not join" claim — Task 1/5 uncertain-outcome UI case.
2. Legacy suffix `Z9QX` must survive the hex-focused widening — Task 2 real CHECK and upgrade snapshot cases.
3. Separate accounts behind one IP must share the IP quota while one user across IPs shares the user quota — Task 1/4 real middleware cases.
4. Session refresh failing after a confirmed admission must never consume/register again — Task 1/5 retry counts and D1 case.
5. Reloading after signup must not redisplay a registration form for the stored session — Task 1/5 mount/reload and used-preview cases.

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
| `tests/integration/sprint-148-invitation-codes.integration.test.ts` | Real DB CHECK/function/legacy compatibility and full route round trips. |
| `scripts/verify-sprint-148-invitation-upgrade.sh` | Dedicated disposable-DB upgrade/rerun and legacy-row preservation rehearsal. |
| `apps/frontend/.claude/API_CHANGES.md` | New frontend consumer contract note required by social-graph's local workflow; absent at planning base. |

| Existing files | Change |
|---|---|
| `services/social-graph-service/src/index.ts` | Preview trim/envelope/logging; acceptance-only pre-auth IP limiter. |
| `services/social-graph-service/src/routes/invitations.ts` | Acceptance user limiter, trim and public error presenter. |
| `services/social-graph-service/src/services/invitationAcceptance.ts` | Defensive normalization only; preserve transaction and internal reasons. |
| `apps/frontend/src/pages/invite/[code].tsx` | Separate outcome states, stored-session continuation and explicit actions. |
| `apps/frontend/src/lib/api.ts`, `src/lib/socialGraphUrls.ts` in that app | Trim wrapper/body and encoded preview input. |
| `services/social-graph-service/tests/regression/sprint-145-invitation-routes.test.ts` | Update public error expectations; keep exact no-write and success assertions. |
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

1. Reuse `agent/codex/next-product`; planning only until Claude reviews this checkpoint. Keep one editor and a clean tree at role handoff.
2. Preserve issued codes and the Sprint 145/147 admission transaction. New generation uses a full UUID-v4 suffix; legacy links retain their guessing risk.
3. Add a new migration and regenerate `init.sql`; never hand-edit generated SQL or rewrite migration 009. A dedicated disposable DB requires maintainer authorization on this Windows host.
4. Trim outer whitespace only at both lookup boundaries. Keep case, interior text, bound SQL parameters and frontend URL encoding.
5. Preview remains a validity oracle. Group unusable-code refusals at serialization; retain internal diagnostic reasons without logging bearer codes.
6. Acceptance limits are 10/user and 30/IP per 15 minutes, process-local, using separate existing-factory instances before/after auth; preserve existing environment controls.
7. Account creation, acceptance and refresh have separate outcomes. Never re-register during recovery, retry acceptance after an uncertain result automatically, or re-accept after confirmed success.
8. Explicitly promote workspace TDD tests, run root real-DB integration cases, update source and landing docs, and complete all four quality gates before push. No version, ADR number, dependency lane, merge or deploy is allocated here.

## Task 1: Resume branch and pin failing workspace behavior

**Files:** Create the three workspace TDD files in the file map; read `tests/claude.md` and local contexts first.
**Interfaces:** Consume existing app/router exports and fake invitation DB; produce regression contracts for Tasks 3–5.

- [ ] Run `git status -sb`, fetch origin, read handoff and confirm checkpoint approval and exclusive editor ownership.
  Reuse the branch; merge origin/master only if advanced and reconcile conflicts within assigned ownership.
- [ ] Write normalization cases: outer spaces/tabs/newlines/NBSP stripped; case/interior spaces preserved;
  non-string/empty rejected. Exercise actual preview and acceptance routes and inspect bound SQL parameters.
- [ ] Write exact error/status/message cases for every spec matrix row, paired with valid admission and D1.
  Unknown exceptions must stay opaque; grouped typed errors must retain operator reason with no raw code.
- [ ] Write limiter tests with the actual shared factory/middleware, fresh modules/stores, explicit
  `RATE_LIMIT_DISABLED=false`, `RATE_LIMIT_MULTIPLIER=1` and restored environment per suite. Use separate
  IP/user inputs, first allowed and next blocked calls, success/failure counting, unauthenticated IPs,
  IPv6 /56 normalization, window expiry and existing disable/multiplier controls. Mock only JWT verification
  and DB effects, not quota logic. Assert actual index/router placement, not only a toy middleware ordering.
- [ ] Write UI cases for every recovery row in the spec, the five review-focus cases, whitespace payloads,
  registration rejection, delayed double submit, disabled retry actions and response-envelope differences.
  On rejection assert `router.push` untouched until the discovery button is clicked. On refresh retry assert
  one register, one accept, two login calls; uncertain acceptance must never create arrival context.
- [ ] Verify red for the intended missing behavior, not syntax/import failures. Commit the tests with hooks.

Verification (each command run from its named workspace):

```powershell
# services/social-graph-service
npx jest --runTestsByPath tests/tdd/sprint-148-invitation-codes.test.ts tests/tdd/sprint-148-invitation-rate-limits.test.ts --runInBand --no-cache
# apps/frontend
npx jest --runTestsByPath tests/tdd/sprint-148-invitation-recovery.test.tsx --runInBand --no-cache
```

Expected: recorded assertion failures demonstrating old untrimmed lookup, detailed refusals,
missing dedicated quotas and silent UI fallback. Missing proposed helpers may initially fail imports;
reach behavioral red with minimal declarations before implementation.

## Task 2: Migrate generator and CHECK with real SQL proof

**Files:** Create migration, root integration file and upgrade rehearsal script; regenerate `infrastructure/postgres/init.sql`.
**Interfaces:** Preserve `auth.generate_invitation_code(p_inviter_name TEXT, p_year INTEGER DEFAULT EXTRACT(YEAR FROM NOW())::INTEGER) RETURNS TEXT`.

- [ ] Before SQL changes, add real DB tests for all six spec name inputs, exact name segment, 32 uppercase
  hex suffix, version nibble `4`, accepted legacy/new CHECK branches and rejected malformed strings. Record red
  against the old schema. Test `Z9QX` as a valid legacy suffix. Reuse the root Sprint 147 fixture/cleanup pattern.
- [ ] Read `scripts/claude.md` and scoped gotchas. Create `scripts/verify-sprint-148-invitation-upgrade.sh`
  with a fail-closed contract: require an existing dedicated container in `TEST_PG_CONTAINER` and a DB
  named exactly `karmyq_s148_upgrade` in `TEST_PG_DB`; use `TEST_PG_USER` for that container. Reject any
  other DB name before resetting it. Capture `git show 652313fd:infrastructure/postgres/init.sql` to
  a temporary file, load that pre-change schema, then seed representative unconsumed/accepted legacy rows
  and stats. Snapshot their complete rows; apply only the new migration with strict transactional psql
  twice and assert exact snapshot equality plus new generator output after each application. Restore
  temporary-file state with a trap. This script runs only with disposable-host authorization; it never
  resets the root integration DB. Document its successful output in the integration file's evidence notes.
- [ ] Implement the exact spec expressions in an atomic migration, with an existing-row CHECK preflight.
  Remove the unbounded generator loop; leave application three-attempt INSERT arbitration unchanged.
- [ ] Obtain required disposable-host authorization before remote DB work. Regenerate with the canonical
  script and explicit `REGEN_PG_CONTAINER`, `REGEN_PG_USER`, `REGEN_PG_DB`, `OUTPUT_INIT_SQL`; validate the
  resolved DB is disposable. No production connection string. Do not substitute hand-edited generated SQL.
- [ ] Have migration-validator review the migration before committing. Resolve findings against current
  source/global rules; do not copy stale schema names from that agent's historical examples.
- [ ] Verify fresh-init plus full-chain replay with drift check and run the new integration file. Commit
  migration, generated init and tests together; checkpoint handoff before a long DB run.

Verification (approved disposable PostgreSQL 15 environment; root integration command from `tests/`):

```bash
# Repository root; after confirming this is a dedicated disposable container:
export TEST_PG_CONTAINER=karmyq-s148-disposable
export TEST_PG_USER=karmyq_test
export TEST_PG_DB=karmyq_s148_upgrade
bash scripts/verify-sprint-148-invitation-upgrade.sh

export REGEN_PG_CONTAINER="$TEST_PG_CONTAINER"
export REGEN_PG_USER="$TEST_PG_USER"
export REGEN_PG_DB=karmyq_s148_regen
export OUTPUT_INIT_SQL=infrastructure/postgres/init.sql
bash scripts/regenerate-init-sql.sh

# Fresh phase: a different empty database, loaded from NEW generated output.
export TEST_PG_DB=karmyq_s148_fresh
docker exec "$TEST_PG_CONTAINER" createdb -U "$TEST_PG_USER" "$TEST_PG_DB"
docker exec -i "$TEST_PG_CONTAINER" psql -v ON_ERROR_STOP=1 -U "$TEST_PG_USER" -d "$TEST_PG_DB" < infrastructure/postgres/init.sql
bash scripts/ci-apply-full-schema.sh --drift-check

# In tests/ after configuring DATABASE_URL for karmyq_s148_fresh on its approved tunnel:
npx jest --config jest.integration.config.js --runTestsByPath integration/sprint-148-invitation-codes.integration.test.ts --runInBand --no-cache
```

The fresh DB must not exist before `createdb`; if it does, stop and inspect its ownership/purpose rather
than reusing/resetting it blindly. Configure Jest's `DATABASE_URL` through the approved tunnel with this
same DB/user; do not print credentials. The upgrade script, generation DB and fresh DB are separate.
Expected: successful migration rerun, exact unchanged issued rows, generation/CHECK assertions,
successful loading of new init into empty DB and byte-identical schema before/after full-chain drift replay.

## Task 3: Normalize lookup and present safe refusals

**Files:** Create `invitationCode.ts`, `invitationErrors.ts`; modify index, routes and acceptance operation;
update affected Sprint 145 public-route expectations.
**Interfaces:** `normalizeInvitationCode(value: unknown): string | null`;
`presentInvitationAcceptanceError(error: InvitationAcceptanceError): {status:number; code:string; message:string}`;
export `INVITATION_UNAVAILABLE_MESSAGE` from `invitationErrors.ts` with exact spec copy.

- [ ] Implement trim-only normalization. Use before preview SQL and acceptance delegation, and before the
  exported acceptance operation connects. Rejected direct operation input throws a validation-class error;
  do not acquire a client for blank input.
- [ ] Presenter maps internal NOT_FOUND, INVITATION_ALREADY_USED, FORBIDDEN, COMMUNITY_INACTIVE and the
  operation's self-invitation VALIDATION_ERROR to the generic 400. Preserve all other typed errors exactly.
  Keep route malformed-body handling outside the presenter. Do not group unexpected exceptions as refusals.
- [ ] Preview missing/used both return the exact generic response; blank input gets the spec validation
  envelope. Keep preview data shape and advisory semantics. Unexpected preview DB errors use opaque
  `500 INTERNAL_ERROR` through the standard response helper.
- [ ] Log internal typed refusal diagnostics without bearer values; remove `invitationCode` from preview
  success log. Assert logging content alongside outward opacity. Keep all admission transaction logic intact.
- [ ] Update old public response tests intentionally; leave service-internal reason tests intact. Run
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

**Files:** Modify invite page, API wrappers/URL builder, affected frontend regression tests.
**Interfaces:** Preserve wrapper method signatures and existing `setAuthSession`/`beginArrival`.

- [ ] Trim wrapper inputs, preserving encoded URL segments, raw preview axios envelope and unwrapped acceptance.
- [ ] Separate registration/acceptance/refresh scopes. Keep account-created and confirmed-acceptance state
  in the component; hide registration once the account/session exists. Guard pending submissions synchronously
  so two rapid clicks cannot register twice. Keep credentials out of storage and logging.
- [ ] Implement all outcome/action rows and exact copy from the spec. Known refusal has no automatic
  navigation; discovery is explicit. Retry acceptance only for typed retryable outcomes, honor 429 delay
  with a 900-second fallback, and use the stored session. Refresh retry calls login only.
- [ ] Existing-session mount shows an explicit continuation action after usable preview; no automatic
  acceptance. Used/unavailable preview still offers recovery. A reload has no confirmed receipt, so cannot
  synthesize a bond. Network/500 acceptance uses uncertain-outcome copy.
- [ ] Pin existing-session auth transitions: 401 shows the spec's sign-in message; demo/read-only 403
  shows the safe demo copy. No registration, arrival bond or automatic acceptance retry. Confirmed
  acceptance/D1 without signup credentials shows the sign-in-required panel only, never an empty login.
  Test expired stored token, read-only demo token, success and D1 without credentials. Keep newly-created
  account copy gated on registration actually completing; a stored session alone does not establish it.
- [ ] Retain actual-success welcome and D1 community navigation after refresh. Exercise failed refresh
  followed by successful retry for both; assert token/session/arrival effects and exact request counts.
- [ ] Run new and prior invite tests; explicitly promote the new frontend TDD file and commit.

Verification: from frontend, direct Jest `--runTestsByPath` on the new recovery file at its current tier,
`tests/regression/sprint-145-admission-feedback.test.tsx` and
`tests/regression/sprint-118-invited-arrival.test.tsx`, with `--runInBand --no-cache`.
Expected: every recovery state/action, success path, no duplicate writes and session side effect assertions pass.

## Task 6: Update joining guide, onboarding and landing docs

**Files:** Guide and workflow in file map; generated landing outputs.

- [ ] Update the invited path and refusal section, removing silent discovery routing; explain generic
  unavailable links, explicit discovery/retry, account versus membership, uncertain acceptance and refresh recovery.
- [ ] Update Communities → Your arrival onboarding copy for account creation versus joining and recovery.
  Preserve existing invitation-bond semantics.
- [ ] Read `apps/claude.md`, explicitly generate landing docs, and build. Existing guide needs no new nav slug.
  Inspect generated diff and retain only relevant source-derived guide/service changes after Task 7 regeneration.
- [ ] Commit source docs; include generated content once final service docs are ready. No new ADR is planned.

Verification: `npm run generate-docs --workspace=apps/landing`, then `npm run build --workspace=apps/landing`.
Expected: guide renders and links work; final Task 7 regeneration includes the service contract too.

## Task 7: Publish contracts and complete cross-workspace integration proof

**Files:** Service/frontend CONTEXT, API_CHANGES, registry, BUGS, root integration file and handoff.

- [ ] Replace invitation format/error examples and lookup semantics in social-graph CONTEXT; document quotas,
  internal versus public reasons, residual legacy risk and process-local stores. Move BUG-111 to Recent Fixes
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
  IPv6 keys, code/credential logging and safe UI copy.
  Verification: findings resolved or explicitly justified; no claim that grouping errors hides code validity.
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
- [ ] Stop the execution chat when the PR opens. Supply next-chat reviewer prompt and pending merge authority.

Verification: full tests/types/pre-commit results recorded without overstating local evidence as CI green;
PR template complete, clean role-handoff tree, no untracked test or generated noise left behind.

## Task 10: Authorized merge and deployment in a later ship chat

**Files:** Release records/handoff only as needed; use ship/deploy skills.

- [ ] Claude validates final checks and recommends merge. Only Admin allocates version/merge slot and
  authorizes merge; this plan grants neither. Re-derive version from origin/master at that time.
- [ ] Review CI conclusion and full job graph, migration/drift result and all required security gates.
  Merge only after explicit Admin authorization and a serialized deploy slot.
- [ ] Follow deploy skill, monitor automatic demo deploy and all service health. Check post-merge master
  CodeQL alerts/analysis SHA because `api.ts` changes can re-raise the known finding. Surface any alert for
  maintainer dismissal; do not dismiss it automatically or count a skipped deploy as success.
- [ ] Only with explicit authorization, perform required migration/data operations. Reconcile shipped
  BUG-111/release evidence in handoff; bundle post-merge records with the next product PR.

Verification: successful complete CI/deploy graph, health evidence and actual invitation smoke results;
no destructive data test on demo. Claude alone marks sprint complete after merge and verified deployment.

## Checkpoint cadence

After at most three tasks, and before any long suite/review, update task/status/SHA/evidence in handoff,
commit and state what is pending. Planning completion is not implementation or release completion.
