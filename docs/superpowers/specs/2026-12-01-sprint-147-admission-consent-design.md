# Sprint 147: Admission authority and consent — Design Spec

**Date**: 2026-12-01
**Status**: Approved by the maintainer 2026-12-01 and executed (PR #344). Planning history: Claude verified the review resolution at `36f73258`; N1–N5 addressed in this revision
**Version**: base v11.119.0; release version NOT allocated
**Sprint Branch**: `agent/claude/sprint-147-planning`
**Planning author**: Codex. Independent reviewer: Claude (read-only reviews of `1a7ddfc1` and `36f73258`, relayed by the maintainer).

## Overview

People should enter a community through their own join request or invitation acceptance. An authenticated outsider
can currently generate an invitation for an arbitrary community and increment their sent counter (BUG-109), even
though Sprint 145 prevents that outsider's code from admitting anyone. Staff can still activate an arbitrary user
without that person's consent through the direct-add endpoint (BUG-107).

Sprint 147 closes generation authorization, retires direct-add with an explicit 410 response, and makes the
Sprint 145 last-slot tests prove each supported contender as winner on every run. These changes ship together on
one product PR, carrying the Sprint 146 shipped record at `6c5b0a66`. The maintainer selected a bundled dependency
security fix as Task 0 and the first implementation commit, conditional on the PR merging by
**2026-12-07 18:56:43 PT (PST; 2026-12-08T02:56:43Z)**, the binding advisory SLA. This planning chat implements
no product code and edits no dependency. The maintainer's exact sequencing decision is quoted in the handoff.

### Core principle: Admission follows live authority and the entrant's action

Authority comes from locked live membership; joining comes from the person's request or acceptance.

## Decisions and approaches

The maintainer selected all three goals on 2026-12-01 and then selected: **retire direct-add with 410; migrate
fixtures and race coverage to supported admission paths**. The alternatives were restricting direct-add to
pending applicants (overlapping the existing approval route), or converting it into a new invitation flow
(adding a second invitation contract). Retirement uses the existing join, approval and invitation flows.

Reassess the bundled fix's SLA risk **after Task 4 or by 2026-12-04 12:00 PT, whichever comes first**, and sooner
if the schedule slips. On session resume, catch up on a due checkpoint before further product work. Record Task 0
status, outstanding product/CI/review/approval work and the forecast merge time in the handoff. If timely merge
is at risk, pause product work and ask the maintainer whether to split the security fix out; do not create or
merge a separate PR automatically. This checkpoint adds no scheduled automation or resource authorization.

The following are planner proposals for review: transactional generation, its exact error contract, collision
handling, and test-only database barriers. Approval of the scope does not approve unreviewed implementation.
Sprint 145 D1–D3 remain settled: active invitees receive a no-write success, accepting an invitation promotes a
pending applicant, and any active member can invite into a private community. No new invitation expiry,
notification, role policy, cryptographic code format, or data repair is included.

## Verified current behavior

| Evidence at planning base | Implication |
|---|---|
| `services/social-graph-service/src/routes/invitations.ts:12`, `:15`, `:53`, `:62` | Generation trusts community context, writes through the pool, and can return an existing colliding code while incrementing sent stats. |
| `services/social-graph-service/src/database/liveRole.ts:22`, `:30` | `getLiveRole(communityId, userId, db)` supports a checked-out transaction client; active NULL role normalizes to member. |
| `services/social-graph-service/src/services/invitationAcceptance.ts:104`, `:129`, `:213` | Acceptance requires an actually share-locked inviter row, then reads live authority on that client; failed rollback destroys the client. |
| `services/community-service/src/routes/members.ts:202`, `:270`, `:281` | Direct-add checks admin authority, inserts active membership and publishes a joined event without entrant action. |
| `apps/frontend/src/lib/api.ts:233` | The web client exposes `addMember`; a repo search found no product caller of this method. |
| `packages/shared/api/client.ts:143`; `packages/claude.md:59` | A dormant shared API client also defines direct-add; its api directory is not a package export. Search found no caller of addCommunityMember. |
| `tests/regression/sprint-134-pr-k-claim-gate.test.ts:166`, `:272` | The authorization gate derives exported live-role helpers and asserts their exact names; a new generation wrapper must reconcile the expected names without weakening enforcement. |
| `tests/fixtures/index.ts:303`, `:394`, `:632`; `tests/fixtures/volumeSeeder.ts:255`, `:344` | Factories and volume fixtures use direct-add and must migrate with retirement. |
| `tests/integration/sprint-145-admission-integrity.integration.test.ts:662`, `:787`, `:803` | Last-slot tests cover observed winners; request launch order does not prove commit order. |
| `tests/jest.integration.config.js:17`, `:38`; `.github/workflows/ci.yml:326` | Root `*.integration.test.ts` suites run in CI; service integration tiers do not supply this CI proof. |
| `.npmrc:4`; `package.json:17` | Lifecycle scripts are disabled; do not assume root posttest promotes TDD files. |

Fixture definitions and callers are at the source locations above; `rg -n 'createAdmin\(|CommunityFactory.addMember\('
--glob '*.ts' --glob '*.tsx' .` locates their uses. The complete generation-request inventory and explicit legacy
test dispositions are below. Route-request searches also identified Sprint 132, 144 and 145 tests in the plan.
Re-run these searches during implementation; this is a dated inventory.

## Data model

No production schema change or migration. Generation uses existing `auth.user_invitations`, `auth.inviter_stats`,
`auth.users`, and `communities.members`. The existing member-count trigger remains the only count writer.
Test helpers may install narrowly scoped barrier/failure triggers in a disposable test database, with unconditional
cleanup; they never enter migration files, generated init.sql, application code, or a demo database.

## API endpoints

| Method / path | Proposed contract |
|---|---|
| POST `/invitations/generate` | Existing 200 data `{code,url,created_at,expires_at:null}`; caller must be a live active member of the selected community. |
| POST `/communities/:communityId/members` | Authenticated callers receive 410 `MEMBER_DIRECT_ADD_RETIRED`, message `Direct member addition is retired. Ask the person to join or accept an invitation.` No handler SQL, membership, counter, attribution, or event writes. |

Both routes remain behind their existing authentication middleware. A missing/non-UUID caller is 401
`UNAUTHORIZED`. The retirement handler returns 410 for any authenticated UUID caller, including admins, outsiders,
malformed community paths and arbitrary JSON bodies; it does not need to discover a community or target.
Middleware can reject a request before the handler; the no-SQL retirement promise applies to the handler.

### Generation transaction and errors

1. Validate the verified caller UUID. Select explicit `X-Community-ID` when present, otherwise JWT
   `currentCommunityId`. Treat a missing or exactly empty header as absent, matching
   `services/social-graph-service/src/services/communityContext.ts:54`; use a valid JWT hint in that case.
   A non-empty malformed/whitespace header is 400 `VALIDATION_ERROR` even with a valid hint. Duplicate custom
   headers arrive as one comma-separated string and are rejected as malformed. A synthetic hand-built request
   containing an array is defensively rejected too; that array shape is unit-only proof, not an HTTP input case.
   Missing/invalid context after fallback is also 400. Never use a platform sentinel. Canonicalize valid UUIDs.
2. Check out one client and BEGIN. Share-lock the caller's active membership in that exact community.
   An absent lock result is 403 `FORBIDDEN`, even if a membership appears before a later live-role read.
   Call `getLiveRole(communityId,userId,client)` after the lock; no live role also means 403. Claims and membership
   in another community never authorize generation. Active ordinary members, moderators, admins and NULL-role
   members are admitted to generation in public and private communities.
3. Read the caller's name and call the existing `auth.generate_invitation_code(name, year)` on this client.
   Insert with `ON CONFLICT (invitation_code) DO NOTHING RETURNING`. If no row returns, generate another code
   and retry the INSERT on the same client, for at most **3 total generation/INSERT attempts**. No existing-code
   reuse, mutation or counter increment on a collision. Exhaustion is retryable 503 `ADMISSION_RETRY` and rolls
   back. The code format and database generator are unchanged.
   There is no public missing-user 404: `communities.members.user_id` has ON DELETE CASCADE
   (`infrastructure/postgres/init.sql:5850`), so a deleted/nonexistent caller has no membership to lock and gets
   403 first. Missing name data after a successful membership lock is an unexpected invariant failure (opaque
   500), not a normally reachable 404 branch or a claimed real-DB test case.
4. Increment `total_invitations_sent` exactly once for this newly inserted code, then COMMIT. Return the inserted
   row's code/timestamp only after commit. A full community may generate codes; generation reserves no place.
   Community-status admission policy remains enforced by acceptance; this sprint adds no generation status rule.
5. Refusals and errors roll back both writes. Map PostgreSQL `40P01`/`40001` to retryable 503 `ADMISSION_RETRY`;
   unexpected errors return opaque 500 `INTERNAL_ERROR` and log the underlying error with route/caller context.
   Destroy a client whose rollback fails. Log successful generation after commit without the bearer invitation code.

Lock order is one membership row, then a new invitation row, then that caller/community's stats row. Generation
does not lock or update the community count. Removal committed before the membership lock means 403; generation
holding the share lock finishes before removal can change that membership. This does not make old codes valid
after removal: acceptance still rechecks the inviter.

## Frontend and fixture changes

Remove the unused `communityService.addMember` wrapper from `apps/frontend/src/lib/api.ts`. Invitation generation
already renders API errors (`apps/frontend/src/components/Invitations/InviteGenerator.tsx:51`); no new screen is
planned. Remove the dormant `addCommunityMember` method in `packages/shared/api/client.ts` too, and record its
retirement in `packages/shared/CONTEXT.md`. Do not add api exports, dependencies or type-check inclusions to make
that dormant directory part of the package. Search the whole repository, including packages, before deletion.

Change `CommunityFactory.addMember` to accept the actual `TestUser` rather than just their ID. Generate a code as
the existing admin, accept as the target using their token, and use the existing role PUT only after admission if
a moderator/admin fixture is required. Skip role PUT entirely for `member`: a same-role write returns 409
(`services/community-service/src/utils/staffTransitions.ts:101`). Validate each response; never report a fixture
role after a failed request. This changes fixture provenance: every newly enrolled fixture target records the
admin as inviter in `auth.user_invitations`, `auth.users.invited_by` and inviter accepted/sent statistics;
it is no longer a direct-add membership without invitation acceptance. Tests must assert those effects rather
than silently assuming the old fixture shape.
`UserFactory.createAdmin`, `TestScenario` and both volumeSeeder call sites use this same helper. Never invoke these
seeders against demo data. This changes fixture code only, not consent on behalf of real people.

## Deterministic last-slot proof

Parameterize each supported Sprint 145 pair with winner index 0 and 1, asserting the designated index rather than
branching on whichever response succeeded:

| Pair | Cases |
|---|---|
| Two invitations through the same ordinary-member inviter | Each invitee wins once; shared inviter lock still allows overlap. |
| Invitation / ordinary public join | Each path wins once. |
| Invitation / approval of a different pending applicant | Each path wins once; ordinary-member inviter avoids an unrelated staff lock. |
| Invitation / duplicate-create public join | Each path wins once. |
| Duplicate-create / duplicate-create | Each entrant wins once. |
| Left member invited / different left member duplicate-create rejoin | Each path wins once; loser preserves its former role and stored row. |

These are 12 named order cases. Retired direct-add gets 410 no-write tests, not an admission winner case.
Remove the old Sprint 145 invitation/staff-add race in the retirement task, before its checkpoint, rather than
leaving a 410-producing case until the later race task. Create `admissionOrder.ts` in the existing `tests/helpers/`
directory; the helper file is new.
Use a test-only BEFORE INSERT/UPDATE member trigger scoped to the fixture community and two user IDs. The helper
holds distinct advisory gates for both contenders, starts both real requests, and observes both blocked backends
on their specific advisory locks. Release only the selected winner's gate, await its successful committed
response, then release the loser. Thus both requests enter their real write paths before the winner commits.
Keep existing community-row-contention tests as complementary nondeterministic capacity proof for supported
paths; never represent the staged-order matrix as simultaneous post-trigger contention.

The helper takes a supplied real test pool, scopes observations by backend/lock identity and has a bounded
deadline. It must handle PromiseLike supertest requests through `Promise.resolve`, release both gates in `finally`,
settle both requests, and destroy broken clients. Installation failure must also remove partially installed
objects. A deliberately impossible waiter expectation must fail and leave no locks, requests or test triggers.
No sleep duration, request array ordering, or PostgreSQL waiter fairness constitutes winner evidence.

Every order asserts exact status/error pairs (supported successes are 200; loser is 400 `COMMUNITY_FULL`), stored
count = active-row count = cap, the winner's ordinary active role, and the loser's complete original member row.
For invitations assert code consumption, accepted timestamp, attribution and accepted-stat delta only for the
winner. Preserve D1–D3, share-lock/removal tests, and existing full/overfull no-op coverage.

## User guide & doc updates

- `docs/guides/admin-community-guide.md`: Approving and rejecting / Invitations from members — explain entrant
  action, live generation authority, and remove the claim that an admin can add anyone directly.
- `docs/guides/joining-karmyq-guide.md`: explain personal acceptance or a personal join request; staff cannot
  enroll someone through direct-add.
- Both changed services' `CONTEXT.md`, `services/registry.json`: exact generation/retirement contracts.
- Task 0 records its dependency remediation as an amendment to existing
  `docs/adr/ADR-059-dependency-security-gate.md`, following the Sprint 146 dependency notes; no new ADR number.
- `packages/shared/CONTEXT.md`: dormant direct-add wrapper removed; package export surface unchanged.
- Amend existing ADR-102 (locked generation authority) and ADR-106 (retire its decision 10 consent exception,
  `docs/adr/ADR-106-database-owned-member-count.md:147`, and remove staff-add from current capacity paths).
  ADR-064 contains no direct-add decision and needs no amendment for this change. Update the stale staff-add
  comment at `services/community-service/src/utils/staffTransitions.ts:44` and ADR index descriptions if affected. No new ADR
  number is allocated. Historical decision records remain historical, with dated amendments rather than rewrites.
- `docs/BUGS.md`: BUG-107/109 fixed pending deploy only after implementation; BUG-110 stays shipped with a separate
  follow-up proof note. Carry the existing Sprint 146 archive unchanged.
- Explicitly regenerate landing docs from these sources; retain affected guide/service/API/ADR JSON only and
  discard unrelated generator metadata/line-ending churn after inspecting the diff. Regeneration is the last
  step of Task 8, after Task 7 guide/ADR sources and Task 8 CONTEXT/registry sources exist.

### Complete generation caller inventory and disposition

Whole-repo search: `rg -n '/invitations/generate|generateInvitationCode|generate_invitation_code' apps services packages tests -g '*.ts' -g '*.tsx' -g '!**/node_modules/**'`.
Re-run at execution. The route and database generator are the implementation; the live frontend wrapper/component
use the unchanged success shape. In addition to fixture enrollment introduced here, three legacy test files call generation:

| Legacy file | Sprint 147 disposition |
|---|---|
| `services/social-graph-service/tests/integration/invitations.test.ts:3`, `:7`, `:43` | Leave unchanged and explicitly deferred. Its `../src` imports/mocks do not target the route's current database module; its old query sequence and missing-user 404 are not evidence. New service regression and root real-DB tests replace its generation proof. Repairing unrelated acceptance/history/stats legacy tests is outside this sprint. |
| `tests/integration/social-graph.test.ts:73`, `:139` | Leave unchanged as a deferred legacy suite; not credited as new-contract coverage. The new root `.integration.test.ts` proves generation under live membership. |
| `tests/integration/multi-community-flows.test.ts:434` | Leave unchanged as deferred legacy coverage, including its loose allowed statuses/obsolete follow-on join. Do not promote or count it as Sprint 147 proof. |

The root config only matches `*.integration.test.ts` (`tests/jest.integration.config.js:38`), and the service
integration tier is not the CI integration entrypoint. None of these three supplies CI proof. The new file map
names them as reviewed/deferred files rather than pretending the caller inventory is limited to fixtures.
In social-graph CONTEXT's Events Published section (`services/social-graph-service/CONTEXT.md:796`), replace the
future-consideration list with an explicit current contract: generation publishes no event; it writes the
invitation and sent stat transactionally. The old text already says "None currently"; `invitation.sent` is a
proposal there, not a live publication to remove.

## Acceptance and verification

**Planning baseline, observed 2026-12-01:** the required final planning check failed in the root test workspace.
Read-only npm audit on the unchanged lock reported critical cross-spawn and high engine.io/minimatch/ws findings
and affected parents. Carry the audit alone as the project red baseline; the PowerShell diagnostic's shell/temp-path
and hook-fixture errors are local verification limitations, not additional project-baseline defects.
See the handoff for exact commands, audit metadata and limitations. The maintainer authorized a local planning-only
commit with the failed audit recorded; dependency work remains unauthorized. This exception does not clear a
product push/merge gate. The maintainer chose to bundle remediation as Task 0 before the product implementation,
provided the PR can merge by **2026-12-07 18:56:43 PT (PST; 2026-12-08T02:56:43Z)**. Require design approval, a dependency-lane yes, and a surgical reviewed
remediation brief before edits. If that merge condition/SLA cannot be met, return sequencing to the maintainer.

Real-DB route tests prove outsider/stale-claim/wrong-community refusals and exact no-write snapshots, active-role
success, one code/one sent increment, concurrent increments, removal in both orders, collision refusal and rollback
on a forced stats failure. Collision tests prove one collision then success yields exactly one new invitation
and sent increment, while three collisions yield 503 `ADMISSION_RETRY` with no writes. Retirement tests prove 410
for an admin and an outsider with no side effects; supported
join/accept/approval flows remain covered. Service tests start in their changed workspace's `tests/tdd/`, then move
explicitly to regression when green. Root real-DB proof lives under `tests/integration/` and runs in CI.

Before PR creation: full unit/regression, affected type checks, simplify, code review, security review and final
pre-commit check, with evidence tied to the actual tested SHA and cache state. No local Docker on this host; use CI
or a separately authorized disposable DB. No demo data operation, dependency edit, release allocation, merge or
deploy is authorized by this plan. A successful integration run does not authorize any of those operations.

## Critical Implementation Notes

1. Reuse `agent/claude/sprint-147-planning`; keep Sprint 146 commit `6c5b0a66`. Fetch master and merge moved master with a merge commit; never rebase, force-push or create a worktree.
2. Generation uses one checked-out client for the membership lock, live-role read, code INSERT and sent-stat write; an absent lock result is always a refusal. Return success only after commit; destroy a failed-rollback client.
3. Direct-add is a no-write authenticated 410 tombstone. No fixture, product wrapper or capacity race may rely on it admitting a user.
4. The designated winner must be asserted in each order case. Test-only scoped database gates prove overlapping requests; retain separate community-row contention proof and clean up every gate on failure.
5. New service tests start in that service's tests/tdd and are explicitly promoted to regression. Root CI integration files end in .integration.test.ts; ignore-scripts disables automatic posttest promotion.
6. Author guides, CONTEXT, registry and existing ADR amendments, then regenerate landing docs explicitly; never hand-edit generated JSON or retain unrelated generator churn.
7. The maintainer selected a bundled Task 0 security fix before product implementation, conditional on merge by 2026-12-07 18:56:43 PT (PST; 2026-12-08T02:56:43Z). Reassess SLA risk after Task 4 or by 2026-12-04 12:00 PT, whichever comes first. Design approval and a dependency-lane yes precede dependency edits; version, merge slot, any new ADR number and demo operations remain separately gated. No execution is authorized by this planning revision.
