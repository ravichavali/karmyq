/**
 * Sprint 158 (Codex third narrow check): the start-up sign-in check is bounded from the request to the
 * last byte of the reply. A server that sends headers and then stalls is treated like no network: the
 * token and the remembered member stay, so emergency radio mode still knows who is signed in here.
 */
import {
  AUTH_CHECK_TIMEOUT_MS,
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
