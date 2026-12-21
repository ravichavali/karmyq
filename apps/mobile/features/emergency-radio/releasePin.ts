/** Keep the pinned backend release key across launches; a change needs the old key's signed transition. */
import * as SecureStore from "expo-secure-store";
import { fromHex, toHex } from "@/shared/src/emergency";
import { pinReleaseKey } from "./provisioning/flows";

const KEY = "karmyq.emergency.v1.release-key";

export async function pinnedReleaseKey(
  served: Parameters<typeof pinReleaseKey>[1],
): Promise<Uint8Array> {
  const stored = await SecureStore.getItemAsync(KEY);
  const key = pinReleaseKey(stored ? fromHex(stored) : null, served);
  if (toHex(key) !== stored) await SecureStore.setItemAsync(KEY, toHex(key));
  return key;
}

/** The release key pinned on an earlier online visit, for use with no internet; null if never pinned. */
export async function storedReleaseKey(): Promise<Uint8Array | null> {
  const stored = await SecureStore.getItemAsync(KEY);
  return stored ? fromHex(stored) : null;
}
