# Sprint 157 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task.
> **Subagent models:** Implementers and per-task reviewers run on `sonnet` (`haiku` for a one-file mechanical task); only the final whole-branch review runs on `opus`. Pass the model on every dispatch; SDD’s fix-loop escalation still applies.

**Goal:** Prove an Android check-in drill under simulated outage and resolve the two semver alerts independently before their SLA.
**Architecture:** A persistent drill core exchanges messages and evidence through isolated test adapters. The semver change has its own PR and does not depend on mobile work.
**Tech Stack:** See `claude.md` → System Architecture and `apps/mobile/claude.md`.

## File map

### Existing files to modify

| Target | Responsibility |
|---|---|
| `package.json`, `package-lock.json`, `tests/package.json` | PR A surgical manifest ranges and lock splice, plus the final release bump |
| `tests/regression/sprint-131-d9-security-overrides.test.ts` | Add the semver floor to the existing per-major table |
| Mobile README/context and ADR index | Drill instructions, architecture and limits |
| `.claude/handoff/CURRENT_HANDOFF.md`, Sprint 156 archived record and CodeQL gotcha | PR B handoff and carry-forward |

### New files to create

| Target | Responsibility |
|---|---|
| Proposed `apps/mobile/features/emergency-drill/`, `apps/mobile/tests/regression/` | Drill core, separate development entry, adapters and regression tests |
| Proposed `docs/guides/android-emergency-drill.md`, assigned ADR | Readiness guide and release isolation design |

## ⚠️ Critical Implementation Notes (read before Task 2)

1. Android first. Use generated test identities only; never read real member data, location, credentials, or demo data. Resolve the release exclusion policy and prove its mechanism before writing drill code.
2. Simulated transport is not Bluetooth, LoRa, or proof of range. Use two Android app instances and a local test relay; blocking internet and server access must not block the test relay. Label the simulation in the UI.
3. Persist before acknowledging receipt. Use stable message IDs and an idempotent drill sync sink; a lost response must not produce another logical record. Relay acceptance is not peer receipt, and peer receipt is not sync completion.
4. Keep the dependency PR independent and first. Reject #359 at 112b8e0c; splice from live master and preserve unrelated lock metadata. Carry Sprint 156 closeout commits only with the product PR. Verify alert closure separately.
5. No push, merge, deploy, or demo operation is authorized by this packet.

## Task 1: Reconcile bases and establish prerequisites

**Files:** Both manifests and lock (read), `.github/workflows/ci.yml`, `apps/mobile/package.json`, `apps/mobile/jest.config.js`

**Verification:** `git ls-remote origin refs/heads/master`; `gh api repos/ravichavali/karmyq/pulls/359`; `node --version`; `npm --version`; `adb devices`; verify local release toolchain from installed CLI.
- [ ] Read live master and alert ranges; reject #359@112b8e0c (run 50139252511, two minimatch regressions, 26 deleted libc fields). Start PR A on a fresh branch from live origin/master. Do not modify or close #359 without maintainer direction.
- [ ] Verify the CI Node major and record Node/npm versions. **Libc-preserving npm version: UNVERIFIED.** Prove candidate tool behavior on a scratch copy; never regenerate the PR lock. Inventory exact locked semver locations and all baseline libc path/value pairs (26 on the planning base); replan if live master has materially changed.
- [ ] Mobile decisions before Task 4: select local Android debug/release build setup and confirm maintainer policy (absence vs unreachable). For absence keep drill outside shipping `app/` and use a separately selected development entry/build graph; prove the local Expo/Metro wiring and positive/negative artifact probes before coding. A protected route is insufficient. For unreachable, only proceed after explicit policy selection and prove fail-closed entry/deep links and no fixture connection. Build release locally (for example, validate `npx expo run:android --variant release` on the installed CLI); EAS only with maintainer approval.
- [ ] Keep mobile red tests uncommitted in their final `tests/regression/` home rather than introducing a new tier: mobile's ordinary Jest discovers both folders. Verify installed storage options; SecureStore is the only declared storage candidate (not evidence that its persistence/limits suit the drill). Prove durable reopen and retry behavior with the selected adapter. If a new storage dependency is necessary, do not make a manifest/lock change before PR A merges; refresh PR B from master and verify the SDK map.

## Task 2: Prove and splice the two semver release lines

**Files:** `package.json`, `tests/package.json`, `package-lock.json`, named root regression suite

