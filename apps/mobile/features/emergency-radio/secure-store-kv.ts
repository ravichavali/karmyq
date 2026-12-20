/** expo-secure-store adapter for the emergency store: every call rejects on failure; nothing is swallowed. */
import * as SecureStore from "expo-secure-store";
import type { EmergencyKeyValue } from "./storage";

export const secureStoreEmergencyKeyValue: EmergencyKeyValue = {
  getItem: (key) => SecureStore.getItemAsync(key),
  setItem: (key, value) => SecureStore.setItemAsync(key, value),
  deleteItem: (key) => SecureStore.deleteItemAsync(key),
};
