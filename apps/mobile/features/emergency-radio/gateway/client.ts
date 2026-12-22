/**
 * The phone's side of the local gateway (Sprint 158, plan Task 7).
 *
 * - Member transport: opens only with the transmit gate and a current lease, and only for a pairing
 *   whose epoch matches this device's credential. Before any member credential leaves the phone it
 *   checks the gateway's backend enrollment against the phone's own prepared snapshot (Sprint 159), and
 *   it re-checks that the attempt is still the screen's after that check and after signing, right before
 *   hello. `send` resolves when the gateway stored the frame: that is "handed to radio", never peer
 *   receipt. No fallback to Bluetooth or HTTP.
 * - Admin setup: only with the admin-setup gate. The gateway's link key must match the scanned code.
 */
import {
  LINK_PURPOSE,
  LinkMessageReader,
  MAX_RADIO_PAYLOAD,
  adminKeyBundleMessage,
  clientProofMessage,
  gatewayEnrollmentMessage,
  frameLinkMessage,
  fromHex,
  startClientHandshake,
  toHex,
  type LinkMessage,
  type LinkPurpose,
  type LinkSession,
  type LinkCrypto,
} from "@/shared/src/emergency";
import type { EmergencySigner } from "@/shared/src/emergency";
import type { RadioTransport } from "../exchange";
import {
  EmergencyRadioUnavailable,
  type TransmitContext,
} from "../ble/transport";
import { canTransmit, type EmergencyGates } from "../gates";
import { compareBytes } from "../provisioning/flows";
import type { GatewayPairing, GatewaySetupCode } from "./pairing";
import type { LocalSocket, LocalSocketFactory } from "./socket";

const REPLY_TIMEOUT_MS = 15_000;

/** A link session over a socket, with one reply outstanding at a time. */
class LinkChannel {
  private readonly reader = new LinkMessageReader();
  private session: LinkSession | null = null;
  private waiting: {
    resolve: (m: LinkMessage) => void;
    reject: (e: Error) => void;
    timer: ReturnType<typeof setTimeout>;
  }[] = [];
  private closed = false;
  private pushHandler: ((m: LinkMessage) => void) | null = null;
  private handshake: ((reply: Uint8Array) => void) | null = null;

  constructor(
    private readonly socket: LocalSocket,
    private readonly onClosed: () => void,
  ) {
    socket.onData((chunk) => {
      try {
        for (const m of this.reader.push(chunk)) this.handle(m);
      } catch {
        this.close();
      }
    });
    socket.onClose(() => this.fail());
  }

  private handle(bytes: Uint8Array): void {
    if (!this.session) {
      this.handshake?.(bytes);
      return;
    }
    const m = this.session.open(bytes);
    if (m.t === "frame" && this.pushHandler) {
      this.pushHandler(m);
      return;
    }
    const w = this.waiting.shift();
    if (!w) return;
    clearTimeout(w.timer);
    w.resolve(m);
  }

  async open(
    crypto: LinkCrypto,
    purpose: LinkPurpose,
    fingerprint: Uint8Array,
  ): Promise<LinkSession> {
    const hs = startClientHandshake(crypto, purpose, fingerprint);
    const reply = new Promise<Uint8Array>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new EmergencyRadioUnavailable("gateway did not answer")),
        REPLY_TIMEOUT_MS,
      );
      this.handshake = (b) => {
        clearTimeout(timer);
        resolve(b);
      };
    });
    this.socket.write(frameLinkMessage(hs.hello));
    this.session = hs.finish(await reply);
    return this.session;
  }

  onPush(handler: (m: LinkMessage) => void): void {
    this.pushHandler = handler;
  }

  request(m: LinkMessage): Promise<LinkMessage> {
    if (this.closed || !this.session)
      return Promise.reject(
        new EmergencyRadioUnavailable("gateway not connected"),
      );
    const p = new Promise<LinkMessage>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiting = this.waiting.filter((w) => w.timer !== timer);
        reject(new EmergencyRadioUnavailable("gateway did not answer"));
      }, REPLY_TIMEOUT_MS);
      this.waiting.push({ resolve, reject, timer });
    });
    this.socket.write(frameLinkMessage(this.session.seal(m)));
    return p;
  }

  get isOpen(): boolean {
    return !this.closed && this.session !== null;
  }

  private fail(): void {
    if (this.closed) return;
    this.closed = true;
    for (const w of this.waiting.splice(0)) {
      clearTimeout(w.timer);
      w.reject(new EmergencyRadioUnavailable("gateway disconnected"));
    }
    this.onClosed();
  }

  close(): void {
    this.socket.close();
    this.fail();
  }
}

