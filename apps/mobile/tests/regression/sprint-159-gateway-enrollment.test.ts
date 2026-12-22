/**
 * Sprint 159 Task 2 (phone side; promoted from tests/tdd/ once green): the member link verifies the gateway's backend enrollment against the
 * phone's own prepared snapshot before it sends member hello. An attempt that stops being current (sign-out,
 * account switch, community switch, epoch change) before hello is written closes the link with no hello; one
 * that stops being current while the welcome is pending closes the link after its hello, and hands back no
 * transport. Either way no session is published. The boundary is asserted on the wire: the phone's writes are the link handshake (1),
 * get_gateway_enrollment (2) and member hello (3).
 */
import { readFileSync, writeFileSync } from "fs";
import { join } from "path";
import { LINK_PURPOSE } from "@/shared/src/emergency";
import {
  GatewayRadioTransport,
  StaleRadioAttempt,
  type PreparedGatewayContext,
} from "@/features/emergency-radio/gateway/client";
import type { LocalSocketFactory } from "@/features/emergency-radio/gateway/socket";
import {
  CommunitySelection,
  adoptSession,
} from "@/features/emergency-radio/sessionLifecycle";
import type { EmergencyGateway } from "../../../../packages/emergency-gateway/src";
import {
  community,
  crypto,
  ctx,
  folder,
  memberIdentity,
  openTestGateway,
  preparedContext,
  random,
  setUpGateway,
  type Community,
} from "../helpers/emergencyGateway";

/** A member link to the gateway that counts the phone's writes and can hold one gateway reply. */
function link(gateway: EmergencyGateway, holdReply?: number) {
  const state = { writes: 0, closed: false, release: () => undefined as void };
  const held = new Promise<void>((r) => {
    state.release = r;
  });
  const factory = (async () => {
    let data: ((c: Uint8Array) => void) | null = null;
    let closed: (() => void) | null = null;
    let replies = 0;
    const h = gateway.connection(LINK_PURPOSE.member, {
      write: (b) => {
        replies += 1;
        const go = () => setImmediate(() => data?.(b));
        if (replies === holdReply) void held.then(go);
        else go();
      },
      close: () => setImmediate(() => closed?.()),
    });
    return {
      write: (b: Uint8Array) => {
        state.writes += 1;
        void h.onData(b);
      },
      onData: (cb: (c: Uint8Array) => void) => {
        data = cb;
      },
      onClose: (cb: () => void) => {
        closed = cb;
      },
      close: () => {
        state.closed = true;
        h.onClose();
      },
    };
  }) as unknown as LocalSocketFactory;
  return { factory, state };
}

const tick = () => new Promise((r) => setImmediate(r));

async function approved() {
  const c = await community();
  const dir = folder();
  const gateway = openTestGateway(c, dir);
  const pairing = await setUpGateway(c, gateway);
  const identity = await memberIdentity(c);
  return { c, dir, gateway, pairing, identity };
}

function open(
  x: Awaited<ReturnType<typeof approved>>,
  factory: LocalSocketFactory,
  over: { prepared?: PreparedGatewayContext; stillCurrent?: () => boolean; identity?: typeof x.identity } = {},
) {
  return GatewayRadioTransport.open({
    ctx: ctx(),
    socketFactory: factory,
    crypto,
    pairing: x.pairing,
    identity: over.identity ?? x.identity,
    prepared: over.prepared ?? preparedContext(x.c),
    stillCurrent: over.stillCurrent ?? (() => true),
    onFrame: () => undefined,
  });
}

