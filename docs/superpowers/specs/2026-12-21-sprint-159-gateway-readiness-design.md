# Sprint 159: Gateway Readiness — Design Spec

**Status:** Approved — Claude Duet round 2 PASS at `99a7a880` (0 P1s; 5 notes carried into the build)
**Base:** Sprint 158 merge `903a905b` (v11.133.0)
**Version:** Proposed v11.133.1; verify against master at implementation.

## Overview

Members should be able to trust that a gateway they select belongs to their prepared community. Sprint 158 verifies backend enrollment during gateway setup (`packages/emergency-gateway/src/gateway.ts:280`), but the mobile member link sends its hello at `apps/mobile/features/emergency-radio/gateway/client.ts:179` without first verifying backend approval. Close that gap before hardware arrives. Before feature work, submit Task 0’s small process change on its own branch and PR from master for maintainer review.

**Done:** The normal member pairing path rejects an unapproved gateway before member hello, accepts a correctly approved gateway in a software drill, and has a repeatable physical test procedure. Hardware may be unavailable for a couple of months; neither a purchase nor a predicted delivery date is a dependency.

## Data model, API and UI

No database migration or new HTTP endpoint planned. Persist and present the existing backend-signed enrollment on the local gateway link. This changes the member-link protocol: the gateway currently expects member hello first (gateway.ts:320). Add a gateway-authenticated, not yet member-authenticated, pre-hello `get_gateway_enrollment` request and `gateway_enrollment` reply, then require the normal member hello before allowing member operations. No old-protocol compatibility path is required: no gateways are deployed. Bind the proof to the live link identity and prepared community context before member hello. Keep direct Bluetooth behavior unchanged. Surface an actionable approval or re-provisioning error in the existing pairing flow; do not introduce a new screen.

A LAN peer that can complete the gateway-side link handshake can request this reply before proving membership. Accept disclosure of the community ID, region, epoch and gateway public keys on that local link for offline verification. Limit the reply to the signed public enrollment and fields needed to verify it; exclude member data, private keys and channel secrets. This exchange authorizes no member operations.

## State and concurrency

The emergency screen owns current account and community selection; the session owns one immutable prepared snapshot and its pairing attempt. Capture member, community, epoch, pinned release key, region and admin bundle from that preparation; verify enrollment against that same snapshot and the paired gateway identity and link fingerprint. Never combine values from a newer preparation with the pending link.

In GatewayRadioTransport.open, fetch and verify enrollment after channel.open and before the member hello. Thread the screen’s existing freshness check into the transport; the current transport does not have that check. Run it again after enrollment verification and immediately before hello, including after async signing. Sign-out, account switch, community switch or epoch rotation detected while pending invalidates the old attempt: close the link, write no member hello, and publish no session. (Implementation, Codex PR rounds 1–2: detected while the welcome is pending, after hello was written, the attempt closes the link and publishes no session; the hello cannot be taken back.) Offline is expected; use the local prepared snapshot, not a new backend request. Missing or expired preparation fails closed.

Offline verification cannot see mid-epoch revocation. A revoked gateway with otherwise valid current-epoch enrollment may still verify offline until the prepared authorization expires or the phone learns the new epoch. Rotate the epoch and refresh preparation to exclude it; do not promise immediate offline recall.

Screen-level checks that cannot run remotely belong on the maintainer’s Mac/Xcode iOS device bench and Android SDK physical-device bench when equipment arrives. Keep them distinct from the software regression tests and outside Sprint 159’s exit criteria.

## User guides and docs

Update the [hardware guide](../../guides/emergency-radio-hardware.md) with prerequisites, re-provisioning and evidence capture; update the [member guide](../../guides/emergency-radio.md) with pairing refusal, recovery and the offline revocation/epoch-rotation limits. Update [ADR-114](../../adr/ADR-114-community-emergency-radio-mode.md) with the member-side enrollment requirement and refresh the affected landing docs.

## Physical acceptance (deferred)

