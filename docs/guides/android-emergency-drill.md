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
- iPhone is not covered. The real radio mode is separate: see [ADR-114](../adr/ADR-114-community-emergency-radio-mode.md) and the [iPhone and Android radio drill](iphone-emergency-drill.md). That code ships switched off; this drill never ships.

## Where it lives

- Code: `apps/mobile/features/emergency-drill/`.
- Entry: `apps/mobile/index.js` loads the drill only in a development build with `EXPO_PUBLIC_KARMYQ_DRILL=1`.
  The release JavaScript bundle leaves it out (ADR-113). The built Android package (APK) has not been inspected yet.
- Tests: `apps/mobile/tests/regression/emergency-drill.test.ts` (behaviour, including the full outage sequence) and
  `emergency-drill-release.test.ts` (builds a release bundle and checks that no drill file is in it).

## Readiness checklist

Check each item before you start. If one is missing, record the drill as **not run**. Do not mark it passed.

- [ ] Android software development kit (SDK) installed and `adb` on your `PATH` (`adb version`).
- [ ] Hardware acceleration for the emulator (on Linux, `/dev/kvm` exists).
- [ ] Two emulators created and booted (`adb devices` lists two).
- [ ] Node 24 and `npm ci` done at the repo root.
- [ ] Nothing else is listening on ports 8787, 8788 or 8789.
- [ ] The Karmyq backend is stopped on your computer. Stop the local stack with
  `docker compose -f infrastructure/docker/docker-compose.yml down`, and stop any service you started by hand. This
  also frees port 8081, which Metro needs.
- [ ] The drill app is installed on both emulators ("Install the app" below). Do it while you are still online,
  because the first Android build downloads its tools.
- [ ] The sync store starts empty: delete `apps/mobile/features/emergency-drill/fixture/.drill-data/sink.json` if an
  earlier run left it. The store keeps records across restarts, so old ones would spoil this run's count.

### Install the app on both emulators

Do this once, while you are still online. Expo picks an emulator by its virtual device name, not its `adb` serial.
Print each name with `adb -s emulator-5554 emu avd name` (and the second serial), then use those names:

```bash
cd apps/mobile
EXPO_PUBLIC_KARMYQ_DRILL=1 npx expo run:android --device <first emulator name> --no-bundler
EXPO_PUBLIC_KARMYQ_DRILL=1 npx expo run:android --device <second emulator name> --no-bundler
```

Each command builds a debug app and installs it on that emulator. A debug app loads its JavaScript from Metro on your
computer, which step 2 of the run starts. The first build creates `apps/mobile/android/`. Do not commit that folder.
These install steps have not been run yet (Sprint 157 had no Android SDK), so record any change you need.

### Cut off the internet and the app server

The drill must run with no internet and no Karmyq server, while the local relay still works. Everything the drill
needs runs on your computer, and an emulator reaches your computer at `10.0.2.2` even with no network. So:

1. Disconnect your computer from every network: turn off Wi-Fi, unplug the cable and stop any virtual private
   network.
2. On each emulator, confirm the internet is gone. Both commands must fail:

   ```bash
   adb -s emulator-5554 shell ping -c 1 -W 3 8.8.8.8
   adb -s emulator-5554 shell ping -c 1 -W 3 karmyq.org
   ```

   Repeat with the second emulator's serial from `adb devices`.
3. Confirm no Karmyq backend answers on your computer. With the network off, an emulator's only route out is your
   computer at `10.0.2.2`, so a port with nothing listening here cannot answer either emulator. Every line must say
   `no answer`:

   ```bash
   for port in 3000 3001 3002 3003 3004 3005 3006 3008 3009 3010 3011 3100 5000 8080; do
     curl -s -o /dev/null -m 3 "http://127.0.0.1:$port/" && echo "$port answered" || echo "$port no answer"
   done
   ```

   Then check from each emulator, if its image has `nc` (`adb -s emulator-5554 shell which nc` prints a path). Once
   the fixture is running (step 1 of the run), the first command must print an `HTTP/1.1 200` line and the second
   must print nothing:

   ```bash
   adb -s emulator-5554 shell "printf 'GET /state HTTP/1.0\r\n\r\n' | nc -w 3 10.0.2.2 8789 | head -n 1"
   adb -s emulator-5554 shell "printf 'GET / HTTP/1.0\r\n\r\n' | nc -w 3 10.0.2.2 3001 | head -n 1"
   ```

   Repeat with the second emulator's serial. If the image has no `nc`, record the emulator check as not run.
