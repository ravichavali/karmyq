/**
 * Sprint 158 (Codex seventh narrow check): the signed-in identity is saved through the app's real storage
 * adapter (utils/storage strictStorage), with only the platform's secure store faked. A failed native read
 * or write rejects, so the auth store puts the identity back and publishes nothing; the app's usual
 * `storage` logs and carries on, which is why the identity does not use it.
 */
import { signedInSnapshot, useAuthStore } from "@/store/auth";
import { storage, strictStorage } from "@/utils/storage";

const mockSecure = new Map<string, string>();
const mockFails: string[] = [];
function mockMaybeFail(op: string, key: string) {
  const i = mockFails.indexOf(`${op}:${key}`);
  if (i >= 0) {
    mockFails.splice(i, 1);
    throw new Error(`native ${op} ${key} failed`);
  }
}
jest.mock("react-native", () => ({ Platform: { OS: "ios" } }));
jest.mock("expo-secure-store", () => ({
  getItemAsync: async (k: string) => {
    mockMaybeFail("get", k);
    return mockSecure.get(k) ?? null;
  },
  setItemAsync: async (k: string, v: string) => {
    mockMaybeFail("set", k);
    mockSecure.set(k, v);
  },
  deleteItemAsync: async (k: string) => {
    mockMaybeFail("delete", k);
    mockSecure.delete(k);
  },
}));
jest.mock("@/config/api", () => ({
  API_CONFIG: { AUTH_URL: "https://auth.invalid" },
}));

const realFetch = global.fetch;
const answer = (status: number, body: unknown) =>
  ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  }) as unknown as Response;
const loginAnswer = {
  success: true,
  data: { user: { id: "u2", email: "u2@x.y", name: "u2" }, token: "t2" },
};

beforeEach(() => {
  mockSecure.clear();
  mockSecure.set("token", "t");
  mockSecure.set("userId", "u1");
  mockFails.length = 0;
  useAuthStore.setState({ user: null, token: null, isLoading: false });
  jest.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  global.fetch = realFetch;
  jest.restoreAllMocks();
});

describe("the real storage adapter and the signed-in identity (Codex seventh narrow check)", () => {
  it.each([
    ["get", () => strictStorage.getItem("token")],
    ["set", () => strictStorage.setItem("token", "x")],
    ["delete", () => strictStorage.deleteItem("token")],
  ] as const)(
    "strictStorage rejects when the native %s fails",
    async (op, call) => {
      mockFails.push(`${op}:token`);
      await expect(call()).rejects.toThrow(`native ${op} token failed`);
    },
  );

  it("the app's usual storage hides the same failure, which is why the identity does not use it", async () => {
    mockFails.push("set:token");
    await expect(storage.setItem("token", "x")).resolves.toBeUndefined();
    expect(mockSecure.get("token")).toBe("t");
  });

  it("a sign-in whose native write fails is put back, publishes nothing and shows the failure", async () => {
    global.fetch = jest.fn(async () =>
      answer(200, loginAnswer),
    ) as unknown as typeof fetch;
    mockFails.push("set:userId");
    await expect(useAuthStore.getState().login("u2@x.y", "pw")).rejects.toThrow(
      "native set userId failed",
    );
    expect(mockSecure.get("token")).toBe("t");
    expect(mockSecure.get("userId")).toBe("u1");
    expect(useAuthStore.getState()).toMatchObject({ user: null, token: null });
  });

  it("a sign-in whose read of the previous identity fails writes nothing", async () => {
    global.fetch = jest.fn(async () =>
      answer(200, loginAnswer),
    ) as unknown as typeof fetch;
    mockFails.push("get:userId");
    await expect(useAuthStore.getState().login("u2@x.y", "pw")).rejects.toThrow(
      "native get userId failed",
    );
    expect(mockSecure.get("token")).toBe("t");
    expect(mockSecure.get("userId")).toBe("u1");
    expect(useAuthStore.getState().user).toBeNull();
  });

  it("a refused token whose native delete fails is put back: the member stays signed in on the phone", async () => {
    global.fetch = jest.fn(async () =>
      answer(401, {}),
    ) as unknown as typeof fetch;
    mockFails.push("delete:userId");
    const before = useAuthStore.getState().identityRevision;
    await useAuthStore.getState().checkAuth();
    expect(mockSecure.get("token")).toBe("t");
    expect(mockSecure.get("userId")).toBe("u1");
    expect(useAuthStore.getState().identityRevision).toBe(before);
    expect(useAuthStore.getState().isLoading).toBe(false);
  });

  it("a start-up check whose native read fails changes nothing and asks the server nothing", async () => {
    global.fetch = jest.fn(async () =>
      answer(401, {}),
    ) as unknown as typeof fetch;
    mockFails.push("get:token");
    await useAuthStore.getState().checkAuth();
    expect(global.fetch).not.toHaveBeenCalled();
    expect(mockSecure.get("token")).toBe("t");
    expect(mockSecure.get("userId")).toBe("u1");
    expect(useAuthStore.getState().isLoading).toBe(false);
  });

  it("a sign-out whose native delete fails is put back and publishes nothing", async () => {
    useAuthStore.setState({
      user: { id: "u1", email: "", name: "" },
      token: "t",
    });
    mockFails.push("delete:userId");
    await expect(useAuthStore.getState().logout()).rejects.toThrow(
      "native delete userId failed",
    );
    expect(mockSecure.get("token")).toBe("t");
    expect(mockSecure.get("userId")).toBe("u1");
    expect(useAuthStore.getState().user?.id).toBe("u1");
  });

  it("a snapshot whose native read fails names no member and says it could not read", async () => {
    mockFails.push("get:userId");
    expect(await signedInSnapshot()).toMatchObject({
      member: null,
      unreadable: true,
    });
    expect(await signedInSnapshot()).toEqual({
      member: "u1",
      writes: expect.any(Number),
    });
  });
});

it("the profile screen shows a failed sign-out instead of leaving for the sign-in screen", () => {
  const { readFileSync } = jest.requireActual<typeof import("fs")>("fs");
  const { join } = jest.requireActual<typeof import("path")>("path");
  const src = readFileSync(
    join(__dirname, "../../app/(tabs)/profile.tsx"),
    "utf8",
  );
  expect(src).toMatch(
    /try \{\s*await logout\(\);\s*\} catch \{\s*Alert\.alert\([^)]*\);\s*return;\s*\}\s*router\.replace\("\/\(auth\)\/login"\);/,
  );
});
