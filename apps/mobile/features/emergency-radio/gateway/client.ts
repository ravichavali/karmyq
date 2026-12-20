/**
 * The phone's side of the local gateway (Sprint 158, plan Task 7).
 *
 * - Member transport: opens only with the transmit gate and a current lease, and only for a pairing
 *   whose epoch matches this device's credential. `send` resolves when the gateway stored the frame:
 *   that is "handed to radio", never peer receipt. No fallback to Bluetooth or HTTP.
 * - Admin setup: only with the admin-setup gate. The gateway's link key must match the scanned code.
 */
import {
  LINK_PURPOSE,
  LinkMessageReader,
  MAX_RADIO_PAYLOAD,
  clientProofMessage,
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
    onFrame: (frame: Uint8Array) => void;
    onDisconnect?: () => void;
  }): Promise<GatewayRadioTransport> {
    if (!canTransmit(p.ctx.gates, p.ctx.lease, p.ctx.now()))
      throw new EmergencyRadioUnavailable("transmit gate or lease");
    if (p.pairing.epoch !== p.identity.epoch)
      throw new EmergencyRadioUnavailable(
        "gateway is on another key epoch; pair again",
      );
    const socket = await p.socketFactory(p.pairing.address, p.pairing.port);
    const channel = new LinkChannel(socket, () => p.onDisconnect?.());
    try {
      const session = await channel.open(
        p.crypto,
        LINK_PURPOSE.member,
        p.pairing.localLinkFingerprint,
      );
      const proof = await p.identity.signer.sign(
        clientProofMessage(session.transcript),
      );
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
    } catch (error) {
      channel.close();
      throw error;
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
