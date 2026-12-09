# Between sprints — Sprint 149 shipped; next is Knowledge graph Sprint A (to be planned)

**Date**: 2026-12-08
**Outcome**: **Sprint 149 is complete; no sprint is in flight.** PR A shipped as v11.122.0 (#347, `f32086f3`) and
PR B as v11.123.0 (#349, `ec1942b8`). Both deploys are verified. Claude declared the sprint complete as orchestrator
on 2026-12-08, after re-reading the deploy run, master and the live site. The evidence is in the archive:
[`archive/2026-12-08-sprint-149-pr-b-adr-rewrites-SHIPPED-v11.123.0.md`](archive/2026-12-08-sprint-149-pr-b-adr-rewrites-SHIPPED-v11.123.0.md)
(*Sprint 149 closeout*, plus *Task 12 deployment evidence*). PR A's record is
[`archive/2026-12-04-sprint-149-pr-a-plain-language-adrs-SHIPPED-v11.122.0.md`](archive/2026-12-04-sprint-149-pr-a-plain-language-adrs-SHIPPED-v11.122.0.md).

> The handoff carries **state between sessions**. It is branch-local, so it can reserve nothing; see
> `.claude/handoff/README.md` → *Parallel development rules* for how contended resources are allocated.

---

## Ownership and base

| Field | Value |
|---|---|
| **Branch** | `agent/codex/sprint-149-deploy-records`, **local only, never pushed**. It holds Codex's deploy record and Claude's closeout (this handoff, the archive, the `docs/IDEAS.md` sequence notes) |
| **Base** | `origin/master` at `ec1942b8` (fetched 2026-12-08) |
| **Active editor** | none; the next sprint's planning chat takes over |
| **Reviewer role** | not applicable until the next sprint |
| **Owned paths** | `.claude/handoff/`, `docs/IDEAS.md` (records only) |
| **Shared resources needed** | none now. The next sprint's ADR number, version bump and merge slot each need the maintainer's allocation |

## Quick Start

1. Read this handoff and [claude.md](../../claude.md). Confirm live state: `git status -sb`, `git fetch origin`,
   `gh pr list`, `git log --oneline origin/master -3`.
2. **Carry these records into the next product PR.** They are commits on the local branch above, and they exist only on
   the Windows box. Start the next sprint's branch from its tip, merging first if master moved:
   `git switch agent/codex/sprint-149-deploy-records`, then `git merge origin/master` (never rebase), then
   `git switch -c <next-sprint-branch>`. Never push these records to master on their own: every master push deploys.
3. **Next sprint, by the maintainer-approved order** ([`docs/IDEAS.md:1317`](../../docs/IDEAS.md#L1317)): sprint 2,
   **Knowledge graph Sprint A** (taxonomy, ontology, graph build, warn-only drift checks, three registry fixes;
   [`docs/IDEAS.md:1147`](../../docs/IDEAS.md#L1147)). Plan it in a fresh chat with `/sprint-planning`. Its inputs
   include the ADR source errors that Sprint 149 logged for it ([`docs/IDEAS.md:1480`](../../docs/IDEAS.md#L1480)) and
   one upstream fix for each repeated status item ([`docs/IDEAS.md:1675`](../../docs/IDEAS.md#L1675)).
4. Before planning, confirm the order with the maintainer. The extended order at
   [`docs/IDEAS.md:1395`](../../docs/IDEAS.md#L1395) (site review, karmyq.org redesign and community skins before
   the belonging-graph redesign) is still **proposed, not confirmed**, and so is merging its sprints 5 and 6.

**Next step**: plan **Knowledge graph Sprint A** with `/sprint-planning` in a fresh chat, on a branch cut from the
local records branch (step 2).

## Blockers and decisions

- **No blocker.** Nothing is pending for #347 or #349. Neither may be merged or deployed again.
- **Decision (2026-12-08):** Sprint 149 is complete. ADR-107 is Implemented (record and README index, shipped in #349).
  `docs/BUGS.md` has no pending Sprint 149 entry: BUG-054, BUG-114 and BUG-115 were deploy-verified on 2026-12-04.
- **Decision:** the post-merge records ride with the next product PR, never a docs-only master push (`CLAUDE.md` →
  *Merge, Deploy & Security-Gate Discipline*).

## Carry-forward

- **PR #348 is open** (`docs(ideas)`, branch `ccr-a26c300a-nwrdit`, last updated 2026-12-07). It changes only
  `docs/IDEAS.md`, as does this branch. Whichever merges second resolves the conflict.
- **CodeQL on master:** one open alert, medium [#680](https://github.com/ravichavali/karmyq/security/code-scanning/680)
  at `tests/regression/sprint-149-deploy-rollback-point.test.ts:63`, observed on 2026-12-08. Its follow-up is the
  IDEAS entry at [`docs/IDEAS.md:1474`](../../docs/IDEAS.md#L1474). After every merge, read
  `gh api 'repos/ravichavali/karmyq/code-scanning/alerts?state=open&ref=refs/heads/master'`: master-only alerts
  (#681 in PR A) block the deploy.
- **Read CI every review round** (`gh run list --commit <pushed head>`). PR A's CI was red on every head through
  four review rounds while local runs were green.
- **Owed by the maintainer**, since no test can prove them:
  - **Human visual checks from PR A's deploy:** solid dark-orange DELETE and `critical` badges and teal GET on the
    landing pages; the app's muted and subtle text (`#714a38` / `#8b5b3f`) on the dashboard, community and profile
    pages; one converted ADR page (metadata, then plain words, then a closed "For builders"). Codex's 2026-12-08
    checks were HTML checks, not visual judgments.
  - **From PR B's `/security-review`, not findings:** ADR-098's plain words repeat its builders part
    (`ADR-098:222-225`): the demo runs with rate limits off, so sign-in has no limit on password guesses. Check
    whether that is still true. ADR-092's commit-author table (`ADR-092:116-119`) publishes contributors' email
    addresses; it predates Sprint 149.
- **Dead source links:** 37 entries remain in
  `apps/landing/tests/regression/fixtures/sprint-149-known-dead-doc-links.json`. The test requires an exact match,
  so a fixed link drops its entry.
- **Open bugs, low:** BUG-112 (migration-009 tables lack RLS) and BUG-113 (member-state sign-in link). BUG-109 is
  fixed and deployed (Sprint 147), but its severity is still untriaged.
- **For the community-skins sprint:** `apps/frontend/src/contexts/ThemeContext.tsx` applies community colour tokens at
  runtime with no contrast check.
- **Not authorized:** demo-data operations, dependency work, live RLS or role changes, automatic image rollback.

## Verification references

- Deploy: [CI/CD 48191184716](https://github.com/ravichavali/karmyq/actions/runs/48191184716). Observed 2026-12-08:
  success, 14/14 jobs, attempt 1, on `ec1942b87fd3bcc1278ef2e6367c5f2e54368c47`. Deploy job 147924281422 logged
  nine services healthy.
- Live site: karmyq.com and the karmyq.org concepts index, ADR-107 and ADR-037 returned 200 with BuildStamp
  `ec1942b8` (read-only fetches, 2026-12-08 PT).
- Version: root `package.json` 11.123.0 at `ec1942b8`.

## Next-chat prompt

**For Claude, planning the next sprint:** "Read the bootstrap and `.claude/handoff/CURRENT_HANDOFF.md`. Sprint 149
is complete (v11.123.0) and nothing is in flight. Run `git fetch origin`, `gh pr list` and
`git log --oneline origin/master -3`. Then switch to local branch `agent/codex/sprint-149-deploy-records`, run
`git merge origin/master` if master moved, and cut the new sprint branch from it, so its records ride with the
next product PR. Confirm the sequence with the maintainer (`docs/IDEAS.md:1317`, and the unconfirmed extension at
`:1395`). Then invoke `/sprint-planning` for **Knowledge graph Sprint A** (`docs/IDEAS.md:1147`; inputs at `:1480`
and `:1675`). Not authorized: demo-data operations, dependency work, live RLS or role changes."
