# ADR-114: Community Emergency Radio Mode
**Nav group**: infrastructure
**Nav order**: 330

**Status**: Accepted
**Date**: 2026-12-20
**Sprint**: 158
**Deciders**: Karmyq maintainer
**Related**: [ADR-113](ADR-113-android-emergency-drill-release-exclusion.md), [ADR-111](ADR-111-member-data-disclosure.md), [Emergency radio guide](../guides/emergency-radio.md), [iPhone and Android radio drill](../guides/iphone-emergency-drill.md), [Emergency radio hardware](../guides/emergency-radio-hardware.md), [Sprint 158 design](../superpowers/specs/2026-12-19-sprint-158-emergency-radio-drill-design.md)

## In plain words

We decided how a community can share short messages over a local radio when the internet is down. A member can send one of three fixed statuses: "I'm safe", "I need help" or "I can help". They can add a rough place the community named, like "North field". There is no free text and no satellite location.

Phones connect to a small radio over Bluetooth, or to a shared radio box on the local Wi-Fi called a gateway. Every message is signed. A phone shows a message only when it can check who sent it. A message counts as received only when the other member's phone signs a receipt.

Everything starts switched off. Two community admins must each set up their own phone before keys can be made or renewed. Members agree, phone by phone, before they get keys. The app also has its own switch, which stays off until radios and phones have been tested in person.

For you, this means nothing changes yet. You can prepare your phone, but sending stays unavailable. This mode does not replace emergency services.

Does it still hold? Yes. It is built but switched off.

## For builders

### Context

Sprint 157 (ADR-113) proved the message rules with a simulated, test-only Android drill. Sprint 158 builds the real mode for Android and iPhone without switching it on. A LoRa radio running Meshtastic firmware carries at most 233 bytes of application data in one packet, so every message must fit one packet. One Meshtastic radio serves one connected client at a time, so a group that shares a radio needs a gateway.

### Decision

