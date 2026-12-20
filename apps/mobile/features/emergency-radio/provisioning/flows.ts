/**
 * Online preparation for emergency radio mode (Sprint 158, plan Task 5), for admins and members.
 *
 * Every signature comes from the device's secure hardware key (DeviceKeyStore) over the exact bytes in
 * @karmyq/shared/emergency, so community-service verifies them unchanged. These flows work while the
 * release gates are closed; only fetchTransmitLease needs the transmit gate. The channel key is never
 * stored or logged in plaintext: it is unwrapped in memory when a radio is configured.
 */
import {
  adminKeyBundleMessage,
  adminKeyPossessionMessage,
  decodeFrame,
  encodeMemberIntroduction,
  equalBytes,
  FRAME_TYPE,
  gatewayApprovalMessage,
  keyId,
  memberConsentMessage,
  releaseKeyTransitionMessage,
} from "@/shared/src/emergency";
import type { DeviceKeyStore } from "@/modules/karmyq-device-keys";
import {
  nobleEmergencyCrypto as crypto,
  openEnvelope,
  parseEnvelope,
  sealEnvelope,
  type RandomBytes,
} from "../crypto";
import type { EmergencyGates } from "../gates";

export interface EmergencyHttp {
  get(path: string): Promise<any>;
  post(path: string, body: unknown): Promise<any>;
  put(path: string, body: unknown): Promise<any>;
}

export const b64 = (bytes: Uint8Array) => {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
};
export const unb64 = (text: string) =>
  Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

export const aliases = (communityId: string, epoch: number) => ({
  admin: `karmyq.emergency.${communityId}.admin`,
  signing: `karmyq.emergency.${communityId}.${epoch}.signing`,
  encryption: `karmyq.emergency.${communityId}.${epoch}.encryption`,
});

const base = (communityId: string) => `/communities/${communityId}/emergency`;

/** An admin designates this device: a hardware signing key plus a possession proof. */
export async function registerAdminDevice(
  http: EmergencyHttp,
  keys: DeviceKeyStore,
  p: { communityId: string; userId: string; deviceId: string; now: number },
) {
  const alias = aliases(p.communityId, 0).admin;
  const signingPublicKey = await keys.generate(alias, "sign");
  const message = adminKeyPossessionMessage({
    communityId: p.communityId,
    userId: p.userId,
    deviceId: p.deviceId,
    signingPublicKey,
    issuedAt: p.now,
  });
  return http.post(`${base(p.communityId)}/admin-keys`, {
    device_id: p.deviceId,
    signing_public_key: b64(signingPublicKey),
    issued_at: p.now,
    possession_signature: b64(await keys.sign(alias, message)),
  });
}

/** A member consents for one epoch with fresh signing and encryption keys for that epoch. */
export async function submitConsent(
  http: EmergencyHttp,
  keys: DeviceKeyStore,
  p: {
    communityId: string;
    userId: string;
    deviceId: string;
    epoch: number;
    now: number;
  },
) {
  const a = aliases(p.communityId, p.epoch);
  const signingPublicKey = await keys.generate(a.signing, "sign");
  const encryptionPublicKey = await keys.generate(a.encryption, "agree");
  const message = memberConsentMessage({
    communityId: p.communityId,
    userId: p.userId,
    deviceId: p.deviceId,
    epoch: p.epoch,
    signingPublicKey,
    encryptionPublicKey,
    consentedAt: p.now,
  });
  return http.post(`${base(p.communityId)}/enrollment/me/consent`, {
    device_id: p.deviceId,
    epoch: p.epoch,
    signing_public_key: b64(signingPublicKey),
    encryption_public_key: b64(encryptionPublicKey),
    consented_at: p.now,
    member_consent_signature: b64(await keys.sign(a.signing, message)),
  });
}

export interface PendingRequest {
  id: string;
  device_id: string;
  epoch: number;
  signing_public_key: string;
  encryption_public_key: string;
}

