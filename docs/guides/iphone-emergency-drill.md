# iPhone and Android Emergency Radio Drill

**Audience:** maintainers running hardware acceptance for emergency radio mode on real phones.
**Related:** [ADR-114](../adr/ADR-114-community-emergency-radio-mode.md), [Emergency radio hardware](emergency-radio-hardware.md), [Android Emergency Drill](android-emergency-drill.md) (the Sprint 157 simulation).

---

This drill uses the real emergency radio code. The Sprint 157 Android drill is a separate simulation and stays out of release builds.

None of these steps has been run. The cloud environment that built Sprint 158 has no Xcode, Android tools, phones or radios. Run them on a Mac with both toolchains.

## Ground rules

- Use a controlled test build and disposable services only. Never point it at the demo or at real members.
- Use generated test accounts and a test community.
- Opening the gates in a test build does not open them in a release. The release gates change only by a reviewed code change after the maintainer authorizes activation.
- Stop at the first unexpected prompt, crash or message stage, and record it.

## 1. Build the app on your Mac

1. Install Xcode, the Android tools and an Android 12 or later phone or emulator.
2. In `apps/mobile`, run `npx expo prebuild`, then `npx expo run:ios --device` and `npx expo run:android --device`.
3. Check that the native module `KarmyqDeviceKeys` loads. **Profile > Emergency radio** should not say the phone is unsupported.

## 2. Check the release builds first

1. Build a release app for each platform with the gates as shipped (`false`).
2. Open **Emergency radio**. It must say "Not available yet".
3. Bluetooth and local network permission prompts must not appear.
4. Look in the Android manifest for `BLUETOOTH_SCAN` (marked never-for-location) and `BLUETOOTH_CONNECT`. Look in the iPhone app's Info.plist for the Bluetooth and local network explanations.
5. Confirm no file from `features/emergency-drill/` is in either app.

## 3. Prepare a test community

1. Two test admins each tap **Use this phone as my admin device**.
2. Set the region (for example `US`) and a few place names.
3. Each test member taps **Prepare this phone**. An admin creates the first keys, which includes the members who asked.
4. Each member's screen should show "Enrolled" with days left.

## 4. Open the gates in a test build

1. In a test build only, set `EMERGENCY_TRANSMIT_RELEASE_GATE` to `true` in `apps/mobile/features/emergency-radio/gates.ts`. For the gateway steps, also set `EMERGENCY_ADMIN_SETUP_RELEASE_GATE` to `true` in the same file on the admin's test phone.
2. On the disposable backend only, set `EMERGENCY_LEASE_RELEASE_GATE` to `true`. Mount a test signing key at `/run/secrets/karmyq-emergency-release-signing-key`.
3. Switch the community on.

## 5. Direct Bluetooth exchange

1. On each phone, while online, tap **Get permission to transmit and save it for an outage**. Then turn off Wi-Fi and mobile data and close the app. Reopen it: it shows the sign-in screen. Tap **Emergency radio**, pick the community, tap **Look for radios**, and pick that phone's radio. The screen must say it is showing what the phone saved.
2. Check the radio was set to the community region and channel, then read back. Unplugging and reconnecting must check it again.
3. Phone A sends "I'm safe". Its stage must read "Handed to the radio, not received yet".
4. Phone B must show the status only after A's introductions arrive. B then sends its receipt.
5. Phone A must then read "Received by another member's phone".
6. Turn phone B's radio off and send again. Phone A must stay at "Handed to the radio".
7. Disconnect phone A's radio, send "I need help" (it must stay "Saved on this phone"), then tap **Reconnect**. The waiting message must go out, and phone B must list it under **From other members**.

## 6. Gateway exchange

1. On the gateway computer, set both gateway gates to `true` in a test build of `packages/emergency-gateway`. Create `/var/lib/karmyq-emergency-gateway` with mode 0700 for the gateway user.
2. Run `node dist/main.js --community <test community id> --address <the computer's local address> --radio <serial device> --release-key <the backend release public key, 66 hex characters>`. The gateway keeps that key and refuses setup that the backend did not sign with it. It prints the setup code as text. Copy it to the admin's phone, for example in a note to yourself. The phone app does not scan codes yet.
3. On the admin's phone, with its setup gate open, open **Emergency admin**. Paste the setup code into **Gateway**, enter the computer's local address and port 7358, and tap **Set up gateway**. Run the command again to start the member service; it prints the member pairing code.
4. Members paste the member pairing code on the emergency radio screen, tap **Connect through the gateway**, and send statuses through the gateway.
5. Send the same status twice. The radio must carry it once. (After a gateway crash in the middle of a send, the gateway may send it again; phone B must still show it once.)
6. Unplug the gateway's radio. Messages must stay queued and go out when it returns.
7. Renew the keys from the admin screen. Restart the gateway, paste its new setup code and set it up again; members pair again with the new pairing code. Sending must work on the new keys.
8. On a member phone, open the emergency radio screen online after the renewal. Its saved permission must be gone, with **Get permission to transmit and save it for an outage** offered again.

## Record

For each step, write down the phone models, operating system versions, firmware version, result and any prompt you saw. Bring the notes to the pull request for activation.
