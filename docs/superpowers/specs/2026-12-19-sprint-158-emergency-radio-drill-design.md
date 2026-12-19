# Sprint 158: Community emergency radio foundation — Design Spec

**Date:** 2026-12-19
**Status:** Design choices confirmed; dependency approval and hardware acceptance pending
**Version:** v11.132.0 → v11.133.0 (maintainer choice, 2026-12-19; recheck live master before edit)
**Sprint Branch:** `feature/sprint-158-emergency-radio-drill`
**Base:** `docs/sprint-157-post-merge` at `8fc50435bf11420d9188e7626e2e7f1657a4cc3c`; master checked at `85fe66711f2bde1012dbb383953141a6847ee8ff` (v11.132.0).

## Overview

Sprint 157 built an Android-only simulated check-in drill. Its native APK and two-device runs remain unverified ([guide](../../guides/android-emergency-drill.md); [ADR-113](../../adr/ADR-113-android-emergency-drill-release-exclusion.md)). The maintainer wants a larger Sprint 158 slice: a member-app Settings flow, short community emergency messages, and both direct BLE-to-radio and shared local-gateway paths on Android and iPhone. The initial hardware trial will use US-band radios, but region selection must be global and configurable. The maintainer has a Mac with Xcode, no iPhone, and no Android phones or radios yet.

This sprint puts the code, guides, and production policy in place while **keeping member activation gated off** until a two-phone/two-radio run, gateway run, native artifact checks and security acceptance are complete. A green simulator or fake-radio test proves software behavior, not radio range, offline field reliability or emergency readiness. The first payloads are three predefined statuses with optional manually selected coarse location, never free text or automatic GPS.

### Core Principle: Availability claims follow evidence

An app stage, document or release gate may claim only the local persistence, radio handoff, peer receipt or server sync that its own evidence proves.

## Arc and boundary

- **Sprint 157 — complete:** generated-identity HTTP simulation, outbox, peer receipt and idempotent sink; release JavaScript exclusion proved on Android; native APK and emulator acceptance not run.
- **Sprint 158 — this design:** production policy and gated Settings UI, signed short-message envelope, pre-provisioned offline membership and community key, direct BLE radio client, shared local gateway, Android/iOS guides and software checks. Hardware acceptance stays pending.
- **Later activation:** acquire regional devices, verify each path on real phones and radios, perform security and accessibility acceptance, then ask the maintainer to authorize opening the release gate. Neither merge nor deploy is authorization to open it.

## New concepts and policy