4. The drill sends requests only from `transport.ts`, to the relay and sync store at the fixture host. Regression
   tests parse every file in the drill's app folder. They fail if the folder holds anything but TypeScript or
   JavaScript files, including the `.jsx` and `.tsx` kinds that hold screen markup. They fail if a file imports anything other than React Native, Expo, SecureStore or a
   path that resolves inside the drill folder (the fixture excluded). They also fail if any drill file other than
   `transport.ts` names `fetch`, `XMLHttpRequest`, `WebSocket` or `EventSource` in its code. They cannot stop a wrong
   fixture host, so steps 1 to 3 are what keep the app's server out of reach. If you set
   `EXPO_PUBLIC_KARMYQ_DRILL_FIXTURE_HOST`, point it only at the computer running the fixture.
5. Step 3 of the outage sequence shows the relay is reachable. A only shows **Accepted by the simulated relay**
   after the emulator reached the relay at `10.0.2.2`.

If you cannot take your computer offline, record the drill as run **with internet available**. It then does not meet
the acceptance condition.

## Run the drill

1. Start the local fixture (relay on 8787, sync store on 8788, control on 8789):

   ```bash
   node apps/mobile/features/emergency-drill/fixture/server.js
   ```

   It listens on `127.0.0.1` only. An emulator reaches it at `10.0.2.2`, which is the app's default. Set
   `EXPO_PUBLIC_KARMYQ_DRILL_FIXTURE_HOST` if your setup differs. The relay keeps its messages in memory, as a real
   relay might, so a restart forgets them. The sync store writes each record to a file before it confirms it, so a
   confirmed record survives a restart. The file is `apps/mobile/features/emergency-drill/fixture/.drill-data/sink.json`, which git ignores. The
   fixture prints its path. On start it checks that the file is in the drill's format. It does not check who wrote it.
   Only one fixture can use the file at a time: a second one refuses to start while `sink.json.lock` exists. A
   fixture removes only its own lock when it stops. If a fixture crashed, its lock stays: check that no fixture is
   running, delete `sink.json.lock` and start again. On each start the fixture also flushes the file's folder and every folder above it. On
   Windows the file itself is flushed, but a folder cannot be. There a power cut could undo the last write or a
   newly made folder.

2. Start Metro with the drill turned on, then open the installed app on both emulators:

   ```bash
   cd apps/mobile
   EXPO_PUBLIC_KARMYQ_DRILL=1 npx expo start --offline --clear
   ```

   The debug app on each emulator loads from Metro at `10.0.2.2:8081`. Every drill screen shows a "Simulated drill" banner. If you do not see it, you are in the normal app.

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
   | 2 | Restart the app on A. | The check-in is still there, still **Queued on this device**, with the same ID. |
   | 3 | In one control call, turn the relay on and set `dropNextReceipt` to true. Leave the sync store off. | A shows **Accepted by the simulated relay** or later, and B lists the check-in. `GET /state` lists a `receipt-dropped` event for its ID. |
   | 4 | Wait for the next cycles. | B still holds one copy. A shows **Received by the test recipient**. |
   | 5 | In one control call, turn the sync store on and set `dropNextSinkResponse` to true. | `GET /state` lists a `sink-response-dropped` event for the check-in's ID. |
   | 6 | Wait for the retry. | A shows **Received and synced**. `GET /state` lists one sync record for the check-in. |

   The app runs a cycle every 3 seconds, so a screen can move past a stage before you look at it. The `events` list
   in `GET /state` is the record that each fault happened. Each time the fixture drops a receipt or a sync reply, it
   adds an entry with the check-in's ID and the time. Accept the run only when `events` lists both drops for the
   check-in, B holds one copy and the sync store holds one record.

## Read the receipts

Each stage on the sender means something different. Do not read one as another.

- **Queued on this device:** saved on this phone. Neither the relay's acceptance nor the recipient's receipt is
  recorded yet. The sync store works separately, so it may already hold the check-in: look at its "Sync confirmed"
  time.
- **Accepted by the simulated relay:** the local relay took it. The recipient may not have it yet.
- **Received by the test recipient:** the recipient saved it and sent a receipt back.
- **Received and synced:** the recipient's receipt arrived and the sync store confirmed the record. A sync never counts as a peer receipt, so a check-in the sync store has but the recipient hasn't receipted stays at the earlier stage.

Under each check-in, "Relay accepted", "Peer receipt" and "Sync confirmed" show when each was first reached. Those times never change once set.

## Start again

Each phone keeps at most 25 check-ins per role, across restarts. Clear the drill's records before a fresh run, or when A
says the drill storage is full. On both emulators, open Android Settings, then Apps, then the app running the drill,
then Storage, and choose Clear storage. Then stop the fixture and delete its sync store file (the path it printed at
start), and its `.lock` file if a crashed fixture left one. If the relay restarts while A waits for a receipt, A offers the check-in again on its next cycle.

## Record the result

Note the date, the emulator images and which steps passed in the sprint handoff. Anything you could not run is
**not run**, with the reason.
