# Sprint 147 — Admission authority and consent — Planning handoff

**Date**: 2026-12-01
**Status**: Sprint 147 spec and plan drafted; final check red, local planning-only commit explicitly authorized
with that failure recorded. Independent Codex review and maintainer design approval precede execution.
Goal: close BUG-109 generation authorization and BUG-107 direct-add consent, and prove both winner
orders of the supported Sprint 145 last-slot races.

**Previous sprint**: Sprint 146 shipped v11.119.0. Its post-merge record at `6c5b0a66` remains on this branch and
rides with the next product PR (never a docs-only master push). No Sprint 147 product code changed in planning.

## Ownership and base

| Field | Value |
|---|---|
| **Branch** | `agent/claude/sprint-147-planning`, cut from `origin/master` `d9ae85ac` (fetched 2026-11-30) |
| **Base** | `origin/master` `d9ae85ac` = Sprint 146, [PR #343](https://github.com/ravichavali/karmyq/pull/343), v11.119.0 |
| **Active editor** | Codex (Sprint 147 planning, 2026-12-01), taking over the clean shared Windows tree at `6c5b0a66`; one editor at a time |
| **Reviewer role** | A separate fresh Codex reviewer session, as requested by the maintainer; the planning author's self-audit does not count as this review |
| **Owned paths** | Planning: this handoff and the Sprint 147 spec/plan below. Retained Sprint 146 record: archive + BUG-110 status from `6c5b0a66`. Future implementation paths are enumerated in the plan; no other editor is assigned here |
| **Shared resources needed** | None allocated. The next sprint's version, merge slot, any ADR number, dependency work and demo-data operations each need their own maintainer yes |

## Links

- **Shipped record**: [archive/2026-11-30-sprint-146-expo-drift-SHIPPED-v11.119.0.md](archive/2026-11-30-sprint-146-expo-drift-SHIPPED-v11.119.0.md)
- **Spec**: [../../docs/superpowers/specs/2026-12-01-sprint-147-admission-consent-design.md](../../docs/superpowers/specs/2026-12-01-sprint-147-admission-consent-design.md)
- **Plan**: [../../docs/superpowers/plans/2026-12-01-sprint-147-admission-consent.md](../../docs/superpowers/plans/2026-12-01-sprint-147-admission-consent.md)
- **Sprint 147 PR**: none; planning stays on this branch for the product PR.

## Quick Start

1. Read [CLAUDE.md](../../CLAUDE.md) and this handoff. First checks:
   `git status -sb && git fetch origin && git log --oneline origin/master -3 && gh pr list`.
   Use separate checked commands in PowerShell if `&&` is unavailable. Confirm the branch and clean tree;
   master was `d9ae85ac` at planning. Reuse `agent/claude/sprint-147-planning`; never rebase.
   **Planning checkpoint**: the maintainer authorized a local planning-only commit despite the recorded failed
   check; retain normal git hooks. Dependency work remains unauthorized. Confirm the committed planning head
   with `git rev-parse HEAD` and the clean tree before reviewer takeover.
2. **Codex reviewer (read-only)**: read the spec and plan linked above, review the full branch diff and retain the
   Sprint 146 record. Return source-verified findings; do not edit or execute the plan. Report a moved master to
   the author for a merge commit before execution; a read-only reviewer does not perform that merge.
3. Recheck `gh run list --workflow expo-sdk-drift.yml --limit 3`. Run `46503746383` on `d9ae85ac` passed;
   the 2026-12-01 scheduled run was not listed at planning. If a later run is red, inspect its named rows first.
4. After independent review, author resolution and maintainer design approval, a fresh execution chat opens the
   plan and invokes `superpowers:executing-plans` (or `superpowers:subagent-driven-development` under serial editor
   ownership). There is no `/execute-plan` command. No product implementation in the planning/review chat.
5. Execution checkpoints: at most three tasks, and before a long suite/review, commit and update task state,
   actual SHA/evidence and what is being awaited here. The next executor reads this handoff, not inferred git history.

**Next unchecked task**: independent read-only Codex spec/plan review, then maintainer design approval.
Do not execute the product plan or dependency fixes yet; the red audit is an unresolved execution/release concern.

## Blockers and decisions

- **Pending**: independent spec/plan review and maintainer design approval; implementation tasks 1–11 are unchecked.
- **Decision (2026-12-01, maintainer)**: "Authorize a local planning-only commit with the failed audit recorded;
  dependency work remains unauthorized." This exception covers this local planning checkpoint only, with normal
  commit hooks; it authorizes no push, product implementation, dependency fix, weakened gate, merge or deploy.
- **Blocker (2026-12-01)**: final planning `/pre-commit-check` exited 1. Its `npm test` run reported 26 successful
  tasks (cached), 1 failed task (`@karmyq/tests#test`, uncached), elapsed 8m37.934s. The retained diagnostic root run
  reproduces dependency-audit failures in `sprint-75-security-gate.test.ts` and
  `sprint-123-audit-exemption-gate.test.ts`. Diagnostic `npm test --workspace=tests` exited 1: unit 10 suites /
  101 tests passed; regression 5 failed / 45 passed suites, 34 failed / 1064 passed tests (50 suites / 1098 tests).
  It ran uncached at parent `6c5b0a66` with the planning WIP, not a clean final planning commit; no reuse as green evidence.
  A direct read-only `npm audit --package-lock-only --json` exited 1 and reported 1 critical, 7 high, 10 moderate,
  1 low (19 total). Critical: `cross-spawn`, [GHSA-ghv9-86vm-4v8m](https://github.com/advisories/GHSA-ghv9-86vm-4v8m).
  High direct findings include `engine.io` GHSA-v775-f652-7rv6, `minimatch` GHSA-cf2h-pxjq-68xw, and `ws`
  GHSA-37g9-w4hg-h9qr; audit also reports affected parents. These are live audit observations on the unchanged
  lockfile, not a researched remediation or an approved dependency task. No exemption or dependency was edited.
  Maintainer authorization is required for dependency work. The planning-only local commit exception above
  permits saving these artifacts; it does not clear the failed checks. Nothing is pushed.
- **Diagnostic limitations (2026-12-01)**: the direct root diagnostic also reports
  `sprint-122-adr-060-code-scanning-gate.test.ts` failures where bash cannot open a Windows temp path
  (`C:Users...gate.sh`, backslashes lost), and `sprint-139-prepush-tdd-report.test.ts` failures running fixture
  `sh.exe scripts/install-hooks.sh`. The fifth failed suite, `sprint-123-git-hooks-installed.test.ts`, reports
  missing `basename`/`tr` in that fixture shell. These are additional observed failures, not dismissed checks or fixes.
  They were not debugged or changed in this planning-only session; no full-suite green claim is made.
- **Decision (2026-12-01, maintainer)**: plan all three goals proposed in the scope question: BUG-109,
  BUG-107 and deterministic last-slot winner orders. For BUG-107: retire direct-add with 410 and migrate fixtures
  and race coverage to supported admission paths. Pending-only direct-add and a replacement invitation endpoint
  were not selected. Generation's exact errors/transaction and test barrier design are planner proposals for review.
- **Live checks (2026-12-01)**: clean branch `agent/claude/sprint-147-planning` at `6c5b0a66`; fetched
  `origin/master` remains `d9ae85ac` (no merge needed); `gh pr list` returned no open PRs.
- **Drift re-check (2026-12-01)**: `gh run list --workflow expo-sdk-drift.yml --limit 3` returned
  [46503746383](https://github.com/ravichavali/karmyq/actions/runs/46503746383) as latest, success,
  created 2026-11-30T20:13:22Z. No December 1 run was listed. The earlier successful new-master run is
  independently confirmed with `gh run view`: head `d9ae85aca9270467d27a4eaca26bc435c6ca4be9`, completed success,
  updated 20:13:59Z. Today's scheduled run remains unobserved, not failed; do not dispatch a workflow just to fill it.
- **Decision (2026-11-25, maintainer)**: keep the now-inert `"@expo/cli": { "zod": "4.6.6" }` override as a guard
  for any `@expo/cli` that declares a runtime `zod ^3` (ADR-059 Sprint 146 note). Retiring it needs a
  dependency-lane yes.
- **Decision (2026-11-30)**: the release was approved ("Approved — merge PR #343 and deploy"), and the admin-override
  merge got its own "Yes, admin merge". Neither carries over to the next PR.
- **Decision (Sprint 145, 2026-11-23)**: D1 an active invitee gets a no-write 200; D2 an invitation promotes a pending
  applicant; D3 any live active member may admit someone to a private community. Shipped; do not re-debate.

## Planning verification and task status

- Spec + 11-task plan drafted; no implementation, dependency edit, version allocation, new ADR number,
  demo operation, push, PR, merge or deploy performed by this planning session.
- Fresh-context self-audit at base `6c5b0a66` plus the planning working diff: **2 findings fixed** — include the
  dormant shared direct-add wrapper in retirement scope, and reconcile the claim gate's derived helper-name
  expectation for generation. Verified at `packages/shared/api/client.ts:143` and
  `tests/regression/sprint-134-pr-k-claim-gate.test.ts:166`, `:272`. Read-only builder check found no further
  maintainer decision needed. This audit is not the requested independent Codex review.
- Author self-check also corrected citation offsets and the CI-only DB ordering (`ci.yml:3`): unavailable local
  DB proof stays owed through PR creation, then required exact-head integration CI must close it before merge.
- Planning verification: source citations re-opened; spec/plan/handoff critical notes checked for equality;
  `git diff --check` exit 0 on the planning diff. The failed final check tested parent HEAD `6c5b0a66` plus
  staged tree `bfb2f4859c0267092c60d871443028ef1b89a159`; this blocker/evidence note was added afterward.
  Local diagnostic logs: `%TEMP%/karmyq-sprint-147-root-tests.log`, `%TEMP%/karmyq-sprint-147-audit.json` (machine-local;
  the findings above are the portable record). No Sprint 147 implementation or integration result is claimed.

## Critical Implementation Notes

1. Reuse `agent/claude/sprint-147-planning`; keep Sprint 146 commit `6c5b0a66`. Fetch master and merge moved master with a merge commit; never rebase, force-push or create a worktree.
2. Generation uses one checked-out client for the membership lock, live-role read, code INSERT and sent-stat write; an absent lock result is always a refusal. Return success only after commit; destroy a failed-rollback client.
3. Direct-add is a no-write authenticated 410 tombstone. No fixture, product wrapper or capacity race may rely on it admitting a user.
4. The designated winner must be asserted in each order case. Test-only scoped database gates prove overlapping requests; retain separate community-row contention proof and clean up every gate on failure.
5. New service tests start in that service's tests/tdd and are explicitly promoted to regression. Root CI integration files end in .integration.test.ts; ignore-scripts disables automatic posttest promotion.
6. Author guides, CONTEXT, registry and existing ADR amendments, then regenerate landing docs explicitly; never hand-edit generated JSON or retain unrelated generator churn.
7. Version, merge slot, any new ADR number, dependency work and demo data operations each require a separate maintainer yes. This plan allocates none of them; independent Codex review precedes execution.

## Candidate inventory (carried forward; first three selected for Sprint 147)

- **[BUG-109](../../docs/BUGS.md) (security, untriaged).** Invitation generation mints codes for any community
  without a live-membership check and inflates `total_invitations_sent`
  (`services/social-graph-service/src/routes/invitations.ts:12-94`; the Sprint 145 acceptance side already refuses
  outsider-minted codes). The natural follow-up on the same surface.
- **[BUG-107](../../docs/BUGS.md).** Staff direct-add consent gap; deferred.
- **Last-slot winner order (BUG-110 follow-up).** The Sprint 145 last-slot races leave the winner to whichever
  trigger update runs first, so a green run proves only the branch that ran. The staff-add case's staff-win branch
  is not yet known to have run. Making each case run both winner orders would prove both branches every run.
- **Sprint 145 review candidates (not filed).** Guessable 4-hex invitation-code suffix; a refused acceptance lands
  on discovery without saying why; deferred minors (shared social-graph test builders, integration `as()` helper,
  `MEMBERSHIP_CHANGED` wording, untrimmed code lookup, `liveRole.ts` `db` doc placement).
- **Inert `@expo/cli` zod pin (Sprint 146).** `@expo/cli` 57.0.35 lists `zod` only as a devDependency, so the scoped
  override applies to nothing in this lock. Retiring it means removing the override, rewriting the sprint-131-d9
  zod case and adding an ADR-059 note, with a dependency-lane yes. Any bump that brings a runtime `zod ^3` back
  needs the Sprint 134 consumer check, and adding `expo-mcp` means checking its `zod`. A d9 tripwire (fail if the
  lock's `@expo/cli` gains a `zod` dependency) is an option.
- **Committed drift-splice tool (Sprint 146 /simplify).** Every Expo drift sprint (S131, S134, S146) re-types the
  closure, reverse-scan, splice and diff scripts from plan text. A committed, tested `scripts/` tool would end that.
- **`edgesOut` cwd gotcha (Sprint 146 /simplify).** Plain `npm ls --all` crashes from a lowercase `c:\` cwd and
  completes from `C:\`. It belongs in `docs/gotchas/` with a machine check (the `learned` skill).
- **Landing generator churn (pre-existing cause).** Every regeneration rewrites `architecture.json` (timestamp),
  `build.json` (sha, date, and `adrCount`, 99 tracked vs 104 counted) and `adr-010` (CRLF → LF). A one-off refresh
  or a generator fix would end the churn.
- **Ledger provenance (Codex review of #343).** Rows that named a commit for evidence taken before it existed were
  relabelled. Recording each run's `git rev-parse HEAD` (as `pcc*.head` did) when it runs would prevent the class.
- **Gotcha candidate (not filed).** A bare supertest request is a thenable without `.finally`; needs a
  `docs/gotchas/` entry with a machine check.
- **Pre-existing doc defects.** `tests/claude.md` says the TDD promoter "runs as root `posttest`", but `.npmrc`
  `ignore-scripts=true` stops npm from running it. The `docs/adr/README.md` ADR-059 index line still says the
  Sprint 128 amendment is "deployment pending". Earlier shipped archives (Sprint 145) use relative links one level
  too shallow for `archive/`.
- **Stale status headers (pre-existing).** `docs/BUGS.md` BUG-034, BUG-036 and BUG-037 still say "pending deploy";
  check each against its deploy before changing it.
- **CI image matrix.** `ci.yml` builds seven service images but not social-graph-service; deploys are unaffected
  (`scripts/deploy.sh` builds all on the server).
- **Parked `origin/lane/lanes-provenance`.** Design, PR-1 plan and lane file exist only on that branch; its old
  ADR-098 number is taken on master, so any ADR needs a fresh maintainer allocation.
- **Branches.** GitHub auto-delete is OFF. `agent/claude/sprint-145-planning` and `agent/claude/sprint-146-planning`
  (both merged) still exist on the remote; deleting them is the maintainer's call.
- **Carry-forward.** Governance rotation, revocation, delegation and opposition; close and expiry notifications;
  legacy member-handler error envelopes; mobile revival debt (BUG-041 blocks shipping the app); the demo
  platform-admin grant and smoke (separate authorization); Sprint 144 review minors.

## Verification references

- PR #343 merged 2026-11-30T18:59:20Z as squash `d9ae85ac` (observed 2026-11-30).
- [CI/CD 46490276078](https://github.com/ravichavali/karmyq/actions/runs/46490276078): success, 14/14 jobs, Deploy
  to Demo included; all nine services healthy; no migration applied (observed 2026-11-30).
- Open CodeQL alerts on master: 0 (observed 2026-11-30). #329 closed 2026-11-30T18:59:22Z.
- External probe 2026-11-30: `GET /` → 200; wrong-password `POST /api/auth/login` → 401 ADR-074 envelope.
- Expo drift gate on a tree identical to `d9ae85ac`, against the live map (2026-11-30): exit 0, the two registered
  jest divergences only. Daily run `46503746383` on new master passed; verified 2026-12-01. The December 1 run
  was not listed at this check (Quick Start step 3).
- Full evidence: the shipped archive linked above.

⚠️ **GitHub status goes stale.** Re-derive PR and deploy state before trusting anything here.
