# Sprint 147: Admission authority and consent — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development
> (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkboxes.
> Use executing-plans for serial work in the shared Windows checkout; never run multiple editing agents there.
> Claude subagent routing follows the sprint-planning skill (sonnet implementers/per-task reviewers, haiku only
> for a mechanical one-file task, opus final review). Codex uses its available model names and applicable session
> instructions, never those Claude-only names.

**Status:** Approved 2026-12-01 and executed through Task 10 (PR #344). Task 11 (merge/deploy) is maintainer-gated.
Execution state and evidence are in the handoff. Planning history: Claude verified the review resolution at
`36f73258`; N1–N5 were addressed by the planning revision.
**Goal:** Close BUG-109 and BUG-107, and prove both winner orders of every supported Sprint 145 last-slot pair.
**Architecture:** A small social-graph generation service owns one locked transaction. Community-service keeps
an authenticated retirement tombstone; fixtures use invitation acceptance and tests control order in a disposable DB.
**Tech Stack:** Canonical stack in `CLAUDE.md` → System Architecture. Product work uses existing dependencies;
Task 0 is the separately gated security remediation prerequisite.
**Spec:** `docs/superpowers/specs/2026-12-01-sprint-147-admission-consent-design.md` (read in full).
**Base:** `origin/master` `d9ae85ac`, v11.119.0; retain the Sprint 146 record commit `6c5b0a66`.

## Global constraints

- Planning is authorized; implementation starts in the next chat after independent review and design approval.
- Version, merge slot, any new ADR number and demo data operations are NOT authorized. For dependencies, the
  maintainer selected bundling as Task 0 / first implementation commit if the PR can merge by
  **2026-12-07 18:56:43 PT (PST; 2026-12-08T02:56:43Z)**;
  dependency edits and dependency-lane assignment are still NOT authorized in this planning session.
- The planning final check was red on 2026-12-01; the project red baseline is the live dependency audit alone.
  PowerShell fixture errors remain local verification limitations (see handoff). The maintainer allowed a local
  planning-only commit with that result recorded. Reconcile this baseline before execution; that exception never authorizes a product push or a
  dependency fix. Task 0 records the selected sequence; get design approval and the dependency-lane yes first.
- One branch, one product PR. No separate planning PR, direct master push, rebase, force-push or worktree.
- No production schema migration; no change to settled Sprint 145 D1–D3 or existing block/role policy.
- Every checkpoint (at most three tasks, and before long suites/reviews) updates the handoff and commits with hooks.
- Full pre-commit-check runs only in Task 10, not after each task. Record actual SHA, index/tree state, command,
  exit code, cache and limitations when evidence is collected; never attach a future SHA to an earlier run.
- CI-only DB route: `.github/workflows/ci.yml:3` triggers this pipeline on PRs, not feature-branch pushes.
  If no authorized disposable DB is available locally, Tasks 5/6/8 retain integration verification as owed,
  local unit/regression and type checks precede PR creation, and the PR's required integration job supplies the
  DB proof. Do not mark those tasks complete or request a merge until the exact-head CI evidence is recorded.

## File map

### New files

| File | Responsibility |
|---|---|
| `services/social-graph-service/src/services/invitationGeneration.ts` | Locked generation transaction and typed refusal. |
| `services/social-graph-service/tests/tdd/sprint-147-invitation-generation.test.ts` → `tests/regression/` in that service | Generation route/error/client-lifecycle coverage; imports the new service. |
| `services/community-service/tests/tdd/sprint-147-direct-add-retired.test.ts` → `tests/regression/` in that service | Retirement contract, no handler SQL or events. |
| `tests/helpers/admissionOrder.ts` | Scoped disposable-DB barriers in the existing helpers directory; not a production module. |
| `tests/integration/sprint-147-admission-consent.integration.test.ts` | Real generation/retirement/fixture proof in CI. |

### Existing files

| Files | Change |
|---|---|
| `services/social-graph-service/src/routes/invitations.ts` | Validate context, delegate generation, ADR-074 responses. |
| `services/social-graph-service/src/services/invitationAcceptance.ts` | Update the BUG-109 out-of-scope comment only; preserve acceptance logic. |
| `services/community-service/src/routes/members.ts` | Replace direct-add handler with 410; remove unused ROLES import if no caller remains. |
| `services/community-service/src/utils/staffTransitions.ts` | Remove the stale staff-add reference from the ROLES comment; preserve the transition table. |
| `apps/frontend/src/lib/api.ts` | Remove unused community addMember wrapper. |
| `packages/shared/api/client.ts`, `packages/shared/CONTEXT.md` | Remove dormant addCommunityMember method; document retirement without changing package exports/dependencies. |
| `tests/regression/sprint-134-pr-k-claim-gate.test.ts` | Reconcile derived live-role helper names for generateInvitation; preserve discovery and await checks. |
| `tests/fixtures/index.ts`, `tests/fixtures/volumeSeeder.ts` | Accept as the actual fixture user; check every request. |
| `services/community-service/tests/regression/sprint-132-body-identity.test.ts`, `sprint-144-capacity.test.ts`, `sprint-144-staff-put-route.test.ts` | Replace direct-add success/validation assumptions with current retirement contract; preserve unrelated tests. |
| `tests/integration/sprint-132-body-identity.integration.test.ts`, `sprint-144-staff-write-integrity.integration.test.ts` | Remove retired admission expectations; preserve identity tests using supported membership setup. |
| `tests/integration/sprint-145-admission-integrity.integration.test.ts` | Remove staff-add pair; add both deterministic orders for six supported pairs; preserve contention tests. |
| `docs/guides/admin-community-guide.md`, `docs/guides/joining-karmyq-guide.md` | Entrant consent and current invitation authority. |
| `docs/adr/ADR-102-live-membership-authorization.md`, `ADR-106-database-owned-member-count.md`; `docs/adr/README.md` if descriptions change | Dated amendments to existing decisions, including ADR-106 decision 10; no new number or ADR-064 amendment. |
| Both changed services' `CONTEXT.md`; `services/registry.json`; `docs/BUGS.md`; `.claude/handoff/CURRENT_HANDOFF.md` | Behavior contract, bug state, review/task evidence. |
| Generated `apps/landing/src/data/docs/` affected guide/service/API/ADR JSON | Regenerate from sources; inspect and exclude unrelated churn. |

Conditional Task 0 paths: root/workspace manifests and `package-lock.json` only where source-verified remediation
requires them, plus affected dependency docs/tests and an amendment to existing
`docs/adr/ADR-059-dependency-security-gate.md`. Exact pins/paths must be derived after the dependency-lane yes;
none is selected or edited by this planning revision. Product tasks require no dependency changes. No production
migration, generated init.sql or Sprint 146 archive edit is planned. Recheck new file paths at execution time.

### Reviewed legacy generation tests — intentionally unchanged

`services/social-graph-service/tests/integration/invitations.test.ts` retains obsolete query/mocking assumptions
and is deferred; `tests/integration/social-graph.test.ts` and `tests/integration/multi-community-flows.test.ts` are
also deferred legacy suites. They are outside the CI `.integration.test.ts` entrypoint and supply no Sprint 147
proof. Task 1/2 service regression and Task 8 real-DB proof supersede their generation coverage; do not count,
promote or run them as acceptance gates. Inventory and disposition are in the spec. This does not claim they pass.

## Critical Implementation Notes

1. Reuse `agent/claude/sprint-147-planning`; keep Sprint 146 commit `6c5b0a66`. Fetch master and merge moved master with a merge commit; never rebase, force-push or create a worktree.
2. Generation uses one checked-out client for the membership lock, live-role read, code INSERT and sent-stat write; an absent lock result is always a refusal. Return success only after commit; destroy a failed-rollback client.
3. Direct-add is a no-write authenticated 410 tombstone. No fixture, product wrapper or capacity race may rely on it admitting a user.
4. The designated winner must be asserted in each order case. Test-only scoped database gates prove overlapping requests; retain separate community-row contention proof and clean up every gate on failure.
5. New service tests start in that service's tests/tdd and are explicitly promoted to regression. Root CI integration files end in .integration.test.ts; ignore-scripts disables automatic posttest promotion.
6. Author guides, CONTEXT, registry and existing ADR amendments, then regenerate landing docs explicitly; never hand-edit generated JSON or retain unrelated generator churn.
7. The maintainer selected a bundled Task 0 security fix before product implementation, conditional on merge by 2026-12-07 18:56:43 PT (PST; 2026-12-08T02:56:43Z). Reassess SLA risk after Task 4 or by 2026-12-04 12:00 PT, whichever comes first. Design approval and a dependency-lane yes precede dependency edits; version, merge slot, any new ADR number and demo operations remain separately gated. No execution is authorized by this planning revision.

## Review focus

1. Forged/stale community claims or explicit malformed context never authorize generation — Task 1/8.
2. Removal racing generation cannot permit an unlocked late membership to grant authority — Task 8, both orders.
3. Collision retries (at most 3 attempts) and sent-stat failure must preserve existing invitations/stats — Tasks 1/8.
4. Retirement cannot leave an internal fixture quietly claiming an admin/member was created — Tasks 4/5/8.
5. A failed barrier must fail visibly and settle both requests without leaving locks or test triggers — Task 6.

## Task 0: Bundle security remediation before product implementation — authorization gated

**Files:** Source-verified affected manifests/lock nodes and their docs/tests only; enumerate the exact diff
after authorization. No dependency edit is authorized by this planning document.
**Maintainer decision (2026-12-01):** bundle the fix as the first implementation commit on this branch, provided
the product PR can merge by **2026-12-07 18:56:43 PT (PST; 2026-12-08T02:56:43Z)**. The exact decision is quoted
in the handoff. Planning commits and the Sprint 146 record precede the first implementation commit historically.

- [ ] Before any execution, obtain maintainer design approval and an explicit dependency-lane assignment/yes.
  Read CLAUDE/handoff and confirm this branch and a clean tree; fetch origin and reconcile master/PR state before
  any authorized dependency action. If master moved, merge it with a merge commit; never rebase or force-push.
  Confirm a credible merge schedule by **2026-12-07 18:56:43 PT (PST; 2026-12-08T02:56:43Z)**. If that condition
  cannot be met, stop and return sequencing to the maintainer; do not self-open a separate security lane/PR.
- [ ] After authorization, re-read the live audit and primary advisories, derive every resolved vulnerable node,
  importer/declarer, compatible patched version and reverse dependency path. Record exact targets and source
  evidence before editing. GitHub advisory API verified the four critical/high direct GHSAs were published
  2026-12-01 UTC; the earliest is engine.io at 02:56:43Z. Its seven-day timestamp is December 7, 2026 at
  6:56:43 p.m. America/Los_Angeles (2026-12-08T02:56:43Z), the binding timestamp used in every merge condition.
- [ ] Set the SLA risk checkpoint: **after Task 4 or by 2026-12-04 12:00 PT, whichever comes first**, and sooner
  if the forecast worsens. At every session resume, check whether this checkpoint is due before more product work.
  Report Task 0 status, remaining product tasks, CI-only integration proof, review/approval work, forecast merge
  time and uncertainty to the maintainer and record them in the handoff. If timely merge is at risk, pause product
  work and ask whether to split the security fix into a separate PR; the maintainer decides the new sequence.
- [ ] Before editing the enumerated paths, read every affected workspace's local context and the scoped gotchas
  returned by `node scripts/gotcha-check.js --for <paths>`. This applies to Task 0 manifest/docs/test edits before
  Task 1's later context refresh; also read scripts/claude.md if scripts change.
- [ ] Apply the smallest security-only manifest edits and lock-node splice. Preserve unrelated pins, the
  maintainer-retained scoped Expo/zod guard, and cross-platform optional nodes. No npm install --workspace,
  dedupe, scratch lock regeneration, or unneeded root production dependency. Record the remediation as an
  **ADR-059 amendment** (`docs/adr/ADR-059-dependency-security-gate.md`), following its Sprint 146 dependency notes;
  no new ADR number is requested for this task.
- [ ] Prove the splice with strict npm ci using the repository's existing toolchain; compare importers/declarers,
  lock diff, resolved tree and audit results. Run affected tests and the required unit/regression gates before
  product work. `node scripts/audit-exemptions.js` must exit 0 with no blocking findings; do not change exemptions
  to hide these advisories. Update dependency CONTEXT/registry where the actual diff requires them, and amend
  ADR-059 with the advisories, exact remediation and evidence. Regenerate its affected landing docs from source.
- [ ] Run `npm run analyze:services` after dependency changes; inspect and retain required dependency-graph /
  impact-analysis updates in this commit. Run the normal feedback check and resolve applicable doc feedback;
  an empty staged check is not proof of whole-branch documentation completeness.
- [ ] Commit this security fix as the first implementation commit, retaining normal hooks; record exact SHA,
  commands/exits/cache/limitations and mark Task 0 complete before Task 1. Bundle its evidence/scope in the one PR.

## Task 1: Reconcile the branch and write generation tests first

**Files:** Create the social-graph TDD file in the map; update the handoff checkpoint.
**Interfaces:** Test the `/generate` route and proposed `generateInvitation({userId,communityId})` boundary.

- [ ] Read CLAUDE.md, handoff, this spec and plan, both services' `.claude/README.md` and `CONTEXT.md`,
  `tests/claude.md`, `apps/frontend/claude.md`, `apps/claude.md`, and gotchas returned for every changed path.
  Also read `packages/claude.md` and `packages/shared/CONTEXT.md` before the dormant shared-client deletion.
- [ ] Run host/branch/status checks, fetch, `git log --oneline origin/master -3`, `gh pr list`; reuse the branch.
  Merge a moved master with a merge commit only if no cross-agent conflict; otherwise pause for reassignment.
  Confirm Claude review resolution, design approval and completed Task 0 are recorded. Recheck the daily Expo
  drift workflow; read red rows before proceeding, and record an absent December 1 run as unobserved, not green.
- [ ] Write failing route tests: caller validation, explicit non-empty header priority; absent and exactly empty
  headers use a valid JWT hint; empty/absent without a valid hint is 400; non-empty malformed/whitespace headers
  are 400 even with a valid hint. Defensively test an array only through a synthetic hand-built request; HTTP
  duplicates become a comma-separated string, not an array. No platform fallback. Cover forged claims, exact success and ADR-074
  errors; a nonexistent/deleted caller gets 403 at the membership gate, not a missing-user 404. Add one collision
  then success and three-collision exhaustion (503 ADMISSION_RETRY) tests. Write transaction-lifecycle tests for
  commit-before-success and failed-rollback client destruction. DB orchestration doubles cover lifecycle only;
  real authority/SQL effects must be proven in Task 8. A missing generation module is an expected initial red.
- [ ] Verify red, then commit the TDD checkpoint with normal hooks:

```bash
npm exec --workspace=@karmyq/social-graph-service -- jest --runTestsByPath tests/tdd/sprint-147-invitation-generation.test.ts --runInBand --no-cache
```

## Task 2: Implement locked, atomic generation

**Files:** Create `invitationGeneration.ts`; modify `invitations.ts`, the stale acceptance comment and the root
`sprint-134-pr-k-claim-gate.test.ts` expected helper names.
**Interfaces:** Export `generateInvitation(input: {userId: string; communityId: string}): Promise<{code: string; created_at: Date}>`
and `InvitationGenerationError extends Error` with `status: number`, `code: string`. The route constructs the
existing URL and `expires_at:null`; its success is 200. Use existing `isUuid` and transaction-capable `getLiveRole`.

- [ ] Implement the spec's five transaction steps with one pool client. Require both a successful active-row
  FOR SHARE lock and a subsequent live-role read on that client. Use canonical UUIDs and explicit predicates.
- [ ] Replace collision reuse with DO NOTHING RETURNING; if no row returns, regenerate/reinsert on this client,
  at most 3 total attempts. Only a successful insert gets one sent increment. Exhaustion, 40P01 or 40001 return
  retryable 503 ADMISSION_RETRY. Roll back refusals; return opaque
  500 INTERNAL_ERROR for unexpected errors, and record the operator error. Log success only after commit.
- [ ] Verify Task 1 green; explicitly move its TDD file to service regression and rerun using that path.
  Do not invoke the repository-wide promoter that could sweep unrelated WIP tests.
- [ ] Reconcile the gate's expected names when exported generateInvitation directly calls getLiveRole. Do not
  allowlist the new call or weaken awaited-call/discovery checks. Verify directly from `tests`:

```bash
npx jest --runTestsByPath regression/sprint-134-pr-k-claim-gate.test.ts --runInBand --no-cache
```

- [ ] Commit and update the handoff checkpoint after both focused checks pass.

## Task 3: Pin direct-add retirement before changing the handler

**Files:** Create the community TDD file in the map.
**Interfaces:** The existing POST path becomes the tombstone defined in the spec; no new route or payload.

- [ ] Write failing tests for admin, moderator, ordinary member and outsider callers: each UUID caller gets
  exact 410 MEMBER_DIRECT_ADD_RETIRED/message, with zero handler queries/transaction calls/published events.
  Missing/non-UUID caller gets 401. Arbitrary body fields and malformed community paths cannot trigger SQL.
  Exercise production auth separately in Task 8; mocks here do not prove database absence.
- [ ] Verify expected red on today's 201/validation/admin-gate behavior:

```bash
npm exec --workspace=karmyq-community-service -- jest --runTestsByPath tests/tdd/sprint-147-direct-add-retired.test.ts --runInBand --no-cache
```

## Task 4: Retire direct-add and reconcile its old tests

**Files:** `members.ts`, `staffTransitions.ts` (comment only), frontend `api.ts`, dormant shared `api/client.ts` +
shared CONTEXT, the three service and three root integration files in the map (Sprint 132, 144 and 145).
**Interfaces:** Keep the authenticated POST handler, returning the spec's exact tombstone; keep supported PUT,
DELETE, join and acceptance contracts intact.

- [ ] Replace direct-add implementation, removing dead imports only after checking remaining uses. Remove the
  unused frontend method and dormant shared addCommunityMember after whole-repo `rg -n
  'communityService\.addMember|addCommunityMember|POST.*members|staff.add|staff add' .`. Update shared CONTEXT.
  The shared api directory is intentionally excluded from the build; do not add imports, exports or dependencies.
- [ ] In this task, remove Sprint 145's `invitation versus staff add` case and its unused add-request helper if
  no caller remains. Do not defer removal to Task 6: the retirement checkpoint must not leave that case expecting
  a 201 admission from a 410 tombstone. Replace its retired-path assertion with the Task 3/8 410 no-write proof.
  Update the ROLES comment in staffTransitions.ts to name staff PUT only; keep the constant used by validation.
- [ ] Update Sprint 132/144 POST assertions to 410/no-write. In Sprint 132 root tests, admit X via X's own
  public join before downstream tests that require X to be a member. Never skip downstream identity checks.
  Replace Sprint 144 staff-add capacity tests with retirement proof; preserve join/approval/trigger coverage.
- [ ] Verify Task 3 green, explicitly promote to regression and run the affected service regression files directly.
  Re-run the inventory after deletion. Commit with handoff checkpoint; no full pre-commit skill yet.
- [ ] **SLA risk checkpoint before Task 5** (or earlier, by 2026-12-04 12:00 PT): perform Task 0's report against
  the binding merge deadline **2026-12-07 18:56:43 PT (PST; 2026-12-08T02:56:43Z)**. Record the forecast and risks
  in the handoff and tell the maintainer. If at risk, pause product work pending the maintainer's sequencing
  decision; do not silently keep the security fix behind remaining product work.

## Task 5: Migrate fixture enrollment to the user's acceptance

**Files:** `tests/fixtures/index.ts`, `tests/fixtures/volumeSeeder.ts`; add fixture proof to the new root integration file
before changing the helper (this file will gain generation/retirement proof in Task 8).
**Interfaces:** `CommunityFactory.addMember(communityId: string, user: TestUser, adminToken: string,
role: 'member' | 'moderator' | 'admin' = 'member'): Promise<boolean>`. Preserve `UserFactory.createAdmin`'s external signature.

- [ ] Write the integration tests first: a generated target fixture accepts a real admin-generated code; a
  moderator/admin role is set only after successful acceptance; a failed generation/acceptance/role request is
  reported as failure, never a fabricated successful fixture. Use real service URLs/JWT and query real rows.
- [ ] Implement generate-as-admin → accept-as-target → optional staff PUT role. Validate the returned code,
  statuses, community/target identities and success envelopes. Reject `outsider` as a requested enrollment role.
  Skip role PUT for role `member`; same-role writes are refused with 409. Only set a fixture's reported role
  after the role/admission requests succeeded. Do not invent JWT claims. Assert/document the changed provenance:
  fixtures now record admin invitation rows, user invited_by and sent/accepted stats, rather than direct-add only.
- [ ] Update createAdmin, TestScenario and both volumeSeeder calls to pass the actual TestUser. Fail fixture
  construction visibly rather than pushing a nonmember into the returned member list. Do not execute a seeder.
- [ ] Verify with the Task 8 integration command on an approved disposable test DB or CI. Before a DB exists,
  record this verification as owed; type-checking alone cannot close the task. Search all helper callers again.

## Task 6: Prove each supported last-slot winner order

**Files:** Create `tests/helpers/admissionOrder.ts`; modify the Sprint 145 integration suite.
**Interfaces:** Export `withAdmissionOrder<T>(pool: Pool, input: {communityId: string; userIds: [string,string];
winner: 0|1; fire: [() => PromiseLike<T>, () => PromiseLike<T>]}, assertWinner: (response: T) => void): Promise<[T,T]>`.
The callback verifies the winner's response before releasing the loser; output always uses original contender order.

- [ ] First add helper tests in the root integration suite: both expected backend-specific advisory waiters must
  appear; deliberately impossible expectations/timeouts reject; both requests settle and every gate/test object
  is removed even on assertion or partial-install failure. Include an ungated unrelated community/user control.
- [ ] Implement a disposable test schema, a gate mapping keyed by exact community/user, and one scoped BEFORE
  INSERT OR UPDATE trigger on members. Hold two distinct advisory keys using two checked-out barrier clients;
  start both thenables with Promise.resolve; verify their lock identities, release the chosen key, await and
  assert winner success, then release the other. Finally release everything and destroy damaged clients.
  No production pool changes, route switches or migration files. Budget pool connections: two barrier clients,
  two service requests and one observer must fit existing test/service pools (social-graph max 5).
- [ ] Parameterize the spec's six supported pairs × two winner indices, including the separate same-inviter
  test near current line 662. The retired staff-add pair was already removed in Task 4; remove remaining obsolete
  success status 201 assumptions in the helper.
  Assert `[200,400]` or `[400,200]` at the designated indices, exact COMMUNITY_FULL, cap and active count, full
  loser row, winner member role, and all invitation effects. Two invitations share one accepted-stat increment.
- [ ] Retain existing simultaneous community-row-blocked contention tests for supported paths as separate proof.
  The new barriers stage commit order and must not be claimed to prove simultaneous trigger contention.
- [ ] Verify every named order once, plus cleanup-failure controls, using the Task 8 direct command. No rerun
  loop until luck produces a desired winner. Commit with task/evidence status before long verification.

## Task 7: Author guides, ADR amendments and landing docs

**Files:** The two guides, ADR-102/ADR-106 and ADR index descriptions in the map. Generated landing output is
produced at the end of Task 8, after all source edits are ready.

- [ ] Update the exact guide sections in the spec, emphasizing entrant action and generation live authority.
  Remove current claims that staff directly enroll a person. Preserve historical Sprint 144/145 records.
- [ ] Add dated amendments to ADR-102/106 explaining locked generation, the retirement of ADR-106 decision 10
  and surviving capacity paths. ADR-064 contains no direct-add decision and is unchanged. No new ADR number.
  Update existing index descriptions only if they now misdescribe current policy.
- [ ] Verify the guide/ADR source diff against the approved contract and search for current direct-add claims.
  This task completes on source review alone; it never waits for Task 8. Regeneration and generated-doc drift
  verification belong to the final step of Task 8, which consumes these completed sources.

## Task 8: Complete CONTEXT, registry and real-DB proof

**Files:** Both service CONTEXTs, registry, BUGS, new Sprint 147 integration suite, handoff, affected generated
landing JSON. Depends on completed Task 7 guide/ADR sources.

- [ ] Update generation and retirement endpoint contracts, transaction/lock order, error codes and test locations
  in CONTEXT and registry. Document full-community generation without slot reservation. Update current references
  to staff-add admission while keeping historical text labelled. Mark BUG-107/109 fixed pending deploy only now;
  BUG-110 retains its shipped status with the new follow-up coverage note.
- [ ] Rewrite social-graph CONTEXT's Events Published section as the current no-event contract for generation.
  The existing `invitation.sent` item is already under "Future consideration"; remove/relocate that proposal
  rather than claiming to remove a live event. No publisher, event route or consumer is added.
- [ ] Expand the new integration suite with real JWT/router/DB paths and exact snapshots: outsider with forged
  admin claim, wrong community, stale removed caller, inactive/pending/left/NULL/unknown status → 403/no writes;
  active member/moderator/admin/NULL-role → 200 in public/private; absent/empty header + valid hint → 200;
  absent/empty without a valid hint → 400; non-empty malformed/whitespace headers → 400 even with a valid hint,
  before handler SQL. Send duplicate custom X-Community-ID headers and assert their normalized comma-separated
  value is rejected with 400; do not label it an array request. The defensive array case belongs only to Task 1's
  synthetic unit request. No caller → 401; full community generates but changes no member count.
  Unknown community or nonexistent/deleted user → 403; do not manufacture a normally unreachable user-404 case.
- [ ] Prove two concurrent generations yield two distinct stored codes and sent delta 2. Exercise both removal
  orders with observed row locks. Force a stats INSERT/UPDATE failure through a test-only trigger scoped to the
  fixture inviter: invitation insertion rolls back, prior stats/attribution/members/counts remain exact, response
  is opaque 500 and the real error is logged. Force a code collision with a scoped test INSERT trigger:
  one forced collision then success stores one new code and one sent increment, preserving the colliding row;
  three forced collisions exhaust the limit with 503 ADMISSION_RETRY, existing invitation unchanged and no sent
  increment. Do not replace the real generator/authority logic with mocks.
- [ ] Drive authenticated retirement through real auth as both admin and outsider; snapshot no membership,
  count, invitation, stats or attribution effects, and no joined event. Complete Task 5's real fixture proof.
- [ ] Use CI or an isolated disposable DB. On this Windows host no local Docker is available; a demo-host DB
  or data operation requires its own maintainer authorization and is not assumed here. Never point fault/barrier
  triggers at demo data. Record DB role/superuser/bypass-RLS flags; explicit predicates supply isolation proof.
- [ ] Verify directly (cwd `tests`; `DATABASE_URL`, service URLs and secrets must name the isolated environment):

```bash
npx jest --config jest.integration.config.js --runTestsByPath integration/sprint-147-admission-consent.integration.test.ts integration/sprint-145-admission-integrity.integration.test.ts integration/sprint-144-staff-write-integrity.integration.test.ts integration/sprint-132-body-identity.integration.test.ts --runInBand --no-cache
```

- [ ] Assert all six pairs/twelve deterministic names ran, plus retained contention and failure-cleanup cases.
  Log commands/exit/case names at their actual SHA; no hardcoded whole-repo passing count. A pending CI run is owed
  evidence, not a completed integration task.
- [ ] **Last, after all Task 7/8 source docs are edited**, regenerate landing output explicitly (lifecycle hooks
  are disabled), inspect the affected guide/service/API/ADR JSON, and restore only unrelated metadata/CRLF churn
  from the pre-generation snapshot. Never hand-edit generated JSON. Verify the doc drift gate directly and
  inspect `git diff --stat`; an empty staged feedback check does not prove branch-wide docs:

```bash
npm run generate-docs --workspace=apps/landing
npm exec --workspace=tests -- jest --runTestsByPath regression/doc-context-drift-gate.test.ts --runInBand --no-cache
```

## Task 9: SDLC quality gates on the complete branch diff

**Files:** Handoff and PR validation notes; implementation fixes only when supported by findings.

- [ ] **Testing:** Confirm TDD red/green and promoted service coverage, available direct real-DB results and doc
  drift checks; the full unit/regression run is performed by Task 10's final check and normal pre-push hook.
  Verification: actual commands and exit 0. If DB proof uses CI, list it explicitly as owed until the PR run
  passes; no required integration result is skipped, credited from mocks or described as complete before it runs.
- [ ] **/simplify:** One whole-branch pass, using the applicable review skill/tool or an explicitly documented
  native equivalent. Verification: findings resolved or written reasons to retain complexity, especially barriers.
- [ ] **/code-review:** Independent whole-branch correctness review, calibrated high for authorization/concurrency.
  Verification: resolve findings against source and rerun affected proof; record reviewer/head/findings.
- [ ] **/security-review:** Review stale identity/claims, lock ordering, no-write refusals, code collision,
  database error disclosure and test-hook containment. Verification: real findings fixed; dismissals justified.
  Dependency audit and CodeQL still run in CI; this review does not replace them or authorize dependency edits.
- [ ] Update/commit handoff before the long final check. Run process-reviewer once in Task 10 before opening PR,
  using `.claude/agents/process-reviewer.md`; never dispatch it after every implementation task.

## Task 10: Final verification, commit and one product PR

**Files:** Final intended branch diff; PR body from `.github/pull_request_template.md`.

- [ ] Reconcile live master/PR state, validate no stale references after wrapper deletion, inspect all generated
  diffs, and perform affected type checks with existing local tools (no package download/install):

```bash
npm exec --workspace=@karmyq/social-graph-service -- tsc --noEmit
npm exec --workspace=karmyq-community-service -- tsc --noEmit
npm exec --workspace=apps/frontend -- tsc --noEmit
npm run type-check --workspace=@karmyq/shared
```

  The shared type-check excludes `api/client.ts` (`packages/shared/tsconfig.json:27`); it is a package
  compatibility check, not proof of that dormant method deletion. Prove the deletion with whole-repo
  `rg -n 'addCommunityMember|communityService\.addMember' .` and inspect all matches (including historical docs).
  Expect no remaining code definition or caller; do not weaken build exclusions just to count it as checked.

- [ ] Stage only intended changes; invoke `/pre-commit-check` once here (bash scripts/pre-commit-check.sh). It
  runs full unit/regression. Follow its documented single corrective rerun if generated churn dirties the tree;
  never bypass hooks. Record staged-content evidence accurately, not as clean-final-HEAD evidence.
- [ ] Commit with normal hooks. Push only when required unit/regression proof is green; observe the normal
  pre-push hook's actual full test output. A silent instant push is not proof. Tie that clean-HEAD test evidence
  to the actual SHA and cache state. Do not use --no-verify or SKIP_PREPUSH. New changes invalidate affected proof.
- [ ] Run process-reviewer once on the full branch diff and final evidence before PR creation. Fill every PR
  template section, use a body file, and include the Sprint 146 shipped-record bundle and why it rides here.
  State all pending authorizations and CI limitations. No release number is inferred; ask for its allocation
  before including any version change. If permission is absent, leave the release step pending explicitly.
- [ ] Open one product PR, reconcile handoff against `gh pr list` and git log, record its review/CI status and any
  Tasks 5/6/8 CI-only DB proof still owed, and stop the execution chat with a read-only reviewer prompt.
  Do not watch CI indefinitely or self-merge. The next review/ship session reads the exact-head required CI
  integration result and closes those verification items before any merge request.

## Task 11: Merge + deploy — separate authorization and orchestrator ownership

**Files:** Existing handoff and shipped record only when the authorized orchestrator completes this phase.

- [ ] STOP until Admin allocates the version and merge slot, all required tests/CI/reviews pass, and explicitly
  authorizes the merge/deploy. Claude, as orchestrator, validates readiness and executes only with that approval;
  a contributor never self-merges. An admin-override merge needs its own explicit authorization if relevant.
- [ ] Re-derive master/version at the authorized point; merge moved master with a merge commit, fix local
  conflicts only within ownership, and repeat invalidated checks. Use `/deploy`/`ship` as applicable; no direct
  master pushes and no docs-only follow-up deploy. No migration or demo data operation is part of this sprint.
- [ ] Verify deploy and health before recording shipped. Only Claude marks the sprint complete. Bundle the
  post-merge record with the next product PR, then provide the next-chat prompt agreed with the live handoff.