/**
 * The attempt stopped being the screen's while it waited (sign-out, account or community switch, a new
 * key epoch). The link was closed and no transport was handed back, so nothing was published and the screen
 * says nothing. If it went stale before hello was written, no hello was sent; if it went stale while the
 * welcome was pending, the hello had already gone and only the link close follows.
 */
export class StaleRadioAttempt extends Error {
  constructor() {
    super("The radio connection attempt is no longer current");
    this.name = "StaleRadioAttempt";
  }
}

/** The gateway could not show a backend approval for this phone's prepared community. Nothing was sent. */
export class GatewayNotApproved extends EmergencyRadioUnavailable {
  constructor(reason: string) {
    super(`this gateway is not approved for your community (${reason})`);
    this.name = "GatewayNotApproved";
  }
}

/** What the phone's own saved preparation says the gateway must be enrolled for (prepared.ts). */
export interface PreparedGatewayContext {
  communityId: string;
  epoch: number;
  adminKeys: Uint8Array[];
  /** The backend release key pinned in this build. */
  releaseKey: Uint8Array;
  region: string;
}

const hexField = (m: LinkMessage, name: string, length: number): Uint8Array => {
  const v = m[name];
  if (typeof v !== "string") throw new GatewayNotApproved(`${name} missing`);
  let bytes: Uint8Array;
  try {
    bytes = fromHex(v);
  } catch {
    throw new GatewayNotApproved(`${name} malformed`);
  }
  if (bytes.length !== length) throw new GatewayNotApproved(`${name} length`);
  return bytes;
};

/**
 * Check the gateway's enrollment reply against the prepared snapshot and the pairing the phone scanned.
 * Only the gateway's own signing and encryption keys come from the reply; the backend's release-key
 * signature binds them to this community, epoch, admin-key bundle, region, gateway id and link fingerprint.
 * The link fingerprint is the one the handshake already enforced.
 */
export function verifyGatewayEnrollment(
  crypto: LinkCrypto,
  reply: LinkMessage,
  pairing: GatewayPairing,
  prepared: PreparedGatewayContext,
): void {
  if (reply.t === "refused")
    throw new GatewayNotApproved(String(reply.reason ?? "refused"));
  if (reply.t !== "gateway_enrollment")
    throw new GatewayNotApproved("unexpected reply");
  if (
    String(reply.community_id ?? "").toLowerCase() !==
    prepared.communityId.toLowerCase()
  )
    throw new GatewayNotApproved("it belongs to another community");
  if (reply.gateway_device_id !== pairing.gatewayDeviceId)
    throw new GatewayNotApproved("another gateway answered");
  // Not a missing approval: the phone or the gateway moved to another key epoch, so the member prepares again.
  if (reply.epoch !== prepared.epoch || pairing.epoch !== prepared.epoch)
    throw new EmergencyRadioUnavailable(
      "the gateway is on another key epoch; prepare this phone again, then pair again",
    );
  if (reply.region !== prepared.region)
    throw new GatewayNotApproved("another region");
  const signingPublicKey = hexField(reply, "signing_public_key", 33);
  const encryptionPublicKey = hexField(reply, "encryption_public_key", 33);
  const signature = hexField(reply, "signed_enrollment", 64);
  let message: Uint8Array;
  try {
    const bundle = adminKeyBundleMessage({
      communityId: prepared.communityId,
      epoch: prepared.epoch,
      adminKeys: [...prepared.adminKeys].sort(compareBytes),
    });
    message = gatewayEnrollmentMessage({
      communityId: prepared.communityId,
      gatewayDeviceId: pairing.gatewayDeviceId,
      epoch: prepared.epoch,
      signingPublicKey,
      encryptionPublicKey,
      localLinkFingerprint: pairing.localLinkFingerprint,
      adminKeyBundleDigest: crypto.sha256(bundle),
      regionCode: prepared.region,
    });
  } catch {
    throw new GatewayNotApproved("enrollment fields");
  }
  let verified = false;
  try {
    verified = crypto.verify(prepared.releaseKey, message, signature);
  } catch {
    verified = false;
  }
  if (!verified)
    throw new GatewayNotApproved("the backend approval does not verify");
}

