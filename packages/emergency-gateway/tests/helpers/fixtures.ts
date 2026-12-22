/** Test fixtures for the gateway: admins, a release key, members and a fake radio. */
import { chmodSync, mkdtempSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { createCipheriv, createECDH, hkdfSync, randomBytes, randomUUID } from 'crypto';
import {
  LINK_PURPOSE,
  LinkMessageReader,
  adminKeyBundleMessage,
  clientProofMessage,
  encodeLeaseIntroduction,
  encodeMemberIntroduction,
  encodeStatus,
  envelopeInfo,
  frameLinkMessage,
  fromHex,
  gatewayApprovalMessage,
  gatewayEnrollmentMessage,
  keyId,
  startClientHandshake,
  toHex,
  type LinkMessage,
  type LinkPurpose,
  type LinkSession,
} from '@karmyq/shared/emergency';
import { EmergencyGateway, GatewayStateFolder, type GatewayGates, type GatewayRadio } from '../../src';
import { GatewayKey, nodeLinkCrypto as crypto } from '../../src/nodeCrypto';

export const NOW = 1_800_000_000;
export const OPEN: GatewayGates = { forwarding: true, adminSetup: true };
export const CHANNEL_KEY = new Uint8Array(randomBytes(32));

export function privateFolder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'karmyq-gw-'));
  chmodSync(dir, 0o700);
  return dir;
}

export function sealTo(recipient: Uint8Array, plaintext: Uint8Array, ctx: { communityId: string; epoch: number; holderId: string }): Uint8Array {
  const ecdh = createECDH('prime256v1');
  ecdh.generateKeys();
  const eph = ecdh.getPublicKey(undefined, 'compressed');
  const info = envelopeInfo(ctx);
  const key = hkdfSync('sha256', ecdh.computeSecret(Buffer.from(recipient)), eph, info, 32);
  const nonce = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', Buffer.from(key), nonce);
  c.setAAD(info);
  return new Uint8Array(Buffer.concat([Buffer.of(1), eph, nonce, c.update(plaintext), c.final(), c.getAuthTag()]));
}

export function community() {
  const communityId = randomUUID();
  const admins = [GatewayKey.generate(), GatewayKey.generate()];
  const release = GatewayKey.generate();
  return { communityId, admins, release, epoch: 1 };
}
export type Community = ReturnType<typeof community>;

export function openGateway(c: Community, gates: GatewayGates = OPEN, dir = privateFolder(), now = () => NOW) {
  return { dir, gateway: EmergencyGateway.open({ state: new GatewayStateFolder(dir), communityId: c.communityId, releaseKey: c.release.publicKey, gates, now }) };
}

/** A client end of the link, talking straight to the gateway's connection handler. */
export async function connect(gateway: EmergencyGateway, purpose: LinkPurpose, fingerprintHex: string) {
  const reader = new LinkMessageReader();
  const inbox: Uint8Array[] = [];
  let closed = false;
  const handler = gateway.connection(purpose, { write: (b) => { inbox.push(...reader.push(b)); }, close: () => { closed = true; } });
  const hs = startClientHandshake(crypto, purpose, fromHex(fingerprintHex));
  await handler.onData(frameLinkMessage(hs.hello));
  const session: LinkSession = hs.finish(inbox.shift()!);
  return {
    session,
    get closed() { return closed; },
    async send(m: LinkMessage): Promise<LinkMessage | undefined> {
      await handler.onData(frameLinkMessage(session.seal(m)));
      const r = inbox.shift();
      return r ? session.open(r) : undefined;
    },
    received(): LinkMessage[] { return inbox.splice(0).map((r) => session.open(r)); },
  };
}

/** A member link that has been shown the gateway's enrollment, as the phone does, so it may send hello. */
export async function memberLink(gateway: EmergencyGateway, fingerprintHex: string) {
  const link = await connect(gateway, LINK_PURPOSE.member, fingerprintHex);
  const reply = await link.send({ t: 'get_gateway_enrollment' });
  if (reply?.t !== 'gateway_enrollment') throw new Error(`enrollment failed: ${JSON.stringify(reply)}`);
  return link;
}

