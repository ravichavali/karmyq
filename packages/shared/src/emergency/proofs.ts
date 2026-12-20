/**
 * Exact bytes that devices sign during online preparation (Sprint 158). Phones, the gateway and
 * community-service build them with these functions, so a signature made on one verifies on the other.
 * Each starts with its own context string, so no proof can be replayed as another kind of proof or as
 * a radio frame.
 */
import { ascii, concat, u16, u32, uuidToBytes } from './bytes';
import { PUBLIC_KEY_BYTES } from './constants';

function key(bytes: Uint8Array, what: string): Uint8Array {
  if (bytes.length !== PUBLIC_KEY_BYTES) throw new Error(`${what} must be ${PUBLIC_KEY_BYTES} bytes`);
  return bytes;
}

/** An admin device proves it holds the private key for the public key it registers. */
export function adminKeyPossessionMessage(p: {
  communityId: string; userId: string; deviceId: string; signingPublicKey: Uint8Array; issuedAt: number;
}): Uint8Array {
  return concat(ascii('karmyq-emergency-admin-key-v1'), uuidToBytes(p.communityId), uuidToBytes(p.userId),
    uuidToBytes(p.deviceId), key(p.signingPublicKey, 'admin signing key'), u32(p.issuedAt));
}

/** A member consents, for one epoch, to join emergency mode with this device's two public keys. */
export function memberConsentMessage(p: {
  communityId: string; userId: string; deviceId: string; epoch: number;
  signingPublicKey: Uint8Array; encryptionPublicKey: Uint8Array; consentedAt: number;
}): Uint8Array {
  return concat(ascii('karmyq-emergency-consent-v1'), uuidToBytes(p.communityId), uuidToBytes(p.userId),
    uuidToBytes(p.deviceId), u32(p.epoch), key(p.signingPublicKey, 'member signing key'),
    key(p.encryptionPublicKey, 'member encryption key'), u32(p.consentedAt));
}

/** The list of admin device keys members trust offline for one epoch, signed by an admin device. */
export function adminKeyBundleMessage(p: { communityId: string; epoch: number; adminKeys: Uint8Array[] }): Uint8Array {
  if (p.adminKeys.length < 2 || p.adminKeys.length > 16) throw new Error('admin key bundle needs 2 to 16 keys');
  return concat(ascii('karmyq-emergency-admin-bundle-v1'), uuidToBytes(p.communityId), u32(p.epoch),
    Uint8Array.of(p.adminKeys.length), ...p.adminKeys.map((k) => key(k, 'admin key')));
}

/** A gateway proves possession of the keys its setup QR shows, over the QR's one-time challenge. */
export function gatewayPossessionMessage(p: {
  communityId: string; gatewayDeviceId: string; signingPublicKey: Uint8Array; encryptionPublicKey: Uint8Array;
  localLinkFingerprint: Uint8Array; challenge: Uint8Array;
}): Uint8Array {
  if (p.localLinkFingerprint.length !== 32) throw new Error('local link fingerprint must be 32 bytes');
  if (p.challenge.length !== 16) throw new Error('challenge must be 16 bytes');
  return concat(ascii('karmyq-emergency-gateway-possession-v1'), uuidToBytes(p.communityId), uuidToBytes(p.gatewayDeviceId),
    key(p.signingPublicKey, 'gateway signing key'), key(p.encryptionPublicKey, 'gateway encryption key'),
    p.localLinkFingerprint, p.challenge);
}

/** A live admin's device approves one gateway for one epoch. */
export function gatewayApprovalMessage(p: {
  communityId: string; gatewayDeviceId: string; epoch: number; signingPublicKey: Uint8Array;
  encryptionPublicKey: Uint8Array; localLinkFingerprint: Uint8Array;
}): Uint8Array {
  if (p.localLinkFingerprint.length !== 32) throw new Error('local link fingerprint must be 32 bytes');
  return concat(ascii('karmyq-emergency-gateway-approval-v1'), uuidToBytes(p.communityId), uuidToBytes(p.gatewayDeviceId),
    u32(p.epoch), key(p.signingPublicKey, 'gateway signing key'), key(p.encryptionPublicKey, 'gateway encryption key'),
    p.localLinkFingerprint);
}

/**
 * The backend, with its release-signing key, vouches for one gateway in one epoch: its keys, the exact
 * admin-key bundle of that epoch (by SHA-256 digest) and the community's region. A gateway checks this
 * against the release key its operator pinned, so whoever scans the setup code cannot bring their own
 * admin or release keys.
 */
export function gatewayEnrollmentMessage(p: {
  communityId: string; gatewayDeviceId: string; epoch: number; signingPublicKey: Uint8Array; encryptionPublicKey: Uint8Array;
  localLinkFingerprint: Uint8Array; adminKeyBundleDigest: Uint8Array; regionCode: string;
}): Uint8Array {
  if (p.localLinkFingerprint.length !== 32) throw new Error('local link fingerprint must be 32 bytes');
  if (p.adminKeyBundleDigest.length !== 32) throw new Error('admin key bundle digest must be 32 bytes');
  if (!/^[A-Z0-9_]{2,16}$/.test(p.regionCode)) throw new Error('region code must be a LoRa region name');
  return concat(ascii('karmyq-emergency-gateway-enrollment-v1'), uuidToBytes(p.communityId), uuidToBytes(p.gatewayDeviceId), u32(p.epoch),
    key(p.signingPublicKey, 'gateway signing key'), key(p.encryptionPublicKey, 'gateway encryption key'), p.localLinkFingerprint,
    p.adminKeyBundleDigest, u16(p.regionCode.length), ascii(p.regionCode));
}

/** The old backend release key vouches for its successor (planned rotation). */
export function releaseKeyTransitionMessage(p: { oldPublicKey: Uint8Array; newPublicKey: Uint8Array }): Uint8Array {
  return concat(ascii('karmyq-emergency-release-transition-v1'), key(p.oldPublicKey, 'old release key'),
    key(p.newPublicKey, 'new release key'));
}

/**
 * Associated data and key-derivation info for a channel-key envelope wrapped to one holder (a member
 * device or a gateway) for one epoch. The envelope itself is
 *   0x01 || ephemeral P-256 public key (33) || nonce (12) || AES-256-GCM ciphertext and tag,
 * with key = HKDF-SHA256(ECDH x-coordinate, salt = ephemeral public key, info = this, 32 bytes) and
 * this as the GCM associated data. Phones (noble) and the gateway (Node crypto) implement it identically.
 */
export function envelopeInfo(p: { communityId: string; epoch: number; holderId: string }): Uint8Array {
  return concat(ascii('karmyq-emergency-envelope-v1'), uuidToBytes(p.communityId), u32(p.epoch), uuidToBytes(p.holderId));
}