/** The admin-signed credential and the channel key wrapped to one member device. */
export async function approvalFor(
  keys: DeviceKeyStore,
  request: PendingRequest,
  p: {
    communityId: string;
    channelKey: Uint8Array;
    ttlDays: number;
    now: number;
    random: RandomBytes;
  },
) {
  const adminAlias = aliases(p.communityId, 0).admin;
  const adminPublicKey = await keys.publicKey(adminAlias);
  if (!adminPublicKey) throw new Error("Register this admin device first");
  const memberSigningKey = unb64(request.signing_public_key);
  const credential = await encodeMemberIntroduction(
    {
      communityId: p.communityId,
      epoch: request.epoch,
      deviceId: request.device_id,
      memberSigningKey,
      // Ten minutes short of the limit, the same clock allowance the server gives the other proofs.
      expiresAt: p.now + p.ttlDays * 86_400 - 600,
      adminKeyId: keyId(crypto, adminPublicKey),
    },
    { sign: (m) => keys.sign(adminAlias, m) },
  );
  const envelope = sealEnvelope(
    unb64(request.encryption_public_key),
    p.channelKey,
    {
      communityId: p.communityId,
      epoch: request.epoch,
      holderId: request.device_id,
    },
    p.random,
  );
  return {
    request_id: request.id,
    signed_credential: b64(credential),
    encrypted_channel_key: b64(envelope),
  };
}

export async function approveMember(
  http: EmergencyHttp,
  keys: DeviceKeyStore,
  request: PendingRequest,
  p: Parameters<typeof approvalFor>[2],
) {
  return http.post(
    `${base(p.communityId)}/enrollments`,
    await approvalFor(keys, request, p),
  );
}

/** Start a new epoch: a fresh channel key, the signed admin-key bundle and envelopes for consenting members and gateways. */
export async function rotateCommunity(
  http: EmergencyHttp,
  keys: DeviceKeyStore,
  p: {
    communityId: string;
    nextEpoch: number;
    adminKeys: Uint8Array[];
    requests: PendingRequest[];
    ttlDays: number;
    now: number;
    random: RandomBytes;
    gateways?: {
      id: string;
      gateway_device_id: string;
      signing_public_key: string;
      encryption_public_key: string;
      local_link_fingerprint: string;
    }[];
  },
) {
  const adminAlias = aliases(p.communityId, 0).admin;
  const channelKey = p.random(32);
  const sortedKeys = [...p.adminKeys].sort(compareBytes);
  const bundle = adminKeyBundleMessage({
    communityId: p.communityId,
    epoch: p.nextEpoch,
    adminKeys: sortedKeys,
  });
  const enrollments = [];
  for (const r of p.requests.filter((x) => x.epoch === p.nextEpoch)) {
    enrollments.push(
      await approvalFor(keys, r, {
        communityId: p.communityId,
        channelKey,
        ttlDays: p.ttlDays,
        now: p.now,
        random: p.random,
      }),
    );
  }
  const gateways = [];
  for (const g of p.gateways ?? []) {
    const fields = {
      communityId: p.communityId,
      gatewayDeviceId: g.gateway_device_id,
      epoch: p.nextEpoch,
      signingPublicKey: unb64(g.signing_public_key),
      encryptionPublicKey: unb64(g.encryption_public_key),
      localLinkFingerprint: unb64(g.local_link_fingerprint),
    };
    gateways.push({
      gateway_id: g.id,
      signed_approval: b64(
        await keys.sign(adminAlias, gatewayApprovalMessage(fields)),
      ),
      encrypted_channel_key: b64(
        sealEnvelope(
          fields.encryptionPublicKey,
          channelKey,
          {
            communityId: p.communityId,
            epoch: p.nextEpoch,
            holderId: g.gateway_device_id,
          },
          p.random,
        ),
      ),
    });
  }
  channelKey.fill(0);
  return http.post(`${base(p.communityId)}/rotate`, {
    epoch: p.nextEpoch,
    signed_admin_key_bundle: b64(await keys.sign(adminAlias, bundle)),
    enrollments,
    gateways,
  });
}

/** An approved gateway of the current epoch, as the admin-only list returns it. */
export interface ApprovedGateway {
  id: string;
  gateway_device_id: string;
  signing_public_key: string;
  encryption_public_key: string;
  local_link_fingerprint: string;
}

/** The current epoch's gateways: a key renewal must wrap the next key to every one of them. */
export async function fetchGateways(
  http: EmergencyHttp,
  communityId: string,
): Promise<ApprovedGateway[]> {
  const rows = await http.get(`${base(communityId)}/gateways`);
  return Array.isArray(rows) ? rows : [];
}

/** Byte order matching the server's ORDER BY signing_public_key (bytea compares bytes, then length). */
export function compareBytes(a: Uint8Array, b: Uint8Array): number {
  for (let i = 0; i < Math.min(a.length, b.length); i += 1)
    if (a[i] !== b[i]) return a[i] - b[i];
  return a.length - b.length;
}

export interface VerifiedEnrollment {
  communityId: string;
  epoch: number;
  deviceId: string;
  adminKeys: Uint8Array[];
  credential: Uint8Array;
  credentialExpiresAt: number;
  envelope: Uint8Array;
}

