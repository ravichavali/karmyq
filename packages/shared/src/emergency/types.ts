/**
 * Injected capabilities for the portable emergency core. The core never reaches a platform crypto
 * API itself, so the same code runs in Hermes (phones), Node (community-service, gateway) and Jest.
 *
 * Keys are P-256. Public keys are SEC1 compressed (33 bytes); signatures are raw r||s (64 bytes),
 * ECDSA over SHA-256 of the signed bytes.
 */
export interface EmergencyCrypto {
  sha256(data: Uint8Array): Uint8Array;
  verify(publicKey: Uint8Array, message: Uint8Array, signature: Uint8Array): boolean;
}

export interface EmergencySigner {
  sign(message: Uint8Array): Uint8Array | Promise<Uint8Array>;
}
