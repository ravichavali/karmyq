# Sprint 148 — Invitation codes and admission recovery — SHIPPED v11.121.0

**Recorded**: 2026-12-03 by Claude at the maintainer's request. **Outcome**: shipped.
This post-merge record supersedes all pending/open status text in the historical snapshot below.

## Post-merge evidence (observed 2026-12-03)

- **Merge.** [PR #345](https://github.com/ravichavali/karmyq/pull/345) squash-merged at **2026-12-03T17:31:53Z** as
  `89f3595d6897bf45206c975666dd9e9397106834`. Claude ran
  `gh pr merge 345 --squash --admin --match-head-commit b2980efb006952428e7ed4398aa8d58c8e107d0e` on the maintainer's
  explicit authorization. `--admin` overrode only the required approving review. On head `b2980efb`, every
  required check was green ([CI/CD 47156697562](https://github.com/ravichavali/karmyq/actions/runs/47156697562), 14 jobs) and
  `refs/pull/345/head` had 0 open alerts. Root `package.json:3` is **11.121.0**. The merged PR's Validation
  ledger carries the implementation and test evidence.
- **Deploy recovery.** [CI/CD run 47163456584](https://github.com/ravichavali/karmyq/actions/runs/47163456584)
  attempt 1 ran 8 jobs. The Code Scanning Gate failed on new alert #678, so Build Docker Images and Deploy to Demo
  were skipped. The maintainer dismissed #678 and reran the failed jobs. Attempt **2** concluded **success** with
  **14/14 jobs**, including Deploy to Demo (job 144477158906).
- **CodeQL #678.** [Alert #678](https://github.com/ravichavali/karmyq/security/code-scanning/678), `js/request-forgery`
  (critical) at `apps/frontend/src/pages/login.tsx:34` (`api.post('/auth/login', formData)`), raised on master only.
  PR #345 did not change that line. It moved from line 23 to 34 when `getLoginReturnPath` was added above it, and as
  line 23 it was alert #284, dismissed as a false positive on 2026-05-31. `ravichavali` dismissed #678 as
  **false positive**. This is the line-shift re-raise that Quick Start item 5 below budgeted for.
- **Migration.** The deploy log reports `[APPLYING] 20261202-invitation-code-hardening.sql` → `applied successfully`
  and "Applied 1 migration(s)". The DO block's post-creation catalog guards run in the same transaction, so success
  means they held. No separate live catalog read was taken after the migration.
- **Rebuild and health.** `karmyq-frontend` and `karmyq-social-graph-service` images were built on the host from
  `89f3595d`. The deploy's health step logged all nine services healthy.
- **Live probe (external, 2026-12-03 18:24Z).** `GET /api/invitations/validate/KARMYQ-PROBE-2026-ZZZZ` returned 400
  `INVITATION_UNAVAILABLE` with the Sprint 148 message. A wrong-password `POST /api/auth/login` returned 401
  `UNAUTHORIZED`. Neither is an authenticated generation or acceptance smoke test.
- **Security state after the merge.** 0 open critical/high CodeQL alerts on master; 0 open Dependabot alerts.
  The maintainer dismissed every PR alert: #660–#664 as false positive, #665–#677 as used in tests.
- **Records.** `docs/BUGS.md`: BUG-111 is deployed in v11.121.0. BUG-112 and BUG-113 stay open. BUG-114 was
  logged from this deploy's log. Social-graph `CONTEXT.md` status words were updated from "unreleased".
- **Next master merge.** The maintainer then merged docs PR #346 as `d800110c`. That deploy is recorded in the
  current handoff, not here.

## Remaining candidates

- **BUG-112** (open, triaged low on 2026-12-03 after this record): RLS and policies are missing on live for
  the three migration-009 tables. Demo services connect as a superuser, so nothing changes today; see `docs/BUGS.md`.
- **BUG-113** (open, low): the member-state "Sign in again" link still returns to the invitation.
- **BUG-114** (open): CI deploys cannot roll back code; the rollback point is always the new commit.
- Deferred minor: a repeated same-name/year UUID uniqueness smoke sample.
- Accepted residuals: preview stays a validity oracle; legacy four-character codes keep their guessing risk;
  shared request logs contain preview codes; quotas are per process; refresh coordination is same-tab only.

## Pre-merge snapshot — Sprint 148 execution (historical, superseded by the shipped record above)

**Date**: 2026-12-03
**Current review state:** PR #345 is open; the maintainer allocated **v11.121.0** on 2026-12-03.
The member-state sign-in gap is **deferred → BUG-113 (low severity)**, with no application-code fix
in this PR. Catalog evidence is met; BUG-112 remains a separate reported RLS mismatch. Codex only
commits/pushes this version-and-records checkpoint. Claude must verify the new head's checks and
zero open alerts on `refs/pull/345/head` before the conditionally authorized admin merge below.
**Status**: Sprint 147 shipped **v11.120.0** via PR #344 (`d00212f8`); its post-merge records are on this
branch to ride with the Sprint 148 invitation-code PR. Checkpoint `25cbf41e` was reviewed read-only
and approved by Claude (maintainer report, 2026-12-02). Claude reviewed planning checkpoint `e5417116`
read-only and found it not ready to execute; Claude's re-review approved revised `7ec7ebed` to execute.
The maintainer approved the frontend expansion and catalog/owner policy on 2026-12-02. Four small
clarifications were committed as `22375077`. Task 1's five workspace TDD files now demonstrate expected
RED against the unchanged product code (`8d58a2a3`). Task 2 migration `f923e3ba` passed SQL/rollback/
rehearsal proof and Actions regeneration; artifact commit is `08c2f27b`. Task 3 is implemented/verified
and its route tests are promoted (`97b5b536`). Task 4 quotas are implemented/verified and promoted;
Tasks 1–7 are verified. Fresh whole-branch review found four important frontend recovery defects;
all four have failing-first regressions and fixes committed as `922ec89e`. This is the final publication
checkpoint: committing it is gated by the repository pre-commit check, and publication requires the
normal clean-HEAD pre-push suite plus process review. The product PR's Validation ledger records
the actual final SHA/results; local evidence is not hosted CI or merge readiness.
**PR lookup:** `gh pr view agent/codex/next-product` (one product PR, base master).

## Ownership and base

| Field | Value |
|---|---|
| **Branch** | `agent/codex/next-product`, cut from fetched `origin/master` `d00212f81b2d8d326754b06ea645d00d9f608da4` on 2026-12-02 |
| **Active editor** | Codex, authorized to execute the approved/clarified plan; one editor at a time |
| **Reviewer role** | Claude approved planning checkpoint `7ec7ebed` read-only; implementation receives the required final branch review |
| **Owned paths** | Spec/plan/handoff plus the approved plan's service/frontend/test/docs paths, including expanded client/session/login work; existing Sprint 147 checkpoint remains bundled |
| **Shared resources needed** | v11.121.0 allocated by maintainer on 2026-12-03. Claude has the conditional admin-merge instruction below; no Codex merge, dependency/ADR allocation or demo-data operation is authorized |

## Quick Start

1. Read [claude.md](../../../claude.md) and this handoff. Run `git status -sb`, `git fetch origin`,
   `git log --oneline origin/master -3`, and `gh pr list`. Use separate checked commands in PowerShell.
2. Reuse **`agent/codex/next-product`**. Confirm a clean tree before changing editor. Do not reuse the merged
   Sprint 147 branch. If master advances, update with a merge commit, never rebase or force-push.
3. **Codex execution:** open the approved/clarified
   [spec](../../../docs/superpowers/specs/2026-12-02-sprint-148-invitation-codes-design.md),
   [plan](../../../docs/superpowers/plans/2026-12-02-sprint-148-invitation-codes.md), this handoff and the source
   citations. Invoke `superpowers:executing-plans`; Tasks 1–8 implementation/review are complete;
   If the product PR exists, Claude reviews it read-only in the next chat; if absent, Codex finishes
   Task9 publication gates. The isolated DB proof is complete and its resources are removed;
   no live database was read or changed by Codex. The supplied catalog snapshot below now meets
   the catalog-evidence condition; do not repeat the live check without maintainer authorization.
4. Bundle checkpoint `25cbf41e` into the Sprint 148 PR. Describe the bundle in Summary and include #659's maintainer
   dismissal in **Security dismissals**; do not open a standalone docs PR or push master for these records.
5. For product changes touching `apps/frontend/src/lib/api.ts` or `apps/frontend/src/pages/login.tsx`, budget the post-merge alert check even if PR
   checks pass. Re-read open master alerts after the merge, confirm the analysis SHA, and verify the pipeline's
   conclusion, complete job count and Deploy to Demo after any maintainer dismissal/rerun.

**Next action**: Claude reviews PR #345's new version commit and complete hosted checks, and confirms
`refs/pull/345/head` has **0 open alerts**. The maintainer then authorizes Claude's exact command
`gh pr merge 345 --squash --admin` under those conditions. Codex must not merge. No separate manual
deployment/data operation is granted by this checkpoint; follow the canonical post-merge CI/deploy checks.
Checkpoint after at most three tasks and before a long suite/review; update task/status/SHA/evidence
here, commit, and state what is pending. No disposable-host DB work without separate authorization.

## Execution progress

| Task | State / evidence |
|---|---|
| Clarification checkpoint | `22375077`, docs-only; link/note/whitespace and live-allowlist message checks passed; normal commit hook passed |
| Task 1 | Expected-red checkpoint `8d58a2a3`: five workspace `tests/tdd/` files. Cold service: 34 failed / 8 passed (42); frontend: 43 failed / 2 passed (45). Assertions only, no suite/import/compile errors; no tests promoted |
| Task 2 | Complete: migration `f923e3ba`; SQL RED 16 failed/3 passed then final cold **20/20 GREEN**. Real runner one→zero, legacy rows/stats and failed-DDL ledger rollback proven. Actual CI replay rejected E_DDL/E_CHECK_COUNT and accepted canonical zero-drift. ACL review finding RED→GREEN. Actions artifact evidence below |
| Task 3 | Complete: trim-only boundaries, grouped outward errors with precise internal diagnostics, active community/inviter preview. Focused cold 113/113 GREEN; full service unit 12/12 and regression 349 passed/3 pre-existing todo across31 suites. Service tsc exit0. Sprint148 code tests explicitly promoted to regression; admission transaction unchanged |
| Task 4 | Complete: separate pre-auth IP30/user10 quotas per15min; 10/10 cold HTTP/auth/real-store cases GREEN and promoted. Full service unit12/regression359 passed, 3 existing todo across32 regression suites; tsc exit0 |
| Task 5 | Complete: shared-flight refresh, session-generation request binding, explicit account choice/recovery, safe login return/log cleanup. Focused cold94/94 GREEN; frontend tsc exit0; installed Chrome verified actual valid/unsafe hard redirects, no auto-consumption and account-switch reload. Three tests explicitly promoted to regression |
| Task 6 | Complete `0a39d11d`: joining guide, arrival onboarding and generated landing docs. Explicit generation and static build exit0 |
| Task 7 | Complete `72d64373`: cold **156/156** root DB across S14593/S14739/S14824, exit0; docs drift41/41. Real JWT/SQL/triggers plus local HTTP fixture routes (queue delivery stubbed); unrelated S148 index routers stubbed for pre-existing root strict-null diagnostics. No live DB/compose event-delivery/RLS-isolation claim |
| Task 8 | Fresh whole-branch code/security review complete on72d64373: no critical, four Important confirmed RED→GREEN in one fix pass; full suite belongs to Task9. Focused107/107, expanded invitation/refresh53/53 coldGREEN. Simplify: no further cleanup identified. One deferred minor: repeated same-name/year uniqueness smoke sample |
| Task 9 | Publication gate: repository pre-commit check before this record commits, normal clean-HEAD pre-push and one process review before PR. Actual SHA/commands/cache/limits go in the PR Validation ledger. No merge/deploy/version authorization |

TDD evidence at source `22375077` plus these new test files: direct `npx jest --runTestsByPath ...
--runInBand --no-cache --json` for the two service and three frontend files. Both exit 1 as expected.
Detailed logs/JSON are in this plan's ignored `.superpowers/sdd/2026-12-02-sprint-148-invitation-codes/`
workspace; the tracked tests preserve the reproducers. This is not a passing product suite or CI claim.

Task 2 local command from `tests/`: `npx jest --config jest.integration.config.js --runTestsByPath
integration/sprint-148-invitation-codes.integration.test.ts --runInBand --no-cache --json`, exit 0,
20/20 on the current migration/test bytes before this checkpoint commit. Reviewer: **"Verify the
recreated function’s effective ACL before completing the block."** CONFIRMED by ALTER DEFAULT
PRIVILEGES case that unexpectedly succeeded before the fix; post-CREATE owner/ACL guard now rejects
and restores the snapshot. No same-HEAD full-suite or hosted-CI result is claimed.

Isolated environment: container `karmyq-s148-codex-test`, labels task=sprint148/owner=codex, tmpfs data,
loopback host port 5548; DB `karmyq_s148_test`, role `karmyq_s148`. Local SSH tunnel is port 5549
(tool session 51985 in this session). Only this isolated DB was changed; live demo catalog/data untouched.
Rehearsal copies/logs are under host `/tmp/karmyq-s148-codex/`; its test scripts drive the actual deploy/CI
runners and do not replace repository scripts. Cleanup this owned test environment when finished.

Task 2 hosted evidence: normal pre-push on `f923e3ba` passed required unit+regression and pushed to
`origin/agent/codex/next-product`; nonblocking TDD reported failures in root/request/community/social-
graph/frontend workspaces (including our expected RED). [Regeneration run 47036400106](https://github.com/ravichavali/karmyq/actions/runs/47036400106)
on **f923e3ba7a88537373dbf85b5be38fa5b04a08d9** completed **success**: deterministic generation,
fresh boot, exact ledger and zero-drift replay succeeded. Manual dispatch skipped independent byte
comparison, as designed; eventual PR gate still owes that proof. The branch init blob matched fetched
base `d640dd5b273ba45a7a6550041b9d57beb5f44eba` before dispatch. Downloaded artifact was byte-copied
to init.sql; raw git blob hash is **3121e11a21047db6c50b852a41172504b75f2adc**. Only generator, CHECK
and migration-ledger row changed. Local artifact is in the ignored plan workspace. No PR/merge/deploy.

Task 3 evidence ran on `08c2f27b` plus this checkpoint's exact service/test changes before commit:
direct cold promoted route/admission files 113/113; `npm test` from social-graph unit12/regression349,
3 existing todo; `npx tsc --noEmit` exit0. Logs api-green.json/log, service-task3-suite.log and
service-types.log in the ignored plan workspace. Renamed-test reference search found only historical
plan TDD creation commands and the now-resolved regression documentation pointer. This is workspace
proof, not full-monorepo/hosted-CI or real-lock-interleaving proof.

Task 4 proof: cold direct quota file (now regression), 10/10 exit0; complete social-graph `npm test`
unit12/regression359 and 3 existing todo, `npx tsc --noEmit` exit0, on `97b5b536` plus this checkpoint's
exact code/tests. Actual stores/auth/index wiring tested, including successful/failed/anonymous attempts,
IPv6 grouping, expiry, env controls, independent keys, excluded generation/history and existing preview
quota. Logs quotas-green.json/log and service-task4-suite.log. Only historical plan creation commands
still name the old TDD path; no test imported it. No full-repo/hosted-CI claim for this checkpoint.

Task 1 rulings: the task explicitly requires RED, so its checkpoint is complete with expected assertion
failures rather than the execution skill's usual GREEN completion marker. New helper imports are avoided
until they exist; refresh/return-validator cases assert the missing entry point, then exercise real
behavior once implemented. Expose `getLoginReturnPath(value: unknown): string` from the existing login
page for direct validator tests; no new module. Actual login navigation wiring remains Task 5 work.

**Additional maintainer authorization (2026-12-02):** "Authorize isolated throwaway DB work" for a
dedicated throwaway PostgreSQL container/database on the demo host, solely for Sprint 148 failing-first
DB tests, migration/rollback rehearsal and root integration. Live application databases remain untouched.
This does not authorize reading the live demo catalog as an agent, migration of demo data, merge or deploy.

## Delegated choices — 2026-12-02

The maintainer instructed Codex to reuse this branch, record its choices, write the spec and plan, and
commit for Claude's read-only review. These are Codex's selected policies under that delegation, pending
checkpoint review; they are not claims of separate maintainer answers to the earlier questions.

- **Name:** retain ASCII alphanumeric stripping; use `MEMBER` if the result is empty (including NULL).
- **Suffix / compatibility:** generate 32 uppercase hex characters with
  `upper(replace(gen_random_uuid()::text, '-', ''))`. A new additive migration allows the existing four-character
  alphanumeric suffix OR the new 32-character hex suffix. Preserve every issued code; legacy guessing risk remains.
- **Disclosure:** keep inviter/community preview on usable codes. Group missing, used and otherwise unusable-code
  acceptance errors as `400 INVITATION_UNAVAILABLE`; keep actionable capacity, caller-membership, conflict and
  transient errors distinct. This reduces reason disclosure, not the existing validity oracle.
- **Limits:** acceptance uses 10 attempts/user and 30 attempts/IP per 15 minutes, counting successes and failures.
  Put the IP limiter before auth and the user limiter after auth; reuse the existing factory and environment
  controls. Keep the existing validation limit. These are process-local limits, not a distributed guarantee.
- **Recovery:** explain refusals after account creation with explicit discovery/retry actions; a confirmed
  acceptance followed by refresh failure retries `/auth/refresh` only, never keeps the signup password.
  Refresh then retry acceptance once after 401; reconcile uncertain membership through the full live read.
  Demo sessions may register; real sessions show identity and a switch-account action before consumption.

## Sprint 148 maintainer decisions — 2026-12-02

- **Goal / approved scope:** invitation codes: BUG-111 (non-ASCII inviter-name failure;
  reported locations `infrastructure/postgres/init.sql:189-213`, CHECK at `:949`, to reverify during planning),
  the guessable four-hex `MD5(RANDOM())` suffix, explaining refused acceptance instead of silently routing
  to discovery, and trimming whitespace before lookup.
- **Authorship / review:** Codex writes spec + plan; Claude reviews the committed result read-only.
- **Checkpoint approval (maintainer report):** Claude approved `25cbf41e` after checking version,
  CI run 46948088521 attempt 2 (14/14 jobs), #659 dismissal and zero open master alerts, the unchanged
  `api.ts:231` claim, and every relative link. This session has not independently repeated those external checks.
- **Optional nits:** the shipped archive's Links section has old path text; BUG-109 severity remains untriaged.
  Neither changes invitation-code scope or assigns a severity.
- **Policy resolution:** the earlier four questions were delegated to Codex by the current request;
  the choices above are now recorded in the reviewable spec and plan. No separate policy answers are claimed.
- **Constraints:** checkpoint ships in the Sprint 148 PR; no standalone record PR. Allocate no version,
  ADR number or dependency lane without the maintainer. No product implementation in this planning chat.

## Verified planning investigation

- **Source of BUG-111 / format:** `infrastructure/postgres/migrations/009_social_graph.sql:29` defines the
  four-character suffix CHECK; `:220` defines the generator; `:232` uses four hex characters from
  `MD5(RANDOM())`; `:234` strips non-ASCII characters from the name. Change the migration chain and regenerate
  `init.sql`, never author the generated SQL. The reported `init.sql:189-213` / `:949` locations still match.
- **Lookup / trimming:** `services/social-graph-service/src/routes/invitations.ts:46-52` uses `.trim()` only
  to reject blank input, then passes the original string. `src/services/invitationAcceptance.ts:82-88`
  looks it up unchanged. Public validation also uses the original route parameter (`src/index.ts:58-83`).
- **Disclosure boundary:** public validation distinguishes missing/used codes and returns inviter/community
  identity on success (`services/social-graph-service/src/index.ts:86-114`). Grouping acceptance errors alone
  cannot remove that validity oracle. Acceptance already has distinct refusal reasons
  (`src/services/invitationAcceptance.ts:90-130`, `:167`, `:189-193`). The chosen matrix retains preview
  and groups unusable-code reasons; residual disclosure is explicit in the spec.
- **UI failure boundary:** `apps/frontend/src/pages/invite/[code].tsx:86-133` registers and saves the account
  session before acceptance. Acceptance and subsequent re-login share a catch that silently redirects to
  discovery. The design must distinguish an admission refusal from a refresh failure after successful admission,
  and avoid re-registering the already-created account on a recovery action.
- **Existing limits:** public validation is before auth with `rateLimiters.auth`; authenticated invitation
  routes share `rateLimiters.standard` (`services/social-graph-service/src/index.ts:58`, `:135-138`). Presets
  are 10 requests/15 minutes and 60/minute respectively; identity is user id after auth, otherwise IP
  (`packages/shared/middleware/rateLimit.ts:43-52`, `:125-130`). Both successes and failures count by default
  (`:94-95`). The factory supplies no store; installed express-rate-limit defaults to MemoryStore
  (`node_modules/express-rate-limit/dist/index.cjs:863-864`), so this is process-local protection.
- **Alternatives:** the spec compares name fallback/transliteration, suffix length/reissuance, preview
  disclosure and quota options. Delegated selections are recorded above; legacy links retain their guessing risk.
- **Test/doc map read:** existing invitation tests in social-graph and frontend regression tiers; root DB
  integration cases for Sprints 145/147. New workspace tests start in `tests/tdd/` and must be promoted explicitly
  to block CI; the root integration config selects only `tests/integration/*.integration.test.ts`
  (`tests/jest.integration.config.js:17`, `:38`). Relevant source guide is
  `docs/guides/joining-karmyq-guide.md`, including its discovery fallback text; landing docs are generated from
  source, per `apps/claude.md`. The linked plan supplies the implementation tasks.

## Planning checkpoint ledger

| Item | State / evidence |
|---|---|
| Scope and choices | Recorded under maintainer scope plus delegated choices; no product edits |
| Spec and plan | Revised at the Quick Start links; ten implementation/release tasks, all unchecked |
| Original builder/self-audit | At `652313fd` plus original planning diff: 2 P2 corrections; review below supersedes the manual DB phase and sign-in-only existing-session resolution |
| Revised self-audit | At `e5417116` plus revised planning diff: 2 material findings confirmed and corrected below; no implemented behavior audited |
| Citation/link and consistency checks | Relative links/identical critical notes checked during revision, final checks rerun before staging; API_CHANGES proposal removed with rationale |
| Planning verification | Prior planning checkpoint gate passed in its session. This intermediate clarification commit uses link/critical-note/whitespace checks plus a fixed-message check against the live CI allowlist and normal git hooks; full pre-commit gate remains final Task 9. No product/DB evidence claimed |
| Cross-agent review | `e5417116` NOT READY; revised `7ec7ebed` APPROVED TO EXECUTE (maintainer-pasted Claude re-review); four clarifications below |

## Approved re-review clarifications and maintainer decisions — 2026-12-02

| Clarification (verbatim title) | Verification / disposition |
|---|---|
| "Record the frontend change as a scope expansion." | CONFIRMED: `apps/frontend/src/pages/_app.tsx:63-66` wraps invite in authenticated providers; `apps/frontend/src/contexts/NotificationContext.tsx:73-74` and `apps/frontend/src/contexts/ProviderContext.tsx:53` issue concurrent requests. Spec/plan/handoff now name the expansion; eventual PR Summary must too. Post-merge CodeQL includes api.ts and login.tsx. |
| "Say where the drift-rollback tests run." | CONFIRMED ambiguity: root integration is serial (`tests/jest.integration.config.js:51`). CI-selected root file uses one-client BEGIN/fixture/SAVEPOINT/migration/ROLLBACK TO SAVEPOINT/outer ROLLBACK; real-runner/ledger tests are approved-host-only. |
| "Word the migration's error messages carefully." | CONFIRMED: `scripts/ci-apply-full-schema.sh:132` filters broad phrases. Fixed S148_INVITATION_GUARD reason-token errors avoid every ignored phrase and free-form catalog text; other DDL errors get fixed E_DDL with SQLSTATE detail. Real replay must reject forced guard/native failures with a paired passing case. |
| "Align critical note 3 across the spec, plan and handoff." | CONFIRMED: main CI push branches are main/master/develop, not feature branches (`.github/workflows/ci.yml:3-7`). Note 3 now covers rehearsal and pre-PR failing-first/root DB execution; no DB authorization is implied. |

**Maintainer answers received:** "Approve those choices and proceed" to the explicit combined question:
accept shared frontend 401/session-generation/login expansion, require maintainer read-only demo catalog
check before merge, and keep abort-on-owner-mismatch. This authorizes plan execution after the docs-only
clarification commit, not disposable-host DB work, version/ADR/dependency allocation or merge/deploy.

**Scope expansion / bundle:** client-wide 401 coordination, session-generation marker, safe login return
and login log cleanup ride in the invitation-code PR because authenticated app providers can race the
invite page's account switch. The wider ordinary-request/login regression surface is covered by the
plan's client/session/login tests. The eventual PR must state this expansion and its reason.

**Catalog policy:** maintainer must supply execution role/current_user plus generator signature/owner/ACL/
overloads and invitation-code CHECK definitions before merge. Compose fallback is karmyq_user
(`infrastructure/docker/docker-compose.prod.yml:219`); demo-data instructions name karmyq_prod, neither
is current live-owner evidence. Abort on owner mismatch; no silent owner restoration.

Original self-audit findings (historical, superseded where stated):

1. **"DB proof can target the wrong database and omit fresh-init loading." — CONFIRMED.**
   `scripts/ci-apply-full-schema.sh:51-53` reads TEST_PG variables, while the generator uses REGEN_PG
   variables (`scripts/regenerate-init-sql.sh:108-110`). Initial manual-phase correction was accurate
   but is now replaced by the existing Actions workflow and real deploy-runner rehearsal.
2. **"Existing-session recovery needs explicit auth/refresh transitions." — CONFIRMED.**
   Invitation 401 bypasses automatic refresh (`apps/frontend/src/lib/api.ts:111-115`, `:162`); the
   demo write guard returns 403 (`packages/shared/middleware/auth.ts:57`). Spec and Task 5 now define
   explicit token-only refresh, bounded 401 retry and normal real-session completion. No empty login or
   speculative bond. The earlier sign-in-only completion choice is superseded by Claude's review.

Both corrections were checked against the cited source and resulting documents. Product behavior
proof remains implementation work; no DB rehearsal or UI test was run in this planning session.

## Claude review of `e5417116` — response ledger

Reviewer headings/nit phrases are quoted verbatim; verdicts describe planning defects, not claims
about the current live demo. Source was re-read at `e5417116`; product files remain unchanged.

| # | Finding | Verdict / source evidence | Document correction / future symptom proof |
|---|---|---|---|
| 1 | "the migration assumes the demo database matches the repo" | CONFIRMED safety gap; current demo drift UNVERIFIED. `infrastructure/postgres/migrations/009_social_graph.sql:213-220`; `infrastructure/postgres/init.sql:938-950`; deploy wrapper `scripts/apply-migrations.sh:83-90` | One DO block, no file BEGIN/COMMIT; DROP/CREATE signature; live catalog postconditions; fail/rollback renamed or extra CHECKs/overloads/custom ACL. Task 2 tests stale parameter success and all drift rollback cases via actual runner. |
| 2 | "session refresh ignores the existing `/auth/refresh` endpoint" | CONFIRMED endpoint/client gap; PARTIAL inference from token alone: `services/auth-service/src/routes/auth.ts:61-65`, `:339-365`; `apps/frontend/src/lib/api.ts:111-115`; `apps/frontend/src/lib/session.ts:28` | Shared-flight refresh, zero retained password, one 401 refresh/retry, normal existing-account completion. Unknown outcome uses full available memberships (`services/community-service/src/routes/communities.ts:366-395`), not capped-token absence, and no inferred invitation bond. Client/UI tests pin it. |
| 3 | "hiding registration when any session exists strands demo visitors and shared devices" | CONFIRMED. `apps/frontend/src/pages/demo.tsx:73-77`; `apps/frontend/src/lib/session.ts:25-39`; auth demo write guard `packages/shared/middleware/auth.ts:57` | Demo gets registration/sign-in, real token shows name/email and explicit account switch; pending responses cannot switch identity. Task 5 tests demo-to-signup and shared-device choice. |
| 4 | "Task 2 needs approval it may not need, and copies a script it should reuse" | CONFIRMED. `.github/workflows/regenerate-init-sql.yml:16`, `:53-61`, `:75-176`; `scripts/apply-migrations.sh:83-90` | Windows Actions artifact path, unchanged-init precondition, PR independent proof; remove duplicate runner/fresh-Docker phase. Only approved disposable-host upgrade/integration writes require authorization; real runner must apply exactly one then zero. |
| 5 | "Preview still logs the invitation code." | CONFIRMED. `packages/shared/utils/logger.ts:289-298`, mounted `services/social-graph-service/src/index.ts:44` | Spec/Task 7/security review plainly retain full-code service request-log exposure; explicit success field removed only. Shared logger/proxy redaction deferred, not claimed fixed. |
| 6 | "The error mapping can't tell two cases apart." | CONFIRMED. Acceptance self code at `services/social-graph-service/src/services/invitationAcceptance.ts:95`, `:193` | Direct malformed input gets distinct internal INVITATION_INPUT_INVALID → public VALIDATION_ERROR; existing internal self code maps unavailable. Task 1/3 tests both. |
| 7 | "Preview approves links that acceptance will refuse." | CONFIRMED for inviter/community eligibility. `services/social-graph-service/src/index.ts:70-100`; `services/social-graph-service/src/services/invitationAcceptance.ts:78`, `:130` | Preview active community + EXISTS active inviter; generic refusal, no capacity/invitee disclosure. Actual admission still locks/rechecks; race test required. |
| 8 | "The maintainer should decide whether to create it or treat that line as stale." | CONFIRMED absent API_CHANGES path; no reachable history from `git log --all -- <path>`; `services/social-graph-service/.claude/README.md:132` | Under delegated fix-or-record-reason scope, treat instruction as stale for this sprint, keep consumer contract in existing frontend CONTEXT. No new parallel doc. Maintainer may reconcile old process text separately. |
| 9 | "asserts the old 404s and messages" | CONFIRMED. `services/social-graph-service/tests/integration/invitations.test.ts:135-167`; root config selects root integration only | Task 3 updates affected legacy assertions or explicitly records the pre-existing fake harness as known-stale; it never counts as CI coverage. Blocking regression and root DB tests own proof. |
| 10 | "Limiter tests shouldn't expect it." | CONFIRMED default multiplier is 1 despite comment. `packages/shared/middleware/rateLimit.ts:25-26` | Task 1 tests actual default and explicit env multiplier, not assumed 10x. Shared config unchanged. Local expression probe separately verifies unset/1/10 behavior. |
| 11 | "The preview limit (10 per IP per 15 minutes) is the real cap for a group joining from one network" | CONFIRMED. Preview mount `services/social-graph-service/src/index.ts:58`; preset `packages/shared/middleware/rateLimit.ts:43-46` | Spec, joining guide task and CONTEXT task state preview's tighter shared-IP cap; acceptance 30/IP is not end-to-end signup capacity. |

Additional source-backed detail: `/login` currently hard-redirects to dashboard
(`apps/frontend/src/pages/login.tsx:39`). Task 5 preserves the invite through a strictly validated local
return target and requires explicit account confirmation afterward. No deployment, workflow dispatch,
live catalog read, product implementation or new resource allocation occurred during this response.

Revised fresh-context self-audit (both CONFIRMED from source; corrected in spec/Task 5):

- **"Membership absence is overstated."** `services/community-service/src/routes/communities.ts:388`
  filters community status too. An absent target now stays unconfirmed, never proves nonmembership or
  that admission rolled back; add committed-admission→community-deactivation regression.
- **"Bind automatic retries to the original request's session."**
  `apps/frontend/src/lib/api.ts:118`, `:148-149` currently refreshes/replays using current storage.
  Capture original principal/login generation at dispatch; reject stale A request after selecting B
  before refresh/replay/clear/navigation. Add exact negative assertions and generation-helper lifecycle
  tests. Refreshed tokens keep the same generation. Token debug logs in touched login code are removed
  in the plan; no runtime privacy fix is claimed by these documentation edits.

## Critical implementation notes

1. Reuse `agent/codex/next-product`; Claude and the maintainer approved execution after the clarification commit. Keep one editor and a clean tree at role handoff.
2. Preserve issued codes and the Sprint 145/147 admission transaction. New generation uses a full UUID-v4 suffix; legacy links retain their guessing risk.
3. Put migration DDL/catalog assertions in one DO block, with no file BEGIN/COMMIT. Drop/recreate the generator; fail closed on unknown catalog drift with fixed S148_INVITATION_GUARD errors that avoid CI-filtered phrases. Regenerate via Actions on Windows; disposable-host rehearsal and pre-PR failing-first/root DB runs require explicit maintainer authorization.
4. Trim outer whitespace only at both lookup boundaries. Keep case, interior text, bound SQL parameters and frontend URL encoding.
5. Preview remains a validity oracle and checks live inviter/community eligibility. Group unusable-code refusals; distinguish invalid input internally. Remove explicit code logs but document that shared request logs still contain the preview code.
6. Acceptance limits are 10/user and 30/IP per 15 minutes, process-local, using separate existing-factory instances before/after auth; preserve existing environment controls.
7. Use shared-flight `/auth/refresh`, no retained password; refresh/retry acceptance once on 401 only. Demo may register; real accounts require explicit identity choice. Never re-register during recovery, retry uncertain acceptance automatically or re-accept confirmed success; reconcile membership without inventing a bond.
8. Explicitly promote workspace TDD tests, run root real-DB integration cases, update source and landing docs, and complete all four quality gates before push. No version, ADR number, dependency lane, merge or deploy is allocated here.

## Shipped evidence

- [PR #344](https://github.com/ravichavali/karmyq/pull/344) merged **2026-12-02T18:59:58Z** as
  `d00212f81b2d8d326754b06ea645d00d9f608da4`, version **11.120.0** (`package.json:3`).
- [Master CI/CD 46948088521](https://github.com/ravichavali/karmyq/actions/runs/46948088521): rerun **attempt 2**,
  conclusion **success**, **14/14 successful jobs**, including **Deploy to Demo**. All nine services healthy in
  the deploy job's log at **19:42:44Z**. Attempt 1 failed only the Code Scanning Gate and skipped build/deploy.
- [CodeQL #659](https://github.com/ravichavali/karmyq/security/code-scanning/659): recurring `js/request-forgery`
  false positive at `apps/frontend/src/lib/api.ts:231`; dismissed by `ravichavali` at **19:30:51Z** as
  **false positive**. Master query returned **0 open alerts**, and master analyses name `d00212f8`.
  Edits above a flagged line can re-raise alerts; check after every merge touching this client. In this instance
  the flagged call itself did not move: PR #344 changed the wrapper immediately below it. A line-shift-only
  explanation is **UNVERIFIED** (diff and alert evidence are in the archive).
- External wrong-password `POST /api/auth/login` probe at **22:04:22Z** returned **401** with the expected
  `success:false`, `Invalid email or password`, `UNAUTHORIZED` envelope. This is login error-path evidence,
  not an authenticated product smoke test. This session triggered no deployment, dismissal or demo-data operation.
- `docs/BUGS.md`: BUG-107/109 now deployed v11.120.0; BUG-110's follow-up coverage no longer says pending CI.
- Full record and historical execution evidence:
  [Sprint 147 shipped archive](2026-12-02-sprint-147-admission-consent-SHIPPED-v11.120.0.md).

## Blockers, decisions and next candidates

- **Decision (maintainer, 2026-12-02):** verify the rerun, alerts and login probe; cut the next branch from
  `origin/master`; carry the BUG-107/109 deployed status, Sprint 147 shipped archive and #659 recurrence record
  into the next product PR. This is the scope of this checkpoint.
- Sprint 147 release evidence is historical above. Sprint 148 plan execution is approved, including
  frontend expansion and isolated throwaway-host DB testing. Actions regeneration needs no demo-data
  authorization. Current demo catalogs remain UNVERIFIED and maintainer evidence is required
  before merge; owner mismatch continues to abort.
- **BUG-111 remains open** (`docs/BUGS.md`, no-ASCII inviter names), now assigned to Sprint 148 planning.
- Other backlog and operational candidates are retained in the archive's historical **Candidate inventory**;
  verify them before selecting any work. The archive preserves the previous plan/spec links and review ledger.
- No standalone docs PR, branch deletion, new dependency work, version allocation, merge or demo-data operation
  is authorized by this checkpoint.

GitHub state reconciled on 2026-12-02: `git fetch origin` succeeded; `origin/master` is `d00212f8`;
`gh pr list` returned no open PRs. Initial clean branch head for this re-review response was `7ec7ebed`, four commits
ahead of origin/master. Re-derive HEAD with `git rev-parse HEAD`; do not write this handoff's own final SHA
inside itself. Host: Windows (`MSYS_NT-10.0-26300` via Git's `uname.exe`).

Task 5 evidence (on `1c01e9e7` plus checkpoint code/tests): focused direct six-file Jest run,
`--runInBand --no-cache`, **94/94** exit0; `npx tsc --noEmit` exit0. Three Sprint148 files explicitly
promoted to `apps/frontend/tests/regression/`. Real Chrome/Playwright against local Next dev with
mocked backend transport verified successful login hard-navigation to the preserved invitation,
explicit identity confirmation/no auto-consumption, clear+reload account switching, and unsafe return
fallback to dashboard. Browser diagnostics contained none of the sentinel secrets. This proves browser
wiring, not a live service login. Local dev server stopped; generated AGENTS/next-env churn removed.

Task 5 rulings: login/register/refresh are excluded from automatic401 recovery; demo reads preserve
signup instead of logging out/redirecting. Account switching reloads the same invitation after clearing
session/recovery to remount identity-caching providers. A new real-transport replay500 case reproduced
an erroneous refresh-catch logout; catch now covers refresh only and preserves replay failures/session.
Logs in ignored plan workspace: frontend-task5.json/log, frontend-types.log, login-browser.log and
replay-red.log. No full-monorepo or CI-green claim at this checkpoint.

## Final review response — 2026-12-03

Fresh read-only review on `72d64373` confirmed four Important findings: background401 could discard
invitation recovery; changing codes retained an old receipt (blank input also spun forever); preview
429/offline/5xx incorrectly advised a new link; an older pending refresh could complete admission
with pre-commit claims. Real transport/rendered cases demonstrated RED (8 failed/43 passed), then
all four fixes passed the seven-file cold107 suite and expanded invitation/refresh53 suite. The
normal default logout outside invite remains tested. Key flow by normalized code; preview transient
retry respects wait; invite refresh errors preserve explicit recovery; confirmed admission uses
`refreshAuthSession({afterPending:true})` to await any older flight then read memberships anew.
Spec/plan/guide/frontend CONTEXT and generated guide reflect these narrow clarifications.

Review dispositions: retained preview oracle/legacy guessing/full-code shared logs/process-local
quotas are approved residuals. Cross-tab rotation coordination stays deferred (same-tab flight only).
Live catalog and independent generated-init equality remain merge/hosted gates; historical Sprint147
release evidence is the supplied approved checkpoint, not a new live audit. Minor deferred: repeated
same-name/year UUID uniqueness sample (format/version/variant and actual entropy function are covered).
Task9 must obtain complete clean-HEAD unit/regression evidence; focused results do not substitute.

## Final publication routing and cleanup

Remote reconciliation on 2026-12-03: fetched master remains `d00212f8`; no open PR at the pre-publication
check. Resolve current state with the branch PR lookup above; this dated observation is not a claim
about later hosted state. Code fixes after the DB-tested72d64373 are frontend/docs only; the root DB
and migration bytes are unchanged, so156/156 applies to that exact recorded schema/service/test scope.
Final frontend tsc passed after the four review fixes; service tsc passed on72d64373 and service source
is unchanged. Cold final focused107 plus expanded53 are complementary evidence, not whole-suite proof.

The local fixture HTTP process and SSH tunnel are stopped. Before removal, remote container labels
were verified as `karmyq.owner=codex`, `karmyq.task=sprint148`; only `karmyq-s148-codex-test` and the
resolved exact `/tmp/karmyq-s148-codex` and `/tmp/karmyq-s148-codex-init.sql` paths were removed.
The tmpfs DB is gone. Live demo catalog/data remained untouched. A future DB rerun needs a fresh
isolated environment; do not reuse the recorded tunnel/session IDs above.

After final process review, the execution skill removes this plan's ignored scratch workspace.
Historical log filenames above describe retained session evidence before cleanup; the PR's validation
ledger, tracked regressions and git history are the lasting record. No sibling workspace is removed.

Next-chat prompt for Claude: "Read AGENTS/CLAUDE and handoff. Start git status -sb; reuse
agent/codex/next-product. Resolve its product PR, inspect final head and all hosted checks read-only.
Review the full branch including bundled Sprint147 records and four recovery fixes. Do not edit,
merge or deploy. Report readiness and obtain maintainer live catalog evidence before merge; version,
merge slot and deploy authorization remain unallocated. After any authorized merge, verify the full
deploy graph/health and master CodeQL analysis for api.ts/login.tsx. Only Claude marks sprint complete."

## Claude review follow-up — expired demo and hosted evidence (2026-12-03)

PR [#345](https://github.com/ravichavali/karmyq/pull/345) is open, fetched head `1e0b11e0`, base master
`d00212f8`. Claude's reported finding, **"expired-demo-session regression at api.ts:178"**, is CONFIRMED:
the demo shortcut bypassed default logout on every route. The minimal fix removes that blanket shortcut;
`refreshAuthSession` already refuses demo refresh without HTTP, then existing recovery preserves
`/invite/` and clears/redirects elsewhere. Real transport tests RED2failed20passed, then focused62/62
coldGREEN (refresh/invite/session files), frontend tsc exit0. Cases cover expired demo `/demo` and
`/dashboard`, preserved invite signup and late demo401 after selecting a new real account. The source
change is one line; JWT/server admission behavior is unchanged. Frontend CONTEXT, joining guide and
source-derived landing guide corrected. Simplify/code/security review of this scoped diff found no
further issue; original principal/generation guard, no-demo-refresh rule and invite recovery remain.
Normal full pre-commit/pre-push gates still govern publication; final SHA/results belong in PR Validation.

Hosted evidence verified on **1e0b11e01e738c1dd5b9a126cf617c37ed21afd4**, before this frontend-only fix:
[CI run47127547051](https://github.com/ravichavali/karmyq/actions/runs/47127547051) has Security Audit,
backend unit/regression, Lint/Type, landing build and Integration Tests SUCCESS. Integration job144331187005
logs report **36 suites /805 tests passed**, including Sprint145/147/148, plus separate fixture-control
checks. Code Scanning Gate failed; Docker build and demo deploy skipped for this PR. This is not an
all-green pipeline or deployment claim. [Regeneration run47127546961](https://github.com/ravichavali/karmyq/actions/runs/47127546961)
passed independent baseline, determinism, fresh boot, ledger, zero-drift and committed-byte comparison.
The prior pending independent-comparison item is resolved for1e0b11e0; newer hosted head must be checked.

Maintainer `ravichavali` dismissed **#660–#675**: #660–#664 as **false positive**, #665–#675 as
**used in tests** (read individually from the API on2026-12-03). The latter are test fixture/SQL paths;
production alerts cover the validated login return and fixed-origin API calls. Both reasons leave
state=dismissed; ci.yml gates open critical/high alerts, not dismissal wording. No agent dismissed or
reclassified an alert. The prior failed gate still needs a fresh successful run; don't infer one from
dismissals. New frontend push triggers fresh hosted checks. PR body must record these actual reasons.

Remaining maintainer gates: live execution-role/generator owner/ACL/overloads and code-CHECK snapshot,
version allocation, serialized merge slot and deployment authorization. No live DB access, merge or
deploy was performed in this follow-up. Next Claude chat: start gitstatus, read this handoff, reuse
agent/codex/next-product, review updated PR345 head and complete hosted graph read-only; report
readiness without editing, merging or deploying. Historical local/CI evidence names its actual SHA.

## Supplied live catalog evidence — condition met (2026-12-03)

Provenance: the maintainer supplied Claude's **maintainer-authorized read-only** SSH snapshot, taken
as deploy migration role `karmyq_prod` (superuser) on database `karmyq_prod`, host master `d00212f8`,
PostgreSQL15.15. SELECTs on catalogs inside a read-only transaction rolled back, plus one invitation-row
count; no write, migration execution or invitation-code output. Codex did not connect to the host or
independently repeat the snapshot. Accepted as the required maintainer-supplied evidence for the
unchanged `20261202-invitation-code-hardening.sql`; the prior catalog-evidence merge blocker is met.
This is preflight evidence, not proof that the migration has executed on demo.

Runner wiring is verified in repo: `scripts/deploy.sh:118-120` exports/loads `.env.demo`, and
`scripts/apply-migrations.sh:36` uses POSTGRES_USER for container psql. The supplied host value is
`karmyq_prod`; compose's fallback `karmyq_user` does not describe that execution role.

Supplied results: ledger78/78 entries match branch, with only S148 pending; exactly one plpgsql
`auth.generate_invitation_code(text,integer)` returns text, is not SECURITY DEFINER, and has legacy
argument names `{user_name,year}` handled by DROP/CREATE. Function owner and table owner are
`karmyq_prod`; effective ACL is default, with no function default-privilege rules, so recreation retains
that baseline. No blocking dependents/overloads. One validated legacy `invitation_code_format` CHECK;
`no_self_invitation` references different columns. Invitation row count is0, so E_ROWS passes and demo
has no legacy invitation rows. Core gen_random_uuid is available. These observations support every
migration guard, and abort-on-owner-mismatch remains selected (no mismatch in this snapshot).

Incidental live RLS-off state on `auth.user_invitations`, despite ledgered009 enabling it, is captured
as **BUG-112** in docs/BUGS.md. Cause/broader impact remain UNVERIFIED, pre-existing relative to S148
deployment, out of scope; no RLS repair or live investigation was performed. Do not use superuser
results as evidence of RLS isolation.

## Confirmed-membership sign-in follow-up

The smaller review finding at invite/[code].tsx:367 is confirmed: the shared sign-in link returned a
confirmed admission to a code that can now be consumed. This checkpoint uses plain `/login` after
confirmed admission or D1 success, whose existing safe default is dashboard. Unconfirmed recovery
keeps the encoded invitation return. No redirect allowlist expansion, receipt persistence, registration
or acceptance retry is added. Two real rendered cases RED (2failed34passed), then refresh/invite/login
files75/75 coldGREEN; frontend tsc exit0 on533640d7 plus this exact staged change. Canonical frontend
CONTEXT, guide, spec and generated guide reflect the clarification. Scoped simplify/code/security
review found no further issue; full normal pre-commit and pre-push gates govern publication, with
actual final SHA/commands/cache in PR Validation.

Reconciled older checklist: expired-demo fix533640d7 is pushed; maintainer dispositions660-664
false-positive and665-675 used-in-tests are already recorded (no agent dismissals). At the initial
533640d7 status read, some hosted jobs were running and CodeQL/Code Scanning Gate showed failure;
that is not a successful updated-head pipeline. The supplied catalog condition is now met. Remaining:
complete hosted checks/reviewer readiness, maintainer version allocation, serialized merge slot and
deploy authorization. Next Claude chat: start gitstatus, read handoff, reuse agent/codex/next-product;
review final PR345 head and job graph read-only, without edits, merge or deploy.

## Maintainer release decision — v11.121.0 / BUG-113 (2026-12-03)

The maintainer explicitly allocated **v11.121.0 before the admin merge** and chose **defer**, not fix,
for the member-state sign-in gap. Captured as **BUG-113, low severity**, with the proposed href change
and required future regression. No application code or test was changed for the deferred issue.
The confirmed-acceptance refresh-state fix at af70d13e remains; the reconciled `member` state still
returns to the invitation when `confirmed` is null. This is an accepted known limitation of PR #345.

Starting tree was clean at **af70d13e1c73905f1c21f948445c0416c4dfdaa4**, branch
`agent/codex/next-product`. Version metadata was edited directly in exactly `package.json:3`,
`package-lock.json:3` and `package-lock.json:9`. No npm install or lockfile regeneration was run.
Parsed before/after JSON comparison proves every other package and lockfile value unchanged;
raw diff is one package version line and two root lockfile version lines. The Sprint148 spec now
records the allocation. Scoped simplify/code/security review found no change to dependency resolution,
auth, schema or runtime behavior. Normal repository pre-commit and pre-push gates govern this commit;
PR Validation records the actual tested SHA, command, cache and outcome. Earlier hosted results apply
to af70d13e, not automatically to the version commit.

**Handoff to Claude — explicit maintainer instruction:** verify GitHub checks pass on the new commit
and `refs/pull/345/head` has **0 open alerts**. Once those conditions hold, Claude is authorized by
the maintainer to run exactly `gh pr merge 345 --squash --admin`. Codex is instructed **not to merge**
and has not merged or deployed. This does not authorize a separate manual host/data operation.
Follow canonical post-merge CI/deploy/health verification; only Claude marks the sprint complete.
Catalog-evidence condition remains met by the supplied read-only snapshot; BUG-112 remains separate.

Next-chat prompt for Claude: "Start git status -sb; read AGENTS/CLAUDE and CURRENT_HANDOFF; reuse
agent/codex/next-product. Review PR345's new v11.121.0 commit and BUG-113 deferral, verify the complete
hosted checks on that exact head and 0 open alerts for refs/pull/345/head. Then execute the maintainer's
conditionally authorized gh pr merge 345 --squash --admin command and verify resulting CI/deploy health.
Do not treat earlier-head green results as evidence for the version commit."
