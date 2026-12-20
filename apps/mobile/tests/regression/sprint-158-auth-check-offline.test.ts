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

  it("a refused token removes the token and the remembered member; a good one remembers the member", async () => {
    global.fetch = jest.fn(async () => ({
      ok: false,
      json: async () => ({}),
    })) as unknown as typeof fetch;
    await useAuthStore.getState().checkAuth();
    expect(mockStore.has("token")).toBe(false);
    expect(mockStore.has("userId")).toBe(false);
    mockStore.set("token", "t2");
    global.fetch = jest.fn(async () => ({
      ok: true,
      json: async () => ({ user: { id: "u2", email: "a@b.c", name: "A" } }),
    })) as unknown as typeof fetch;
    await useAuthStore.getState().checkAuth();
    expect(mockStore.get("userId")).toBe("u2");
    expect(useAuthStore.getState().user?.id).toBe("u2");
  });
});
