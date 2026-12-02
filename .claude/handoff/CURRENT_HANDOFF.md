# Sprint 148 planning — invitation codes

**Date**: 2026-12-02
**Status**: Sprint 147 shipped **v11.120.0** via PR #344 (`d00212f8`); its post-merge records are on this
branch to ride with the Sprint 148 invitation-code PR. Checkpoint `25cbf41e` was reviewed read-only
and approved by Claude (maintainer report, 2026-12-02). Spec and plan are written; their committed
checkpoint goes to Claude for read-only review before implementation. No PR is open.

## Ownership and base

| Field | Value |
|---|---|
| **Branch** | `agent/codex/next-product`, cut from fetched `origin/master` `d00212f81b2d8d326754b06ea645d00d9f608da4` on 2026-12-02 |
| **Active editor** | Codex for this planning checkpoint; Claude is next as read-only reviewer; one editor at a time |
| **Reviewer role** | Codex authors the Sprint 148 spec and plan; Claude reviews their committed checkpoint read-only before execution |
| **Owned paths** | This handoff and Sprint 148 spec/plan under `docs/superpowers/`; existing Sprint 147 checkpoint remains bundled |
| **Shared resources needed** | None for this record. No next version, ADR number, dependency lane, merge slot or demo-data operation is allocated |

## Quick Start

1. Read [claude.md](../../claude.md) and this handoff. Run `git status -sb`, `git fetch origin`,
   `git log --oneline origin/master -3`, and `gh pr list`. Use separate checked commands in PowerShell.
2. Reuse **`agent/codex/next-product`**. Confirm a clean tree before changing editor. Do not reuse the merged
   Sprint 147 branch. If master advances, update with a merge commit, never rebase or force-push.
3. **Claude read-only review:** review the committed checkpoint's
   [spec](../../docs/superpowers/specs/2026-12-02-sprint-148-invitation-codes-design.md),
   [plan](../../docs/superpowers/plans/2026-12-02-sprint-148-invitation-codes.md), this handoff and the source
   citations. Verify migration compatibility, quotas/auth placement, public disclosure and recovery-state
   safety. Report findings without editing, staging, committing or implementing.
4. Bundle checkpoint `25cbf41e` into the Sprint 148 PR. Describe the bundle in Summary and include #659's maintainer
   dismissal in **Security dismissals**; do not open a standalone docs PR or push master for these records.
5. For a product change touching `apps/frontend/src/lib/api.ts`, budget the post-merge alert check even if PR
   checks pass. Re-read open master alerts after the merge, confirm the analysis SHA, and verify the pipeline's
   conclusion, complete job count and Deploy to Demo after any maintainer dismissal/rerun.

**Next unchecked task**: Claude reviews the committed Sprint 148 planning checkpoint read-only.
After findings are reconciled and the checkpoint approved, a fresh execution chat reuses this branch
and invokes `superpowers:executing-plans` on the linked plan (or SDD if the maintainer chooses it).
Checkpoint after at most three tasks and before a long suite/review; update task/status/SHA/evidence
here, commit, and state what is pending. No product implementation in this planning chat.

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
  acceptance followed by refresh failure retries refresh only. Never register the account again in that flow.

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
| Spec and plan | Written at the Quick Start links; ten implementation/release tasks, all unchecked |
| Fresh-context builder/self-audit | Self-audit at `652313fd` plus planning working diff: 2 P2 findings confirmed and corrected in docs; this is not an audit of implemented behavior |
| Citation/link and consistency checks | Relative links resolve; reset/catch citations corrected; API_CHANGES explicitly marked new; critical notes match across all three artifacts |
| Planning verification | Required final checkpoint gate: staged `bash scripts/pre-commit-check.sh` before commit; session final reports outcome. No Sprint 148 implementation or DB evidence claimed |
| Cross-agent review | Claude next, read-only; approval not yet claimed |

Self-audit findings (review-response verification):

1. **"DB proof can target the wrong database and omit fresh-init loading." — CONFIRMED.**
   `scripts/ci-apply-full-schema.sh:51-53` reads TEST_PG variables, while the generator uses REGEN_PG
   variables (`scripts/regenerate-init-sql.sh:108-110`). Plan Task 2 now specifies separate upgrade,
   regeneration and fresh DBs; an executable upgrade script, explicit init load and matching Jest URL.
2. **"Existing-session recovery needs explicit auth/refresh transitions." — CONFIRMED.**
   Invitation 401 bypasses automatic refresh (`apps/frontend/src/lib/api.ts:111-115`, `:162`); the
   demo write guard returns 403 (`packages/shared/middleware/auth.ts:57`). Spec and Task 5 now define
   explicit sign-in recovery, success/D1 without credentials and required tests. No empty login or bond.

Both corrections were checked against the cited source and resulting documents. Product behavior
proof remains implementation work; no DB rehearsal or UI test was run in this planning session.

## Critical implementation notes

1. Reuse `agent/codex/next-product`; planning only until Claude reviews this checkpoint. Keep one editor and a clean tree at role handoff.
2. Preserve issued codes and the Sprint 145/147 admission transaction. New generation uses a full UUID-v4 suffix; legacy links retain their guessing risk.
3. Add a new migration and regenerate `init.sql`; never hand-edit generated SQL or rewrite migration 009. A dedicated disposable DB requires maintainer authorization on this Windows host.
4. Trim outer whitespace only at both lookup boundaries. Keep case, interior text, bound SQL parameters and frontend URL encoding.
5. Preview remains a validity oracle. Group unusable-code refusals at serialization; retain internal diagnostic reasons without logging bearer codes.
6. Acceptance limits are 10/user and 30/IP per 15 minutes, process-local, using separate existing-factory instances before/after auth; preserve existing environment controls.
7. Account creation, acceptance and refresh have separate outcomes. Never re-register during recovery, retry acceptance after an uncertain result automatically, or re-accept after confirmed success.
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
  [Sprint 147 shipped archive](archive/2026-12-02-sprint-147-admission-consent-SHIPPED-v11.120.0.md).

## Blockers, decisions and next candidates

- **Decision (maintainer, 2026-12-02):** verify the rerun, alerts and login probe; cut the next branch from
  `origin/master`; carry the BUG-107/109 deployed status, Sprint 147 shipped archive and #659 recurrence record
  into the next product PR. This is the scope of this checkpoint.
- Sprint 147 release evidence is historical above. Sprint 148 implementation waits for checkpoint review,
  and any disposable-host DB work waits for maintainer authorization. No other planning blocker observed.
- **BUG-111 remains open** (`docs/BUGS.md`, no-ASCII inviter names), now assigned to Sprint 148 planning.
- Other backlog and operational candidates are retained in the archive's historical **Candidate inventory**;
  verify them before selecting any work. The archive preserves the previous plan/spec links and review ledger.
- No standalone docs PR, branch deletion, new dependency work, version allocation, merge or demo-data operation
  is authorized by this checkpoint.

GitHub state reconciled on 2026-12-02: `git fetch origin` succeeded; `origin/master` is `d00212f8`;
`gh pr list` returned no open PRs. Initial clean branch head for this chat was `652313fd`, two commits
ahead of origin/master. Re-derive HEAD with `git rev-parse HEAD`; do not write this handoff's own final SHA
inside itself. Host: Windows (`MSYS_NT-10.0-26300` via Git's `uname.exe`).
