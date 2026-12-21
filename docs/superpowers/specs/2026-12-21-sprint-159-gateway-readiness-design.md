# Sprint 159: Gateway Readiness — Design Spec

**Status:** Scope agreed; design pending Claude Duet review
**Base:** Sprint 158 merge `903a905b` (v11.133.0)
**Version:** Proposed v11.133.1; verify against master at implementation.

## Overview

Members should be able to trust that a gateway they select belongs to their prepared community. Sprint 158 verifies backend enrollment during gateway setup (`packages/emergency-gateway/src/gateway.ts:280`), but the mobile member link sends its hello at `apps/mobile/features/emergency-radio/gateway/client.ts:94` without first verifying backend approval. Close that gap before hardware arrives.

**Done:** The normal member pairing path rejects an unapproved gateway before member hello, accepts a correctly approved gateway in a software drill, and has a repeatable physical test procedure. Hardware may be unavailable for a couple of months; neither a purchase nor a predicted delivery date is a dependency.

## Data model, API and UI

No database migration or new HTTP endpoint planned. Persist and present the existing backend-signed enrollment on the local gateway link. Bind the proof to the live link identity and prepared community context before member hello. Keep direct Bluetooth behavior unchanged. Surface an actionable approval or re-provisioning error in the existing pairing flow; do not introduce a new screen.

## User guides and docs

Update the [hardware guide](../../guides/emergency-radio-hardware.md) with prerequisites, re-provisioning and evidence capture; update the [member guide](../../guides/emergency-radio.md) with pairing refusal and recovery. Update [ADR-114](../../adr/ADR-114-community-emergency-radio-mode.md) with the member-side enrollment requirement and refresh the affected landing docs.

## Physical acceptance (deferred)

When equipment is available, use a controlled test build to exercise direct Android/iPhone Bluetooth and the USB gateway path over local Wi-Fi. Record the build SHA, phone OS and radio firmware, region/channel readback, gateway restart and re-pairing, and signed peer receipt separately from gateway acceptance. Record release APK/IPA inspection separately; run it earlier where toolchains allow. No production activation follows automatically.

## Critical implementation notes

1. Keep production gates off. Use generated identities and disposable services; do not use demo data.
2. Authenticate the gateway before sending member hello or member data. Verify backend enrollment against the prepared release-key pin and expected community, epoch, gateway identity, link fingerprint, admin bundle and region. Reuse the existing enrollment format and signing primitives rather than designing new cryptography.
3. Fail closed on missing or invalid enrollment and incompatible saved state. Require re-provisioning where legacy records lack the proof; never fall back to unauthenticated pairing.
4. Report software, native artifact and physical results separately. Hardware is not a Sprint 159 exit criterion; activation remains blocked pending physical acceptance and maintainer approval.

## Planning review

Pending round 1. Record round, tested SHA, findings, verdict and sweep here.