When equipment is available, use a controlled test build to exercise direct Android/iPhone Bluetooth and the USB gateway path over local Wi-Fi. Record the build SHA, phone OS and radio firmware, region/channel readback, gateway restart and re-pairing, and signed peer receipt separately from gateway acceptance. Record release APK/IPA inspection separately; run it earlier where toolchains allow. No production activation follows automatically.

## Critical implementation notes

1. Keep production gates off. Use generated identities and disposable services; do not use demo data.
2. Authenticate the gateway before sending member hello or member data. Verify backend enrollment against the prepared release-key pin and expected community, epoch, gateway identity, link fingerprint, admin bundle and region. Reuse the existing enrollment format and signing primitives rather than designing new cryptography.
3. Fail closed on missing or invalid enrollment and incompatible saved state. Require re-provisioning where legacy records lack the proof; never fall back to unauthenticated pairing.
4. Report software, native artifact and physical results separately. Hardware is not a Sprint 159 exit criterion; activation remains blocked pending physical acceptance and maintainer approval.

## Planning review

Round 1: FAIL, three P1s, Claude Duet at `84c38ebc`. Round 2: PASS, zero P1s, Claude Duet at `99a7a880`; five notes carried into the build.

| Note | Disposition |
|---|---|
| N1: Publication history | Replaced stale handoff status with the maintainer’s Windows push and separate Linux baseline evidence. |
| N2: Review state | Updated spec, plan and handoff to round 2 PASS. |
| N3: Pre-member enrollment disclosure | Accepted and bounded public-enrollment disclosure in the spec; added explicit Task 8 security-review focus. |
| N4: Hook platform and Windows coverage | Task 0 records where hooks pass; a separate Task 1a covers the two win32 test failures without weakening production checks. |
| N5: Process PR boundary | Task 0 is its own small PR from master for maintainer review, not part of the gateway PR. |

| Finding | Verdict | Fix | Sweep |
|---|---|---|---|
| P1-1: process work missing; role-swap conflicts with Step 5d | Verified: Task 1 was first and draft role rules overrode the standing PR cap | Task 0 precedes feature work; remove operational swap and list it only as a proposal | Checked spec overview, plan ordering and review rules, and handoff Quick Start; Task 0 names all four policy surfaces and the maintainer review |
| P1-2: stale attempt can reach member hello | Verified: screen owns selection; current transport opens/signs and sends before its caller can discard the result | Verify immutable preparation, recheck freshness after verification and signing, close stale links before hello | Checked member pair/reconnect callers, session wiring and transport; spec state section, Tasks 2 and 4, and handoff now require the same boundary and named device benches |
| P1-3: Sprint 158 waiting items dropped | Verified against the merge handoff and maintainer’s branch list; 157 ref now absent remotely | Restore dated items, distinguish historical status from current branch observation | Checked both handoffs’ carry-forward sections, spec scope and plan docs task; unrelated items remain tracked, not feature tasks |
| P2-1: wrong hello citation | Verified: client.ts:94 is the link handshake; member request begins at line 179 | Cite member request | Checked all three docs for hello/citations; distinguish both messages |
| P2-2: protocol change omitted | Verified: gateway.ts:320 rejects a first member message other than hello | Name pre-hello request/reply and cutover | Checked spec contract, Tasks 3–4 and handoff; no compatibility fallback or pre-auth member operations |
| P2-3: offline revocation unspecified | Verified: prepared offline state cannot learn revocation while disconnected | Document epoch rotation, refresh and expiry; update member guide in build | Checked spec state, plan docs and handoff; activation claims do not imply immediate recall |
| P2-4: Windows push environment | Verified against prior hook output: POSIX state mode and schema fixture failures | Use Linux hook; no Windows product/test changes in this packet | Checked Task 0, final verification and handoff; record platform or blocker with review SHA |

The implementation red tests in Task 2 enforce the transport ordering and stale-attempt rule; no runtime tests change in this planning patch. Carry the new async boundary into the existing offline-authorization gotcha during implementation.
