# Sprint 157 PR A: semver alerts #195/#196 — merged and deployed (v11.131.0)

**Date:** 2026-12-18
**Branch:** `claude/confident-einstein-ixhogw`, merged up to master `db32aed3` for this post-merge record (no PR). This record is **not on master**: PR B must merge `origin/claude/confident-einstein-ixhogw` as well as master to carry it, or reconcile the handoff by hand.
**PR:** [#361](https://github.com/ravichavali/karmyq/pull/361), head `ccd7e99e`, squash-merged by Claude on 2026-12-18 at the maintainer's explicit request ("merge PR 361 and run /deploy") as `db32aed3`. Master's tree equals the reviewed head. The Validation ledger is in the PR body.
**Status:** PR A shipped. [CI/CD run 50207461677](https://github.com/ravichavali/karmyq/actions/runs/50207461677) for `db32aed3`: success on attempt 1, 14/14 jobs, including Deploy to Demo and its *Health check all services* step (read 2026-12-18). Alert closure **not yet verified** (see below).
**Version:** v11.131.0 on master.
**SLA:** Dependabot #195 (semver 6.x, patched 6.3.2) and #196 (7.x, patched 7.8.6), both moderate, due **2026-12-30**. Dependency handoff target Dec 22; maintainer review target Dec 23.

## Ownership and authorization (maintainer, 2026-12-18)

- **Dependency-lane holder: Claude** (cloud session), confirmed by the maintainer on 2026-12-18. It replaces the unverified 2026-09-27 designation that lived only in the planning machine's memory.
- **PR A push and PR opening: authorized** (2026-12-18). This session pushes only to `claude/confident-einstein-ixhogw`, so that branch is PR A's branch.
- **#359 (Dependabot, rejected at `112b8e0c`): leave open** for now; decide after PR A lands.
- **Not authorized:** merge, deploy, `--admin`, demo data operations.

## Links

- Spec and plan live on the product branch `feature/sprint-157-android-emergency-drill`:
  [design](https://github.com/ravichavali/karmyq/blob/feature/sprint-157-android-emergency-drill/docs/superpowers/specs/2026-12-17-sprint-157-android-emergency-drill-design.md),
  [plan](https://github.com/ravichavali/karmyq/blob/feature/sprint-157-android-emergency-drill/docs/superpowers/plans/2026-12-17-sprint-157-android-emergency-drill.md).
- Previous sprint: [PR #360](https://github.com/ravichavali/karmyq/pull/360) (v11.130.0) merged as `84fb2e80` on 2026-12-17; [deployment run 50138545710](https://github.com/ravichavali/karmyq/actions/runs/50138545710) succeeded on attempt 2 (rechecked 2026-12-18). Its post-merge archive and CodeQL rename gotcha travel with PR B, not here.

## What PR A changes

| Commit | Change |
|---|---|
| `8d78d90c` | Nine nested `semver` 6.3.1 → 6.3.2 and hoisted 7.8.5 → 7.8.6 (`version`, `resolved`, `integrity` only, from `npm view`); root and `tests` devDependency ranges `^7.8.5` → `^7.8.6` and their two lock mirrors; semver row `{ 6: '6.3.2', 7: '7.8.6' }` in the per-major table of `tests/regression/sprint-131-d9-security-overrides.test.ts`. |
| `7a7d9ae` | Release bump to v11.131.0 (three fields) and this handoff. |
| the commit carrying this line | Review-gate fixes: shorter test comment, handoff corrections and gate results. |

All 6.x parents (five `@babel/*` packages, `babel-plugin-polyfill-corejs2`, `eslint-plugin-import`, `eslint-plugin-react`, `node-exports-info`) declare `^6.3.1`, so no override is needed. Three of the nine 6.x copies are dev-only. `@types/semver` is untouched.

## Verification (2026-12-18, Linux cloud container)

- **Base:** `git ls-remote` master = `84fb2e80`, unchanged from planning. #359 head still `112b8e0c`. Base lock: 10 semver copies, 26 `libc` entries, 1844 package keys.
- **Toolchain:** CI uses Node 24.x; master run 50138545710 jobs report npm 11.19.1 (unit + regression, lint, landing) and 11.21.3 (security audit, integration). Local proof used Node v24.22.3 (official tarball, SHA-256 verified) with npm 11.19.1, and `npx npm@11.21.3`.
- **What npm would write:** in a scratch copy of every workspace manifest and the lock, `npm update semver --package-lock-only` (npm 11.19.1) changed exactly the 10 copies × 3 fields and the 2 ranges, plus `deepmerge` `dev: true`, which the splice leaves out. It kept all 26 `libc` fields. The spliced values equal npm's and `npm view semver@6.3.2 / @7.8.6`.
- **Red → green:** the new row failed on the unchanged lock, listing all 10 paths (17 other tests passed); 18/18 pass after the splice.
- **Scoped differential check** (splice mode, against the base): PASS, 32 changed fields, all allowed; identical key set and order; identical 26-entry `libc` path/value map. Negative controls on disposable copies all FAIL as intended: a removed `libc` field, an added nested `minimatch`, the `deepmerge` flip, and a release bump in splice mode. Final-head mode (allows only root `package.json` `version`, lock `version` and `packages[""].version`, all equal to the derived release): PASS for v11.131.0, 33 changed fields, 26 `libc`, 1844 keys (lock unchanged since `7a7d9ae`).
- **Strict install:** `npm ci --engine-strict` with npm 11.21.3 and with 11.19.1: both succeeded, lock byte-identical afterwards. `npm ls --all` invalid-entry set identical to a clean origin/master worktree (11 entries: color-string, ms, picomatch). Installed tree: nine `semver@6.3.2`, one `semver@7.8.6`.
- **Audit:** `node scripts/audit-exemptions.js`: ADR-059 gate clean, 0 high/critical (it does not cover these moderate alerts; the regression row does).
- **Alerts:** `repos/.../dependabot/alerts/{195,196}` returns HTTP 403 to this session's integration. Alert closure must be read by the maintainer, or with a token that can read Dependabot alerts, after merge and indexing. A merged PR is not alert closure.

## Review gates (Task 9)

- **Testing:** `npm test -- --force` at `7a7d9ae` (clean tree, Node 24.22.3, npm 11.19.1): exit 0, Turbo 27/27 tasks, 0 cached, no failing suite. Its generated landing churn (`build.json`, CRLF→LF `trust-questions.json`) was discarded, not committed. The final head's `pre-commit-check.sh` result is in the PR's Validation ledger.
- **process-reviewer:** PASS with notes. Fixed: Babel parent count, graph-impact line, landing churn. Kept: no assertion on the `^7.8.6` manifest ranges (the lock floor is what the alerts need; the differential check covers the ranges); no ADR-059 amendment (moderate alerts, lock nodes only, no policy or override change).
- **Graph impact** (`npm run kg -- impact` on the branch diff, run by process-reviewer): no CONTEXT, ADR or public-page hits; gotchas only, none needing an edit.
- **/simplify** (reuse, simplification, efficiency, altitude): no code findings. Applied: test row comment cut to one line, duplicate "not authorized" in Status removed. Kept: the sprint sentence in the suite header (that docblock records each sprint by convention) and the verification detail here (this cloud container is ephemeral, so the handoff is the durable record).
- **/code-review** (medium, at `a7f437a`): one finding, fixed. The handoff had dropped the open Sprint 156 maintainer items, which are now under *Carried from Sprint 156*.
- **/security-review:** no findings. Every changed `resolved` is the registry tarball and every `integrity` matches `npm view`. No new packages, no git, URL or file specifiers, no install scripts.

## Not run here (claude.md → Setup)

- **Android (plan Task 1 mobile bullet, Tasks 4–8):** no Android SDK, `adb` or emulators in this container (`ANDROID_HOME` unset, no `adb`). They must run on a machine set up for Android. Not marked passed.

## Next action

1. **Maintainer (before Dec 30):** confirm Dependabot #195/#196 are closed on master (this session gets HTTP 403 on the alerts API). A merged PR is not alert closure. If either is still open, name the path it reports. Also read the open CodeQL alerts on master, which this session also gets 403 on.
2. **Maintainer:** decide #359. Its change is now superseded by #361.
3. **PR B** (`feature/sprint-157-android-emergency-drill`, product): starts at plan Task 4 on an Android-capable machine. It carries the Sprint 156 archive and CodeQL gotcha, and reconciles PR A's verified outcome into its handoff.

## Carried from Sprint 156 (still open; not PR A work)

- **Demo stories:** the 2026-12-17 demo-health check put both demo stories 8.3 days from deletion (threshold 14), so about **2026-12-25**. Rotating them (`rotate:demo-stories`) is a demo data operation and needs the maintainer's own approval. Not verified again here.
- **Follow-ups:** BUG-144 to BUG-147 (see `docs/BUGS.md`) and the four Sprint 156 self-check notes stay out of Sprint 157. The Sprint 156 merge record and CodeQL rename gotcha land with PR B.

## Pending maintainer decisions

- #359 disposition (superseded by #361).
- Android release policy (artifact absence vs unreachable), ADR number (PR B).
- Dependency lane: PR A is done. Release the lane, or name the next holder.