**Verification:** `npm exec --workspace=tests -- jest --runTestsByPath regression/sprint-131-d9-security-overrides.test.ts --runInBand`; `npm ci --engine-strict`; `npm ls semver --all`; `node scripts/audit-exemptions.js`.
- [ ] Add `['semver', { 6: '6.3.2', 7: '7.8.6' }]` to the existing major-floor regression table. Run the named suite against the unchanged lock: it must report the affected 6.x and 7.x paths, not merely fail to load. Then splice version/resolved/integrity using verified registry metadata in exactly ten locked copies (nine 6.x, one 7.x; no @types). Raise the two existing manifest ranges and their matching two lock ranges to the new floors. No other lock fields, deepmerge edits, added/removed lock keys, dedupe or regen.
- [ ] Compare parsed lockfiles against live base: identical package key set; only the allowed fields of ten locked copies plus the two range mirrors; identical libc path/value map with count 26 at the pinned base. Show the comparison rejects a removed libc field and new nested minimatch using disposable input. Use this scoped differential check, not a perpetual count assertion that would reject legitimate platform changes. Save the splice-commit result for the ledger. At the exact final head rerun the same comparison against the verified PR base, allowing only three additional fields: `package.json` `version`, `package-lock.json` top-level `version`, and `package-lock.json` `packages[""].version`. Require all three to equal the release derived from current master; reject any bump in the splice-only comparison. If the base changes, refresh the splice and final-head evidence.
- [ ] Run strict clean `npm ci` with engine checks, using the verified toolchain; confirm the lock is unchanged afterward. Run the named regression green and verify actual installed dependency tree and affected majors against live ranges. Run the standard blocking high/critical audit too (`node scripts/audit-exemptions.js`, CI :103); it does not cover these medium alerts (script :232).

## Task 3: Release PR A independently

**Files:** Dependency PR Validation ledger, workflow files, and `.claude/handoff/CURRENT_HANDOFF.md`

**Verification:** `gh run view <run-id> --json conclusion,jobs`; `gh api repos/ravichavali/karmyq/dependabot/alerts/195`; repeat for 196.
- [ ] Run the gates in Tasks 9–10 against PR A; use the dependency-specific Validation ledger. Budget Dec 22 for evidence and Dec 23 for maintainer review; if at risk, raise the decision rather than wait for PR B.
- [ ] Merge/deploy only in execution with maintainer approval and `/deploy`; re-query both GitHub alerts after indexing, record actual dispositions, and surface unresolved paths before Dec 30. Marking a PR merged is not alert closure. Replace the stale master handoff in PR A with a Sprint 157 dependency-lane handoff: #360 is merged/deploy verified; link the PR and deployment run, state PR A’s exact head, gate and alert status, SLA and next owner/action, and identify PR B and its pending decisions. Record pending checks explicitly; do not predeclare a merge, deploy or closure. After PR A merges, recheck actual outcome for PR B reconciliation. Keep the Sprint 156 archive and CodeQL gotcha off PR A.

## Task 4: Establish PR B and write red tests

**Files:** Product handoff, carried archive/gotcha; proposed `apps/mobile/tests/regression/emergency-drill.test.ts`

**Verification:** `git log --oneline origin/master..HEAD`; `npm test --workspace=apps/mobile -- --runTestsByPath tests/regression/emergency-drill.test.ts --runInBand` (red, uncommitted).

Begin after PR A is submitted or handed off to the maintainer; Android work need not wait for merge, deploy or alert indexing.
- [ ] Reuse the existing product branch; incorporate latest master, including PR A if merged, preserving both equivalent Sprint 156 closeout commits. Verify archive and both gotcha files against `docs/sprint-156-post-merge`; resolve any current-handoff conflict deliberately: retain PR B’s Android plan, pending decisions and archive links, and incorporate PR A’s verified PR/merge/deploy/alert evidence and any still-open dependency work. Do not take either side wholesale or rewrite the Sprint 156 archive.
- [ ] Write mobile-local tests first, uncommitted until green; no mobile TDD tier exists. Red on lost queued message across reopen, duplicate records after retransmit, acknowledgment without durable write, false success with sink down, and violations of the selected release policy: both policies must fail on a reachable drill or fixture connection in release; artifact exclusion must also fail if the drill marker is bundled, even behind a guard. Match one positive delivery so a disconnected or disabled fixture cannot pass.

## Task 5: Persist drill messages and receipt evidence

**Files:** Proposed drill feature core and regression file

**Verification:** `npm test --workspace=apps/mobile -- --runTestsByPath tests/regression/emergency-drill.test.ts --runInBand`.
- [ ] Implement shared TypeScript policy and storage adapter with a reopenable fixture. Persist stable IDs before send, dedup incoming messages before receipt, and ensure failed or repeated writes cannot turn into success. No real user storage namespace or production changes. When the drill feature path is created, add `apps/mobile/features/emergency-drill/` to the mobile gotcha sidecar and verify discovery on a child path.

