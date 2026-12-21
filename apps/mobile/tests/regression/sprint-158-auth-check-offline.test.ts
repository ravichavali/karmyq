/**
 * Sprint 158 (Codex third narrow check): the start-up sign-in check is bounded from the request to the
 * last byte of the reply. A server that sends headers and then stalls is treated like no network: the
 * token and the remembered member stay, so emergency radio mode still knows who is signed in here.
 */
import { readFileSync } from "fs";
import { join } from "path";
import {
  AUTH_CHECK_TIMEOUT_MS,
  AuthActionReplaced,
  useAuthStore,
  verifyWithin,
} from "@/store/auth";

const mockStore = new Map<string, string>();
jest.mock("@/utils/storage", () => ({
  storage: {
    getItem: async (k: string) => mockStore.get(k) ?? null,
    setItem: async (k: string, v: string) => {
      mockStore.set(k, v);
    },
    deleteItem: async (k: string) => {
      mockStore.delete(k);
    },
  },
}));
jest.mock("@/config/api", () => ({
  API_CONFIG: { AUTH_URL: "https://auth.invalid" },
}));

const realFetch = global.fetch;

beforeEach(() => {
  mockStore.clear();
  mockStore.set("token", "t");
  mockStore.set("userId", "u1");
  useAuthStore.setState({ user: null, token: null, isLoading: false });
  jest.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  global.fetch = realFetch;
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe("start-up sign-in check with a stalled server (Codex third narrow check)", () => {
  it("gives up when the reply body stalls, and keeps the token and the remembered member", async () => {
    jest.useFakeTimers();
    // Headers arrive at once; the body never does.
    global.fetch = jest.fn(async () => ({
      ok: true,
      json: () => new Promise(() => undefined),
    })) as unknown as typeof fetch;
    const checking = useAuthStore.getState().checkAuth();
    await jest.advanceTimersByTimeAsync(AUTH_CHECK_TIMEOUT_MS + 1);
    await checking;
    expect(useAuthStore.getState()).toMatchObject({
      user: null,
      isLoading: false,
    });
    expect(mockStore.get("token")).toBe("t");
    expect(mockStore.get("userId")).toBe("u1");
  });

  it("gives up when the server never answers at all", async () => {
    jest.useFakeTimers();
    global.fetch = jest.fn(
      () => new Promise(() => undefined),
    ) as unknown as typeof fetch;
    const check = verifyWithin("t", 1000);
    const settled = expect(check).rejects.toThrow(/timed out/);
    await jest.advanceTimersByTimeAsync(1001);
    await settled;
  });

  it.each([[401], [403]])(
    "the auth service's refusal (%i) removes the token and the remembered member",
    async (status) => {
      global.fetch = jest.fn(async () => ({
        ok: false,
        status,
        json: async () => ({}),
      })) as unknown as typeof fetch;
      await useAuthStore.getState().checkAuth();
      expect(mockStore.has("token")).toBe(false);
      expect(mockStore.has("userId")).toBe(false);
    },
  );

  it.each([[500], [502], [503], [504]])(
    "a %i is treated like no network: the token and the remembered member stay (Codex fourth narrow check)",
    async (status) => {
      global.fetch = jest.fn(async () => ({
        ok: false,
        status,
        json: async () => ({}),
      })) as unknown as typeof fetch;
      await useAuthStore.getState().checkAuth();
      expect(mockStore.get("token")).toBe("t");
      expect(mockStore.get("userId")).toBe("u1");
      expect(useAuthStore.getState().isLoading).toBe(false);
    },
  );

  it("reads the member from the auth service's wrapped verify answer and remembers it", async () => {
    mockStore.set("token", "t2");
    global.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        data: { valid: true, userId: "u2", email: "a@b.c", communities: [] },
      }),
    })) as unknown as typeof fetch;
    await useAuthStore.getState().checkAuth();
    expect(mockStore.get("userId")).toBe("u2");
    expect(useAuthStore.getState().user?.id).toBe("u2");
  });

  it("signs in from the auth service's wrapped login answer and remembers the member", async () => {
    mockStore.clear();
    global.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        data: { user: { id: "u3", email: "c@d.e", name: "C" }, token: "t3" },
      }),
    })) as unknown as typeof fetch;
    await useAuthStore.getState().login("c@d.e", "pw");
    expect(mockStore.get("token")).toBe("t3");
    expect(mockStore.get("userId")).toBe("u3");
    expect(useAuthStore.getState().user).toMatchObject({ id: "u3", name: "C" });
  });
});

/** A reply the test releases by hand, so a slow request can finish after a newer one. */
function heldReply() {
  let release!: (reply: { status: number; body: unknown }) => void;
  const reply = new Promise<{ status: number; body: unknown }>((resolve) => {
    release = resolve;
  });
  return { reply, release };
}

