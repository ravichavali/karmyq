# Android Emergency Drill

**Audience:** developers running the Sprint 157 drill on Android emulators.
**Related:** [ADR-113: Android Emergency Drill Release Exclusion](../adr/ADR-113-android-emergency-drill-release-exclusion.md),
[Testing Guide](testing-guide.md).

---

## What the drill is

The drill is a test-only app screen. One emulator plays "Test sender A" and sends an "I'm safe" check-in. A second
emulator plays "Test recipient B" and receives it. A small local server stands in for the network between them.

It checks three things through outages and restarts:

1. A check-in you queue is saved on the phone before the app says it is queued.
2. The recipient saves the check-in before it sends back a receipt.
3. The sender only shows "Received and synced" once the sync store has confirmed the record, and a retry never makes a second copy.

## What it does not prove

- **It is a simulation.** The link between phones is plain web traffic (HTTP) to a server on your computer. It is not Bluetooth,
  LoRa or any real radio, and it says nothing about range.
- It uses generated test identities only (`drill-test-sender-a`, `drill-test-recipient-b`). Never point it at real
  member data, accounts, location or the demo environment.
- iPhone is not covered. Real-radio work comes after this Android simulation.

## Where it lives

- Code: `apps/mobile/features/emergency-drill/`.
- Entry: `apps/mobile/index.js` loads the drill only in a development build with `EXPO_PUBLIC_KARMYQ_DRILL=1`.
  Release builds never contain it (ADR-113).
- Tests: `apps/mobile/tests/regression/emergency-drill.test.ts` (behaviour, including the full outage sequence) and
  `emergency-drill-release.test.ts` (builds a release bundle and checks the drill is absent).

## Readiness checklist

Check each item before you start. If one is missing, record the drill as **not run**. Do not mark it passed.

- [ ] Android software development kit (SDK) installed and `adb` on your `PATH` (`adb version`).
- [ ] Hardware acceleration for the emulator (on Linux, `/dev/kvm` exists).
- [ ] Two emulators created and booted (`adb devices` lists two).
- [ ] Node 24 and `npm ci` done at the repo root.
- [ ] Nothing else is listening on ports 8787, 8788 or 8789.

## Run the drill

1. Start the local fixture (relay on 8787, sync store on 8788, control on 8789):

   ```bash
   node apps/mobile/features/emergency-drill/fixture/server.js
   ```

   It listens on `127.0.0.1` only. An emulator reaches it at `10.0.2.2`, which is the app's default. Set
   `EXPO_PUBLIC_KARMYQ_DRILL_FIXTURE_HOST` if your setup differs.

2. Start the app with the drill turned on, and open it on both emulators:

   ```bash
   EXPO_PUBLIC_KARMYQ_DRILL=1 npm run android --workspace=apps/mobile
   ```

   Every drill screen shows a "Simulated drill" banner. If you do not see it, you are in the normal app.

3. On the first emulator pick **Test sender A**. On the second pick **Test recipient B**.

4. Work through the outage sequence. Use the control server to switch parts off and on:

   ```bash
   curl -s -X POST localhost:8789/control -H 'content-type: application/json' -d '{"relayOnline":false,"sinkOnline":false}'
   curl -s -X POST localhost:8789/control -H 'content-type: application/json' -d '{"relayOnline":true,"dropNextReceipt":true}'
   curl -s localhost:8789/state
   ```

   Set each fault in the same call that turns its part on: `dropNextReceipt`
   with the relay, and `dropNextSinkResponse` with the sync store. B stores the
   check-in and sends its receipt in the same cycle, so setting a fault later
   is too late for this check-in.

   | Step | Do this | You should see |
   |---|---|---|
   | 1 | Relay and sync store off. Queue a check-in on A. | A shows **Queued on this device**. |
   | 2 | Restart the app on A. | The check-in is still there, still **Queued on this device**. |
   | 3 | In one control call, turn the relay on and set `dropNextReceipt` to true. Leave the sync store off. | A moves to **Accepted by the simulated relay**, then B lists the check-in. A shows no receipt yet, because the relay lost B's first one. |
   | 4 | Wait for the next cycles. | The relay delivers the check-in again. B still holds one copy and resends its receipt. A shows **Received by the test recipient**. |
   | 5 | In one control call, turn the sync store on and set `dropNextSinkResponse` to true. | The first sync reply is lost; A stays **Received by the test recipient**. |
   | 6 | Wait for the retry. | A shows **Received and synced**. `GET /state` lists one sync record for the check-in. |

   The app runs a cycle every 3 seconds, so allow a few seconds between steps.

## Read the receipts

Each stage on the sender means something different. Do not read one as another.

- **Queued on this device:** saved on this phone. Nothing has left it.
- **Accepted by the simulated relay:** the local relay took it. The recipient may not have it yet.
- **Received by the test recipient:** the recipient saved it and sent a receipt back.
- **Received and synced:** the recipient's receipt arrived and the sync store confirmed the record. A sync never counts as a peer receipt, so a check-in the sync store has but the recipient hasn't receipted stays at the earlier stage.

Under each check-in, "Relay accepted", "Peer receipt" and "Sync confirmed" show when each was first reached. Those times never change once set.

## Start again

Each phone keeps at most 25 check-ins per role, across restarts. Clear the drill's records before a fresh run, or when A
says the drill storage is full. On both emulators, open Android Settings, then Apps, then the app running the drill,
then Storage, and choose Clear storage. If the relay restarts while A waits for a receipt, A offers the check-in again
on its next cycle.

## Record the result

Note the date, the emulator images and which steps passed in the sprint handoff. Anything you could not run is
**not run**, with the reason.
