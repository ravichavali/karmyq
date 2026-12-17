# Sprint 157: Android emergency drill — Design Spec

**Date:** 2026-12-17
**Status:** Planning review complete: PASS at `147884fe`; execution decisions pending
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

- A development-only entry shows “Simulated drill,” lets the test sender queue a check-in, and shows the recipient inbox. A release route/deep link must not expose the drill or start a fixture connection. **Pending maintainer choice:** require absence from release artifacts (recommended), or allow inert bundled code with no release entry or fixture connections. For absence, put the drill screen and adapters outside Expo Router's shipping `app/` tree; load them from a separate local Android drill entry/build graph, not via a protected route in `app/`. Prove the installed Metro entry configuration and artifact exclusion in Task 1 before Task 4. A navigation guard alone does not prove absence.
- Sender progression: queued → accepted by simulator → peer received → synced, with the last two backed by distinct confirmations. Store peer and sync evidence independently so late/duplicate acknowledgments cannot regress either. Retry after restart or a disconnected sink without needing to re-enter the check-in.
- Capture two-emulator evidence: queue before relay is available; recover after restart; enable only local peer relay; drop a peer receipt and confirm one inbox record after replay; restore sink and drop its first response; verify one sink record and eventually confirmed sync. Use fake fixtures only.

## SLA-first dependency PR

Plan remediation of open Dependabot alerts #195 (6.x, patched floor 6.3.2) and #196 (7.x, patched floor 7.8.6), checked via GitHub REST on Dec 17. [PR #359](https://github.com/ravichavali/karmyq/pull/359) is not the implementation vehicle. Its inspected head `112b8e0c` is rejected: [CI run 50139252511](https://github.com/ravichavali/karmyq/actions/runs/50139252511) failed the existing minimatch floor and the candidate diff removes all 26 `libc` fields. PR A starts fresh from live master: patch the ten locked `semver` copies (nine 6.x and one 7.x; not `@types/semver`), the two manifest ranges, and their two lockfile range mirrors. Preserve all other lock metadata and keys. For the final PR A head only, also allow the release bump in exactly root `package.json` `version`, top-level `package-lock.json` `version`, and `package-lock.json` `packages[""].version`. Compare both the splice commit and the final head with their verified master base; require all three final release values to agree. PR A updates the current handoff for the semver lane without taking the Sprint 156 archive or gotcha; PR B retains those records and reconciles PR A’s validated outcomes into its handoff. Add a semver floor to the existing lock regression table; the ADR-059 high/critical gate does not prove medium alert closure (`scripts/audit-exemptions.js:232`). Keep #359 unchanged pending maintainer decision.

Do not count on the Android PR by Dec 30. Target dependency handoff by Dec 22 and maintainer review by Dec 23, leaving remediation buffer; these are proposed checkpoints, not commitments. If tooling, review availability, or candidate closure is uncertain at the Dec 22 checkpoint, surface a separate maintainer decision on how to meet the SLA. Dependency execution needs a separate execution turn; no implementation in this planning chat.

## User guide and doc updates

Add a source guide in `docs/guides/android-emergency-drill.md` covering isolated setup, readiness checklist, drill sequence, interpreting receipts, and what is not proven. Link from the mobile README; expose it through the existing landing docs generator according to `apps/claude.md`, without hand-editing generated pages. Record the architectural boundary with an ADR at the maintainer-assigned number (pending). No user-facing feature claim for the dependency PR; record dependency rationale and evidence in its ledger and update the testing guide only if instructions change.

## Critical Implementation Notes

1. Android first. Use generated test identities only; never read real member data, location, credentials, or demo data. Resolve the release exclusion policy and prove its mechanism before writing drill code.
2. Simulated transport is not Bluetooth, LoRa, or proof of range. Use two Android app instances and a local test relay; blocking internet and server access must not block the test relay. Label the simulation in the UI.
3. Persist before acknowledging receipt. Use stable message IDs and an idempotent drill sync sink; a lost response must not produce another logical record. Relay acceptance is not peer receipt, and peer receipt is not sync completion.
4. Keep the dependency PR independent and first. Reject #359 at 112b8e0c; splice from live master and preserve unrelated lock metadata. Carry Sprint 156 closeout commits only with the product PR. Verify alert closure separately.
5. No push, merge, deploy, or demo operation is authorized by this packet.

## Planning review

| Round | Finding | Verdict | Fix / sweep |
|---|---|---|---|
| 1 · 8cdff5c6 | P1-1: “#359@112b8e0c is not a usable candidate.” | Confirmed: failed exact-head run; two minimatch 10.2.6 nodes; 26 libc deletions. Only dev-owned jest-config depends on deepmerge; its candidate flag is defensible but outside the splice. | Fresh branch; test the exact lock allowlist and full libc path/value set; update existing Dependabot gotcha. |
| 1 | P2-2: “scripts/audit-exemptions.js:232 evaluates only high/critical” | Confirmed. | Plan dedicated semver floor with red/green evidence; keep audit as complementary gate. |
| 1 | P2-3: “apps/mobile has no tdd tier” | Confirmed: mobile manifest :11 and Jest matcher :21–24. | Use uncommitted red tests in the final regression folder; add mobile gotcha. |
| 1 | P2-4: “Stack.Protected only blocks navigation.” | Confirmed as a proof gap: plan used the production route tree and lacked a separately proven build graph. Exact Expo/Metro mechanism remains unverified until Task 1. | Pending maintainer policy; separate drill entry for absence; artifact positive/negative controls and release runtime check. |
| 1 | P2-5: “No AsyncStorage/SQLite in apps/mobile/package.json” | Confirmed: only SecureStore declared in this category. | Pick and prove bounded storage; any new dependency waits for PR A and uses refreshed lock base. |
| 1 | P2-6: “Step 4 format: per-task Files + verification command” | Confirmed against sprint-planning Step 4. | All tasks list targets and verification; three review gates get separate evidence lines. |
| 1 | P3: demo date, audit SHA, note 5, local Android release build | Confirmed: archive :63 records 8.3 days on Dec 17; round 1 reviewed 8cdff5c6. | Restore maintainer item, label actual audited snapshot, remove status from shared note, require local release evidence; EAS only on approval. |
| 2 · 147884fe | P2-1: Lock allowlist vs release bump | Confirmed: handoff README :83 and release precedent `89f3595d`. | Spec, plan, handoff and lock gotcha distinguish splice and final-head allowlists; compare both and verify release version agreement. |
| 2 · 147884fe | P2-2: PR A handoff | Confirmed: master handoff still calls #360 open and says to merge. | PR A gets a truthful dependency-lane handoff; PR B preserves the reviewed product plan and incorporates confirmed PR A status on synchronization. No archive or gotcha moved to PR A. |
| 2 · 147884fe | Five build notes | Nonblocking. | Copy terminology, full header and policy-specific red test addressed here; add future scope at Task 5; retain the existing lock gotcha rather than split it. |
| **Final** | **PASS: 0 P1; two rounds, no round 3** | Claude, read-only at `147884fe`. | Both P2 fixes are in the Step 6 commit containing this table. |
