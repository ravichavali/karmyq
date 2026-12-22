/**
 * Sprint 159 Task 5: a software drill of member pairing with the real phone client, the real gateway package
 * and community-service's own setup handler, over real loopback TCP. Identities are generated per run; the
 * radio is a fake that records what it was handed. This is synthetic evidence only: no phone, radio, Wi-Fi
 * or gateway computer is involved, and it does not count as physical acceptance (see the hardware guide).
 */
import { randomUUID } from "crypto";
import { connect as tcpConnect, type AddressInfo, type Server, type Socket } from "net";
import { readFileSync, writeFileSync } from "fs";
import { join } from "path";
import { EmergencyPeerDirectory, LINK_PURPOSE } from "@/shared/src/emergency";
import { GatewayRadioTransport } from "@/features/emergency-radio/gateway/client";
import type { LocalSocketFactory } from "@/features/emergency-radio/gateway/socket";
import { EmergencyExchange } from "@/features/emergency-radio/exchange";
import { EmergencyStore } from "@/features/emergency-radio/storage";
import { nobleEmergencyCrypto } from "@/features/emergency-radio/crypto";
import { listen } from "../../../../packages/emergency-gateway/src";
import type { EmergencyGateway } from "../../../../packages/emergency-gateway/src";
import {
  GW_OPEN,
  NOW,
  OPEN,
  community,
  crypto,
  ctx,
  fakeRadio,
  folder,
  memberIdentity,
  memoryKv,
  openTestGateway,
  preparedContext,
  setUpGateway,
  type Community,
} from "../helpers/emergencyGateway";

/** The phone's socket over real TCP, counting what it writes (handshake, enrollment request, hello, frames). */
function tcpFactory(): LocalSocketFactory & { writes: number } {
  const f = (async (address: string, port: number) =>
    new Promise((resolve, reject) => {
      const s = tcpConnect({ host: address, port }, () => {
        s.off("error", reject);
        resolve({
          write: (b: Uint8Array) => {
            f.writes += 1;
            s.write(b);
          },
          onData: (h: (c: Uint8Array) => void) => {
            s.on("data", (c) => h(new Uint8Array(c)));
          },
          onClose: (h: () => void) => {
            s.on("close", () => h());
          },
          close: () => s.destroy(),
        });
      });
      s.once("error", reject);
    })) as unknown as LocalSocketFactory & { writes: number };
  f.writes = 0;
  return f;
}

async function serve(gateway: EmergencyGateway) {
  const server = await listen({ gateway, gates: GW_OPEN, purpose: LINK_PURPOSE.member, address: "127.0.0.1", port: 0 });
  const sockets = new Set<Socket>();
  server.on("connection", (s: Socket) => {
    sockets.add(s);
    s.on("close", () => sockets.delete(s));
  });
  return { server, sockets, port: (server.address() as AddressInfo).port };
}
/**
 * Runs in `finally`: destroys every connection the gateway accepted before closing the listener, so a failed
 * assertion that left the phone's link open is reported instead of hanging on server.close (Codex PR round 1).
 */
const stop = ({ server, sockets }: { server: Server; sockets: Set<Socket> }) => {
  for (const s of sockets) s.destroy();
  return new Promise<void>((r) => server.close(() => r()));
};

async function openOver(c: Community, pairing: Awaited<ReturnType<typeof setUpGateway>>, port: number, factory: LocalSocketFactory, identity: Awaited<ReturnType<typeof memberIdentity>>) {
  return GatewayRadioTransport.open({
    ctx: ctx(),
    socketFactory: factory,
    crypto,
    pairing: { ...pairing, address: "127.0.0.1", port },
    identity,
    prepared: preparedContext(c),
    stillCurrent: () => true,
    onFrame: () => undefined,
  });
}

describe("Sprint 159 software drill: member pairing over loopback TCP", () => {
  it("approved pairing: the enrollment verifies, hello is accepted and a status reaches the radio once", async () => {
    const c = await community();
    const gateway = openTestGateway(c);
    const pairing = await setUpGateway(c, gateway);
    const r = fakeRadio(c);
    await gateway.attachRadio(r.radio);
    const served = await serve(gateway);
    try {
      const identity = await memberIdentity(c);
      const factory = tcpFactory();
      const transport = await openOver(c, pairing, served.port, factory, identity);
      expect(factory.writes).toBe(3);
      const store = new EmergencyStore(memoryKv(), () => NOW);
      const directory = new EmergencyPeerDirectory({ crypto: nobleEmergencyCrypto, communityId: c.communityId, epoch: 1,
        selfDeviceId: identity.deviceId, adminKeys: c.adminKeys, releaseKey: c.releasePub, locationCount: 2, now: () => NOW });
      const exchange = new EmergencyExchange({ communityId: c.communityId, ...identity }, directory, store, transport, OPEN, () => NOW, randomUUID);
      await exchange.sendStatus("safe", 1);
      for (let i = 0; i < 20 && r.sent.length < 3; i += 1) await new Promise((res) => setTimeout(res, 10));
      expect(r.sent.length).toBe(3); // member introduction, lease introduction, status
      transport.close();
    } finally {
      await stop(served);
    }
  });

  it("refusal: a gateway whose approval does not verify gets no member traffic", async () => {
    const c = await community();
    const dir = folder();
    const first = openTestGateway(c, dir);
    const pairing = await setUpGateway(c, first);
    const file = join(dir, "provisioned.json");
    const saved = JSON.parse(readFileSync(file, "utf8"));
    saved.signedEnrollmentHex = "00".repeat(64);
    writeFileSync(file, JSON.stringify(saved));
    const forged = openTestGateway(c, dir);
    const r = fakeRadio(c);
    await forged.attachRadio(r.radio);
    const served = await serve(forged);
    try {
      const factory = tcpFactory();
      await expect(openOver(c, pairing, served.port, factory, await memberIdentity(c))).rejects.toThrow(/not approved/);
      expect(factory.writes).toBe(2); // handshake and the enrollment request: no hello, no frame
      expect(forged.pendingCount).toBe(0);
      expect(r.sent).toEqual([]);
    } finally {
      await stop(served);
    }
  });

  it("restart: the gateway reopens from its folder and pairs again without being set up again", async () => {
    const c = await community();
    const dir = folder();
    const gateway = openTestGateway(c, dir);
    const pairing = await setUpGateway(c, gateway);
    const before = gateway.memberPairingCode("127.0.0.1", 1);
    const restarted = openTestGateway(c, dir);
    expect(restarted.memberPairingCode("127.0.0.1", 1)).toEqual(before);
    const served = await serve(restarted);
    try {
      const factory = tcpFactory();
      const transport = await openOver(c, pairing, served.port, factory, await memberIdentity(c));
      expect(transport.isConnected).toBe(true);
      expect(factory.writes).toBe(3);
      transport.close();
    } finally {
      await stop(served);
    }
  });
});
