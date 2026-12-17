# Sprint 157: Android emergency drill — Design Spec

**Date:** 2026-12-17
**Status:** Scope selected; Step 5c review pending
**Product branch:** `feature/sprint-157-android-emergency-drill`
**Verified base:** `84fb2e805fccd3ed961747faed752e6b4d9642c7`, v11.130.0. Derive each release from then-current master; do not reserve a version.

## Overview

A community should be able to practice sending a safety check-in before relying on emergency communications. Start on Android with a development-only “I’m safe” drill. Two emulator instances exchange a check-in through a local transport simulator while the application server and internet are unavailable; reconnect to an isolated drill sync sink and verify the logical record is saved once even when delivery retries.

**Core principle:** report only what the app has evidence for. A simulator proves recovery and delivery behavior, not field readiness.

## Arc and boundaries

Sprint 157 builds the Android simulation and readiness guide. Follow-on: validate on two Android phones with real BLE-connected radios; then port the validated flow to iPhone. Hardware is not available now. No production emergency mode, actual BLE/LoRa, hardware acquisition, other message types, real identities, new cryptography, background delivery guarantees, or live deployment of the drill. Community-held keys and membership decisions belong to the later real-transport design. BUG-138, demo story rotation, and the four Sprint 156 self-check notes remain out.

The December 5–6 emergency mesh and opt-in drill entries in [IDEAS](../../IDEAS.md#2026-12-05-architecture--emergency-offline-mesh-over-ble--lora-future-sprint) are roadmap inputs, not validated hardware claims. Mobile context identifies the Expo Router layout (apps/mobile/claude.md:6); the existing mobile Jest runner is Node-based (apps/mobile/jest.config.js:18).

## Data model and API

No production schema, endpoint, registry, or permission changes. Proposed drill-only local records: immutable message ID, fixture sender and recipient, fixed check-in kind, local creation time, receipt/sync evidence, and pending retry state. Namespace persisted state to the drill. Keep relay and sink separate in the fixture so turning off the sink leaves peer exchange possible. The sink upserts by message ID and returns a durable confirmation; duplicate IDs must never turn into duplicate check-ins. Exact local storage mechanism and relay wiring are verified at Task 1, not assumed installed.

## Mobile changes and acceptance

- A development-only entry shows “Simulated drill,” lets the test sender queue a check-in, and shows the recipient inbox. A release route/deep link must not expose the drill or start a fixture connection.
- Sender progression: queued → accepted by simulator → peer received → synced, with the last two backed by distinct confirmations. Store peer and sync evidence independently so late/duplicate acknowledgments cannot regress either. Retry after restart or a disconnected sink without needing to re-enter the check-in.
- Capture two-emulator evidence: queue before relay is available; recover after restart; enable only local peer relay; drop a peer receipt and confirm one inbox record after replay; restore sink and drop its first response; verify one sink record and eventually confirmed sync. Use fake fixtures only.

## SLA-first dependency PR

Plan remediation of open Dependabot alerts #195 (6.x, patched floor 6.3.2) and #196 (7.x, patched floor 7.8.6), checked via GitHub REST on Dec 17. [PR #359](https://github.com/ravichavali/karmyq/pull/359) is the candidate, not proof. Its inspected head is `112b8e0cb3b8175ebb7d3d43f5b63c2c74c08fea`; REST lists the root manifest, lockfile and tests manifest. Verify live alert paths, all resolved affected copies, and real dependency gates before using it. No broad upgrade wave.

Do not count on the Android PR by Dec 30. Target dependency handoff by Dec 22 and maintainer review by Dec 23, leaving remediation buffer; these are proposed checkpoints, not commitments. If tooling, review availability, or candidate closure is uncertain at the Dec 22 checkpoint, surface a separate maintainer decision on how to meet the SLA. Dependency execution needs a separate execution turn; no implementation in this planning chat.

## User guide and doc updates

Add a source guide in `docs/guides/android-emergency-drill.md` covering isolated setup, readiness checklist, drill sequence, interpreting receipts, and what is not proven. Link from the mobile README; expose it through the existing landing docs generator according to `apps/claude.md`, without hand-editing generated pages. Record the architectural boundary with an ADR at the maintainer-assigned number (pending). No user-facing feature claim for the dependency PR; record dependency rationale and evidence in its ledger and update the testing guide only if instructions change.

## Critical Implementation Notes

1. Android first. The drill must be absent from production builds, use generated test identities only, and never read real member data, location, credentials, or demo data.
2. Simulated transport is not Bluetooth, LoRa, or proof of range. Use two Android app instances and a local test relay; blocking internet and server access must not block the test relay. Label the simulation in the UI.
3. Persist before acknowledging receipt. Use stable message IDs and an idempotent drill sync sink; a lost response must not produce another logical record. Relay acceptance is not peer receipt, and peer receipt is not sync completion.
4. Keep the dependency PR independent and first. Carry Sprint 156 closeout commits only with the product PR. Do not mark alerts closed based solely on CI or a merge.
5. Planning review is pending. No push, merge, deploy, or demo operation is authorized by this packet.

## Planning review

| Round | Finding | Verdict | Fix / sweep |
|---|---|---|---|
| 1 | Pending Duet | Not run | — |
