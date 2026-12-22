/**
 * The local one-radio gateway (Sprint 158, plan Task 7).
 *
 * Two listeners, each behind its own release gate (gates.ts, both false):
 * - setup: admin only. Proves the admin's key inside the pinned link, checks the one-time challenge
 *   from the setup QR, the signed admin-key bundle and the admin's approval, and opens this gateway's
 *   own channel-key envelope. No member messages, no radio.
 * - member: only once provisioned and with forwarding open. A member proves its admin-signed member
 *   introduction, backend-signed lease and member key inside the link; every frame it sends must be
 *   its own (or a receipt it signed), for this community and epoch, and is stored before it is
 *   acknowledged. Retries of the same frame are one packet; a crash between a send and its removal
 *   from the queue can send it again (at least once). It is never an internet relay.
 *
 * Accepted means "queued at the gateway". Only a verified receipt frame, checked on the phone, is
 * peer receipt.
 *
 * Sprint 159: before hello, a member link must ask once for the gateway's backend enrollment
 * (get_gateway_enrollment → gateway_enrollment), and a hello without it is refused, so the phone can check the gateway against its own
 * prepared community before it sends any member credential. The link has only proven the gateway at that
 * point, not the member, so the reply holds the public, backend-signed enrollment alone and opens nothing.
 */
import {
  EmergencyPeerDirectory,
  FRAME_TYPE,
  LINK_PURPOSE,
  LinkError,
  LinkMessageReader,
  MAX_PENDING_FRAMES,
  MAX_RADIO_PAYLOAD,
  adminKeyBundleMessage,
  answerClientHandshake,
  clientProofMessage,
  decodeFrame,
  equalBytes,
  frameLinkMessage,
  fromHex,
  gatewayApprovalMessage,
  gatewayEnrollmentMessage,
  gatewayPossessionMessage,
  linkFingerprint,
  toHex,
  verifyRadioConfig,
  type LinkMessage,
  type LinkPurpose,
  type LinkSession,
} from '@karmyq/shared/emergency';
import { randomUUID } from 'crypto';
import { GatewayKey, nodeLinkCrypto as crypto, openGatewayEnvelope } from './nodeCrypto';
import type { GatewayRadio } from './radio';
import type { GatewayStateFolder } from './state';

export interface GatewayGates {
  forwarding: boolean;
  adminSetup: boolean;
}

interface Identity {
  gatewayDeviceId: string;
  communityId: string;
  /** The backend release-signing public key the operator pinned at install. Setup must carry its signature. */
  releaseKey: Uint8Array;
  signing: GatewayKey;
  encryption: GatewayKey;
  link: GatewayKey;
}

export interface Provisioned {
  communityId: string;
  epoch: number;
  region: string;
  channelIndex: number;
  channelName: string;
  channelKeyHex: string;
  adminKeysHex: string[];
  releaseKeyHex: string;
  locationCount: number;
  /**
   * The backend's release-key signature over this gateway's enrollment, checked at setup and shown to
   * member phones before hello (Sprint 159). A Sprint 158 record has none: such a gateway must be set up
   * again before it serves members.
   */
  signedEnrollmentHex?: string;
}

const SET_UP_AGAIN = 'this gateway must be set up again: it has no saved backend approval';

/**
 * One queued frame with the authority it was admitted under: the key epoch and the moment the
 * member's credential or lease ran out. A frame is sent only while both still hold.
 */
interface QueuedFrame {
  id: string;
  frameHex: string;
  epoch: number;
  expiresAt: number;
}

interface QueueState {
  pending: QueuedFrame[];
  /** Frames already handed to the radio, so a late retry is not sent twice. */
  sent: Array<{ id: string; at: number }>;
}

/** A connection from the listener: bytes in, bytes out. */
export interface LinkConnection {
  write(bytes: Uint8Array): void;
  close(): void;
}

const SENT_MEMORY_SECONDS = 86_400;
/** After a failed send or write, the queue is tried again this much later, not at once. */
export const PUMP_RETRY_MS = 30_000;
const MAX_SENT_MEMORY = 1024;
const MAX_MEMBER_SESSIONS = 16;

export class GatewayRefused extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GatewayRefused';
  }
}

