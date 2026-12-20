/** The local link's primitives on @noble/* (Hermes-safe), for the phone side of the gateway link. */
import { p256 } from "@noble/curves/nist.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { hkdf } from "@noble/hashes/hkdf.js";
import { gcm } from "@noble/ciphers/aes.js";
import type { LinkCrypto } from "@/shared/src/emergency";
import { nobleEmergencyCrypto, type RandomBytes } from "../crypto";

export function nobleLinkCrypto(random: RandomBytes): LinkCrypto {
  return {
    ...nobleEmergencyCrypto,
    randomBytes: random,
    ephemeral: () => {
      const secret = p256.utils.randomSecretKey(random(48));
      return {
        publicKey: p256.getPublicKey(secret, true),
        agree: (peer) => p256.getSharedSecret(secret, peer, true).slice(1),
      };
    },
    hkdf: (ikm, salt, info, length) => hkdf(sha256, ikm, salt, info, length),
    seal: (key, nonce, aad, plaintext) =>
      gcm(key, nonce, aad).encrypt(plaintext),
    open: (key, nonce, aad, sealed) => gcm(key, nonce, aad).decrypt(sealed),
  };
}
