# Sprint 157 PR B: Android emergency drill — executing

**Date:** 2026-12-18
**Branch:** `feature/sprint-157-android-emergency-drill`, planned from v11.130.0 (`84fb2e80`), now merged up to master `db32aed3` (v11.131.0, PR A) with a merge commit.
**Goal:** Prove Android offline check-in, peer receipt and reconnect recovery in a test-only simulation. PR A (the semver alerts) has shipped separately.
**Status:** Executing plan Task 4 in a Linux cloud container. Opening PR B is authorized; merging, deploying and demo data operations are not.
**Planning review:** Complete (PASS at `147884fe`, two rounds); see the design's review table.

## Quick Start

1. Read this handoff, the [design](../../docs/superpowers/specs/2026-12-17-sprint-157-android-emergency-drill-design.md), the [plan](../../docs/superpowers/plans/2026-12-17-sprint-157-android-emergency-drill.md) and the [Duet review packet](../../docs/superpowers/plans/2026-12-17-sprint-157-android-emergency-drill-duet-review.md) (kept as the reviewed round-2 record, not an invitation for another round).
2. Continue at the task named in *Progress* below. Checkpoint after at most three tasks and before long tests or reviews: commit, then update task, state, SHA and evidence here.
3. The Android acceptance (two emulators, local release build) needs a machine with the Android SDK, `adb` and hardware acceleration. A cloud container records those checks as not run under `claude.md` → *Setup* and never marks them passed.

## Maintainer decisions

| Decision | Answer | Source |
|---|---|---|
| Android release policy | **Exclusion:** the drill is not packaged in the release Android app, proven by inspecting the built release artifact. The maintainer chose it on 2026-12-18: "I'd choose exclusion: the drill is only for testing, and keeping it out of the release artifact is a stronger guarantee than hiding the entry point." | PR B task thread |
| ADR number for the drill's release-isolation decision | **ADR-113.** The maintainer said "Next available number as ADR is fine" (2026-12-18). ADR-112 is the highest on master `db32aed3`; no open PR and no default-branch file uses ADR-113 (checked 2026-12-18). | PR B task thread |
| Dependency-lane holder after PR A, and whether the drill may declare `expo-file-system` | **Not needed.** Asked 2026-12-18; the maintainer then said "Any small decisions, please feel free to take". The drill stores its records with `expo-secure-store`, which `apps/mobile` already declares, so PR B edits no dependency or lockfile entry and holds no dependency lane. | PR B task thread |
| Change `apps/mobile` `main` from `expo-router/entry` to `./index.js` (the release-exclusion entry) | **Yes** (maintainer, 2026-12-18). The lock's `packages["apps/mobile"]` records no `main`, so the lock is unchanged. | PR B task thread |
| PR B push and PR opening | Authorized; merge and deploy are not | Sprint 157 PR B request, 2026-12-18 |

## PR A outcome (verified facts brought from `origin/claude/confident-einstein-ixhogw` @ `6d17ca3`)