function compareBytes(a: Uint8Array, b: Uint8Array): number {
  for (let i = 0; i < Math.min(a.length, b.length); i += 1) if (a[i] !== b[i]) return a[i] - b[i];
  return a.length - b.length;
}

const hex = (v: unknown, name: string, length?: number): Uint8Array => {
  if (typeof v !== 'string') throw new GatewayRefused(`${name} missing`);
  const bytes = fromHex(v);
  if (length !== undefined && bytes.length !== length) throw new GatewayRefused(`${name} must be ${length} bytes`);
  return bytes;
};

export class EmergencyGateway {
  private challenge: Uint8Array | null = null;
  private provisioned: Provisioned | null;
  private queue: QueueState;
  private radio: GatewayRadio | null = null;
  private radioReady = false;
  private pumping = false;
  /** Counts provisionings, so a send that finishes after a re-provisioning stops the old drain. */
  private generation = 0;
  /** Bumped by every radio check request, re-provisioning and connection change; a check made under an older value is stale. */
  private checkToken = 0;
  private checkWanted = false;
  private checking: Promise<void> | null = null;
  /** Counts setups that were saved; a member link must say hello under the one whose enrollment it saw. */
  private savedSetups = 0;
  /** A drain was asked for while one was running (new frame, re-provisioning, reconnect). */
  private pumpRequested = false;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly members = new Set<MemberSession>();

  private constructor(
    private readonly state: GatewayStateFolder,
    private readonly identity: Identity,
    private readonly gates: GatewayGates,
    private readonly now: () => number,
  ) {
    this.provisioned = state.read<Provisioned>('provisioned.json');
    this.queue = state.read<QueueState>('queue.json') ?? { pending: [], sent: [] };
  }

  /** Load or create this gateway's identity for one community. */
  static open(p: { state: GatewayStateFolder; communityId: string; releaseKey: Uint8Array; gates: GatewayGates; now?: () => number }): EmergencyGateway {
    type Stored = { gatewayDeviceId: string; communityId: string; releaseKeyHex: string; signing: string; encryption: string; link: string };
    if (p.releaseKey.length !== 33) throw new GatewayRefused('the pinned release key must be a 33-byte P-256 public key');
    let stored = p.state.read<Stored>('identity.json');
    if (stored && stored.communityId !== p.communityId.toLowerCase()) throw new GatewayRefused('this gateway belongs to another community');
    if (stored && stored.releaseKeyHex !== toHex(p.releaseKey)) throw new GatewayRefused('the pinned release key differs from this gateway\'s');
    if (!stored) {
      stored = { gatewayDeviceId: randomUUID(), communityId: p.communityId.toLowerCase(), releaseKeyHex: toHex(p.releaseKey),
        signing: GatewayKey.generate().toPem(), encryption: GatewayKey.generate().toPem(), link: GatewayKey.generate().toPem() };
      p.state.write('identity.json', stored);
    }
    const identity: Identity = { gatewayDeviceId: stored.gatewayDeviceId, communityId: stored.communityId, releaseKey: fromHex(stored.releaseKeyHex),
      signing: GatewayKey.fromPem(stored.signing), encryption: GatewayKey.fromPem(stored.encryption), link: GatewayKey.fromPem(stored.link) };
    return new EmergencyGateway(p.state, identity, p.gates, p.now ?? (() => Math.floor(Date.now() / 1000)));
  }

  get gatewayDeviceId(): string { return this.identity.gatewayDeviceId; }
  get isProvisioned(): boolean { return this.provisioned !== null; }
  /** Provisioned with the backend enrollment saved (Sprint 159). A Sprint 158 record must be set up again first. */
  get servesMembers(): boolean { return Boolean(this.provisioned?.signedEnrollmentHex); }
  get pendingCount(): number { return this.queue.pending.length; }

  private get fingerprint(): Uint8Array { return linkFingerprint(crypto, this.identity.link.publicKey); }

