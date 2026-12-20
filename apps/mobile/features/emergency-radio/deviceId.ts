/** This install's emergency device id: random, kept in secure storage, never derived from hardware IDs. */
import * as SecureStore from "expo-secure-store";
import { randomUUID } from "expo-crypto";

const KEY = "karmyq.emergency.v1.device-id";

export async function emergencyDeviceId(): Promise<string> {
  const existing = await SecureStore.getItemAsync(KEY);
  if (existing) return existing;
  const id = randomUUID();
  await SecureStore.setItemAsync(KEY, id);
  return id;
}
