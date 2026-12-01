# Sprint 147: Admission authority and consent — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development
> (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkboxes.
> Use executing-plans for serial work in the shared Windows checkout; never run multiple editing agents there.
> Claude subagent routing follows the sprint-planning skill (sonnet implementers/per-task reviewers, haiku only
> for a mechanical one-file task, opus final review). Codex uses its available model names and applicable session
> instructions, never those Claude-only names.

**Status:** Planning artifact only. Scope and direct-add retirement approved; independent Codex review and
maintainer design approval precede execution. Do not treat this author's self-audit as the requested review.
**Goal:** Close BUG-109 and BUG-107, and prove both winner orders of every supported Sprint 145 last-slot pair.
**Architecture:** A small social-graph generation service owns one locked transaction. Community-service keeps
an authenticated retirement tombstone; fixtures use invitation acceptance and tests control order in a disposable DB.
**Tech Stack:** Canonical stack in `CLAUDE.md` → System Architecture; no dependency changes.
**Spec:** `docs/superpowers/specs/2026-12-01-sprint-147-admission-consent-design.md` (read in full).
**Base:** `origin/master` `d9ae85ac`, v11.119.0; retain the Sprint 146 record commit `6c5b0a66`.

## Global constraints

- Planning is authorized; implementation starts in the next chat after independent review and design approval.
- Version, merge slot, any new ADR number, dependencies and demo data operations are NOT authorized.
- The planning final check was red on 2026-12-01 (live dependency audit plus additional Windows fixture failures
  in the root diagnostic; see handoff). The maintainer allowed a local planning-only commit with that result
  recorded. Reconcile this baseline before execution; that exception never authorizes a product push or a
  dependency fix. If remediation is needed, get the maintainer's scope and dependency-lane yes first.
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
| `tests/integration/helpers/admissionOrder.ts` | Scoped disposable-DB barriers; not a production module. |
| `tests/integration/sprint-147-admission-consent.integration.test.ts` | Real generation/retirement/fixture proof in CI. |

### Existing files

| Files | Change |
|---|---|
| `services/social-graph-service/src/routes/invitations.ts` | Validate context, delegate generation, ADR-074 responses. |
| `services/social-graph-service/src/services/invitationAcceptance.ts` | Update the BUG-109 out-of-scope comment only; preserve acceptance logic. |
| `services/community-service/src/routes/members.ts` | Replace direct-add handler with 410; remove unused ROLES import if no caller remains. |
| `apps/frontend/src/lib/api.ts` | Remove unused community addMember wrapper. |
| `packages/shared/api/client.ts`, `packages/shared/CONTEXT.md` | Remove dormant addCommunityMember method; document retirement without changing package exports/dependencies. |
| `tests/regression/sprint-134-pr-k-claim-gate.test.ts` | Reconcile derived live-role helper names for generateInvitation; preserve discovery and await checks. |
| `tests/fixtures/index.ts`, `tests/fixtures/volumeSeeder.ts` | Accept as the actual fixture user; check every request. |
| `services/community-service/tests/regression/sprint-132-body-identity.test.ts`, `sprint-144-capacity.test.ts`, `sprint-144-staff-put-route.test.ts` | Replace direct-add success/validation assumptions with current retirement contract; preserve unrelated tests. |
| `tests/integration/sprint-132-body-identity.integration.test.ts`, `sprint-144-staff-write-integrity.integration.test.ts` | Remove retired admission expectations; preserve identity tests using supported membership setup. |
| `tests/integration/sprint-145-admission-integrity.integration.test.ts` | Remove staff-add pair; add both deterministic orders for six supported pairs; preserve contention tests. |
| `docs/guides/admin-community-guide.md`, `docs/guides/joining-karmyq-guide.md` | Entrant consent and current invitation authority. |
| `docs/adr/ADR-064-authorize-from-authenticated-identity.md`, `ADR-102-live-membership-authorization.md`, `ADR-106-database-owned-member-count.md`; `docs/adr/README.md` if descriptions change | Dated amendments to existing decisions, no new number. |
| Both changed services' `CONTEXT.md`; `services/registry.json`; `docs/BUGS.md`; `.claude/handoff/CURRENT_HANDOFF.md` | Behavior contract, bug state, review/task evidence. |
| Generated `apps/landing/src/data/docs/` affected guide/service/API/ADR JSON | Regenerate from sources; inspect and exclude unrelated churn. |

No manifest, lockfile, migration, generated init.sql or Sprint 146 archive edit is planned. New file paths were
searched before drafting and remain proposed additions; recheck for collisions at execution time.

## Critical Implementation Notes

1. Reuse `agent/claude/sprint-147-planning`; keep Sprint 146 commit `6c5b0a66`. Fetch master and merge moved master with a merge commit; never rebase, force-push or create a worktree.
2. Generation uses one checked-out client for the membership lock, live-role read, code INSERT and sent-stat write; an absent lock result is always a refusal. Return success only after commit; destroy a failed-rollback client.
3. Direct-add is a no-write authenticated 410 tombstone. No fixture, product wrapper or capacity race may rely on it admitting a user.
4. The designated winner must be asserted in each order case. Test-only scoped database gates prove overlapping requests; retain separate community-row contention proof and clean up every gate on failure.
5. New service tests start in that service's tests/tdd and are explicitly promoted to regression. Root CI integration files end in .integration.test.ts; ignore-scripts disables automatic posttest promotion.
6. Author guides, CONTEXT, registry and existing ADR amendments, then regenerate landing docs explicitly; never hand-edit generated JSON or retain unrelated generator churn.
7. Version, merge slot, any new ADR number, dependency work and demo data operations each require a separate maintainer yes. This plan allocates none of them; independent Codex review precedes execution.

## Review focus

1. Forged/stale community claims or explicit malformed context never authorize generation — Task 1/8.
2. Removal racing generation cannot permit an unlocked late membership to grant authority — Task 8, both orders.
3. Insert collision or sent-stat failure must preserve all existing invitations and stats — Task 8, real DB faults.
4. Retirement cannot leave an internal fixture quietly claiming an admin/member was created — Tasks 4/5/8.
5. A failed barrier must fail visibly and settle both requests without leaving locks or test triggers — Task 6.

## Task 1: Reconcile the branch and write generation tests first

**Files:** Create the social-graph TDD file in the map; update the handoff checkpoint.
**Interfaces:** Test the `/generate` route and proposed `generateInvitation({userId,communityId})` boundary.

- [ ] Read CLAUDE.md, handoff, this spec and plan, both services' `.claude/README.md` and `CONTEXT.md`,
  `tests/claude.md`, `apps/frontend/claude.md`, `apps/claude.md`, and gotchas returned for every changed path.
  Also read `packages/claude.md` and `packages/shared/CONTEXT.md` before the dormant shared-client deletion.
- [ ] Run host/branch/status checks, fetch, `git log --oneline origin/master -3`, `gh pr list`; reuse the branch.
  Merge a moved master with a merge commit only if no cross-agent conflict; otherwise pause for reassignment.
  Confirm the independent review and design approval are recorded. Recheck the daily Expo drift workflow; read
  red rows before proceeding, and record an absent December 1 run as unobserved, not green.
- [ ] Write failing route tests: caller validation, explicit header priority, invalid/empty/array context, no
  platform fallback, forged claims, exact success data and ADR-074 errors. Write transaction-lifecycle tests for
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
- [ ] Replace collision reuse with DO NOTHING RETURNING; no returned row means 409 CONFLICT. A successful
  insert gets one sent increment. Roll back any refusal; return 503 ADMISSION_RETRY for 40P01/40001, opaque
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

**Files:** `members.ts`, frontend `api.ts`, dormant shared `api/client.ts` + shared CONTEXT, the three service and
two root integration files in the map.
**Interfaces:** Keep the authenticated POST handler, returning the spec's exact tombstone; keep supported PUT,
DELETE, join and acceptance contracts intact.

- [ ] Replace direct-add implementation, removing dead imports only after checking remaining uses. Remove the
  unused frontend method and dormant shared addCommunityMember after whole-repo `rg -n
  'communityService\.addMember|addCommunityMember|POST.*members|staff.add|staff add' .`. Update shared CONTEXT.
  The shared api directory is intentionally excluded from the build; do not add imports, exports or dependencies.
- [ ] Update Sprint 132/144 POST assertions to 410/no-write. In Sprint 132 root tests, admit X via X's own
  public join before downstream tests that require X to be a member. Never skip downstream identity checks.
  Replace Sprint 144 staff-add capacity tests with retirement proof; preserve join/approval/trigger coverage.
- [ ] Verify Task 3 green, explicitly promote to regression and run the affected service regression files directly.
  Re-run the inventory after deletion. Commit with handoff checkpoint; no full pre-commit skill yet.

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
  Only set a fixture's reported role after the role/admission requests succeeded. Do not invent JWT claims.
- [ ] Update createAdmin, TestScenario and both volumeSeeder calls to pass the actual TestUser. Fail fixture
  construction visibly rather than pushing a nonmember into the returned member list. Do not execute a seeder.
- [ ] Verify with the Task 8 integration command on an approved disposable test DB or CI. Before a DB exists,
  record this verification as owed; type-checking alone cannot close the task. Search all helper callers again.

## Task 6: Prove each supported last-slot winner order

**Files:** Create `tests/integration/helpers/admissionOrder.ts`; modify the Sprint 145 integration suite.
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
  test near current line 662. Remove the retired staff-add pair and obsolete success status 201 assumptions.
  Assert `[200,400]` or `[400,200]` at the designated indices, exact COMMUNITY_FULL, cap and active count, full
  loser row, winner member role, and all invitation effects. Two invitations share one accepted-stat increment.
- [ ] Retain existing simultaneous community-row-blocked contention tests for supported paths as separate proof.
  The new barriers stage commit order and must not be claimed to prove simultaneous trigger contention.
- [ ] Verify every named order once, plus cleanup-failure controls, using the Task 8 direct command. No rerun
  loop until luck produces a desired winner. Commit with task/evidence status before long verification.

## Task 7: Author guides, ADR amendments and landing docs

**Files:** The two guides, three existing ADRs/index, generated landing docs in the map.

- [ ] Update the exact guide sections in the spec, emphasizing entrant action and generation live authority.
  Remove current claims that staff directly enroll a person. Preserve historical Sprint 144/145 records.
- [ ] Add dated amendments to ADR-064/102/106 explaining retirement, generation locks and surviving capacity
  paths. No new ADR number. Update existing index descriptions only if they now misdescribe the current policy.
- [ ] After Task 8 source-context changes, explicitly regenerate (lifecycle hooks are disabled):

```bash
npm run generate-docs --workspace=apps/landing
```

- [ ] Inspect the generated guide, service, API and ADR changes; restore only unrelated metadata/CRLF churn from
  the pre-generation snapshot, retaining authored changes. Never hand-edit generated JSON. Verify the drift gate
  directly and inspect `git diff --stat`; do not claim an empty staged feedback check proves branch-wide docs.

## Task 8: Complete CONTEXT, registry and real-DB proof

**Files:** Both service CONTEXTs, registry, BUGS, new Sprint 147 integration suite, handoff; finish Task 7 regeneration.

- [ ] Update generation and retirement endpoint contracts, transaction/lock order, error codes and test locations
  in CONTEXT and registry. Document full-community generation without slot reservation. Update current references
  to staff-add admission while keeping historical text labelled. Mark BUG-107/109 fixed pending deploy only now;
  BUG-110 retains its shipped status with the new follow-up coverage note.
- [ ] Expand the new integration suite with real JWT/router/DB paths and exact snapshots: outsider with forged
  admin claim, wrong community, stale removed caller, inactive/pending/left/NULL/unknown status → 403/no writes;
  active member/moderator/admin/NULL-role → 200 in public/private; malformed context → 400 before handler SQL;
  no caller → 401; full community generates but changes no member count. Unknown community → 403.
- [ ] Prove two concurrent generations yield two distinct stored codes and sent delta 2. Exercise both removal
  orders with observed row locks. Force a stats INSERT/UPDATE failure through a test-only trigger scoped to the
  fixture inviter: invitation insertion rolls back, prior stats/attribution/members/counts remain exact, response
  is opaque 500 and the real error is logged. Force a code collision with a scoped test INSERT trigger: 409,
  existing invitation unchanged, no sent increment. Do not replace the real generator/authority logic with mocks.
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
  evidence, not a completed integration task. Close Task 7 regeneration after these source changes.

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