export interface MemberLinkIdentity {
  epoch: number;
  memberIntroduction: Uint8Array;
  leaseIntroduction: Uint8Array;
  signer: EmergencySigner;
}

export class GatewayRadioTransport implements RadioTransport {
  readonly kind = "gateway" as const;
  private constructor(
    private readonly channel: LinkChannel,
    private readonly ctx: TransmitContext,
  ) {}

  static async open(p: {
    ctx: TransmitContext;
    socketFactory: LocalSocketFactory;
    crypto: LinkCrypto;
    pairing: GatewayPairing;
    identity: MemberLinkIdentity;
    /** The prepared snapshot this attempt was started from; never mixed with a newer one. */
    prepared: PreparedGatewayContext;
    /** The screen's freshness check for this attempt (sessionLifecycle.ts CommunitySelection.snapshot). */
    stillCurrent: () => boolean;
    onFrame: (frame: Uint8Array) => void;
    onDisconnect?: () => void;
  }): Promise<GatewayRadioTransport> {
    if (!canTransmit(p.ctx.gates, p.ctx.lease, p.ctx.now()))
      throw new EmergencyRadioUnavailable("transmit gate or lease");
    if (
      p.pairing.epoch !== p.identity.epoch ||
      p.prepared.epoch !== p.identity.epoch
    )
      throw new EmergencyRadioUnavailable(
        "gateway is on another key epoch; pair again",
      );
    const current = () => {
      if (!p.stillCurrent()) throw new StaleRadioAttempt();
    };
    // A failure of an attempt that is no longer the screen's is reported as stale, not as a failure,
    // so the screen does not alert about a connection the member already left.
    const staleOr = (error: unknown) => (p.stillCurrent() ? error : new StaleRadioAttempt());
    current();
    let socket: LocalSocket;
    try {
      socket = await p.socketFactory(p.pairing.address, p.pairing.port);
    } catch (error) {
      throw staleOr(error);
    }
    if (!p.stillCurrent()) {
      socket.close();
      throw new StaleRadioAttempt();
    }
    const channel = new LinkChannel(socket, () => p.onDisconnect?.());
    try {
      const session = await channel.open(
        p.crypto,
        LINK_PURPOSE.member,
        p.pairing.localLinkFingerprint,
      );
      current();
      // The gateway shows its backend enrollment before any member credential is sent (Sprint 159).
      verifyGatewayEnrollment(
        p.crypto,
        await channel.request({ t: "get_gateway_enrollment" }),
        p.pairing,
        p.prepared,
      );
      current();
      const proof = await p.identity.signer.sign(
        clientProofMessage(session.transcript),
      );
      // Signing can wait on the secure chip; nothing that went stale meanwhile may say hello.
      current();
      const welcome = await channel.request({
        t: "hello",
        member_introduction: toHex(p.identity.memberIntroduction),
        lease_introduction: toHex(p.identity.leaseIntroduction),
        proof: toHex(proof),
      });
      if (
        welcome.t !== "welcome" ||
        welcome.gateway_device_id !== p.pairing.gatewayDeviceId ||
        welcome.epoch !== p.pairing.epoch
      ) {
        throw new EmergencyRadioUnavailable(
          welcome.t === "refused"
            ? `gateway refused: ${String(welcome.reason)}`
            : "unexpected gateway reply",
        );
      }
      // The last await in open: a transport that went stale while hello was answered is closed here, not
      // handed back (Codex PR round 1 note). It cannot take back a hello sent while still current.
      current();
    } catch (error) {
      channel.close();
      throw staleOr(error);
    }
    channel.onPush((m) => {
      if (typeof m.frame !== "string") return;
      try {
        const frame = fromHex(m.frame);
        if (frame.length > 0 && frame.length <= MAX_RADIO_PAYLOAD)
          p.onFrame(frame);
      } catch {
        // malformed push: ignored
      }
    });
    return new GatewayRadioTransport(channel, p.ctx);
  }