/**
 * Fetch and check the caller's own enrollment: the admin-key bundle must be signed by one of its own
 * keys for this community and epoch, and the credential must be this device's member introduction
 * signed by a bundle key with this device's signing key. Anything else fails closed.
 */
export async function loadOwnEnrollment(
  http: EmergencyHttp,
  keys: DeviceKeyStore,
  p: { communityId: string; deviceId: string; now: number },
): Promise<VerifiedEnrollment> {
  return verifyEnrollment(
    await fetchOwnEnrollment(http, p.communityId),
    keys,
    p,
  );
}

/** The caller's own enrollment as the server sent it, unchecked; verifyEnrollment checks it. */
export async function fetchOwnEnrollment(
  http: EmergencyHttp,
  communityId: string,
): Promise<OwnEnrollmentRecord> {
  const e = await http.get(`${base(communityId)}/enrollment/me`);
  if (!e) throw new Error("No current enrollment");
  return {
    epoch: Number(e.epoch),
    admin_keys: (e.admin_keys ?? []).map(String),
    signed_admin_key_bundle: String(e.signed_admin_key_bundle ?? ""),
    signed_credential: String(e.signed_credential ?? ""),
    encrypted_channel_key: String(e.encrypted_channel_key ?? ""),
  };
}

/** The signed parts of an enrollment, as served online and as kept on the phone for an outage. */
export interface OwnEnrollmentRecord {
  epoch: number;
  admin_keys: string[];
  signed_admin_key_bundle: string;
  signed_credential: string;
  encrypted_channel_key: string;
}

/**
 * Check an enrollment from the server or from the phone's own store the same way: nothing in it is
 * trusted until the signatures, this device's key and the expiry check out.
 */
export async function verifyEnrollment(
  e: OwnEnrollmentRecord,
  keys: DeviceKeyStore,
  p: { communityId: string; deviceId: string; now: number },
): Promise<VerifiedEnrollment> {
  if (!e || !Number.isInteger(e.epoch) || e.epoch < 1)
    throw new Error("No current enrollment");
  const adminKeys: Uint8Array[] = (e.admin_keys ?? []).map((k) => unb64(k));
  const stored = unb64(e.signed_admin_key_bundle ?? "");
  const signature = stored.slice(0, 64);
  const signed = stored.slice(64);
  const expected = adminKeyBundleMessage({
    communityId: p.communityId,
    epoch: e.epoch,
    adminKeys: [...adminKeys].sort(compareBytes),
  });
  if (
    !equalBytes(signed, expected) ||
    !adminKeys.some((k) => crypto.verify(k, expected, signature))
  ) {
    throw new Error("The admin key bundle does not verify");
  }
  const credential = unb64(e.signed_credential);
  const decoded = decodeFrame(credential);
  const mySigningKey = await keys.publicKey(
    aliases(p.communityId, e.epoch).signing,
  );
  if (
    !decoded.ok ||
    decoded.frame.type !== FRAME_TYPE.memberIntroduction ||
    decoded.frame.deviceId !== p.deviceId.toLowerCase() ||
    decoded.frame.epoch !== e.epoch ||
    !mySigningKey ||
    !equalBytes(decoded.frame.memberSigningKey, mySigningKey) ||
    !adminKeys.some(
      (k) =>
        equalBytes(keyId(crypto, k), (decoded.frame as any).adminKeyId) &&
        crypto.verify(k, decoded.frame.signedBytes, decoded.frame.signature),
    ) ||
    decoded.frame.expiresAt <= p.now
  ) {
    throw new Error("The credential does not match this device");
  }
  return {
    communityId: p.communityId,
    epoch: e.epoch,
    deviceId: p.deviceId,
    adminKeys,
    credential,
    credentialExpiresAt: decoded.frame.expiresAt,
    envelope: unb64(e.encrypted_channel_key),
  };
}

/** Unwrap the channel key in memory, only to configure a radio. The caller zeroes it afterwards. */
export async function unwrapChannelKey(
  keys: DeviceKeyStore,
  enrollment: VerifiedEnrollment,
): Promise<Uint8Array> {
  const { ephemeralPublic } = parseEnvelope(enrollment.envelope);
  const sharedX = await keys.agree(
    aliases(enrollment.communityId, enrollment.epoch).encryption,
    ephemeralPublic,
  );
  try {
    return openEnvelope(enrollment.envelope, sharedX, {
      communityId: enrollment.communityId,
      epoch: enrollment.epoch,
      holderId: enrollment.deviceId,
    });
  } finally {
    sharedX.fill(0);
  }
}