## Task 6: Wire local relay and idempotent sink

**Files:** Proposed drill adapters, local test fixture and regression file

**Verification:** Run the targeted mobile Jest command from Task 5; assert fixture fault injection and durable replay outcomes.
- [ ] Provide independently switchable local fixture endpoints. Inject loss and retry through the same adapter path the Android drill uses; prove replays produce one inbox and one sink record despite losing confirmations. Persistence and dedup evidence must come from real drill code, not stubbed predicates.
- [ ] Keep the fixture reachable on the emulator-local network while denying internet/real backend access. Record network conditions explicitly; no airplane-mode/radio claims inferred from a simulated outage.

## Task 7: Android UI and integrated acceptance

**Files:** Proposed drill UI outside shipping route tree and local entry selection

**Verification:** `adb devices`; run verified Task 1 local drill and release commands, then the spec's emulator acceptance sequence.
- [ ] Add the development-only entry, queued/relay/receipt/sync states and positive retry feedback. In two emulators run the spec drill; inspect persisted outcomes. If exclusion is selected, inspect a local release artifact for the drill entry and fixture transport, using a distinctive marker that the same inspection finds in the dev artifact. For either policy, verify a local release build cannot enter the drill via navigation or deep link and does not connect to fixtures. If either build is unavailable, mark it unverified; do not certify the milestone.

## Task 8: Guide, ADR, context and regression verification

**Files:** Proposed drill guide and ADR, mobile README/context, ADR index, mobile regression suite

**Verification:** `npm run generate-docs --workspace=apps/landing`; `npm test --workspace=apps/mobile -- --listTests`; `git diff --check`.
- [ ] Write the readiness guide, mobile README/context update and assigned ADR/index; regenerate the relevant landing pages using the established generator. Update onboarding only if affected; the drill must not appear in normal onboarding. Verify no production schema/API/event change, so there is no corresponding service registry update.
- [ ] Keep the now-green tests in mobile regression. `.npmrc:4` disables lifecycle scripts. Verify discovery with the mobile Jest config and include exact suite evidence from CI: `.github/workflows/ci.yml:39` → root `package.json:16` (Turbo) → `apps/mobile/package.json:11` (Jest) → `apps/mobile/jest.config.js:21` (both folders). Run targeted mobile Jest for the specific regression; root `test:regression` is not the mobile runner. No DB or demo operations.

## Task 9: Quality gates on each PR

**Files:** Each PR diff, Validation ledger, review and handoff records

**Verification:** `npm test -- --force` plus the explicit review steps below.
- [ ] Run testing (unit and regression); record failures and their fixes, not just exit status.
- [ ] Apply process-reviewer; record verdict.
- [ ] Run `/simplify` on the PR diff.
  Verification: record adjustments or reasons to retain complexity.
- [ ] Run `/code-review` on the PR diff.
  Verification: resolve or justify each finding against the exact head.
- [ ] Run `/security-review` on the PR diff.
  Verification: record dependency or release-isolation findings and justify dismissals.

## Task 10: Exact-head evidence and handoff on each PR

**Files:** PR template, Validation ledger, handoff and affected CI workflow

**Verification:** `npm run type-check --workspace=apps/mobile`; `bash scripts/pre-commit-check.sh`; `npm run feedback:check`; exact-head `gh run view <id> --json conclusion,jobs` when published.
- [ ] Run final type check and `bash scripts/pre-commit-check.sh` once per final verification; use prescribed hooks. Run `npm run feedback:check` with the intended diff staged; use `npm run analyze:services` when dependencies change and discard unrelated generated churn rather than bundling it.
- [ ] When separately authorized to publish, use `.github/pull_request_template.md`, with exact-head Validation ledger (including PR A’s final-head allowlist comparison from Task 2 and the separately recorded splice evidence) and Step 5d review. Enumerate workflow runs, inspect conclusions/jobs against actual workflow requirements, reverify updated heads and sweep finding classes per Step 5e. Update handoff every ≤3 tasks and before long suites/reviews.

## Task 11: Product release and closeout (future authorization)

**Files:** Product release run, handoff and archive

**Verification:** `gh run view <id> --json headSha,conclusion,jobs` after approved release.
- [ ] Maintainer controls merge and deploy. Follow `/deploy` on approval and verify the run for the merge SHA, including skipped or failed jobs. Apply the carried CodeQL rename gotcha when interpreting scanning evidence. No demo operations. Close only the simulation milestone; leave real-radio and iPhone work unverified and pending.
