import { create } from "zustand";
import { strictStorage } from "@/utils/storage";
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
  /**
   * Goes up each time a sign-in, registration, sign-out or start-up check changes who is signed in, also
   * when the stored member is removed while no one was signed in on screen (an offline cold start whose
   * token is then refused). Screens that read the stored member watch it (Codex sixth narrow check).
   */
  identityRevision: number;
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

/**
 * Who is signed in on this phone, in storage: the token and the remembered member id, written and removed
 * together. Emergency radio mode reads the member id after an offline cold start (Sprint 158).
 */
type StoredIdentity = { token: string | null; userId: string | null };

/**
 * Every sign-in, registration, sign-out and start-up check takes a new number when it starts. Only the
 * newest one may change who is signed in, in storage or in memory (Sprint 158, Codex fifth and sixth
 * narrow checks).
 */
let authGeneration = 0;
let authQueue: Promise<unknown> = Promise.resolve();
/** Goes up each time a commit starts writing storage, kept or put back. */
let identityWrites = 0;

/** A new number for an auth action that is starting; it makes every older action out of date. */
function startAuthAction(): number {
  authGeneration += 1;
  return authGeneration;
}

function isNewest(generation: number): boolean {
  return generation === authGeneration;
}

/** Run `step` alone, after every read or commit of the stored identity already under way. */
function serialized<T>(step: () => Promise<T>): Promise<T> {
  const run = authQueue.then(step);
  authQueue = run.catch(() => undefined);
  return run;
}

// The identity is read and written with strictStorage, which rejects on a platform failure; the app's
// usual storage logs and carries on, which would hide a failed write from the put-back below and read a
// failed read as nobody signed in (Codex seventh narrow check).
async function readIdentity(): Promise<StoredIdentity> {
  const [token, userId] = await Promise.all([
    strictStorage.getItem("token"),
    strictStorage.getItem(SIGNED_IN_USER_KEY),
  ]);
  return { token, userId };
}

async function writeIdentity(next: StoredIdentity): Promise<void> {
  const entries: [string, string | null][] = [
    ["token", next.token],
    [SIGNED_IN_USER_KEY, next.userId],
  ];
  for (const [key, value] of entries) {
    if (value === null) await strictStorage.deleteItem(key);
    else await strictStorage.setItem(key, value);
  }
}

/**
 * Who is signed in on this phone, and how many times the stored identity has been written, read together
 * after every commit under way, so a reader never sees half of one. The member is the stored member id
 * when a token is stored beside it (after an offline cold start no one is signed in on screen, but this
 * member still is on the phone), and null when either is missing or storage cannot be read.
 *
 * `writes` changes whenever the stored identity was written, even if the write was then put back. Work
 * that sends requests with the stored token and saves or forgets something under one member takes one
 * snapshot before it starts, uses that snapshot's member, and checks `writes` again before it saves:
 * requests read the token one by one, so a changed count means some may have carried another member's
 * token (Codex sixth and seventh narrow checks).
 */
export interface SignedInSnapshot {
  member: string | null;
  writes: number;
  /** True when storage could not be read; `member` is then null without meaning that no one is signed in. */
  unreadable?: true;
}

export function signedInSnapshot(): Promise<SignedInSnapshot> {
  return serialized(async () => {
    const writes = identityWrites;
    try {
      const { token, userId } = await readIdentity();
      return { member: token && userId ? userId : null, writes };
    } catch {
      return { member: null, writes, unreadable: true };
    }
  });
}

/**
 * Commit a new stored identity, then publish it in memory, as one unit and only for the newest action.
 * - A newer action started before the commit: nothing is written; resolves false.
 * - A newer action started while storage was being written, or a write failed: the stored identity is
 *   put back as it was and nothing is published; resolves false, or rejects with the write's error.
 * - Otherwise memory is published right after the last check, with nothing awaited in between, and it
 *   resolves true: the action was the newest when it changed anything a reader can see, and any newer
 *   action commits after it.
 */
