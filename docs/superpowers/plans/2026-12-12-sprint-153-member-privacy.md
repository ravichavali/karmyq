# Member privacy — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development
> (recommended) or superpowers:executing-plans to implement this plan task-by-task.
> **Subagent models:** implementers and per-task reviewers run on `sonnet` (`haiku` for a
> one-file mechanical task); only the final whole-branch review runs on `opus`. Pass the
> model on every dispatch; SDD's fix-loop escalation still applies.
> **Maintainer roles (2026-12-11, kept 2026-12-12):** Claude implements; Codex reviews. The sprint stops at a clean,
> tested branch and an open PR. No merge or deploy without the maintainer's explicit word.
> **Sprint tag: `no-deploy`.** Task N+1 (Merge + Deploy) is omitted: the plan ends at opening the PR. When the
> maintainer authorizes a merge, it follows the `/deploy` skill.

**Status:** Revision 4. Scope decisions D1–D5 and the two add-ons approved by the maintainer on 2026-12-12; the plan,
with proposals P2–P7, approved on 2026-12-12 (spec, D6); P1 withdrawn.

**Goal:** Keep people-level community data (member lists, who invited whom, connection paths) for the people who have
a reason to see it, in every service, and make the next leak of this kind a failing test.

**Architecture:** every service projects person rows through shared per-audience allowlists and sends members-only
fields only to active members. request-service, which owns request visibility, serves context-keyed path and
trust-card routes and fetches the path from social-graph over internal routes; social-graph's path routes become
internal only.

**Tech Stack:** the canonical stack in `CLAUDE.md` → *System Architecture*. No dependency changes.

**Spec:** `docs/superpowers/specs/2026-12-12-sprint-153-member-privacy-design.md`. Read it in full first; its rules
R1–R4 and acceptance items AC1–AC10 are normative. Each task below names its goal, files, acceptance and red case;
test-level detail is settled against the code in the PR review (sprint-planning Step 5c rule 1).

