/**
 * Node crypto for the gateway (Sprint 158): P-256 keys, raw 64-byte signatures, ECDH, HKDF and
 * AES-256-GCM for the local link and for opening the gateway's own channel-key envelope.
 */
import {
  createCipheriv,
  createDecipheriv,
  createECDH,
  createHash,
  createPrivateKey,
  createPublicKey,
  diffieHellman,
  ECDH,
  generateKeyPairSync,
  hkdfSync,
  randomBytes,
  sign as nodeSign,
  verify as nodeVerify,
  type KeyObject,
} from 'crypto';
import type { EmergencySigner, LinkCrypto } from '@karmyq/shared/emergency';
import { envelopeInfo } from '@karmyq/shared/emergency';

export function compressPublicKey(key: KeyObject): Uint8Array {
  const jwk = key.export({ format: 'jwk' });
  const x = Buffer.from(jwk.x as string, 'base64url');
  const y = Buffer.from(jwk.y as string, 'base64url');
  const out = new Uint8Array(33);
  out[0] = (y[31] & 1) === 1 ? 3 : 2;
  out.set(x, 1);
  return out;
}

export function publicKeyObject(compressed: Uint8Array): KeyObject {
  const raw = ECDH.convertKey(Buffer.from(compressed), 'prime256v1', undefined, undefined, 'uncompressed') as Buffer;
  return createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: raw.subarray(1, 33).toString('base64url'), y: raw.subarray(33).toString('base64url') }, format: 'jwk' });
}

function aesGcmSeal(key: Uint8Array, nonce: Uint8Array, aad: Uint8Array, plaintext: Uint8Array): Uint8Array {
  const c = createCipheriv('aes-256-gcm', key, nonce);
  c.setAAD(aad);
  return new Uint8Array(Buffer.concat([c.update(plaintext), c.final(), c.getAuthTag()]));
}

function aesGcmOpen(key: Uint8Array, nonce: Uint8Array, aad: Uint8Array, sealed: Uint8Array): Uint8Array {
  if (sealed.length < 16) throw new Error('sealed data too short');
  const d = createDecipheriv('aes-256-gcm', key, nonce);
  d.setAAD(aad);
  d.setAuthTag(Buffer.from(sealed.subarray(sealed.length - 16)));
  return new Uint8Array(Buffer.concat([d.update(sealed.subarray(0, sealed.length - 16)), d.final()]));
}

export const nodeLinkCrypto: LinkCrypto = {
  sha256: (data) => new Uint8Array(createHash('sha256').update(data).digest()),
  verify: (publicKey, message, signature) => {
    try {
      return nodeVerify('sha256', message, { key: publicKeyObject(publicKey), dsaEncoding: 'ieee-p1363' }, signature);
    } catch {
      return false;
    }
  },
  randomBytes: (n) => new Uint8Array(randomBytes(n)),
  ephemeral: () => {
    const ecdh = createECDH('prime256v1');
    ecdh.generateKeys();
    return {
      publicKey: new Uint8Array(ecdh.getPublicKey(undefined, 'compressed')),
      agree: (peer) => new Uint8Array(ecdh.computeSecret(Buffer.from(peer))),
    };
  },
  hkdf: (ikm, salt, info, length) => new Uint8Array(hkdfSync('sha256', ikm, salt, info, length)),
  seal: aesGcmSeal,
  open: aesGcmOpen,
};

/** One of the gateway's own P-256 keys, kept as PKCS#8 PEM in its private state folder. */
export class GatewayKey implements EmergencySigner {
  readonly publicKey: Uint8Array;
  private constructor(private readonly key: KeyObject) {
    this.publicKey = compressPublicKey(createPublicKey(key));
  }

  static generate(): GatewayKey {
    return new GatewayKey(generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey);
  }

  static fromPem(pem: string): GatewayKey {
    const key = createPrivateKey(pem);
    if (key.asymmetricKeyType !== 'ec' || key.asymmetricKeyDetails?.namedCurve !== 'prime256v1') throw new Error('gateway key is not P-256');
    return new GatewayKey(key);
  }

  toPem(): string {
    return this.key.export({ format: 'pem', type: 'pkcs8' }).toString();
  }

  sign(message: Uint8Array): Uint8Array {
    return new Uint8Array(nodeSign('sha256', message, { key: this.key, dsaEncoding: 'ieee-p1363' }));
  }

  /** ECDH x-coordinate with a peer key. */
  agree(peerPublicKey: Uint8Array): Uint8Array {
    return new Uint8Array(diffieHellman({ privateKey: this.key, publicKey: publicKeyObject(peerPublicKey) }));
  }
}

/**
 * Open the channel-key envelope an admin wrapped to this gateway's encryption key. Same format as the
 * phone's (apps/mobile/features/emergency-radio/crypto.ts): 0x01 || ephemeral(33) || nonce(12) || ct+tag.
 */
export function openGatewayEnvelope(envelope: Uint8Array, encryptionKey: GatewayKey, ctx: { communityId: string; epoch: number; holderId: string }): Uint8Array {
  if (envelope.length < 1 + 33 + 12 + 16 || envelope[0] !== 1) throw new Error('malformed envelope');
  const ephemeral = envelope.subarray(1, 34);
  const info = envelopeInfo(ctx);
  const key = new Uint8Array(hkdfSync('sha256', encryptionKey.agree(ephemeral), ephemeral, info, 32));
  return aesGcmOpen(key, envelope.subarray(34, 46), info, envelope.subarray(46));
}