function answer(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

const loginAnswer = (id: string, token: string) => ({
  success: true,
  data: { user: { id, email: `${id}@x.y`, name: id }, token },
});
const verifyAnswer = (userId: string) => ({
  success: true,
  data: { valid: true, userId, email: `${userId}@x.y` },
});

/** Routes each auth request to the reply the test gives for it, in order of asking. */
function routeFetch(replies: Record<string, Array<Promise<{ status: number; body: unknown }>>>) {
  global.fetch = jest.fn(async (url: string) => {
    const path = Object.keys(replies).find((p) => String(url).endsWith(p));
    if (!path) throw new Error(`unexpected request ${url}`);
    const next = replies[path].shift();
    if (!next) throw new Error(`no reply left for ${path}`);
    const { status, body } = await next;
    return answer(status, body);
  }) as unknown as typeof fetch;
}

const flush = () => new Promise((resolve) => setImmediate(resolve));

describe("a late start-up check never undoes a newer sign-in or sign-out (Codex fifth narrow check)", () => {
  it("an old check that comes back approved after a newer sign-in leaves the new member", async () => {
    const verify = heldReply();
    routeFetch({
      "/auth/verify": [verify.reply],
      "/auth/login": [Promise.resolve({ status: 200, body: loginAnswer("u2", "t2") })],
    });
    const checking = useAuthStore.getState().checkAuth();
    await flush();
    await useAuthStore.getState().login("u2@x.y", "pw");
    verify.release({ status: 200, body: verifyAnswer("u1") });
    await checking;
    expect(mockStore.get("token")).toBe("t2");
    expect(mockStore.get("userId")).toBe("u2");
    expect(useAuthStore.getState()).toMatchObject({
      token: "t2",
      user: { id: "u2" },
      isLoading: false,
    });
  });

  it.each([[401], [403]])(
    "an old check refused (%i) after a newer sign-in keeps the new token and member",
    async (status) => {
      const verify = heldReply();
      routeFetch({
        "/auth/verify": [verify.reply],
        "/auth/login": [Promise.resolve({ status: 200, body: loginAnswer("u2", "t2") })],
      });
      const checking = useAuthStore.getState().checkAuth();
      await flush();
      await useAuthStore.getState().login("u2@x.y", "pw");
      verify.release({ status, body: {} });
      await checking;
      expect(mockStore.get("token")).toBe("t2");
      expect(mockStore.get("userId")).toBe("u2");
      expect(useAuthStore.getState()).toMatchObject({
        token: "t2",
        user: { id: "u2" },
        isLoading: false,
      });
    },
  );

  it("an old check that comes back approved after a sign-out does not sign the member back in", async () => {
    const verify = heldReply();
    routeFetch({ "/auth/verify": [verify.reply] });
    const checking = useAuthStore.getState().checkAuth();
    await flush();
    await useAuthStore.getState().logout();
    verify.release({ status: 200, body: verifyAnswer("u1") });
    await checking;
    expect(mockStore.has("token")).toBe(false);
    expect(mockStore.has("userId")).toBe(false);
    expect(useAuthStore.getState()).toMatchObject({ user: null, token: null });
  });

  it("an old check refused after a newer registration keeps the new account", async () => {
    const verify = heldReply();
    routeFetch({
      "/auth/verify": [verify.reply],
      "/auth/register": [Promise.resolve({ status: 201, body: loginAnswer("u4", "t4") })],
    });
    const checking = useAuthStore.getState().checkAuth();
    await flush();
    await useAuthStore.getState().register("U4", "u4@x.y", "password1");
    verify.release({ status: 401, body: {} });
    await checking;
    expect(mockStore.get("token")).toBe("t4");
    expect(mockStore.get("userId")).toBe("u4");
    expect(useAuthStore.getState().user?.id).toBe("u4");
  });
});

describe("a late sign-in never undoes a newer sign-in or sign-out (Codex fifth narrow check sweep)", () => {
  it("a sign-in that finishes after a sign-out changes nothing and says it was replaced", async () => {
    mockStore.clear();
    const slow = heldReply();
    routeFetch({ "/auth/login": [slow.reply] });
    const signingIn = useAuthStore.getState().login("u2@x.y", "pw");
    const outcome = expect(signingIn).rejects.toBeInstanceOf(AuthActionReplaced);
    await flush();
    await useAuthStore.getState().logout();
    slow.release({ status: 200, body: loginAnswer("u2", "t2") });
    await outcome;
    expect(mockStore.has("token")).toBe(false);
    expect(mockStore.has("userId")).toBe(false);
    expect(useAuthStore.getState()).toMatchObject({ user: null, token: null });
  });

  it("the newer of two sign-ins wins even when the older answer arrives last", async () => {
    mockStore.clear();
    const older = heldReply();
    routeFetch({
      "/auth/login": [older.reply, Promise.resolve({ status: 200, body: loginAnswer("u3", "t3") })],
    });
    const first = useAuthStore.getState().login("u2@x.y", "pw");
    const firstOutcome = expect(first).rejects.toBeInstanceOf(AuthActionReplaced);
    await flush();
    await useAuthStore.getState().login("u3@x.y", "pw");
    older.release({ status: 200, body: loginAnswer("u2", "t2") });
    await firstOutcome;
    expect(mockStore.get("token")).toBe("t3");
    expect(mockStore.get("userId")).toBe("u3");
    expect(useAuthStore.getState().user?.id).toBe("u3");
  });

  it.each([["app/(auth)/login.tsx"], ["app/(auth)/register.tsx"]])(
    "%s shows no failure for a replaced sign-in",
    (file) => {
      const source = readFileSync(join(__dirname, "..", "..", file), "utf8");
      expect(source).toMatch(
        /catch \(err: any\) \{\s*\/\/[^\n]*\n\s*if \(err instanceof AuthActionReplaced\) return;/,
      );
    },
  );
});
