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

/**
 * Ask the server whether the token is still good, reading the whole reply within `ms`. Resolves with
 * ok false only when the auth service refuses the token (401 or 403); rejects on a network failure, any
 * other HTTP failure, or when the time runs out.
 */
export async function verifyWithin(
  token: string,
  ms: number,
): Promise<{ ok: true; data: any } | { ok: false }> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timedOut = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error("The sign-in check timed out"));
    }, ms);
  });
  const ask = async () => {
    const response = await fetch(`${API_URL}/auth/verify`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
    });
    // Only the auth service's refusal of the token signs the phone out. Any other failure, such as a
    // proxy's 503 or a server error, counts as no network (Codex fourth narrow check).
    if (response.status === 401 || response.status === 403)
      return { ok: false as const };
    if (!response.ok)
      throw new Error(`The sign-in check failed (${response.status})`);
    return { ok: true as const, data: authBody(await response.json()) };
  };
  const asking = ask();
  // A request still running when the time runs out is aborted; its late failure is expected.
  asking.catch(() => undefined);
  try {
    return await Promise.race([asking, timedOut]);
  } finally {
    clearTimeout(timer);
  }
}

/** The auth service wraps its answers as { success, data } (packages/shared sendSuccess). */
export function authBody(json: any): any {
  return json && typeof json === "object" && "success" in json && "data" in json
    ? json.data
    : json;
}

/**
 * The signed-in member in a login or registration answer ({ user, token }) or a verify answer
 * ({ valid, userId, email }). Null when the answer names no member.
 */
export function userFrom(body: any): User | null {
  if (body?.user?.id)
    return {
      id: String(body.user.id),
      email: String(body.user.email ?? ""),
      name: String(body.user.name ?? ""),
    };
  if (body?.userId)
    return {
      id: String(body.userId),
      email: String(body.email ?? ""),
      name: String(body.name ?? ""),
    };
  return null;
}

async function rememberSignedInUser(user: { id: string } | null | undefined) {
  if (user?.id) await storage.setItem(SIGNED_IN_USER_KEY, String(user.id));
}

/**
 * Every sign-in, registration, sign-out and start-up check takes a new number when it starts. Only the
 * newest one may change who is signed in, in storage or in memory, so a slow start-up check or a slow
 * sign-in that finishes after a newer one is ignored (Sprint 158, Codex fifth narrow check).
 */
let authGeneration = 0;
let authWrites: Promise<unknown> = Promise.resolve();

/** A new number for an auth action that is starting; it makes every older action out of date. */
function startAuthAction(): number {
  authGeneration += 1;
  return authGeneration;
}

/**
 * Apply an action's changes to storage and memory only if no newer action has started. Changes run one
 * at a time, so one action's storage writes never interleave with another's. Resolves false, changing
 * nothing, when the action is out of date.
 */
function applyIfCurrent(
  generation: number,
  apply: () => Promise<void>,
): Promise<boolean> {
  const run = authWrites.then(async () => {
    if (generation !== authGeneration) return false;
    await apply();
    return true;
  });
  authWrites = run.catch(() => undefined);
  return run;
}

/** Thrown by a sign-in or registration that a newer sign-in, registration or sign-out replaced. */
export class AuthActionReplaced extends Error {
  constructor() {
    super("A newer sign-in or sign-out replaced this one");
    this.name = "AuthActionReplaced";
  }
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  token: null,
  isLoading: false,
  error: null,

  login: async (email: string, password: string) => {
    const generation = startAuthAction();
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

      // The answer is wrapped as { success, data: { user, token } } (Sprint 158 fix: read inside it).
      const body = authBody(data);
      const user = userFrom(body);
      if (!body?.token || !user)
        throw new Error("Unexpected answer from the server");
      const applied = await applyIfCurrent(generation, async () => {
        await storage.setItem("token", body.token);
        await rememberSignedInUser(user);
        set({ user, token: body.token });
      });
      if (!applied) throw new AuthActionReplaced();
    } catch (error) {
      if (!(error instanceof AuthActionReplaced))
        console.error("Login error:", error);
      throw error;
    }
  },

  register: async (name: string, email: string, password: string) => {
    const generation = startAuthAction();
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

      // The answer is wrapped as { success, data: { user, token } } (Sprint 158 fix: read inside it).
      const body = authBody(data);
      const user = userFrom(body);
      if (!body?.token || !user)
        throw new Error("Unexpected answer from the server");
      const applied = await applyIfCurrent(generation, async () => {
        await storage.setItem("token", body.token);
        await rememberSignedInUser(user);
        set({ user, token: body.token });
      });
      if (!applied) throw new AuthActionReplaced();
    } catch (error) {
      if (!(error instanceof AuthActionReplaced))
        console.error("Register error:", error);
      throw error;
    }
  },

  logout: async () => {
    const generation = startAuthAction();
    await applyIfCurrent(generation, async () => {
      await storage.deleteItem("token");
      await storage.deleteItem(SIGNED_IN_USER_KEY);
      set({ user: null, token: null });
    });
  },

  checkAuth: async () => {
    const generation = startAuthAction();
    try {
      const token = await storage.getItem("token");

      if (!token) {
        set({ isLoading: false });
        return;
      }

      // Bounded from the request to the last byte of the reply, so a server that never answers or
      // stalls its reply is treated like no network: the token stays and the emergency radio entry on
      // the sign-in screen keeps working (Sprint 158, Codex narrow checks).
      const reply = await verifyWithin(token, AUTH_CHECK_TIMEOUT_MS);

      // A sign-in, registration or sign-out that started while this check waited is newer: the check's
      // answer is about the old token, so it changes nothing (Codex fifth narrow check).
      if (reply.ok) {
        const user = userFrom(reply.data);
        if (!user) throw new Error("The sign-in check named no member");
        await applyIfCurrent(generation, async () => {
          await rememberSignedInUser(user);
          set({ user, token });
        });
      } else {
        await applyIfCurrent(generation, async () => {
          await storage.deleteItem("token");
          await storage.deleteItem(SIGNED_IN_USER_KEY);
          set({ user: null, token: null });
        });
      }
      set({ isLoading: false });
    } catch (error) {
      console.error("Auth check error:", error);
      set({ isLoading: false });
    }
  },
}));