- [PR #361](https://github.com/ravichavali/karmyq/pull/361), head `ccd7e99e`, squash-merged as `db32aed3` (v11.131.0) on 2026-12-18 at the maintainer's request. It moved nine nested `semver` 6.3.1 → 6.3.2 and the hoisted 7.8.5 → 7.8.6, raised the two `^7.8.6` ranges and their lock mirrors, and added the semver row to `tests/regression/sprint-131-d9-security-overrides.test.ts`. Its Validation ledger is in the PR body.
- [CI/CD run 50207461677](https://github.com/ravichavali/karmyq/actions/runs/50207461677) for `db32aed3`: success, 14/14 jobs, including Deploy to Demo and its health check (read by the PR A session). The live site was not checked independently.
- **Dependabot alerts #195/#196 (SLA 2026-12-30): closure NOT verified.** `GET repos/ravichavali/karmyq/dependabot/alerts/{195,196}` returns HTTP 403 to this session too (2026-12-18). A merged PR is not alert closure; the maintainer must read them.
- **Open CodeQL alerts on master: NOT verified.** `GET .../code-scanning/alerts` also returns HTTP 403 here (2026-12-18).
- **#359:** now **closed, not merged**, by `dependabot[bot]` at 2026-12-18T02:14:25Z (read 2026-12-18; head still `112b8e0c`). Dependabot closing its PR is not alert closure. No maintainer action is left on it unless they want it reopened.
- PR A's own post-merge record stays on `origin/claude/confident-einstein-ixhogw`; this section carries its facts to master with PR B.

## Carry-forward from Sprint 156

[PR #360](https://github.com/ravichavali/karmyq/pull/360) shipped v11.130.0 (`84fb2e80`); deployment run 50138545710 succeeded on attempt 2. The [verified archive](archive/2026-12-17-sprint-156-verification-reliability-merge-record.md) and [CodeQL rename gotcha](../../docs/gotchas/codeql-dismissals-can-resurface-after-file-renames.md) ride with PR B as commits `4e28cdd0` and `6127674e` (local carries of `docs/sprint-156-post-merge` commits `400659b1` and `1fb01a10`). That branch and those two commits are not on GitHub (checked 2026-12-18), so the content check against them is **not run** here; it must be done on the machine that holds them.

Still open, not Sprint 157 work:
- **Demo stories:** the 2026-12-17 demo-health check put both stories 8.3 days from deletion, so about **2026-12-25**. Rotating them is a demo data operation that needs the maintainer's own approval. Not verified again here.
- BUG-144 to BUG-147 (`docs/BUGS.md`) and the four Sprint 156 self-check notes stay out of Sprint 157.

## Progress

| Task | State | SHA | Evidence |
|---|---|---|---|
| 1–3 (PR A lane) | Done in PR A | `db32aed3` | PR #361 ledger; run 50207461677 |
| 1 (mobile bullet) | Partly. No Android SDK, `adb`, emulators or `/dev/kvm` in this container (`ANDROID_HOME` unset, `which adb` empty, 2026-12-18): emulator and native release-build checks are **not run**. Storage: only `expo-secure-store` is declared; `expo-file-system` 57.0.7 is in the lock through `expo` but undeclared. | — | — |
| 4 (merge master) | Merge commit made; handoff resolved by hand | the merge commit carrying this table | `git log --oneline origin/master..HEAD` |
| 4 (red tests) | Done. Behaviour tests 9/9 failed against empty stubs; release test failed on entry (resolved `node_modules/expo-router/entry.js`) and on the missing positive-control entry. Violation demo: with `main` = `./index.js` but the `__DEV__` guard removed, the release-bundle test fails. | `0096847` | `apps/mobile/tests/regression/emergency-drill*.test.ts` |
| 5 (drill core: storage, outbox, inbox, transports, cycles, fixture) | Done. 9/9 behaviour tests green, including the full outage sequence over the HTTP fixture. Five mutations each caught then restored: ack before write, sink duplicates, evidence overwrite, false sync, dedup losing first receipt time. | `0096847` | `npm test --workspace=apps/mobile -- emergency-drill` |
| 6 (release exclusion entry) | Done. Release test 3/3: resolved Android entry is `apps/mobile/index.js`; a `expo export:embed --dev false` bundle built with `EXPO_PUBLIC_KARMYQ_DRILL=1` contains `expo-router` and not the drill marker; the drill entry bundle contains it. Manual release bundle 2.5 MB, zero hits for the marker, "Simulated drill" or the test identity. Mobile `tsc --noEmit` exit 0. **Not run:** native Gradle release APK inspection (no Android SDK here); the Gradle entry resolution matches Expo's template but is unverified here. | `0096847` | same |
| 7 (Android drill UI) | Code done (`DrillApp.tsx`: simulation banner, test roles, stages and evidence times). **Two-emulator acceptance not run** (no SDK, `adb` or `/dev/kvm`). The milestone is not certified. | `0096847` | — |
| 8 (guide, ADR-113, context docs) | Done. `docs/guides/android-emergency-drill.md` (readiness checklist, drill sequence, receipts, what is not proven); ADR-113 with link file and README index row; mobile README and `apps/mobile/claude.md`; gotcha notes the entry. Landing regenerated: ADR-113 page, nav and concepts index committed; build stamp and a line-ending-only change discarded. The guide is a developer guide, so like `testing-guide` it is not in `GUIDE_ORDER` and stays off the public site and onboarding. No schema, API or event change, so no registry update. | Task 8 commit | readability clean; `--listTests` lists both drill suites; `git diff --check` clean; `kg impact` shows ADR-113 realizing `index.js` and both gotchas |
| 9 (full suite and four review gates) | Next | — | — |

## Execution decisions and build notes

- Five nonblocking build notes from planning: say ten locked copies (done in PR A); use the completed Step 4 header; apply the selected release policy to the red test; add the mobile feature directory to the gotcha once it exists; keep the libc/allowlist lesson in the existing scoped gotcha.
- Android simulation only; actual BLE/LoRa hardware is unavailable; iPhone after Android real-transport validation. No capability claims from the advisory graph: it returned gaps for the mobile targets.

## Critical Implementation Notes

1. Android first. Use generated test identities only; never read real member data, location, credentials, or demo data. The release exclusion mechanism is proven before drill code ships.
2. Simulated transport is not Bluetooth, LoRa, or proof of range. Use two Android app instances and a local test relay; blocking internet and server access must not block the test relay. Label the simulation in the UI.
3. Persist before acknowledging receipt. Use stable message IDs and an idempotent drill sync sink; a lost response must not produce another logical record. Relay acceptance is not peer receipt, and peer receipt is not sync completion.
4. Carry Sprint 156 closeout commits only with the product PR. Verify alert closure separately.
5. Opening PR B is authorized. No merge, deploy or demo operation is.