describe("Sprint 159: the phone checks gateway enrollment before member hello", () => {
  it("positive control: an approved gateway reaches member hello and welcome", async () => {
    const x = await approved();
    const l = link(x.gateway);
    const t = await open(x, l.factory);
    expect(t.isConnected).toBe(true);
    expect(l.state.writes).toBe(3);
    t.close();
  });

  it("red case: a gateway whose saved proof does not verify gets no hello", async () => {
    const x = await approved();
    const file = join(x.dir, "provisioned.json");
    const saved = JSON.parse(readFileSync(file, "utf8"));
    saved.signedEnrollmentHex = Buffer.from(random(64)).toString("hex");
    writeFileSync(file, JSON.stringify(saved));
    const forged = openTestGateway(x.c, x.dir);
    const l = link(forged);
    await expect(open(x, l.factory)).rejects.toThrow(/not approved/);
    expect(l.state.writes).toBe(2);
    expect(l.state.closed).toBe(true);
  });

  it("a gateway set up before Sprint 159 (no saved proof) is refused with a set-up-again reason, before hello", async () => {
    const x = await approved();
    const file = join(x.dir, "provisioned.json");
    const saved = JSON.parse(readFileSync(file, "utf8"));
    delete saved.signedEnrollmentHex;
    writeFileSync(file, JSON.stringify(saved));
    const legacy = openTestGateway(x.c, x.dir);
    const l = link(legacy);
    await expect(open(x, l.factory)).rejects.toThrow(/set up again/);
    expect(l.state.writes).toBe(2);
  });

  it.each([
    ["another region", (c: Community) => preparedContext(c, { region: "EU_868" })],
    ["another community", (c: Community) => preparedContext(c, { communityId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" })],
    ["another admin-key bundle", (c: Community) => preparedContext(c, { adminKeys: [c.adminKeys[0], random(33).fill(2, 0, 1)] })],
    ["another pinned release key", (c: Community) => preparedContext(c, { releaseKey: c.adminKeys[0] })],
  ])("refuses an approval that does not match the prepared snapshot: %s", async (_name, prepared) => {
    const x = await approved();
    const l = link(x.gateway);
    await expect(open(x, l.factory, { prepared: prepared(x.c) })).rejects.toThrow(/not approved|another community/);
    expect(l.state.writes).toBe(2);
    expect(l.state.closed).toBe(true);
  });

  // Each of these flips the screen's selection snapshot, as index.tsx does: sign-out and account switch
  // clear the pick (select + invalidate), a community switch selects again, an epoch change invalidates.
  it.each([
    ["sign-out", (s: CommunitySelection) => { s.select(); s.invalidatePreparation(); }],
    ["account switch", (s: CommunitySelection) => { s.select(); s.invalidatePreparation(); }],
    ["community switch", (s: CommunitySelection) => { s.select(); }],
    ["epoch change", (s: CommunitySelection) => { s.invalidatePreparation(); }],
  ])("%s while the enrollment reply is pending: the link closes, no hello, no session", async (_name, change) => {
    const x = await approved();
    const selection = new CommunitySelection();
    selection.select();
    const l = link(x.gateway, 2);
    const installed: unknown[] = [];
    const attempt = adoptSession(
      async () => {
        const transport = await open(x, l.factory, { stillCurrent: selection.snapshot() });
        return { scope: { communityId: x.c.communityId, epoch: 1 }, exchange: { retryPending: async () => 0 }, transport, store: { outbox: async () => [], inbox: async () => [] } };
      },
      selection.snapshot(),
      (s) => installed.push(s),
    );
    await tick();
    await tick();
    expect(l.state.writes).toBe(2);
    change(selection);
    l.state.release();
    await expect(attempt).rejects.toBeInstanceOf(StaleRadioAttempt);
    expect(l.state.writes).toBe(2);
    expect(l.state.closed).toBe(true);
    expect(installed).toEqual([]);
  });

  it("a refusal or socket failure that lands after the attempt went stale is stale, not a failure to alert about", async () => {
    const x = await approved();
    const file = join(x.dir, "provisioned.json");
    const saved = JSON.parse(readFileSync(file, "utf8"));
    delete saved.signedEnrollmentHex;
    writeFileSync(file, JSON.stringify(saved));
    const legacy = openTestGateway(x.c, x.dir);
    const selection = new CommunitySelection();
    selection.select();
    const l = link(legacy, 2);
    const attempt = open(x, l.factory, { stillCurrent: selection.snapshot() });
    await tick();
    await tick();
    selection.select();
    l.state.release();
    await expect(attempt).rejects.toBeInstanceOf(StaleRadioAttempt);
    expect(l.state.writes).toBe(2);
    let flip = () => undefined as void;
    const failing = (async () => {
      flip();
      throw new Error("connection refused");
    }) as unknown as LocalSocketFactory;
    const s2 = new CommunitySelection();
    s2.select();
    flip = () => {
      s2.select();
    };
    await expect(open(x, failing, { stillCurrent: s2.snapshot() })).rejects.toBeInstanceOf(StaleRadioAttempt);
    // A still-current failure is still reported as the failure it is.
    await expect(open(x, (async () => { throw new Error("connection refused"); }) as unknown as LocalSocketFactory)).rejects.toThrow(/connection refused/);
  });

  it("a change during the async signing after verification also stops before hello", async () => {
    const x = await approved();
    const selection = new CommunitySelection();
    selection.select();
    let signed: () => void = () => undefined;
    const signing = new Promise<void>((r) => {
      signed = r;
    });
    const identity = {
      ...x.identity,
      signer: { sign: async (m: Uint8Array) => { await signing; return x.identity.signer.sign(m); } },
    };
    const l = link(x.gateway);
    const attempt = open(x, l.factory, { identity, stillCurrent: selection.snapshot() });
    for (let i = 0; i < 6; i += 1) await tick();
    expect(l.state.writes).toBe(2);
    selection.invalidatePreparation();
    signed();
    await expect(attempt).rejects.toBeInstanceOf(StaleRadioAttempt);
    expect(l.state.writes).toBe(2);
    expect(l.state.closed).toBe(true);
  });

  it("a change while the welcome is pending closes the link and hands back no transport (Codex PR round 1 note)", async () => {
    const x = await approved();
    const selection = new CommunitySelection();
    selection.select();
    const l = link(x.gateway, 3);
    const attempt = open(x, l.factory, { stillCurrent: selection.snapshot() });
    for (let i = 0; i < 8; i += 1) await tick();
    expect(l.state.writes).toBe(3);
    selection.select();
    l.state.release();
    await expect(attempt).rejects.toBeInstanceOf(StaleRadioAttempt);
    expect(l.state.writes).toBe(3);
    expect(l.state.closed).toBe(true);
  });

  it("a still-current attempt that waited on both the reply and the signing succeeds", async () => {
    const x = await approved();
    const selection = new CommunitySelection();
    selection.select();
    let signed: () => void = () => undefined;
    const signing = new Promise<void>((r) => {
      signed = r;
    });
    const identity = {
      ...x.identity,
      signer: { sign: async (m: Uint8Array) => { await signing; return x.identity.signer.sign(m); } },
    };
    const l = link(x.gateway, 2);
    const attempt = open(x, l.factory, { identity, stillCurrent: selection.snapshot() });
    await tick();
    l.state.release();
    for (let i = 0; i < 6; i += 1) await tick();
    signed();
    const t = await attempt;
    expect(t.isConnected).toBe(true);
    expect(l.state.writes).toBe(3);
    t.close();
  });
});