  /**
   * The setup QR an admin scans: keys, link fingerprint, a fresh one-time challenge and the possession
   * proof the backend checks (POST /communities/:id/emergency/gateways). Setup gate only.
   */
  setupCode(): Record<string, string> {
    if (!this.gates.adminSetup) throw new GatewayRefused('admin setup is not available');
    this.challenge = crypto.randomBytes(16);
    const { communityId, gatewayDeviceId, signing, encryption } = this.identity;
    const proof = signing.sign(gatewayPossessionMessage({ communityId, gatewayDeviceId, signingPublicKey: signing.publicKey,
      encryptionPublicKey: encryption.publicKey, localLinkFingerprint: this.fingerprint, challenge: this.challenge }));
    return { kind: 'karmyq-emergency-gateway-setup', v: '1', community_id: communityId, gateway_device_id: gatewayDeviceId,
      signing_public_key: toHex(signing.publicKey), encryption_public_key: toHex(encryption.publicKey),
      local_link_fingerprint: toHex(this.fingerprint), challenge: toHex(this.challenge), possession_signature: toHex(proof) };
  }

  /** The member pairing QR: no challenge and no key material beyond the link fingerprint. */
  memberPairingCode(address: string, port: number): Record<string, string> {
    if (!this.provisioned) throw new GatewayRefused('gateway not provisioned');
    this.requireEnrollment();
    return { kind: 'karmyq-emergency-gateway-member', v: '1', address, port: String(port), gateway_device_id: this.identity.gatewayDeviceId,
      epoch: String(this.provisioned.epoch), local_link_fingerprint: toHex(this.fingerprint) };
  }

  /** Accept one connection on a listener. Returns the byte handler for the socket. */
  connection(purpose: LinkPurpose, conn: LinkConnection): { onData(chunk: Uint8Array): Promise<void>; onClose(): void } {
    if (purpose === LINK_PURPOSE.setup && !this.gates.adminSetup) throw new GatewayRefused('admin setup is not available');
    if (purpose === LINK_PURPOSE.member && !this.memberServiceOpen()) throw new GatewayRefused('member service is not available');
    const reader = new LinkMessageReader();
    let session: LinkSession | null = null;
    let member: MemberSession | null = null;
    /** The provisioning generation whose enrollment this link was shown; hello must come under the same one. */
    let shownGeneration: number | null = null;
    let chain = Promise.resolve();
    const fail = () => { if (member) this.members.delete(member); conn.close(); };
    const send = (m: LinkMessage) => { if (session) conn.write(frameLinkMessage(session.seal(m))); };
    const handle = async (bytes: Uint8Array) => {
      if (!session) {
        const answered = await answerClientHandshake(crypto, { publicKey: this.identity.link.publicKey, signer: this.identity.link }, bytes, [purpose]);
        session = answered.session;
        conn.write(frameLinkMessage(answered.reply));
        return;
      }
      const message = session.open(bytes);
      if (purpose === LINK_PURPOSE.setup) {
        send(this.setup(session, message));
        conn.close();
        return;
      }
      if (!member && shownGeneration === null && message.t === 'get_gateway_enrollment') {
        send(this.enrollment());
        shownGeneration = this.savedSetups;
        return;
      }
      if (!member) {
        // Hello comes only after this link was shown the current enrollment: there is no hello-first route.
        // A record with no saved enrollment still says to set it up again; a re-provisioning between the
        // enrollment the phone checked and its hello makes that check stale.
        this.requireEnrollment();
        if (shownGeneration === null) throw new GatewayRefused('expected get_gateway_enrollment before hello');
        if (shownGeneration !== this.savedSetups) throw new GatewayRefused('gateway was set up again; connect again');
        member = this.memberHello(session, message, send);
        this.members.add(member);
        send({ t: 'welcome', gateway_device_id: this.identity.gatewayDeviceId, epoch: this.provisioned!.epoch });
        return;
      }
      send(this.memberFrame(member, message));
    };
    return {
      onData: (chunk) => {
        chain = chain.then(async () => {
          try {
            for (const m of reader.push(chunk)) await handle(m);
          } catch (error) {
            if (error instanceof GatewayRefused && session) send({ t: 'refused', reason: error.message });
            if (!(error instanceof GatewayRefused) && !(error instanceof LinkError)) throw error;
            fail();
          }
        });
        return chain;
      },
      onClose: () => { if (member) this.members.delete(member); },
    };
  }

  private memberServiceOpen(): boolean {
    return this.gates.forwarding && this.provisioned !== null;
  }

