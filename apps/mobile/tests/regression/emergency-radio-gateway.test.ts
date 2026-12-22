/**
 * Sprint 158 (plan Task 7): the phone's gateway client against the real gateway package over an
 * in-memory local socket, and the admin's registration bytes against community-service's own handler.
 * Live Wi-Fi, a gateway computer and a radio are not run here.
 */
import { randomUUID } from "crypto";
import { EmergencyPeerDirectory, LINK_PURPOSE } from "@/shared/src/emergency";
import { setUpGateway as adminSetUpGateway } from "@/features/emergency-radio/gateway/adminSetup";
import {
  parsePairingCode,
  parseSetupCode,
} from "@/features/emergency-radio/gateway/pairing";
import {
  GatewayRadioTransport,
  runGatewaySetup,
} from "@/features/emergency-radio/gateway/client";
import { EmergencyExchange } from "@/features/emergency-radio/exchange";
import { EmergencyStore } from "@/features/emergency-radio/storage";
import { nobleEmergencyCrypto } from "@/features/emergency-radio/crypto";
import { RELEASE_GATES } from "@/features/emergency-radio/gates";
import {
  EmergencyGateway,
  GatewayStateFolder,
} from "../../../../packages/emergency-gateway/src";
import {
  GW_OPEN,
  NOW,
  OPEN,
  crypto,
  ctx,
  fakeRadio,
  folder,
  memberIdentity,
  memoryKv,
  random,
  setUpGateway,
  community,
  preparedContext,
  wire,
} from "../helpers/emergencyGateway";

