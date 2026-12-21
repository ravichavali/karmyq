/**
 * Sprint 158 (Codex round 3): the member screen's session rules. A session opened for a community the
 * member has since left is closed, not shown; every new session and every reconnect resends waiting
 * messages; the lists on screen are read for the session's own community and key epoch.
 */
import {
  CommunitySelection,
  adoptSession,
  listsFor,
  resumeSession,
  viewerChanged,
  type SessionLike,
} from "@/features/emergency-radio/sessionLifecycle";
import { readFileSync } from "fs";
import { join } from "path";

function fakeSession(kind: "ble" | "gateway" = "ble") {
  const calls: string[] = [];
  const scopes: unknown[] = [];
  const s: SessionLike = {
    scope: { communityId: "c-1", epoch: 3 },
    exchange: {
      retryPending: async () => {
        calls.push("retry");
        return 1;
      },
    },
    transport: {
      kind,
      isConnected: true,
      close: () => {
        calls.push("close");
      },
      ...(kind === "ble"
        ? {
            reconnect: async () => {
              calls.push("reconnect");
            },
          }
        : {}),
    },
    store: {
      outbox: async (scope) => {
        scopes.push(scope);
        return ["sent"];
      },
      inbox: async (scope) => {
        scopes.push(scope);
        return ["received"];
      },
    },
  };
  return { s, calls, scopes };
}

describe("member screen session rules (Codex round 3)", () => {
  it("resends waiting messages as soon as a session opens for the current community", async () => {
    const { s, calls } = fakeSession();
    const installed: unknown[] = [];
    expect(
      await adoptSession(
        async () => s,
        () => true,
        (x) => installed.push(x),
      ),
    ).toBe(s);
    expect(calls).toEqual(["retry"]);
    expect(installed).toEqual([s]);
  });

  it("closes a session whose community pick is no longer current, without sending", async () => {
    const selection = new CommunitySelection();
    const first = selection.select();
    const { s, calls } = fakeSession();
    const installed: unknown[] = [];
    const opening = adoptSession(
      async () => s,
      () => selection.isCurrent(first),
      (x) => installed.push(x),
    );
    selection.select(); // the member picked another community while Bluetooth was connecting
    expect(await opening).toBeNull();
    expect(calls).toEqual(["close"]);
    expect(installed).toEqual([]);
  });

  it("keeps the session open when the resend fails, so the next reconnect tries again", async () => {
    const { s } = fakeSession();
    s.exchange.retryPending = async () => {
      throw new Error("radio busy");
    };
    expect(
      await adoptSession(
        async () => s,
        () => true,
        () => undefined,
      ),
    ).toBe(s);
  });

  it("hands the session to the screen before resending, so a switch during the resend closes it (Codex narrow check)", async () => {
    const selection = new CommunitySelection();
    const first = selection.select();
    const { s, calls } = fakeSession();
    let finishRetry: () => void = () => undefined;
    s.exchange.retryPending = () => {
      calls.push("retry started");
      return new Promise<number>((resolve) => {
        finishRetry = () => resolve(0);
      });
    };
    // What the screen does: the installed session is the one a community switch closes.
    let onScreen: SessionLike | null = null;
    const opening = adoptSession(
      async () => s,
      () => selection.isCurrent(first),
      (x) => {
        onScreen = x;
      },
    );
    await new Promise((r) => setImmediate(r));
    expect(onScreen).toBe(s);
    selection.select();
    await Promise.resolve((onScreen as SessionLike | null)?.transport.close());
    finishRetry();
    expect(await opening).toBeNull();
    expect(calls).toEqual(["retry started", "close"]);
  });

  it("a session still opening when the saved preparation stops holding is closed, not adopted (Codex second narrow check)", async () => {
    const selection = new CommunitySelection();
    selection.select();
    const { s, calls } = fakeSession();
    let finishOpen: () => void = () => undefined;
    const installed: unknown[] = [];
    const opening = adoptSession(
      () =>
        new Promise<SessionLike>((resolve) => {
          finishOpen = () => resolve(s);
        }),
      selection.snapshot(),
      (x) => installed.push(x),
    );
    // The live settings no longer match the saved preparation: the screen invalidates it first.
    selection.invalidatePreparation();
    finishOpen();
    expect(await opening).toBeNull();
    expect(calls).toEqual(["close"]);
    expect(installed).toEqual([]);
    // Work started after the invalidation, on the same pick, is current again.
    expect(selection.snapshot()()).toBe(true);
  });

  it("reconnects Bluetooth and then resends; a gateway session must be opened again", async () => {
    const ble = fakeSession("ble");
    await resumeSession(ble.s);
    expect(ble.calls).toEqual(["reconnect", "retry"]);
    const gw = fakeSession("gateway");
    await expect(resumeSession(gw.s)).rejects.toThrow(/gateway/);
    expect(gw.calls).toEqual([]);
  });

  it("reads both lists for the session's own community and epoch", async () => {
    const { s, scopes } = fakeSession();
    expect(await listsFor(s)).toEqual({
      sent: ["sent"],
      received: ["received"],
    });
    expect(scopes).toEqual([s.scope, s.scope]);
  });
});

