# Sprint 157 Implementation Plan

> **For agentic workers:** Use superpowers:subagent-driven-development or superpowers:executing-plans. For SDD use sonnet for implementers and per-task reviewers (haiku for a one-file mechanical task), opus for final whole-branch review.

**Goal:** Prove an Android check-in drill under simulated outage and resolve the two semver alerts independently before their SLA.
**Architecture:** A persistent drill core exchanges messages and evidence through isolated test adapters. The semver change has its own PR and does not depend on mobile work.
**Tech stack:** See `claude.md` → System Architecture and `apps/mobile/claude.md`.

## File map

| Target | Responsibility |
|---|---|
| `package.json`, `package-lock.json`, `tests/package.json` | PR A candidate files; review actual diff before adopting |
| Proposed `apps/mobile/features/emergency-drill/`, `apps/mobile/tests/tdd/` then `tests/regression/` within mobile | Drill core, adapters, UI and tests |
| `apps/mobile/app/` | Dev-only entry, exact router placement verified before adding files |
| Proposed `docs/guides/android-emergency-drill.md`, mobile README/context, ADR and index | Drill instructions, architecture and limits |
| `.claude/handoff/CURRENT_HANDOFF.md`, Sprint 156 archived record and CodeQL gotcha | PR B handoff and carry-forward |

## ⚠️ Critical Implementation Notes (read before Task 2)

1. Android first. The drill must be absent from production builds, use generated test identities only, and never read real member data, location, credentials, or demo data.
2. Simulated transport is not Bluetooth, LoRa, or proof of range. Use two Android app instances and a local test relay; blocking internet and server access must not block the test relay. Label the simulation in the UI.
3. Persist before acknowledging receipt. Use stable message IDs and an idempotent drill sync sink; a lost response must not produce another logical record. Relay acceptance is not peer receipt, and peer receipt is not sync completion.
4. Keep the dependency PR independent and first. Carry Sprint 156 closeout commits only with the product PR. Do not mark alerts closed based solely on CI or a merge.
5. Planning review is pending. No push, merge, deploy, or demo operation is authorized by this packet.

## Task 1: Reconcile bases and establish prerequisites
- [ ] Re-read live master, #359 and open alerts; inspect exact candidate diff and current ADR-059 gate; capture real lockfile inventory (locations, versions, ancestry).
- [ ] Keep PR A based on current master. Use #359 if its exact head and review workflow pass the same checks; if inadequate, take only its intended fix on a fresh dependency branch, not the Sprint 157 product branch.
- [ ] Verify Android emulator/dev and release-build toolchains, two-instance networking, existing persistent-storage and test capabilities. Report unavailable checks explicitly. Do not assume README offline snippets are working implementations. Verify ADR number with maintainer before minting it.

## Task 2: Verify PR A closes both dependency paths
- [ ] On the dependency candidate, inspect lockfile changes and run a clean `npm ci`; check the resolved 6.x and 7.x instances against both live advisory ranges, not against package names alone. The same check must flag each affected path on the unchanged base. Reject unrelated Expo/SDK, dependency, and lockfile churn; preserve any intentional integrity or metadata updates required for the fix.
- [ ] Verify dependency audit using the blocking CI entry point (`node scripts/audit-exemptions.js`; `.github/workflows/ci.yml:103`) and record the npm version and before/after inventory. No generated gate or extra upgrade needed if existing gates and closure evidence suffice.

## Task 3: Release PR A independently
- [ ] Run the gates in Tasks 9–10 against PR A; use the dependency-specific Validation ledger. Budget Dec 22 for evidence and Dec 23 for maintainer review; if at risk, raise the decision rather than wait for PR B.
- [ ] Merge/deploy only in execution with maintainer approval and `/deploy`; re-query both GitHub alerts after indexing, record actual dispositions, and surface unresolved paths before Dec 30. Marking a PR merged is not alert closure. Keep the Sprint 156 records off PR A. If its version or ledger is stale, do not edit Dependabot's branch without permission; use the separate dependency branch and preserve its attribution.

## Task 4: Establish PR B and write red tests