describe("phone gateway client", () => {
  it("admin setup from the scanned code: the server accepts the registration and the gateway is provisioned", async () => {
    const c = await community();
    const gateway = EmergencyGateway.open({
      state: new GatewayStateFolder(folder()),
      communityId: c.communityId,
      releaseKey: c.releasePub,
      gates: GW_OPEN,
    });
    const pairing = await setUpGateway(c, gateway);
    expect(gateway.isProvisioned).toBe(true);
    expect(pairing).toMatchObject({
      address: "192.168.1.20",
      port: 7357,
      epoch: 1,
      gatewayDeviceId: gateway.gatewayDeviceId,
    });
  });

  it("admin setup refuses before any network call while the phone's setup gate is closed, or for a public address (Codex round 3)", async () => {
    const c = await community();
    const gateway = EmergencyGateway.open({
      state: new GatewayStateFolder(folder()),
      communityId: c.communityId,
      releaseKey: c.releasePub,
      gates: GW_OPEN,
    });
    const calls: string[] = [];
    const http = {
      get: async (p: string) => {
        calls.push(p);
        return null;
      },
      put: async () => ({}),
      post: async (p: string) => {
        calls.push(p);
        return {};
      },
    };
    const sockets = wire(gateway, LINK_PURPOSE.setup);
    const deps = {
      http,
      keys: c.admins[0],
      socketFactory: sockets,
      linkCrypto: crypto,
      random,
      releaseKey: c.releasePub,
      now: NOW,
    };
    const p = {
      communityId: c.communityId,
      deviceId: randomUUID(),
      setupText: JSON.stringify(gateway.setupCode()),
      address: "192.168.1.20",
      port: 7358,
      locationCount: 2,
    };
    await expect(
      adminSetUpGateway({ ...deps, gates: RELEASE_GATES }, p),
    ).rejects.toThrow(/not available/);
    await expect(
      adminSetUpGateway({ ...deps, gates: OPEN }, { ...p, address: "8.8.8.8" }),
    ).rejects.toThrow(/local network/);
    await expect(
      adminSetUpGateway(
        { ...deps, gates: OPEN },
        { ...p, communityId: randomUUID() },
      ),
    ).rejects.toThrow(/another community/);
    expect(calls).toEqual([]);
    expect(sockets.calls).toBe(0);
  });

  it("sets a gateway up again after a restart while the server already holds its row for this epoch (Codex round 3)", async () => {
    const c = await community();
    const state = folder();
    const first = EmergencyGateway.open({
      state: new GatewayStateFolder(state),
      communityId: c.communityId,
      releaseKey: c.releasePub,
      gates: GW_OPEN,
    });
    await setUpGateway(c, first);
    // The gateway restarts (new one-time challenge, same keys) and the server already has its row for this epoch, as
    // after a renewal carried it over: the server keeps the row, and this admin's own approval goes to the gateway.
    const again = EmergencyGateway.open({
      state: new GatewayStateFolder(state),
      communityId: c.communityId,
      releaseKey: c.releasePub,
      gates: GW_OPEN,
    });
    const code = parseSetupCode(
      JSON.stringify(again.setupCode()),
      c.communityId,
    );
    const existing = {
      id: randomUUID(),
      signing_public_key: Buffer.from(code.signingPublicKey),
      encryption_public_key: Buffer.from(code.encryptionPublicKey),
      local_link_fingerprint: Buffer.from(code.localLinkFingerprint),
    };
    await setUpGateway(c, again, existing);
    expect(again.isProvisioned).toBe(true);
    // A different gateway under the same id is refused until it is revoked.
    const other = EmergencyGateway.open({
      state: new GatewayStateFolder(folder()),
      communityId: c.communityId,
      releaseKey: c.releasePub,
      gates: GW_OPEN,
    });
    await expect(
      setUpGateway(c, other, {
        ...existing,
        signing_public_key: Buffer.alloc(33, 2),
      }),
    ).rejects.toThrow(/other keys|already approved/);
  });

  it("does not open a socket while gated, without a lease, or for a pairing on another epoch", async () => {
    const c = await community();
    const gateway = EmergencyGateway.open({
      state: new GatewayStateFolder(folder()),
      communityId: c.communityId,
      releaseKey: c.releasePub,
      gates: GW_OPEN,
    });
    const pairing = await setUpGateway(c, gateway);
    const identity = await memberIdentity(c);
    const sockets = wire(gateway, LINK_PURPOSE.member);
    for (const [context, pair] of [
      [ctx(RELEASE_GATES), pairing],
      [ctx(OPEN, null), pairing],
      [ctx(), { ...pairing, epoch: 2 }],
    ] as const) {
      await expect(
        GatewayRadioTransport.open({
          ctx: context,
          socketFactory: sockets,
          crypto,
          pairing: pair,
          identity,
          prepared: preparedContext(c),
          stillCurrent: () => true,
          onFrame: () => undefined,
        }),
      ).rejects.toThrow(/not available/);
    }
    const setupSockets = wire(gateway, LINK_PURPOSE.setup);
    await expect(
      runGatewaySetup({
        gates: RELEASE_GATES,
        socketFactory: setupSockets,
        crypto,
        address: "192.168.1.20",
        port: 1,
        code: {} as never,
        admin: {} as never,
        payload: {} as never,
      }),
    ).rejects.toThrow(/not available/);
    expect(sockets.calls + setupSockets.calls).toBe(0);
  });

  it("a member status goes through the gateway to the radio once; the store records radio handoff, not peer receipt", async () => {
    const c = await community();
    const gateway = EmergencyGateway.open({
      state: new GatewayStateFolder(folder()),
      communityId: c.communityId,
      releaseKey: c.releasePub,
      gates: GW_OPEN,
    });
    const pairing = await setUpGateway(c, gateway);
    const r = fakeRadio(c);
    await gateway.attachRadio(r.radio);
    const identity = await memberIdentity(c);
    const transport = await GatewayRadioTransport.open({
      ctx: ctx(),
      socketFactory: wire(gateway, LINK_PURPOSE.member),
      crypto,
      pairing,
      identity,
      prepared: preparedContext(c),
      stillCurrent: () => true,
      onFrame: () => undefined,
    });
    const store = new EmergencyStore(memoryKv(), () => NOW);
    const directory = new EmergencyPeerDirectory({
      crypto: nobleEmergencyCrypto,
      communityId: c.communityId,
      epoch: 1,
      selfDeviceId: identity.deviceId,
      adminKeys: c.adminKeys,
      releaseKey: c.releasePub,
      locationCount: 2,
      now: () => NOW,
    });
    const exchange = new EmergencyExchange(
      { communityId: c.communityId, ...identity },
      directory,
      store,
      transport,
      OPEN,
      () => NOW,
      randomUUID,
    );
    const id = await exchange.sendStatus("need_help", 1);
    await new Promise((res) => setImmediate(res));
    expect(r.sent.length).toBe(3); // member introduction, lease introduction, status
    const record = (
      await store.pending({ communityId: c.communityId, epoch: 1 })
    ).find((p) => p.messageId === id);
    expect(record).toMatchObject({
      handedToRadioAt: NOW,
      transport: "gateway",
      peerReceivedAt: null,
    });
    transport.close();
  });

  it("refuses a gateway whose link key differs from the paired fingerprint", async () => {
    const c = await community();
    const gateway = EmergencyGateway.open({
      state: new GatewayStateFolder(folder()),
      communityId: c.communityId,
      releaseKey: c.releasePub,
      gates: GW_OPEN,
    });
    const pairing = await setUpGateway(c, gateway);
    const identity = await memberIdentity(c);
    const wrong = { ...pairing, localLinkFingerprint: random(32) };
    await expect(
      GatewayRadioTransport.open({
        ctx: ctx(),
        socketFactory: wire(gateway, LINK_PURPOSE.member),
        crypto,
        pairing: wrong,
        identity,
        prepared: preparedContext(c),
        stillCurrent: () => true,
        onFrame: () => undefined,
      }),
    ).rejects.toThrow(/paired fingerprint/);
  });

  it("surfaces a gateway refusal as a failure, never as sent", async () => {
    const c = await community();
    const gateway = EmergencyGateway.open({
      state: new GatewayStateFolder(folder()),
      communityId: c.communityId,
      releaseKey: c.releasePub,
      gates: GW_OPEN,
    });
    const pairing = await setUpGateway(c, gateway);
    const identity = await memberIdentity(c);
    const transport = await GatewayRadioTransport.open({
      ctx: ctx(),
      socketFactory: wire(gateway, LINK_PURPOSE.member),
      crypto,
      pairing,
      identity,
      prepared: preparedContext(c),
      stillCurrent: () => true,
      onFrame: () => undefined,
    });
    const other = await memberIdentity(c);
    await expect(transport.send(other.memberIntroduction)).rejects.toThrow(
      /gateway refused/,
    );
  });
});

