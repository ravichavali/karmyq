# Sprint 148 planning — invitation codes

**Date**: 2026-12-02
**Status**: Sprint 147 shipped **v11.120.0** via PR #344 (`d00212f8`); its post-merge records are on this
branch to ride with the Sprint 148 invitation-code PR. Checkpoint `25cbf41e` was reviewed read-only
and approved by Claude (maintainer report, 2026-12-02). Planning is in progress; no PR is open.

## Ownership and base

| Field | Value |
|---|---|
| **Branch** | `agent/codex/next-product`, cut from fetched `origin/master` `d00212f81b2d8d326754b06ea645d00d9f608da4` on 2026-12-02 |
| **Active editor** | Codex, assigned by the maintainer's request to cut the branch and prepare these records; one editor at a time |
| **Reviewer role** | Codex authors the Sprint 148 spec and plan; Claude reviews their committed checkpoint read-only before execution |
| **Owned paths** | This handoff and Sprint 148 spec/plan under `docs/superpowers/`; existing Sprint 147 checkpoint remains bundled |
| **Shared resources needed** | None for this record. No next version, ADR number, dependency lane, merge slot or demo-data operation is allocated |

## Quick Start

1. Read [CLAUDE.md](../../CLAUDE.md) and this handoff. Run `git status -sb`, `git fetch origin`,
   `git log --oneline origin/master -3`, and `gh pr list`. Use separate checked commands in PowerShell.
2. Reuse **`agent/codex/next-product`**. Confirm a clean tree before changing editor. Do not reuse the merged
   Sprint 147 branch. If master advances, update with a merge commit, never rebase or force-push.
3. **Codex planning:** use `.claude/skills/sprint-planning/SKILL.md`. Bring the open policy choices below
   to the maintainer before writing policy into a spec. Then author spec + plan and commit them with this
   handoff. **Claude's read-only review at that commit is next**, before execution in a later chat.
4. Bundle checkpoint `25cbf41e` into the Sprint 148 PR. Describe the bundle in Summary and include #659's maintainer
   dismissal in **Security dismissals**; do not open a standalone docs PR or push master for these records.
5. For a product change touching `apps/frontend/src/lib/api.ts`, budget the post-merge alert check even if PR
   checks pass. Re-read open master alerts after the merge, confirm the analysis SHA, and verify the pipeline's
   conclusion, complete job count and Deploy to Demo after any maintainer dismissal/rerun.

**Next unchecked task**: maintainer answers the four policy questions presented in this planning chat; Codex
then writes spec + plan. No Sprint 148 policy, implementation, version, ADR number or dependency lane is allocated.
Do not send this interim scope record to Claude as the completed planning checkpoint.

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
- **Policy pending — ask before spec:** fallback name; suffix length and migration preserving issued codes;
  refusal detail versus a code-guessing oracle; acceptance rate limits. Scope approval does not settle these.
- **Constraints:** checkpoint ships in the Sprint 148 PR; no standalone record PR. Allocate no version,
  ADR number or dependency lane without the maintainer. No product implementation in this planning chat.

## Planning investigation — policy still pending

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
  (`src/services/invitationAcceptance.ts:90-130`, `:167`, `:189-193`). Maintainer must choose whether preview
  and these distinctions remain before the spec fixes an error matrix.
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
- **Options presented, NOT approved:** `MEMBER` fallback; a full UUID-v4 rendered as 32 uppercase hex with
  a CHECK allowing both issued four-character codes and new 32-character codes, without rewriting issued rows;
  three disclosure alternatives (retain detail / group unusable-code errors while retaining preview / opaque
  public validation); acceptance 10 attempts/user + 30/IP per 15 minutes versus user-only or current limits.
  Legacy links retain their guessing risk if preserved. No option is selected by this record.
- **Test/doc map read:** existing invitation tests in social-graph and frontend regression tiers; root DB
  integration cases for Sprints 145/147. New workspace tests start in `tests/tdd/` and must be promoted explicitly
  to block CI; the root integration config selects only `tests/integration/*.integration.test.ts`
  (`tests/jest.integration.config.js:17`, `:38`). Relevant source guide is
  `docs/guides/joining-karmyq-guide.md`, including its discovery fallback text; landing docs are generated from
  source, per `apps/claude.md`. These are investigation notes, not an implementation plan.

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
- **No release blocker observed** for Sprint 147. Sprint 148 invitation-code scope is approved above.
- **BUG-111 remains open** (`docs/BUGS.md`, no-ASCII inviter names), now assigned to Sprint 148 planning.
- Other backlog and operational candidates are retained in the archive's historical **Candidate inventory**;
  verify them before selecting any work. The archive preserves the previous plan/spec links and review ledger.
- No standalone docs PR, branch deletion, new dependency work, version allocation, merge or demo-data operation
  is authorized by this checkpoint.

GitHub state reconciled on 2026-12-02: `git fetch origin` succeeded; `origin/master` is `d00212f8`;
`gh pr list` returned no open PRs. Initial clean branch head was `25cbf41e`, exactly one commit ahead.
Re-derive it at the next session. Host: Windows (`MSYS_NT-10.0-26300` via Git's `uname.exe`).
