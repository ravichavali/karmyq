/**
 * Node P-256 adapter for the portable emergency core (`@karmyq/shared/emergency`). Keys on the wire are
 * SEC1 compressed (33 bytes) and signatures raw r||s (64 bytes), ECDSA over SHA-256.
 */
import { createHash, createPublicKey, ECDH, KeyObject, verify as nodeVerify } from 'crypto';
import type { EmergencyCrypto } from '@karmyq/shared/emergency';

const b64u = (bytes: Uint8Array) => Buffer.from(bytes).toString('base64url');

/** A KeyObject for a compressed P-256 public key, or null if the bytes are not a point on the curve. */
export function p256PublicKey(compressed: Uint8Array): KeyObject | null {
  if (compressed.length !== 33 || (compressed[0] !== 0x02 && compressed[0] !== 0x03)) return null;
  try {
    const raw = ECDH.convertKey(Buffer.from(compressed), 'prime256v1', undefined, undefined, 'uncompressed') as Buffer;
    return createPublicKey({
      key: { kty: 'EC', crv: 'P-256', x: b64u(raw.subarray(1, 33)), y: b64u(raw.subarray(33, 65)) },
      format: 'jwk',
    });
  } catch {
    return null;
  }
}

/** Compressed form of a P-256 public KeyObject. */
export function compressP256(key: KeyObject): Uint8Array {
  const jwk = key.export({ format: 'jwk' });
  const x = Buffer.from(jwk.x as string, 'base64url');
  const y = Buffer.from(jwk.y as string, 'base64url');
  const out = new Uint8Array(33);
  out[0] = (y[31] & 1) === 1 ? 0x03 : 0x02;
  out.set(x, 1);
  return out;
}

export const isP256PublicKey = (bytes: Uint8Array): boolean => p256PublicKey(bytes) !== null;

export const nodeEmergencyCrypto: EmergencyCrypto = {
  sha256: (data) => new Uint8Array(createHash('sha256').update(data).digest()),
  verify: (publicKey, message, signature) => {
    const key = p256PublicKey(publicKey);
    if (!key || signature.length !== 64) return false;
    try {
      return nodeVerify('sha256', message, { key, dsaEncoding: 'ieee-p1363' }, signature);
    } catch {
      return false;
    }
  },
};
