# Release permission declarations do not activate radio mode

The Sprint 158 maintainer decision is to declare approved Bluetooth and local-network permissions and make the matching store disclosures in release builds, so a later accepted activation can use the same app version. A permission string is not a feature gate. The member app must still refuse runtime permission prompts, BLE scans, gateway discovery/QR pairing and sends while its release gate is false. The backend gate also remains false, and the gateway path has separate false-by-default forwarding and admin-setup gates. An admin-only setup listener may be exercised in a controlled test build while forwarding stays closed; release builds must not bind it or prompt until authorized.

On iOS, construction of the BLE manager itself can cause a Bluetooth prompt. Construct it only after the mobile-build gate and current transmit lease pass; guarding the first scan is too late.

Inspect the produced Android and iOS native manifests, not only `app.json`. A local gateway should use authenticated TLS with a pinned identity; do not silently add broad Android cleartext access. If the approved transport cannot meet that policy, return for a maintainer decision. Hardware and store acceptance remain separate from declaring permissions.
