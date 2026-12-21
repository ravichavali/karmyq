/**
 * Hermes-safe P-256 primitives for emergency mode (Sprint 158): @noble/* (pure JS, no WebCrypto or Node
 * globals) plus expo-crypto randomness, injected so tests can pass their own.
 *
 * Device private keys live in the secure hardware module (keys/); this file only verifies peers'
 * signatures and opens or seals channel-key envelopes (format: envelopeInfo in @karmyq/shared/emergency).
 */
import { p256 } from "@noble/curves/nist.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { hkdf } from "@noble/hashes/hkdf.js";
import { gcm } from "@noble/ciphers/aes.js";
import type { EmergencyCrypto } from "@/shared/src/emergency";
import { envelopeInfo } from "@/shared/src/emergency";

export type RandomBytes = (length: number) => Uint8Array;

export const nobleEmergencyCrypto: EmergencyCrypto = {
  sha256: (data) => sha256(data),
  verify: (publicKey, message, signature) => {
    try {
      // lowS false: Android Keystore, the Secure Enclave and Node all emit either half of s.
      return p256.verify(signature, message, publicKey, {
        prehash: true,
        lowS: false,
        format: "compact",
      });
    } catch {
      return false;
    }
  },
};

const ENVELOPE_VERSION = 1;
const NONCE_BYTES = 12;

export interface EnvelopeContext {
  communityId: string;
  epoch: number;
  /** The member device or gateway the envelope is wrapped to. */
  holderId: string;
}

function deriveKey(
  sharedX: Uint8Array,
  ephemeralPublic: Uint8Array,
  info: Uint8Array,
): Uint8Array {
  return hkdf(sha256, sharedX, ephemeralPublic, info, 32);
}

/**
 * Wrap a channel key to one holder's encryption public key. Used on the approving admin's device.
 * The ephemeral key is software-only and discarded after use.
 */
export function sealEnvelope(
  recipientPublicKey: Uint8Array,
  plaintext: Uint8Array,
  ctx: EnvelopeContext,
  random: RandomBytes,
): Uint8Array {
  const ephemeralSecret = p256.utils.randomSecretKey(random(48));
  const ephemeralPublic = p256.getPublicKey(ephemeralSecret, true);
  const sharedX = p256
    .getSharedSecret(ephemeralSecret, recipientPublicKey, true)
    .slice(1);
  const info = envelopeInfo(ctx);
  const nonce = random(NONCE_BYTES);
  const sealed = gcm(
    deriveKey(sharedX, ephemeralPublic, info),
    nonce,
    info,
  ).encrypt(plaintext);
  const out = new Uint8Array(1 + 33 + NONCE_BYTES + sealed.length);
  out[0] = ENVELOPE_VERSION;
  out.set(ephemeralPublic, 1);
  out.set(nonce, 34);
  out.set(sealed, 34 + NONCE_BYTES);
  return out;
}

/** Split an envelope; the caller computes the ECDH x-coordinate with the holder's (hardware) key. */
export function parseEnvelope(envelope: Uint8Array): {
  ephemeralPublic: Uint8Array;
  nonce: Uint8Array;
  sealed: Uint8Array;
} {
  if (
    envelope.length < 1 + 33 + NONCE_BYTES + 16 ||
    envelope[0] !== ENVELOPE_VERSION
  )
    throw new Error("malformed envelope");
  return {
    ephemeralPublic: envelope.slice(1, 34),
    nonce: envelope.slice(34, 34 + NONCE_BYTES),
    sealed: envelope.slice(34 + NONCE_BYTES),
  };
}

/** Open an envelope given the ECDH x-coordinate between the holder's key and the envelope's ephemeral key. */
export function openEnvelope(
  envelope: Uint8Array,
  sharedX: Uint8Array,
  ctx: EnvelopeContext,
): Uint8Array {
  const { ephemeralPublic, nonce, sealed } = parseEnvelope(envelope);
  const info = envelopeInfo(ctx);
  return gcm(deriveKey(sharedX, ephemeralPublic, info), nonce, info).decrypt(
    sealed,
  );
}
