/**
 * Direct Bluetooth transport to one explicitly selected Meshtastic radio (Sprint 158, plan Task 6).
 *
 * - No Bluetooth work before `canTransmit`: the adapter factory is not even called while the release
 *   gate is false or the backend-signed transmit lease is missing or expired.
 * - Before the first send, the radio's region, private channel and epoch key are read back and must
 *   match the community. A mismatch is configured from the member's own unwrapped channel key and
 *   read back again; a radio that still differs never sends.
 * - `send` resolves when the radio accepted the write. That is "handed to radio", never peer receipt;
 *   only a verified signed receipt frame (see exchange.ts) is.
 * - Frames larger than the Meshtastic payload limit never reach the radio.
 * - The channel key is never logged, shown or kept outside this object.
 */
import { MAX_RADIO_PAYLOAD, verifyRadioConfig } from "@/shared/src/emergency";
import { canTransmit, type EmergencyGates } from "../gates";
import type { RadioTransport } from "../exchange";
import type { BleAdapter, DiscoveredRadio } from "./adapter";
import {
  FROMNUM,
  FROMRADIO,
  MESHTASTIC_SERVICE,
  PRIVATE_APP_PORT,
  TORADIO,
  type FromRadioEvent,
  type MeshtasticCodec,
} from "./meshtastic";

export class EmergencyRadioUnavailable extends Error {
  constructor(reason: string) {
    super(`Emergency radio is not available: ${reason}`);
    this.name = "EmergencyRadioUnavailable";
  }
}

export interface TransmitContext {
  gates: EmergencyGates;
  lease: { expiresAt: number } | null;
  now: () => number;
}

export interface CommunityRadio {
  region: string;
  channelIndex: number;
  channelName: string;
  /** The member's unwrapped 32-byte epoch channel key. */
  channelKey: Uint8Array;
}

const MAX_DRAIN = 512;