**Branch/base:** `feature/sprint-153-member-privacy`, cut from `origin/master` `a36684b1` (#354, v11.126.0).

---

## File Map

### New files to create

| File | Responsibility |
|------|---------------|
| `packages/shared/src/privacy/personFields.ts` (name settled in Task 3) | Per-audience field allowlists for in-scope person rows and one projection helper (R4) |
| `services/request-service/src/routes/pathContext.ts` (name settled in Task 7) | Context-keyed path and trust-card routes for request, match, provider offer and provider (R3) |
| `services/social-graph-service/src/routes/internalPaths.ts` (name settled in Task 7), or the moved `paths.ts` and `trustCard.ts` | Internal path, batch and trust-card routes behind `internalAuth` |
| `docs/adr/ADR-111-member-data-disclosure.md` | R1–R4 as a record (P2; number allocated by the maintainer, D6) |
| `docs/gotchas/<slug>.md` and `docs/gotchas/<slug>.json` | The rule, and the `scope` of paths that depend on it |
| `tests/integration/sprint-153-member-privacy.integration.test.ts` | Cross-service acceptance (AC1–AC4, AC7) against real routes and Postgres |
| Workspace `tests/tdd/` files per task | Unit and route tests in each changed workspace |

### Existing files to modify

| File | Change |
|------|--------|
| `services/community-service/src/routes/members.ts`, `src/routes/communities.ts`, `src/utils/memberVisibility.ts` | R1, R2 via the shared allowlist (Task 4) |
| Other `services/community-service/src/routes/*.ts` | Only those Task 2 marks people-level (Task 5) |
| `services/social-graph-service/src/routes/network.ts`, `src/routes/trustGraph.ts`, `src/routes/invitations.ts`, `src/index.ts`, `src/services/relationshipContextService.ts` (its `getVisibleCommunities` source) | `/network` retired; `/trust/graph`, invitation reads and relationship-context community lists per spec item 2 (Task 6) |
| `services/social-graph-service/src/routes/paths.ts`, `src/routes/trustCard.ts`, `src/index.ts` | Path, batch and trust-card routes moved under `/internal`; public mounts removed (Task 7) |
| `services/request-service/src/routes/dibs.ts`, `src/db/dibsDb.ts`, `src/services/feed/basicFeedRanker.ts` | Dibs candidate per spec item 2 and its path call removed (P4); the feed's request read per spec item 2 (Task 6) |
| `services/request-service/src/services/feed/basicFeedRanker.ts`, `src/services/socialGraphContextClient.ts`, `src/db/relationshipContextDb.ts`, `src/db/eligibility.ts` (read only), `src/index.ts` | Ranker through the origin-checked internal client; the context routes' party and read checks; mount them (Task 7) |
| `apps/frontend/src/components/community/tabs/ActiveTab.tsx`, `CommunityHero.tsx`, community page components, `OfferItem.tsx` (delete or move, after a live search), `Feed/RequestCard.tsx`, `pages/providers/[id].tsx`, `TrustCard.tsx`, `CommitmentsTab.tsx`, `src/lib/api.ts`, `src/hooks/useTrustPath.ts`, `src/pages/invite/[code].tsx` | Non-member view; context-keyed path calls; batch client removed if unused; BUG-113 (Task 8) |
| `tests/fixtures/reputation-disclosure-inventory.json`, `tests/regression/reputation-disclosure-gate.test.ts`, `services/registry.json` | In-scope endpoints, allowlist binding, internal classification (Task 9) |
| CI-run tests listed in critical note 9 | Updated in the task that changes the read they cover |
| `tests/docker-compose.test.yml` | `INTERNAL_SECRET` for `request-service-test` and `social-graph-service-test` (Task 7) |
| `docs/adr/ADR-019-*.md`, `ADR-082-*.md`, `ADR-084-*.md`, `ADR-006-*.md`, `ADR-016-*.md`, `ADR-017-*.md`, `docs/adr/README.md` | Amendments and status lines (Task 10) |
| `docs/guides/*`, ADR-034, ADR-071, ADR-077, ADR-098, `docs/DATA_FLOWS.md`, `services/social-graph-service/README.md`, `apps/frontend/CONTEXT.md` (spec docs list, plus Task 10's search), `docs/BUGS.md`, `docs/IDEAS.md` | Docs per the spec (Task 10) |
| `.claude/skills/sprint-planning/SKILL.md` | The PR-opening step names the PR template (Task 10) |
| Service `CONTEXT.md` files, `packages/shared/CONTEXT.md`, `services/registry.json` | Routes, exports, dependencies (Task 11) |
| `apps/landing/src/data/docs/**` | Regenerated JSON for changed pages only |
| `package.json` and workspace versions | Next minor version from `origin/master` at PR time (provisional v11.127.0) |
| `.claude/handoff/CURRENT_HANDOFF.md` | Task state at each checkpoint |

---

## ⚠️ Critical Implementation Notes (read before Task 2)

Copied verbatim from the spec.

1. Claude implements; Codex reviews. The sprint stops at a clean, tested branch and an open PR. No merge or deploy
   without the maintainer's explicit word.
2. Every visibility decision reads the caller's live role and status from `communities.members` through the existing
   `getLiveRole` helpers or an equivalent live query, never the JWT `communities` claim.
3. Fail closed everywhere: a missing role, an unresolved pair, a failed internal call, a timeout or an unknown audience
   gives the narrower answer. The allowlist drops unknown fields; it never passes them through.
4. A denied path or trust card returns exactly the no-path response (P3). No path is computed or read from the path
   cache before the pair is resolved.
5. request-service owns request visibility and resolves every path context. social-graph serves paths only on internal
   routes and does not copy request-service's rules.
6. Internal routes use internal auth only and never accept a user token in place of it. After this sprint no
   server-side caller forwards a user's `Authorization` header to social-graph, and the internal secret goes only to
   the allowlisted internal origins of `socialGraphContextClient.ts`.
7. D4: committed text states rules, the reads to change and acceptance results, never how an unfixed read behaves,
   and existing tests and gates are named without describing what they check today. A new gap is fixed before its BUG entry is written,
   in the same PR.
8. No schema change, migration, dependency change, demo-data operation or live database change. The only configuration
   change is `INTERNAL_SECRET` for two services in `tests/docker-compose.test.yml`.
9. New tests start in the changed workspace's `tests/tdd/` per `tests/claude.md`. CI's `npm test` runs only
   `test:unit` and `test:regression`, and the root `posttest` promotion never runs (`.npmrc` sets
   `ignore-scripts=true`), so each task moves its own new tests to the workspace's `tests/regression/` with `git mv`
   once they pass. Never run `scripts/promote-tdd-tests.js` here: it would also move other sprints' passing `tdd/`
   files. `packages/shared` tests go straight into `src/<area>/__tests__/`, which its `jest` runs. Cross-service tests
   that need Postgres go in root `tests/integration/` named `*.integration.test.ts`, the only integration suite CI
   runs. Each task that changes a read first records a live search for CI-run tests that cover it and updates them in
   the same task. The planning search found these, at least:
   - community-service: `tests/regression/sprint-133-member-email-admin-only.test.ts`;
   - social-graph: `tests/regression/sprint-116-*`, `sprint-118-*`, `sprint-119-*`, `sprint-120-*`, `sprint-145-*`,
     `sprint-147-*`, `sprint-148-*`, the invitation tests and the trust-graph tests (`sprint-65-*`, `sprint-74-*`,
     `sprint-98-*`);
   - request-service: `tests/unit/basicFeedRanker.test.ts`, `dibs-candidate-kind.test.ts`, and regression
     `sprint-51-*`, `sprint-52-*`, `sprint-93-*`, `sprint-112-feed-dibs-privacy.test.ts`, `sprint-116-*` and
     `sprint-132-directed-context.test.ts`;
   - frontend: regression `sprint-134-pr-b-completed-exchange`, `sprint-39-provider-ux`, `sprint-40-admin-connectors`,
     `sprint-85-unified-feed`, `sprint-119-trust-card-community`, `sprint-133-vouch` and `sprint-38-trust-profile`;
   - root: `tests/integration/community-flow.integration.test.ts` and
     `tests/integration/sprint-148-invitation-codes.integration.test.ts`, reviewed in each task that moves or removes a
     social-graph route module the test names (Tasks 6 and 7).
10. Verification commands never pipe a tested command into `head`/`tail` without capturing its exit status.
11. In a cloud session, `npm ci` needs the maintainer's yes first, and `npm test` needs a local `redis-server`.
12. Regenerate landing docs with `cd apps/landing && npm run generate-docs`; commit only the JSON for pages this PR
    changed; restore environment-only churn (`architecture.json`, `build.json`, `adr-022`). Stage ADR pages with
    `git add -f`.
13. The maintainer allocated ADR-111 for P2 (D6); no agent picks another. BUG numbers and the version come from `origin/master`, rechecked
    against open PRs immediately before use and again before merge.
14. Task order follows the sprint-planning skill's table. The plan is tagged `no-deploy`: it stops at opening the PR;
    a later merge follows the `/deploy` skill.

---

## Task 1: Baseline

**Files:** `.claude/handoff/CURRENT_HANDOFF.md`

- [ ] Record the current `origin/master` head and confirm no open PR touches the File Map. Confirm ADR-111 (D6) is
  still free on `origin/master` and in open PRs; if not, ask the maintainer.
- [ ] Install (with the maintainer's yes in a cloud session), start `redis-server`, run the baseline suite once and
  record SHA, command, exit status and failures in the handoff ledger.

```bash
npm test -- --force > /tmp/s153-baseline.log 2>&1; echo "exit=$?"; tail -40 /tmp/s153-baseline.log
```

**Acceptance:** the ledger row names the baseline SHA and its result. **Red case:** none (baseline).

## Task 2: All-service read inventory (R1, R2, AC7)

**Files:** `.claude/handoff/CURRENT_HANDOFF.md` (inventory table)

- [ ] List every HTTP route in every service that returns people-level community data, whatever middleware its mount
  uses (live search of each service's `src/index.ts` mounts and router methods, not a sample), starting from the reads
  spec item 2 names. Record the search commands.
- [ ] Classify each field under R1 and R2; record the verdict and the reason. Put any unclear field to the maintainer
  before Task 5 or Task 6 builds on it.

**Acceptance:** AC7 table complete, with the search commands recorded. **Red case:** a route found later in review that
the table omits is a P1 (Step 5e).

## Task 3: Shared allowlist and projection (TDD, R4)

**Files:** Create the shared module and its tests in `packages/shared/src/<area>/__tests__/`; add the subpath to both
`exports` and `typesVersions` in `packages/shared/package.json` (see
`packages/shared/src/__tests__/exportsTypesVersionsParity.test.ts`).

- [ ] Write the failing tests first: for each audience, projection returns exactly the allowlisted keys; a row with an
  unknown key loses it; an unknown audience gets the narrowest list.
- [ ] Implement an allowlist for every person row type spec item 4 names and every one Task 2 added, and the
  projection helper. A row type found after this task joins the set, with its test, before the task that needs it.

**Acceptance:** AC5. **Red case:** a fixture row with an extra key (for example `user_email` in a member's view of
another member) is dropped.

## Task 4: Member list, community detail and community list (TDD, R1, R2)

**Files:** `services/community-service/src/routes/members.ts`, `src/routes/communities.ts`,
`src/utils/memberVisibility.ts`; tests in `services/community-service/tests/tdd/`; create the root integration test.

- [ ] Write failing tests for AC1 and AC2 over the three reads, creator fields included, with each audience in R4.
- [ ] Create `tests/integration/sprint-153-member-privacy.integration.test.ts` with the AC1 and AC2 cases, failing.
- [ ] Route the three reads through Task 3's projection with the caller's live role. Update the CI-run tests critical
  note 9 lists for these reads, after a recorded search for others.

**Acceptance:** AC1, AC2. **Red cases:** a signed-in non-member reading the member list; an ordinary member's view
of another member's inviter.

## Task 5: Other community-service reads (TDD, R1)

**Files:** only the routes Task 2 marked people-level in community-service; their tests in
`services/community-service/tests/tdd/`.

- [ ] For each, a failing test that a non-member gets no people-level field and a member does; then the fix through
  Task 3's projection. Extend the integration test, failing first, for any read it does not yet cover.

**Acceptance:** every community-service people-level verdict from Task 2 has a test and a fix. **Red case:** each
field read by a signed-in non-member.

## Task 6: People-level reads in social-graph and request-service (TDD, R1, R2, P4, P5)

**Files:** the social-graph and request-service files in the File Map for Task 6; tests in each workspace's
`tests/tdd/`; extend the integration test.

- [ ] Retire `GET /network`: remove the route module, its mount, and its registry and `CONTEXT.md` lines after a live
  search confirms no caller in `apps/` or `services/`.
- [ ] For each other read spec item 2 names outside community-service, and each Task 2 verdict there, a failing test
  for its stated result, then the fix through Task 3's projection where it returns person rows: each
  trust-graph read in R3's *Community graphs are not paths* (`/full` and the relationship-memory reads included; P7 for
  the reads centred on another member),
  relationship-context community lists, the feed's request read, the dibs candidate, the invitation preview (which
  stays open to a caller who is not signed in) and the invitation list. Apply P6 to request content as the
  maintainer settles it.
- [ ] Remove the dibs path call (P4) and record the dibs-path idea in `docs/IDEAS.md`.
- [ ] Update the CI-run tests critical note 9 lists for these reads, after a recorded search for others.

**Acceptance:** AC2 (P5 part), AC4 (dibs part), AC7. **Red case:** for each read, a caller outside the audience its rule
permits, as AC7 lists them (a code holder counting as the invitee for an invitation).

## Task 7: Paths in context (TDD, R3)

**Files:** the request-service and social-graph files in the File Map for Task 7; `tests/docker-compose.test.yml`;
tests in each workspace's `tests/tdd/`; extend the integration test.

- [ ] Write failing tests: each request-service context route returns a path or trust card for its context (C1 both
  offer flows in both directions, directed requests and any status included; C2 for each audience
  `requestReadableSql` admits, a preselected provider included; C3), sends the community scope the
  spec's R3 names, and the no-path response for any other pair (P3); a social-graph error or
  timeout gives the no-path response; no path is computed or cached before the pair resolves; social-graph's internal
  routes reject a call without internal auth, including one with only a user token; the old public paths reach no
  path route; the ranker gets degrees through the internal batch route and sends no user token; with
  `INTERNAL_SECRET` unset or `SOCIAL_GRAPH_API_URL` not an allowlisted origin, the routes give the no-path response
  and no request carries the secret.
- [ ] Implement: move social-graph's path, batch and trust-card routes under `/internal` behind `internalAuth` with the
  viewer id and scope in the body, keeping default router exports; remove their public mounts; add the request-service
  context routes, using the match and provider-offer resolvers' party check without their reachability tier and
  `requestReadableSql` with the request open and unexpired for the request route, and the
  origin-checked client pattern generalized beyond its single path; switch the ranker. Add
  `INTERNAL_SECRET` for the two test services in the test compose. Update the CI-run tests critical note 9 lists for
  these reads, after a recorded search for others.

**Acceptance:** AC3, AC4. **Red cases:** a stranger pair joined only by an invitation chain; social-graph returning an
error.

## Task 8: Frontend (TDD) and BUG-113

**Files:** the frontend files in the File Map; tests in `apps/frontend/tests/tdd/`.

- [ ] Failing tests for AC10 and AC8.
- [ ] Implement; remove `getBatchTrustPaths` and `useBatchTrustPaths` if a live search finds no caller outside tests;
  delete `OfferItem.tsx` or move it to its context route after a live search; update the frontend tests critical
  note 9 lists, after a recorded search for others.

**Acceptance:** AC8, AC10. **Red cases:** as AC8 and AC10 name them.

## Task 9: Disclosure inventory and gate (TDD, AC6)

**Files:** `tests/fixtures/reputation-disclosure-inventory.json`, `tests/regression/reputation-disclosure-gate.test.ts`,
`services/registry.json` (its `reputation_disclosure` classifications).

- [ ] Failing gate test first: every in-scope endpoint carries a new `allowlist` field naming its Task 3 allowlist
  (the existing `class` enum stays as it is); the moved social-graph routes are `internal`; `/network` is gone; the
  gate's sensitive read roots include the people-data roots spec item 5 names.
- [ ] Update the inventory and the registry classifications in the same commit, since the gate reads both. Each
  entry's `contract_test` points at a test already moved to `tests/regression/`.

**Acceptance:** AC6. **Red cases:** a fixture copy with one in-scope entry removed; a registry copy with an
unclassified read added under a people-data root.

## Task 10: Records and docs (task N-3)

**Prerequisite:** ADR-111 (D6) is still free on `origin/master` and in open PRs; if not, ask the maintainer.

**Files:** ADR-111, ADR-019, ADR-082, ADR-006, ADR-016, ADR-017, `docs/adr/README.md`,
every record in the spec's docs list and any Task 10's search adds, `docs/BUGS.md`, `docs/IDEAS.md`,
`docs/gotchas/<slug>.md` and `.json`, `.claude/skills/sprint-planning/SKILL.md`, regenerated landing JSON.

- [ ] Write R1–R4 in the record; amend ADR-019, ADR-082 and ADR-084.
- [ ] ADR-006, 016, 017: re-read evidence at `origin/master`; Implemented with evidence, or Accepted with what is left.
- [ ] Recheck BUG numbers (critical note 13). BUG-117 and BUG-113 fixed; a fixed entry for each read Task 5 or Task 6
  fixed (D4). Gotcha entry scoped to the changed routes and the shared allowlist; check
  `node scripts/gotcha-check.js --for <paths>` names it.
- [ ] Run and record a search of current records (guides, ADRs, `docs/*.md`, service READMEs and `CONTEXT.md`
  files, `claude.md` files) for the routes, callers, rate-limit mounts and visibility this sprint changes, including where a connection path or
  relationship context may show and whose community affiliations it lists; update each
  current one; leave dated records as they are.
- [ ] Guides and IDEAS (stored-notification follow-up included); regenerate landing docs per critical note 12.
- [ ] In the sprint-planning skill, name `.github/pull_request_template.md` in the PR-opening step.

**Acceptance:** AC9; ADR-107 format and readability gates pass; `kg check` prints no status lead for an ADR changed
here. **Red case:** `gotcha-check` on an in-scope path before the entry exists names nothing.

## Task 11: CONTEXT.md, registry, integration test and version (task N-2)

**Files:** `services/community-service/CONTEXT.md`, `services/social-graph-service/CONTEXT.md`,
`services/request-service/CONTEXT.md`, `packages/shared/CONTEXT.md`, `services/registry.json` (routes,
`apis.provides`, dependencies), the root integration test, version files.

- [ ] Record the changed, new and removed routes and the new shared export; confirm the registry dependencies are
  unchanged (request-service already depends on social-graph); run `npm run analyze:services` and
  `npm run feedback:check` and record both results.
- [ ] Run the integration test whole against Postgres.
- [ ] Take the next minor version from the then-current `origin/master` (provisional v11.127.0) and bump to it.

```bash
cd tests && npm run test:integration -- --testPathPatterns sprint-153 > /tmp/s153-int.log 2>&1; echo "exit=$?"; tail -60 /tmp/s153-int.log
```

**Acceptance:** integration test green on the branch, with each case's earlier red run recorded in the ledger by the
task that added it; `analyze:services` and `feedback:check` results recorded. **Red case:** each case's recorded red
run.

## Task 12: SDLC quality gates (task N-1)

- [ ] `/simplify` on the branch diff. **Verify:** findings applied or dismissed with reason in the handoff.
- [ ] `/code-review` on the branch diff. **Verify:** correctness findings resolved.
- [ ] `/security-review` on the branch diff. **Verify:** real findings resolved, dismissals justified.
- [ ] process-reviewer once on the full branch diff. **Verify:** findings recorded.

## Task 13: Final verification (task N)

- [ ] Confirm every new test of this sprint was moved to `tests/regression/` per critical note 9. **Verify:**
  `git diff --name-only origin/master...HEAD | grep '/tests/tdd/'` prints nothing.
- [ ] Type check every changed workspace; `/pre-commit-check` once (`bash scripts/pre-commit-check.sh`); git hooks
  stay on.

```bash
npm test -- --force > /tmp/s153-final.log 2>&1; echo "exit=$?"; tail -40 /tmp/s153-final.log
bash scripts/pre-commit-check.sh > /tmp/s153-pcc.log 2>&1; echo "exit=$?"; tail -40 /tmp/s153-pcc.log
```

## Task 14: Open the PR and reconcile the handoff (in place of task N+1, omitted: `no-deploy`)

- [ ] Recheck the version against `origin/master` and open PRs (critical note 13).
- [ ] Commit the handoff's PR-state record first, then run final verification on that pushed head (Sprint 152 lesson:
  commit the handoff record before final verification).
- [ ] Copy `.github/pull_request_template.md` into the PR body (an API or `gh` PR does not apply it) and fill every
  section: Summary, the `## Validation` table with one row per claim naming the pushed head, Docs updated, Quality
  gates, Security dismissals, Follow-ups and Lane. The `pr-contract` check requires these sections.
- [ ] Open the PR; confirm `pr-contract` passes; subscribe to its activity; stop. Codex's PR review follows Steps 5d
  and 5e.