  /** The saved backend enrollment signature; a Sprint 158 record has none and must be set up again. */
  private requireEnrollment(): string {
    const signed = this.provisioned?.signedEnrollmentHex;
    if (!signed) throw new GatewayRefused(SET_UP_AGAIN);
    return signed;
  }

  /** Member links stay open to a gateway without a saved enrollment so it can say why; the radio does not. */
  private forwardingOpen(): boolean {
    return this.memberServiceOpen() && this.servesMembers;
  }

  private setup(session: LinkSession, m: LinkMessage): LinkMessage {
    if (m.t !== 'setup') throw new GatewayRefused('expected setup');
    const challenge = hex(m.challenge, 'challenge', 16);
    const pending = this.challenge;
    this.challenge = null;
    if (!pending || !equalBytes(pending, challenge)) throw new GatewayRefused('setup code expired; show a new one');
    const adminKey = hex(m.admin_public_key, 'admin_public_key', 33);
    if (!crypto.verify(adminKey, clientProofMessage(session.transcript), hex(m.proof, 'proof', 64))) throw new GatewayRefused('admin proof does not verify');
    const epoch = Number(m.epoch);
    if (!Number.isInteger(epoch) || epoch < 1) throw new GatewayRefused('epoch');
    if (this.provisioned && epoch < this.provisioned.epoch) throw new GatewayRefused('older epoch than this gateway holds');
    if (!Array.isArray(m.admin_keys) || m.admin_keys.length < 2 || m.admin_keys.length > 16) throw new GatewayRefused('admin key bundle');
    // Same order as the server's bundle (ORDER BY signing_public_key): bytes, then length.
    const adminKeys = m.admin_keys.map((k, i) => hex(k, `admin_keys[${i}]`, 33)).sort(compareBytes);
    if (!adminKeys.some((k) => equalBytes(k, adminKey))) throw new GatewayRefused('admin key is not in the bundle');
    const { communityId, gatewayDeviceId, signing, encryption } = this.identity;
    const bundle = adminKeyBundleMessage({ communityId, epoch, adminKeys });
    const bundleSignature = hex(m.signed_admin_key_bundle, 'signed_admin_key_bundle', 64);
    if (!adminKeys.some((k) => crypto.verify(k, bundle, bundleSignature))) throw new GatewayRefused('admin key bundle signature does not verify');
    const approval = gatewayApprovalMessage({ communityId, gatewayDeviceId, epoch, signingPublicKey: signing.publicKey,
      encryptionPublicKey: encryption.publicKey, localLinkFingerprint: this.fingerprint });
    if (!crypto.verify(adminKey, approval, hex(m.signed_approval, 'signed_approval', 64))) throw new GatewayRefused('gateway approval does not verify');
    // Anchor everything the admin brought to the backend: its release-key signature over this gateway, this epoch's
    // exact admin-key bundle and the community region. A client with its own keys cannot produce it.
    const region = typeof m.region === 'string' ? m.region : '';
    if (!equalBytes(hex(m.release_public_key, 'release_public_key', 33), this.identity.releaseKey)) throw new GatewayRefused('release key differs from the one pinned on this gateway');
    let enrollment: Uint8Array;
    try {
      enrollment = gatewayEnrollmentMessage({ communityId, gatewayDeviceId, epoch, signingPublicKey: signing.publicKey, encryptionPublicKey: encryption.publicKey,
        localLinkFingerprint: this.fingerprint, adminKeyBundleDigest: crypto.sha256(bundle), regionCode: region });
    } catch {
      throw new GatewayRefused('region');
    }
    const signedEnrollment = hex(m.signed_enrollment, 'signed_enrollment', 64);
    if (!crypto.verify(this.identity.releaseKey, enrollment, signedEnrollment)) throw new GatewayRefused('backend enrollment does not verify');
    let channelKey: Uint8Array;
    try {
      channelKey = openGatewayEnvelope(hex(m.encrypted_channel_key, 'encrypted_channel_key'), encryption, { communityId, epoch, holderId: gatewayDeviceId });
    } catch {
      throw new GatewayRefused('channel key envelope does not open for this gateway');
    }
    const channelName = typeof m.channel_name === 'string' ? m.channel_name : '';
    const channelIndex = Number(m.channel_index);
    if (!Number.isInteger(channelIndex) || channelIndex < 1 || channelIndex > 7) throw new GatewayRefused('channel index');
    const verdict = verifyRadioConfig({ region, expectedRegion: region, channelName, psk: channelKey });
    if (!verdict.ok) throw new GatewayRefused(verdict.reason);
    const locationCount = Number(m.location_count ?? 0);
    if (!Number.isInteger(locationCount) || locationCount < 0 || locationCount > 255) throw new GatewayRefused('location count');
    const provisioned: Provisioned = { communityId, epoch, region, channelIndex, channelName, channelKeyHex: toHex(channelKey),
      adminKeysHex: adminKeys.map(toHex), releaseKeyHex: toHex(this.identity.releaseKey), locationCount, signedEnrollmentHex: toHex(signedEnrollment) };
    // Stop forwarding under the old provisioning before anything else, so no later failure can leave
    // the old radio readback standing for the new channel and key.
    this.radioReady = false;
    this.generation += 1;
    this.checkToken += 1;
    for (const s of this.members) s.close();
    this.members.clear();
    this.state.write('provisioned.json', provisioned);
    this.provisioned = provisioned;
    this.savedSetups += 1;
    // Frames queued for an older epoch can never be received on the new channel: drop them. If that
    // write fails, the drain drops them again before every send, so setup still goes on.
    try { this.dropUnsendable(); } catch { /* retried by the drain */ }
    // A radio already attached is checked against the new channel and key, then forwarding resumes.
    if (this.radio) void this.checkRadio().then(() => this.pump()).catch(() => undefined);
    return { t: 'setup_ok', gateway_device_id: gatewayDeviceId, epoch };
  }

