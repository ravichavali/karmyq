/**
 * Sprint 158 (plan Task 5): bytes produced by the mobile provisioning flows are accepted by the real
 * community-service verifiers, and the member can open what the admin wrapped for it.
 *
 * The plan placed this contract in root tests/regression; it lives here because the root runner
 * (ts-jest) cannot load the ES-module crypto the phone uses. It still imports community-service's own
 * source. Node's crypto stands in for the secure hardware behind DeviceKeyStore.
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
import type { DeviceKeyStore } from "@/modules/karmyq-device-keys";
import {
  approvalFor,
  b64,
  fetchTransmitLease,
  loadOwnEnrollment,
  pinReleaseKey,
  registerAdminDevice,
  submitConsent,
  unwrapChannelKey,
  type EmergencyHttp,
} from "@/features/emergency-radio/provisioning/flows";
import { RELEASE_GATES } from "@/features/emergency-radio/gates";
import {
  releaseKeyTransitionMessage,
  adminKeyBundleMessage,
} from "@/shared/src/emergency";
import * as server from "../../../../services/community-service/src/services/emergencyPolicy";

const now = () => Math.floor(Date.now() / 1000);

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

function capture(): EmergencyHttp & {
  last: { path: string; body: any } | null;
} {
  const http = {
    last: null as { path: string; body: any } | null,
    get: async () => null,
    post: async (path: string, body: unknown) => {
      http.last = { path, body };
      return {};
    },
    put: async () => ({}),
  };
  return http;
}

const COMMUNITY = randomUUID();
const ADMIN = randomUUID();
const MEMBER = randomUUID();

/** A database that answers only what the verifiers ask for. */
const q = (policyEpoch: number) =>
  jest.fn(async (sql: string) => {
    if (/FROM communities\.emergency_policies/.test(sql)) {
      return {
        rows: [
          {
            community_id: COMMUNITY,
            enabled: false,
            rotation_required: false,
            region_code: "US",
            location_codes: [],
            signed_admin_key_bundle: null,
            epoch: policyEpoch,
            credential_ttl_days: 30,
          },
        ],
      };
    }
    return { rows: [], rowCount: 1 };
  });