function commitIdentity(
  generation: number,
  next: StoredIdentity,
  publish: () => void,
): Promise<boolean> {
  return serialized(async () => {
    if (!isNewest(generation)) return false;
    const before = await readIdentity();
    identityWrites += 1;
    try {
      await writeIdentity(next);
    } catch (error) {
      await writeIdentity(before).catch(() => undefined);
      throw error;
    }
    if (!isNewest(generation)) {
      await writeIdentity(before);
      return false;
    }
    publish();
    return true;
  });
}

/** Thrown by a sign-in or registration that a newer sign-in, registration or sign-out replaced. */
export class AuthActionReplaced extends Error {
  constructor() {
    super("A newer sign-in or sign-out replaced this one");
    this.name = "AuthActionReplaced";
  }
}

type SetAuth = (
  partial: Partial<AuthState> | ((state: AuthState) => Partial<AuthState>),
) => void;

/** Publish a committed identity in memory; the revision tells screens that read storage to read again. */
function published(
  set: SetAuth,
  user: User | null,
  token: string | null,
): () => void {
  return () =>
    set((state) => ({
      user,
      token,
      identityRevision: state.identityRevision + 1,
    }));
}

/**
 * Sign in or register. The answer is wrapped as { success, data: { user, token } }. If a newer sign-in,
 * registration or sign-out starts before this one commits, it changes nothing and rejects with
 * AuthActionReplaced, also when its request failed: the newer action decides what the member sees.
 */
async function signIn(
  set: SetAuth,
  path: "login" | "register",
  payload: Record<string, string>,
  failure: string,
): Promise<void> {
  const generation = startAuthAction();
  try {
    const response = await fetch(`${API_URL}/auth/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || failure);
    const body = authBody(data);
    const user = userFrom(body);
    if (!body?.token || !user)
      throw new Error("Unexpected answer from the server");
    const committed = await commitIdentity(
      generation,
      { token: body.token, userId: user.id },
      published(set, user, body.token),
    );
    if (!committed) throw new AuthActionReplaced();
  } catch (error) {
    if (error instanceof AuthActionReplaced || !isNewest(generation))
      throw error instanceof AuthActionReplaced
        ? error
        : new AuthActionReplaced();
    console.error(`${path} error:`, error);
    throw error;
  }
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  token: null,
  isLoading: false,
  error: null,
  identityRevision: 0,

  login: (email: string, password: string) =>
    signIn(set, "login", { email, password }, "Login failed"),

  register: (name: string, email: string, password: string) =>
    signIn(set, "register", { name, email, password }, "Registration failed"),

  logout: async () => {
    const generation = startAuthAction();
    await commitIdentity(
      generation,
      { token: null, userId: null },
      published(set, null, null),
    );
  },

  checkAuth: async () => {
    const generation = startAuthAction();
    try {
      // Read what the last committed action left, never half of a commit still under way.
      const { token } = await serialized(readIdentity);

      if (!token || !isNewest(generation)) {
        set({ isLoading: false });
        return;
      }

      // Bounded from the request to the last byte of the reply, so a server that never answers or
      // stalls its reply is treated like no network: the token stays and the emergency radio entry on
      // the sign-in screen keeps working (Sprint 158, Codex narrow checks).
      const reply = await verifyWithin(token, AUTH_CHECK_TIMEOUT_MS);

      // A sign-in, registration or sign-out that started while this check waited is newer: the check's
      // answer is about the old token, so it changes nothing (Codex fifth and sixth narrow checks).
      if (reply.ok) {
        const user = userFrom(reply.data);
        if (!user) throw new Error("The sign-in check named no member");
        await commitIdentity(
          generation,
          { token, userId: user.id },
          published(set, user, token),
        );
      } else {
        await commitIdentity(
          generation,
          { token: null, userId: null },
          published(set, null, null),
        );
      }
      set({ isLoading: false });
    } catch (error) {
      console.error("Auth check error:", error);
      set({ isLoading: false });
    }
  },
}));
