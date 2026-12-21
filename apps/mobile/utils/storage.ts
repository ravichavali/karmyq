import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";

/**
 * Cross-platform secure storage utility
 * Uses expo-secure-store on iOS/Android, localStorage on web
 */

const isWeb = Platform.OS === "web";

export const storage = {
  async getItem(key: string): Promise<string | null> {
    try {
      if (isWeb) {
        // Use localStorage on web
        return typeof window !== "undefined" ? localStorage.getItem(key) : null;
      } else {
        // Use SecureStore on native
        return await SecureStore.getItemAsync(key);
      }
    } catch (error) {
      console.error(`Error getting item ${key}:`, error);
      return null;
    }
  },

  async setItem(key: string, value: string): Promise<void> {
    try {
      if (isWeb) {
        // Use localStorage on web
        if (typeof window !== "undefined") {
          localStorage.setItem(key, value);
        }
      } else {
        // Use SecureStore on native
        await SecureStore.setItemAsync(key, value);
      }
    } catch (error) {
      console.error(`Error setting item ${key}:`, error);
    }
  },

  async deleteItem(key: string): Promise<void> {
    try {
      if (isWeb) {
        // Use localStorage on web
        if (typeof window !== "undefined") {
          localStorage.removeItem(key);
        }
      } else {
        // Use SecureStore on native
        await SecureStore.deleteItemAsync(key);
      }
    } catch (error) {
      console.error(`Error deleting item ${key}:`, error);
    }
  },
};

/**
 * The same storage, but every call rejects when the platform store fails instead of logging and carrying
 * on. The signed-in identity is saved with it, so a failed write can be undone and a failed read is never
 * taken for "nobody is signed in" (Sprint 158, Codex seventh narrow check).
 */
export const strictStorage = {
  async getItem(key: string): Promise<string | null> {
    if (isWeb)
      return typeof window !== "undefined" ? localStorage.getItem(key) : null;
    return SecureStore.getItemAsync(key);
  },

  async setItem(key: string, value: string): Promise<void> {
    if (isWeb) {
      if (typeof window !== "undefined") localStorage.setItem(key, value);
      return;
    }
    await SecureStore.setItemAsync(key, value);
  },

  async deleteItem(key: string): Promise<void> {
    if (isWeb) {
      if (typeof window !== "undefined") localStorage.removeItem(key);
      return;
    }
    await SecureStore.deleteItemAsync(key);
  },
};
