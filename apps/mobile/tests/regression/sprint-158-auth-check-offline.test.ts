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
  signedInSnapshot,
  useAuthStore,
  verifyWithin,
} from "@/store/auth";

const mockStore = new Map<string, string>();
/** A storage write the test holds (or fails) by key, once, to reach the moments inside a commit. */
const mockHolds: {
  key: string;
  op: "set" | "delete";
  reached: () => void;
  wait: Promise<void>;
}[] = [];
const mockFailures: { key: string; op: "set" | "delete" }[] = [];
async function mockWrite(op: "set" | "delete", k: string, apply: () => void) {
  const failing = mockFailures.findIndex((f) => f.key === k && f.op === op);
  if (failing >= 0) {
    mockFailures.splice(failing, 1);
    throw new Error(`storage ${op} ${k} failed`);
  }
  const held = mockHolds.findIndex((h) => h.key === k && h.op === op);
  if (held >= 0) {
    const [hold] = mockHolds.splice(held, 1);
    hold.reached();
    await hold.wait;
  }
  apply();
}
// The auth store saves the identity with strictStorage, which rejects on failure like the real one; the
// real adapter's own behaviour is tested in sprint-158-auth-storage-adapter.test.ts.
jest.mock("@/utils/storage", () => {
  const mockStrict = {
    getItem: async (k: string) => mockStore.get(k) ?? null,
    setItem: (k: string, v: string) =>
      mockWrite("set", k, () => mockStore.set(k, v)),
    deleteItem: (k: string) =>
      mockWrite("delete", k, () => mockStore.delete(k)),
  };
  return { storage: mockStrict, strictStorage: mockStrict };
});

/** Hold the next `op` on `key`: resolves `reached` when the write starts; `release` lets it finish. */
function holdWrite(key: string, op: "set" | "delete") {
  let release!: () => void;
  let reachedResolve!: () => void;
  const reached = new Promise<void>((r) => (reachedResolve = r));
  const wait = new Promise<void>((r) => (release = r));
  mockHolds.push({ key, op, reached: reachedResolve, wait });
  return { reached, release };
}
jest.mock("@/config/api", () => ({
  API_CONFIG: { AUTH_URL: "https://auth.invalid" },
}));

const realFetch = global.fetch;