describe("a different member drops what the screen loaded (Codex fifth narrow check sweep)", () => {
  it("someone else signing in, or signing out, is a change", () => {
    expect(viewerChanged("u1", "u2", false)).toBe(true);
    expect(viewerChanged("u1", null, false)).toBe(true);
  });

  it("the start-up check confirming the same member is not a change", () => {
    expect(viewerChanged("u1", "u1", false)).toBe(false);
  });

  it("nothing loaded yet is not a change", () => {
    expect(viewerChanged(null, "u2", false)).toBe(false);
    expect(viewerChanged(null, null, false)).toBe(false);
  });

  it("a pick still finding out its member is dropped, since it may finish for the old one", () => {
    expect(viewerChanged(null, "u1", true)).toBe(true);
    expect(viewerChanged("u1", "u1", true)).toBe(true);
  });

  it("the member screen clears the pick, closes the radio and forgets the preparation on a change", () => {
    const src = readFileSync(
      join(__dirname, "../../app/emergency/index.tsx"),
      "utf8",
    );
    const effect = src.slice(src.indexOf("const clearPick = useCallback"));
    expect(effect).toMatch(
      /const at = await signedInSnapshot\(\);\s*if \(\s*!cancelled &&\s*!at\.unreadable &&\s*viewerChanged\(loadedForRef\.current, at\.member, loadingRef\.current\)\s*\)\s*clearPick\(\);/,
    );
    const clear = effect.slice(0, effect.indexOf("}, [selection]);"));
    for (const step of [
      "selection.select()",
      "selection.invalidatePreparation()",
      "sessionRef.current?.transport.close()",
      "setPrepared(null)",
      "setPolicy(null)",
      "setCommunityId(null)",
    ])
      expect(clear).toContain(step);
    // The load records whom it is for only while its pick is still current.
    expect(src).toMatch(
      /const at = await signedInSnapshot\(\);\s*const who = at\.member;[\s\S]{0,300}?if \(!selection\.isCurrent\(token\)\) return;\s*loadedForRef\.current = who;\s*loadingRef\.current = false;/,
    );
    expect(src).toMatch(
      /pickToken\.current = token;\s*loadingRef\.current = true;/,
    );
  });
});

describe("a community load forgets nothing on an answer that may be another member's (Codex seventh narrow check sweep)", () => {
  it("checks the stored identity was not written while the request ran before acting on either answer", () => {
    const src = readFileSync(
      join(__dirname, "../../app/emergency/index.tsx"),
      "utf8",
    );
    const load = src.slice(
      src.indexOf("const load = useCallback"),
      src.indexOf("/** Re-read the session's own community"),
    );
    expect(load).toMatch(
      /const stillFor = async \(\) =>\s*\(await signedInSnapshot\(\)\)\.writes === at\.writes &&\s*selection\.isCurrent\(token\);/,
    );
    // Refused answer: checked before anything is forgotten.
    expect(load).toMatch(
      /\} catch \(e: any\) \{\s*if \(!\(await stillFor\(\)\)\) return;\s*const status = e\?\.response\?\.status;/,
    );
    // Live answer: checked before a mismatched preparation is forgotten.
    expect(load).toMatch(
      /if \(!\(await stillFor\(\)\)\) return;\s*\/\/ A preparation from another key epoch/,
    );
  });
});