describe("gateway codes", () => {
  it("a member pairing code with a challenge or a public address is refused", () => {
    const good = {
      kind: "karmyq-emergency-gateway-member",
      v: "1",
      address: "192.168.1.20",
      port: "7357",
      gateway_device_id: randomUUID(),
      epoch: "1",
      local_link_fingerprint: "ab".repeat(32),
    };
    expect(parsePairingCode(JSON.stringify(good)).port).toBe(7357);
    expect(() =>
      parsePairingCode(JSON.stringify({ ...good, challenge: "00".repeat(16) })),
    ).toThrow(/Unexpected fields/);
    expect(() =>
      parsePairingCode(JSON.stringify({ ...good, address: "8.8.8.8" })),
    ).toThrow(/local network/);
  });

  it("a setup code for another community, or with a forged possession proof, is refused", async () => {
    const c = await community();
    const gateway = EmergencyGateway.open({
      state: new GatewayStateFolder(folder()),
      communityId: c.communityId,
      releaseKey: c.releasePub,
      gates: GW_OPEN,
    });
    const code = gateway.setupCode();
    expect(() => parseSetupCode(JSON.stringify(code), randomUUID())).toThrow(
      /another community/,
    );
    expect(() =>
      parseSetupCode(
        JSON.stringify({ ...code, challenge: "00".repeat(16) }),
        c.communityId,
      ),
    ).toThrow(/does not verify/);
  });
});