Begin after PR A is submitted or handed off to the maintainer; Android work need not wait for merge, deploy or alert indexing.
- [ ] Reuse the existing product branch; incorporate latest master, including PR A if merged, preserving both equivalent Sprint 156 closeout commits. Verify archive and both gotcha files against `docs/sprint-156-post-merge`; apply the Sprint 157 handoff as the successor, not an archive rewrite.
- [ ] Write mobile-local tests first. Red on lost queued message across reopen, duplicate records after retransmit, acknowledgment without durable write, false success with sink down, and reachable drill entry in release configuration. Match one positive delivery so a disconnected or disabled fixture cannot pass.

## Task 5: Persist drill messages and receipt evidence
- [ ] Implement shared TypeScript policy and storage adapter with a reopenable fixture. Persist stable IDs before send, dedup incoming messages before receipt, and ensure failed or repeated writes cannot turn into success. No real user storage namespace or production changes.

## Task 6: Wire local relay and idempotent sink
- [ ] Provide independently switchable local fixture endpoints. Inject loss and retry through the same adapter path the Android drill uses; prove replays produce one inbox and one sink record despite losing confirmations. Persistence and dedup evidence must come from real drill code, not stubbed predicates.
- [ ] Keep the fixture reachable on the emulator-local network while denying internet/real backend access. Record network conditions explicitly; no airplane-mode/radio claims inferred from a simulated outage.

## Task 7: Android UI and integrated acceptance
- [ ] Add the development-only entry, queued/relay/receipt/sync states and positive retry feedback. In two emulators run the spec drill; inspect persisted outcomes. Inspect a release artifact for the drill entry and fixture transport, using a distinctive marker that the same inspection finds in the dev artifact. Verify a release build cannot enter the drill via navigation or deep link and does not connect to fixtures. If either build is unavailable, mark it unverified; do not certify the milestone.

## Task 8: Guide, ADR, context and regression promotion
- [ ] Write the readiness guide, mobile README/context update and assigned ADR/index; regenerate the relevant landing pages using the established generator. Update onboarding only if affected; the drill must not appear in normal onboarding. Verify no production schema/API/event change, so there is no corresponding service registry update.
- [ ] Promote the passing mobile TDD tests deliberately to mobile regression. `.npmrc:4` disables lifecycle scripts; do not depend on posttest promotion. Verify discovery with the mobile Jest config and include exact suite evidence from CI: `.github/workflows/ci.yml:39` → root `package.json:16` (Turbo) → `apps/mobile/package.json:11` (Jest) → `apps/mobile/jest.config.js:21` (both folders). Run targeted mobile Jest for the specific regression; root `test:regression` is not the mobile runner. No DB or demo operations.

## Task 9: Quality gates on each PR
- [ ] Run testing (unit and regression); record failures and their fixes, not just exit status.
- [ ] Apply process-reviewer; record verdict. Run `/simplify`; record changes or reason to retain complexity. Run `/code-review`; resolve correctness findings. Run `/security-review`; record review of dependency diff or drill isolation as appropriate and justify dismissals.

## Task 10: Exact-head evidence and handoff on each PR
- [ ] Run final type check and `bash scripts/pre-commit-check.sh` once per final verification; use prescribed hooks. Run `npm run feedback:check` with the intended diff staged; use `npm run analyze:services` when dependencies change and discard unrelated generated churn rather than bundling it.
- [ ] When separately authorized to publish, use `.github/pull_request_template.md`, with exact-head Validation ledger and Step 5d review. Enumerate workflow runs, inspect conclusions/jobs against actual workflow requirements, reverify updated heads and sweep finding classes per Step 5e. Update handoff every ≤3 tasks and before long suites/reviews.

## Task 11: Product release and closeout (future authorization)
- [ ] Maintainer controls merge and deploy. Follow `/deploy` on approval and verify the run for the merge SHA, including skipped or failed jobs. Apply the carried CodeQL rename gotcha when interpreting scanning evidence. No demo operations. Close only the simulation milestone; leave real-radio and iPhone work unverified and pending.
