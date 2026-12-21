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
| Community enablement | A live community admin prepares/enables emergency mode while online. The mode is off by default. Active members may use it only after pre-enrollment, radio or local-gateway setup, a current signed credential and a signed, unexpired backend transmit lease. The backend gate issues no lease while false; the mobile-build gate blocks both offline paths locally, and the gateway path also requires its independent local forwarding gate. A separate admin gateway-setup gate controls local provisioning and prompts. All **production release** gates remain false until separately authorized after hardware acceptance. Controlled test builds against disposable test services may exercise setup and transmit with generated identities for acceptance; they never open production gates. Online policy/key preparation can proceed while transmission is gated, but it cannot obtain a transmit lease. A previously issued lease cannot be remotely recalled during an outage; expiry and epoch rotation bound that residual exposure. |
| Offline identity | At least two designated admin devices held by different live admins hold signing/key authority for recovery. One live designated admin may approve an enrollment; the second device is a recovery authority, not an invented two-signature quorum. A member device generates separate signing and encryption keys, signs an **epoch-bound** consent request and receives a channel key wrapped to its encryption public key. An admin device signs its bounded credential and the current epoch's admin-key bundle. The online service stores public keys, consent proof and opaque encrypted envelopes, never plaintext channel or private keys. The member pins the authenticated bundle during online enrollment and uses it to verify credentials offline; no full member list is broadcast. A credential lives at most 30 days and expires closed. Physical custody is checked in hardware acceptance, not inferred from a client-supplied ID. |
| Membership changes | A leave, removal, role loss, community archive, split or fusion revokes affected enrollments/admin keys and marks the source policy `rotation_required`; the effective mode fails closed until a live admin device creates a new epoch/key and new envelopes while online. Every participating member signs a fresh consent request for the new epoch; an old `request_id` or signature cannot approve a new enrollment. Members still pending remain ineligible rather than holding up the entire community after the consistent current-epoch approvals are complete. Children and fusion destinations start disabled with no inherited key. The server cannot rotate a key it never holds. Offline old-key holders cannot be recalled, and the ADR must name that residual exposure. |
| Short payload | Fixed status codes `safe`, `need_help`, `can_help`; an optional manually selected coarse location code from a community-defined list. No automatic GPS, free text, names, phone numbers or precise coordinates. Use four separately bounded frame types: admin-signed member introduction, backend-signed transmit-lease introduction, member-signed status and receiving-member-signed peer receipt. Status/receipt carry key IDs, not full credentials. A peer caches verified introductions by community/device/epoch and refuses to display or acknowledge status until the sender's two introductions are current. A receipt is created only after durable inbound persistence and is trusted only after the receiver's introductions validate. Reintroduce on first send, after restart/cache miss and after rotation. No full member list or admin-key bundle travels over radio. |
| Direct radio | A member phone pairs to a Meshtastic node over BLE. The node carries encrypted channel packets over LoRa. Each phone needs access to a node for this path; one node supports one active client connection ([Meshtastic introduction](https://meshtastic.org/docs/introduction/)). |
| Shared gateway | A powered local gateway owns one Meshtastic radio connection and offers an authenticated local Wi-Fi endpoint to nearby phones. It forwards the **same four-frame contract** as direct BLE. It is a trusted community host with access to the radio/channel key, not an end-to-end secrecy boundary against the gateway operator. A live admin must enroll and provision it as a distinct gateway device; the gateway never borrows a member envelope. Phones outside its local Wi-Fi range need another gateway or their own radio. The gateway is deployable on a local host, not the demo/backend service. |
| Evidence states | Queued locally, handed to local radio/gateway, received and persisted by a peer, and synced after connectivity returns are separate. A BLE write, gateway HTTP 200 or Meshtastic node ACK cannot stand in for a peer receipt. Only a verified receiving-member-signed receipt frame linked to the original message ID and persisted after the receiver's durable inbound write supports the peer-received stage. No receipt is promised when none arrives. |

The community private channel must not use Meshtastic's public default key. A shared channel key permits reading but does not by itself authenticate a member; the member credential, signed status, backend transmit lease and locally pinned admin-key bundle provide that check. The backend release-signing key is protected outside the community-key database, and clients pin its public key during trusted online setup. Offline revocation cannot erase a previously cached key, lease or packet, so a new epoch/key and bounded credential/lease life are essential, with the residual risk documented ([Meshtastic encryption](https://meshtastic.org/docs/overview/encryption/)). Every paired radio also stores its region/channel configuration and private key; physical access to that node can expose it. User tests use generated identities only; no demo-data operation or live community enrollment is authorized by this plan.

**Radio byte budget.** Meshtastic's current `DATA_PAYLOAD_LEN` is 233 bytes for the encoded `Data` message, including its protobuf fields; the usable application payload is smaller ([mesh.proto](https://github.com/meshtastic/protobufs/blob/master/meshtastic/mesh.proto)). With a provisional P-256 compressed public key (33 bytes) and fixed raw signature (64 bytes), the compact design estimates member introduction at 151 bytes, lease introduction at 118 bytes, status at 129 bytes and peer receipt at 138 bytes before `Data` overhead. Each frame has version/type, community and device IDs, epoch and the fields it signs; status and receipt bind the stable message ID, with receipt additionally identifying the receiving device and persistence time. The pinned admin-key bundle stays in local enrollment storage. Task 1 must measure actual canonical encodings, application port/protobuf and encryption overhead against the selected firmware/library ceiling, and reject any oversized frame before manifest edits. Never truncate a signature or silently fragment a status. The sender repeats introductions within a bounded retry policy; a peer with missing introductions keeps status pending verification, not peer receipt.

| Provisional frame | Fixed-width field budget before `Data` overhead |
|---|---|
| Member introduction, 151 bytes | version/type 2 + community 16 + epoch 4 + device 16 + signing public key 33 + issued/expiry 8 + admin key ID 8 + signature 64 |
| Lease introduction, 118 bytes | version/type 2 + community 16 + epoch 4 + device 16 + issued/expiry 8 + backend key ID 8 + signature 64 |
| Status, up to 129 bytes | version/type 2 + community 16 + epoch 4 + device 16 + message ID 16 + created/expiry 8 + status 1 + coarse location 2 + signature 64 |
| Peer receipt, 138 bytes | version/type 2 + community 16 + epoch 4 + receiver device 16 + message ID 16 + persisted time 4 + original sender device 16 + signature 64 |

## Data model

Proposed additive migration; Claude must compare live `init.sql`, migrations, and service query shapes before writing SQL. No existing row is turned on by migration.

```sql
CREATE TABLE IF NOT EXISTS communities.emergency_policies (
  community_id UUID PRIMARY KEY REFERENCES communities.communities(id) ON DELETE CASCADE,
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  rotation_required BOOLEAN NOT NULL DEFAULT FALSE,
  region_code TEXT,
  location_codes JSONB NOT NULL DEFAULT '[]'::jsonb,
  signed_admin_key_bundle BYTEA,
  epoch INTEGER NOT NULL DEFAULT 0,
  credential_ttl_days INTEGER NOT NULL DEFAULT 30 CHECK (credential_ttl_days BETWEEN 1 AND 30),
  updated_by UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS communities.emergency_admin_keys (
  id UUID PRIMARY KEY,
  community_id UUID NOT NULL REFERENCES communities.communities(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  device_id UUID NOT NULL,
  signing_public_key BYTEA NOT NULL,
  revoked_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS emergency_admin_active_user
  ON communities.emergency_admin_keys (community_id, user_id) WHERE revoked_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS emergency_admin_active_device
  ON communities.emergency_admin_keys (community_id, device_id) WHERE revoked_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS emergency_admin_active_key
  ON communities.emergency_admin_keys (community_id, signing_public_key) WHERE revoked_at IS NULL;
CREATE TABLE IF NOT EXISTS communities.emergency_enrollment_requests (
  id UUID PRIMARY KEY,
  community_id UUID NOT NULL REFERENCES communities.communities(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  device_id UUID NOT NULL,
  epoch INTEGER NOT NULL,
  signing_public_key BYTEA NOT NULL,
  encryption_public_key BYTEA NOT NULL,
  consented_at TIMESTAMPTZ NOT NULL,
  member_consent_signature BYTEA NOT NULL,
  state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'approved', 'rejected', 'superseded')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (id, community_id, user_id, device_id, epoch)
);
CREATE UNIQUE INDEX IF NOT EXISTS emergency_request_pending_member
  ON communities.emergency_enrollment_requests (community_id, user_id, epoch) WHERE state = 'pending';
CREATE TABLE IF NOT EXISTS communities.emergency_enrollments (
  id UUID PRIMARY KEY,
  request_id UUID NOT NULL,
  community_id UUID NOT NULL REFERENCES communities.communities(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  device_id UUID NOT NULL,
  epoch INTEGER NOT NULL,
  signing_public_key BYTEA NOT NULL,
  encryption_public_key BYTEA NOT NULL,
  consented_at TIMESTAMPTZ NOT NULL,
  member_consent_signature BYTEA NOT NULL,
  encrypted_channel_key BYTEA NOT NULL,
  signed_credential BYTEA NOT NULL,
  credential_expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  FOREIGN KEY (request_id, community_id, user_id, device_id, epoch)
    REFERENCES communities.emergency_enrollment_requests(id, community_id, user_id, device_id, epoch)
    ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS emergency_enrollment_active_member
  ON communities.emergency_enrollments (community_id, user_id, epoch) WHERE revoked_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS emergency_enrollment_active_device
  ON communities.emergency_enrollments (community_id, device_id, epoch) WHERE revoked_at IS NULL;
CREATE TABLE IF NOT EXISTS communities.emergency_gateways (
  id UUID PRIMARY KEY,
  community_id UUID NOT NULL REFERENCES communities.communities(id) ON DELETE CASCADE,
  gateway_device_id UUID NOT NULL,
  epoch INTEGER NOT NULL,
  encryption_public_key BYTEA NOT NULL,
  signing_public_key BYTEA NOT NULL,
  tls_cert_fingerprint BYTEA NOT NULL,
  approved_by UUID NOT NULL,
  signed_approval BYTEA NOT NULL,
  encrypted_channel_key BYTEA NOT NULL,
  revoked_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS emergency_gateway_active_device
  ON communities.emergency_gateways (community_id, gateway_device_id, epoch) WHERE revoked_at IS NULL;
```

Do not store a server-readable channel key or any member/admin-device signing private key. The separate backend release-signing key for transmit leases is a protected service secret, never a community-channel key. Require two live designated admin records with different user IDs, device IDs and public keys before community enablement; a self-declared device ID alone is not physical attestation. Pending consent is stored in `emergency_enrollment_requests` before an admin can approve it. Consent signs community, member device and epoch; every new epoch needs a new request row and signature, and an enrollment's `request_id` must point to that same epoch. Revoked admin-key, enrollment and gateway rows remain as history; partial unique indexes enforce one active admin device per admin, one active member device per member/epoch and one active gateway record per device/epoch. Re-enrollment or same-device key rotation revokes the prior row before adding the next. The migration must be idempotent, follow the repo's transaction-wrapper convention, and keep legacy communities disabled. Static migration checks and disposable-DB checks are separate tiers. Decide whether the enrollment user FK and policy location list belong here or a separate table by checking existing auth/community ownership; record that choice in the new ADR. The schema above is the design contract, not a command to run against any demo database. Regenerate `infrastructure/postgres/init.sql` from the migration chain; never hand-edit it (`infrastructure/claude.md:15-30`).

## API endpoints

These are new community-service routes, registered before dynamic `/:id` routes where needed. Authentication and active membership are re-derived live for online requests, not trusted from a stale JWT claim. The backend release gate prevents issuance of a signed transmit lease while false, even if community policy is enabled; it still permits authorized online preparation, consent and key enrollment. A mobile client requires that lease locally before either offline send. The mobile-build gate blocks either production transport, and the gateway-local gate additionally blocks the gateway path. A lease issued before a later backend shutdown remains valid offline until expiry or epoch change; do not claim instantaneous remote revocation.

| Method | Path | Auth | Request / response |
|---|---|---|---|
| GET | `/communities/:communityId/emergency` | Active member | Policy state, effective release-gate state, `rotation_required`, region, counts, caller's own readiness and the backend release-signing public key with any old-key-signed transition; no other member identity or key material. Serve only over authenticated HTTPS for pinning. |
| PUT | `/communities/:communityId/emergency` | Live admin | Enable/disable, region and bounded coarse-location choices; rejects missing policy prerequisites. Returns effective state. Does not bypass global gate. |
| POST | `/communities/:communityId/emergency/admin-keys` | Live designated admin | Registers or rotates an admin-device public key after live-role and proof-of-possession checks; at least two distinct live admin users, device IDs and keys are required before community enablement. |
| POST | `/communities/:communityId/emergency/enrollment/me/consent` | Active member | Stores a member-device signing/encryption public-key pair, signed consent and consent time for an approval request; no plaintext key. |
| GET | `/communities/:communityId/emergency/enrollment-requests` | Live admin | Pending requests with only the member fields permitted by the person-field allowlist and the public keys/consent proof needed for wrapping. |
| POST | `/communities/:communityId/emergency/enrollments` | Live designated admin plus verified target consent | Verifies the admin signature and member public keys; stores a bounded signed credential and channel-key envelope wrapped for that one member device/epoch. Never accepts plaintext private/channel keys. |
| GET | `/communities/:communityId/emergency/enrollment/me` | Active member only | Own current opaque envelope, signed credential, signed admin-key bundle and expiry. No other member's enrollment. |
| POST | `/communities/:communityId/emergency/transmit-lease/me` | Active enrolled member only | Issues a signed lease bound to community, member device, epoch and expiry no later than the 30-day credential limit, only when backend release gate, policy and live membership permit it. Returns no lease while gated, stale or rotation-required. Mobile pins/verifies the backend release-signing public key before offline use. |
| POST | `/communities/:communityId/emergency/gateways` | Live designated admin | Registers a gateway-generated identity/encryption public key and TLS certificate fingerprint from a physically checked QR/challenge, with the admin's signed approval and an opaque channel-key envelope for that gateway/epoch. Never accepts a plaintext channel key. |
| POST | `/communities/:communityId/emergency/gateways/:gatewayId/revoke` | Live designated admin | Revokes the gateway record, sets `rotation_required` and requires a new epoch/key before other gateways or members can resume. No silent reuse of its envelope. |
| POST | `/communities/:communityId/emergency/rotate` | Live designated admin | Accepts a new admin-device-signed epoch bundle and separate envelopes for current-epoch consenting members **and approved gateways**; clears `rotation_required` only after live prerequisites and consistent new-key distribution are verified. An old request/signature cannot enroll a member in the new epoch; members still pending remain ineligible. Old epoch is disabled for new sends. |

There is no production backend endpoint for relaying an offline packet. The field gateway has separate **admin provisioning** and **member forwarding** local surfaces. It generates its own non-exported identity/encryption keys and local TLS private key/certificate, then shows an **admin setup QR** containing gateway ID, public keys, certificate fingerprint and a one-time challenge. A narrow admin-only TLS provisioning listener may bind to an explicitly selected local interface while the forwarding gate is false **only** when a separate admin-setup gate is true. That setup gate defaults false in release builds; controlled test builds can enable it for hardware acceptance without enabling member forwarding. It accepts only the physically checked QR challenge, a live admin's signed online approval and the certificate-pinned admin device. The admin registers public metadata online and sends the gateway its own wrapped channel key, pinned admin-key bundle and pinned backend release-signing public key over that listener. The gateway proves possession of the QR keys before accepting them and stores secrets locally in protected storage. The member forwarding listener stays closed until enrollment, current epoch, release gates and activation all pass. After that, a **separate member pairing QR** exposes only local address, gateway ID, epoch and TLS certificate fingerprint, never the admin challenge or channel key; member clients still authenticate their own credential/lease. TLS key replacement requires re-pairing; member and gateway keys are never interchangeable. The gateway never listens publicly by default. Rotation needs a fresh gateway envelope and bundle; revocation or stale epoch closes the forwarding gate, subject to the same offline old-key residual risk. The reconnect sync may use a new authenticated endpoint only after the data owner and retention contract are specified in the new ADR; until then, the production app must not claim server sync. The Sprint 157 synthetic sink stays test-only.

The backend release-signing private key is read from a fixed, read-only service mount at `/run/secrets/karmyq-emergency-release-signing-key`, not from an environment-selected path, database row or log. The backend gate remains false by default; a missing, unreadable or malformed key permits service startup while gated but yields **no lease** and fails readiness if activation is attempted. Tests inject generated ephemeral key material rather than changing the production path. Clients first pin the release public key from an authenticated HTTPS response during online enrollment, never from a radio packet or untrusted QR. A planned key rotation publishes an old-key-signed transition and requires online re-pinning before new-key leases are usable; unexpected key changes fail closed. Previously issued offline leases can remain accepted until their bounded expiry. The new ADR and future deploy request must name secret-file provisioning, rotation and this outage limit.

The emergency GETs return counts and caller-own records by default. A who-is-enrolled or admin-key-holder name view requires the shared person-field allowlist, inventory entry and binding; add the emergency route root to `tests/regression/reputation-disclosure-gate.test.ts` so a new people-bearing GET cannot pass unseen. A change to membership or admin status must be reconciled through the live writers in `routes/communities.ts`, `routes/members.ts`, `database/governanceDb.ts`, `services/fissionService.ts` and `services/fusionService.ts`, with a database backstop for future writers. `services/social-graph-service/src/services/invitationAcceptance.ts` also joins/reactivates members: it must not auto-enroll them or grant a channel key. Generated demo/seed writers are outside Sprint 158 operations; the database backstop must still be checked against their shapes. A removed admin key is excluded from the next signed bundle; a new admin key is never silently trusted offline.

## Frontend and transport changes

- Add a real Emergency communications row to mobile Settings, with per-community state, readiness, transmit-lease expiry and an off-by-default gate. The screen explains radio access and can show configuration/preview while the gates are closed; it cannot transmit or imply availability. Mobile-build, backend lease-issuance and gateway-local flags all default off; no community policy can override them. Existing Settings placeholders are in `apps/mobile/app/(tabs)/profile.tsx:112-136`.
- Add an admin-device setup flow **inside the mobile app**: each of two different live admins designates their own device, generates a non-exported signing key in native secure storage, proves possession, pins the initial two-admin bundle, signs member credentials and new epoch bundles, and wraps the radio channel key to each consenting member's or approved gateway's encryption public key. The backend/web admin UI cannot stand in for this device-key flow. Task 1 must establish a common non-exported algorithm on iOS and Android; P-256 is the provisional signing and key-agreement choice because Apple Secure Enclave supports NIST P-256 ([Apple](https://developer.apple.com/documentation/Security/protecting-keys-with-the-secure-enclave)).
- Add a member enrollment flow inside mobile Settings: explain the radio/key exposure and 30-day expiry, record explicit epoch-bound consent (renewed after rotation), generate separate native signing and encryption keys, submit the signed consent/public keys, fetch and securely store only that member's envelope/credential/admin-key bundle, and show pending/expired/rotation-required states. Online preparation and key enrollment may work while the transmit gates are false, but the backend issues no signed transmit lease then. When later issued, the client verifies the pinned backend release key and requires a current lease before either offline transport starts; radio scanning, pairing and sending stay blocked without it.
- Add a compact status composer with three fixed choices and optional manual coarse location. Show the community and transport mode. No automatic location permission is requested for this feature.
- Add a platform-neutral four-frame packet, credential, outbox/inbox and deduplication core with injected cryptography and randomness, not Node `crypto`, `Buffer`, `node:*` or WebCrypto (`globalThis.crypto`, `crypto.subtle`) dependencies. Native and gateway adapters supply their approved implementations. Peer caches are bounded by community/device/epoch and expiry; unknown statuses remain pending until both introductions validate, and receipts remain unverified until the receiver's introductions validate. The production outbox uses its own throwing durable store under `features/emergency-radio/`; a write failure blocks radio ACK/peer-receipt progression. Keep Sprint 157's generated-identity drill in `features/emergency-drill/` and its release-exclusion test; do not import that test folder into the member-facing production route (`apps/mobile/index.js:10-13`, ADR-113).
- Add a native BLE adapter only after proving a maintained React Native/Expo SDK 57 dependency and protocol library on the installed toolchain. Construct the iOS BLE manager only after the activation/lease guard, because construction itself can trigger a Bluetooth prompt ([Apple Core Bluetooth guidance](https://developer.apple.com/documentation/corebluetooth/measuring-distance-between-devices-using-channel-sounding)). The archived `@meshtastic/js` repository is not a valid default ([archived repo](https://github.com/meshtastic/js)); the current Meshtastic Web JavaScript BLE transport is browser-oriented ([monorepo](https://github.com/meshtastic/web)). Use native development builds, not Expo Go ([Expo native-library guide](https://docs.expo.dev/workflow/using-libraries/)). If compatibility fails, stop and replan before editing manifests.
- Configure each paired Meshtastic node with the explicit lawful region, new private channel and epoch key before sending; the member device unwraps the key only in protected memory for configuration, never a key-display or log screen. Verify node readback and refuse a default/public channel or mismatched configuration. The radio holds the channel key, so the new ADR and hardware guide must explain physical-device exposure. Fake-node configuration tests run now; real configuration is hardware-pending.
- Add a local gateway process with a Meshtastic device adapter, four-frame validation, bounded persistence at a fixed private application path (or a private `mkdtemp` directory for tests), and separate admin-provisioning/member-forwarding local TLS surfaces. Its fake-radio and fake-LAN adapters must exercise the same packet contract as BLE. It generates and protects its own identity, encryption and TLS keys; a narrow admin-only listener accepts a physically verified QR/challenge and signed approval while the forwarding gate is false **only under its separate setup gate**. Both the admin setup and member forwarding gates default false in release builds; controlled test builds may open setup for hardware acceptance. Member service remains closed until enrollment and activation. A missing or false gateway-local activation flag, revoked approval or stale epoch refuses forwarding. Member mobile gateway discovery, QR pairing and local-network permission requests are blocked while the mobile gate or transmit lease is absent; admin local-network prompts are blocked until the admin-setup gate is authorized. No default bind to an untrusted network or broad cleartext exception.
- Preserve ADR-113 exclusion for synthetic drill and fixture. A production BLE dependency may be present in a release build but is inert while the release gate is false; amend ADR-113 to distinguish it from the excluded drill. Android and iOS bundle/module and native artifact checks must test this distinction.
- The maintainer chose to include required BLE and local-network permission declarations and store disclosures in Sprint 158 release builds, while activation remains gated. Add iOS local-network usage text and approved BLE usage text; inspect the actual Android manifest for the selected plugin's Bluetooth/network permissions. Do not request a permission at runtime while gated off. If the selected gateway transport needs broad cleartext access, stop and return for a policy decision instead of adding it silently.

## Verification and release gates

Software red cases include oversized frame, missing or forged introduction, missing pending-consent storage, overwritten revoked history, unenrolled/stale gateway, missing backend signing key, false mobile/gateway gates, iOS BLE-manager construction while gated, WebCrypto reaching Hermes, public/default channel, wrong epoch or region, duplicate status, lost peer receipt and false sync claim. Each negative check has a positive known-good path. New tests start in the changed workspace's TDD tier and must be promoted into a blocking tier. Exceptions from live runners: mobile's broad Jest discovery makes `tests/tdd/` blocking, so keep mobile red tests uncommitted until green; `packages/shared` selects only `src/**/__tests__/**/*.test.ts` and has no TDD promotion, so write its red tests there uncommitted until green. Community-service routine Jest cannot run database migration proofs: keep a static TDD-to-regression contract check there and put legacy-row/reapply proof in root `tests/integration/*.integration.test.ts` on a disposable database. The mobile-produced service contract belongs in root `tests/regression/` after the Task 5 client exists. Root CI selects only the named integration path for DB checks. Add the gateway workspace to every pinned workspace roster: CI type-check, Jest/ts-jest and license/manifest count; its `test` script runs unit plus regression, while TDD promotion under `packages/` is manual.

Activation gate acceptance requires real Android and iPhone native builds, two radio nodes, a direct BLE exchange, a one-radio local gateway exchange with multiple phones, offline/reconnect, key rotation/revocation, no duplicate sync, and release artifact review. Run any later hardware drill with generated identities, controlled test builds and disposable test services/gateway; test flags may permit transport there, while production release gates remain false. None can be marked passed from mocks. Mac/Xcode exists; the iPhone, Android phones and radios do not. The plan does not open a production gate, merge, deploy or operate on demo data.

## Radio suggestions for the guides

For the initial US trial, consider **two matching LILYGO T-Echo 915 MHz units** for direct BLE: Meshtastic lists nRF52840 BLE 5.0, SX1262 and a battery/case ([device](https://meshtastic.org/docs/hardware/devices/lilygo/techo/)). For a gateway candidate, a **Heltec LoRa32 V4 US-band variant** offers ESP32-S3 Bluetooth/Wi-Fi, SX1262 and USB-C, but the exact gateway connection and firmware must be proved before purchase ([device](https://meshtastic.org/docs/hardware/devices/heltec-automation/lora32/)). **SenseCAP T1000-E** is compact with BLE, but LR1110 has a documented receive limitation with older SX127x nodes ([device](https://meshtastic.org/docs/hardware/devices/seeed-studio/sensecap/card-tracker/)). Select legal regional variants per deployment; do not hard-code US frequency globally or claim these models work with Karmyq until tested. The maintainer owns hardware purchase.

## User Guide & Doc Updates

- Revise `docs/guides/android-emergency-drill.md` to separate the Sprint 157 synthetic fixture from the new gated production mode, and add Android phone/direct-radio and gateway procedures.
- Add `docs/guides/iphone-emergency-drill.md` with Mac/Xcode, signing, physical iPhone and release-artifact procedures; an iOS simulator is not BLE proof.
- Add `docs/guides/emergency-radio-hardware.md` with sourced shortlist, one-radio gateway versus per-phone radio, regional configuration, provisioning and not-run evidence.
- Add public `docs/guides/emergency-radio.md` for the Settings screen, three statuses, coarse location, expiry, fallback to established emergency channels and a prominent "not available yet" warning while the release gate is closed. Keep the Android/iPhone developer drill and hardware guides unpublished. Update `apps/mobile/README.md`, mobile and affected service `CONTEXT.md`, `services/registry.json`, the new ADR and ADR-113. Register the public guide in `scripts/lib/doc-routes.js` (`GUIDE_ORDER` and `GUIDE_SLUGS`), then regenerate landing pages per `apps/claude.md:66-72`; never hand-edit generated pages. New and amended ADRs need their `.realizes.json` link files and navigation metadata; update `tests/regression/sprint-151-adr-nav.test.ts` for the new menu entry. Preserve ADR-113's Android drill title rather than implying its test-only scope became an iOS product decision.

Review any dependency-license words in tracked ADR/guide prose against the license claim gate; planning files are allowlisted, but new public guides are not.

## Pending maintainer decisions and authorizations

- **Credential/key policy:** the maintainer chose a 30-day maximum and at least two designated admin devices. Revocation or a lost device requires a new online epoch/key; the ADR must plainly state the unavoidable offline exposure of old ciphertext and disconnected old-key holders.
- **Dependencies:** ask who holds the dependency lane, then before Claude's first repository manifest or lockfile edit present exact BLE, Meshtastic protocol, secure-key/crypto, mobile TLS pinning and gateway dependency versions, peer ranges/provenance, expected lock delta and evidence from a disposable scratch-copy spike for the maintainer's approval. A scratch native build on the maintainer's Mac is the strongest early proof; JS bundle/prebuild output and metadata alone are partial proof. If native proof is unavailable, explicitly ask the maintainer to approve the partial-evidence risk or stop. After approval, edit manifests and splice the lockfile surgically, then prove with `npm ci --engine-strict`; never `npm install --workspace`. Any approved Expo-family package joins Dependabot's SDK ignore list and its exact-alignment gate. `react-native-ble-plx` documents an Expo plugin but its README reports testing only through SDK 49 ([upstream](https://github.com/dotintent/react-native-ble-plx)); SDK 57 compatibility is unverified here.
- **Release permissions:** the maintainer chose to include BLE and local-network permission declarations and store disclosures in Sprint 158 release builds, while every activation gate remains false. Runtime permission prompts and pairing remain closed. A gateway design needing broad Android cleartext access returns for a separate policy decision.
- **ADR:** the maintainer requested a new transport/policy ADR and an ADR-113 amendment. Master at `85fe6671` has ADR-113 highest; the public API listed zero open PRs on 2026-12-19. ADR-114 was next **at that check**, never reserved. Recheck master and open PRs when creating it.
- **Hardware:** Mac/Xcode is available; no iPhone, Android phones or radios. The first trial is US-band, with global explicit region configuration. Purchases and hardware acceptance remain the maintainer's decisions.
- **Activation/operations:** release gate stays false until a separate maintainer decision after device and security evidence. A future activation also needs the restricted backend release-signing key file, verified public-key pins and gateway provisioning; a deploy must disclose its migration and secret-mount effects. No merge, deployment or demo data operation is authorized by this planning packet.

## Critical Implementation Notes

1. Member emergency mode is off by default, and mobile-build, backend lease-issuance, gateway-forwarding and admin gateway-setup production release gates stay false until the maintainer authorizes activation after hardware and security acceptance. Controlled test builds on disposable targets may exercise setup and transport with generated identities without opening production gates. A Settings row or merged code is not an emergency-readiness claim; no demo data operation is authorized.
2. Admin-device, member-key and gateway clients must make online policy/key preparation possible while transmission stays gated: generate and protect keys, prove possession and fresh epoch-bound consent, retain pending requests and revoked history, wrap each channel key to its own holder, and deliver pinned admin/backend public keys. A separately gated admin-only local TLS path provisions the gateway while member forwarding stays closed; release builds block its prompts until activation. A single Meshtastic radio supports one active client; the shared path needs an enrolled powered gateway plus local Wi-Fi.
3. Use three fixed statuses and optional manually selected coarse location. No free text, automatic GPS, names, phone numbers or precise coordinates. Send four bounded frame types: member introduction, lease introduction, status and signed peer receipt; keep the admin-key bundle local. Peers require current introductions before display or receipt, and a receiving member sends its introductions before returning a receipt. Reject wrong epoch, forged or oversize frames. A lease cannot be remotely recalled during an outage.
4. A BLE write, gateway acceptance or local radio ACK is not peer receipt. Use a production throwing durable store and persist before acknowledging; only a verified receiving-member-signed frame after durable inbound persistence proves peer receipt. Keep radio handoff, peer receipt and server sync separate and idempotent across retries. Never silently fall back between direct BLE, gateway and HTTP simulation.
5. Keep Sprint 157's synthetic drill and fixture out of Android and iOS release bundles. A production native BLE module is distinct from that drill and remains inert behind the release gate. Prove the boundary with module-list positive controls and native artifact checks; a navigation guard or marker absence alone is insufficient.
6. Before the first repository manifest or lockfile edit, obtain the maintainer's approval of exact dependency versions and lock impact after a disposable scratch-copy spike. Prove a common non-exported signing/key-agreement algorithm and all four canonical radio frames fit the current effective payload budget; stop and replan if either fails. Mark missing native proof as not run and ask whether partial evidence is acceptable. After approval, edit manifests and splice the lockfile, then run strict `npm ci`.
7. Schema and API work begins with live auth/community ownership and migration conventions. No legacy community becomes enabled; membership loss requires admin-device rotation and fails closed until it happens. Put DB migration proof in root integration, static checks in the service tier, and every new workspace in the pinned CI, Jest and license rosters. New tests and gates name a bad input and a positive path; `.npmrc` disables lifecycle scripts.
8. Derive the chosen v11.133.0 bump from live master before editing root manifest and lock version fields. Recheck the next ADR number against master and open PRs when used; no number is reserved. Merge, deploy, activation and demo data operations need the maintainer's own word.
9. Configure and verify each paired radio's lawful region, private channel and epoch key; the key remains on the node and physical access is a residual exposure. Release builds declare approved BLE/local-network permissions and store disclosures now, but production pairing, scanning and sending stay gated off.
10. No new people-bearing emergency GET escapes the shared person-field allowlist. A new native/shared crypto module must also prove Hermes compatibility without Node-only or WebCrypto globals; a Node Jest pass is not that proof. Gate construction of the iOS BLE manager, not only scanning.
11. The backend release-signing key comes from a fixed read-only secret mount at `/run/secrets/karmyq-emergency-release-signing-key`, never an environment-selected path or community-key table. A missing or changed key fails lease issuance and client pin verification; planned rotation needs an old-key-signed online transition. Disclose the mount before any future deploy.

## Planning review

| Round | Finding | Verdict | Rule and repo-wide sweep / fix |
|---|---|---|---|
| 1 at `9edbb084` | P1-1: "No task builds the clients that make provisioning possible" | CONFIRMED | API and mobile tree have no device-key flow; added member encryption key/consent/bundle storage, routes and dedicated mobile Task 5. Client-produced payloads are the planned red contract; see handoff sweep R1-1 and provisioning gotcha. |
| 1 | P1-2: "new gateway workspace breaks two pinned-roster gates" | CONFIRMED | Exact Jest/ts-jest and manifest-count gates exist beside CI type-check; Task 2 updates all and proves missing-workspace red cases. See R1-2 and workspace gotcha. |
| 1 | P1-3: "migration red test sits in a tier that can't reach a database" | CONFIRMED | Service Jest excludes DB-WIP and root integration selects `*.integration.test.ts`; Task 1 separates static service check from disposable-DB root proof. Task 4 uses mocked-pool tests. See R1-3. |
| 1 | P1-4: "Dependency approval can't be reached as written" | CONFIRMED | Native build needs a declaration first; Task 1 uses a disposable scratch copy, Task 2 asks for approval on exact/partial proof before repository edits and uses surgical lock splice plus strict `npm ci`. See R1-4. |
| 1 | P2-1: "People-data disclosure (ADR-111) is not addressed" | CONFIRMED | Emergency root was absent from `PEOPLE_DATA_ROOTS`; added caller-own/count responses, admin inventory/allowlist and a gate red case. See R1-5. |
| 1 | P2-2: "production outbox has no named storage that fails loudly" | CONFIRMED | `utils/storage.ts` swallows writes and drill store is excluded; Task 9 names a production throwing store and injected write-failure test. See R1-6. |
| 1 | P2-3: "Portable core is proven only on Node" | CONFIRMED | Mobile Jest uses Node; shared core now injects crypto/RNG, rejects Node globals and requires Hermes bundle proof. See R1-7. |
| 1 | P2-4: "New Expo-family packages need the Dependabot SDK ignore list" | PARTIAL | No package is selected yet; Task 2 conditionally updates the ignore list and runs its exact-alignment gate for any Expo-family addition. See R1-8. |
| 1 | P2-5: "License names in prose trip the license gate" | PARTIAL | Current plan/handoff are allowlisted; future ADR/guide prose is not. Task 11 checks and deliberately enumerates genuine dependency-license discussion. See R1-9. |
| 1 | P2-6: "Gateway persistence path vs CodeQL" | CONFIRMED | Task 7 now requires a fixed private path or private `mkdtemp`; widened the existing CodeQL path gotcha. See R1-10. |
| 1 | P2-7: "Platform permissions, and what release builds declare" | CONFIRMED | Maintainer chose declarations/disclosures now with activation still gated; Tasks 6/7/10 inspect real manifests and block runtime prompts. See R1-11. |
| 1 | P2-8: "Membership and admin changes are not enumerated, and FKs break test cleanup" | CONFIRMED | Searched all member/community writers; added rotation-required policy, source lifecycle cases, cascade FKs and device uniqueness. See R1-12. |
| 1 | P2-9: "No task provisions the radios themselves" | CONFIRMED | Tasks 6/7 configure and read back region/private channel/epoch key; ADR records key-on-node exposure. See R1-13. |
| 1 | P3-1: "Guide ordering now lives in scripts/lib/doc-routes.js" | CONFIRMED | Corrected `apps/claude.md`, public guide registration, ADR link/menu tasks and landing gotcha. See R1-14. |
| 1 | P3-2: gateway Jest command "matches no planned path" | CONFIRMED | Task 7 names `apps/mobile/tests/regression/emergency-radio-gateway.test.ts`. See R1-15. |
| 1 | P3-3: Task 1 should run `npm run kg -- impact` | CONFIRMED | Task 1 names the advisory impact command for planned paths. See R1-16. |
| 1 | P3-4: deploy applies new migrations to the demo database | CONFIRMED | `scripts/deploy.sh` loads `.env.demo` then runs migrations; Task 15 discloses this in the future authorization request. See R1-17. |
| 1 | P3-5: ADR-113 title/scope are Android-only | PARTIAL | Preserve its test-only Android title; Task 11 updates its `.realizes.json` and adds separate Android/iOS production ADR. See R1-18. |
| 2 at `331e4bea` | P1-1: "specified packet can't fit the transport's 233-byte payload" | CONFIRMED | Current Meshtastic `mesh.proto` confirms the ceiling. Replaced one envelope with separately bounded member-introduction, lease-introduction, status and signed peer-receipt frames; local admin bundle never rides radio. Spec byte estimates and Task 1 measured-encoding stop gate cover the class. See R2-1. |
| 2 | P1-2: "Pending consent requests have nowhere to be stored" | CONFIRMED | NOT NULL approved-enrollment columns cannot hold pending consent; original PKs also block history-preserving same-epoch rotation. Added request table, row IDs and active-only unique indexes for member/admin/gateway history. See R2-2. |
| 2 | P1-3: "gateway is a key holder with no provisioning path" | CONFIRMED | The gateway lacked its own key producer, approval, TLS pin and revocation. Added gateway schema/API, a separately gated admin-only TLS setup surface and physically verified provisioning/rotation path. See R2-3. |
| 2 | P2-1: "backend release-signing key has no defined lifecycle" | CONFIRMED | Added restricted secret-file mount, fail-closed lease issuance, authenticated online pin, old-key-signed transition and deploy disclosure. See R2-4. |
| 2 | P2-2: "client-produced payloads contract test has an order and location problem" | CONFIRMED | Task 4 keeps mocked-pool tests; Task 5 adds the real mobile-to-service contract in root regression after the client exists. See R2-5. |
| 2 | P3-1: "new gotcha scopes are very wide" | PARTIAL | Broad emergency scopes were narrowed to existing tracked parents. The suggested untracked future paths fail the live `gotcha-check` scope rule; Task 13 narrows to exact feature paths once they are tracked. The general new-workspace gotcha remains broad by design. See R2-6. |
| 2 | P3-2: "Native key custody limits the algorithm choice" | CONFIRMED | Apple documents P-256-only Secure Enclave keys. Task 1 now records a common non-exported algorithm and actual fixed encodings before manifest approval. See R2-7. |
| 2 | P3-3: "creating the BLE manager can trigger the Bluetooth prompt" | CONFIRMED | Spec and Tasks 6/10 guard manager construction itself, not just scanning. See R2-8. |
| 2 | P3-4: "Widen the portable-core source gate" | CONFIRMED | Added `globalThis.crypto` and `crypto.subtle` to the Node/WebCrypto source gate and Hermes proof. See R2-9. |
| 3 at `6d558cce` | PASS, 0 P1 | CONFIRMED | Claude verified the four-frame budget stop gate, pending-consent/history schema and gateway provisioning; planning review completed in three rounds. |
| 3 | N1: env-named release key file may trigger CodeQL path scanning | BUILD NOTE | Use a fixed read-only secret mount; check the PR's first Code Scanning Gate without claiming the historical write alert proves reads. See handoff round 3 notes. |
| 3 | N2: rotation consent policy was unstated | BUILD NOTE | Require a fresh epoch-bound signed request; reject old `request_id` at service and DB boundary. See handoff round 3 notes. |
| 3 | N3: gotcha scopes remain parent-wide until feature files exist | BUILD NOTE | Task 13 narrows and checks discovery after implementation creates tracked paths. See handoff round 3 notes. |