function requireTransmit(ctx: TransmitContext): void {
  if (!canTransmit(ctx.gates, ctx.lease, ctx.now()))
    throw new EmergencyRadioUnavailable("transmit gate or lease");
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

/** Look for nearby Meshtastic radios. The person picks one; nothing connects automatically. */
export async function discoverRadios(
  ctx: TransmitContext,
  adapterFactory: () => BleAdapter,
  seconds = 5,
): Promise<DiscoveredRadio[]> {
  requireTransmit(ctx);
  const adapter = adapterFactory();
  if (!(await adapter.requestPermissions()))
    throw new EmergencyRadioUnavailable("Bluetooth permission declined");
  await adapter.start();
  return adapter.scan([MESHTASTIC_SERVICE], seconds);
}

export class BleRadioTransport implements RadioTransport {
  readonly kind = "ble" as const;
  private connected = false;
  private configured = false;
  /** Set by close(); a connect still running stops at its next step. */
  private closed = false;
  private nodeNum: number | null = null;
  private packetId = Math.floor(Math.random() * 0x7fffffff);
  private unsubscribe: (() => void) | null = null;
  private offDisconnect: (() => void) | null = null;

  private constructor(
    private readonly adapter: BleAdapter,
    private readonly codec: MeshtasticCodec,
    private readonly radioId: string,
    private readonly community: CommunityRadio,
    private readonly ctx: TransmitContext,
    private readonly onFrame: (frame: Uint8Array) => void,
  ) {}

  /** Connect to the selected radio and verify (or set) its configuration. */
  static async open(p: {
    ctx: TransmitContext;
    adapterFactory: () => BleAdapter;
    codec: MeshtasticCodec;
    radioId: string;
    community: CommunityRadio;
    onFrame: (frame: Uint8Array) => void;
  }): Promise<BleRadioTransport> {
    requireTransmit(p.ctx);
    const adapter = p.adapterFactory();
    if (!(await adapter.requestPermissions()))
      throw new EmergencyRadioUnavailable("Bluetooth permission declined");
    await adapter.start();
    const t = new BleRadioTransport(
      adapter,
      p.codec,
      p.radioId,
      p.community,
      p.ctx,
      p.onFrame,
    );
    await t.connect();
    return t;
  }

  get isConnected(): boolean {
    return this.connected && this.configured;
  }

  /** Re-establish the link after a disconnect; the configuration is checked again. */
  async reconnect(): Promise<void> {
    requireTransmit(this.ctx);
    if (this.closed) throw new EmergencyRadioUnavailable("connection closed");
    await this.connect();
  }

  /**
   * Close for good. A connect or reconnect still running stops at its next step and leaves the radio
   * disconnected, so a session closed by a community switch cannot come back (Codex narrow check).
   */
  async close(): Promise<void> {
    this.closed = true;
    this.unsubscribe?.();
    this.offDisconnect?.();
    this.unsubscribe = this.offDisconnect = null;
    this.connected = this.configured = false;
    await this.adapter.disconnect(this.radioId);
  }

  async send(frame: Uint8Array): Promise<void> {
    requireTransmit(this.ctx);
    if (frame.length === 0 || frame.length > MAX_RADIO_PAYLOAD)
      throw new EmergencyRadioUnavailable("frame size");
    if (!this.isConnected)
      throw new EmergencyRadioUnavailable("radio not connected");
    await this.write(
      this.codec.privatePacket(
        this.community.channelIndex,
        frame,
        this.nextId(),
      ),
    );
  }

  private nextId(): number {
    this.packetId = (this.packetId + 1) & 0x7fffffff || 1;
    return this.packetId;
  }

  /**
   * Every radio write goes through here, and nothing is written once the transport is closed: the
   * check runs with no wait between it and the adapter call (Codex third narrow check).
   */
  private async write(bytes: Uint8Array): Promise<void> {
    if (this.closed) throw new EmergencyRadioUnavailable("connection closed");
    await this.adapter.write(this.radioId, MESHTASTIC_SERVICE, TORADIO, bytes);
  }

  /** After each wait in a connect: stop, and leave the radio disconnected, if the transport was closed meanwhile. */
  private async stopIfClosed(): Promise<void> {
    if (!this.closed) return;
    this.connected = this.configured = false;
    await this.adapter.disconnect(this.radioId).catch(() => undefined);
    throw new EmergencyRadioUnavailable("connection closed");
  }

  private async connect(): Promise<void> {
    this.connected = this.configured = false;
    await this.adapter.connect(this.radioId);
    await this.stopIfClosed();
    if (!(await this.adapter.hasService(this.radioId, MESHTASTIC_SERVICE))) {
      await this.adapter.disconnect(this.radioId);
      throw new EmergencyRadioUnavailable("not a Meshtastic radio");
    }
    await this.stopIfClosed();
    this.offDisconnect?.();
    this.offDisconnect = this.adapter.onDisconnect(this.radioId, () => {
      this.connected = this.configured = false;
    });
    this.connected = true;
    try {
      await this.ensureConfigured();
      await this.stopIfClosed();
    } catch (err) {
      await this.adapter.disconnect(this.radioId).catch(() => undefined);
      this.connected = this.configured = false;
      throw err;
    }
    this.unsubscribe?.();
    const unsubscribe = await this.adapter.notify(
      this.radioId,
      MESHTASTIC_SERVICE,
      FROMNUM,
      () => {
        void this.drain();
      },
    );
    if (this.closed) {
      unsubscribe();
      await this.stopIfClosed();
    }
    this.unsubscribe = unsubscribe;
  }

  /** Read back region and channel; set them once from the community values if they differ. */
  private async ensureConfigured(): Promise<void> {
    let seen = await this.readConfig();
    await this.stopIfClosed();
    if (this.check(seen) !== null) {
      if (this.nodeNum === null)
        throw new EmergencyRadioUnavailable("radio did not identify itself");
      const {
        region,
        channelIndex: index,
        channelName: name,
        channelKey: psk,
      } = this.community;
      // Checked after every wait: a close while a write is out stops before the next radio operation
      // (Codex second narrow check).
      if (seen.region !== region) {
        await this.write(
          this.codec.setRegion(this.nodeNum, region, this.nextId()),
        );
        await this.stopIfClosed();
      }
      await this.write(
        this.codec.setChannel(
          this.nodeNum,
          { index, name, psk },
          this.nextId(),
        ),
      );
      await this.stopIfClosed();
      seen = await this.readConfig();
      await this.stopIfClosed();
      const reason = this.check(seen);
      if (reason !== null)
        throw new EmergencyRadioUnavailable(`radio configuration: ${reason}`);
    }
    this.configured = true;
  }

  private check(seen: {
    region: string;
    channel: { name: string; psk: Uint8Array; enabled: boolean } | null;
  }): string | null {
    if (!seen.channel || !seen.channel.enabled)
      return "community channel missing";
    const verdict = verifyRadioConfig({
      region: seen.region,
      expectedRegion: this.community.region,
      channelName: seen.channel.name,
      psk: seen.channel.psk,
    });
    if (!verdict.ok) return verdict.reason;
    if (seen.channel.name !== this.community.channelName)
      return "channel name differs";
    if (!sameBytes(seen.channel.psk, this.community.channelKey))
      return "channel key differs from this epoch";
    return null;
  }

  private async readConfig(): Promise<{
    region: string;
    channel: { name: string; psk: Uint8Array; enabled: boolean } | null;
  }> {
    const configId = this.nextId();
    await this.write(this.codec.wantConfig(configId));
    let region = "";
    let channel: { name: string; psk: Uint8Array; enabled: boolean } | null =
      null;
    for (let i = 0; i < MAX_DRAIN; i++) {
      const bytes = await this.adapter.read(
        this.radioId,
        MESHTASTIC_SERVICE,
        FROMRADIO,
      );
      if (bytes.length === 0) break;
      const e = this.codec.decode(bytes);
      if (e.kind === "my_info") this.nodeNum = e.nodeNum;
      else if (e.kind === "lora") region = e.region;
      else if (e.kind === "channel" && e.index === this.community.channelIndex)
        channel = { name: e.name, psk: e.psk, enabled: e.enabled };
      else if (e.kind === "config_complete" && e.id === configId)
        return { region, channel };
      else this.deliver(e);
    }
    throw new EmergencyRadioUnavailable(
      "radio did not finish sending its configuration",
    );
  }

  private draining = false;
  private async drain(): Promise<void> {
    if (this.draining) return;
    this.draining = true;
    try {
      for (let i = 0; i < MAX_DRAIN; i++) {
        const bytes = await this.adapter.read(
          this.radioId,
          MESHTASTIC_SERVICE,
          FROMRADIO,
        );
        if (bytes.length === 0) break;
        this.deliver(this.codec.decode(bytes));
      }
    } finally {
      this.draining = false;
    }
  }

  private deliver(e: FromRadioEvent): void {
    if (
      e.kind !== "packet" ||
      e.port !== PRIVATE_APP_PORT ||
      e.channel !== this.community.channelIndex
    )
      return;
    if (e.payload.length === 0 || e.payload.length > MAX_RADIO_PAYLOAD) return;
    this.onFrame(e.payload);
  }
}
