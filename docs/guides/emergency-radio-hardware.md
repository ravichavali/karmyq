# Emergency Radio Hardware

**Audience:** maintainers preparing hardware acceptance for emergency radio mode.
**Related:** [ADR-114](../adr/ADR-114-community-emergency-radio-mode.md), [iPhone and Android radio drill](iphone-emergency-drill.md), [member guide](emergency-radio.md).

---

Nothing here has been run yet. No hardware was bought for Sprint 158. Buying equipment waits for the maintainer.

## What a test needs

**Direct Bluetooth test:**

- Two LoRa radios that run current Meshtastic firmware and have Bluetooth. Use two of the same model for the same band.
- In the US, both must be built for the 902 to 928 MHz band. Meshtastic calls this region `US`.
- One phone per radio: an Android 12 or later phone, and an iPhone with a Secure Enclave.

**Gateway test, in addition:**

- A small computer running Linux or macOS (for example a single-board computer or a laptop) with a Universal Serial Bus (USB) port and Wi-Fi. The gateway refuses to start on Windows, because it protects its keys with folder permissions that Windows does not have.
- A third radio connected to it by USB.
- A local Wi-Fi network that both phones and the gateway join. It does not need the internet.

## Region and the law

A Meshtastic radio does not transmit until its region is set. Its LoRa settings page says to "Check your national band plan before transmitting". The firmware's power limit is not your country's legal limit ([Meshtastic LoRa settings](https://meshtastic.org/docs/configuration/radio/lora/), read 2026-12-20). Its [region by country](https://meshtastic.org/docs/configuration/region-by-country/) page lists which region to choose.

In the US, unlicensed equipment in 902 to 928 MHz falls under [section 15.247 of the federal radio rules](https://www.ecfr.gov/current/title-47/chapter-I/subchapter-A/part-15/subpart-C/subject-group-ECFR2f2e5828339709e/section-15.247). Buy radios that are sold for US use. Do not change their power settings beyond what the firmware allows.

The community admin picks the region in Karmyq. The app and the gateway refuse a radio set to any other region.

## How Karmyq sets up a radio

- Karmyq uses Meshtastic's published client interface ([Meshtastic client interface](https://meshtastic.org/docs/development/device/client-api/), read 2026-12-20). Over Bluetooth that is its service and characteristics. Over serial it is start bytes `0x94 0xC3`, then a length up to 512 bytes.
- It reads the radio's settings first. It needs the region, and channel slot 1 named `karmyq-e` plus the key epoch number, with the community's 256-bit key.
- If they differ, it sets them once from the community values and reads them back. A radio that still differs never sends.
- Changing the region can restart the radio. Reconnect after it restarts.

## Limits to know

- **One client per radio.** Plan on one phone per radio over Bluetooth. Phones that share a radio go through a gateway.
- **The key lives on the radio.** Anyone holding a set-up radio can read the community's radio key. Renew the keys if a radio goes missing.
- **No recall during an outage.** A member's permission to transmit lasts until it expires.
- **Range is not tested.** Results depend on terrain, antennas and weather.

## Gateway approval check (added in Sprint 159)

A member's phone now checks the gateway's backend approval before it sends any member credential. This was checked in software only. The real phone and gateway code ran over a loopback network connection on one computer, with a fake radio (`apps/mobile/tests/regression/sprint-159-gateway-drill.test.ts`). That run is not physical acceptance.

**Before the test:** a controlled test build with the gates open, the hardware above and a disposable test community. Don't use demo data. Record the build's commit, each phone's operating system version and the radio firmware version.

**Steps and what to record:**

1. Set the gateway up from an admin phone, then restart it. Record the member pairing code it prints and the radio's region, channel name and key readback.
2. Pair each phone. Record that the phone connects, and that a status reaches the other phone with a signed receipt. Record the peer receipt separately from "handed to radio".
3. Restart the gateway and pair again without setting it up again. Record that the pairing still works.
4. Set up a second gateway for another community, or one from before Sprint 159, and try to pair with it. Record the refusal text on the phone, and that the gateway's queue and the radio got nothing.
5. Renew the keys, then set the gateway up again with its new setup code. Record that phones pair only after they prepare again.

## Not run yet

| Check | Status | Where it must run |
|---|---|---|
| Two radios exchanging statuses and receipts over Bluetooth | Not run | Two phones and two radios |
| Radio region, channel and key readback on real firmware | Not run | Any radio with current firmware |
| Gateway with a USB radio serving two phones | Not run | Gateway computer, radio and Wi-Fi |
| Gateway approval check on real phones (steps above) | Not run | Mac/Xcode iOS bench and Android SDK bench, gateway computer |
| Pairing refusal shown on the screen, and no alert when the member switches away while connecting | Not run | Mac/Xcode iOS bench and Android SDK bench |
| Serial library loading its prebuilt binary with install scripts off | Not run | The gateway computer |