  /** The public enrollment a member phone checks before hello: no member, channel or admin data. */
  private enrollment(): LinkMessage {
    const p = this.provisioned!;
    const signedEnrollment = this.requireEnrollment();
    return { t: 'gateway_enrollment', community_id: p.communityId, gateway_device_id: this.identity.gatewayDeviceId, epoch: p.epoch,
      region: p.region, signing_public_key: toHex(this.identity.signing.publicKey), encryption_public_key: toHex(this.identity.encryption.publicKey),
      signed_enrollment: signedEnrollment };
  }

  private directory(): EmergencyPeerDirectory {
    const p = this.provisioned!;
    return new EmergencyPeerDirectory({ crypto, communityId: p.communityId, epoch: p.epoch, selfDeviceId: this.identity.gatewayDeviceId,
      adminKeys: p.adminKeysHex.map(fromHex), releaseKey: fromHex(p.releaseKeyHex), locationCount: p.locationCount, now: this.now });
  }

  private memberHello(session: LinkSession, m: LinkMessage, send: (m: LinkMessage) => void): MemberSession {
    if (m.t !== 'hello') throw new GatewayRefused('expected hello');
    this.requireEnrollment();
    if (this.members.size >= MAX_MEMBER_SESSIONS) throw new GatewayRefused('gateway is full');
    const intro = hex(m.member_introduction, 'member_introduction');
    const lease = hex(m.lease_introduction, 'lease_introduction');
    const directory = this.directory();
    const a = directory.receive(intro);
    const b = directory.receive(lease);
    if (a.state !== 'accepted' || a.frameType !== 'member_introduction') throw new GatewayRefused('member introduction does not verify');
    if (b.state !== 'accepted' || b.frameType !== 'lease_introduction') throw new GatewayRefused('transmit lease does not verify');
    if (a.deviceId !== b.deviceId) throw new GatewayRefused('lease is for another device');
    const decodedIntro = decodeFrame(intro);
    const decodedLease = decodeFrame(lease);
    if (!decodedIntro.ok || decodedIntro.frame.type !== FRAME_TYPE.memberIntroduction || !decodedLease.ok || decodedLease.frame.type !== FRAME_TYPE.leaseIntroduction) {
      throw new GatewayRefused('introductions malformed');
    }
    const memberKey = decodedIntro.frame.memberSigningKey;
    if (!crypto.verify(memberKey, clientProofMessage(session.transcript), hex(m.proof, 'proof', 64))) throw new GatewayRefused('member proof does not verify');
    return new MemberSession(a.deviceId, memberKey, Math.min(decodedIntro.frame.expiresAt, decodedLease.frame.expiresAt), send);
  }