/**
 * Pin the backend release-signing key. The first pin comes from the authenticated HTTPS response; a
 * later different key is accepted only through an old-key-signed transition. Anything else fails closed.
 */
export function pinReleaseKey(
  pinned: Uint8Array | null,
  served: {
    public_key: string;
    transition: null | {
      old_public_key: string;
      new_public_key: string;
      signature: string;
    };
  } | null,
): Uint8Array {
  if (!served) throw new Error("Emergency radio mode is not available");
  const key = unb64(served.public_key);
  if (!pinned || equalBytes(pinned, key)) return key;
  const t = served.transition;
  if (
    t &&
    equalBytes(unb64(t.old_public_key), pinned) &&
    equalBytes(unb64(t.new_public_key), key) &&
    crypto.verify(
      pinned,
      releaseKeyTransitionMessage({ oldPublicKey: pinned, newPublicKey: key }),
      unb64(t.signature),
    )
  ) {
    return key;
  }
  throw new Error(
    "The emergency release key changed without a signed transition",
  );
}

/** Ask for a transmit lease. Refused locally, before any network call, while the transmit gate is closed. */
export async function fetchTransmitLease(
  http: EmergencyHttp,
  gates: EmergencyGates,
  p: { communityId: string; deviceId: string },
) {
  if (!gates.transmit) throw new Error("Emergency radio mode is not available");
  return http.post(`${base(p.communityId)}/transmit-lease/me`, {
    device_id: p.deviceId,
  });
}

/**
 * Register a scanned gateway online (Task 7): the admin signs its approval for this epoch and wraps
 * the channel key to the gateway's own encryption key. The server checks the gateway's possession
 * proof and the approval; the same two values then go to the gateway over the setup link.
 */
export async function registerGateway(
  http: EmergencyHttp,
  keys: DeviceKeyStore,
  code: {
    gatewayDeviceId: string;
    signingPublicKey: Uint8Array;
    encryptionPublicKey: Uint8Array;
    localLinkFingerprint: Uint8Array;
    challenge: Uint8Array;
    possessionSignature: Uint8Array;
  },
  p: {
    communityId: string;
    epoch: number;
    channelKey: Uint8Array;
    random: RandomBytes;
    /** The release key this admin phone pinned over HTTPS; the server's answer must name the same key. */
    pinnedReleaseKey: Uint8Array;
  },
) {
  const adminAlias = aliases(p.communityId, 0).admin;
  const signedApproval = await keys.sign(
    adminAlias,
    gatewayApprovalMessage({
      communityId: p.communityId,
      gatewayDeviceId: code.gatewayDeviceId,
      epoch: p.epoch,
      signingPublicKey: code.signingPublicKey,
      encryptionPublicKey: code.encryptionPublicKey,
      localLinkFingerprint: code.localLinkFingerprint,
    }),
  );
  const encryptedChannelKey = sealEnvelope(
    code.encryptionPublicKey,
    p.channelKey,
    {
      communityId: p.communityId,
      epoch: p.epoch,
      holderId: code.gatewayDeviceId,
    },
    p.random,
  );
  const registered = await http.post(`${base(p.communityId)}/gateways`, {
    gateway_device_id: code.gatewayDeviceId,
    signing_public_key: b64(code.signingPublicKey),
    encryption_public_key: b64(code.encryptionPublicKey),
    local_link_fingerprint: b64(code.localLinkFingerprint),
    challenge: b64(code.challenge),
    possession_signature: b64(code.possessionSignature),
    signed_approval: b64(signedApproval),
    encrypted_channel_key: b64(encryptedChannelKey),
  });
  // What the gateway checks against its own pinned release key: the backend's signature over this gateway, the
  // epoch's stored admin-key bundle and the region. Refuse here if the server names another release key.
  const releasePublicKey = unb64(String(registered?.release_public_key ?? ""));
  if (!equalBytes(releasePublicKey, p.pinnedReleaseKey))
    throw new Error("The server's release key differs from the pinned one");
  const storedBundle = unb64(String(registered?.signed_admin_key_bundle ?? ""));
  if (storedBundle.length <= 64)
    throw new Error("The server returned no admin key bundle");
  return {
    registered,
    signedApproval,
    encryptedChannelKey,
    signedEnrollment: unb64(String(registered.signed_enrollment)),
    adminKeys: (registered.admin_keys as string[]).map(unb64),
    signedAdminKeyBundle: storedBundle.slice(0, 64),
    releasePublicKey,
    region: String(registered.region_code),
  };
}
