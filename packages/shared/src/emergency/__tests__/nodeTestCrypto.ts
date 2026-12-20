/**
 * Test-only P-256 adapter built on Node's crypto. The portable core never imports this; production
 * adapters live in community-service (Node), the gateway (Node) and the mobile app (Hermes).
 */
import {
  createHash,
  createPublicKey,
  generateKeyPairSync,
  ECDH,
  KeyObject,
  sign as nodeSign,
  verify as nodeVerify,
} from 'node:crypto';
import type { EmergencyCrypto, EmergencySigner } from '../types';

const b64u = (bytes: Uint8Array) => Buffer.from(bytes).toString('base64url');

function publicKeyObject(compressed: Uint8Array): KeyObject {
  const raw = ECDH.convertKey(Buffer.from(compressed), 'prime256v1', undefined, undefined, 'uncompressed') as Buffer;
  return createPublicKey({
    key: { kty: 'EC', crv: 'P-256', x: b64u(raw.subarray(1, 33)), y: b64u(raw.subarray(33, 65)) },
    format: 'jwk',
  });
}

export const nodeTestCrypto: EmergencyCrypto = {
  sha256: (data) => new Uint8Array(createHash('sha256').update(data).digest()),
  verify: (publicKey, message, signature) => {
    try {
      return nodeVerify('sha256', message, { key: publicKeyObject(publicKey), dsaEncoding: 'ieee-p1363' }, signature);
    } catch {
      return false;
    }
  },
};

export interface TestKey extends EmergencySigner {
  publicKey: Uint8Array;
}

export function testKey(): TestKey {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const jwk = publicKey.export({ format: 'jwk' });
  const x = Buffer.from(jwk.x as string, 'base64url');
  const y = Buffer.from(jwk.y as string, 'base64url');
  const compressed = new Uint8Array(33);
  compressed[0] = (y[31] & 1) === 1 ? 0x03 : 0x02;
  compressed.set(x, 1);
  return {
    publicKey: compressed,
    sign: (message) => new Uint8Array(nodeSign('sha256', message, { key: privateKey, dsaEncoding: 'ieee-p1363' })),
  };
}
