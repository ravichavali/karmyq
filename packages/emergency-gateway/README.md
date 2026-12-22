# @karmyq/emergency-gateway

Private local one-radio gateway for Karmyq community emergency mode (Sprint 158). Not deployed.

One small computer owns one Meshtastic radio over USB serial and serves nearby phones over the
local Wi-Fi, so a group can share one radio. It is a local service only, never an internet relay.

## Gates

Both release gates in `src/gates.ts` are `false`:

- **Admin setup** (`GATEWAY_ADMIN_SETUP_RELEASE_GATE`): no setup code is shown and the setup listener
  never binds.
- **Member forwarding** (`GATEWAY_FORWARDING_RELEASE_GATE`): the member listener never binds and the
  radio is never attached, even on a provisioned gateway.

Opening either is a reviewed code change after hardware and security acceptance, not configuration.

## How it works

- **Identity:** the gateway creates three P-256 keys (signing, encryption, local link) for one
  community and keeps them, with what an admin provisioned and its outbound queue, in one private
  folder (`/var/lib/karmyq-emergency-gateway`, mode 0700, files 0600). Those modes are what protect
  the keys, so the gateway runs on Linux or macOS only; on Windows the command line refuses to start.
  The package's tests still run on a Windows checkout, where the mode checks do not apply.
- **Local link:** phones connect over TCP to one chosen local address. The link is encrypted and pinned
  to the fingerprint of the gateway's link key from its QR code (P-256 key agreement, HKDF-SHA256,
  AES-256-GCM, counters that only go up). The protocol is shared with the phone:
  `@karmyq/shared/emergency` `link.ts`.
- **Setup:** an admin pastes the setup code the gateway prints (keys, link fingerprint, one-time
  challenge, possession proof) into the admin screen with the gateway's local address, registers the
  gateway online, then sends over the setup link: its key proof, the signed admin-key bundle, its
  approval, this gateway's own channel-key envelope, region and channel, and the backend's signed
  enrollment for this gateway. The challenge works once. Restart the gateway after setup to start the
  member service and print the member pairing code. After a key renewal, restart it and set it up again
  with its new setup code: the backend keeps the gateway's record for the new epoch and signs it again.
- **Release key:** the operator gives the backend release public key when starting the gateway
  (`--release-key`). The gateway stores it with its identity and accepts setup only when the backend
  signed this gateway's keys, epoch, region and admin-key bundle with that key. A changed key is refused.
- **Approval before hello (Sprint 159):** the gateway keeps the backend's enrollment signature it checked
  at setup. On a member link, a phone must send `get_gateway_enrollment` once before hello (a hello
  without it is refused) and gets `gateway_enrollment` back: community, gateway id, epoch, region, this gateway's public signing and
  encryption keys and that signature. The phone checks it against its own prepared community, admin-key
  bundle, region and pinned release key before it sends any member credential. A device that completes
  the link handshake learns only this public enrollment, and the exchange opens no member operation.
  A gateway set up before Sprint 159 has no saved signature: it refuses members and its pairing code
  until it is set up again. A re-provisioning between the reply and hello refuses that hello.
- **Members:** a member proves its admin-signed member introduction, backend-signed lease and member
  key. The gateway takes only that member's own statuses, receipts and introductions for this
  community and epoch, stores each (with its epoch and the moment the member's credential or lease
  runs out) before it says accepted, and hands it to the radio only while both still hold. Repeats of
  one frame are one packet. A crash or failed write between a send and its removal from the queue
  sends that frame again (at least once, not exactly once); phones ignore one they already hold. A
  failed send or write is retried on reconnect, on the next accepted frame or after 30 seconds, never
  in a tight loop. A serial write counts as done only after it drained to the device.
  Accepted is not peer receipt; only a verified receipt frame on the phone is.
- **Radio:** before forwarding, the radio's region, private channel and epoch key are read back and
  must match; a radio on defaults is configured once and read back again. Readbacks run one at a
  time; one overtaken by a re-provisioning or reconnect stops before it configures anything, and the
  newest provisioning is read back.

## Not run in Sprint 158

A hardware run (gateway computer, USB radio, phones on Wi-Fi) has not been done. The serial adapter is
tested with a fake pipe; the Meshtastic protobuf encoder is tested against the published schemas, not a
real radio.
