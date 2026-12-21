/**
 * Sprint 158 (Codex round 3): a prepared phone starts a radio session with no internet, and after an
 * app restart. What it saved is checked again on every use: enrollment signatures and this device's
 * key, the pinned release key's signature on the lease, the release gate and both expiries.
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
import { readFileSync } from "fs";
import { join } from "path";
import type { DeviceKeyStore } from "@/modules/karmyq-device-keys";
import {
  approvalFor,
  b64,
  submitConsent,
  type EmergencyHttp,
} from "@/features/emergency-radio/provisioning/flows";
import { RELEASE_GATES } from "@/features/emergency-radio/gates";
import { nobleEmergencyCrypto } from "@/features/emergency-radio/crypto";
import {
  PreparedSessionStore,
  loadPrepared,
  prepareForOutage,
  preparedMatchesLive,
} from "@/features/emergency-radio/prepared";
import type { EmergencyKeyValue } from "@/features/emergency-radio/storage";
import type { PolicyView } from "@/features/emergency-radio/ui/model";
import {
  adminKeyBundleMessage,
  encodeLeaseIntroduction,
  keyId,
} from "@/shared/src/emergency";

const NOW = Math.floor(Date.now() / 1000);
const OPEN = { transmit: true, adminSetup: false };
const USER = "11111111-1111-4111-8111-111111111111";

function softwareKeys(): DeviceKeyStore {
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
  const peer = (compressed: Uint8Array) => {
    const raw = ECDH.convertKey(
      Buffer.from(compressed),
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

function memoryKv(): EmergencyKeyValue & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: async (k) => data.get(k) ?? null,
    setItem: async (k, v) => {
      data.set(k, v);
    },
    deleteItem: async (k) => {
      data.delete(k);
    },
  };
}

const policy: PolicyView = {
  enabled: true,
  rotation_required: false,
  region_code: "US",
  location_codes: ["North field", "School"],
  epoch: 1,
  me: {
    enrolled: true,
    credential_expires_at: null,
    pending_epoch: null,
    admin_device: false,
  },
};

async function world(leaseExpiresAt = NOW + 3600) {
  const C = randomUUID();
  const adminKeys = softwareKeys();
  const adminAlias = `karmyq.emergency.${C}.admin`;
  const adminPub = await adminKeys.generate(adminAlias, "sign");
  const memberKeys = softwareKeys();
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
    memberKeys,
    { communityId: C, userId: randomUUID(), deviceId, epoch: 1, now: NOW },
  );
  const approval = await approvalFor(
    adminKeys,
    {
      id: randomUUID(),
      device_id: deviceId,
      epoch: 1,
      signing_public_key: consent.signing_public_key,
      encryption_public_key: consent.encryption_public_key,
    },
    {
      communityId: C,
      channelKey: new Uint8Array(randomBytes(32)),
      ttlDays: 30,
      now: NOW,
      random: (n) => new Uint8Array(randomBytes(n)),
    },
  );
  const otherAdmin = await softwareKeys().generate("x", "sign");
  const keysSorted = [adminPub, otherAdmin].sort((a, b) =>
    Buffer.compare(Buffer.from(a), Buffer.from(b)),
  );
  const bundle = adminKeyBundleMessage({
    communityId: C,
    epoch: 1,
    adminKeys: keysSorted,
  });
  const bundleSig = await adminKeys.sign(adminAlias, bundle);
  const enrollmentReply = {
    device_id: deviceId,
    epoch: 1,
    encrypted_channel_key: approval.encrypted_channel_key,
    signed_credential: approval.signed_credential,
    signed_admin_key_bundle: b64(new Uint8Array([...bundleSig, ...bundle])),
    admin_keys: keysSorted.map(b64),
  };
  const release = softwareKeys();
  const releasePub = await release.generate("r", "sign");
  const leaseSignedBy = async (
    signer: DeviceKeyStore,
    expiresAt = leaseExpiresAt,
  ) =>
    encodeLeaseIntroduction(
      {
        communityId: C,
        epoch: 1,
        deviceId,
        expiresAt,
        releaseKeyId: keyId(nobleEmergencyCrypto, releasePub),
      },
      { sign: (m: Uint8Array) => signer.sign("r", m) },
    );
  const http = (lease: Uint8Array): EmergencyHttp => ({
    get: async (path: string) =>
      path.endsWith("/enrollment/me") ? enrollmentReply : null,
    // The server's own expires_at is far in the future: only the signed frame's expiry may be used.
    post: async () => ({
      lease: b64(lease),
      expires_at: new Date((NOW + 999_999) * 1000).toISOString(),
    }),
    put: async () => ({}),
  });
  return { C, deviceId, memberKeys, release, releasePub, leaseSignedBy, http };
}

describe("a prepared phone with no internet (Codex round 3)", () => {
  it("saves the checked enrollment and lease online, then starts from them alone after a restart", async () => {
    const w = await world();
    const kv = memoryKv();
    const online = await prepareForOutage(
      {
        http: w.http(await w.leaseSignedBy(w.release)),
        keys: w.memberKeys,
        store: new PreparedSessionStore(kv),
        gates: OPEN,
        releaseKey: w.releasePub,
        now: NOW,
      },
      {
        communityId: w.C,
        name: "Elm Street",
        userId: USER,
        deviceId: w.deviceId,
        policy,
      },
    );
    expect(online.lease.expiresAt).toBe(NOW + 3600);
    // A new store over the same saved data, no HTTP at all: what the app has after a restart offline.
    const offline = await loadPrepared(
      {
        keys: w.memberKeys,
        store: new PreparedSessionStore(kv),
        gates: OPEN,
        releaseKey: w.releasePub,
        now: NOW + 60,
      },
      { communityId: w.C, deviceId: w.deviceId, userId: USER },
    );
    expect(offline).not.toBeNull();
    expect(offline!.enrollment).toMatchObject({
      communityId: w.C,
      epoch: 1,
      deviceId: w.deviceId,
    });
    expect(offline!.lease.expiresAt).toBe(NOW + 3600);
    expect(offline!).toMatchObject({ region: "US", locationCount: 2 });
  });

  it("uses nothing it cannot check again: another phone or community, a changed lease, another key, the gate shut, or past expiry", async () => {
    const w = await world();
    const kv = memoryKv();
    const store = new PreparedSessionStore(kv);
    await prepareForOutage(
      {
        http: w.http(await w.leaseSignedBy(w.release)),
        keys: w.memberKeys,
        store,
        gates: OPEN,
        releaseKey: w.releasePub,
        now: NOW,
      },
      {
        communityId: w.C,
        name: "Elm Street",
        userId: USER,
        deviceId: w.deviceId,
        policy,
      },
    );
    const deps = {
      keys: w.memberKeys,
      store,
      gates: OPEN,
      releaseKey: w.releasePub,
      now: NOW + 60,
    };
    const ids = { communityId: w.C, deviceId: w.deviceId, userId: USER };
    expect(await loadPrepared(deps, ids)).not.toBeNull();
    expect(
      await loadPrepared(deps, { ...ids, deviceId: randomUUID() }),
    ).toBeNull();
    expect(
      await loadPrepared(deps, { ...ids, communityId: randomUUID() }),
    ).toBeNull();
    // Another member signed in on this phone cannot use this member's preparation (Codex narrow check).
    expect(
      await loadPrepared(deps, { ...ids, userId: randomUUID() }),
    ).toBeNull();
    expect(
      await loadPrepared({ ...deps, gates: RELEASE_GATES }, ids),
    ).toBeNull();
    expect(await loadPrepared({ ...deps, now: NOW + 3600 }, ids)).toBeNull();
    expect(await loadPrepared({ ...deps, releaseKey: null }, ids)).toBeNull();
    const other = softwareKeys();
    expect(
      await loadPrepared(
        { ...deps, releaseKey: await other.generate("r", "sign") },
        ids,
      ),
    ).toBeNull();
    // Someone edits the saved lease to last longer: its signature no longer verifies.
    const [key, text] = [...kv.data.entries()][0];
    const saved = JSON.parse(text);
    const longer = await w.leaseSignedBy(other, NOW + 999_999);
    kv.data.set(key, JSON.stringify({ ...saved, lease: b64(longer) }));
    expect(await loadPrepared(deps, ids)).toBeNull();
  });

  it("refuses to save a lease the pinned release key did not sign", async () => {
    const w = await world();
    const kv = memoryKv();
    const other = softwareKeys();
    await other.generate("r", "sign");
    await expect(
      prepareForOutage(
        {
          http: w.http(await w.leaseSignedBy(other)),
          keys: w.memberKeys,
          store: new PreparedSessionStore(kv),
          gates: OPEN,
          releaseKey: w.releasePub,
          now: NOW,
        },
        {
          communityId: w.C,
          name: "Elm Street",
          userId: USER,
          deviceId: w.deviceId,
          policy,
        },
      ),
    ).rejects.toThrow(/not signed by the pinned/);
    expect(kv.data.size).toBe(0);
  });
});

describe("a cold start with no internet, and live settings that moved on (Codex narrow check)", () => {
  async function prepared() {
    const w = await world();
    const kv = memoryKv();
    const store = new PreparedSessionStore(kv);
    const ready = await prepareForOutage(
      {
        http: w.http(await w.leaseSignedBy(w.release)),
        keys: w.memberKeys,
        store,
        gates: OPEN,
        releaseKey: w.releasePub,
        now: NOW,
      },
      {
        communityId: w.C,
        name: "Elm Street",
        userId: USER,
        deviceId: w.deviceId,
        policy,
      },
    );
    return { w, kv, store, ready };
  }

  it("lists this member's prepared communities from the phone alone, and forgets one on request", async () => {
    const { w, kv, store } = await prepared();
    // A new store over the same saved data: what the screen has after a cold start with no internet.
    const after = new PreparedSessionStore(kv);
    expect(await after.list(USER)).toEqual([
      { communityId: w.C.toLowerCase(), name: "Elm Street", userId: USER },
    ]);
    expect(await after.list(randomUUID())).toEqual([]);
    await store.forget(USER, w.C);
    expect(await after.list(USER)).toEqual([]);
    expect(
      await loadPrepared(
        {
          keys: w.memberKeys,
          store: after,
          gates: OPEN,
          releaseKey: w.releasePub,
          now: NOW + 60,
        },
        { communityId: w.C, deviceId: w.deviceId, userId: USER },
      ),
    ).toBeNull();
  });

  it("keeps one record per member and community, so two members on one phone keep their own (Codex second narrow check)", async () => {
    const { w, kv, store } = await prepared();
    const other = "22222222-2222-4222-8222-222222222222";
    const mine = await store.load(USER, w.C);
    await store.save({ ...mine!, userId: other, name: "Elm Street (other)" });
    expect((await store.load(USER, w.C))!.userId).toBe(USER);
    expect((await store.load(other, w.C))!.userId).toBe(other);
    expect(await store.list(USER)).toHaveLength(1);
    expect(await store.list(other)).toHaveLength(1);
    await store.forget(other, w.C);
    expect(await store.load(other, w.C)).toBeNull();
    expect(await store.list(other)).toEqual([]);
    expect(await new PreparedSessionStore(kv).list(USER)).toHaveLength(1);
    expect(
      await loadPrepared(
        {
          keys: w.memberKeys,
          store,
          gates: OPEN,
          releaseKey: w.releasePub,
          now: NOW + 60,
        },
        { communityId: w.C, deviceId: w.deviceId, userId: USER },
      ),
    ).not.toBeNull();
  });

  it("is used beside the live settings only while they agree on key epoch, enrollment, switch, region and places", async () => {
    const { ready } = await prepared();
    const same = {
      ...policy,
      me: {
        ...policy.me,
        credential_expires_at: new Date(
          ready.enrollment.credentialExpiresAt * 1000,
        ).toISOString(),
      },
    };
    expect(preparedMatchesLive(ready, same)).toBe(true);
    for (const live of [
      { ...same, epoch: 2 },
      { ...same, enabled: false },
      { ...same, rotation_required: true },
      { ...same, region_code: "EU_868" },
      { ...same, location_codes: ["North field"] },
      { ...same, location_codes: ["School", "North field"] },
      { ...same, me: { ...same.me, enrolled: false } },
      { ...same, me: { ...same.me, credential_expires_at: null } },
      {
        ...same,
        me: {
          ...same.me,
          credential_expires_at: new Date(
            (ready.enrollment.credentialExpiresAt + 86_400) * 1000,
          ).toISOString(),
        },
      },
    ])
      expect(preparedMatchesLive(ready, live)).toBe(false);
  });

  it("refuses a saved settings copy from another key epoch than the saved enrollment", async () => {
    const { w, kv } = await prepared();
    const [key, text] = [...kv.data.entries()].find(([k]) =>
      k.includes(".prepared."),
    )!;
    kv.data.set(
      key,
      JSON.stringify({ ...JSON.parse(text), policy: { ...policy, epoch: 2 } }),
    );
    expect(
      await loadPrepared(
        {
          keys: w.memberKeys,
          store: new PreparedSessionStore(kv),
          gates: OPEN,
          releaseKey: w.releasePub,
          now: NOW + 60,
        },
        { communityId: w.C, deviceId: w.deviceId, userId: USER },
      ),
    ).toBeNull();
  });
});

describe("a preparation is fetched and saved for the member signed in when it started (Codex sixth and seventh narrow checks)", () => {
  async function prepare(
    at: { member: string | null; writes: number },
    later: { member: string | null; writes: number },
  ) {
    const w = await world();
    const kv = memoryKv();
    const store = new PreparedSessionStore(kv);
    let asked = 0;
    const http = w.http(await w.leaseSignedBy(w.release));
    const counting = {
      ...http,
      get: async (path: string) => {
        asked += 1;
        return http.get(path);
      },
      post: async (path: string, body: unknown) => {
        asked += 1;
        return http.post(path, body);
      },
    };
    const run = prepareForOutage(
      {
        http: counting as typeof http,
        keys: w.memberKeys,
        store,
        gates: OPEN,
        releaseKey: w.releasePub,
        now: NOW,
        signedIn: { at, now: async () => later },
      },
      {
        communityId: w.C,
        name: "Elm Street",
        userId: USER,
        deviceId: w.deviceId,
        policy,
      },
    );
    return { run, store, asked: () => asked };
  }

  it("saves when the same member is signed in and the stored identity was not written", async () => {
    const same = { member: USER, writes: 4 };
    const { run, store } = await prepare(same, same);
    await expect(run).resolves.toBeTruthy();
    expect(await store.list(USER)).toHaveLength(1);
  });

  it("saves nothing when the stored identity was written while the requests ran", async () => {
    const { run, store } = await prepare(
      { member: USER, writes: 4 },
      { member: USER, writes: 5 },
    );
    await expect(run).rejects.toThrow(/changed while preparing/);
    expect(await store.list(USER)).toHaveLength(0);
  });

  it("saves nothing when another member is signed in by the time it would save", async () => {
    const { run, store } = await prepare(
      { member: USER, writes: 4 },
      { member: "22222222-2222-4222-8222-222222222222", writes: 4 },
    );
    await expect(run).rejects.toThrow(/changed while preparing/);
    expect(await store.list(USER)).toHaveLength(0);
  });

  it("asks the server nothing when the record would be saved under a member other than the one signed in at the start", async () => {
    const other = { member: "22222222-2222-4222-8222-222222222222", writes: 4 };
    const { run, store, asked } = await prepare(other, other);
    await expect(run).rejects.toThrow(/another member/);
    expect(asked()).toBe(0);
    expect(await store.list(USER)).toHaveLength(0);
  });

  it("the member screen takes one snapshot first and uses its member and write count for the whole preparation", () => {
    const src = readFileSync(
      join(__dirname, "../../app/emergency/index.tsx"),
      "utf8",
    );
    const getLease = src.slice(
      src.indexOf("const getLease = async"),
      src.indexOf("const findRadios"),
    );
    // The snapshot is the first await, and the member saved under is the snapshot's.
    expect(getLease.match(/await /)?.index).toBe(
      getLease.indexOf("await signedInSnapshot()"),
    );
    expect(getLease).toMatch(/const who = at\.member;/);
    expect(getLease).toMatch(/signedIn: \{ at, now: signedInSnapshot \},/);
    expect(getLease).toMatch(/userId: who,/);
  });
});