  private memberFrame(member: MemberSession, m: LinkMessage): LinkMessage {
    if (m.t !== 'frame') throw new GatewayRefused('expected frame');
    if (!this.memberServiceOpen()) throw new GatewayRefused('member service is not available');
    if (member.expiresAt <= this.now()) throw new GatewayRefused('credential or lease expired');
    const frame = hex(m.frame, 'frame');
    if (frame.length > MAX_RADIO_PAYLOAD) throw new GatewayRefused('frame too large');
    const decoded = decodeFrame(frame);
    if (!decoded.ok) throw new GatewayRefused('frame malformed');
    const f = decoded.frame;
    const p = this.provisioned!;
    if (f.communityId !== p.communityId || f.epoch !== p.epoch) throw new GatewayRefused('wrong community or epoch');
    if (f.type === FRAME_TYPE.status) {
      if (f.deviceId !== member.deviceId || !crypto.verify(member.key, f.signedBytes, f.signature)) throw new GatewayRefused('status is not this member\'s');
    } else if (f.type === FRAME_TYPE.receipt) {
      if (f.receiverDeviceId !== member.deviceId || !crypto.verify(member.key, f.signedBytes, f.signature)) throw new GatewayRefused('receipt is not this member\'s');
    } else {
      const r = this.directory().receive(frame);
      if (r.state !== 'accepted' || r.deviceId !== member.deviceId) throw new GatewayRefused('introduction is not this member\'s');
    }
    const id = toHex(crypto.sha256(frame).slice(0, 16));
    if (this.queue.pending.some((q) => q.id === id) || this.queue.sent.some((s) => s.id === id)) return { t: 'accepted', id };
    if (this.queue.pending.length >= MAX_PENDING_FRAMES) throw new GatewayRefused('gateway queue is full');
    const entry: QueuedFrame = { id, frameHex: toHex(frame), epoch: p.epoch, expiresAt: member.expiresAt };
    const next: QueueState = { pending: [...this.queue.pending, entry], sent: this.queue.sent };
    this.state.write('queue.json', next);
    this.queue = next;
    void this.pump();
    return { t: 'accepted', id };
  }

  /**
   * Take the one radio. Its region, private channel and epoch key are read back and must match; a
   * mismatch is configured once and read back again. Forwarding gate and provisioning required.
   */
  async attachRadio(radio: GatewayRadio): Promise<void> {
    if (!this.memberServiceOpen()) throw new GatewayRefused('forwarding is not available');
    this.requireEnrollment();
    if (this.radio) throw new GatewayRefused('a radio is already attached');
    this.radio = radio;
    radio.onFrame((channel, payload) => this.fromRadio(channel, payload));
    radio.onConnectionChange((connected) => {
      // Any change makes a readback in flight stale; a reconnected radio is read back again.
      this.radioReady = false;
      this.checkToken += 1;
      if (connected) void this.checkRadio().then(() => this.pump()).catch(() => undefined);
    });
    await this.checkRadio();
    await this.pump();
  }

  private mismatch(seen: Awaited<ReturnType<GatewayRadio['readConfig']>>): string | null {
    const p = this.provisioned!;
    if (!seen.channel?.enabled) return 'community channel missing';
    const v = verifyRadioConfig({ region: seen.region, expectedRegion: p.region, channelName: seen.channel.name, psk: seen.channel.psk });
    if (!v.ok) return v.reason;
    if (seen.channel.name !== p.channelName) return 'channel name differs';
    if (!equalBytes(seen.channel.psk, fromHex(p.channelKeyHex))) return 'channel key differs from this epoch';
    return null;
  }

  /**
   * Read the radio back for the current provisioning, one check at a time (Codex narrow check). A
   * request while a check runs marks it stale: the running check stops before it configures or marks
   * the radio ready, and one more check runs for the newest provisioning. The returned promise settles
   * when no check is wanted any more, and rejects only for the newest check's own refusal.
   */
  private checkRadio(): Promise<void> {
    this.radioReady = false;
    this.checkToken += 1;
    this.checkWanted = true;
    if (!this.checking) this.checking = this.runRadioChecks().finally(() => { this.checking = null; });
    return this.checking;
  }

