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
  type SessionLike,
} from "@/features/emergency-radio/sessionLifecycle";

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
    expect(
      await adoptSession(
        async () => s,
        () => true,
      ),
    ).toBe(s);
    expect(calls).toEqual(["retry"]);
  });

  it("closes a session whose community pick is no longer current, without sending", async () => {
    const selection = new CommunitySelection();
    const first = selection.select();
    const { s, calls } = fakeSession();
    const opening = adoptSession(
      async () => s,
      () => selection.isCurrent(first),
    );
    selection.select(); // the member picked another community while Bluetooth was connecting
    expect(await opening).toBeNull();
    expect(calls).toEqual(["close"]);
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
      ),
    ).toBe(s);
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