  get isConnected(): boolean {
    return this.channel.isOpen;
  }

  async send(frame: Uint8Array): Promise<void> {
    if (!canTransmit(this.ctx.gates, this.ctx.lease, this.ctx.now()))
      throw new EmergencyRadioUnavailable("transmit gate or lease");
    if (frame.length === 0 || frame.length > MAX_RADIO_PAYLOAD)
      throw new EmergencyRadioUnavailable("frame size");
    const reply = await this.channel.request({
      t: "frame",
      frame: toHex(frame),
    });
    if (reply.t !== "accepted")
      throw new EmergencyRadioUnavailable(
        reply.t === "refused"
          ? `gateway refused: ${String(reply.reason)}`
          : "unexpected gateway reply",
      );
  }

  close(): void {
    this.channel.close();
  }
}

/** What the admin's phone sends the gateway after registering it online. */
export interface GatewaySetupPayload {
  epoch: number;
  adminKeys: Uint8Array[];
  signedAdminKeyBundle: Uint8Array;
  signedApproval: Uint8Array;
  /** The backend's release-key signature over this gateway's enrollment (from registerGateway). */
  signedEnrollment: Uint8Array;
  encryptedChannelKey: Uint8Array;
  releasePublicKey: Uint8Array;
  region: string;
  channelIndex: number;
  channelName: string;
  locationCount: number;
}

export async function runGatewaySetup(p: {
  gates: EmergencyGates;
  socketFactory: LocalSocketFactory;
  crypto: LinkCrypto;
  address: string;
  port: number;
  code: GatewaySetupCode;
  admin: { publicKey: Uint8Array; signer: EmergencySigner };
  payload: GatewaySetupPayload;
}): Promise<void> {
  if (!p.gates.adminSetup)
    throw new EmergencyRadioUnavailable("admin gateway setup");
  const socket = await p.socketFactory(p.address, p.port);
  const channel = new LinkChannel(socket, () => undefined);
  try {
    const session = await channel.open(
      p.crypto,
      LINK_PURPOSE.setup,
      p.code.localLinkFingerprint,
    );
    const proof = await p.admin.signer.sign(
      clientProofMessage(session.transcript),
    );
    const x = p.payload;
    const reply = await channel.request({
      t: "setup",
      challenge: toHex(p.code.challenge),
      admin_public_key: toHex(p.admin.publicKey),
      proof: toHex(proof),
      epoch: x.epoch,
      admin_keys: x.adminKeys.map(toHex),
      signed_admin_key_bundle: toHex(x.signedAdminKeyBundle),
      signed_approval: toHex(x.signedApproval),
      signed_enrollment: toHex(x.signedEnrollment),
      encrypted_channel_key: toHex(x.encryptedChannelKey),
      release_public_key: toHex(x.releasePublicKey),
      region: x.region,
      channel_index: x.channelIndex,
      channel_name: x.channelName,
      location_count: x.locationCount,
    });
    if (reply.t !== "setup_ok")
      throw new Error(
        reply.t === "refused"
          ? `Gateway refused setup: ${String(reply.reason)}`
          : "Unexpected gateway reply",
      );
  } finally {
    channel.close();
  }
}