| Concept | Decision |
|---|---|
| Community enablement | A live community admin prepares/enables emergency mode while online. The mode is off by default. Active members may use it only after pre-enrollment, radio or local-gateway setup, and a current signed credential. Absent or false mobile-build, backend and gateway-local activation flags all fail closed; all remain false until separately authorized after hardware acceptance. |
| Offline identity | At least two designated admin devices held by different live admins hold community signing/key authority for recovery. They approve a signed roster/credential and distribute a private-channel key to each pre-enrolled member. Enrollment records bind an admin user, device ID and distinct key with proof of possession; physical custody is checked in hardware acceptance, not inferred from a client-supplied ID. The service may store public metadata and opaque per-member encrypted envelopes, never plaintext community channel keys or member private keys. A credential lives at most 30 days and expires closed. Removing a member or losing a device starts a new epoch/key while online; old packets and a disconnected holder of an old key cannot be clawed back. |
| Short payload | Fixed status codes `safe`, `need_help`, `can_help`; an optional manually selected coarse location code from a community-defined list. No automatic GPS, free text, names, phone numbers or precise coordinates. Bind the encoded payload to community, epoch, signed member identity, stable message ID, creation and expiry; reject unknown fields and oversize payloads. The exact byte ceiling comes from the selected current transport, not an invented constant. |
| Direct radio | A member phone pairs to a Meshtastic node over BLE. The node carries encrypted channel packets over LoRa. Each phone needs access to a node for this path; one node supports one active client connection ([Meshtastic introduction](https://meshtastic.org/docs/introduction/)). |
| Shared gateway | A powered local gateway owns one Meshtastic radio connection and offers an authenticated local Wi-Fi endpoint to nearby phones. It forwards the **same signed, encrypted envelope** as direct BLE. It must not be mistaken for internet service or broad radio coverage: phones outside its local Wi-Fi range need another gateway or their own radio. The gateway is deployable on a local host, not the demo/backend service. |
| Evidence states | Queued locally, handed to local radio/gateway, received and persisted by a peer, and synced after connectivity returns are separate. A BLE write, gateway HTTP 200 or Meshtastic node ACK cannot stand in for a peer receipt. |

The community private channel must not use Meshtastic's public default key. A shared channel key permits reading but does not by itself authenticate a member; signed member envelopes and a current roster provide that check. Offline revocation cannot erase a previously cached key or packet, so a new epoch/key and bounded credential life are essential, with the residual risk documented ([Meshtastic encryption](https://meshtastic.org/docs/overview/encryption/)). User tests use generated identities only; no demo-data operation or live community enrollment is authorized by this plan.

## Data model

Proposed additive migration; Claude must compare live `init.sql`, migrations, and service query shapes before writing SQL. No existing row is turned on by migration.

```sql
CREATE TABLE communities.emergency_policies (
  community_id UUID PRIMARY KEY REFERENCES communities.communities(id),
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  region_code TEXT,
  location_codes JSONB NOT NULL DEFAULT '[]'::jsonb,
  epoch INTEGER NOT NULL DEFAULT 0,
  credential_ttl_days INTEGER NOT NULL DEFAULT 30 CHECK (credential_ttl_days BETWEEN 1 AND 30),
  updated_by UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE communities.emergency_admin_keys (
  community_id UUID NOT NULL REFERENCES communities.communities(id),
  user_id UUID NOT NULL,
  device_id UUID NOT NULL,
  signing_public_key BYTEA NOT NULL,
  revoked_at TIMESTAMPTZ,
  PRIMARY KEY (community_id, user_id, device_id),
  UNIQUE (community_id, signing_public_key)
);
CREATE TABLE communities.emergency_enrollments (
  community_id UUID NOT NULL REFERENCES communities.communities(id),
  user_id UUID NOT NULL,
  epoch INTEGER NOT NULL,
  signing_public_key BYTEA NOT NULL,
  encrypted_channel_key BYTEA NOT NULL,
  signed_credential BYTEA NOT NULL,
  credential_expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  PRIMARY KEY (community_id, user_id, epoch)
);
```

Do not store a server-readable channel key or signing private key. Require two live designated admin records with different user IDs, device IDs and public keys before community enablement; a self-declared device ID alone is not physical attestation. The migration must be idempotent, have the repo's expected index/constraint conventions, and keep legacy communities disabled. Decide whether the enrollment user FK and policy location list belong here or a separate table by checking existing auth/community ownership; record that choice in the new ADR. The schema above is the design contract, not a command to run against any demo database. Regenerate `infrastructure/postgres/init.sql` from the migration chain; never hand-edit it (`infrastructure/claude.md:15-30`).

## API endpoints

These are new community-service routes, registered before dynamic `/:id` routes where needed. Authentication and active membership are re-derived live for online requests, not trusted from a stale JWT claim. The backend release gate blocks active policy even if it is stored as enabled; mobile and gateway-local gates separately block their own transports.

| Method | Path | Auth | Request / response |
|---|---|---|---|
| GET | `/communities/:communityId/emergency` | Active member | Policy state, effective release-gate state, region and enrollment readiness; no key material. |
| PUT | `/communities/:communityId/emergency` | Live admin | Enable/disable, region and bounded coarse-location choices; rejects missing policy prerequisites. Returns effective state. Does not bypass global gate. |
| POST | `/communities/:communityId/emergency/admin-keys` | Live designated admin | Registers or rotates an admin-device public key after live-role and proof-of-possession checks; at least two distinct live admin users, device IDs and keys are required before community enablement. |
| POST | `/communities/:communityId/emergency/enrollments` | Live admin plus target active member consent | Stores a verified public key, bounded signed credential and opaque encrypted channel-key envelope for one member/epoch. Never accepts plaintext private/channel keys. |
| GET | `/communities/:communityId/emergency/enrollment/me` | Active member only | Own current opaque envelope, credential and expiry. No other member's enrollment. |
| POST | `/communities/:communityId/emergency/rotate` | Live admin | New epoch and key envelopes; old epoch disabled for new sends. Exact offline revocation policy pending. |

There is no production backend endpoint for relaying an offline packet. The field gateway has a separate local protocol with an authenticated handshake, bounded queue and health read. Its address is paired explicitly (for example by QR); it never listens publicly by default. The reconnect sync may use a new authenticated endpoint only after the data owner and retention contract are specified in the new ADR; until then, the production app must not claim server sync. The Sprint 157 synthetic sink stays test-only.

## Frontend and transport changes

- Add a real Emergency communications row to mobile Settings, with per-community state, readiness and an off-by-default gate. The screen explains radio access and can show configuration/preview while the gate is closed; it cannot transmit or imply availability. Mobile-build, backend and gateway-local flags all default off; no remote or community policy can override them. Existing Settings placeholders are in `apps/mobile/app/(tabs)/profile.tsx:112-136`.
- Add a compact status composer with three fixed choices and optional manual coarse location. Show the community and transport mode. No automatic location permission is requested for this feature.
- Add a platform-neutral packet, credential, outbox/inbox and deduplication core. Keep Sprint 157's generated-identity drill in `features/emergency-drill/` and its release-exclusion test; do not import that test folder into the member-facing production route (`apps/mobile/index.js:10-13`, ADR-113).
- Add a native BLE adapter only after proving a maintained React Native/Expo SDK 57 dependency and protocol library on the installed toolchain. The archived `@meshtastic/js` repository is not a valid default ([archived repo](https://github.com/meshtastic/js)); the current Meshtastic Web JavaScript BLE transport is browser-oriented ([monorepo](https://github.com/meshtastic/web)). Use native development builds, not Expo Go ([Expo native-library guide](https://docs.expo.dev/workflow/using-libraries/)). If compatibility fails, stop and replan before editing manifests.
- Add a local gateway process with a Meshtastic device adapter, signed-envelope validation, bounded persistence and an explicitly paired local client protocol. Its fake-radio and fake-LAN adapters must exercise the same packet contract as BLE. A missing or false gateway-local activation flag refuses client service and radio forwarding even if the phone and community policy say enabled. No default bind to an untrusted network.
- Preserve ADR-113 exclusion for synthetic drill and fixture. A production BLE dependency may be present in a release build but is inert while the release gate is false; amend ADR-113 to distinguish it from the excluded drill. Android and iOS bundle/module and native artifact checks must test this distinction.

## Verification and release gates

Software red cases include missing/expired membership, forged sender, public/default channel, wrong epoch or region, oversize/unknown payload, duplicate packet, lost peer receipt, disconnected BLE or gateway, a false gateway-local gate, and false sync claim. Each negative check has a positive known-good path. New tests start in the changed workspace's TDD tier and must be promoted into a blocking tier. Exceptions from live runners: mobile's broad Jest discovery makes `tests/tdd/` blocking, so keep mobile red tests uncommitted until green; `packages/shared` selects only `src/**/__tests__/**/*.test.ts` and has no TDD promotion, so write its red tests there uncommitted until green. CI's root integration job runs only root `tests/integration/*.integration.test.ts`, not service-local integration tests. Add the gateway workspace to the explicit CI type-check roster and its regression gate.

Activation gate acceptance requires real Android and iPhone native builds, two radio nodes, a direct BLE exchange, a one-radio local gateway exchange with multiple phones, offline/reconnect, key rotation/revocation, no duplicate sync, and release artifact review. None can be marked passed from mocks. Mac/Xcode exists; the iPhone, Android phones and radios do not. The plan does not open the gate, merge, deploy or operate on demo data.

## Radio suggestions for the guides

For the initial US trial, consider **two matching LILYGO T-Echo 915 MHz units** for direct BLE: Meshtastic lists nRF52840 BLE 5.0, SX1262 and a battery/case ([device](https://meshtastic.org/docs/hardware/devices/lilygo/techo/)). For a gateway candidate, a **Heltec LoRa32 V4 US-band variant** offers ESP32-S3 Bluetooth/Wi-Fi, SX1262 and USB-C, but the exact gateway connection and firmware must be proved before purchase ([device](https://meshtastic.org/docs/hardware/devices/heltec-automation/lora32/)). **SenseCAP T1000-E** is compact with BLE, but LR1110 has a documented receive limitation with older SX127x nodes ([device](https://meshtastic.org/docs/hardware/devices/seeed-studio/sensecap/card-tracker/)). Select legal regional variants per deployment; do not hard-code US frequency globally or claim these models work with Karmyq until tested. The maintainer owns hardware purchase.

## User Guide & Doc Updates

- Revise `docs/guides/android-emergency-drill.md` to separate the Sprint 157 synthetic fixture from the new gated production mode, and add Android phone/direct-radio and gateway procedures.
- Add `docs/guides/iphone-emergency-drill.md` with Mac/Xcode, signing, physical iPhone and release-artifact procedures; an iOS simulator is not BLE proof.
- Add `docs/guides/emergency-radio-hardware.md` with sourced shortlist, one-radio gateway versus per-phone radio, regional configuration, provisioning and not-run evidence.
- Add a plain-language member guide for the Settings screen, three statuses, coarse location, readiness limits, expiry and fallback to established emergency channels. Update `apps/mobile/README.md`, mobile and affected service `CONTEXT.md`, `services/registry.json`, the new ADR and ADR-113. Register public guides in the landing source and regenerate pages per `apps/claude.md:66-72`; never hand-edit generated pages.

## Pending maintainer decisions and authorizations

- **Credential/key policy:** the maintainer chose a 30-day maximum and at least two designated admin devices. Revocation or a lost device requires a new online epoch/key; the ADR must plainly state the unavoidable offline exposure of old ciphertext and disconnected old-key holders.
- **Dependencies:** before Claude's first manifest or lockfile edit, present exact BLE, Meshtastic protocol, crypto and gateway dependency versions, proof of Expo/RN compatibility, license/provenance and lock delta for the maintainer's approval. No dependency is approved merely by approving this spec. `react-native-ble-plx` documents an Expo plugin but its README reports testing only through SDK 49 ([upstream](https://github.com/dotintent/react-native-ble-plx)); SDK 57 compatibility is unverified here.
- **ADR:** the maintainer requested a new transport/policy ADR and an ADR-113 amendment. Master at `85fe6671` has ADR-113 highest; the public API listed zero open PRs on 2026-12-19. ADR-114 was next **at that check**, never reserved. Recheck master and open PRs when creating it.
- **Hardware:** Mac/Xcode is available; no iPhone, Android phones or radios. The first trial is US-band, with global explicit region configuration. Purchases and hardware acceptance remain the maintainer's decisions.
- **Activation/operations:** release gate stays false until a separate maintainer decision after device and security evidence. No merge, deployment or demo data operation is authorized by this planning packet.

## Critical Implementation Notes

1. Member emergency mode is off by default, and mobile-build, backend and gateway-local release gates stay false until the maintainer authorizes activation after hardware and security acceptance. A Settings row or merged code is not an emergency-readiness claim. Tests use generated identities only; no demo data operation is authorized.
2. A community admin enables policy while online; members pre-enroll while online. A single Meshtastic radio supports one active client. The shared path needs a powered local gateway plus local Wi-Fi; phones outside that local link need another gateway or their own radio. Do not describe one admin radio as granting everyone coverage.
3. Use three fixed statuses and optional manually selected coarse location. No free text, automatic GPS, names, phone numbers or precise coordinates. Require current signed membership, explicit region and a non-default private channel; reject stale credentials, wrong epoch, forged messages and oversize packets before send or display.
4. A BLE write, gateway acceptance or local radio ACK is not peer receipt. Persist before acknowledging; keep radio handoff, peer receipt and server sync separate and idempotent across retries. Never silently fall back between direct BLE, gateway and HTTP simulation.
5. Keep Sprint 157's synthetic drill and fixture out of Android and iOS release bundles. A production native BLE module is distinct from that drill and remains inert behind the release gate. Prove the boundary with module-list positive controls and native artifact checks; a navigation guard or marker absence alone is insufficient.
6. Before the first manifest or lockfile edit, obtain the maintainer's approval of exact dependency versions and lock impact. Prove installed Expo/RN, iOS/Android and current Meshtastic protocol compatibility; if either transport cannot be supported, stop and replan instead of shipping an improvised protocol.
7. Schema and API work begins with live auth/community ownership and migration conventions. No legacy community becomes enabled. New tests and gates name a known bad input they reject and a positive path; verify their actual blocking CI tier, since `.npmrc` disables lifecycle scripts.
8. Derive the chosen v11.133.0 bump from live master before editing root manifest and lock version fields. Recheck the next ADR number against master and open PRs when used; no number is reserved. Merge, deploy, activation and demo data operations need the maintainer's own word.

## Planning review

| Round | Finding | Verdict | Rule and repo-wide sweep / fix |
|---|---|---|---|
| Pending | — | — | Round 1 follows the committed self-audit. |
