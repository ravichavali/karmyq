/**
 * The backend release-signing key that signs transmit leases (Sprint 158).
 *
 * It is read only from one fixed, read-only secret mount. The path is a constant on purpose: an
 * environment-selected path would let configuration point the service at any file (CodeQL path
 * injection), and a database row or a log is never a place for it. A missing, unreadable or malformed
 * key means no lease can be issued; the service still starts, because emergency mode is gated off.
 *
 * Planned rotation: the operator mounts the new key and, at the fixed transition path, a JSON record
 * `{ "old_public_key", "new_public_key", "signature" }` (base64) in which the old key signs
 * releaseKeyTransitionMessage(). Clients that pinned the old key accept the new one only through that
 * record; any other change fails closed on the client.
 */
import { createPrivateKey, createPublicKey, KeyObject, sign as nodeSign } from 'crypto';
import { readFileSync } from 'fs';
import { equalBytes, keyId, releaseKeyTransitionMessage, toHex, type EmergencySigner } from '@karmyq/shared/emergency';
import { compressP256, nodeEmergencyCrypto } from './emergencyCrypto';

export const RELEASE_KEY_PATH = '/run/secrets/karmyq-emergency-release-signing-key';
export const RELEASE_KEY_TRANSITION_PATH = '/run/secrets/karmyq-emergency-release-key-transition';

export interface ReleaseKey extends EmergencySigner {
  publicKey: Uint8Array;
  keyId: string;
  transition: ReleaseKeyTransition | null;
}

export interface ReleaseKeyTransition {
  oldPublicKey: Uint8Array;
  newPublicKey: Uint8Array;
  signature: Uint8Array;
}

type ReadFile = (path: string) => string;
const defaultRead: ReadFile = (path) => readFileSync(path, 'utf8');

function parsePrivateKey(pem: string): KeyObject | null {
  try {
    const key = createPrivateKey(pem);
    if (key.asymmetricKeyType !== 'ec' || key.asymmetricKeyDetails?.namedCurve !== 'prime256v1') return null;
    return key;
  } catch {
    return null;
  }
}

function parseTransition(text: string, publicKey: Uint8Array): ReleaseKeyTransition | null {
  try {
    const raw = JSON.parse(text);
    const t = {
      oldPublicKey: new Uint8Array(Buffer.from(String(raw.old_public_key), 'base64')),
      newPublicKey: new Uint8Array(Buffer.from(String(raw.new_public_key), 'base64')),
      signature: new Uint8Array(Buffer.from(String(raw.signature), 'base64')),
    };
    if (!equalBytes(t.newPublicKey, publicKey)) return null;
    const ok = nodeEmergencyCrypto.verify(t.oldPublicKey, releaseKeyTransitionMessage(t), t.signature);
    return ok ? t : null;
  } catch {
    return null;
  }
}

/**
 * Load the release key. `read` is injectable for tests only; production always reads the fixed paths.
 * Returns null when the key is missing or not a P-256 private key.
 */
export function loadReleaseKey(read: ReadFile = defaultRead): ReleaseKey | null {
  let pem: string;
  try {
    pem = read(RELEASE_KEY_PATH);
  } catch {
    return null;
  }
  const privateKey = parsePrivateKey(pem);
  if (!privateKey) return null;
  const publicKey = compressP256(createPublicKey(privateKey));
  let transition: ReleaseKeyTransition | null = null;
  try {
    transition = parseTransition(read(RELEASE_KEY_TRANSITION_PATH), publicKey);
  } catch {
    transition = null;
  }
  return {
    publicKey,
    keyId: toHex(keyId(nodeEmergencyCrypto, publicKey)),
    transition,
    sign: (message) => new Uint8Array(nodeSign('sha256', message, { key: privateKey, dsaEncoding: 'ieee-p1363' })),
  };
}