1. **Off by default, three separate gates.** A community setting (`communities.emergency_policies.enabled`, default false; no existing community is switched on), and code constants that stay `false` until the maintainer authorizes activation after hardware and security acceptance: `EMERGENCY_LEASE_RELEASE_GATE` (backend), `EMERGENCY_TRANSMIT_RELEASE_GATE` and `EMERGENCY_ADMIN_SETUP_RELEASE_GATE` (app), and `GATEWAY_FORWARDING_RELEASE_GATE` and `GATEWAY_ADMIN_SETUP_RELEASE_GATE` (gateway). A community setting cannot open a code gate. Online preparation (device keys, consent, enrollment) works while every gate is closed.
2. **Admin authority.** Creating or renewing the community key epoch needs two different live admins, each with their own registered device key; any one of them signs the admin-key bundle and can approve a member. A demoted admin's key is revoked by a database trigger, and the community is marked `rotation_required`.
3. **Member consent per epoch.** A member's phone makes new signing and encryption keys for each epoch and signs a consent request. An old epoch's request never approves a new one. Re-enrollment revokes the earlier row but keeps it as history. Credentials last at most 30 days (`credential_ttl_days` 1 to 30).
4. **Device keys in secure hardware.** An in-repo Expo module (`apps/mobile/modules/karmyq-device-keys`) keeps P-256 keys in Android Keystore (StrongBox when present) or the iPhone Secure Enclave. Android key agreement needs Android 12 or later; older phones show the mode as not supported.
5. **Four bounded radio frames.** Member introduction (admin-signed, 147 bytes), lease introduction (backend-signed, 114), status (member-signed, 125) and receipt (receiver-signed, 134); format in `packages/shared/src/emergency`. The admin-key bundle is never sent over radio: each phone verifies and keeps it locally. A phone shows a status only after both introductions for its sender verify, and counts peer receipt only for its own message, signed by a receiver whose introductions verify. A receiver sends its own introductions before its receipt.
6. **Receipt is not delivery to the radio.** A Bluetooth write, a radio acknowledgement or a gateway "accepted" is recorded as "handed to radio". Messages are written to a store that throws on a failed write before anything is acknowledged. There is no server sync for radio messages, and no automatic fallback between Bluetooth, gateway and the Sprint 157 simulation.
7. **Transmit lease and release key.** The backend signs a transmit lease only with its gate open and with the release-signing key read from the fixed mount `/run/secrets/karmyq-emergency-release-signing-key`, never a path from the environment. Phones pin the key over HTTPS; a different key is accepted only with a transition signed by the old key (`/run/secrets/karmyq-emergency-release-key-transition`). Before it looks for radios or connects, the phone checks that the lease is for its own enrollment and is signed by the pinned key, and uses only the expiry inside that signed lease. A lease cannot be recalled during an outage, so it lasts no longer than the member's credential.
8. **Radio configuration.** Before any send, the phone or gateway reads back the radio's region, the community channel (secondary slot 1, named `karmyq-e<epoch>`) and its 256-bit key, which must equal the epoch's channel key. A radio on defaults is configured once and read back again; a public channel or a different region or key never sends. The channel key stays on the radio, so anyone with physical access to a radio can read it.
9. **Gateway.** One small computer owns one radio over USB serial (`packages/emergency-gateway`, private, not deployed). Phones reach it on one chosen local address over a link encrypted with P-256 key agreement, HKDF-SHA256 and AES-256-GCM, pinned to the fingerprint of the gateway's link key from its QR code (`link.ts`). Ravi chose this over local TLS in Task 2. An admin provisions the gateway through a separate setup listener with a one-time challenge; the gateway gets its own wrapped channel key. The gateway's operator pins the backend release public key when starting it (`--release-key`), and setup is accepted only with the backend's signature, made with that key, over this gateway's keys, link fingerprint, epoch, region and the digest of the signed admin-key bundle (`gatewayEnrollmentMessage`). An admin's phone alone cannot provision a gateway with keys or a region the backend did not approve. Provisioning a new epoch drops frames queued for the old one and checks the radio again before forwarding. Members prove their introductions and key inside the link; the gateway takes only their own frames for this community and epoch, stores each with the epoch and the moment the member's credential or lease runs out before accepting it, and hands it to the radio only while both still hold. Repeats of an accepted frame become one queued packet, and a frame is removed from the queue only after the radio took it. A crash or a failed write between the send and that removal sends it again: delivery to the radio is at least once, not exactly once, and phones ignore a status or receipt they already hold. Radio readbacks run one at a time: a re-provisioning or a reconnect while one runs makes it stop before it configures the radio or marks it ready, and a fresh readback runs for the newest provisioning. A failed send or write is retried on the next reconnect, the next accepted frame or after 30 seconds, never in a tight loop, and the serial adapter reports a write as done only after it drained to the device.
10. **Who holds a device and a key epoch.** One device id belongs to one member: consent with a device id another member already uses is refused, and approving a request revokes only that member's own earlier enrollment. An admin who renews the keys must include their own consent for the new epoch, or nobody could approve members afterwards. Consent left waiting for an epoch that has passed is closed when the next epoch starts.
11. **Packages.** Approved by the maintainer on 2026-12-20 at exact versions: `@meshtastic/protobufs` 2.8.3, `@bufbuild/protobuf` 2.17.0, `@noble/curves` 2.5.1, `@noble/hashes` 2.5.1, `@noble/ciphers` 2.5.0, `expo-crypto` ~57.0.4, `react-native-ble-manager` 14.1.0, `react-native-tcp-socket` 6.4.3 and `serialport` 13.0.0. The Meshtastic schemas are GPL-3.0, which section 13 of Karmyq's own licence allows Karmyq to combine with.
12. **Ready for an outage, from the phone itself.** While online, the member's phone saves what a session needs: its checked enrollment (credential, wrapped channel key, signed admin-key bundle), its transmit lease and a copy of the community's settings for display. Every time it is used, including after the app restarts with no internet, the phone checks it again: the enrollment's signatures and this device's own key, the lease's signature by the pinned release key, the app gate and both expiries. A session starts from it with no server call. The record names the member who prepared it and serves only that member. With no internet the app opens on its sign-in screen, which links to emergency radio mode while the app's gate is open; the screen then lists that member's prepared communities from the phone. Whenever the server can be reached, a saved record that no longer matches the live settings (key epoch, credential, switch, pending renewal, region or places), or that the server refuses for this member, is forgotten and any session built from it is closed. Every new session and every Bluetooth reconnect resends this community's waiting messages, and received statuses are shown, each read for one community and key epoch. Admins set up a gateway from the admin screen by pasting the setup code the gateway prints (no camera library is added), with its local address; renewing the keys wraps the next key to every approved gateway (listed for admins only), and each gateway is then restarted and set up again. Setting the same gateway up again for an epoch keeps its record; a gateway that shows other keys under the same id must be revoked first. Member consent and key renewal both lock the community's policy row, so consent cannot be stored for an epoch that a renewal is closing.
13. **Release builds.** Android and iPhone release bundles leave the Sprint 157 drill out and include this inert code (ADR-113 keeps its drill scope). The Bluetooth and local-network permissions and their explanations are declared now so store review sees them; nothing asks for them while the gates are closed. The Bluetooth library is required only inside the adapter factory that runs after the gate check, so the iPhone Bluetooth manager is never created while gated.

### Consequences

- Positive: preparation can start before activation, and activation is a reviewed code change, not a setting someone can flip.
- Positive: a radio acknowledgement can never be mistaken for another member hearing the message.
- Negative: two admins are needed before anything works, and phones older than Android 12 are left out.
- Negative: anyone holding a configured radio can read the community channel key; renewing the keys is the remedy.
- Negative: a lease or credential stays valid until it expires during an outage.

### Not claimed

Native Android and iPhone builds, Bluetooth and radio exchanges, a gateway on real hardware and range have not been tested. No community is switched on and no demo data includes this mode.

### Alternatives considered

- Meshtastic's own JavaScript client libraries: GPL-3.0-only, 15 months behind the schemas and with no React Native transport; we use a small in-repo client on the official schemas instead.
- Local TLS to the gateway: standard React Native pinning rejects a self-signed local certificate; the key-pinned link gives the same pinning with less native behaviour to prove.
- Software keys in secure storage: they would work on every phone, but the key would pass through app memory, so we could not say the keys never leave the device.
- One admin enough for keys: simpler, but one lost or compromised phone would decide who can transmit.
