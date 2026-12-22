/**
 * Shared fixtures for the phone's gateway client tests (Sprint 158 Task 7, extracted in Sprint 159 Task 2):
 * software device keys, an in-memory socket wired to the real gateway package, a community with two admins
 * and a release key, admin setup through community-service's own handler, and a member identity.
 */
import {
  createPublicKey,
  diffieHellman,
  generateKeyPairSync,
  randomBytes,
  randomUUID,
  sign as nodeSign,
  ECDH,
  type KeyObject,
} from "crypto";
import { chmodSync, mkdtempSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import {
  LINK_PURPOSE,
  adminKeyBundleMessage,
  encodeLeaseIntroduction,
  encodeMemberIntroduction,
  keyId,
  type LinkPurpose,
} from "@/shared/src/emergency";
import type { DeviceKeyStore } from "@/modules/karmyq-device-keys";
import {
  aliases,
  approvalFor,
  b64,
  compareBytes,
  registerAdminDevice,
  submitConsent,
} from "@/features/emergency-radio/provisioning/flows";
import { setUpGateway as adminSetUpGateway } from "@/features/emergency-radio/gateway/adminSetup";
import { nobleLinkCrypto } from "@/features/emergency-radio/gateway/linkCrypto";
import { parsePairingCode } from "@/features/emergency-radio/gateway/pairing";
import type { LocalSocketFactory } from "@/features/emergency-radio/gateway/socket";
import type { EmergencyKeyValue } from "@/features/emergency-radio/storage";
import { nobleEmergencyCrypto } from "@/features/emergency-radio/crypto";
import {
  EmergencyGateway,
  GatewayStateFolder,
} from "../../../../packages/emergency-gateway/src";
import * as server from "../../../../services/community-service/src/services/emergencyPolicy";

export const NOW = Math.floor(Date.now() / 1000);
export const OPEN = { transmit: true, adminSetup: true };
export const GW_OPEN = { forwarding: true, adminSetup: true };
export const random = (n: number) => new Uint8Array(randomBytes(n));
export const crypto = nobleLinkCrypto(random);

export function softwareKeys(): DeviceKeyStore {
  const store = new Map<
    string,
    { privateKey: KeyObject; publicKey: Uint8Array }
  >();
  const compress = (k: KeyObject) => {
    const jwk = k.export({ format: "jwk" });
    const x = Buffer.from(jwk.x as string, "base64url");
    const y = Buffer.from(jwk.y as string, "base64url");
    const out = new Uint8Array(33);
    out[0] = (y[31] & 1) === 1 ? 3 : 2;
    out.set(x, 1);
    return out;
  };
  const peer = (c: Uint8Array) => {
    const raw = ECDH.convertKey(
      Buffer.from(c),
      "prime256v1",
      undefined,
      undefined,
      "uncompressed",
    ) as Buffer;
    return createPublicKey({
      key: {
        kty: "EC",
        crv: "P-256",
        x: raw.subarray(1, 33).toString("base64url"),
        y: raw.subarray(33).toString("base64url"),
      },
      format: "jwk",
    });
  };
  return {
    isSupported: () => true,
    generate: async (alias) => {
      const { privateKey, publicKey } = generateKeyPairSync("ec", {
        namedCurve: "P-256",
      });
      store.set(alias, { privateKey, publicKey: compress(publicKey) });
      return compress(publicKey);
    },
    publicKey: async (alias) => store.get(alias)?.publicKey ?? null,
    sign: async (alias, m) =>
      new Uint8Array(
        nodeSign("sha256", m, {
          key: store.get(alias)!.privateKey,
          dsaEncoding: "ieee-p1363",
        }),
      ),
    agree: async (alias, p) =>
      new Uint8Array(
        diffieHellman({
          privateKey: store.get(alias)!.privateKey,
          publicKey: peer(p),
        }),
      ),
    delete: async (alias) => {
      store.delete(alias);
    },
  };
}

/** A local socket wired straight to the gateway's connection handler for one purpose. */
export function wire(
  gateway: EmergencyGateway,
  purpose: LinkPurpose,
): LocalSocketFactory & { calls: number } {
  const f = (async () => {
    f.calls += 1;
    let data: ((c: Uint8Array) => void) | null = null;
    let closed: (() => void) | null = null;
    const h = gateway.connection(purpose, {
      write: (b) => setImmediate(() => data?.(b)),
      close: () => setImmediate(() => closed?.()),
    });
    return {
      write: (b: Uint8Array) => {
        void h.onData(b);
      },
      onData: (cb: (c: Uint8Array) => void) => {
        data = cb;
      },
      onClose: (cb: () => void) => {
        closed = cb;
      },
      close: () => h.onClose(),
    };
  }) as unknown as LocalSocketFactory & { calls: number };
  f.calls = 0;
  return f;
}

export function folder() {
  const dir = mkdtempSync(join(tmpdir(), "karmyq-gw-mobile-"));
  chmodSync(dir, 0o700);
  return dir;
}

export function memoryKv(): EmergencyKeyValue {
  const data = new Map<string, string>();
  return {
    getItem: async (k) => data.get(k) ?? null,
    setItem: async (k, v) => {
      data.set(k, v);
    },
    deleteItem: async (k) => {
      data.delete(k);
    },
  };
}

export async function community() {
  const communityId = randomUUID();
  const admins = [softwareKeys(), softwareKeys()];
  const adminIds = [randomUUID(), randomUUID()];
  const adminKeys: Uint8Array[] = [];
  for (let i = 0; i < 2; i++) {
    await registerAdminDevice(
      { get: async () => null, post: async () => ({}), put: async () => ({}) },
      admins[i],
      { communityId, userId: adminIds[i], deviceId: randomUUID(), now: NOW },
    );
    adminKeys.push((await admins[i].publicKey(aliases(communityId, 0).admin))!);
  }
  adminKeys.sort(compareBytes);
  const releasePair = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const releaseStore = softwareKeys();
  const releasePub = await releaseStore.generate("release", "sign");
  return {
    communityId,
    admins,
    adminIds,
    adminKeys,
    releaseStore,
    releasePub,
    epoch: 1,
    channelKey: random(32),
    _unused: releasePair,
  };
}
export type Community = Awaited<ReturnType<typeof community>>;

/** The admin phone's own enrollment reply (GET enrollment/me): admin 0 consented and admin 1 approved it. */
export async function adminEnrollment(
  c: Community,
  bundle: Uint8Array,
  bundleSignature: Uint8Array,
) {
  const deviceId = randomUUID();
  let consent: any = null;
  await submitConsent(
    {
      get: async () => null,
      post: async (_p, body) => {
        consent = body;
        return {};
      },
      put: async () => ({}),
    },
    c.admins[0],
    {
      communityId: c.communityId,
      userId: c.adminIds[0],
      deviceId,
      epoch: c.epoch,
      now: NOW,
    },
  );
  const approval = await approvalFor(
    c.admins[1],
    {
      id: randomUUID(),
      device_id: deviceId,
      epoch: c.epoch,
      signing_public_key: consent.signing_public_key,
      encryption_public_key: consent.encryption_public_key,
    },
    {
      communityId: c.communityId,
      channelKey: c.channelKey,
      ttlDays: 30,
      now: NOW,
      random,
    },
  );
  return {
    deviceId,
    reply: {
      device_id: deviceId,
      epoch: c.epoch,
      encrypted_channel_key: approval.encrypted_channel_key,
      signed_credential: approval.signed_credential,
      signed_admin_key_bundle: b64(
        new Uint8Array([...bundleSignature, ...bundle]),
      ),
      admin_keys: c.adminKeys.map(b64),
    },
  };
}

/**
 * Admin 0 pastes the setup code into the admin screen's flow (gateway/adminSetup.ts): it reads its own
 * enrollment, registers online (checked by the server's handler) and sets up the gateway over the link.
 */
export async function setUpGateway(
  c: Community,
  gateway: EmergencyGateway,
  existing: any = null,
) {
  const bundle = adminKeyBundleMessage({
    communityId: c.communityId,
    epoch: c.epoch,
    adminKeys: c.adminKeys,
  });
  // The second admin published this epoch's bundle; the server stores signature + bytes.
  const bundleSignature = await c.admins[1].sign(
    aliases(c.communityId, 0).admin,
    bundle,
  );
  const adminRows = await Promise.all(
    c.admins.map(async (a, i) => ({
      id: randomUUID(),
      user_id: c.adminIds[i],
      device_id: randomUUID(),
      signing_public_key: Buffer.from(
        (await a.publicKey(aliases(c.communityId, 0).admin))!,
      ),
    })),
  );
  adminRows.sort((x, y) =>
    Buffer.compare(x.signing_public_key, y.signing_public_key),
  );
  const q = jest.fn(async (sql: string) => {
    if (/FROM communities\.emergency_policies/.test(sql))
      return {
        rows: [
          {
            community_id: c.communityId,
            epoch: c.epoch,
            enabled: false,
            rotation_required: false,
            region_code: "US",
            location_codes: [],
            credential_ttl_days: 30,
            signed_admin_key_bundle: Buffer.concat([
              Buffer.from(bundleSignature),
              Buffer.from(bundle),
            ]),
          },
        ],
      };
    if (/FROM communities\.emergency_admin_keys/.test(sql))
      return /ORDER BY/.test(sql)
        ? { rows: adminRows }
        : { rows: adminRows.filter((r) => r.user_id === c.adminIds[0]) };
    if (/FROM communities\.emergency_gateways/.test(sql))
      return { rows: existing ? [existing] : [] };
    return { rows: [], rowCount: 1 };
  });
  const releaseKey = {
    publicKey: c.releasePub,
    keyId: "",
    transition: null,
    sign: (m: Uint8Array) => c.releaseStore.sign("release", m),
  };
  const own = await adminEnrollment(c, bundle, bundleSignature);
  // The admin phone's requests go to community-service's real handler.
  const http = {
    get: async (path: string) =>
      path.endsWith("/enrollment/me") ? own.reply : null,
    put: async () => ({}),
    post: async (_path: string, body: unknown) =>
      server.registerGateway(
        q as any,
        c.communityId,
        c.adminIds[0],
        body,
        releaseKey,
      ),
  };
  const done = await adminSetUpGateway(
    {
      gates: OPEN,
      http,
      keys: c.admins[0],
      socketFactory: wire(gateway, LINK_PURPOSE.setup),
      linkCrypto: crypto,
      random,
      releaseKey: c.releasePub,
      now: NOW,
    },
    {
      communityId: c.communityId,
      deviceId: own.deviceId,
      setupText: JSON.stringify(gateway.setupCode()),
      address: "192.168.1.20",
      port: 7358,
      locationCount: 2,
    },
  );
  expect(done).toEqual({ gatewayDeviceId: gateway.gatewayDeviceId, epoch: 1 });
  return parsePairingCode(
    JSON.stringify(gateway.memberPairingCode("192.168.1.20", 7357)),
  );
}

export async function memberIdentity(c: Community, over: { epoch?: number } = {}) {
  const keys = softwareKeys();
  const deviceId = randomUUID();
  const epoch = over.epoch ?? c.epoch;
  const memberSigningKey = await keys.generate("m", "sign");
  const adminPub = (await c.admins[1].publicKey(
    aliases(c.communityId, 0).admin,
  ))!;
  const expiresAt = NOW + 86_400;
  const memberIntroduction = await encodeMemberIntroduction(
    {
      communityId: c.communityId,
      epoch,
      deviceId,
      memberSigningKey,
      expiresAt,
      adminKeyId: keyId(nobleEmergencyCrypto, adminPub),
    },
    { sign: (m) => c.admins[1].sign(aliases(c.communityId, 0).admin, m) },
  );
  const leaseIntroduction = await encodeLeaseIntroduction(
    {
      communityId: c.communityId,
      epoch,
      deviceId,
      expiresAt,
      releaseKeyId: keyId(nobleEmergencyCrypto, c.releasePub),
    },
    { sign: (m) => c.releaseStore.sign("release", m) },
  );
  return {
    deviceId,
    epoch,
    memberIntroduction,
    leaseIntroduction,
    leaseExpiresAt: expiresAt,
    signer: { sign: (m: Uint8Array) => keys.sign("m", m) },
  };
}

export function fakeRadio(c: Community) {
  const sent: Uint8Array[] = [];
  return {
    sent,
    radio: {
      connected: true,
      readConfig: async () => ({
        region: "US",
        channel: { enabled: true, name: "karmyq-e1", psk: c.channelKey },
      }),
      configure: async () => undefined,
      send: async (_ch: number, p: Uint8Array) => {
        sent.push(p);
      },
      onFrame: () => undefined,
      onConnectionChange: () => undefined,
    },
  };
}

export const ctx = (
  gates = OPEN,
  lease: { expiresAt: number } | null = { expiresAt: NOW + 3600 },
) => ({ gates, lease, now: () => NOW });

/** A gateway for this community on a fresh private state folder (or a given one, for a restart). */
export function openTestGateway(c: Community, dir = folder()) {
  return EmergencyGateway.open({
    state: new GatewayStateFolder(dir),
    communityId: c.communityId,
    releaseKey: c.releasePub,
    gates: GW_OPEN,
  });
}

/**
 * What the phone's saved preparation holds for this community (prepared.ts): the checked enrollment's
 * community, epoch and admin keys, the pinned release key and the community region. Sprint 159 Task 4 checks
 * the gateway's backend enrollment against exactly this.
 */
export function preparedContext(
  c: Community,
  over: Partial<{ communityId: string; epoch: number; adminKeys: Uint8Array[]; releaseKey: Uint8Array; region: string }> = {},
) {
  return {
    communityId: c.communityId,
    epoch: c.epoch,
    adminKeys: c.adminKeys,
    releaseKey: c.releasePub,
    region: "US",
    ...over,
  };
}
