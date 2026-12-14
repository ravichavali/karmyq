# Sprint 153 — Member privacy — SHIPPED v11.127.0

**Archived**: 2026-12-14 by Claude, in PR #356 (workflow portability), the first PR after #355. **Outcome**: **Sprint
153 is merged and deployed.** PR #355 was squash-merged as `d1e9ad6f` (v11.127.0) at 2026-12-13 05:57 UTC. Master
CI/CD run [49074191058](https://github.com/ravichavali/karmyq/actions/runs/49074191058) on `d1e9ad6f` completed with
`success`, 14 of 14 jobs, *Deploy to Demo* included (observed 2026-12-14). This header supersedes the pending text in
the snapshot below ("PR #355 open", "third narrow check next", "merge and deploy wait for the maintainer"). The
snapshot was last written before the third narrow check and the merge; PR #355 records how those went.

**Closeout records still owed**, carried into the next handoff: ADR-111 still reads `Accepted` in the ADR and in
`docs/adr/README.md`, and BUG-113 and BUG-117 in `docs/BUGS.md` still read "not yet deployed". The *Carry-forward*
list below still stands, except its Demo health line: the scheduled check has failed daily since 2026-12-11 and
issue #353 names the cause (the guided demo stories are under 14 days from deletion).

The snapshot's original title was:
Sprint 153 — Member privacy: PR #355 open, second narrow-check finding fixed, third narrow check next

**Date**: 2026-12-12
**Outcome so far**: Sprint 152 shipped (#352 `fa225e56`, #354 `a36684b1`, v11.126.0, deployed) and is archived. Scope
decisions D1–D5 and two add-ons approved by the maintainer. Codex round 1 failed revision 1 (6 P1s, 2 P2s) and round 2
failed revision 2 (4 P1s, 1 P2); round 3 failed revision 3 (2 P1s). Revision 4 fixes each finding by class.
**Current state**: Tasks 1–14 are done and PR #355 is open. Codex's PR review round 1 (at `cd6a08e8`) failed with 9
P1s, all fixed at `830691f6`; round 2 (at `830691f6`) failed with 2 P1s, both fixed by class (see *PR review round 2
fixes and Step 5e sweeps*); round 3 (at `24eca293`) failed with 3 P1s, which went to the maintainer under Step 5d, and
he chose to fix all three (see *PR review round 3 fixes*). Codex's narrow check of those fixes (at `209b76dc`) failed
with 2 P1s, which went to the maintainer; he chose to fix both (see *Narrow-check fixes after PR review round 3*).
The second narrow check (at `292f880c`) failed with 1 docs P1, which went to the maintainer; he chose to fix it (see
*Second narrow-check fix*). This record is committed before the fix is verified on the pushed head; that head's
results go in the PR's Validation table. A third Codex narrow check, of that fix only, is next. The maintainer added D7
(2026-12-12, "Add all"): further authorization fixes the Task 2 sweep found, in this PR, each written up only in the
commit that fixes it. Merge and deploy wait for the maintainer.

> The handoff carries **state between sessions**. It is branch-local, so it can reserve nothing; see
> `.claude/handoff/README.md` → *Parallel development rules* for how contended resources are allocated.

---

## Ownership and base

| Field | Value |
|---|---|
| **Branch** | `feature/sprint-153-member-privacy`, cut from `origin/master` `a36684b1` |
| **Base** | `origin/master` `a36684b1` (#354, v11.126.0), fetched 2026-12-12 |
| **Active editor** | Claude (plans and implements), per the maintainer's 2026-12-11 decision, kept for this sprint |
| **Reviewer role** | Codex: planning review passed (Step 5c); adversarial PR review now (Steps 5d, 5e), a third narrow check, of the second narrow-check fix, next. Read-only |
| **Owned paths** | Planning: the spec, the plan, this handoff, the Sprint 152 archive. Execution: the plan's File Map |
| **Shared resources needed** | ADR-111, allocated by the maintainer on 2026-12-12 (D6). The next free BUG number, read from `origin/master` immediately before use. The next minor version, read from `origin/master` at PR time (provisional v11.127.0) and rechecked before merge. Merge slots need the maintainer's authorization |

## Goal and artifacts

Keep people-level community data (member lists, who invited whom, connection paths) for the people who have a reason to
see it, in every service, and make the next leak of this kind a failing test.

- [Design spec](../../../docs/superpowers/specs/2026-12-12-sprint-153-member-privacy-design.md)
- [Implementation plan](../../../docs/superpowers/plans/2026-12-12-sprint-153-member-privacy.md)
- Previous sprint record: [Sprint 152 handoff, archived as shipped](2026-12-12-sprint-152-knowledge-graph-c-SHIPPED-v11.126.0.md)
- Arc: Sprint 152 knowledge graph C (shipped) → **Sprint 153 member privacy (this sprint)** → Sprint 154 ADR-003
  row-level security (proposed, not planned) → site review + tokens → karmyq.org redesign → community skins →
  belonging-graph redesign (`docs/IDEAS.md`).

## Quick Start

1. Read this handoff and [claude.md](../../../claude.md). Confirm live state: `git fetch origin`, open PRs,
   `git log --oneline origin/master -3`, `git status -sb`.
2. Reuse the existing task branch `feature/sprint-153-member-privacy` (pushed); if it is missing, `git fetch origin`
   then `git switch -c feature/sprint-153-member-privacy origin/master`. Never branch off a stale local master:
   unpushed local-master commits leak in via the squash-merge.
3. Open plan: `docs/superpowers/plans/2026-12-12-sprint-153-member-privacy.md`
4. Execution is finished (Tasks 1–14). Work now follows the PR review loop in the sprint-planning skill (Steps 5d,
   5e): check each Codex finding against the code, sweep for siblings, fix in one push, re-run the checks on the new
   head and give the maintainer the next Codex prompt.
5. Checkpoint: after every group of at most 3 tasks, and before starting any long-running suite or subagent review,
   commit and update this handoff's task status (task, state, SHA, evidence) and say what you are waiting on. A
   mid-sprint pickup reads this handoff, never `git log`.

**Next action**: the maintainer sends PR #355 to Codex for a third narrow check, of the second narrow-check fix only, with the prompt given in the thread. A new P1 goes to the maintainer before any fix; otherwise record the notes. Merge and deploy wait for the maintainer's word.

## Blockers and decisions

- **Sprint 152 deployed.** Master CI/CD run
  [48925734572](https://github.com/ravichavali/karmyq/actions/runs/48925734572) on `a36684b1` completed with
  `success`, 14 of 14 jobs, *Deploy to Demo* included.
- **Maintainer decisions, 2026-12-12 (Claude Duet planning thread):**
  - D1 sprint shape: a privacy sprint now; ADR-003 in its own sprint next.
  - D2 a member's inviter: visible to the member themself and the community's live admins.
  - D3 non-members: member names and other people-level data become members-only; community details and norms stay
    open.
  - D4 public repository: the spec and plan describe the design and the rule, not a step-by-step way to use a gap.
  - D5 connection paths: shown on an offer or match, on a request the viewer may read, and on provider pages; no
    person-to-person path outside those contexts.
  - Add-ons: BUG-113 fix; ADR-006, ADR-016 and ADR-017 status lines.
  - Roles: Claude plans and implements; Codex reviews.
- **Plan approval (D6, 2026-12-12 16:07 UTC):** the maintainer approved the plan with P2–P7, allocated ADR-111 for
  "Member data disclosure" (P2), and said of P7: "the idea of trust graphs is to act as trust scaffold". He also
  approved rewriting the branch's planning history into one commit.
- **Approved proposals:** P2 new record ADR-111; P3 denials (403 for the member list; the existing no-path responses
  for paths and trust cards); P4 remove the dibs suggestion's path call; P5 the two parties to an invitation see it, a
  code holder counting as the invitee; P6 a readable request carries its own content; P7 graphs centred on another
  member of the same community follow R1. P1 (steward name open) was withdrawn in revision 2 as against D3. See the
  spec, *Proposals*.
- **Not authorized:** schema, migration or dependency changes; demo-data operations; live database, RLS or role
  changes; merge or deploy without the maintainer's explicit word; `npm ci` in a cloud session without the maintainer's
  yes.

## Critical Implementation Notes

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

## Task and review state

| Item | State | SHA | Evidence |
|---|---|---|---|
| Sprint 152 archive | done | `16a3287` | archive file with shipped header |
| Spec, plan, handoff rev 1 | done | `0bbc0f7` | Step 5b self-audit below |
| Codex planning review round 1 | FAIL, 6 P1s, 2 P2s | `0bbc0f7` | spec, *Planning review* |
| Spec, plan, handoff rev 2 | done | `95d05c2` | round-1 fixes and sweeps below |
| Codex planning review round 2 | FAIL, 4 P1s, 1 P2 | `95d05c2` | spec, *Planning review* |
| Spec, plan, handoff rev 3 | done | `354c024` | round-2 fixes and sweeps below |
| Codex planning review round 3 | FAIL, 2 P1s | `354c024` | spec, *Planning review* |
| Spec, plan, handoff rev 4 | done | `58c7bd0` | round-3 fixes and sweeps below |
| Codex narrow check of the round-3 fixes | PASS, no P1 (one note, recorded) | `58c7bd0` | spec, *Planning review* |
| Maintainer plan approval (P6, P7, ADR number) | approved with P6 and P7; ADR-111 | | D6 in the spec |
| Planning history rewritten into one commit (maintainer, D6) | done | `e88243d` | revision SHAs above no longer resolve on the branch |
| Task 1 baseline | done | `e88243d` (tested) | *Execution ledger* |
| Task 2 inventory | done | `427bd07` | *Read inventory* below |
| Task 3 shared allowlist | done | `427bd07` | *Execution ledger* |
| Task 4 community-service member list, detail, list | done | `427bd07` | *Execution ledger* |
| Task 5 norms, links, fusions, pointer, staff update | done | `379b61f` | *Execution ledger* |
| Task 6 D7: messaging, cleanup jobs, collective joins | done | `0fd3009` | *Execution ledger* |
| Task 6 rest: trust graphs, relationship context, feed, stories, dibs, invitations, `/network` | done | `1472ed1` | *Execution ledger* |
| Task 7 paths and trust cards in context | done | `850b2a2` | *Execution ledger* |
| Task 8 frontend and BUG-113 | done | `4e033ae` | *Execution ledger* |
| Task 9 disclosure inventory and gate | done | `2ff1aa0` | *Execution ledger* |
| Task 10 records and docs (ADR-111, amendments, bugs, gotcha, guides, IDEAS, skill, landing) | done | `d0fa57b` | *Execution ledger* |
| Task 11 integration test (late), CONTEXT notes, registry checks, v11.127.0 | done | `5c4f46e` | *Execution ledger* |
| Task 12 `/simplify` on the branch diff | done | `4b1a1d4` | *Task 12 review findings* below |
| Task 12 `/code-review` (high) on the branch diff | done, 4 findings fixed | `a3efeb5` | *Task 12 review findings* below |
| Task 12 security review on the branch diff | done, no finding at 0.8 or above | `0ca2a85` | *Task 12 review findings* below |
| Task 12 process review (`.claude/agents/process-reviewer.md`) | FAIL at `0ca2a85` (three stale passages, handoff state); fixed; narrow re-check below | `056ef68` | *Task 12 review findings* below |
| Task 13 final verification | done; the pre-commit check first failed (three new service files had no matching test), fixed with unit tests | `056ef68`, `c534a6e` | *Execution ledger* rows 13 |
| Task 14 PR | this record committed first, then push, pre-commit re-run on that head, PR opened | `cd6a08e8` | PR body *Validation* |
| Codex PR review round 1 | FAIL, 9 P1s, 1 note | `cd6a08e8` | spec, *PR review* |
| PR review round 1 fixes | done | `9946efd1` (record), `830691f6` (fixes) | *PR review round 1 fixes and Step 5e sweeps* |
| Codex PR review round 2 | FAIL, 2 P1s | `830691f6` | spec, *PR review* |
| PR review round 2 fixes | done | `442ddb99` (record), `24eca293` (fixes) | *PR review round 2 fixes and Step 5e sweeps* |
| Codex PR review round 3 | FAIL, 3 P1s; the maintainer chose to fix all three | `24eca293` | spec, *PR review* |
| PR review round 3 fixes | done | this commit and the fix commit after it | *PR review round 3 fixes* |
| Codex narrow check of the round 3 fixes | FAIL, 2 P1s; the maintainer chose to fix both | `209b76dc` | *Narrow-check fixes after PR review round 3* |
| Narrow-check fixes | done | this commit and the fix commit after it | *Narrow-check fixes after PR review round 3* |
| Second Codex narrow check, of the two narrow-check fixes | FAIL, 1 P1; the maintainer chose to fix it | `292f880c` | *Second narrow-check fix* |
| Second narrow-check fix | done | this commit and the fix commit after it | *Second narrow-check fix* |
| Third Codex narrow check, of the second narrow-check fix | next | | |

### Task 12 review findings

`/simplify` ran four reviewers (reuse, simplification, efficiency, altitude) on the code diff against `origin/master` (48 files). Fixed, each behaviour-neutral:

| Finding | Fix | Sibling sweep (Step 5e) |
|---|---|---|
| request-service UUID regex copied in four files | `src/utils/uuid.ts` (`UUID_RE`, `isUuid`) used by `liveRole`, `pathContext`, `relationshipContext`, the social-graph client | request-service `src` now has one copy; `routes/inventory.ts` keeps its own validator (returns the value or throws, predates the sprint, out of scope); messaging and social-graph each have one |
| "request's communities where the user is active" written twice (dibs, path context) | `activeRequestCommunitiesSql` in `db/liveRole.ts`, used by both | `hasLiveRoleInRequestCommunities` adds a role filter and stays; regression regexes now accept any alias |
| social-graph internal call (timeout, transport error, `success` check) written three times | one private `callInternal` in `socialGraphContextClient.ts`; `axios.get`/`post` kept so existing mocks hold | no other internal caller in request-service |
| dibs: a variable that is always null, and a hand strip of `trustScore`/`score` the allowlist already drops | one `projectPersonRow('dibs_candidate', …)` call with `trustPath: null` | the dibs allowlist test still fails a leaked `trustScore` |
| trust card `targetUser` built by hand | projected through `trust_path_node` (same `id`, `name`) | no other hand-built person object in `pathContext.ts` |
| `providerPathTarget` rebuilt `toTarget` | uses `toTarget` | all four resolvers use it |
| `NO_PATH`, `NO_TRUST_CARD`, `NOT_PARTICIPANT_MESSAGE` exported with no outside users; a repeated falsy check in `getConversation` | un-exported; check removed | |
| norm detail read the live role after two independent queries; `shapeNorm` one-line wrapper | role read in the same `Promise.all` as approvals; wrapper inlined | the norm list already ran them together |
| fusion detail shaped the proposal after the tallies | shaping joins the tallies' `Promise.all` | |
| `allowedPersonFields` rebuilt the union on every row | cached per type and audience list, frozen | |
| ChatWindow's other-party email subtitle can never show (R4) | subtitle and its CSS removed | regression test still checks no subtitle |

Skipped, with reason:
- Norm `approvals` moved into the member allowlist: non-members would lose the key (shape change); the approval rows already project to nothing for them and the route sends `[]`.
- Messaging parties-of-conversation join as one fragment, and the email decided only by the projection: the three uses sit on differently aliased joins, and the SQL `CASE` plus the projection is deliberate defence in depth (R4).
- A `trust_edges_member_live` view: a schema change (not authorized). A shared fragment for the five hand-written member joins in social-graph is a candidate for a later cleanup.
- Write routes passing a known admin flag to `shapePartyRow`, and `GET /communities/:id` reusing its role for the fusion: low traffic; one decision point read live is safer than a caller-supplied flag.
- cleanup-service `isLivePlatformAdmin` signature: the service has no db module, so the query is injected on purpose.
- social-graph `currentCommunityId` fallback and 401 guards in `paths.ts`/`trustCard.ts`: unreachable in production now, but older router-level tests (Sprints 118, 119) still drive the fallback; removing it means rewriting those tests outside this diff.
- `pathContextRoute` un-export: the frontend regression test imports it.
- `markMessagesAsRead` has no callers: dead before this sprint.
- `ActiveTab` member count source: low confidence, behaviour question.

`/code-review` (effort high) on `origin/master...HEAD`, four findings, all fixed:

| Finding (broken rule) | Fix | Check added (red before, green after) | Sibling sweep (Step 5e) |
|---|---|---|---|
| Internal path, batch and trust-card mounts sat behind the IP-keyed global and `readLight` limiters; every call comes from request-service, so the whole platform shared one bucket and paths would vanish for everyone under load (a rate limit must key on the person it limits) | social-graph mounts all `/internal/` routes before `globalRateLimiter`, `internalAuth` (and `internalViewer`) before `readLight`, so the limiter keys on the viewer; nginx already refuses `/internal/` from the public edge | social-graph `tests/regression/sprint-153-internal-rate-limit.test.ts` | `/internal/relationship-context` had the same order since Sprint 116: moved too (still keyed on the caller, since it has no viewer header); no other service mounts `/internal/` routes |
| The request card's badge lost its community scope (BUG-098-001): the C2 route picked the lowest-id shared community | C2 takes optional `?community_id=`, preferred only among the request's communities the viewer is active in (adds none); malformed is 400; `RequestCard` sends `data.community_id` | request-service `sprint-153-path-context` (two cases), frontend `sprint-153-path-contexts` | match, offer and provider contexts have no surface community in the client; the C1 cards show one pair, so lowest id stays |
| Fusion vote computed an unused shaped proposal (my `/simplify` edit replaced both identical `Promise.all` blocks) | removed from the vote handler | tsc and community tests | the other `/simplify` replacements were checked for a second match: none |
| A non-member saw "Proposed by  · N approvals" | the proposer part renders only when sent; `creator_name` optional in the type | frontend `sprint-153-community-nonmember` norm case | frontend person-name renders (`creator_name`, `invited_by_name`, `inviter_name`, approvers) are guarded or always sent |

Security review on `origin/master...HEAD` at `a3efeb5`. The `/security-review` command refuses to start outside a git working directory (the session starts in the home folder), so the same review ran as a read-only agent on the repo. No finding at confidence 0.8 or above. Checked sound: every context resolver ties the pair to the URL ids and excludes self-pairs; `?community_id=` only reorders the viewer's own active request communities; no-context and upstream failure give the same frozen body; `internalAuth` compares digests in constant time and returns 503 without a secret; internal headers are built from resolver output only; every interpolated SQL fragment takes constants or placeholders; messaging reads, writes and the socket join require match-party status; community roles are read live; cleanup triggers need a live platform admin. Considered and dismissed:
- Intermediate people and invitation-chain names in a context path or trust card: allowed by R2's stated exception (D5, approved in the plan).
- The nginx `/internal/` block is case-sensitive while Express paths are not: the secret still gates every internal route; nginx is out of scope (spec keeps it unchanged); noted for a later hardening sprint.
- No limiter before the secret check: the secret is high-entropy and nginx refuses `/internal/` at the edge.
- Response timing with and without a context: reveals at most whether a request is open and readable, which the viewer can see anyway.
- C1 at any status and C3 for any signed-in viewer: the approved design.
- Messaging `/match/:matchId` 404 versus 403: on master already; match ids are random UUIDs.
- The invitation preview naming the inviter to a code holder: P5, rate-limited.

Process review (the repo's `process-reviewer` instructions, run as a read-only agent once on the full branch at `0ca2a85`, one `kg impact` run over 158 files): coverage and tiers PASS; same-HEAD evidence pending Task 13; FAIL on docs and handoff, fixed in this commit:
- `services/social-graph-service/CONTEXT.md` still showed the feed calling the public `POST /paths/batch` with a `trust_score` back, and a manual-test curl to the retired `/paths/:id` with a user token: both now show the internal route and headers, degrees only. Remaining `/paths` mentions in that file are dated changelog entries.
- `docs/ARCHITECTURE.md` still called BUG-117 a known leak: now fixed in Sprint 153, with the landing `architecture.json` line to match.
- The concept pages and ADRs that `kg impact` reached through realizes links are now named in ledger row *10 search*.
- Handoff title, current state, next action, the process-review row and the SHAs that read "this commit" are updated.

### Self-audit (Step 5b), revision 1

Self-audit at `16a3287` + staged revision 1: 21 findings fixed (6 from the author's own pass, 15 from one
fresh-context reviewer on the session model, each verified against the repo before it was applied). Classes: which
test tiers CI runs; tests that pin the base behaviour; configuration the design needs; claims about current behaviour;
D4 wording; smaller items (proposal count, `exports`/`typesVersions`, gotcha `.json`, inventory fields, the
trust-questions mount, one citation range).

### Round 1 fixes and Step 5e sweeps (revision 2)

Each finding was checked against the code at `a36684b1` before it was fixed; the spec's *Planning review* table has the
verdicts. Step 5e for each: the rule, the search used, what was fixed, the check that will fail if the rule breaks
again, and the gotcha entry. Every check below is built during the sprint by the task named.

| # | Rule | Search | Fixed | Check | Gotcha |
|---|---|---|---|---|---|
| 1 | Decisions bind proposals | each proposal read against D1–D5 | P1 withdrawn; R1 names creator fields; item 1, AC1, AC10 | AC1 test on detail and list (Task 4) | not a later-change trap; none |
| 2 | R1 and R2 hold in every service | one sweep of every service's `src/index.ts` mounts and `src/routes/` for reads joining `auth.users`, `communities.members` or `auth.user_invitations`; then a fresh-context check | five reads named in item 2, then the feed's own read (fresh check); Task 2 lists the rest | AC7 tests per read (Tasks 5–6); the gate's sensitive roots gain the people-data roots, so a new read under them fails until classified (Task 9). A read under a brand-new root cannot be caught statically, since nothing in a route declares that it returns person data; the gotcha entry covers that gap | one entry for R1–R3, scoped to the changed routes and the shared allowlist (Task 10) |
| 3 | D4: committed text states rules and results only | the three files read sentence by sentence for base behaviour and test expectations, twice (author, fresh check) | overview, D5, scope, P4, red cases, note 9, Task 11 | none feasible: wording; recorded here | none |
| 4 | Every changed surface goes through `claude.md`'s docs loop | File Map against `claude.md:87-93` | `packages/shared/CONTEXT.md`, registry, `analyze:services`, `feedback:check` (Task 11); redesign removes the new dependency | `feedback:check` and `analyze:services` results recorded (Task 11) | none |
| 5–6 | Shared resources are allocated, not derived | every mention of an ADR number, BUG number and version | P2, note 13, Tasks 1, 10, 11, 14 | none feasible: the README rule is a human allocation; recorded here | none |
| 7 | A context names every table that records it | C1 against request-service's resolvers | C1 both offer flows; then C1 as a party check without the reachability tier (fresh check) | AC3 cases for both flows, both directions, directed requests (Task 7) | covered by the entry in row 2 |
| 8 | Config claims name file, service and key | every compose mention | item 3 and note 8 name one key in one file for two services | test compose used by the integration suite (Task 11) | none |

The fresh-context check before round 2 also found: request content in wider scopes needed a rule (now P6); the
logged-out invitation preview needed a rule (now in P5 and item 2); the community-list citation covered one branch;
`OfferItem.tsx` has no importer; four frontend tests mock the path API; no AC covered the frontend callers (now
AC10). Revision 1's design had social-graph call request-service, the reverse of the existing dependency; revision 2
follows the relationship-context pattern, which dropped one new route, one new client and one environment variable.

### Round 2 fixes and Step 5e sweeps (revision 3)

Each finding was checked against the code at `95d05c2` (base `a36684b1`) before it was fixed.

| # | Rule | Search | Fixed | Check | Gotcha |
|---|---|---|---|---|---|
| 1 | Who may read a request is `requestReadableSql`, everywhere | every reference to reading a request, readable requests or request-service's rule in the three files | C2, ranker clause, feed read, item 3, P6, Task 7, AC3 | AC3 cases per audience the predicate admits (Task 7) | the R1–R3 entry names the predicate (Task 10) |
| 2 | Every person row in an in-scope read is projected | every list of row types in the three files; `routes/norms.ts` and the other reads item 2 names | item 4 derives the set from Task 2 and names norm, request-card and dibs rows; deferral replaced; Task 3; AC5 | AC5 per row type (Task 3); gate binds each endpoint to an allowlist (Task 9) | covered by the R1–R3 entry |
| 3 | Every current record that states a changed route, caller, limiter or visibility changes in the same PR | `git grep` over tracked `*.md` for the path, trust-card, batch and `/network` routes, relationship-context visibility and affiliations (ADR-084 added before round 3), `useTrustPath`, inviter and member-visibility wording, and guide text on paths and inviters; dated records excluded | spec docs list (social-graph README, ADR-034, 071, 077, 098, `DATA_FLOWS.md`, frontend and shared `CONTEXT.md`, seven more guides); Task 10 reruns and records the search | none feasible: no gate can tell a stale sentence; Task 10's recorded search stands in | the R1–R3 entry lists the records |
| 4 | A PR body follows `.github/pull_request_template.md` | the sprint-planning skill, the handoff README and the plan for PR-opening steps | Task 14; the skill gains the template step (Task 10) | `pr-contract` CI already fails a PR without the sections | none: the CI check already catches it |
| 5 | Existing tests and gates are named without describing what they check today | the three files for "checks", "asserts", "expects", "mocks" | note 9, Task 3, Task 9; note 7 now names gates | none feasible: wording | none |
| 6 | Every current record of the context-bound rule changes with it | every ADR for path, trust-card, relationship-context, affiliation, `/network` and neighborhood wording | ADR-084 added to item 6, P2, AC9, docs list, File Map, Task 10; Task 10's search names the terms | none feasible: wording | the R1–R3 entry lists ADR-084 |
| 7 | A task that moves or removes a module updates every CI-run test that names it | every test file naming `TrustCard`, `routes/network`, `routes/paths` or `routes/trustCard` | note 9 (Tasks 6 and 7; three frontend trust-card tests) | CI's integration and frontend regression suites fail on a stale mock or render | none |
| 8 | Every read that takes a target person is placed under R1 or R3 | social-graph and request-service routes with a person id parameter or `center` | R3 bullet and P7; item 2; item 4 rows | AC7 red case for each route item 2 names (Task 6) | covered by the R1–R3 entry |

Rows 6–8 came from a fresh-context check of revision 3, for P1s only, before round 3.

### Round 3 fixes and Step 5e sweeps (revision 4)

Each finding was checked against the code at `354c024` before it was fixed. The maintainer chose a narrow Codex check
of these fixes in place of a round 4.

| # | Rule | Search | Fixed | Check | Gotcha |
|---|---|---|---|---|---|
| 1 | Every social-graph read that returns people is placed under R1 or R3 | every `router.get` in `services/social-graph-service/src/routes/` and every `app.get` in its `src/index.ts` (the invitation preview at `:62`, placed by P5 and item 2) | R3 *Community graphs are not paths* lists `trustGraph.ts:197,211,246,303,397,422`; item 2; item 4; P7 narrowed; Task 6; AC7 | AC7 red case for each trust-graph read (Task 6); the gate's people-data roots include the trust graph (Task 9) | covered by the R1–R3 entry |
| 2 | A red case is stated by the audience its rule permits | every red case and acceptance item in the three files | AC7; Task 6 | the AC7 red cases (Task 6) | none: wording |

### PR review round 1 fixes and Step 5e sweeps

Codex round 1 (PR #355 at `cd6a08e8`, pasted 2026-12-12 20:32 UTC): FAIL, 9 P1s and 1 note. Each finding was checked
against the code at `cd6a08e8` before it was fixed; all nine held. The spec's *PR review* section has the finding list.

| # | Rule | Search | Fixed | Check | Gotcha |
|---|---|---|---|---|---|
| 1 | Code scanning is green before review | the PR's checks | closed before the paste; *Code Scanning Gate (ADR-060)* re-ran green on `cd6a08e8` at 20:29 UTC | the gate on each push | none |
| 2 | Every person row in R4's boundary goes out through a shared allowlist at its producer, nested rows included | every handler in the people-data roots, plus the request, community, messaging and social-graph helpers that build person rows (`grep -rn "requester_name\|creator_name\|inviter\|invitee\|sender\|helper" services/*/src`) | own community list (`community`), curated feed in every view (`curated_request`, `request_card`, `community_story`), feed decisions, pulse and activity helpers, open asks, offered and suggested ask previews (`responder_ask`), conversation and message rows and their senders, nested invitation parties, invitation stats (`inviter_stats`) | service regression tests assert exact keys and no email; the sprint-112 legacy curated test fails with the old destructure | existing allowlist gotcha |
| 3 | The gate proves each inventoried read is bound to the projection it names | every in-scope inventory entry; every GET in each bound file; methodless registry strings | `tests/regression/helpers/person-binding.ts` follows each entry's handler chain to `projectPersonRow(s)` with its allowlist (nested types through `PERSON_NESTED_TYPES`); every GET in a bound file is inventoried or listed in `people_read_exemptions` with a reason; roots add norms, links, fusion detail, own communities, curated, pulse, open asks, offered asks and conversations; the name-anywhere and empty-allowlist checks are gone | seven red cases in the gate (projection removed, wrong audience, helper unreached, wrong allowlist handed down, unbound allowlist, new unexempted GET, methodless registry read) | none: the gate itself |
| 4 | Every route that opens a match's conversation makes both parties participants | `getOrCreateConversation` and every caller; socket join | an existing conversation gets a missing party added (no write when both are there); a new one is inserted with both parties in one statement | `sprint-153-conversation-parties` | none |
| 5 | Authority that a role grants needs live active membership in that role | norm archive, config changes and copies, every `creator_id`/`created_by` comparison in community-service routes | norm archive (admin or proposer) and founder config checks use live role | `sprint-153-community-reads` (former proposer and former founder refused) | none |
| 6 | A path context accepts exactly what its page lets the viewer open | C1–C3 resolvers against their detail routes | C3 matches the provider detail query (no `is_active` filter); `DATA_FLOWS.md` names the target as the profile owner | `pathContextDb` unit and `sprint-153-path-context` | none |
| 7 | An ADR amendment states the middleware order and key the code mounts | every ADR and CONTEXT passage on the path, trust-card and relationship-context limiters | ADR-098 amendment and plain section; page and baseline regenerated | landing ADR format gate, ADR byte baseline | none: wording |
| 8 | A guide describes only screens that exist | both trust guides, searched for badge, tier, karma and click wording | `understanding-trust.md`, `trust-connections-guide.md`; pages regenerated | none feasible: no gate can tell a promised screen | none |
| 9 | The handoff's state, Quick Start and next action match the branch | every passage that names a next step | title, current state, reviewer row, Quick Start item 4, next action, task table | process review on each handoff commit | none |

Note (pre-existing race, two conversations for one match): a follow-up in `docs/IDEAS.md`; it needs a unique key, a
migration this sprint does not take.

Review gates on the fixes (Step 5b), before commit:

- `/simplify`: the community-helper rows were projected twice, so they now go through the allowlist once, at the
  pulse producer; the norm archive reads the shared `getLiveRole`; the participant audiences use `audiencesFor`; the
  gate merges its two binding checks, caches source reads and keeps its helpers private. Not taken: per-item nested
  audiences, a runtime sentinel check in place of source binding, and merging the request row types (each a larger
  redesign than this round); a shared `ref` row type (the two names say what each row is).
- `/code-review` (high), six findings: the gate counted a helper or projection named only in a comment (fixed:
  comments are blanked and a hop must be called or handed on; red case added); a registry path with no leading slash
  was skipped (fixed, red case); the match chat wrote on every read (fixed: it writes only when a party is missing);
  `packages/shared/CONTEXT.md` lacked the new export (fixed). Not changed: the two-conversation race (pre-existing,
  recorded); and C3 now accepting an inactive provider profile, which the reviewer would rather close by limiting the
  profile page too. Round 1 finding 6 asked that C3 match the page, and limiting the page changes a read outside this
  PR, so it is a question for the maintainer and Codex in round 2.
- Security review of the fix diff: no finding at 0.8 or above; it rates the C3 inactive-profile point as a policy
  question, not a bypass, since the profile page already shows that profile by id.

R4 boundary decided here and recorded in the spec's *Explicitly out of scope*: request browse and detail, match, offer
and provider reads, governance, activities, splits, stats and export keep their existing checks; each such read in a
bound file is in the gate's exemption list with its reason, and the rest is a follow-up in `docs/IDEAS.md`.


### PR review round 2 fixes and Step 5e sweeps

Codex round 2 (PR #355 at `830691f6`, pasted 2026-12-12 22:17 UTC): FAIL, 2 P1s. Codex said the round 1 fixes held and
that C3 accepting a switched-off provider profile is not a P1 (follow-up: change the profile page and C3 together).
Both findings held against the code.

| # | Rule | Search | Fixed | Check | Gotcha |
|---|---|---|---|---|---|
| 1 | The gate proves each read's response, not only a projection call | all 38 bound inventory entries, every branch of the curated feed (legacy, home, community) and dibs (neighbor, provider); the two loop-registered files | an `R4 response` service test per read and per `response_cases` item calls the real route over rows with extra columns and checks the body with `responseOutsideAllowlists` for a named viewer (audiences, and `self` fields only on the viewer's own row); the eight context routes are compared with `PATH_CONTEXT_ROUTES` at runtime; member reads also run as a plain member; the `conversation` allowlist names its participants (nested, id and name) | gate: title per read and case, a call per file, comments ignored, loop routes derived; helper: a titled test with no check fails, a check in another read's test throws; red cases: raw row returned with the projection call kept (community, trust memory, path context, curated legacy, messaging), another participant's email, admin fields shown to a member | people-data gotcha: *Proving what a read sends* |
| 2 | A guide names only the places a path really shows | every guide and concept page (`badge`, `path`, `trust score`, `tier`, `wherever`, `dibs`); the dibs prompt UI | `understanding-trust.md`, `trust-connections-guide.md`, `trust-paths.md`, `dashboard-home.md`, `dibs-request.md`, `provider-dibs-guide.md` (three passages), `community-and-provider-two-facets.md` (table row); pages regenerated | `sprint-153-trust-guide-claims` reads by sentence, with the original wordings as red cases | people-data gotcha: *Describing where people data shows* |

Review gates on the fixes (Step 5b), before commit:

- `/simplify` (four reviewers): the checker reuses `allowedPersonFields`; the title prefix and `routeOfTitle` live in
  the helper; the gate reuses `escape` from `person-binding.ts` and checks titles with plain string matches; the docs
  check reads tracked files only; messaging's two route tests share `tests/helpers/routerRequest.ts`; a peer-row
  factory; a redundant length check removed. Not taken: one shared assertion wrapper across nine files, and deriving
  the relationship-context envelope from its zod schema (its strict parse is already tested).
- `/code-review` (high), eight findings, all fixed: the checker accepted another person's `self`-only field and any
  audience's field (now viewer- and owner-aware); `provider-dibs-guide.md` still claimed a trust tier; the docs check
  missed wrapped and differently worded claims (now by sentence, original wordings as red cases; it found one more
  page); a titled test with no check passed; commented-out titles counted; two non-empty guards could pass on empty
  data; a stale comment on the `conversation` allowlist; a prototype key slipped past the unknown-type check.
  Remaining limit, recorded: the check is not positional, so a field one listed row type permits passes in any object.
- Security review (by hand: the review command needs the repository as the session's start folder): the only runtime
  change is the `conversation` allowlist, used only by `projectConversation`, which replaces participants with the
  caller-aware projection; elsewhere it projects at `member` (id, name). No finding.
### PR review round 3 fixes

Codex round 3 (PR #355 at `24eca293`, pasted 2026-12-12 23:46 UTC): FAIL, 3 P1s. All three held against the code and
went to the maintainer under Step 5d; he chose to fix all three (2026-12-12, "Fix all three").

| # | Rule | Search | Fixed | Check | Gotcha |
|---|---|---|---|---|---|
| 1 | A response test covers every people-data output its read builds | every `R4 response` test in the nine contract files, run with empty lists treated as failures | curated home seeds a decision of each kind (match to finish, match to rate, dib, provider offer) and both responder-ask lists, with extra columns, and asserts each; relationship context seeds a shared-network person; trust memory seeds a fading and a nearly forgotten peer; curated legacy seeds the caller's skill | `responseOutsideAllowlists` fails on any empty array unless the test names it in `allowEmpty`; red case: decisions and both ask lists returned unprojected with the row spread fail the home test | people-data gotcha: *Making the proof cover every output* |
| 2 | Every required response test runs its check | the nine contract files for skip, focus and todo forms (none) | the gate fails a contract test using `.skip`, `.only`, `.todo`, `.failing`, `xit`, `xtest`, `xdescribe`, `fit` or `fdescribe`; at the end of a contract file the helper fails when a response test the inventory requires of that file did not run its check (runs narrowed by `-t` exempt) | gate red cases for four forms; run red cases: one skipped curated case, the skipped R4 block in messaging, and the whole messaging file skipped each fail | same |
| 3 | A guide says what each screen shows, and never reads a missing badge as no connection | every guide and concept page for `badge` with match or offer, and for missing-badge claims; the frontend: `RequestCard`, provider page (badge), `RelationshipContextPanel` on request page, offer form, `MyRequestsTab` match and `CommitmentsTab` provider offer, `TrustCard` on a Commitments match; `useTrustPath` returns null on error | `understanding-trust.md`, `trust-connections-guide.md`, `trust-paths.md`; pages regenerated | `sprint-153-trust-guide-claims` fails a badge on a match or offer and a missing badge read as no connection; both guides must name the Trust Card, the panel and the can't-be-loaded case; red cases use the old wordings | people-data gotcha: *Describing where people data shows* |

Review gates on the fixes (Step 5b), before commit:

- `/code-review` (high), nine findings, all fixed: a `-t` run across several files failed every contract file (the
  run check now reads the name pattern from Jest's runner state, so it holds in every worker); the landing pages were
  not yet regenerated; the guides said the panel appears only when a path is found (the fix said it always renders in
  context and says when it can't load, which the narrow check found wrong; see below) and that every match shows it (only a proposed match on the requester's open request and a
  pending provider offer do); `allowEmpty` excused any list with the same key (now full paths); the gotcha omitted
  `xtest` and did not say nullable people objects are asserted by hand; the narrowing check matched properties and the
  word "fit" (now anchored to Jest's globals, with a red case); the docs checks missed "without a badge", "missing
  badge", "offer" and "matched" (widened, with red cases). Not taken: a drift check for the committed landing pages,
  since the deploy build regenerates them (`sprint-149-build-regenerates-docs`).
- `/simplify` (four reviewers): the helper reuses `ROOT` from `workspaces.ts` and the shared `RESPONSE_OPAQUE_KEYS`
  (now exported; the empty-list walk skips opaque keys and leaves); the gate's file-level checks run once per file;
  the memory test overrides only its peers; the curated fixture builds its decision row once. Not taken: a Jest
  reporter that reads results across services in place of the source and run checks (needs per-service config and
  CI wiring; the source check covers a wholly skipped file, which runs no hooks); one structured "which screen shows
  what" table in place of the sentence checks (a larger docs change); a shared `readWith` helper across the gate's
  existing red cases; folding the empty-list check into the shared walker (runtime package change).
- Security review (by hand): the only non-test change is exporting `RESPONSE_OPAQUE_KEYS`, a constant already used
  by the shared checker; no runtime behavior changes. No finding.

### Narrow-check fixes after PR review round 3

Codex narrow check (PR #355 at `209b76dc`, pasted 2026-12-13 03:03 UTC): FAIL, 2 P1s. Both held against the code and
went to the maintainer under Step 5d; he chose to fix both (2026-12-13, "Fix both"). Notes: the curated home vacuity
finding and the badge and Trust Card wording were confirmed closed.

| # | Rule | Search | Fixed | Check | Gotcha |
|---|---|---|---|---|---|
| 1 | A proof check fails closed: without an input it needs to decide, it throws | every early return and `?? ''` fallback in `r4-response.ts` and the gate (the gate's fallbacks already fail: a missing file reads as "checks no response") | the end-of-file run check throws when Jest gives no test file path (only a run Jest confirms as narrowed by `-t` is exempt) and when the path resolves outside the repo (both sides resolved natively through symlinks); the per-test check throws when Jest gives no test name; both checks are exported functions | gate red cases: no path, a narrowed run with no path, a path outside the repo, a file missing one owed title, no test name, a response test that checked nothing | people-data gotcha: *Making the proof cover every output* |
| 2 | A guide says each screen's mount condition, not "always" | every guide and concept page for the panel with "always" or a request's page; the frontend: `requests/[id].tsx` mounts the panel only for `viewer_relation === 'can_offer'`, and the panel renders nothing on 204, 403 and 404 | `understanding-trust.md`, `trust-connections-guide.md`, `trust-paths.md`, the people-data gotcha; pages regenerated | `sprint-153-trust-guide-claims` fails a panel clause that says it always shows or puts it on a request's page without saying whose; both guides must say the requester's own page has no panel, that it shows nothing with no connection, and the no-longer-open case; a test pins the two frontend lines the guides describe; red cases: the four old sentences and six rewordings | people-data gotcha: *Describing where people data shows* |

Review gates on the fixes (Step 5b), before commit:

- `/code-review` (high), seven findings, all fixed: the panel check missed "your own request's page" and other
  determiners (added, with red cases); its exemptions matched anywhere in the sentence (now tied to the request
  phrase, with clauses split at semicolons); a bare "panel" counted on any page (now only on a page that names the
  trust panel) and "whenever", "in all those places" were missed; the per-test no-name throw had no red case (now an
  exported function with red cases); the trust-connections paragraph's list left out the request page; two pages left
  out the no-longer-open case; the outside-repo test used a prefix match and compared unresolved paths.
- `/simplify` (four reviewers): native realpath as elsewhere in the repo; both checks take the set of checked tests;
  the outside-repo test is one comparison; the run check's red case names the owed titles as literals; the sentence
  scanner passes the page text, so the panel check reads like its siblings; the new patterns use a character class
  for apostrophes; the red-case expectation reads from its fixtures; a test pins the frontend lines the guides
  describe. Not taken: replacing the panel sentence check with only positive statements (they would not catch a false
  claim on another page); one rule "a file loading the helper must owe a response test" (the gate imports the helper
  for its pure functions and owes none); a shared inside-the-repo helper in `workspaces.ts` (four existing copies, none
  exported, outside this diff); a Jest reporter in place of the in-worker run check (as in round 3); the efficiency
  nits (a few milliseconds).
- Security review (by hand): only test helpers, tests and docs change; no runtime code. No finding.

Correction from the second narrow check: rule 2's "shows nothing with no connection" was wrong; see the next section.

### Second narrow-check fix

Codex second narrow check (PR #355 at `292f880c`, pasted 2026-12-13 04:36 UTC): FAIL, 1 P1. It held against the code
and went to the maintainer under Step 5d; he chose to fix it (2026-12-13, "Fix it"). Notes: the missing-Jest-input
finding and the own-request page wording were confirmed closed.

| # | Rule | Search | Fixed | Check | Gotcha |
|---|---|---|---|---|---|
| 1 | A guide tells "no path found" (the panel shows the no-path summary) apart from "no context" (the panel shows nothing) | every guide, concept page and gotcha sentence about the panel being hidden; the code: the request-service no-context branches (viewer's own request, directed request, a match or offer whose helper or provider no longer reaches the request, checked against current membership), the hook's status mapping (only 5xx or no status shows the unavailable note; 403, 404 and other 4xx show nothing) and the service's no-path summary | `understanding-trust.md`, `trust-connections-guide.md`, `trust-paths.md`, the people-data gotcha; pages regenerated | `sprint-153-trust-guide-claims` fails a panel clause (split at semicolons and ", but/and/or") that says the panel is hidden for lack of a connection or shows only when one is found; both guides must say the panel says so when no path is found and name the no-context cases; the source pin covers the no-path summary, the summary render, the count of no-context returns and the hook's mapping; red cases: the three old sentences and five rewordings | people-data gotcha: *Describing where people data shows* |

Review gates on the fix (Step 5b), before commit:

- `/code-review` (high), nine findings: fixed the guides' "older matches" (the cause is current reach, not age), a
  positive "appears only when found" wording the check missed, the gotcha's silence on other 4xx, "no connection
  found" where the panel can still name shared connections (now "no path"), clause-level exemption and badge skip,
  the source pin for the no-context cases and the hook mapping, a broken list in the gotcha, and the spec row (below).
  Left as is: the guides' "when it can't be loaded, it says so" (true for the failures a reader meets: server errors
  and network failures; the gotcha names the 4xx exception).
- `/simplify` (four reviewers): one `namesPanel` helper for both panel checks, a named clause splitter, shorter
  hidden and not-connected patterns, and one count of no-context returns in place of per-branch pins. Not taken:
  dropping the sentence check for positive pins alone (it would not catch a false claim on another page, the class
  this finding is); pointing to the services' behavioural tests in place of source pins (the pins tie the guides to
  the code they describe); one page holding the list (each guide is read on its own); a shared not-connected pattern
  with the badge check (it would widen that check); the efficiency nit (milliseconds).
- Security review (by hand): only tests and docs change; no runtime code. No finding.

## Read inventory (Task 2, AC7)

Searched at `e88243d`, every service, whatever middleware its mount uses:

- `grep -rnE "(router|app)\.(get|post|put|patch|delete)\(" services/*/src --include=*.ts` (routes per service:
  auth 34, cleanup 9, community 67, messaging 8, notification 11, reputation 30, request 95, social-graph 23;
  geocoding and simulation serve none of their own) and each service's `src/index.ts` mounts.
- `grep -rnE "invited_by|creator_id|created_by|proposed_by|accepted_by|approved_by|user_email|u\.email|u\.name" services/*/src`
  for person fields in responses, then a read of each handler that returns one.
- Socket handlers: `grep -rn "socket.on(" services/*/src`.

| Service | Read | Verdict | Result after the fix (rule) |
|---|---|---|---|
| community | `GET /communities/:communityId/members` | fixed (Task 4) | 403 to a non-member; rows by live audience (R1, R2, R4) |
| community | `GET /communities/:id` | fixed (Task 4) | community fields and count for anyone; creator fields and member rows for members; own row only for an applicant; fusion proposal's people fields to admins of either party (R1, R4, D7) |
| community | `GET /communities` (default, geography, its fallback, interests) | fixed (Task 4) | creator fields only on communities the caller belongs to (R1, R4) |
| community | `GET /communities/my/communities` | ok | the caller's own active communities |
| community | norm list and norm detail | fixed (Task 5) | proposer and approvers for members (R1, R4) |
| community | community links list and the link writes' responses | fixed (Task 5) | the approving admins' ids to admins of either party (R4, D7) |
| community | fusion proposal detail and the proposal writes' responses | fixed (Task 5) | proposer and accepter ids to admins of either party (R4, D7) |
| community | `POST /communities` when it matches a private community | fixed (Task 5) | the pointer carries the community's public fields at the caller's standing, never its creator (R1, R4) |
| community | staff `PUT /communities/:communityId/members/:userId` response | fixed (Task 5) | the updated row at the caller's audience: a moderator gets no inviter or email (R2, R4) |
| community | member export, stats | ok | live admin only |
| community | activities, governance state, split detail | ok | live members only |
| community | config, public configs, settings, trust questions | ok | no person rows |
| social-graph | `GET /network` | removed (Task 6) | route, mount, registry and `CONTEXT.md` entry gone; no caller in `apps/` or `services/` |
| social-graph | trust-graph reads (`trustGraph.ts`, `trustEdgeDb.ts`) | fixed (Task 6) | R1 and P7: the community aggregate, the neighbourhood walk and the relationship-memory and fading reads keep only people who are active members of the edge's community; nodes, links and memory peers go out through the shared allowlists. The ego graph and `/full` already filtered to active members (ok, unchanged) |
| social-graph | invitation preview and list | fixed (Task 6) | the queries already met R2 with P5 (code holder as invitee; the list reads only the caller's own invitations); responses now go through the shared allowlists, so a column added later stays hidden |
| social-graph | paths, batch, trust card | moved (Task 7) | social-graph serves them only under `/internal` behind internal auth, with the viewer and scope sent by request-service; the public mounts are gone. request-service serves them on the context routes (R3: match and provider-offer parties, the requester of a readable open request, provider profile owners) through the trust-path and trust-card allowlists, and the no-path response otherwise (P3). The feed ranker uses the internal batch route and forwards no user token |
| social-graph | relationship context community lists | fixed (Task 6) | only communities the viewer is active in (R1); no viewer gives empty lists |
| request | `GET /requests/feed` | fixed (Task 6) | readable requests only (`requestReadableSql`), open and unexpired, from communities the caller is an active member of; each card through the request-card allowlist (P6) |
| request | curated community stories | fixed (Task 6) | a first-time helper is named only while an active member of the community |
| request | `GET /requests/:id/dibs-candidate`, `POST /requests/:id/dibs` | fixed (Task 6) | candidates and the nominee check use only the request's communities the requester is active in; no path call, `trustPath` always null (R1, P4); the candidate goes out through the dibs-candidate allowlist; the GET error response no longer carries the internal message |
| request | collectives provider listing, provider profile | ok | provider pages are public by design (C3) |
| request | collective join | fixed (Task 6, D7) | joining yourself is always as a member; only a collective admin adding another provider names a role, `member` or `admin` |
| messaging | conversation list, detail, messages, send, create, socket join | fixed (Task 6, D7) | only the two parties of the conversation's match (its request's requester and the responder), read from the match; participants list carries the parties only, with email on the caller's own entry; create takes the parties from the match, never the body |
| cleanup | manual job routes | fixed (Task 6, D7) | live platform admin only (ADR-105); a community admin role grants nothing |
| auth | `GET /users/:userId` | ok | no community data |
| reputation | reads | ok | aggregates, or the caller's own |
| notification | reads | ok | the caller's own |
| simulation | demo session | ok | synthetic personas |

Withheld until fixed: further items the sweep found, added by the maintainer as D7 ("Add all", 2026-12-12). Each is
written into this table in the commit that fixes it (Tasks 5 and 6), because the repository is public.

## Carry-forward

- From Sprint 152: the next sprint's first commit refreshes the handoff (done by this branch's archive commit).
  One scheduled *Demo health* run on `fa225e56` failed (2026-12-11 23:42 UTC) and was not investigated; Task 1 checks
  whether the next scheduled run on master passed.
- From Sprint 151 (deferred by design): `describes:` sidecars for the hand-written landing pages (D9); MCP serving;
  the ADR-032 amendment; dynamic event publications in cleanup-service and request-service; the agent-framework audit
  (`docs/IDEAS.md`, 2026-12-09).
- From #350: 255 advisory warnings by design, including ADR-032's header/index mismatch, a missing ADR-026 relation
  and one endpoint identity conflict (`GET /requests/:id`). The pre-push hook's report-only TDD tier showed four red
  workspaces on the Sprint 150 branch; their status on master is unchecked.
- Carried, not re-verified: CodeQL alert #680 at `tests/regression/sprint-149-deploy-rollback-point.test.ts:63`; after
  every merge read `gh api 'repos/ravichavali/karmyq/code-scanning/alerts?state=open&ref=refs/heads/master'`. Human
  visual checks owed from Sprint 149 PR A. 37 known dead doc links in
  `apps/landing/tests/regression/fixtures/sprint-149-known-dead-doc-links.json`. Open low bug BUG-112 (BUG-113 is in
  this sprint). Community-skins note: `ThemeContext.tsx` applies colour tokens without a contrast check.
  `tests/integration/social-graph.test.ts` does not match the integration suite's `*.integration.test.ts` pattern, so
  CI never runs it. Left as is this sprint; retire or rename it later.
  The Sprint 151 archive's relative links are one level too shallow (the 152 archive was fixed); fix when that file is
  next touched.
- From Task 7: `infrastructure/nginx/nginx.conf` still has shortcut locations for the retired public path, network and
  trust-card routes; they now reach a 404 from the service. Left untouched this sprint (no infrastructure change);
  remove them later. The internal routes take the viewer and scope as headers after internal auth rather than in a
  body as the plan wording says; ADR-111 records this (Task 10).

## Verification references

- 2026-12-12: `origin/master` = `a36684b1`; open PRs: none; highest ADR on master ADR-110; ADR-111 allocated by the maintainer later that day (D6)
  for this sprint.
- Planning commits (before Task 1) run no tests: documentation only. Execution evidence goes in the *Execution ledger*.

## Execution ledger

| Task | SHA | Command | Result |
|---|---|---|---|
| 1 baseline | `e88243d` | `npm ci`; `npm run hooks:install`; `npm test -- --force` (node 22.23.5 in the cloud session; engines asks >=24, warning only) | `npm ci` exit 0. Test run exit 1: 26 of 27 turbo tasks passed; the one failure, `tests/regression/sprint-149-deploy-rollback-point.test.ts`, compares the real working tree before and after its run, and the tree changed because Task 3 files were being written during the run. Re-run alone on a quiet tree: exit 0, 13 passed. The test run also rewrote `apps/landing/src/data/docs/build.json`; restored. |
| 1 checks | | `gh api repos/ravichavali/karmyq/pulls?state=open`; `ls docs/adr` on `origin/master` | no open PRs; ADR-111 free (highest ADR-110) |
| 3 red | | `cd packages/shared && npx jest src/privacy` | exit 1: module missing |
| 3 green | | `cd packages/shared && npm run build && npx jest` | exit 0: 18 suites, 401 tests |
| 4 red | | `cd services/community-service && npx jest tests/tdd/sprint-153-member-privacy.test.ts` | exit 1: 11 failed, 1 passed |
| 4 green | | `npx jest tests/regression tests/unit tests/regression/sprint-153-member-privacy.test.ts`; `npx tsc --noEmit -p .` | exit 0: 594 passed; tsc exit 0. `sprint-133-member-email-admin-only` updated: a non-member now gets 403 on the list and no other rows on the detail |
| 5 red | | `cd services/community-service && npx jest tests/tdd/sprint-153-community-reads.test.ts` against the Task 4 sources (`git stash push -- services/community-service/src`) | exit 1: 6 failed, 2 passed |
| 5 green | `379b61f` | same file, then `git mv` to `tests/regression/`; `npx jest tests/regression tests/unit`; `npx tsc --noEmit -p .` | exit 0: 602 passed; tsc exit 0. `sprint-145-duplicate-create` fake pool gained the live-role read the pointer now makes |
| 6 D7 red | | new tests against the previous sources (`git stash push -- <service>/src`): messaging `sprint-153-conversation-parties`, cleanup `sprint-153-platform-admin-jobs`, request `sprint-153-collective-self-join` | exit 1: messaging 6 failed, 2 passed (the passing participant-row case passes on old code only through its mock); cleanup 2 failed (source checks; the new helper stayed on disk); collectives 2 failed, 3 passed |
| 6 D7 green | | each service `npx jest tests/regression tests/unit`; `npx tsc --noEmit -p .` | exit 0: messaging 14, cleanup 66 (7 skipped), request 882 (1 skipped); tsc exit 0 in all three. The directed-audience gate (`sprint-132-directed-audience-gate`) flagged the four messaging party queries that join `help_requests` for the requester id only; reviewed allowlist entries replace the two stale `routes/messages.ts` entries. First push stopped at the pre-push gate: the messaging test used an undeclared test package (rewritten to a local server and `fetch`) and the dotenv line pin moved one line in cleanup `index.ts` (pin updated); root regression then 70 suites, 1811 passed |
| 6 rest red | | new tests against the previous sources (each changed source restored from `HEAD` in turn): social-graph `sprint-153-graph-membership`, `sprint-153-invitation-parties`; request `sprint-153-request-reads` | graph membership: 8 failed, 1 passed. Invitations: both pass on old code (the queries already met R2 and P5; the change adds the allowlist projection, recorded as a guard, not a fix). Request reads: feed, stories and the three dibs-candidate cases and the `POST /dibs` case failed for the expected reason; the feed-card allowlist case passes on old code (the mapping already named its fields; it now guards new columns) |
| 6 rest green | | `packages/shared`: `npx jest src/privacy`, `npm run build`. Each service: `npx jest tests/unit tests/regression`; `npx tsc --noEmit -p .`. `tests`: `npm run test:regression` | exit 0: shared 100 in the privacy suite; request 888 (1 skipped); social-graph 370 (3 todo); root regression 70 suites, 1811 passed; tsc exit 0. Updated older tests: `sprint-52-trust-path` (the two path cases become one P4 case: no call, `trustPath` null), `sprint-116-relationship-context-db` (passes the viewer), `sprint-148-invitation-codes` integration (drops the retired `/network` mock). Critical note 9 tests all pass. Postgres is not running here, so DB-backed `tests/tdd` suites were not run |
| 7 red | | new tests: social-graph `sprint-153-internal-paths`, request `sprint-153-path-context` | social-graph 11 failed for the expected reasons (public routes still served, internal routes missing); request: suite failed to load (context routes and client missing) |
| 7 green | | `packages/shared`: `npx jest src/privacy`, `npm run build`. Each service: `npx jest tests/unit tests/regression`; `npx tsc --noEmit -p .`. `tests`: `npm run test:regression` | exit 0: shared 106 in the privacy suite; request 906 (1 skipped); social-graph 393 (3 todo); root regression 70 suites, 1829 passed; tsc exit 0. Recorded search for CI-run tests naming the moved routes (`git grep` over unit, regression and integration tests and shared `__tests__`): `tests/integration/social-graph.test.ts` (updated to the internal routes; not run, needs Docker, and outside CI's pattern), the disclosure gate (inventory and registry classifications moved, `/network` removed, the eight context routes added under a new `person_fields_allowlist` sentinel). Updated older tests: `basicFeedRanker` unit (UUID ids; internal batch call, no user token), `sprint-91-feed-router` (no authorization argument), `sprint-131-dotenv-quiet` (request-service dotenv line). Directed-surface allowlist gained the two party-check queries |
| 8 red | | `cd apps/frontend && npx jest tests/tdd/sprint-153` (new: `sprint-153-path-contexts`, `sprint-153-community-nonmember`, `sprint-153-bug-113-invite`) | exit 1: 13 failed, 2 passed (the unconfirmed-membership sign-in link and the hero's steward guard already held; kept as guards) |
| 8 green | | `cd apps/frontend && npx jest tests/unit tests/regression`; `npx tsc --noEmit -p .`; `tests`: `npm run test:regression` | exit 0: frontend 79 suites (76 before plus the three moved), 836 passed; tsc exit 0; root regression 70 suites, 1829 passed. Live searches: `OfferItem` had no importer, so it is deleted; `useBatchTrustPaths` and `getBatchTrustPaths` had no caller outside tests, so both are gone. Recorded search for CI-run tests naming `TrustCard`, `useTrustPath` or the removed wrappers: `sprint-38-trust-profile`, `sprint-119-trust-card-community`, `sprint-133-vouch` updated (the card reads its match context through request-service); `sprint-39`, `sprint-40`, `sprint-85`, `sprint-134` mock the card or hook and pass unchanged. The report-only `tests/tdd/sprint-98-trust-path-context` tested the removed social-graph wrapper and its community header, which request-service now chooses (R3), so it is deleted |
| 9 red | | `cd tests && npx jest regression/reputation-disclosure-gate` with the new people-data describe and the old inventory and registry; social-graph `npx jest tests/tdd/sprint-153-relationship-context-allowlist`; messaging `npx jest tests/tdd/sprint-153-participant-allowlist` | gate exit 1: 10 failed, 169 passed (no allowlist bindings; `GET /communities`, `GET /invitations/validate/:code` and `GET /requests/feed` registered under people-data roots without entries; the red-case helpers saw the same gaps). Relationship-context allowlist: 1 failed (a column added to the identity read reached the response). Participant allowlist: 2 failed (another participant's email and an extra column reached the caller). Both allowlists were defined in Task 3 but not yet applied |
| 9 green | | gate as above; messaging and social-graph `npx jest tests/unit tests/regression`; `npx tsc --noEmit -p .` in both; `tests`: `npm run test:regression` | exit 0: gate 243 passed; messaging 16; social-graph 394 (3 todo); tsc exit 0; root regression 70 suites, 1904 passed. Every non-internal inventory entry under a people-data root (member list, community detail and list, trust graph and neighbourhood, relationship memory and fading, relationship context, invitations, the context path and trust-card routes, the feed, the dibs candidate; 25 entries) names its shared allowlist; the gate checks each name exists and appears in the projecting service's source (`projected_by` for request-service's relayed relationship context). An empty allowlist (`/invitations/stats`) must ship a sample with no person keys. Every GET registered under a people-data root must be in the inventory; writes are not checked. New entries: community member list, detail and list, invitation preview, feed; registry `apis.provides` gained the member list and detail, which were missing. The `person_fields_allowlist` sentinel now covers every people-data read. Red cases in the gate: a fixture copy with the member list removed, a copy with the feed's allowlist removed, a registry copy with an unclassified member read added, and a write that must not be flagged |
| 10 records | | `node scripts/readability-check.js` on the 11 changed or new ADRs; `npm run -s kg -- check` (clone unshallowed with `git fetch --unshallow` so status leads compute); `node scripts/gotcha-check.js --for packages/shared/src/privacy/personFields.ts services/request-service/src/routes/pathContext.ts` before and after the new entry | readability: no findings; plain words 242 to 300 words each; kg: 0 ADR status leads (ADR-006, 016, 017 cleared by their partial-Implemented statuses), no PUBLIC_OUTPUT_STALE after regeneration; gotcha-check named only the dotenv entry before, and the new people-data entry after |
| 10 search | | `git grep` outside dated records for `/paths`, `/network`, `/trust-card`, inviter and member-list visibility, plus the spec's guide list | updated: ADR-034, 071, 077, 098 (path routes, the feed's caller, limiter mounts), ADR-019, 082, 084, `docs/DATA_FLOWS.md` (trust path flow), `docs/ARCHITECTURE.md` (open reads), `services/social-graph-service/README.md`, `community-admin-guide.md`, `understanding-trust.md`, `understanding-karma-guide.md`. Searched for visibility, path, inviter and dibs wording, no change needed: the other nine guides in the spec list, ADR-009, 012, 022, 031, 041, 050, 053, 054, 064, 068, 072, 081, 085, 103. Left as is: `infrastructure/nginx/nginx.conf` dead `/api/paths`, `/api/trust-card`, `/api/network` shortcuts (spec item 3 keeps nginx unchanged; follow-up in IDEAS), dated records (`docs/bugs/sprint-98-trust-truth-audit.md`, `docs/archive/`). `CONTEXT.md` files and `packages/shared/CONTEXT.md` mount list are Task 11. Added in Task 12 from the branch-wide `kg impact` run: concept pages `community-and-provider-two-facets` and `community-identity` and ADR-013, 028, 058, 062, 065, 075, 089, 097, 106 were read and need no change |
| 10 green | | `tests`: `npx jest regression/sprint-149-adr-plain-display regression/sprint-151-adr-nav regression/sprint-152-adr-record regression/sprint-152-realizes regression/sprint-150-kg regression/sprint-127-gotcha`; `npm run test:regression` | ADR gates exit 0: 392 passed after three expected updates (the menu gains ADR-111 last in Trust & Reputation; `adr-json-baseline.json` hashes for the 10 amended pages, listed in `amendedBySprint153`; the Sprint 152 bug-record test accepts BUG-117 as fixed in Sprint 153). Root regression: 70 suites, 1903 of 1904 passed; the one failure, `sprint-139-prepush-tdd-report` ("Missing script" not in the stub's output), passed 8 of 8 on an immediate solo rerun; it spawns npm under load and is unrelated to this commit's files |
| 10 push | | first push of `62c67724` and `5072c6b3`: the pre-push hook ran `apps/landing` tests | exit 1: `sprint-149-adr-format-gate` counts rendered words, and ADR-019 and ADR-077 had 302 (the local word split counted 299 and 300). Both trimmed; pages and their two baseline hashes regenerated; `cd apps/landing && npx jest`: 11 suites, 284 passed; root ADR gates 231 passed. Lesson for the sweep: after an ADR edit, run the landing ADR format gate, not a local word count |
| 11 integration red | | new root `tests/integration/sprint-153-member-privacy.integration.test.ts` (AC1, AC2, AC3, AC4), run against the three services from `origin/master` `a36684b1` (a detached worktree), each started locally with `tsx` against a scratch Postgres 16 (`init.sql`) and Redis; no Docker in the cloud session | exit 1: 22 failed, 6 passed. The six that pass on master keep behaviour that was already right: a member's list, a member's detail, a member's own inviter, an admin's view of inviters, the preview naming the inviter to a code holder, and the invitation list keeping to its parties |
| 11 integration green | | same file against the branch's services | exit 0: 28 passed. **Late:** the plan put this file in Tasks 4–7; it was missed there and written here. The red run above stands in for each task's own red run |
| 11 integration whole | | `cd tests && npx jest --config jest.integration.config.js` against a local stack of the six services the CI compose starts (auth, community, request, reputation, notification, social-graph) | first run: 8 suites failed to run because root Jest could not resolve `@karmyq/shared/privacy/person-fields` (the subpath differs from its file; CI would have failed the same way on the PR), and `community-flow` still expected a non-member to read the member list. Both fixed; on a fresh database: 36 of 37 suites, 832 of 833 tests passed. The one failure, `sprint-133-pr-q-per-consumer-queues`, calls `docker inspect`, which this session lacks. A rerun on a reused database also failed `sprint-126-standing-backfill` on leftover rows; it passed on the fresh database |
| 11 sweep | | broken rule: a change to who may read something updates every CI-run test that expects the old audience, and root Jest resolves every shared export. Searched `tests/integration/*.integration.test.ts` for member-list, creator, inviter, email, path and trust-card assertions, and every Jest config for shared subpath mappers | `community-flow` updated (a non-member now gets 403 and no rows); `jest.config.js` and `jest.integration.config.js` map `privacy/person-fields`, and the integration config maps `schemas/reputation-disclosure` (no importer yet, same gap). New gate `tests/regression/sprint-153-shared-export-mapping.test.ts`: red without the mapper entries, green with them. The people-data gotcha gains both lessons. `tests/integration/social-graph.test.ts` is outside CI's pattern (recorded in Task 7) |
| 11 notes | | `CONTEXT.md` for community, social-graph, request, messaging, cleanup, shared (exports table and the limiter mount list) and frontend; registry dependency diff against `a36684b1`; `npm run analyze:services`; `npm run feedback:check` | notes updated; dependencies unchanged in all 10 services; analyze exit 0, no cycles, one existing drift (`jsonwebtoken` ^9.0.0 in simulation-service); feedback exit 0, no overdue reviews. `apps/frontend/.claude/API_CHANGES.md` does not exist, so nothing to update |
| 11 version | | `git fetch origin master`; open PRs | `origin/master` still `a36684b1` (11.126.0), no open PRs: 11.127.0 in `package.json` and the lock's two root entries |
| 12 simplify | `4b1a1d4` | service `jest tests/unit tests/regression` and `tsc --noEmit` in request, community, messaging, social-graph, shared (`src/privacy`), frontend (`tests/regression/sprint-153`); services restarted; `tests`: `jest --config jest.integration.config.js` sprint-153 and community-flow; `npm run test:regression`; `npm run -s kg -- check` | request 906 passed (1 skipped), community 602, messaging 16, social-graph 394, shared privacy 106, frontend 16, tsc clean; integration 41/41; root regression 1906 of 1907: `sprint-139-prepush-tdd-report` fails only inside the full run (its stub repo's npm output comes back empty) and passes alone (8/8), unrelated to these files; kg exit 0 |
| 12 code review | `a3efeb5` | request, community, social-graph, frontend `jest tests/unit tests/regression` (frontend `tests/regression`) and `tsc --noEmit`; services restarted; sprint-153 and community-flow integration | request 908 passed (1 skipped), community 602, social-graph 397 (3 todo), frontend 774; tsc clean; integration 41/41 |
| 12 landing docs | `0ca2a85` and `056ef68` | `cd apps/landing && npm run generate-docs` | `api.json` and six service pages pick up the Sprint 153 CONTEXT endpoint text (`0ca2a85`); this commit adds the social-graph page and the one `architecture.json` line for BUG-117. Commit stamps in `build.json` and the environment-built dependency graph in `architecture.json` were left as committed |
| 13 tdd grep | `056ef68` | `git diff --name-only --diff-filter=d origin/master...HEAD \| grep '/tests/tdd/'` | prints nothing. Without the filter it prints one deletion, `apps/frontend/tests/tdd/sprint-98-trust-path-context.test.tsx`, removed on purpose in Task 8 (its wrapper is gone; BUG-098-001 is covered by the new sprint-153 tests) |
| 13 typecheck | `056ef68` | `npx tsc --noEmit` in shared, community, request, social-graph, messaging, cleanup, reputation, frontend and landing (node 22.23.5) | exit 0 in all nine |
| 13 full suite | `056ef68` | `npm test -- --force > /tmp/s153-final.log` | exit 0: 27 of 27 turbo tasks, 0 cached; root tests 261 s. Turbo `--force` does not clear Jest's own cache. The run rewrote the landing `build.json` stamps and the `architecture.json` dependency graph; both restored. Limitation: the integration suite runs only on the PR's CI; local integration evidence is rows 11 and 12 |
| 13 pre-commit | `056ef68` | `bash scripts/pre-commit-check.sh > /tmp/s153-pcc.log` | exit 1: no matching test file or importing test for three new sources, `community-service/src/utils/partyDisclosure.ts`, `request-service/src/db/pathContextDb.ts`, `social-graph-service/src/middleware/internalViewer.ts` (each was tested only through its callers) |
| 13 pre-commit fix | `c534a6e` | new unit tests `partyDisclosure.test.ts` (8), `pathContextDb.test.ts` (10), `internalViewer.test.ts` (5); each run alone, then once with its guard removed; then the pre-commit check | each passes; with the admin check loosened, `partyDisclosure` fails 1; with the requester-is-not-viewer guard removed, `pathContextDb` fails 1. Pre-commit exit 0, tree clean afterwards |
| 13 sweep | `c534a6e` | broken rule: every new file under `services/*/src` has a test named for it or a test that imports it. The gate checks all new service sources at once, so its pass at `c534a6e` covers every sibling; `packages/shared` is outside the gate, and its one new file, `privacy/personFields.ts`, has `__tests__/personFields.test.ts`; `apps/frontend/src` adds no new file | no other gap. Lesson for the next sprint: run the pre-commit check at the end of each task that adds a service file, not only in Task 13 |
| 14 version | | `git fetch origin master`; open PRs | `origin/master` still `a36684b1`, no open PRs: 11.127.0 stands |
