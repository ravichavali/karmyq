# Sprint 157: Android emergency drill — planning review pending

**Date:** 2026-12-17
**Branch:** `feature/sprint-157-android-emergency-drill` from verified v11.130.0 master, `84fb2e80`.
**Goal:** Prove Android offline check-in, peer receipt and reconnect recovery in a test-only simulation; clear both semver alerts in a separate SLA-first PR.
**Status:** Planning only. No implementation, push, merge, deploy or demo operations.
**Planning review:** Round 2 pending; fresh Claude Duet packet linked below.

**Step 5b self-audit:** The resulting round-1 snapshot was `8cdff5c6` (five draft findings fixed). **Step 5c:** Round 1 at `8cdff5c6`: FAIL, 1 P1. Findings verified and swept in the revision containing this handoff; round 2 is pending.

## Quick Start

1. Read this handoff, [design](../../docs/superpowers/specs/2026-12-17-sprint-157-android-emergency-drill-design.md), [plan](../../docs/superpowers/plans/2026-12-17-sprint-157-android-emergency-drill.md), and [Duet review packet](../../docs/superpowers/plans/2026-12-17-sprint-157-android-emergency-drill-duet-review.md). Run Step 5c before building; no prior chat or private memory required.
2. Separate execution follows review: reconcile live master and #359. Keep the dependency PR independent and prioritize its December 30 deadline; reuse the existing Android task branch, never branch off stale local master.
3. Execute the plan with `superpowers:subagent-driven-development` or `superpowers:executing-plans`. Checkpoint after at most three tasks and before long tests or reviews: commit, update task/state/SHA/evidence here, and say what is pending.
4. Maintenance approval for release remains separate. No demo story rotation and no work on the four Sprint 156 self-check notes.

## Carry-forward

[PR #360](https://github.com/ravichavali/karmyq/pull/360) shipped v11.130.0; deployment run 50138545710 succeeded on attempt 2. [Verified archive](archive/2026-12-17-sprint-156-verification-reliability-merge-record.md) and [CodeQL rename gotcha](../../docs/gotchas/codeql-dismissals-can-resurface-after-file-renames.md) came from local `docs/sprint-156-post-merge` commits `400659b1` and `1fb01a10`, carried locally as `4e28cdd0` and `6127674e`. Product PR only; no docs-only PR. #359 is open but rejected at `112b8e0c`; ask the maintainer whether to close it. PR A is a surgical semver splice from live master; alerts #195 and #196 remain open as last verified. If the dependency lane is not on track by Dec 22, escalate before the Dec 30 SLA.

Maintainer item only: the archived Dec 17 check estimated demo story deletion around Dec 25 (8.3 days remaining then); verify separately before any authorized action. No rotation in Sprint 157.

Android release policy is pending: prefer exclusion from release artifacts; a navigation guard proves only reachability. Storage choice is pending Task 1; any new dependency waits for PR A to land. Android simulation now; actual BLE/LoRa hardware unavailable; iPhone after Android real-transport validation. No capability claims from the advisory graph: it returned gaps for the mobile targets. No previous Persistent context section existed in the Sprint 156 post-merge handoff.

## Critical Implementation Notes

1. Android first. Use generated test identities only; never read real member data, location, credentials, or demo data. Resolve the release exclusion policy and prove its mechanism before writing drill code.
2. Simulated transport is not Bluetooth, LoRa, or proof of range. Use two Android app instances and a local test relay; blocking internet and server access must not block the test relay. Label the simulation in the UI.
3. Persist before acknowledging receipt. Use stable message IDs and an idempotent drill sync sink; a lost response must not produce another logical record. Relay acceptance is not peer receipt, and peer receipt is not sync completion.
4. Keep the dependency PR independent and first. Reject #359 at 112b8e0c; splice from live master and preserve unrelated lock metadata. Carry Sprint 156 closeout commits only with the product PR. Verify alert closure separately.
5. No push, merge, deploy, or demo operation is authorized by this packet.
