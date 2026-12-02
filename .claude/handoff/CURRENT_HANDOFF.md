# Next product PR — Sprint 147 post-merge records prepared

**Date**: 2026-12-02
**Status**: Sprint 147 shipped **v11.120.0** via PR #344 (`d00212f8`); its post-merge records are on this
branch to ride with the next product PR. Product scope has not been selected. No PR is open.

## Ownership and base

| Field | Value |
|---|---|
| **Branch** | `agent/codex/next-product`, cut from fetched `origin/master` `d00212f81b2d8d326754b06ea645d00d9f608da4` on 2026-12-02 |
| **Active editor** | Codex, assigned by the maintainer's request to cut the branch and prepare these records; one editor at a time |
| **Reviewer role** | Claude reviews this documentation checkpoint read-only before product planning |
| **Owned paths** | `docs/BUGS.md`, this handoff, and the Sprint 147 shipped archive linked below |
| **Shared resources needed** | None for this record. No next version, ADR number, dependency lane, merge slot or demo-data operation is allocated |

## Quick Start

1. Read [CLAUDE.md](../../CLAUDE.md) and this handoff. Run `git status -sb`, `git fetch origin`,
   `git log --oneline origin/master -3`, and `gh pr list`. Use separate checked commands in PowerShell.
2. Reuse **`agent/codex/next-product`**. Confirm a clean tree before changing editor. Do not reuse the merged
   Sprint 147 branch. If master advances, update with a merge commit, never rebase or force-push.
3. **Claude, read-only review first:** inspect `git diff origin/master...HEAD` for the BUG-107/109 deployed
   status, Sprint 147 shipped archive, #659 evidence and this handoff. Review the committed checkpoint before
   choosing the next product scope with the maintainer. No product implementation has been authorized here.
4. Bundle this checkpoint into that product PR. Describe the bundle in Summary and include #659's maintainer
   dismissal in **Security dismissals**; do not open a standalone docs PR or push master for these records.
5. For a product change touching `apps/frontend/src/lib/api.ts`, budget the post-merge alert check even if PR
   checks pass. Re-read open master alerts after the merge, confirm the analysis SHA, and verify the pipeline's
   conclusion, complete job count and Deploy to Demo after any maintainer dismissal/rerun.

**Next unchecked task**: Claude's read-only review of this committed documentation checkpoint, then the
maintainer's selection of product scope. No Sprint 148 plan or implementation is implied by this branch.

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
- **No release blocker observed** for Sprint 147. Next product scope is pending the maintainer's choice.
- **BUG-111 remains open** (`docs/BUGS.md`, no-ASCII inviter names). It is a candidate, not an assigned task.
- Other backlog and operational candidates are retained in the archive's historical **Candidate inventory**;
  verify them before selecting any work. The archive preserves the previous plan/spec links and review ledger.
- No standalone docs PR, branch deletion, new dependency work, version allocation, merge or demo-data operation
  is authorized by this checkpoint.

GitHub state was reconciled on 2026-12-02: fetched `origin/master` is `d00212f8`; no open PRs.
Re-derive it at the next session.
