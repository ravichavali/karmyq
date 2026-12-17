# Sprint 157: Android emergency drill — planning finalized

**Date:** 2026-12-17
**Branch:** `feature/sprint-157-android-emergency-drill` from verified v11.130.0 master, `84fb2e80`.
**Goal:** Prove Android offline check-in, peer receipt and reconnect recovery in a test-only simulation; clear both semver alerts in a separate SLA-first PR.
**Status:** Planning only. No implementation, push, merge, deploy or demo operations.
**Planning review:** Complete; no round 3.

**Step 5b self-audit:** Round-1 snapshot `8cdff5c6` (five draft findings fixed). **Planning review:** 2 rounds, PASS at `147884fe`, 2 P2 fixed in the Step 6 commit containing this handoff, 5 P3 build notes recorded below.

## Quick Start

1. Read this handoff, [design](../../docs/superpowers/specs/2026-12-17-sprint-157-android-emergency-drill-design.md), [plan](../../docs/superpowers/plans/2026-12-17-sprint-157-android-emergency-drill.md), and [Duet review packet](../../docs/superpowers/plans/2026-12-17-sprint-157-android-emergency-drill-duet-review.md). Step 5c is complete; the packet is retained as the reviewed round-2 record, not an invitation for another round.
2. Start in a fresh execution chat at Task 1. Reconcile live master and #359; prioritize independent PR A ahead of the December 30 SLA. Reuse the existing Android task branch, never branch off stale local master.
3. Execute the plan with `superpowers:subagent-driven-development` or `superpowers:executing-plans`. Checkpoint after at most three tasks and before long tests or reviews: commit, update task/state/SHA/evidence here, and say what is pending.
4. Maintenance approval for release remains separate. No demo story rotation and no work on the four Sprint 156 self-check notes.

## Carry-forward

[PR #360](https://github.com/ravichavali/karmyq/pull/360) shipped v11.130.0; deployment run 50138545710 succeeded on attempt 2. [Verified archive](archive/2026-12-17-sprint-156-verification-reliability-merge-record.md) and [CodeQL rename gotcha](../../docs/gotchas/codeql-dismissals-can-resurface-after-file-renames.md) came from local `docs/sprint-156-post-merge` commits `400659b1` and `1fb01a10`, carried locally as `4e28cdd0` and `6127674e`. Product PR only; no docs-only PR. #359 is open but rejected at `112b8e0c`; ask the maintainer whether to close it. PR A is a surgical semver splice from live master; alerts #195 and #196 remain open as last verified. If the dependency lane is not on track by Dec 22, escalate before the Dec 30 SLA.

Maintainer item only: the archived Dec 17 check estimated demo story deletion around Dec 25 (8.3 days remaining then); verify separately before any authorized action. No rotation in Sprint 157.

Android release policy is pending: prefer exclusion from release artifacts; a navigation guard proves only reachability. Storage choice is pending Task 1; any new dependency waits for PR A to land. Android simulation now; actual BLE/LoRa hardware unavailable; iPhone after Android real-transport validation. No capability claims from the advisory graph: it returned gaps for the mobile targets. No previous Persistent context section existed in the Sprint 156 post-merge handoff.

## Execution decisions and build notes

- Maintainer decisions pending: Android release policy (artifact absence vs unreachable), disposition of #359, ADR number, and authorization to push PR A. PR A can be prepared independently of Android’s release-policy decision once execution starts.
- PR A replaces master’s stale #360 handoff with accurate dependency-lane progress; PR B carries the Sprint 156 archive and CodeQL gotcha and reconciles verified PR A outcomes into the Android handoff when incorporating master.
- Verify PR A’s splice against the base, then verify its final head allowing only the same splice plus root manifest version and the two lockfile release-version fields. No wider lock regeneration or metadata churn.
- Five nonblocking build notes: say ten locked copies (three are dev-only); use the completed Step 4 header; apply the selected release policy to the red test; add the mobile feature directory to the gotcha once it exists; keep the libc/allowlist lesson in the existing scoped gotcha unless there is a later need to split it.

## Critical Implementation Notes

1. Android first. Use generated test identities only; never read real member data, location, credentials, or demo data. Resolve the release exclusion policy and prove its mechanism before writing drill code.
2. Simulated transport is not Bluetooth, LoRa, or proof of range. Use two Android app instances and a local test relay; blocking internet and server access must not block the test relay. Label the simulation in the UI.
3. Persist before acknowledging receipt. Use stable message IDs and an idempotent drill sync sink; a lost response must not produce another logical record. Relay acceptance is not peer receipt, and peer receipt is not sync completion.
4. Keep the dependency PR independent and first. Reject #359 at 112b8e0c; splice from live master and preserve unrelated lock metadata. Carry Sprint 156 closeout commits only with the product PR. Verify alert closure separately.
5. No push, merge, deploy, or demo operation is authorized by this packet.
