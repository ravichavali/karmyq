# Sprint 147 — Admission authority and consent — SHIPPED v11.120.0

**Recorded**: 2026-12-02 by Codex at the maintainer's request. **Outcome**: shipped.
This post-merge record supersedes all pending/open status text in the historical snapshot below.

## Post-merge evidence (observed 2026-12-02)

- **Merge.** [PR #344](https://github.com/ravichavali/karmyq/pull/344) merged at **2026-12-02T18:59:58Z** as
  `d00212f81b2d8d326754b06ea645d00d9f608da4`. Root `package.json:3` at that SHA is **11.120.0**.
  The merged PR's [Validation ledger](https://github.com/ravichavali/karmyq/pull/344)
  carries the implementation/test evidence; the snapshot below preserves its review history.
- **Deploy recovery.** [CI/CD run 46948088521](https://github.com/ravichavali/karmyq/actions/runs/46948088521)
  on that merge SHA was rerun. Attempt 1 had 8 jobs: 5 success, Code Scanning Gate failure, and 2 skipped
  (Build Docker Images and Deploy to Demo). Attempt **2** concluded **success** with **14/14 jobs successful**,
  updated at **2026-12-02T19:42:46Z**. This was an observed rerun; this recording session did not trigger one.
- **Deploy to Demo** ([job 143721852304](https://github.com/ravichavali/karmyq/actions/runs/46948088521/job/143721852304))
  succeeded, **19:35:40Z–19:42:45Z**. Its health step succeeded at **19:42:42Z–19:42:44Z** and logs name all nine
  services healthy: auth, community, request, reputation, notification, messaging, cleanup, geocoding and
  social-graph. Migrations were already applied; the log reports the database up to date.
- **CodeQL #659.** [Alert #659](https://github.com/ravichavali/karmyq/security/code-scanning/659),
  `js/request-forgery`, is the recurring browser API-client false positive at
  `apps/frontend/src/lib/api.ts:231` (`communityApi.get` in `getMembers`). Maintainer `ravichavali` dismissed it
  as **false positive** at **2026-12-02T19:30:51Z**. No dismissal was made by this recording session.
  Master has **0 open alerts** (`state=open&ref=refs/heads/master&per_page=100`); master CodeQL analysis
  ids **2300092113** and **2300084031** both name merge SHA `d00212f8` and report no analysis error.
- **Recurrence warning for the next product PR.** A PR editing `apps/frontend/src/lib/api.ts`, including code
  above a previously flagged line, can re-raise dismissed request-forgery alerts on **master**, despite green PR
  checks. Always read master alerts after merge; surface any recurrence for maintainer dismissal, then rerun the
  failed pipeline jobs and verify the full job count and deploy. Do not assume a dismissal survives an edit.
  For this occurrence, `git diff d9ae85ac d00212f8 -- apps/frontend/src/lib/api.ts` shows that the flagged
  `getMembers` call at line 231 was unchanged: the retired `addMember` wrapper immediately below was replaced
  with comments. A line-shift-only cause is **UNVERIFIED**; no fingerprint mechanism is asserted here.
- **External smoke probe** at **2026-12-02T22:04:22Z**, from the Windows host via node `fetch`:
  `POST https://karmyq.com/api/auth/login`, JSON body with deliberately invalid credentials, returned **401**
  with `success:false`, `message:"Invalid email or password"`, `error:"UNAUTHORIZED"` (ADR-074 envelope).
  This proves the public login error path; no authenticated invitation or direct-add smoke test was performed.
- **Bug records.** BUG-107 and BUG-109 are deployed in [docs/BUGS.md](../../../docs/BUGS.md).
  BUG-110's deterministic winner-order follow-up shipped in the same PR; its stale pending-CI note is reconciled.
- **Bundling.** These records live on `agent/codex/next-product`, cut from fetched `origin/master` `d00212f8`.
  Include them in the **next product PR**, including the #659 dismissal in its Security dismissals section.
  No standalone documentation PR or master push: this avoids a second deployment for post-merge paperwork.
  At reconciliation, `gh pr list --state open` returned no open PRs.

## Remaining candidates

Sprint 147's selected work is shipped. BUG-111 remains open in `docs/BUGS.md`; no next product scope is selected.
The historical Candidate inventory below preserves the other backlog items, not a new authorization or an
assertion that their status was rechecked. The next executor must verify any candidate before planning it.

---

## Pre-merge snapshot — Sprint 147 execution (historical, superseded by the shipped record above)

**Date**: 2026-12-01
**Status**: **[PR #344](https://github.com/ravichavali/karmyq/pull/344) is open** from `agent/claude/sprint-147-planning`.
Tasks 0–10 are done. The execution chat stopped once the PR was open.
- Task 0 + residuals: npm audit at 0 findings.
- BUG-109: generation locked to live membership.
- BUG-107: direct-add retired with 410.
- Fixtures enroll by acceptance; deterministic last-slot orders.
- Docs, and all four gates.

Real-DB proof **passed** at `3866592f`. CI run 46802824933 had Integration Tests success: 35 suites / 781 tests,
all 12 order cases, 4 helper controls and 39 Sprint 147 cases. The run's only failure was the Code Scanning Gate on
CodeQL #657/#658, test-only mounts that the maintainer dismissed as "used in tests" at 04:22Z. After that, Codex's
review produced 3 P2 findings, all fixed with RED→GREEN tests, and the version was bumped to **v11.120.0**
(maintainer allocation). At the review-fix head `3942cd6e`, every CI run is green and Codex's re-review found no
new findings (see *Codex re-review*). Merge, deploy (Task 11) and demo operations remain the maintainer's. Merge
deadline: **2026-12-07 18:56:43 PT**.
Goal: close BUG-109 generation authorization and BUG-107 direct-add consent, and prove both winner
orders of the supported Sprint 145 last-slot races.

**Previous sprint**: Sprint 146 shipped v11.119.0. Its post-merge record at `6c5b0a66` remains on this branch and
rides with the next product PR (never a docs-only master push). No Sprint 147 product code changed in planning.

## Ownership and base

| Field | Value |
|---|---|
| **Branch** | `agent/claude/sprint-147-planning`, cut from `origin/master` `d9ae85ac` (fetched 2026-11-30) |
| **Base** | `origin/master` `d9ae85ac` = Sprint 146, [PR #343](https://github.com/ravichavali/karmyq/pull/343), v11.119.0 |
| **Active editor** | Claude (Sprint 147 execution, from 2026-12-01; maintainer: "Claude holds the development lane."), taking over the clean shared Windows tree at `cd3cc038`; Codex planned the sprint and reviews it; one editor at a time |
| **Reviewer role** | Planning: Claude reviewed `1a7ddfc1` and verified `36f73258` (below). Execution: Codex (non-author) reviews PR #344 read-only |
| **Owned paths** | Planning: this handoff and the Sprint 147 spec/plan below. Retained Sprint 146 record: archive + BUG-110 status from `6c5b0a66`. Future implementation paths are enumerated in the plan; no other editor is assigned here |
| **Shared resources needed** | None allocated. The next sprint's version, merge slot, any ADR number, dependency work and demo-data operations each need their own maintainer yes |

## Links

- **Shipped record**: [archive/2026-11-30-sprint-146-expo-drift-SHIPPED-v11.119.0.md](2026-11-30-sprint-146-expo-drift-SHIPPED-v11.119.0.md)
- **Spec**: [../../docs/superpowers/specs/2026-12-01-sprint-147-admission-consent-design.md](../../../docs/superpowers/specs/2026-12-01-sprint-147-admission-consent-design.md)
- **Plan**: [../../docs/superpowers/plans/2026-12-01-sprint-147-admission-consent.md](../../../docs/superpowers/plans/2026-12-01-sprint-147-admission-consent.md)
- **Sprint 147 PR**: [#344](https://github.com/ravichavali/karmyq/pull/344) (opened 2026-12-01, head branch
  `agent/claude/sprint-147-planning`; bundles the Sprint 146 shipped record `6c5b0a66`).

## Quick Start

1. Read [CLAUDE.md](../../../CLAUDE.md) and this handoff. First checks:
   `git status -sb && git fetch origin && git log --oneline origin/master -3 && gh pr list`.
   Use separate checked commands in PowerShell if `&&` is unavailable. Confirm the branch and clean tree;
   master was `d9ae85ac` at planning. Reuse `agent/claude/sprint-147-planning`; never rebase.
   **Planning checkpoint**: the maintainer authorized a local planning-only commit despite the recorded failed
   check; retain normal git hooks. Dependency work remains unauthorized. Confirm the committed planning head
   with `git rev-parse HEAD` and the clean tree before role takeover.
2. **Maintainer design approval: DONE (2026-12-01)**, with the Task 0 dependency-lane yes; quoted in Blockers and
   decisions. It assigns no release resources (version, merge slot, new ADR number, demo operations).
3. Recheck `gh run list --workflow expo-sdk-drift.yml --limit 3`. Run `46503746383` on `d9ae85ac` passed;
   the 2026-12-01 scheduled run was not listed at planning. If a later run is red, inspect its named rows first.
4. **Tasks 0–10 DONE; PR #344 open.** Next, in this order:
   1. DONE at `3942cd6e`: `gh pr checks 344` exit 0, and every run concluded success with its full job count.
      Re-check at the current head, because this handoff commit moves it.
   2. DONE: Integration Tests at `3942cd6e`, 35 suites / 781 tests, closes the CI-owed proof for Tasks 5, 6 and 8.
   3. DONE: Codex re-review of `3942cd6e`, no new findings; all three earlier P2 findings resolved.
   4. Release version: allocated as **v11.120.0** and bumped.
   5. **NEXT: the maintainer decides on the merge (Task 11).** The PR is BLOCKED only on `REVIEW_REQUIRED`, which
      this single-account repo cannot satisfy, so the path is an explicitly authorized admin merge naming the head.

   Before merge, re-run `npm audit --package-lock-only --audit-level=high` and `node scripts/audit-exemptions.js`
   (advisories publish mid-flight). Also re-read the three upstream repository advisory lists named in ADR-059's
   Sprint 147 amendment. The PR must merge by **2026-12-07 18:56:43 PT (PST; 2026-12-08T02:56:43Z)**; otherwise
   return sequencing to the maintainer.
5. Execution checkpoints: at most three tasks, and before a long suite/review, commit and update task state,
   actual SHA/evidence and what is being awaited here. The next executor reads this handoff, not inferred git history.
   Separately, reassess/report SLA risk **after Task 4 or by 2026-12-04 12:00 PT, whichever comes first**, and
   sooner if the schedule slips. Catch up on a due checkpoint at session resume. If timely merge is at risk,
   pause product work and ask the maintainer whether to split the security fix out; record the forecast/decision.

**Next unchecked task**: **Task 11** (merge + deploy, maintainer-gated). Both of its preconditions are met at
`3942cd6e`: a green CI run on all jobs, and Codex's clean re-review. The pre-merge advisory rechecks are clean too
(see *Codex re-review*). The only remaining step is the maintainer's explicit admin-merge authorization naming the
current head, after its CI is green. The version v11.120.0 is bumped. Tasks 0–10 are done; see *Codex review of
PR #344* and *Task 10 checkpoint*. Per the maintainer (2026-12-01, below), execution
continues through push + PR creation and stops there; merge, deploy and demo operations remain unauthorized.
Execution ledger (git-ignored, machine-local):
`.superpowers/sdd/2026-12-01-sprint-147-admission-consent/progress.md`; this handoff is the portable record.

## Blockers and decisions

- **Decision (2026-12-01, maintainer; execution start)**, verbatim:

  > Design approved; dependency-lane yes for Task 0

  > Claude holds the development lane.

  Design approval covers the revised spec and plan at `cd3cc038`. The dependency-lane yes covers Task 0 only.
  Claude is the only editor on this branch; Codex planned the sprint and reviews it. The executor stops after
  Task 0 and waits for the maintainer's go before Task 1. No push, PR, version bump, merge or demo operation is
  authorized by these decisions.

- **Decision (2026-12-01, maintainer; Claude review finding 1 / N3)**: exact answer in this chat:

  > Bundle it as Task 0 and the first implementation commit on this branch, provided the PR can merge by December 8 (recommended)

  That confirms the decision's provenance without a new permission request. The binding operational merge
  condition is **2026-12-07 18:56:43 PT (PST; 2026-12-08T02:56:43Z)**, resolving the quote's calendar-only
  wording against the advisory SLA (N1). This selects the sequence only; before execution require maintainer
  design approval and an explicit dependency-lane assignment/yes. If the binding merge condition cannot be met,
  stop and return sequencing to the maintainer. No version, merge slot, new ADR number or demo operation is allocated.
  GitHub advisory API publication timestamps were verified for the four direct critical/high GHSAs named below:
  all are 2026-12-01 UTC. The earliest, engine.io at 02:56:43Z, reaches seven days at 2026-12-08T02:56:43Z
  (**2026-12-07 18:56:43 PT, PST**). This is the timestamp in every operative merge condition. API reads did not
  research or select dependency versions.
- **SLA risk checkpoint (N2)**: after Task 4 or by **2026-12-04 12:00 PT**, whichever comes first, report Task 0
  status, remaining product/CI/review/approval work, forecast merge time and uncertainty to the maintainer and
  record them here. Check at every session resume for a due checkpoint, or earlier if the forecast worsens.
  If timely merge is at risk, pause product work for the maintainer's decision on splitting out the fix.
- **Decision (2026-12-01, maintainer; after the Task 0 report)**, verbatim:

  > Bundle the residuals as a second commit, then go Task 1
  >
  > Why are we stopping after each task? Isn't the idea to stop after PR creation?

  The first line is the dependency-lane yes for the glob/terser/node-forge residuals (done at `1b3653b7`). The
  executor (Claude) read the second as: run Tasks 1–10 continuously, including the push and PR creation, then stop
  once the PR is open. Plan Task 10 forbids inferring a release number, so **no version bump** is included; it waits
  for the maintainer's allocation. Merge, deploy (Task 11) and demo operations stay with the maintainer. The step-5
  stop after Task 0 came from the kickoff prompt.
- **Decision (2026-12-02, maintainer)**, verbatim: "Use v11.120.0 for the version bump". It is applied in the
  root `package.json` and the `package-lock.json` root entries; nothing else carries the version.
- **Decision (2026-12-02, maintainer, recorded from GitHub)**: CodeQL #657 and #658 (`js/missing-rate-limiting`)
  were dismissed as "used in tests". They are the test-only Express mounts at
  `tests/integration/sprint-147-admission-consent.integration.test.ts:255-256`, the same pattern as the Sprint
  144/145 files. Later edits keep those two lines unmoved, so the dismissals still match.
- **Pending**: Tasks 0, 0b (residuals) and 1–10 complete; Task **11** (merge/deploy) unchecked and maintainer-gated.
- **Decision (2026-12-01, maintainer)**: "Authorize a local planning-only commit with the failed audit recorded;
  dependency work remains unauthorized." This exception covers this local planning checkpoint only, with normal
  commit hooks; it authorizes no push, product implementation, dependency fix, weakened gate, merge or deploy.
- **Blocker (2026-12-01)**: final planning `/pre-commit-check` exited 1. Its `npm test` run reported 26 successful
  tasks (cached), 1 failed task (`@karmyq/tests#test`, uncached), elapsed 8m37.934s. The retained diagnostic root run
  reproduces dependency-audit failures in `sprint-75-security-gate.test.ts` and
  `sprint-123-audit-exemption-gate.test.ts`. **The project red baseline is the dependency audit only**
  (Claude review finding 2, 2026-12-01). Claude reports the three unchanged fixture suites **not reproduced in
  Git Bash** at `1a7ddfc1`: 3 suites / 45 tests, exit 0. The earlier PowerShell diagnostic's
  shell/temp-path and hook-fixture errors are local verification limitations, not additional project-baseline
  defects or proposed Sprint 147 work. No fixture test pass is inferred from this correction.
  A direct read-only `npm audit --package-lock-only --json` exited 1 and reported 1 critical, 7 high, 10 moderate,
  1 low (19 total). Critical: `cross-spawn`, [GHSA-ghv9-86vm-4v8m](https://github.com/advisories/GHSA-ghv9-86vm-4v8m).
  High direct findings include `engine.io` GHSA-v775-f652-7rv6, `minimatch` GHSA-cf2h-pxjq-68xw, and `ws`
  GHSA-37g9-w4hg-h9qr; audit also reports affected parents. These are live audit observations on the unchanged
  lockfile, not a researched remediation or an approved dependency task. No exemption or dependency was edited.
  Maintainer authorization is required for dependency work. The planning-only local commit exception above
  permits saving these artifacts; it does not clear the failed checks. Nothing is pushed.
- **Decision (2026-12-01, maintainer)**: plan all three goals proposed in the scope question: BUG-109,
  BUG-107 and deterministic last-slot winner orders. For BUG-107: retire direct-add with 410 and migrate fixtures
  and race coverage to supported admission paths. Pending-only direct-add and a replacement invitation endpoint
  were not selected. Generation's exact errors/transaction and test barrier design are planner proposals for review.
- **Live checks (2026-12-01, N1–N5 follow-up)**: clean branch `agent/claude/sprint-147-planning` at `36f73258`; fetched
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

## Task 0 checkpoint (2026-12-01, Claude, Windows box)

**Commit `02fc15bc`** (`fix(security): Sprint 147 Task 0 …`), parent `dce336d0` (handoff decision record), on
`agent/claude/sprint-147-planning`; normal hooks ran (feedback-loop advisory only). Not pushed. Files:
`package.json` (4 override values), `package-lock.json` (9 nodes spliced, 1 extraneous node removed),
`tests/regression/sprint-131-d9-security-overrides.test.ts`, `docs/adr/ADR-059-dependency-security-gate.md`
(Sprint 147 amendment, the full record), `docs/adr/README.md`, and the regenerated landing
`concepts/adr-059-dependency-security-gate.json`.

| Package | Lock before → after | Why that version |
|---|---|---|
| `cross-spawn` | 7.0.6 → 7.1.2 | GHSA-ghv9 (critical) + repository GHSA-w3gc (high, < 7.1.1, not yet in the global DB); 7.1.2 fixes a 7.1.0 Windows regression |
| `engine.io` | 6.6.11 → 6.6.13 | GHSA-v775 (high) + repository GHSA-c8pq (high, < 6.6.13, not yet in the global DB) |
| `ws` | 8.21.0 → 8.23.0 hoisted; four 7.x copies → 7.5.14; extraneous mobile `@expo/cli` copy (8.21.1) removed | GHSA-37g9 (high) |
| `minimatch` (+ `@isaacs/nonrecursive-glob-match` 1.0.3 → 1.1.0) | 11.0.3 → 11.0.10 | GHSA-cf2h (high), two moderates, repository GHSA-3924 (low) |

Overrides: `engine.io` `.` → 6.6.13; scoped `ws` under `engine.io`/`engine.io-client`/`socket.io-adapter` →
8.23.0; `minimatch` floor → `>=11.0.10`. Preserved: the `@expo/cli` zod guard, 26 `libc` nodes, 129 `os`/`cpu`
nodes; no root dependency, exemption or registry change.

| Check (all at the Task 0 working tree, committed unchanged as `02fc15bc`) | Result |
|---|---|
| CI npm version, from run 46490276078 "Environment details" (all 5 jobs) | **npm 11.19.1**, Node 24.22.3 (local Node 24.11.1; PATH npm 10.8.2 unused for proof) |
| `npm audit --package-lock-only --json` before / after | exit 1 / exit 1: 1C 7H 10M 1L → **0C 0H** 10M 1L (residual moderates/low only) |
| `node scripts/audit-exemptions.js` | **exit 0**, "ADR-059 gate clean: 0 high/critical" |
| Reference: scratch copy of all workspace manifests + lock, `npx -y npm@11.19.1 update cross-spawn engine.io ws minimatch @isaacs/nonrecursive-glob-match --package-lock-only` | exit 0; vs base: 0 added/removed, 0 key-order changes, 10 nodes changed = the 9 targets + `deepmerge` `dev` flag (not taken) |
| Registry parity (`npm view <pkg>@<ver> --json`, map fields sorted) on the 9 spliced nodes; negative control on a tampered copy | 9/9 OK, exit 0; tampered → MISMATCH, exit 1 |
| `npx -y npm@11.19.1 ls --all --package-lock-only` HEAD vs working tree (scratch copies) | both exit 1 with identical problem lists (64 lines; pre-existing UNMET optional/peer + invalid `color-string`/`ms`/`picomatch`/`@emnapi/*`); targeted `npm ls` of the 9 packages: same tree shape (87 lines), only target versions move |
| `npx -y npm@11.19.1 ci` from `C:\` cwd (a first run from a lowercase `c:\` cwd also exited 0 and was superseded) | **exit 0**, 1699 added, ~4 min; lock/manifest sha256 unchanged after |
| Installed tree: `npm ls --all` (actual) | exit 1: only the known `color-string`, `ms`, `picomatch` invalid + `@react-native/metro-config` missing; target versions verified on disk |
| d9 test RED: HEAD manifest+lock (backed up, restored, sha256 verified) | **7 failed** / 9 passed (the seven new/raised cases) |
| GREEN: d9 + sprint-75 + sprint-123 + sprint-128 + workspace-declarations + dependabot-security-only, `--no-cache` | exit 0, 6 suites / 124 tests; re-run by `task-done` at `02fc15bc`: same |
| `npm run type-check` for shared, auth, community, messaging, mobile (CI's Lint & Type Check set) | all exit 0 |
| `node scripts/expo-divergences.js` | exit 0 (2 registered jest divergences) |
| `npx turbo run test --force` (unit + regression, all workspaces), 22:32–22:41Z | **exit 0**, 27/27 tasks, **0 cached**, 9m0.7s; 397 suites / 5039 tests passed, 0 failed (8 skipped, 6 todo pre-existing) |
| `npm run analyze:services` | exit 0; `dependency-graph.md`/`impact-analysis.md`/`version-drift.md` unchanged (service graph has no npm versions) |
| `cd apps/landing && npm run generate-docs` | exit 0; kept `adr-059` JSON; reverted `architecture.json`/`build.json` metadata and `adr-010` (CR-only, 107 escapes) after the last test run |
| `npm run feedback:check` (staged) | ADR README index (done); status unchanged (Implemented) |

**Limitations.** Windows only; no CI run, because nothing is pushed. The integration tier was not run (no local
DB), and `posttest`/TDD promotion did not run (`ignore-scripts`). Actual-tree `npm ls` has no before-image: only
lock-only before/after was compared. Behavioural checks for the Windows `cmd.exe` changes in cross-spawn 7.1.x
were limited to the suites above. The three repository advisories were absent from the global DB at check time
(`gh api /advisories/<id>` 404; `?affects=` empty, with a positive control that returned hits for old versions).
No `/simplify`, `/code-review` or `/security-review` has run yet (Task 9 covers the branch).

**SLA risk checkpoint**: not yet due (after Task 4 or 2026-12-04 12:00 PT). Task 0 ran from the decision commit
`dce336d0` (14:05:36 PT) to `02fc15bc` (14:42:01 PT) on 12-01. Tasks 1–11, CI-only integration proof, review and
approval remain.

## Codex review of PR #344 at `3866592f` (2026-12-02) — three P2 findings, all fixed

Each finding was verified against the source before it was fixed.

| # | Finding (verbatim excerpt) | Verdict | Fix | Proof |
|---|---|---|---|---|
| 1 | "An unlock failure can hang the admission helper." `admissionOrder.ts:92` | CONFIRMED: `:92` cleared `held[i]` before the `:93` unlock, so a failed unlock in the main path made the `finally` skip that gate, and `allSettled` waited forever | `held[i]` clears only after a successful unlock. Cleanup destroys any gate it cannot unlock, which ends the session lock, before settling requests | New `tests/regression/sprint-147-admission-order-cleanup.test.ts` (in-memory pool, the helper's real code): winner and loser unlock failures. RED: still pending after 3 s. GREEN: settles, the barrier is destroyed, no waiters or holders remain, schema dropped. A control case covers the normal path |
| 2 | "The generation/removal test leaks its gate on failure." `…integration.test.ts:509` | CONFIRMED: the `finally` returned the gate client to the pool still holding its session lock, then queued the removal's ROLLBACK behind an UPDATE blocked on generation, which was blocked on the gate | Track `gateHeld`. The `finally` unlocks the gate, or destroys it if the unlock fails, before settling requests, then rolls back the removal last | Compile check plus the green path in CI. **No failure-path test**: the code lives in a DB-only integration callback (see below) |
| 3 | "Failed fixture undo still hides partial enrollment." `index.ts:443` | CONFIRMED: a failed leave logged and returned `false`, and exceptions after acceptance fell into a `catch` that returned `false` | By phase: errors before acceptance return `false`. An acceptance lost in transit throws ("membership unknown"). After acceptance, a refused or lost role step is undone by the user's own leave, and a failed undo throws ("still an active member") | New `tests/regression/sprint-147-fixture-enrollment-compensation.test.ts`, with the real fixture against a local Express fake: RED 4 failed, GREEN 7/7 |

The review's CI statement was checked live. Run 46802824933 concluded failure with 8 jobs: 5 success, 1 failure (Code
Scanning Gate), 2 skipped (deploy). Integration Tests: success. By the time of this check, #657 and #658 had been
dismissed by the maintainer, and the PR ref had 0 open alerts.

## Codex re-review of PR #344 at `3942cd6e` (2026-12-02) — no new findings

Codex (read-only): "No new findings at `3942cd6e`. All three previous P2 findings are resolved." It ran both new
regression files locally (10/10). It also confirmed that v11.120.0 changes only the manifest version and the lockfile's two root
version fields.

Claude checked the same head live:

- **CI/CD Pipeline** run 46812274093: success, 14 jobs (13 success; Deploy to Demo skipped, as on every PR). That
  includes Integration Tests (35 suites / 781 tests, all four admission suites PASS), the Code Scanning Gate and the
  Security Audit.
- **Other runs:** Tests 46812274177 success, 3 jobs. CodeQL 46812269147 success, 2 jobs. PR Contract success.
- **Alerts:** 0 open code-scanning alerts on `refs/pull/344/merge`.
- **Branch:** 0 commits behind `origin/master` `d9ae85ac`, and #344 is the only open PR. The last master deploy run
  (46490276078, `d9ae85ac`) completed successfully, so no deploy is in flight.

**Pre-merge advisory recheck** (Quick Start step 4), at 2026-12-02 on this tree:

- `npm audit --package-lock-only --audit-level=high` exit 0, and 0 findings at every severity.
- `node scripts/audit-exemptions.js` exit 0.
- Upstream repository advisories published since 2026-11-25:
  - moxystudio/node-cross-spawn: w3gc, m6qr, ghv9.
  - socketio/socket.io: c8pq, v775.
  - isaacs/minimatch: 3924.
  - isaacs/node-glob: c6wh.

  None is new since the fix. Every lock copy sits at or above the patched versions: cross-spawn 7.1.2, engine.io
  6.6.13, minimatch 11.0.10, glob 14.0.7, ws 8.23.0 plus 4 × 7.5.14, terser 5.51.4, node-forge 1.4.4.

## Task 10 checkpoint — final check, push, PR (2026-12-01/02, Claude)

- **Final check:** `bash scripts/pre-commit-check.sh` ran three times at parent `6ef60041`.
  - Run 1, staged tree `15b69984`: npm test passed, then exit 1 on landing churn, including the real
    social-graph-service JSON sync, which was kept.
  - Run 2, `702c0693`: npm test passed, then exit 1 on metadata/CRLF churn only.
  - Run 3, `702c0693`: exit 0, a Turbo replay of about 4 minutes.

  The script hides npm test counts. `702c0693` is the tree of commit `1839fbd4`.
- **Push (same HEAD `1839fbd4`):** the pre-push hook ran unit + regression, 27/27 tasks, exit 0 (26 cached,
  `@karmyq/tests` fresh). Integration was skipped (no DB). The report-only TDD tier has 4 red workspaces, all older
  untouched WIP files: social-graph sprint-66/67/68/100 and community sprint-67/100, verified directly.
- **process-reviewer** (head `1839fbd4`): **FAIL**, docs-only.
  - B1: fill the ledger. Done in the PR body.
  - B2: the handoff contradicted itself. Fixed here.
  - Non-blocking N1–N5:
    - N1: a fixture integration case for the real `already_member` path.
    - N2/N5: the service READMEs.
    - N3: a seeder comment.
    - N4: present-tense ADR-106 wording, ADR index lines, and spec/plan status lines.

  All fixed in the commit that records PR #344. The reviewer confirmed that the code, tests and same-HEAD evidence
  are sound.
- **PR [#344](https://github.com/ravichavali/karmyq/pull/344)** was opened 2026-12-02 from `1839fbd4`. The template
  is filled, Lane is `claude`, and there is no version bump. Dependabot alerts #192/#193/#194 on master are fixed by
  this lock. The PR body ledger gains the pre-push row for the head that records this checkpoint.

## Task 9 checkpoint — SDLC gates (2026-12-01, Claude)

- **/simplify** (head `c9917361`): four angle agents. Reuse and simplification hit the account's 5-hour subagent
  limit, so those two angles were done as a native self-pass. Applied at `4f6d3bda`:
  - `resolveGenerationCommunity` delegates to `resolveCommunityContext`;
  - `ROLES` is unexported;
  - the RED-phase lazy-require shim is gone.

  Skipped, with reasons in the ledger:
  - fewer generation statements (spec'd, test-pinned sequence);
  - a shared error base class (outside the diff);
  - the fixture signature (plan interface);
  - a repo-wide UUID helper;
  - the tombstone 401 (spec).
- **/code-review high** (head `4f6d3bda`), 5 findings, resolved at `6ef60041`:
  - **important**: the fixture returned `false` while the user was active after a refused role PUT. It now undoes by
    the user's own leave.
  - **nit**: stale BUG-109 text in the social-graph CONTEXT. Fixed.
  - **nit**: a failed enrollment leaves an unused code. Documented.
  - **nit**: the legacy service-tier `invitations.test.ts` fails. Kept deferred per the approved spec.
  - **pre-existing**: non-ASCII names cannot generate. Logged as **BUG-111**.
- **/security-review** (head `6ef60041`): no HIGH/MEDIUM finding with confidence ≥ 7. Checked: SQL injection,
  authorization including the lock/role window, header abuse, JWT handling and data exposure. Pre-existing note: the
  4-hex code suffix (16 bits; the validate endpoint is rate-limited). Not introduced here.
- **Task 10 checks so far** (head `6ef60041`): `origin/master` still `d9ae85ac`, no open PRs. Social-graph,
  community and frontend `tsc --noEmit` plus the shared `type-check` all exit 0. `git grep addCommunityMember|
  communityService.addMember` finds docs only, no code definition or caller.

## Tasks 5–8 checkpoint (2026-12-01, Claude, Windows box)

| Task | Commit | Evidence |
|---|---|---|
| 5 fixtures | `97811533` | `CommunityFactory.addMember(c, user: TestUser, adminToken, role)` = generate as admin → accept as target → staff PUT only for moderator/admin. `already_member` is not enrolled; `outsider` is rejected; `TestScenario.setupBasic` throws on failure; both volumeSeeder calls pass the TestUser. New root integration file part 1 (8 cases). RED was TS2345 (old string signature) |
| 6 order | `189e6771` | `tests/helpers/admissionOrder.ts` (per-call schema + scoped BEFORE INSERT/UPDATE gate trigger + two advisory barriers); Sprint 145 suite: 4 helper controls + 6 pairs × 2 winners = 12 named cases; contention tests kept; `lastSlot` loses its 201 parameter |
| 7 docs | `aa49b025` | admin + joining guides; ADR-102 (locked generation) and ADR-106 (decision 10 retired) amendments; index lines unchanged (not misdescribing) |
| 8 docs/proof | `c9917361` | both CONTEXTs, registry, BUGS (107/109 fixed pending deploy; 110 follow-up note), integration part 2 (context, authority matrix, concurrency, removal both orders with observed locks, scoped forced stats failure + log, forced collisions 1/3, retirement via real auth), landing regenerated (8 JSON kept, churn reverted); doc drift 41/41; license + event-route gates 42/42; `analyze:services` no change; `generate-service-context.js` output reverted (unrelated drift) |

**Owed to PR CI (no local PostgreSQL):** every real-DB case in `sprint-147-admission-consent`, the Sprint 145
helper/order cases and the edited Sprint 132/144/145 integration cases. Locally they are compile-checked under
ts-jest only (4 files, 189 tests discovered; a planted-type-error negative control fails as it should). Tasks 5, 6
and 8 are not verified until the PR's exact-head Integration Tests job passes.

## SLA risk checkpoint (after Task 4; 2026-12-01 15:25 PST) — NOT AT RISK

- **Task 0 status**: done at `02fc15bc` (+ residuals `1b3653b7`); local audit 0 findings. Nothing is pushed yet.
- **Done**: Tasks 0–4. Task 3 `51b36f41` (retirement tests RED), Task 4 `54041514` (410 tombstone; wrappers
  removed; Sprint 132/144/145 tests reconciled; community-service 35 suites / 582 pass; integration files
  compile-checked only).
- **Remaining**: Task 5 (fixture enrollment via acceptance), Task 6 (deterministic last-slot order helper and 12
  cases, the largest), Task 7 (guides/ADR amendments), Task 8 (CONTEXT/registry, new real-DB integration file,
  landing regen), Task 9 (/simplify, /code-review, /security-review), Task 10 (pre-commit check, version bump,
  push, PR). All integration proof (Tasks 4–6, 8) is CI-only: the first DB run is the PR's CI.
- **Forecast**: PR open on 2026-12-02 (PT); CI ~15 min per round. The main uncertainty is integration fix
  rounds with no local DB (the Task 6 barrier helper is new code proven only in CI), plus the Codex review and the
  maintainer's merge. Expected merge 2026-12-03 to 12-05, leaving 2+ days before **2026-12-07 18:56:43 PT**.
- **Trigger to re-raise**: if the PR is not open by 2026-12-04 12:00 PT, or CI integration still fails after
  two fix rounds, report again and offer to split the security commits into their own PR.

## Tasks 0b–2 checkpoint (2026-12-01, Claude, Windows box)

| Task | Commit | Evidence (command → result) |
|---|---|---|
| 0b residuals | `1b3653b7` | glob 14.0.3 → 14.0.7 (override `>=14.0.2` → `^14.0.6`, bounded: glob 15.0.0 shipped 11-30), terser 5.48.0 → 5.51.4, node-forge 1.4.3 → 1.4.4; ADR-059 amendment extended. `npx -y npm@11.19.1 ci` (`C:\`) exit 0, lock unchanged; lock-only `npm ls` problems identical; `npm audit` **0 findings** exit 0; `audit-exemptions.js` exit 0; d9 RED 3 → GREEN (6 suites / 125); `npx turbo run test --force` 27/27, **0 cached**, 10m18s, 5040 passed / 0 failed |
| 1 | `1d1a39f8` | New `services/social-graph-service/tests/tdd/sprint-147-invitation-generation.test.ts` + generation statements in `tests/helpers/fakeInvitationDb.ts`. RED: 39 failed / 8 passed (the 8 are success pairs the old handler meets; 0 harness errors). Existing social-graph unit+regression 30 suites / 276 passed |
| 2 | `78cb2154` | New `src/services/invitationGeneration.ts`; route delegates; acceptance comment updated. Generation test GREEN 47/47, then `git mv` to `tests/regression/` and rerun 47/47; social-graph unit+regression 31 suites / 323 passed; `tsc --noEmit` exit 0; root claim gate 17/17 **unchanged** (worker not exported, like acceptance) with the new file tracked, and a negative control (un-awaited `getLiveRole`) failing at `invitationGeneration.ts:72` |

Transport fact (scratch probe, Node 24.11.1): node:http trims a header value's surrounding whitespace, so a
whitespace-only `X-Community-ID` arrives as `''` (absent → JWT hint), and duplicates arrive comma-joined. The spec's
whitespace/array 400 is therefore proven on the exported `resolveGenerationCommunity` with synthetic input.
Limitations: no CI, no integration tier yet (Task 8 adds the real-DB file; proof comes from PR CI). Expo drift:
latest run is still 46503746383 (success, 11-30); no December 1 run is listed (unobserved, not green).

## Planning verification and task status

- Spec + 12-task plan (0–11) revised; no implementation, dependency edit, version allocation, new ADR number,
  demo operation, push, PR, merge or deploy performed by this planning/review-response session.
- Fresh-context self-audit at base `6c5b0a66` plus the planning working diff: **2 findings fixed** — include the
  dormant shared direct-add wrapper in retirement scope, and reconcile the claim gate's derived helper-name
  expectation for generation. Verified at `packages/shared/api/client.ts:143` and
  `tests/regression/sprint-134-pr-k-claim-gate.test.ts:166`, `:272`. Read-only builder check found no further
  maintainer decision needed at that initial draft. This historical self-audit is distinct from Claude's later review.
- Author self-check also corrected citation offsets and the CI-only DB ordering (`ci.yml:3`): unavailable local
  DB proof stays owed through PR creation, then required exact-head integration CI must close it before merge.
- Planning verification: source citations re-opened; spec/plan/handoff critical notes checked for equality;
  `git diff --check` exit 0 on the planning diff. The failed final check tested parent HEAD `6c5b0a66` plus
  staged tree `bfb2f4859c0267092c60d871443028ef1b89a159`; this blocker/evidence note was added afterward.
  Local diagnostic logs: `%TEMP%/karmyq-sprint-147-root-tests.log`, `%TEMP%/karmyq-sprint-147-audit.json` (machine-local;
  the findings above are the portable record). No Sprint 147 implementation or integration result is claimed.
- Historical PowerShell diagnostic at parent `6c5b0a66` plus planning WIP: `npm test --workspace=tests` exited 1,
  unit 10 suites / 101 tests passed; regression 5 failed / 45 passed suites, 34 failed / 1064 passed tests.
  Three failed suites involved local shell/temp-path or missing shell-tool errors (CodeQL fixture, pre-push TDD
  report fixture, hook-installation fixture). These results are retained for provenance only, excluded from the
  project red baseline per finding 2, and are not reusable clean-final-HEAD green evidence.
- Review-response verification at `1a7ddfc1` plus documentation WIP (not a clean final-HEAD full-suite result):
  Git Bash `npm exec --workspace=tests -- jest --runTestsByPath regression/sprint-123-git-hooks-installed.test.ts
  regression/sprint-139-prepush-tdd-report.test.ts regression/sprint-122-adr-060-code-scanning-gate.test.ts
  --runInBand --no-cache` **exit 0, 3 suites / 45 tests**. The previous fixture errors were independently
  **not reproduced in Git Bash**. Local log: `%TEMP%/karmyq-sprint-147-review-fixtures.log`.
- Review-response fresh-context self-audit at base `1a7ddfc1` plus documentation diff: **2 findings fixed** — Task 0
  now requires local workspace context/scoped gotchas before edits, and `npm run analyze:services` with inspected
  generated dependency feedback after dependency changes. Both verified against CLAUDE.md's local-context and
  docs-feedback rules. This is the planning skill's self-audit, not an additional independent review round.
- Final review-response check: Git Bash `bash scripts/pre-commit-check.sh` at parent HEAD `1a7ddfc1` plus
  staged tree `140cdb40b9e45aacfdb5eaaadec7144ab1c82650` **exited 1**: 26/27 tasks successful/cached, root
  `@karmyq/tests#test` failed, elapsed 5m1.185s. No passing full-suite evidence is claimed. A separate
  `node scripts/audit-exemptions.js` exited 1 with critical cross-spawn and the seven high packages listed above.
  Local full-check summary: `%TEMP%/karmyq-sprint-147-review-precommit.log`. This evidence note was added after
  that staged snapshot; all edits remain planning documentation. The existing local planning-only exception
  is retained with normal git hooks; it does not authorize a push, dependency edits or product execution.

## Claude review resolution (read-only review of `1a7ddfc1`, 2026-12-01)

The maintainer relayed the review in this chat. Findings were checked against the named source before edits;
changes here are to the spec, plan and handoff only. Planned behavior/tests remain unimplemented.

| # | Finding (review excerpt) | Verdict / evidence | Resolution / proof |
|---|---|---|---|
| 1 | "The dependency audit is red, and the plan has no step that resolves it." | CONFIRMED; prior retained audit, root regression audit tests, and GitHub advisory API dates. | Maintainer selected bundled Task 0 / first implementation commit if the PR can merge by 2026-12-07 18:56:43 PT (PST; 2026-12-08T02:56:43Z). Explicit design approval and dependency-lane yes still required; no dependencies edited. |
| 2 | "The handoff overstates the red baseline." | CONFIRMED; Claude's 45-test Git Bash result reproduced here with no cache (command above). | Project baseline narrowed to audit alone; historical PowerShell fixture errors retained only as local verification limitations. |
| 3 | "One checkpoint leaves a failing case." | CONFIRMED; `tests/integration/sprint-145-admission-integrity.integration.test.ts:818` still calls direct-add. | Task 4 now removes that case and its unused request helper before the retirement checkpoint, not in Task 6. Source/plan ordering checked; no integration run claimed for future code. |
| 4 | "The generation inventory is incomplete." | CONFIRMED for three legacy suites; PARTIAL for event wording: `services/social-graph-service/CONTEXT.md:798` already says "None currently. Future consideration". | Whole-repo generation inventory and each legacy file's deferred/unchanged disposition added to both documents; none is credited as CI proof. Task 8 makes the current no-event contract explicit, without inventing an existing publisher. |
| 5 | "The 404 'missing user' branch can't be reached." | CONFIRMED; `infrastructure/postgres/init.sql:5850` membership FK cascades on user deletion. | Removed generation's public 404 branch/test promise. Missing/deleted caller gets 403 before name lookup; impossible missing-name data after the lock is an opaque internal invariant error. |
| 6 | "Empty-header behavior isn't decided." | CONFIRMED; `services/social-graph-service/src/services/communityContext.ts:54` treats empty as absent. | Absent/exactly empty header uses a valid JWT hint; malformed/whitespace context remains 400, as does absent/empty without valid context. Defensive array proof is unit-only; duplicate HTTP headers normalize to a malformed comma-separated string in Task 8. Design approval pending. |
| 7 | "Tasks 7 and 8 depend on each other." | CONFIRMED in the original plan's regeneration steps. | Task 7 completes guide/ADR sources; Task 8 completes CONTEXT/registry and regenerates/verifies landing docs last. Dependency is now one-way. |
| 8 | "Minor fixes" — collisions, helper location, type-check, ADR, fixture role/data shape. | CONFIRMED/PARTIAL: `tests/helpers/junctionTableQueries.ts` exists; shared tsconfig excludes api/client at `:27`; staffTransitions `:101` rejects same-role; ADR-106 `:147` owns decision 10, while ADR-064 has no direct-add decision. | Planner selected 3 total collision attempts then 503 ADMISSION_RETRY; helper moved to tests/helpers in the plan; code search is deletion proof; amend ADR-102/106 and the staff-add comment, not ADR-064; skip member role PUT; record fixture admin-inviter provenance. All are spec/plan requirements, not implemented behavior. |

Maintainer design approval is next. This resolution does not claim Claude reviewed the subsequent edits or grant
any execution/resource authorization.

## Claude verification at `36f73258` and N1–N5 follow-up (2026-12-01)

The maintainer relayed Claude's read-only verification: the original review resolutions hold, and the
`invitation.sent` criticism was Claude's false positive (CONTEXT already marks it as future consideration).
Claude reports a root regression run at `36f73258`: **48/50 suites and 1095/1098 tests pass**; the only failures
are the two audit suites (3 tests). This verifies the audit-only red baseline in that tier. It is attributed
to Claude's reported run, not a fresh run by this follow-up session. Claude did not rerun root unit/service
workspaces, which were cached in the earlier Codex full run; integration proof remains owed to future CI.

This session independently confirmed the clean starting head `36f73258`, fetched master `d9ae85ac`, and no open
PRs. The Task 0 decision is confirmed from the maintainer's exact earlier chat answer, quoted above; no new
confirmation is needed and no execution/resource authorization follows from that quote.

| # | Finding (review excerpt) | Verdict / evidence | Planning correction / proof |
|---|---|---|---|
| N1 | "Two deadlines for one gate." | CONFIRMED in the `36f73258` spec, plan and handoff conditions. | Every operative merge condition now uses **2026-12-07 18:56:43 PT (PST; 2026-12-08T02:56:43Z)**. The calendar-only date survives only inside the exact historical decision quote. |
| N2 | "No mid-sprint SLA check." | CONFIRMED; Task 0 previously assessed the schedule only at startup. | Check/report risk after Task 4 or by **2026-12-04 12:00 PT**, whichever comes first, and sooner on slippage. Session resume catches due checks; at risk, pause product work for the maintainer's split/sequencing decision. Task 0 and Task 4 name the same checkpoint. |
| N3 | "The decision isn't quoted." | CONFIRMED omission; the decision itself is verified by the maintainer's earlier answer in this chat. | Quote preserved exactly once in Blockers and decisions; other summaries use the binding SLA timestamp. No confirmation or dependency-lane yes is inferred anew. |
| N4 | "Wrong ADR wording in Task 0." | CONFIRMED; `docs/adr/ADR-059-dependency-security-gate.md:475` contains the Sprint 146 dependency notes. | Task 0 records remediation as an amendment to existing ADR-059, with evidence and generated landing docs. No new ADR number is requested for that task. |
| N5 | "existing tests/helpers/admissionOrder.ts" / "array header" | CONFIRMED: directory exists, helper file does not; isolated Node HTTP probe below verifies transport normalization. | Spec calls the file new in the existing directory. Task 1's defensive array request is synthetic/unit-only; Task 8 sends duplicate headers and expects rejection of the normalized comma-separated string. |

N5 probe on Node **v24.11.1**, exit 0: a local `node:http` client sent `X-Community-ID: first` and
`X-Community-ID: second`; the server observed `{normalizedValue:"first, second",type:"string",rawOccurrences:2}`.
This was an isolated transport probe, not a product service, route assertion or real-DB test.
Follow-up checks at parent `36f73258` plus documentation WIP: source/path checks, exact decision quote appearing
once, and critical-note equality passed; the deadline conversion produced `2026-12-07 18:56:43 -08:00`;
`git diff --check` exited 0. Git Bash `bash scripts/pre-commit-check.sh` at parent `36f73258` plus staged tree
`0d2d76e017aaec8f05e3ca5bc8fc63a7031c6129` **exited 1**: 26/27 tasks successful/cached, root
`@karmyq/tests#test` failed, elapsed 2m51.077s. Local summary: `%TEMP%/karmyq-sprint-147-nits-precommit.log`.
This evidence note was added after that snapshot. The recorded local planning-only exception remains in use
with normal commit hooks. No implemented Sprint 147 behavior, fresh full-suite green result, integration proof,
dependency edit, push or new resource authorization is claimed.

## Critical Implementation Notes

1. Reuse `agent/claude/sprint-147-planning`; keep Sprint 146 commit `6c5b0a66`. Fetch master and merge moved master with a merge commit; never rebase, force-push or create a worktree.
2. Generation uses one checked-out client for the membership lock, live-role read, code INSERT and sent-stat write; an absent lock result is always a refusal. Return success only after commit; destroy a failed-rollback client.
3. Direct-add is a no-write authenticated 410 tombstone. No fixture, product wrapper or capacity race may rely on it admitting a user.
4. The designated winner must be asserted in each order case. Test-only scoped database gates prove overlapping requests; retain separate community-row contention proof and clean up every gate on failure.
5. New service tests start in that service's tests/tdd and are explicitly promoted to regression. Root CI integration files end in .integration.test.ts; ignore-scripts disables automatic posttest promotion.
6. Author guides, CONTEXT, registry and existing ADR amendments, then regenerate landing docs explicitly; never hand-edit generated JSON or retain unrelated generator churn.
7. The maintainer selected a bundled Task 0 security fix before product implementation, conditional on merge by 2026-12-07 18:56:43 PT (PST; 2026-12-08T02:56:43Z). Reassess SLA risk after Task 4 or by 2026-12-04 12:00 PT, whichever comes first. Design approval and a dependency-lane yes precede dependency edits; version, merge slot, any new ADR number and demo operations remain separately gated. No execution is authorized by this planning revision.

## Candidate inventory (carried forward; first three selected for Sprint 147)

- **[BUG-109](../../../docs/BUGS.md) (security, untriaged).** Invitation generation mints codes for any community
  without a live-membership check and inflates `total_invitations_sent`
  (`services/social-graph-service/src/routes/invitations.ts:12-94`; the Sprint 145 acceptance side already refuses
  outsider-minted codes). The natural follow-up on the same surface.
- **[BUG-107](../../../docs/BUGS.md).** Staff direct-add consent gap; selected for Sprint 147 retirement with 410.
- **Last-slot winner order (BUG-110 follow-up).** The Sprint 145 last-slot races leave the winner to whichever
  trigger update runs first, so a green run proves only the branch that ran. The staff-add case's staff-win branch
  is not yet known to have run. Making each case run both winner orders would prove both branches every run.
  Sprint 147 retires that staff-add pair and plans both orders for the six supported pairs.
- **Sprint 145 review candidates (not filed).** Guessable 4-hex invitation-code suffix; a refused acceptance lands
  on discovery without saying why; deferred minors (shared social-graph test builders, integration `as()` helper,
  `MEMBERSHIP_CHANGED` wording, untrimmed code lookup, `liveRole.ts` `db` doc placement).
- **Inert `@expo/cli` zod pin (Sprint 146).** `@expo/cli` 57.0.35 lists `zod` only as a devDependency, so the scoped
  override applies to nothing in this lock. Retiring it means removing the override, rewriting the sprint-131-d9
  zod case and adding an ADR-059 note, with a dependency-lane yes. Any bump that brings a runtime `zod ^3` back
  needs the Sprint 134 consumer check, and adding `expo-mcp` means checking its `zod`. A d9 tripwire (fail if the
  lock's `@expo/cli` gains a `zod` dependency) is an option.
- **Lock observations (Sprint 147 Task 0, not acted on).** npm 11.19.1's `update` reference re-flags
  `node_modules/deepmerge` as `dev: true` (master's lock has no flag), so master's lock is not byte-for-byte what npm
  writes there. Two extraneous lock nodes remain: the nested `globals` 16.4.0 under each app's `eslint-config-next`.
  Neither carries an advisory.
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
