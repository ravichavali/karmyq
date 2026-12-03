# Between sprints — Sprint 148 shipped, next sprint not yet chosen — Handoff

**Date**: 2026-12-03
**Outcome**: shipped (Sprint 148, v11.121.0). No sprint is in flight.

> The handoff carries **state between sessions**. It is branch-local, so it can reserve nothing; see
> `.claude/handoff/README.md` → *Parallel development rules* for how contended resources are allocated.

Sprint 148 (invitation codes and admission recovery) merged as `89f3595d` (v11.121.0) and deployed on
2026-12-03. The full post-merge record is in the
[Sprint 148 shipped archive](archive/2026-12-03-sprint-148-invitation-codes-SHIPPED-v11.121.0.md). The
maintainer then merged docs PR #346 (`d800110c`), which adds the 2026-12-03 initiatives and their proposed
sprint order to `docs/IDEAS.md`. This branch carries the Sprint 148 post-merge records, which ride with the next
product PR.

---

## Ownership and base

| Field | Value |
|---|---|
| **Branch** | `agent/claude/sprint-149-planning` (no upstream set: push with `git push -u origin agent/claude/sprint-149-planning`) |
| **Base** | `origin/master` at `d800110c` (fetched 2026-12-03) |
| **Active editor** | Claude, for these post-merge records only. The maintainer picks who plans the next sprint |
| **Reviewer role** | The non-author agent reviews the next sprint's plan and PR |
| **Owned paths** | `.claude/handoff/`, `docs/BUGS.md`, status wording in `services/social-graph-service/CONTEXT.md` |
| **Shared resources needed** | None held. The version is 11.121.0 on master; the next one is the maintainer's to allocate. No demo-data, dependency or ADR allocation is open |

The shared Windows checkout is on this branch. Its tree was clean at commit time.

## Links

- **Sprint 148 shipped record**: [archive](archive/2026-12-03-sprint-148-invitation-codes-SHIPPED-v11.121.0.md)
- **Next-sprint candidates**: [`docs/IDEAS.md`](../../docs/IDEAS.md), the 2026-12-03 entries, especially
  "Sequence for the 2026-12-03 initiatives (maintainer-approved order)" and "Where the karmyq.org redesign and
  community skins fit in the sequence" (proposed, not confirmed)
- **PRs**: [#345](https://github.com/ravichavali/karmyq/pull/345) (Sprint 148), [#346](https://github.com/ravichavali/karmyq/pull/346) (initiatives docs)

## Quick Start

1. Read [claude.md](../../claude.md) and this handoff, then confirm live state: `git status -sb`, `git fetch origin`,
   `gh pr list`, `git log --oneline origin/master -3`.
2. Reuse **`agent/claude/sprint-149-planning`** for the next sprint's planning. It holds the Sprint 148 post-merge
   records on top of `d800110c`. If master moves, merge `origin/master` into it; never rebase or force-push.
3. Do not open a records-only PR or push master: every master push is a full deploy. The records ride with the
   next product PR, whose body should say so.
4. Plan the next sprint in a fresh chat with `/sprint-planning`, once the maintainer has chosen it.

**Next unchecked task**: the maintainer picks Sprint 149 and its planning agent. The approved order in
`docs/IDEAS.md` puts **Plain-language ADRs** first. A proposed reorder adds a site review with shared design tokens,
a karmyq.org redesign and community skins before the belonging-graph redesign. It leaves two questions open: should
the muted-text contrast fix (`apps/frontend/src/styles/globals.css:37-38`) wait, and should the review and
redesign sprints merge?

## Blockers and decisions

- **Decision (maintainer, 2026-12-03):** v11.121.0 was allocated before merge; BUG-113 is deferred, not fixed.
  The admin merge of #345 was authorized and Claude ran it.
- **Decision (maintainer, 2026-12-03):** Claude runs the post-merge actions, with the records on this branch.
- **Open, security-relevant: BUG-112.** RLS is off on live `auth.user_invitations`, although ledgered migration 009
  enables it. Cause and impact are unverified, and it needs triage before anyone relies on that table's isolation.
- **Open: BUG-114.** CI deploys cannot roll back code, because `ci.yml:448-449` resets the host before
  `deploy.sh:62` records its rollback point. Until it is fixed, treat "rollback on failure" as unavailable.
- **Open, low: BUG-113** (member-state sign-in link) and BUG-109's untriaged severity.
- **Not authorized:** deleting branches (`agent/codex/next-product` and `claude/optimistic-goodall-qjrl1y` remain
  on origin; auto-delete is off), demo-data operations, dependency work, version or ADR allocation.

## Verification references

- Sprint 148 merge, deploy, #678 dismissal, migration and live probe: see the archive's *Post-merge evidence*.
- **#346:** merged 2026-12-03T19:19:52Z as `d800110ce4f173b8eab0a150eed00ec63717fbe5`; it changes only
  `docs/IDEAS.md` (+290 lines). [CI/CD 47183801320](https://github.com/ravichavali/karmyq/actions/runs/47183801320)
  concluded success with 14/14 jobs, including Deploy to Demo (observed 2026-12-03).
- After #346: 0 open critical/high CodeQL alerts on master and 0 open Dependabot alerts (observed 2026-12-03).
- State reconciled 2026-12-03: `origin/master` is `d800110c`, and `gh pr list` showed no open PRs.

⚠️ GitHub status goes stale. Re-derive PR and deploy state before trusting anything above.

## Next-chat prompt

For the maintainer, then the planning agent: "Read CLAUDE.md and `.claude/handoff/CURRENT_HANDOFF.md`. Run
`git status -sb` and `git fetch origin`; reuse `agent/claude/sprint-149-planning` (it carries the Sprint 148
post-merge records). Confirm which sprint is next from the 2026-12-03 entries in `docs/IDEAS.md` and who plans it,
then run `/sprint-planning`. No version, ADR, dependency or demo-data allocation is held."