  private async runRadioChecks(): Promise<void> {
    while (this.checkWanted) {
      this.checkWanted = false;
      try {
        await this.checkRadioOnce(this.checkToken);
      } catch (error) {
        if (!this.checkWanted) throw error;
        // A newer request came in while this check failed; that check decides.
      }
    }
  }

  private async checkRadioOnce(token: number): Promise<void> {
    const radio = this.radio;
    const p = this.provisioned;
    if (!radio || !p) return;
    const stale = () => token !== this.checkToken;
    const seen = await radio.readConfig(p.channelIndex);
    if (stale()) return;
    if (this.mismatch(seen) !== null) {
      await radio.configure({ region: p.region, channelIndex: p.channelIndex, channelName: p.channelName, channelKey: fromHex(p.channelKeyHex) });
      if (stale()) return;
      const after = await radio.readConfig(p.channelIndex);
      if (stale()) return;
      const reason = this.mismatch(after);
      if (reason !== null) throw new GatewayRefused(`radio configuration: ${reason}`);
    }
    // A readback counts only for the provisioning and connection it was made for.
    if (!stale()) this.radioReady = true;
  }

  /**
   * Drop queued frames that may no longer be sent: another epoch, an expired credential or lease,
   * or an entry without that record (written by an older build). Writes only when something changed.
   */
  private dropUnsendable(): void {
    const epoch = this.provisioned?.epoch;
    const now = this.now();
    const keep = this.queue.pending.filter((f) => typeof f.expiresAt === 'number' && f.expiresAt > now && f.epoch === epoch);
    if (keep.length === this.queue.pending.length) return;
    const next = { pending: keep, sent: this.queue.sent };
    this.state.write('queue.json', next);
    this.queue = next;
  }

  /**
   * Send queued frames in order. Each is removed only after the radio accepted it, and only that
   * frame: frames accepted while a send was in flight stay queued. A crash or a failed write between
   * the send and the removal sends that frame again (at least once, not exactly once); receivers
   * ignore a frame they already hold.
   */
  private async pump(): Promise<void> {
    if (this.pumping) { this.pumpRequested = true; return; }
    if (!this.radio || !this.radioReady || !this.forwardingOpen()) return;
    this.pumping = true;
    this.pumpRequested = false;
    let failed = false;
    try {
      while (this.radio.connected && this.radioReady) {
        this.dropUnsendable();
        const head = this.queue.pending[0];
        if (!head) break;
        const generation = this.generation;
        await this.radio.send(this.provisioned!.channelIndex, fromHex(head.frameHex));
        const now = this.now();
        const sent = [...this.queue.sent.filter((s) => now - s.at < SENT_MEMORY_SECONDS), { id: head.id, at: now }].slice(-MAX_SENT_MEMORY);
        const next = { pending: this.queue.pending.filter((f) => f.id !== head.id), sent };
        this.state.write('queue.json', next);
        this.queue = next;
        if (generation !== this.generation) break;
      }
    } catch {
      // A failed send or queue write: the frame stays queued. It goes again on reconnect, on the next
      // accepted frame, or after PUMP_RETRY_MS; never in a tight loop.
      failed = true;
    } finally {
      this.pumping = false;
    }
    if (failed) this.scheduleRetry();
    // A drain asked for while this one held the radio (a re-provisioning, a new frame) runs now.
    else if (this.pumpRequested) void this.pump();
  }

  private scheduleRetry(): void {
    if (this.retryTimer) return;
    this.retryTimer = setTimeout(() => { this.retryTimer = null; void this.pump(); }, PUMP_RETRY_MS);
    (this.retryTimer as { unref?: () => void }).unref?.();
  }

  private fromRadio(channel: number, payload: Uint8Array): void {
    if (!this.provisioned || channel !== this.provisioned.channelIndex || payload.length === 0 || payload.length > MAX_RADIO_PAYLOAD) return;
    for (const s of this.members) s.deliver(payload);
  }
}

class MemberSession {
  private closed = false;
  constructor(
    readonly deviceId: string,
    readonly key: Uint8Array,
    readonly expiresAt: number,
    private readonly send: (m: LinkMessage) => void,
  ) {}
  deliver(frame: Uint8Array): void { if (!this.closed) this.send({ t: 'frame', frame: toHex(frame) }); }
  close(): void { this.closed = true; }
}
