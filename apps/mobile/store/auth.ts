import { create } from "zustand";
import { storage } from "@/utils/storage";
import { API_CONFIG } from "@/config/api";

interface User {
  id: string;
  email: string;
  name: string;
}

interface AuthState {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  error: string | null;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  checkAuth: () => Promise<void>;
}

const API_URL = API_CONFIG.AUTH_URL;

/**
 * The id of the member signed in on this phone, kept beside the token and removed with it on sign-out
 * or a refused token. Emergency radio mode reads it after a cold start with no internet, when the auth
 * check cannot reach the server, to list only that member's own prepared communities (Sprint 158).
 */
export const SIGNED_IN_USER_KEY = "userId";

/** How long the start-up sign-in check waits for the server before treating it as unreachable. */
export const AUTH_CHECK_TIMEOUT_MS = 15_000;

async function rememberSignedInUser(user: { id: string } | undefined) {
  if (user?.id) await storage.setItem(SIGNED_IN_USER_KEY, String(user.id));
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  token: null,
  isLoading: false,
  error: null,

  login: async (email: string, password: string) => {
    try {
      const response = await fetch(`${API_URL}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Login failed");
      }

      await storage.setItem("token", data.token);
      await rememberSignedInUser(data.user);
      set({ user: data.user, token: data.token });
    } catch (error) {
      console.error("Login error:", error);
      throw error;
    }
  },

  register: async (name: string, email: string, password: string) => {
    try {
      const response = await fetch(`${API_URL}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Registration failed");
      }

      await storage.setItem("token", data.token);
      await rememberSignedInUser(data.user);
      set({ user: data.user, token: data.token });
    } catch (error) {
      console.error("Register error:", error);
      throw error;
    }
  },

  logout: async () => {
    await storage.deleteItem("token");
    await storage.deleteItem(SIGNED_IN_USER_KEY);
    set({ user: null, token: null });
  },

  checkAuth: async () => {
    try {
      const token = await storage.getItem("token");

      if (!token) {
        set({ isLoading: false });
        return;
      }

      // Bounded, so a server that never answers is treated like no network: the token stays and the
      // emergency radio entry on the sign-in screen keeps working (Sprint 158, Codex narrow check).
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), AUTH_CHECK_TIMEOUT_MS);
      let response: Response;
      try {
        response = await fetch(`${API_URL}/auth/verify`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timer);
      }

      if (response.ok) {
        const data = await response.json();
        await rememberSignedInUser(data.user);
        set({ user: data.user, token, isLoading: false });
      } else {
        await storage.deleteItem("token");
        await storage.deleteItem(SIGNED_IN_USER_KEY);
        set({ user: null, token: null, isLoading: false });
      }
    } catch (error) {
      console.error("Auth check error:", error);
      set({ isLoading: false });
    }
  },
}));
