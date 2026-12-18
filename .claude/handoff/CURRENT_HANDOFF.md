# Sprint 157 PR B: Android emergency drill — PR #362 in review

**Date:** 2026-12-18
**Branch:** `feature/sprint-157-android-emergency-drill`, planned from v11.130.0 (`84fb2e80`), now merged up to master `db32aed3` (v11.131.0, PR A) with a merge commit.
**Goal:** Prove Android offline check-in, peer receipt and reconnect recovery in a test-only simulation. PR A (the semver alerts) has shipped separately.
**Status:** Plan Tasks 4–10 done in a Linux cloud container. [PR #362](https://github.com/ravichavali/karmyq/pull/362) opened 2026-12-18 at `fbfe934c`. Codex PR review round 1: FAIL, 7 P1s, fixed in the commit carrying this record (see *PR review*). Merging, deploying and demo data operations are not authorized.
**Planning review:** Complete (PASS at `147884fe`, two rounds); see the design's review table.

## Quick Start

1. Read this handoff, the [design](../../docs/superpowers/specs/2026-12-17-sprint-157-android-emergency-drill-design.md), the [plan](../../docs/superpowers/plans/2026-12-17-sprint-157-android-emergency-drill.md) and the [Duet review packet](../../docs/superpowers/plans/2026-12-17-sprint-157-android-emergency-drill-duet-review.md) (kept as the reviewed round-2 record, not an invitation for another round).
2. PR #362 is in Step 5d review. Read *PR review* below, then the PR description's Validation ledger. The next step is Codex round 2 on the pushed head (P1-only stop rule), then the maintainer's merge decision. Do not start Task 11 (merge, deploy) without the maintainer's word.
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
| 8 (guide, ADR-113, context docs) | Done. `docs/guides/android-emergency-drill.md` (readiness checklist, drill sequence, receipts, what is not proven); ADR-113 with link file and README index row; mobile README and `apps/mobile/claude.md`; gotcha notes the entry. Landing regenerated: ADR-113 page, nav and concepts index committed; build stamp and a line-ending-only change discarded. The guide is a developer guide, so like `testing-guide` it is not in `GUIDE_ORDER` and stays off the public site and onboarding. No schema, API or event change, so no registry update. | `f2b3b0f` | readability clean; `--listTests` lists both drill suites; `git diff --check` clean; `kg impact` shows ADR-113 realizing `index.js` and both gotchas |
| 9 (full suite and four review gates) | Done; see *Review gates*. | `3fabdbd`, `498c954`, the commit carrying this row | below |
| 10 (final checks, PR B) | Done. PR #362 opened at `fbfe934c`. Full suite forced (27/27), pre-commit, mobile type check and feedback check passed on that head. CI on `fbfe934c`: CI/CD Pipeline 50244149989 (all applicable jobs passed, Deploy to Demo skipped on a PR), Tests 50244150114, PR Contract 50244149997, CodeQL 50244148570, all success. Round 1 fixes re-run these on the new head; see PR #362's ledger. | `fbfe934c` | PR #362 |

## Review gates (Task 9)

- **Full suite** `npm test -- --force` at `f2b3b0f`: exit 1. 26/27 tasks passed; root `@karmyq/tests` failed one test, `sprint-151-adr-nav` (the live ADR menu now lists ADR-113, the expected menu did not). Mobile 4 suites / 17 tests passed. Fixed in `498c954` (ADR-113 added last in Infrastructure). Broken rule: adding an ADR also changes the live-menu test. Sweep: no other test or script enumerates the newest ADR (`grep ADR-112` across tests, scripts and apps); the landing gotcha now names the menu test.
- **/simplify** (four reviewers: reuse, simplification, efficiency, altitude), applied in `3fabdbd`: synchronous `open`, module-level outbox and inbox, one pass at a time, only the active role listed, `isDrillMessage` predicate, one `FLAGS` list and `set()` in the fixture, fixture timestamp check matches the app, parallel `list()` reads, unused `has()`, counters and re-exports removed. Kept, with reasons: the shared `utils/storage.ts` still swallows write errors (changing it touches the app's sign-in storage, so it is a follow-up for the maintainer, not PR B); the fixture keeps its own copy of the ID and participant rules (plain Node can't import the TypeScript model without a build step; the regression tests run the app's validation against fixture output); sender network calls stay sequential (25-record cap; order keeps the evidence simple); the release test keeps `--reset-cache` (EXPO_PUBLIC values are inlined at transform time).
- **/code-review** at `3fabdbd`, fixed in `498c954`: (1) guide step order could not show a dropped receipt: now set `dropNextReceipt` in the same call that turns the relay on; (2) a relay-accepted check-in could be stranded if the relay restarted: the sender now offers it until the peer receipt arrives, with a red-then-green test (fails with the old condition); (3) a late or repeated receipt could replace the stored one in the fixture: kept, with a red-then-green test; (4) no way to clear the 25-record store: guide section added; (5) "Not queued" shown for a later failure: split; (6) release test only minified: now both `--minify false` (Hermes) and `true`; (7) stale result after a role switch: dropped. Dismissed: (8) new tests belong in `tests/tdd/`: mobile has no TDD tier (a failing mobile test fails normal runs; scoped gotcha), and plan Task 8 says to keep the green tests in mobile regression. Step 5e sweep: no other doc or code treats relay acceptance as delivery (`senderStage`, guide and ADR all keep them apart).
- **/security-review**: the skill would not start, because this session's working directory is not the repository (the clone sits outside it and the shell returns to `/home/user`). Instead a read-only reviewer covered the same diff with the same brief: release isolation, data exposure, the fixture server, network and dependencies. It found nothing exploitable. It built its own release bundle with the flag set (5.4 MB, no drill marker, relay client, storage namespace or flag name). One below-threshold hardening was applied in the commit carrying this record: `POST /control` now needs a JSON content type, so a web page cannot flip fixture flags cross-origin (checked: text/plain gets 415; a `__proto__` key is ignored).
- **process-reviewer** at `fe21420`: PASS, ready to open the PR. Two guide notes applied in `fb2424a`: step 5 sets `dropNextSinkResponse` in the same call that turns the sync store on, and "Received and synced" says it needs the peer receipt as well as the sync confirmation. It also noted that the 415 check is verified by hand only.

## PR review (Step 5d)

**Round 1 (Codex, at `fbfe934c`): FAIL, 7 P1s.** Each was checked against the code before any change. Rule and sweep per Step 5e.

1. **Repeat offer let a later receipt replace the first.** Verified: the relay re-pended a check-in it already held a receipt for, so the next receipt bypassed the keep-first guard. Rule: a receipt the relay holds is final. Fix: the relay no longer re-holds a receipted check-in, never replaces a held receipt, and the sender now collects receipts before it re-offers. Check: new test (re-offer, then a different receipt) failed before the fix. Sweep: no other relay or sink path writes over a stored record (`server.js` sets each map entry only when absent).
2. **Sync confirmation did not survive a fixture restart.** Verified: the sink kept records in memory and confirmed them. Rule: a confirmation means the record is on disk. Fix: the sink writes its file (flushed) before it confirms and reloads it at start; the CLI defaults to a file in the temp folder (`DRILL_SINK_FILE` overrides). Check: new restart test failed before the fix. Sweep: the relay stays in memory on purpose (a forgetful relay is the scenario the resend test covers); the guide and fixture header now say which part keeps what.
3. **Release check proved only the marker's files.** Verified in part: no shipped module imports a drill file, and the transport imports the model, which holds the marker. The gap in what the check proves is real. Rule: prove release absence by the bundle's module list. Fix: the release test reads each bundle's source map and fails on any `features/emergency-drill/` file; positive controls bundle the drill entry (both minify modes) and the transport alone. ADR-113, the regenerated ADR page, `apps/mobile/claude.md` and the mobile gotcha now say so. Sweep: README and guide said "release builds never contain it"; both now say the release bundle leaves it out and the APK is not inspected yet.
4. **Guide did not establish the acceptance conditions.** Verified: no internet/server isolation step, and the 3-second retry can move a screen past a stage. Rule: the drill's acceptance must rest on evidence that survives retries. Fix: a readiness section takes the computer offline with ping checks on each emulator; a new import-allowlist test fails if a drill file imports anything beyond React Native, Expo, SecureStore or its own folder (and the fixture only `node:` modules); the fixture logs each injected fault in `events`, and the guide accepts a run only when both drops are listed. Sweep: every "You should see" cell now names evidence that survives a retry.
5. **"Queued" said nothing had left the phone.** Verified: sync is independent of relay state. Rule: a stage label claims only the evidence it reads. Fix: guide wording. Sweep: the UI label is "Queued on this device", which is accurate; no other doc used the phrase.
6. **Files outside the review allowlist.** Not a defect: the Sprint 156 archive (`4e28cdd`) and CodeQL gotcha (`6127674`) are the carry-forward the request required, and the design, plan, review packet and Dependabot gotcha edits are the Sprint 157 planning commits (`8cdff5c`, `147884f`, `54fa2cd`) that passed planning review. The round 1 prompt's allowlist left them out; the round 2 prompt lists them.
7. **Task 10 record incomplete.** Verified. Fix: this handoff's status, Quick Start and Task 10 row; the PR ledger names the CI runs for the reviewed head and records `feedback:check` run with the PR's whole diff staged.

Open, not counted as a finding: the v11.132.0 release bump waits on the maintainer's answer.

## Execution decisions and build notes

- Five nonblocking build notes from planning: say ten locked copies (done in PR A); use the completed Step 4 header; apply the selected release policy to the red test; add the mobile feature directory to the gotcha once it exists; keep the libc/allowlist lesson in the existing scoped gotcha.
- Android simulation only; actual BLE/LoRa hardware is unavailable; iPhone after Android real-transport validation. No capability claims from the advisory graph: it returned gaps for the mobile targets.

## Critical Implementation Notes

1. Android first. Use generated test identities only; never read real member data, location, credentials, or demo data. The release exclusion mechanism is proven before drill code ships.
2. Simulated transport is not Bluetooth, LoRa, or proof of range. Use two Android app instances and a local test relay; blocking internet and server access must not block the test relay. Label the simulation in the UI.
3. Persist before acknowledging receipt. Use stable message IDs and an idempotent drill sync sink; a lost response must not produce another logical record. Relay acceptance is not peer receipt, and peer receipt is not sync completion.
4. Carry Sprint 156 closeout commits only with the product PR. Verify alert closure separately.
5. Opening PR B is authorized. No merge, deploy or demo operation is.