describe("mobile provisioning bytes against community-service", () => {
  it("registers an admin device: the possession proof verifies, and a hand-built proof over other bytes does not", async () => {
    const keys = softwareKeys();
    const http = capture();
    const deviceId = randomUUID();
    await registerAdminDevice(http, keys, {
      communityId: COMMUNITY,
      userId: ADMIN,
      deviceId,
      now: now(),
    });
    expect(http.last?.path).toBe(
      `/communities/${COMMUNITY}/emergency/admin-keys`,
    );
    await expect(
      server.registerAdminKey(q(0), COMMUNITY, ADMIN, http.last!.body),
    ).resolves.toMatchObject({ device_id: deviceId });
    // The same proof claimed by another admin, or for another device, fails.
    await expect(
      server.registerAdminKey(q(0), COMMUNITY, MEMBER, http.last!.body),
    ).rejects.toThrow(/does not verify/);
    await expect(
      server.registerAdminKey(q(0), COMMUNITY, ADMIN, {
        ...http.last!.body,
        device_id: randomUUID(),
      }),
    ).rejects.toThrow(/does not verify/);
  });

  it("records member consent for the next epoch, but not consent signed for another epoch", async () => {
    const keys = softwareKeys();
    const http = capture();
    await submitConsent(http, keys, {
      communityId: COMMUNITY,
      userId: MEMBER,
      deviceId: randomUUID(),
      epoch: 2,
      now: now(),
    });
    await expect(
      server.submitConsent(q(1), COMMUNITY, MEMBER, http.last!.body),
    ).resolves.toMatchObject({ epoch: 2, state: "pending" });
    await expect(
      server.submitConsent(q(1), COMMUNITY, MEMBER, {
        ...http.last!.body,
        epoch: 1,
      }),
    ).rejects.toThrow(/does not verify/);
  });

  it("approves a member: the server accepts the credential, and the member's device opens the wrapped key", async () => {
    const adminKeys = softwareKeys();
    const memberKeys = softwareKeys();
    const http = capture();
    const adminDevice = randomUUID();
    const memberDevice = randomUUID();
    await registerAdminDevice(capture(), adminKeys, {
      communityId: COMMUNITY,
      userId: ADMIN,
      deviceId: adminDevice,
      now: now(),
    });
    await submitConsent(http, memberKeys, {
      communityId: COMMUNITY,
      userId: MEMBER,
      deviceId: memberDevice,
      epoch: 1,
      now: now(),
    });
    const consent = http.last!.body;
    const request = {
      id: randomUUID(),
      device_id: memberDevice,
      epoch: 1,
      signing_public_key: consent.signing_public_key,
      encryption_public_key: consent.encryption_public_key,
    };
    const channelKey = new Uint8Array(randomBytes(32));
    const approval = await approvalFor(adminKeys, request, {
      communityId: COMMUNITY,
      channelKey,
      ttlDays: 30,
      now: now(),
      random: (n) => new Uint8Array(randomBytes(n)),
    });

    const adminPub = (await adminKeys.publicKey(
      `karmyq.emergency.${COMMUNITY}.admin`,
    ))!;
    const admin = {
      id: randomUUID(),
      user_id: ADMIN,
      device_id: adminDevice,
      signing_public_key: Buffer.from(adminPub),
    };
    expect(
      server.verifyCredential(
        new Uint8Array(Buffer.from(approval.signed_credential, "base64")),
        {
          communityId: COMMUNITY,
          epoch: 1,
          deviceId: memberDevice,
          signingPublicKey: new Uint8Array(
            Buffer.from(consent.signing_public_key, "base64"),
          ),
          admin,
          ttlDays: 30,
        },
      ),
    ).toBeGreaterThan(now());

    // What GET enrollment/me returns after approval, with a second admin key in the bundle.
    const otherAdmin = await softwareKeys().generate("x", "sign");
    const keysSorted = [adminPub, otherAdmin].sort((a, b) =>
      Buffer.compare(Buffer.from(a), Buffer.from(b)),
    );
    const bundle = adminKeyBundleMessage({
      communityId: COMMUNITY,
      epoch: 1,
      adminKeys: keysSorted,
    });
    const bundleSig = await adminKeys.sign(
      `karmyq.emergency.${COMMUNITY}.admin`,
      bundle,
    );
    const reply: EmergencyHttp = {
      ...capture(),
      get: async () => ({
        device_id: memberDevice,
        epoch: 1,
        encrypted_channel_key: approval.encrypted_channel_key,
        signed_credential: approval.signed_credential,
        signed_admin_key_bundle: b64(new Uint8Array([...bundleSig, ...bundle])),
        admin_keys: keysSorted.map(b64),
      }),
    };
    const enrollment = await loadOwnEnrollment(reply, memberKeys, {
      communityId: COMMUNITY,
      deviceId: memberDevice,
      now: now(),
    });
    expect(
      Buffer.from(await unwrapChannelKey(memberKeys, enrollment)).equals(
        Buffer.from(channelKey),
      ),
    ).toBe(true);

    // Another device cannot use this enrollment, and a bundle signed by an outsider is refused.
    await expect(
      loadOwnEnrollment(reply, memberKeys, {
        communityId: COMMUNITY,
        deviceId: randomUUID(),
        now: now(),
      }),
    ).rejects.toThrow(/does not match/);
    const outsider = softwareKeys();
    await outsider.generate("o", "sign");
    const forged: EmergencyHttp = {
      ...reply,
      get: async () => ({
        ...(await reply.get("")),
        signed_admin_key_bundle: b64(
          new Uint8Array([...(await outsider.sign("o", bundle)), ...bundle]),
        ),
      }),
    };
    await expect(
      loadOwnEnrollment(forged, memberKeys, {
        communityId: COMMUNITY,
        deviceId: memberDevice,
        now: now(),
      }),
    ).rejects.toThrow(/bundle/);
  });

  it("pins the release key, accepts only a signed transition, and asks for no lease while gated", async () => {
    const oldKey = softwareKeys();
    const newKey = softwareKeys();
    const oldPub = await oldKey.generate("r", "sign");
    const newPub = await newKey.generate("r", "sign");
    expect(
      pinReleaseKey(null, { public_key: b64(oldPub), transition: null }),
    ).toEqual(oldPub);
    expect(() =>
      pinReleaseKey(oldPub, { public_key: b64(newPub), transition: null }),
    ).toThrow(/without a signed transition/);
    const signature = await oldKey.sign(
      "r",
      releaseKeyTransitionMessage({
        oldPublicKey: oldPub,
        newPublicKey: newPub,
      }),
    );
    expect(
      pinReleaseKey(oldPub, {
        public_key: b64(newPub),
        transition: {
          old_public_key: b64(oldPub),
          new_public_key: b64(newPub),
          signature: b64(signature),
        },
      }),
    ).toEqual(newPub);

    const http = capture();
    await expect(
      fetchTransmitLease(http, RELEASE_GATES, {
        communityId: COMMUNITY,
        deviceId: randomUUID(),
      }),
    ).rejects.toThrow(/not available/);
    expect(http.last).toBeNull();
  });
});
