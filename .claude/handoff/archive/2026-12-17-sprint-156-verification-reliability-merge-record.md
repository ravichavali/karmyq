# Sprint 156 merge record — verification reliability (v11.130.0)

[PR #360](https://github.com/ravichavali/karmyq/pull/360) merged on 2026-12-17 at 19:28:46 UTC as
`84fb2e805fccd3ed961747faed752e6b4d9642c7`. The remote feature branch has been deleted.

## Deploy verification

- [Run 50138545710, attempt 1](https://github.com/ravichavali/karmyq/actions/runs/50138545710/attempts/1) failed at the Code Scanning Gate ([ADR-060](../../../docs/adr/ADR-060-code-scanning-gate.md)). Image builds and Deploy to Demo were skipped. Moving `sprint-117-demo-reset.integration.test.ts` from `tests/tdd/` to `tests/destructive/` resurfaced five dismissed `js/sql-injection` findings (#619–#623) as #714–#718 on master. The maintainer dismissed those five as “used in tests” and the failed jobs were rerun.
- [Attempt 2](https://github.com/ravichavali/karmyq/actions/runs/50138545710/attempts/2) succeeded: 14/14 jobs passed, including Deploy to Demo.
- Master had zero open CodeQL alerts at 19:49 UTC and again at closeout on 2026-12-17. CodeQL analysis IDs 2429206361 and 2429189466 matched the merge SHA and reported no analysis error. No alerts were dismissed during this closeout.
- At 22:08 UTC, posting an empty JSON object to the demo login endpoint returned HTTP 400 `VALIDATION_ERROR`, as expected for missing credentials.

ADR-029, ADR-104 and ADR-105 were already Implemented. No status changes were needed.

## Historical pre-merge handoff

The prompts below are preserved for reference and are not active.


# Sprint 156: Safe, trustworthy verification — PR #360 reviewed (PASS), merge and deploy approved, v11.130.0

**Date:** 2026-12-17
**Branch:** feature/sprint-156-verification-reliability, based on origin/master 46e2ca0b
**PR:** #360 (open).
**Status:** Implementation complete (Claude, SDD, Tasks 1–11). Codex PR review round 1 returned FAIL: 5 P1, Notes: 2; round 2 (at 96ec996f) returned FAIL: 3 P1, Notes: 0; round 3 (at e02599e8) returned FAIL: 1 P1, Notes: 0. Claude fixed all of them in the commits listed under *PR review* below. This handoff is in the last of those commits, and the PR's Validation ledger names the pushed head. Round 3 still had a P1, so Step 5d's hard cap applied: the maintainer chose (2026-12-17) a scoped Codex check of the round 3 diff instead of a full round 4. That check returned **PASS, 0 P1** at d307c31d. The maintainer approved merge, deploy and cleanup on 2026-12-17. The commit carrying this handoff adds only the release bump and this handoff. **Next: merge (branch protection requires one approving review, so the merge needs the maintainer or an `--admin` override with its own authorization), then the post-merge closeout below.**
**Version:** v11.130.0 on this branch, bumped from origin/master's v11.129.0 at merge time (origin/master unchanged at 46e2ca0b).
**Roles:** Codex planned. Claude reviewed the plan and implemented it (started 2026-12-16 at the maintainer's explicit invocation, ahead of the planned post-renewal start). Codex reviews the PR. The maintainer controls merge and deploy.
**Authorization:** merge, deploy and cleanup approved (2026-12-17). An `--admin` override needs its own explicit authorization. No demo data operation is authorized: rotating the demo stories (below) needs its own approval.

## What shipped on the branch

| Task | Commits | Evidence summary |
|---|---|---|
| 1 Baseline | (none) | 66 type errors (28 + 29 + 9). The reset suite was in default and TDD discovery. CI ran no TDD tier. |
| 2+3 Reset isolation + DB-WIP | f5f6201e (RED), ba7e440f | Reset moved to `tests/destructive/`, with a dedicated config, a marker-checking setup and `scripts/run-destructive-reset-test.sh`. 14 DB-dependent TDD suites moved to `services/*/tests/db-wip/` (nine write, four read-only probes, one admin suite with no pool). |
| 4 Type-checking (D1/D2) | 4b7bb09e | `npm run type-check --workspace=tests` runs in the CI lint job. The E2E and load tsconfigs are checked locally only. The never-run schema-management spec is retired. |
| 5 Windows cleanup (BUG-141) | 93d9a769, 1495e34a | Bounded `rmSync` retry. A cleanup error is appended to the primary failure's message and stack. |
| 6 Pre-commit diagnostics | 78df3087 (RED), 4fa356ee | Prints `FAIL` headers first, then `●`/`✕`/npm/Turbo error lines, capped at 25 plus the last 15 lines, then the path of the full log. |
| 7+8 Named-suite evidence | 40ec8b06 (RED), 702d147d | `scripts/check-jest-suite-evidence.js`, bound to CI's landing pair and to the dedicated reset step. |
| 9 Docs and dispositions | ca78dea7, 3cbc4749, 06061eef, 03d396bf | ADR-029, ADR-104 and ADR-105 amended. Two gotchas. BUG-139/140 fixed, BUG-141 mitigated, BUG-143 retired, BUG-144–146 logged. |
| Final review fix wave | b3bbb46c, 8f15ff88, 0e67e84a, 0f29c595 | Opus review: "With fixes", 0 Critical. I1, I2 and M1–M8 fixed, and the scoped re-review confirmed all ADDRESSED. BUG-147 logged. |
| 10 Review gates | ca04711e, 14f2be5a, 5d0d14dc, a4e33abc, d4ab499d, 91143327, 5198c547, 81879ab1 | process-reviewer PASS. /simplify: 13 items fixed, skips justified. /code-review (high): 6 nits, 5 fixed, the stale handoff fixed here. /security-review: none. Landing pages regenerated for the changed sources. |
| 11 Handoff, verification, PR | this commit, then the PR | Exact-head verification is recorded in the PR's Validation ledger. |

### Decisions a reviewer needs

- **Scope expansion (recorded in the PR body):** the DB-WIP move grew from the plan's 5 files to 14. The plan's five were the four read-only probes and the admin suite; the nine added files write through import-time service pools with no skip guard, and the File Map binds "keep the ordinary hook DB-free in its TDD phase".
- **DB-WIP selection:** each of the three workspaces has a `jest.db-wip.config.js` and a `test:db-wip` script. The default configs ignore `tests/db-wip/`. Since round 1, `test:db-wip` runs `scripts/run-db-wip-tests.sh`, which provisions the reset marker, and each DB-WIP config runs `tests/destructive/setup.ts` first, so an unprovisioned target is refused. Since round 2, the runner passes Jest only allowlisted filtering and reporting arguments, and both runners unset `DATABASE_URL`/`DB_*`.
- **D1/D2 (maintainer, final):** the never-run E2E spec is retired. CI type-checks the root test project only. E2E and load checks stay local-only (BUG-144).
- **Positive proof of the disposable database is CI's alone.** The "Sprint 117 curated reset integration" step must print `check-jest-suite-evidence: OK 1 requested suite(s)`. This box has no Docker, so the local negative proofs use mocks and selection only.
- **Regenerated landing pages:** the six pages whose sources changed are committed. The `architecture.json` and `build.json` diffs were local build metadata, so they were left out.
- **Turbo's strict env mode stripping `DATABASE_URL` is load-bearing.** Direct runs outside Turbo are not protected (BUG-147).

### Follow-ups (not in this PR)

- BUG-142 (pre-existing).
- BUG-144: E2E/load audited CI install and type-check.
- BUG-145: the live reset guard is env-only.
- BUG-146: test.yml fails open.
- BUG-147: two open routes for direct runs (root tests watch/coverage/bare Jest; direct cleanup-service `npm test`). Its third route, `test:db-wip`, is closed in this PR (rounds 1 and 2).
- BUG-148: 124 broken relative links in 23 older archived handoffs, from the archive `mv` (the procedure now says to rewrite them).
- The author's self-check of the round 3 diff left four non-blocking notes, unfixed to keep the reviewed head: (1) the gotcha counts rounds 2–3 (five root bugs); round 1's dropped drive letter was one too; (2) the PR body's "One table for the whole class" row guards only the checker; sweep (c) has its own cases; (3) the ledger's "All 4 success" row predates the body-edit PR Contract run, which also passed; (4) the oracle table's platform loop adds no coverage, since every cwd in it is Windows-style.
- **Demo health (needs the maintainer):** the scheduled check failed on 2026-12-17: both demo stories are 8.3 days from deletion (threshold 14). Rotating them (`rotate:demo-stories`) is a demo data operation and needs its own approval. Unrelated to this PR; the deploy does not touch those rows.
- **Dependencies (needs the maintainer):** Dependabot #359 (`semver`) is open, and master has two medium alerts for it; the SLA ends 2026-12-30.

## Goal

Make routine verification safe for developer data, and make its results name failures and prove that the required suites ran.

- [Design spec](../../../docs/superpowers/specs/2026-12-16-sprint-156-verification-reliability-design.md)
- [Implementation plan](../../../docs/superpowers/plans/2026-12-16-sprint-156-verification-reliability.md)

## Quick Start

1. Find the PR with `gh pr list --head feature/sprint-156-verification-reliability` (#360). Read its head SHA and Validation ledger. The ledger's SHA must equal the PR head.
2. If #360 is still open: merge only on the maintainer's word (approved 2026-12-17); `--admin` needs its own authorization.
3. **Post-merge closeout (Claude):** follow `/deploy` from Step 6 with the next-chat prompt below. Its records ride on a new branch from origin/master with the next PR; never a docs-only master push.
4. No demo data operation without the maintainer's explicit, per-operation approval.

## Critical implementation notes

- Reset isolation has two independent checks. First, default Jest excludes the reset directory. Second, the dedicated setup rejects a missing URL before any pool exists, and rejects an absent or mismatched marker after a read-only SELECT, before any write. It then assigns `DATABASE_URL` and clears `DB_*`. The marker schema sits outside `MANAGED_SCHEMAS`, migrations and `init.sql`.
- Named-suite steps declare their exact paths once and pass them to both `jest --runTestsByPath` and the checker. A failing Jest status still fails the step. The checker compares Windows drive letters when both paths name one, puts a root-relative path on the cwd's drive (or UNC share), and keeps UNC paths apart from drive paths. A UNC root is `\\server\share`, both names, as on Windows: `..` never removes it, and a join onto a root adds no slash. The regression checks the checker against `path.win32.resolve` (gotcha `hand-written-path-checks-get-roots-wrong`).
- The DB-WIP configs reuse the reset guard (`tests/destructive/setup.ts`) as their first setup file; both runners provision the marker through `scripts/lib/disposable-db-marker.sh`. `run-db-wip-tests.sh` passes Jest only an allowlist of filtering and reporting arguments, because Jest's CLI can replace `setupFiles`, the config or its selection; both runners unset `DATABASE_URL`/`DB_*`. Only CI exercises that helper against a real database (the reset step), so a broken helper shows there first.
- `pre-commit-check.sh` refuses a `TMPDIR` that is missing or inside the checkout (a checkout at a root, such as a `subst` drive, included), before the graph check and npm, and prints a log path only for a log written in full. Its own TMPDIR entries are `karmyq-precommit-check.*` (scratch, removed on exit) and `karmyq-precommit-npm-test.*` (kept on failure); other tools share TMPDIR, so tests count only those.

## Carry-forward

Sprint 155 is on origin/master at 46e2ca0b (#358). Its live deploy and alert state are unverified here. The prior record is kept under [archive](2026-12-16-sprint-155-community-decay-settings-merge-record.md) and rides with this PR; its pre-merge instructions are historical. BUG-134–138 and broader Ideas tooling are outside Sprint 156.

## PR review

**Round 1 (Codex, at 6761273e): FAIL, 5 P1, 2 notes.** Exact-head CI run 49952305398 failed in backend
unit/regression, so landing, integration and image build were skipped and neither named-suite step ran.
All seven were verified before fixing. Fixes: caca7e86, e68fa7bb, 7769b953, 82f09ebf, b31bc198 and the commit
carrying this handoff. Final verification then caught one regression of the P1-5 rewording: ADR-029's plain section
reached 302 words, over the landing ADR format gate's 300 (`apps/landing/tests/regression/sprint-149-adr-format-gate.test.ts`).
The same last commit rewords it ("database-dependent tests") and regenerates the page and its baseline hash.

| # | Finding (verified at 6761273e) | Fix | Sweep (Step 5e) |
|---|---|---|---|
| P1-1 | `pre-commit-check.test.ts:96` asserted TMPDIR empty; CI's Node wrote `node-compile-cache` there. CONFIRMED (CI log). | Tests count only the script's own `karmyq-precommit-*` entries; the fixture writes a foreign entry so the count is proven to ignore other tools (caca7e86). | Rule: never assert a directory other tools share is empty. The only other emptiness asserts (`pre-commit-check.test.ts`, the refusal cases) read a fixture directory nothing else can write before the refusal. |
| P1-2 | `test:db-wip` ran Jest against any `DATABASE_URL`/`DB_*`. CONFIRMED. | `scripts/run-db-wip-tests.sh` provisions the marker through `scripts/lib/disposable-db-marker.sh` (shared with the reset runner); each `jest.db-wip.config.js` runs `tests/destructive/setup.ts` first. A real-Jest test per workspace proves refusal with no database, before any suite loads (82f09ebf). | Rule: every explicit config that reaches a database is guarded. All 20 tracked Jest configs listed: only the three DB-WIP configs and `jest.destructive.config.js` select DB suites the routine tiers exclude, and all four are guarded. The integration scripts are pre-existing, target a configured DB by design (ADR-029) and are untouched; BUG-147 keeps the two direct-run routes. Gotcha bullet and scope added. |
| P1-3 | `check-jest-suite-evidence.js:67` dropped drive letters. CONFIRMED. | Keys keep the drive; a drive-less path matches a drive-qualified one only when every other part matches; cross-drive negative cases (e68fa7bb). | Rule: path comparison keeps every component it knows. The checker is the PR's only path matcher; `pre-commit-check.sh` containment now compares physical, `cygpath -m` forms. |
| P1-4 | `pre-commit-check.sh:121` accepted an in-checkout TMPDIR; `:146` hid write failures and could name an incomplete log. CONFIRMED. | Physical-path refusal (links, case on `core.ignorecase`) before graph check and npm; log path printed only after a full write, else `Full log: unavailable (<reason>)`; npm's status kept (caca7e86, 7769b953). | Rule: a checker never writes into the tree it checks, and names only files it wrote in full. Other temp writers in the PR: `run-destructive-reset-test.sh` (trap-removed dir, prints no path, checks no tree) and `ci.yml` landing step (`RUNNER_TEMP`). |
| P1-5 | Records called all 14 moved suites DB-writing. CONFIRMED: nine write, four read-only probes, one admin suite with no pool. | DB-dependent in ADR-029, BUG-140, testing guide, tests and scripts context, CONTRIBUTING, config headers and suite headers; ADR-029/104 pages regenerated, baseline hashes refreshed (82f09ebf, b31bc198). | Every "DB-writing" / "write to a database" phrase outside archives and generated pages: the one left (`services/request-service/CONTEXT.md:3359`) labels `sprint-107-offered-awaiting-truth`, a writer, so it is accurate. |
| Note 1 | Handoff head wording. | Status now says the ledger names the pushed head; this handoff is in the last commit. | n/a |
| Note 2 | Sprint 155 archive's three relative links. | Fixed (b31bc198). | 124 such links in 23 older archives on master: BUG-148; the handoff README's archive step now says to rewrite links. |

**Round 2 (Codex, at 96ec996f): FAIL, 3 P1, 0 notes.** All five exact-head workflow runs were green, with both
named-suite `OK` lines. All three findings were verified before fixing. Fixes: 0b9cc8f3, b8f85cc0, aa71e76c and the
commit carrying this handoff. The forced run is redone to completion on the pushed head; its outcome is the ledger's
forced row, and the Quality gates checkbox restates that row.

| # | Finding (verified at 96ec996f) | Fix | Sweep (Step 5e) |
|---|---|---|---|
| P1-1 | `run-db-wip-tests.sh:26` forwarded every argument to Jest. Jest 30.5.1's CLI defines `setupFiles`, `config`, `projects`, `moduleNameMapper` and more, so one argument could drop the guard while the shell's `DATABASE_URL` stayed. CONFIRMED. | An allowlist of filtering and reporting arguments; anything else exits 2 before provisioning, and a value flag cannot swallow a flag. Both runners unset `DATABASE_URL`/`DB_*` (0b9cc8f3). The regression runs the real runner with fake `docker`/`npx`: 27 refused argument lists reach neither, and the allowed list reaches `npx` unchanged with the target unset. | Rule: a wrapper never forwards arbitrary arguments to a guarded config. Every `"$@"` passed to `jest`/`npx` in tracked shell scripts: only this runner. The reset runner and its CI step pass fixed lists; `npm run test:destructive -- <args>` hands them to a script that ignores them. A hand-typed `npx jest --config jest.db-wip.config.js --setupFiles ...` is a deliberate direct run, recorded in BUG-147. Unsetting alone is no protection (four probes fall back to `localhost:5432`, BUG-147), so the allowlist is the fix and the unset a backstop. Gotcha bullet added. |
| P1-2 | `check-jest-suite-evidence.js:74` left a root-relative path drive-less, so `/repo/tests/a.test.ts` on a `C:` cwd matched `D:` evidence. CONFIRMED: the reviewer's repro returns true at 96ec996f. | A root-relative path takes the cwd's drive, or its UNC `//server/share` root. A UNC path keeps its leading `//`, so the new inheritance cannot turn `\\server\share\x` into `C:\server\share\x` (b8f85cc0). | Rule: a partial path inherits exactly what Windows gives it. The drive-less Windows forms: relative (round 1), root-relative (this fix), UNC (kept apart), drive-relative `C:foo` (never matches, fails closed). The PR's other path comparison, `pre-commit-check.sh` containment, resolves both sides physically (`pwd -P`, then `cygpath -m`), so it never compares a partial path. |
| P1-3 | The PR's Quality gates said unit + regression passed "forced at the head", while the ledger's forced row was exit 1 with four tasks unfinished. CONFIRMED. | The forced run is redone to completion on the pushed head and recorded in the ledger; the checkbox restates that row's outcome. | Rule: a checkbox or summary claims only what a ledger row at the head shows. Every Quality gates line and every verification claim in this handoff re-read against the ledger. No mechanical check: the pr-contract gate reads headers only and the ledger is free text. No gotcha: not a hidden mechanism; the ledger already held the truth. |

**Round 3 (Codex, at e02599e8): FAIL, 1 P1, 0 notes.** All six exact-head workflow runs were green, with both
named-suite `OK` lines. The finding was verified before fixing. Fixes: 6227022b, 59fcf6cb, the gotcha (2f145cb2), and
the commit carrying this handoff, which corrects a mismatch count (134 → 132) and the oracle table's coverage in the gotcha
and here. Round 3 still had a P1, so Step 5d's hard cap applied; the maintainer chose a scoped Codex check of
the round 3 diff instead of a full round 4, and approved the gotcha (2026-12-17).

| # | Finding (verified at e02599e8) | Fix | Sweep (Step 5e) |
|---|---|---|---|
| P1-1 | `check-jest-suite-evidence.js:60` let `..` remove a UNC server or share: cwd `//server/share/dir` with `../../other/a.test.ts` accepted `//server/other/a.test.ts` (another share) and rejected the right file. CONFIRMED: the reviewer's case, plus absolute UNC requests and result names. | `split()` takes `//server/share` as the root, verbatim, and `..` stops there (6227022b). | Rule: a path's root (a drive, a UNC server and share, `/`) is kept exactly: `..` never removes it, a path is UNC only with both names, and a join onto a root adds no separator. Search: a scratch script comparing the checker with `path.win32.resolve` over drive and UNC cwds and requests (now the regression's table: 7 cwds, 20 requests, both platforms), then `git grep` across the repo for `"$x/"*` prefix tests and hand-written `..` handling. Siblings found and fixed: (a) a relative path joined onto a root (`C:\`, `/`) became `//name` and read as UNC, so `C:\` with `server/share/a.test.ts` accepted `\\server\share\a.test.ts` (6227022b); (b) `\\server` with no share read as UNC, where Windows puts it on the drive (6227022b); (c) `pre-commit-check.sh` containment: a checkout at a root (`subst K:`, `/`) made the pattern `K://*`, so a TMPDIR inside it was accepted (59fcf6cb). Round 2's sweep said that containment "never compares a partial path"; that is true, but it missed this root edge. Not affected: `generate-docs.ts` `resolveOutDir` uses `path.relative`; `doc-links.js`, `realizes.js` and the knowledge graph reject `..` in repo-relative paths, and none is in this PR. Checks: the oracle table in `sprint-156-jest-evidence` (132 mismatches against e02599e8's checker, 34 false accepts and 98 false rejects; none now), the reviewer's case and siblings (a) and (b), and two shimmed root-checkout cases in `pre-commit-check.test.ts` (exit 9, npm ran, before the fix; refused after). Gotcha: `hand-written-path-checks-get-roots-wrong`. |

**Scoped check (Codex, at d307c31d): PASS, 0 P1.** Codex reproduced the UNC fix, ran the four new regression cases,
and read all five exact-head workflow runs and both named-suite `OK` lines. Claude's own read-only self-check of the
same diff also passed and left four non-blocking notes (Follow-ups). They were left unfixed so the reviewed head
stays unchanged. PR review: 3 rounds plus a scoped check, PASS at d307c31d. The commit carrying this handoff adds only
the v11.130.0 bump and this handoff.

## Next-chat prompt — post-merge closeout

Written for: Claude, in a fresh chat after PR #360 merges.

```text
Post-merge closeout of karmyq PR #360 (Sprint 156, verification reliability, v11.130.0). Read claude.md, then
.claude/handoff/CURRENT_HANDOFF.md. Follow the deploy skill from Step 6:
1. `gh pr view 360 --json state,mergeCommit,mergedAt`: state MERGED; take the full merge SHA.
2. The CI/CD Pipeline run for that SHA: `gh run view <id> --json conclusion,jobs`. Judge it by its conclusion and
   job count, deploy job included, not by the checks list. If it failed, read the logs; no automatic rollback runs.
3. Read the open CodeQL alerts on master and the merge commit's analysis; report them, never dismiss them yourself.
4. Probe the demo with `node -e` against POST https://karmyq.com/api/auth/login (/health is not exposed).
5. On a new branch from origin/master: archive this handoff with its relative links rewritten
   (.claude/handoff/README.md), record the merge SHA and the verified run, and check whether any ADR this sprint
   amended (ADR-029, ADR-104, ADR-105) needs a status change. These records ride with the next PR; never push
   docs-only to master.
Waiting on the maintainer, not to be started without their word: rotating the demo stories (demo-health on
2026-12-17: 8.3 days from deletion, threshold 14; a demo data operation); Dependabot #359 and the two medium
`semver` alerts on master (SLA 2026-12-30); the four self-check notes in Follow-ups.
```