beforeEach(() => {
  mockStore.clear();
  mockStore.set("token", "t");
  mockStore.set("userId", "u1");
  mockHolds.length = 0;
  mockFailures.length = 0;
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
function routeFetch(
  replies: Record<string, Promise<{ status: number; body: unknown }>[]>,
) {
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
      "/auth/login": [
        Promise.resolve({ status: 200, body: loginAnswer("u2", "t2") }),
      ],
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
        "/auth/login": [
          Promise.resolve({ status: 200, body: loginAnswer("u2", "t2") }),
        ],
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
      "/auth/register": [
        Promise.resolve({ status: 201, body: loginAnswer("u4", "t4") }),
      ],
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
    const outcome =
      expect(signingIn).rejects.toBeInstanceOf(AuthActionReplaced);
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
      "/auth/login": [
        older.reply,
        Promise.resolve({ status: 200, body: loginAnswer("u3", "t3") }),
      ],
    });
    const first = useAuthStore.getState().login("u2@x.y", "pw");
    const firstOutcome =
      expect(first).rejects.toBeInstanceOf(AuthActionReplaced);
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

/** Every user the store publishes while `run` goes on, so a test can see a state that was shown briefly. */
async function publishedDuring(run: () => Promise<void>) {
  const shown: (string | null)[] = [];
  const stop = useAuthStore.subscribe((state, previous) => {
    if (state.user !== previous.user) shown.push(state.user?.id ?? null);
  });
  try {
    await run();
  } finally {
    stop();
  }
  return shown;
}

const u1 = { id: "u1", email: "u1@x.y", name: "u1" };

describe("a newer action that starts while an older one is saving wins (Codex sixth narrow check)", () => {
  it("a sign-in whose save is under way when a sign-out starts puts nothing back, shows nothing and says it was replaced", async () => {
    mockStore.clear();
    routeFetch({
      "/auth/login": [
        Promise.resolve({ status: 200, body: loginAnswer("u2", "t2") }),
      ],
    });
    const hold = holdWrite("userId", "set");
    let signingIn!: Promise<void>;
    const shown = await publishedDuring(async () => {
      signingIn = useAuthStore.getState().login("u2@x.y", "pw");
      const outcome =
        expect(signingIn).rejects.toBeInstanceOf(AuthActionReplaced);
      await hold.reached;
      const signingOut = useAuthStore.getState().logout();
      hold.release();
      await outcome;
      await signingOut;
    });
    expect(shown).not.toContain("u2");
    expect(mockStore.has("token")).toBe(false);
    expect(mockStore.has("userId")).toBe(false);
    expect(useAuthStore.getState()).toMatchObject({ user: null, token: null });
  });

  it("a sign-out whose save is under way when a sign-in starts is undone and never shows the member signed out", async () => {
    useAuthStore.setState({ user: u1, token: "t" });
    routeFetch({
      "/auth/login": [
        Promise.resolve({ status: 200, body: loginAnswer("u2", "t2") }),
      ],
    });
    const hold = holdWrite("userId", "delete");
    const shown = await publishedDuring(async () => {
      const signingOut = useAuthStore.getState().logout();
      await hold.reached;
      const signingIn = useAuthStore.getState().login("u2@x.y", "pw");
      hold.release();
      await signingOut;
      await signingIn;
    });
    expect(shown).toEqual(["u2"]);
    expect(mockStore.get("token")).toBe("t2");
    expect(mockStore.get("userId")).toBe("u2");
  });

  it.each([
    ["approved", 200, verifyAnswer("u1"), "set"],
    ["refused", 401, {}, "delete"],
  ] as const)(
    "a start-up check %s whose save is under way when a sign-in starts is undone and never shown",
    async (_label, status, body, op) => {
      const verify = heldReply();
      routeFetch({
        "/auth/verify": [verify.reply],
        "/auth/login": [
          Promise.resolve({ status: 200, body: loginAnswer("u2", "t2") }),
        ],
      });
      const hold = holdWrite("userId", op);
      const shown = await publishedDuring(async () => {
        const checking = useAuthStore.getState().checkAuth();
        verify.release({ status, body });
        await hold.reached;
        const signingIn = useAuthStore.getState().login("u2@x.y", "pw");
        hold.release();
        await checking;
        await signingIn;
      });
      expect(shown).toEqual(["u2"]);
      expect(mockStore.get("token")).toBe("t2");
      expect(mockStore.get("userId")).toBe("u2");
      expect(useAuthStore.getState()).toMatchObject({
        token: "t2",
        user: { id: "u2" },
        isLoading: false,
      });
    },
  );

  it("a failed save is undone: the previous token and member stay, nothing is shown, and the error is the save's", async () => {
    routeFetch({
      "/auth/login": [
        Promise.resolve({ status: 200, body: loginAnswer("u2", "t2") }),
      ],
    });
    mockFailures.push({ key: "userId", op: "set" });
    await expect(useAuthStore.getState().login("u2@x.y", "pw")).rejects.toThrow(
      /storage set userId failed/,
    );
    expect(mockStore.get("token")).toBe("t");
    expect(mockStore.get("userId")).toBe("u1");
    expect(useAuthStore.getState()).toMatchObject({ user: null, token: null });
  });

  it("the start-up check reads what the last finished save left, never half of one still under way", async () => {
    routeFetch({
      "/auth/login": [
        Promise.resolve({ status: 200, body: loginAnswer("u2", "t2") }),
      ],
      "/auth/verify": [
        Promise.resolve({ status: 200, body: verifyAnswer("u1") }),
      ],
    });
    const hold = holdWrite("userId", "set");
    const signingIn = useAuthStore.getState().login("u2@x.y", "pw");
    const replaced =
      expect(signingIn).rejects.toBeInstanceOf(AuthActionReplaced);
    await hold.reached;
    // The new token is written, the member not yet: the check starts now and is the newest action.
    expect(mockStore.get("token")).toBe("t2");
    const checking = useAuthStore.getState().checkAuth();
    hold.release();
    await replaced;
    await checking;
    const asked = (global.fetch as jest.Mock).mock.calls.find(([url]) =>
      String(url).endsWith("/auth/verify"),
    );
    expect(asked?.[1]?.headers?.Authorization).toBe("Bearer t");
    expect(mockStore.get("token")).toBe("t");
    expect(mockStore.get("userId")).toBe("u1");
    expect(useAuthStore.getState().user?.id).toBe("u1");
  });

  it("the snapshot of who is signed in waits for a save under way, so it never reads half of one", async () => {
    mockStore.clear();
    routeFetch({
      "/auth/login": [
        Promise.resolve({ status: 200, body: loginAnswer("u2", "t2") }),
      ],
    });
    mockStore.set("token", "t");
    mockStore.set("userId", "u1");
    const hold = holdWrite("userId", "set");
    const signingIn = useAuthStore.getState().login("u2@x.y", "pw");
    await hold.reached;
    // Storage now holds the new token beside the old member.
    expect(mockStore.get("token")).toBe("t2");
    expect(mockStore.get("userId")).toBe("u1");
    const reading = signedInSnapshot();
    hold.release();
    await signingIn;
    expect((await reading).member).toBe("u2");
  });
});

describe("a replaced sign-in shows no failure (Codex sixth narrow check)", () => {
  it.each<[string, () => Promise<{ status: number; body: unknown }>]>([
    [
      "the network fails",
      () => Promise.reject(new Error("Network request failed")),
    ],
    [
      "the server refuses",
      () =>
        Promise.resolve({
          status: 401,
          body: { message: "Invalid credentials" },
        }),
    ],
    [
      "the answer has no token",
      () => Promise.resolve({ status: 200, body: { success: true, data: {} } }),
    ],
  ])(
    "an older sign-in whose request fails after a sign-out (%s) rejects as replaced and logs nothing",
    async (_label, failing) => {
      mockStore.clear();
      const slow = heldReply();
      routeFetch({ "/auth/login": [slow.reply.then(() => failing())] });
      const signingIn = useAuthStore.getState().login("u2@x.y", "pw");
      const outcome =
        expect(signingIn).rejects.toBeInstanceOf(AuthActionReplaced);
      await flush();
      await useAuthStore.getState().logout();
      slow.release({ status: 0, body: null });
      await outcome;
      expect(console.error).not.toHaveBeenCalled();
      expect(useAuthStore.getState()).toMatchObject({
        user: null,
        token: null,
      });
    },
  );

  it("a sign-in that fails while it is still the newest shows its failure", async () => {
    mockStore.clear();
    routeFetch({
      "/auth/register": [
        Promise.resolve({ status: 409, body: { message: "Email taken" } }),
      ],
    });
    await expect(
      useAuthStore.getState().register("U", "u@x.y", "password1"),
    ).rejects.toThrow("Email taken");
  });
});

describe("screens that read the stored member hear about every change (Codex sixth narrow check)", () => {
  it("a refused token after an offline cold start changes the identity revision though no one was signed in on screen", async () => {
    routeFetch({
      "/auth/verify": [Promise.resolve({ status: 401, body: {} })],
    });
    const before = useAuthStore.getState().identityRevision;
    await useAuthStore.getState().checkAuth();
    expect(useAuthStore.getState().user).toBeNull();
    expect(useAuthStore.getState().identityRevision).toBe(before + 1);
    expect(mockStore.has("userId")).toBe(false);
  });

  it("a start-up check with no network changes nothing, so the revision stays", async () => {
    routeFetch({
      "/auth/verify": [Promise.reject(new Error("Network request failed"))],
    });
    const before = useAuthStore.getState().identityRevision;
    await useAuthStore.getState().checkAuth();
    expect(useAuthStore.getState().identityRevision).toBe(before);
    expect(mockStore.get("userId")).toBe("u1");
  });

  it("the emergency screen makes a new viewer on each revision and reads the stored member after saves", () => {
    const src = readFileSync(
      join(__dirname, "..", "..", "app/emergency/index.tsx"),
      "utf8",
    );
    expect(src).toMatch(
      /const \{ user, identityRevision \} = useAuthStore\(\);/,
    );
    expect(src).toMatch(
      /const viewer = useCallback\(\s*async \(\) => \(await signedInSnapshot\(\)\)\.member,[\s\S]{0,300}\[identityRevision\],/,
    );
  });
});

describe("the snapshot of who is signed in (Codex sixth and seventh narrow checks)", () => {
  it("names the stored member only while a token is stored beside it", async () => {
    expect((await signedInSnapshot()).member).toBe("u1");
    mockStore.delete("token");
    expect((await signedInSnapshot()).member).toBeNull();
    mockStore.set("token", "t");
    mockStore.delete("userId");
    expect((await signedInSnapshot()).member).toBeNull();
  });

  it("changes when a sign-in is saved", async () => {
    mockStore.clear();
    routeFetch({
      "/auth/login": [
        Promise.resolve({ status: 200, body: loginAnswer("u2", "t2") }),
      ],
    });
    const before = (await signedInSnapshot()).writes;
    await useAuthStore.getState().login("u2@x.y", "pw");
    expect((await signedInSnapshot()).writes).not.toBe(before);
  });

  it("changes when a save is put back, since requests may have carried the token it wrote", async () => {
    mockStore.clear();
    routeFetch({
      "/auth/login": [
        Promise.resolve({ status: 200, body: loginAnswer("u2", "t2") }),
      ],
    });
    const before = (await signedInSnapshot()).writes;
    const hold = holdWrite("userId", "set");
    const signingIn = useAuthStore.getState().login("u2@x.y", "pw");
    const replaced =
      expect(signingIn).rejects.toBeInstanceOf(AuthActionReplaced);
    await hold.reached;
    const signingOut = useAuthStore.getState().logout();
    hold.release();
    await replaced;
    await signingOut;
    expect((await signedInSnapshot()).writes).toBeGreaterThanOrEqual(
      before + 2,
    );
  });

  it("stays the same when nothing is saved: a start-up check with no network", async () => {
    routeFetch({
      "/auth/verify": [Promise.reject(new Error("Network request failed"))],
    });
    const before = (await signedInSnapshot()).writes;
    await useAuthStore.getState().checkAuth();
    expect((await signedInSnapshot()).writes).toBe(before);
  });

  it("waits for a save under way before answering", async () => {
    mockStore.clear();
    routeFetch({
      "/auth/login": [
        Promise.resolve({ status: 200, body: loginAnswer("u2", "t2") }),
      ],
    });
    const before = (await signedInSnapshot()).writes;
    const hold = holdWrite("userId", "set");
    const signingIn = useAuthStore.getState().login("u2@x.y", "pw");
    await hold.reached;
    let answered = false;
    const counting = signedInSnapshot().then(({ writes: n }) => {
      answered = true;
      return n;
    });
    await flush();
    expect(answered).toBe(false);
    hold.release();
    await signingIn;
    expect(await counting).toBe(before + 1);
  });
});
