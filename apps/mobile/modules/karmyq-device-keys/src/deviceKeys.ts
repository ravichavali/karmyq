/**
 * Sprint 158: the JS face of the in-repo native device-key module (Android Keystore / Secure Enclave).
 * Private keys never reach JS. The native module is loaded lazily and optionally: a build without it
 * (web, Expo Go, the test runner) reports unsupported instead of crashing.
 */
import { requireOptionalNativeModule } from "expo";

interface NativeDeviceKeys {
  isSupported(): boolean;
  generate(alias: string, purpose: "sign" | "agree"): Promise<string>;
  publicKey(alias: string): Promise<string | null>;
  sign(alias: string, messageB64: string): Promise<string>;
  agree(alias: string, peerCompressedB64: string): Promise<string>;
  delete(alias: string): Promise<void>;
}

/** What the emergency flows need from device keys; tests pass a software implementation. */
export interface DeviceKeyStore {
  isSupported(): boolean;
  generate(alias: string, purpose: "sign" | "agree"): Promise<Uint8Array>;
  publicKey(alias: string): Promise<Uint8Array | null>;
  sign(alias: string, message: Uint8Array): Promise<Uint8Array>;
  agree(alias: string, peerPublicKey: Uint8Array): Promise<Uint8Array>;
  delete(alias: string): Promise<void>;
}

const toB64 = (bytes: Uint8Array) => {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
};
const fromB64 = (text: string) =>
  Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

export function nativeDeviceKeyStore(
  load: () => NativeDeviceKeys | null = () =>
    requireOptionalNativeModule<NativeDeviceKeys>("KarmyqDeviceKeys"),
): DeviceKeyStore {
  let native: NativeDeviceKeys | null | undefined;
  const get = () => {
    if (native === undefined) native = load();
    if (!native)
      throw new Error(
        "This device cannot keep emergency keys in secure hardware",
      );
    return native;
  };
  return {
    isSupported: () => {
      try {
        return get().isSupported();
      } catch {
        return false;
      }
    },
    generate: async (alias, purpose) =>
      fromB64(await get().generate(alias, purpose)),
    publicKey: async (alias) => {
      const key = await get().publicKey(alias);
      return key ? fromB64(key) : null;
    },
    sign: async (alias, message) =>
      fromB64(await get().sign(alias, toB64(message))),
    agree: async (alias, peer) =>
      fromB64(await get().agree(alias, toB64(peer))),
    delete: (alias) => get().delete(alias),
  };
}
