# Emergency Radio

**Audience:** community members and admins using the Karmyq phone app.
**Related:** [ADR-114: Community Emergency Radio Mode](../adr/ADR-114-community-emergency-radio-mode.md).

---

## Not available yet

Emergency radio mode is built into the phone app, but it is switched off. You can prepare your phone today. You cannot send or receive emergency messages yet.

It will be switched on only after phones and radios have been tested together in person. A community setting cannot switch it on early.

Emergency radio is not an emergency service. In an emergency, call your local emergency number.

## What it will do

When the internet is down, members near each other can share one of three short messages over a small local radio:

- **I'm safe**
- **I need help**
- **I can help**

You can add a rough place your community named, such as "North field". You pick it yourself. There is no free text, and the app never reads your phone's location for this.

Your phone connects to a radio in one of two ways:

- **Bluetooth:** straight to a radio you pick.
- **Gateway:** a small box that owns one radio and shares it with nearby phones over the local Wi-Fi. You pair with it by pasting the pairing code it shows. Before your phone sends anything, it checks that your community's server approved this gateway for your community. If it can't, the phone says the gateway is not approved for your community and sends nothing. Ask an admin to set the gateway up again.

## What each stage means

Your phone shows each message you send in one of three stages:

1. **Saved on this phone, not sent yet.** The message is stored and waits for a radio.
2. **Handed to the radio (or gateway), not received yet.** The radio has it. Nobody has confirmed hearing it.
3. **Received by another member's phone.** Another member's phone stored it and sent back a signed receipt.

Only the third stage means another member got your message. A radio taking your message is not the same as a person receiving it.

Radio messages do not go to the Karmyq server. The "Server sync" line says so.

## Preparing your phone

1. Open **Profile**, then **Emergency radio**.
2. Pick your community.
3. Tap **Prepare this phone**. Your phone makes its own keys and asks to join.
4. Wait for an admin to approve you. The screen then shows how many days your enrollment lasts.

Your keys stay in your phone's secure hardware. That needs Android 12 or later, or an iPhone with a Secure Enclave. Older phones show the mode as not supported.

While you still have internet, tap **Get permission to transmit and save it for an outage**. Your phone saves what it needs to send and receive without the internet, even after the app restarts. It checks what it saved every time it uses it, and stops when your permission or enrollment runs out. If the internet is down when you open the app, it shows the sign-in screen. Tap **Emergency radio** there to reach the communities you prepared. They show right away, even if the server is slow to answer. Messages you send while no radio is connected wait on your phone and go out when you connect or reconnect. If your community's settings change, your phone forgets what it saved the next time it reaches the server, and you get permission again. Messages from other members show under **From other members**.

Your community renews its keys from time to time. When the screen shows **Agree to the next keys**, tap it so the next keys include your phone. Your enrollment lasts at most 30 days.

## For admins

- Two different admins must each tap **Use this phone as my admin device** before keys can be made.
- Set the radio region, the places members can name and the on switch under **Radio settings**.
- Before you create or renew the keys, prepare your own phone for them on the emergency radio screen. Then create the keys and approve members who asked to join.
- If a member leaves or an admin steps down, the screen asks you to renew the keys. Members on the old keys stop working.
- Adding a gateway is not available yet. When it is, start the gateway and copy the setup code it prints. Paste it into **Gateway** on the admin screen, add the gateway's local address, and tap **Set up gateway**. Restart the gateway so it starts serving members and prints the member pairing code.
- Renewing the keys includes every gateway already set up. After renewing, restart each gateway and set it up again with the new setup code it prints.
- A gateway set up before members' phones started checking gateway approval refuses members until you set it up again. It says so when it starts.

Anyone holding a set-up radio can read your community's radio key. Keep radios with people you trust, and renew the keys if one goes missing.

## What it does not promise

- It has not been tested on real phones and radios yet.
- Radio range depends on the place, the weather and the equipment.
- A permission to transmit cannot be taken back during an outage. It runs out on its own.
- Removing a gateway does not reach phones during an outage. A phone that prepared before the gateway was removed can still connect to it until the phone's saved permission runs out. To shut a missing gateway out, renew the keys, and have members prepare their phones again.
