/**
 * The drill's Android storage (Sprint 157, ADR-113): expo-secure-store, already a declared dependency, so the drill
 * adds no package. Unlike `utils/storage.ts`, a failed write rejects instead of being logged and swallowed, which
 * is what lets the drill refuse to acknowledge a check-in it could not store.
 *
 * Keys are namespaced `karmyq.drill.v1.*` (storage.ts) and never collide with the app's token keys.
 */
import * as SecureStore from "expo-secure-store";
import type { DrillKeyValue } from "./storage";

export const secureStoreKeyValue: DrillKeyValue = {
  getItem: (key) => SecureStore.getItemAsync(key),
  setItem: (key, value) => SecureStore.setItemAsync(key, value),
};