export function setupMessage(c: Community, code: Record<string, string>, session: LinkSession, over: Partial<Record<string, unknown>> = {}) {
  const admin = c.admins[0];
  const adminKeys = c.admins.map((a) => a.publicKey).sort((a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)));
  const fields = { communityId: c.communityId, gatewayDeviceId: code.gateway_device_id, epoch: c.epoch,
    signingPublicKey: fromHex(code.signing_public_key), encryptionPublicKey: fromHex(code.encryption_public_key), localLinkFingerprint: fromHex(code.local_link_fingerprint) };
  const bundleBytes = adminKeyBundleMessage({ communityId: c.communityId, epoch: c.epoch, adminKeys });
  const signedEnrollment = c.release.sign(gatewayEnrollmentMessage({ ...fields, adminKeyBundleDigest: crypto.sha256(bundleBytes), regionCode: 'US' }));
  return {
    t: 'setup',
    signed_enrollment: toHex(signedEnrollment),
    challenge: code.challenge,
    admin_public_key: toHex(admin.publicKey),
    proof: toHex(admin.sign(clientProofMessage(session.transcript))),
    epoch: c.epoch,
    admin_keys: adminKeys.map(toHex),
    signed_admin_key_bundle: toHex(c.admins[1].sign(adminKeyBundleMessage({ communityId: c.communityId, epoch: c.epoch, adminKeys }))),
    signed_approval: toHex(admin.sign(gatewayApprovalMessage(fields))),
    encrypted_channel_key: toHex(sealTo(fields.encryptionPublicKey, CHANNEL_KEY, { communityId: c.communityId, epoch: c.epoch, holderId: code.gateway_device_id })),
    release_public_key: toHex(c.release.publicKey),
    region: 'US',
    channel_index: 1,
    channel_name: 'karmyq-e1',
    location_count: 3,
    ...over,
  };
}

export async function provision(c: Community, gateway: EmergencyGateway) {
  const code = gateway.setupCode();
  const link = await connect(gateway, LINK_PURPOSE.setup, code.local_link_fingerprint);
  const reply = await link.send(setupMessage(c, code, link.session));
  if (reply?.t !== 'setup_ok') throw new Error(`setup failed: ${JSON.stringify(reply)}`);
  return code;
}

export async function member(c: Community, over: { epoch?: number; expiresAt?: number; leaseDevice?: string } = {}) {
  const key = GatewayKey.generate();
  const deviceId = randomUUID();
  const epoch = over.epoch ?? c.epoch;
  const expiresAt = over.expiresAt ?? NOW + 86_400;
  const intro = await encodeMemberIntroduction({ communityId: c.communityId, epoch, deviceId, memberSigningKey: key.publicKey, expiresAt,
    adminKeyId: keyId(crypto, c.admins[1].publicKey) }, c.admins[1]);
  const lease = await encodeLeaseIntroduction({ communityId: c.communityId, epoch, deviceId: over.leaseDevice ?? deviceId, expiresAt,
    releaseKeyId: keyId(crypto, c.release.publicKey) }, c.release);
  return {
    key, deviceId, intro, lease,
    hello(session: LinkSession, proofKey = key) {
      return { t: 'hello', member_introduction: toHex(intro), lease_introduction: toHex(lease), proof: toHex(proofKey.sign(clientProofMessage(session.transcript))) };
    },
    status(n = 1) {
      return encodeStatus({ communityId: c.communityId, epoch, messageId: randomUUID(), deviceId, status: 'safe', location: n % 4, createdAt: NOW }, key);
    },
  };
}

export function fakeRadio(state: { region: string; name: string; psk: Uint8Array; acceptsConfig?: boolean }) {
  const sent: Uint8Array[] = [];
  let frameHandler: ((ch: number, p: Uint8Array) => void) | null = null;
  let connHandler: ((c: boolean) => void) | null = null;
  const radio: GatewayRadio & { connected: boolean } = {
    connected: true,
    readConfig: async () => ({ region: state.region, channel: { enabled: true, name: state.name, psk: state.psk } }),
    configure: async (cfg) => { if (state.acceptsConfig) { state.region = cfg.region; state.name = cfg.channelName; state.psk = cfg.channelKey; } },
    send: async (_ch, payload) => { if (!radio.connected) throw new Error('radio gone'); sent.push(payload); },
    onFrame: (h) => { frameHandler = h; },
    onConnectionChange: (h) => { connHandler = h; },
  };
  return {
    radio, sent, state,
    hear: (ch: number, p: Uint8Array) => frameHandler?.(ch, p),
    setConnected: (c: boolean) => { radio.connected = c; connHandler?.(c); },
  };
}
export const goodRadio = () => fakeRadio({ region: 'US', name: 'karmyq-e1', psk: CHANNEL_KEY });
export const flush = () => new Promise((r) => setImmediate(r));
