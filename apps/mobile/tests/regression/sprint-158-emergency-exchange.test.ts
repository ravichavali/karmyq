/**
 * Sprint 158 (plan Tasks 3, 8, 9): the shared exchange both transports use, on fake radios.
 * Node's crypto stands in for the phone's hardware keys; the verifier is the real noble adapter.
 */
import {
  createECDH,
  createHash,
  generateKeyPairSync,
  randomBytes,
  randomUUID,
  sign as nodeSign,
  hkdfSync,
  createDecipheriv,
} from "crypto";
import {
  EmergencyPeerDirectory,
  encodeLeaseIntroduction,
  encodeReceipt,
  encodeMemberIntroduction,
  envelopeInfo,
  keyId,
} from "@/shared/src/emergency";
import {
  nobleEmergencyCrypto,
  openEnvelope,
  sealEnvelope,
} from "@/features/emergency-radio/crypto";
import {
  EmergencyStore,
  type EmergencyKeyValue,
} from "@/features/emergency-radio/storage";
import {
  EmergencyExchange,
  type RadioTransport,
} from "@/features/emergency-radio/exchange";
import { RELEASE_GATES, canTransmit } from "@/features/emergency-radio/gates";
import { leaseFrom } from "@/features/emergency-radio/lease";

const NOW = 1_800_000_000;
const OPEN = { transmit: true, adminSetup: false };

function key() {
  const { privateKey, publicKey } = generateKeyPairSync("ec", {
    namedCurve: "P-256",
  });
  const jwk = publicKey.export({ format: "jwk" });
  const x = Buffer.from(jwk.x as string, "base64url");
  const y = Buffer.from(jwk.y as string, "base64url");
  const pub = new Uint8Array(33);
  pub[0] = (y[31] & 1) === 1 ? 3 : 2;
  pub.set(x, 1);
  return {
    publicKey: pub,
    sign: (m: Uint8Array) =>
      new Uint8Array(
        nodeSign("sha256", m, { key: privateKey, dsaEncoding: "ieee-p1363" }),
      ),
  };
}

function memoryKv(): EmergencyKeyValue & {
  data: Map<string, string>;
  failWrites: boolean;
} {
  const data = new Map<string, string>();
  const kv = {
    data,
    failWrites: false,
    getItem: async (k: string) => data.get(k) ?? null,
    setItem: async (k: string, v: string) => {
      if (kv.failWrites) throw new Error("disk full");
      data.set(k, v);
    },
    deleteItem: async (k: string) => {
      data.delete(k);
    },
  };
  return kv;
}

/** A radio channel every attached device hears, recording what was sent. */
function radio() {
  const listeners: { id: string; on: (f: Uint8Array) => Promise<unknown> }[] =
    [];
  const sent: { from: string; frame: Uint8Array }[] = [];
  return {
    sent,
    transport(id: string, kind: "ble" | "gateway" = "ble"): RadioTransport {
      return {
        kind,
        send: async (frame) => {
          sent.push({ from: id, frame });
        },
      };
    },
    listen(id: string, on: (f: Uint8Array) => Promise<unknown>) {
      listeners.push({ id, on });
    },
    async deliverAll() {
      while (sent.length) {
        const { from, frame } = sent.shift()!;
        for (const l of listeners) if (l.id !== from) await l.on(frame);
      }
    },
  };
}

async function community() {
  const admin = key();
  const release = key();
  const communityId = randomUUID();
  const epoch = 2;
  const device = async () => {
    const k = key();
    const deviceId = randomUUID();
    return {
      deviceId,
      key: k,
      memberIntroduction: await encodeMemberIntroduction(
        {
          communityId,
          epoch,
          deviceId,
          memberSigningKey: k.publicKey,
          expiresAt: NOW + 10 * 86_400,
          adminKeyId: keyId(nobleEmergencyCrypto, admin.publicKey),
        },
        admin,
      ),
      leaseIntroduction: await encodeLeaseIntroduction(
        {
          communityId,
          epoch,
          deviceId,
          expiresAt: NOW + 5 * 86_400,
          releaseKeyId: keyId(nobleEmergencyCrypto, release.publicKey),
        },
        release,
      ),
    };
  };
  const exchange = (
    d: Awaited<ReturnType<typeof device>>,
    kv: EmergencyKeyValue,
    transport: RadioTransport,
    gates = OPEN,
  ) => {
    const store = new EmergencyStore(kv, () => NOW);
    const directory = new EmergencyPeerDirectory({
      crypto: nobleEmergencyCrypto,
      communityId,
      epoch,
      selfDeviceId: d.deviceId,
      adminKeys: [admin.publicKey, key().publicKey],
      releaseKey: release.publicKey,
      locationCount: 3,
      now: () => NOW,
    });
    return {
      store,
      ex: new EmergencyExchange(
        {
          communityId,
          epoch,
          deviceId: d.deviceId,
          memberIntroduction: d.memberIntroduction,
          leaseIntroduction: d.leaseIntroduction,
          leaseExpiresAt: NOW + 5 * 86_400,
          signer: d.key,
        },
        directory,
        store,
        transport,
        gates,
        () => NOW,
        randomUUID,
      ),
    };
  };
  return { communityId, epoch, device, exchange };
}

describe("emergency exchange on fake radios", () => {
  it("records peer receipt only from the receiver's signed receipt, after both sides stored durably", async () => {
    const c = await community();
    const air = radio();
    const [alice, bob] = [await c.device(), await c.device()];
    const a = c.exchange(alice, memoryKv(), air.transport(alice.deviceId));
    const b = c.exchange(bob, memoryKv(), air.transport(bob.deviceId));
    air.listen(alice.deviceId, (f) => a.ex.receive(f));
    air.listen(bob.deviceId, (f) => b.ex.receive(f));

    const id = await a.ex.sendStatus("need_help", 2);
    const [queued] = await a.store.outbox({
      communityId: c.communityId,
      epoch: c.epoch,
    });
    expect(queued).toMatchObject({
      messageId: id,
      transport: "ble",
      peerReceivedAt: null,
    });
    expect(queued.handedToRadioAt).not.toBeNull(); // handed to radio is not peer receipt

    await air.deliverAll();
    expect(
      await b.store.storeInbound({
        messageId: id,
        deviceId: alice.deviceId,
        status: "need_help",
        location: 2,
        createdAt: NOW,
        communityId: c.communityId,
        epoch: c.epoch,
      }),
    ).toBe(false);
    const [done] = await a.store.outbox({
      communityId: c.communityId,
      epoch: c.epoch,
    });
    expect(done).toMatchObject({ messageId: id, receivedBy: bob.deviceId });
    expect(done.peerReceivedAt).toBe(NOW);
    // Bob's screen reads the verified status from his inbox for this community and epoch only (Codex round 3).
    expect(
      await b.store.inbox({ communityId: c.communityId, epoch: c.epoch }),
    ).toEqual([
      expect.objectContaining({
        messageId: id,
        deviceId: alice.deviceId,
        status: "need_help",
        location: 2,
      }),
    ]);
    expect(
      await b.store.inbox({ communityId: randomUUID(), epoch: c.epoch }),
    ).toEqual([]);
    expect(
      await b.store.inbox({ communityId: c.communityId, epoch: c.epoch + 1 }),
    ).toEqual([]);
  });

  it("refuses to send, and sends nothing, when the store cannot write", async () => {
    const c = await community();
    const air = radio();
    const alice = await c.device();
    const kv = memoryKv();
    kv.failWrites = true;
    const a = c.exchange(alice, kv, air.transport(alice.deviceId));
    await expect(a.ex.sendStatus("safe", 0)).rejects.toThrow(/disk full/);
    expect(air.sent).toHaveLength(0);
  });

  it("sends nothing at all while the release gate is closed", async () => {
    const c = await community();
    const air = radio();
    const alice = await c.device();
    const a = c.exchange(
      alice,
      memoryKv(),
      air.transport(alice.deviceId),
      RELEASE_GATES,
    );
    expect(RELEASE_GATES.transmit).toBe(false);
    await expect(a.ex.sendStatus("safe", 0)).rejects.toThrow(/not available/);
    expect(air.sent).toHaveLength(0);
    expect(canTransmit(OPEN, { expiresAt: NOW - 1 }, NOW)).toBe(false);
  });

  it("survives a restart: the pending status is resent, the receiver keeps one record and the sender one receipt", async () => {
    const c = await community();
    const air = radio();
    const [alice, bob] = [await c.device(), await c.device()];
    const aliceKv = memoryKv();
    const first = c.exchange(alice, aliceKv, air.transport(alice.deviceId));
    const id = await first.ex.sendStatus("can_help", 0);
    air.sent.length = 0; // the radio lost everything

    const restarted = c.exchange(alice, aliceKv, air.transport(alice.deviceId));
    const b = c.exchange(bob, memoryKv(), air.transport(bob.deviceId));
    air.listen(alice.deviceId, (f) => restarted.ex.receive(f));
    air.listen(bob.deviceId, (f) => b.ex.receive(f));
    expect(await restarted.ex.retryPending()).toBe(1);
    await air.deliverAll();
    expect(await restarted.ex.retryPending()).toBe(0);
    await restarted.ex.receive(new Uint8Array(0));
    expect(
      await b.store.storeInbound({
        messageId: id,
        deviceId: alice.deviceId,
        status: "can_help",
        location: 0,
        createdAt: NOW,
        communityId: c.communityId,
        epoch: c.epoch,
      }),
    ).toBe(false);
    expect(
      (
        await restarted.store.outbox({
          communityId: c.communityId,
          epoch: c.epoch,
        })
      ).filter((r) => r.peerReceivedAt),
    ).toHaveLength(1);
  });

  it("does not count a forged receipt from a device without current introductions", async () => {
    const c = await community();
    const air = radio();
    const alice = await c.device();
    const a = c.exchange(alice, memoryKv(), air.transport(alice.deviceId));
    const id = await a.ex.sendStatus("safe", 0);
    const stranger = key();
    const forged = await encodeReceipt(
      {
        communityId: c.communityId,
        epoch: c.epoch,
        messageId: id,
        receiverDeviceId: randomUUID(),
        senderDeviceId: alice.deviceId,
      },
      stranger,
    );
    const [result] = await a.ex.receive(forged);
    expect(result.state).toBe("pending");
    expect(
      (await a.store.outbox({ communityId: c.communityId, epoch: c.epoch }))[0]
        .peerReceivedAt,
    ).toBeNull();
  });
});

describe("noble crypto adapter", () => {
  it("verifies signatures from Node (hardware-equivalent) keys, both halves of s", () => {
    const k = key();
    for (let i = 0; i < 20; i += 1) {
      const m = randomBytes(40);
      expect(nobleEmergencyCrypto.verify(k.publicKey, m, k.sign(m))).toBe(true);
      expect(
        nobleEmergencyCrypto.verify(k.publicKey, randomBytes(40), k.sign(m)),
      ).toBe(false);
    }
  });

  it("seals an envelope a Node peer (the gateway) can open, bound to its holder and epoch", () => {
    const holder = createECDH("prime256v1");
    holder.generateKeys();
    const holderPub = new Uint8Array(holder.getPublicKey(null, "compressed"));
    const ctx = { communityId: randomUUID(), epoch: 3, holderId: randomUUID() };
    const channelKey = randomBytes(32);
    const env = sealEnvelope(
      holderPub,
      channelKey,
      ctx,
      (n) => new Uint8Array(randomBytes(n)),
    );

    // Node side, as the gateway implements it.
    const eph = env.slice(1, 34);
    const shared = holder.computeSecret(Buffer.from(eph));
    const info = Buffer.from(envelopeInfo(ctx));
    const k = Buffer.from(
      hkdfSync("sha256", shared, Buffer.from(eph), info, 32),
    );
    const body = env.slice(46);
    const d = createDecipheriv("aes-256-gcm", k, env.slice(34, 46));
    d.setAAD(info);
    d.setAuthTag(Buffer.from(body.slice(body.length - 16)));
    const opened = Buffer.concat([
      d.update(Buffer.from(body.slice(0, body.length - 16))),
      d.final(),
    ]);
    expect(opened.equals(channelKey)).toBe(true);

    // The phone side opens it with the ECDH x-coordinate its hardware key returns.
    expect(
      Buffer.from(openEnvelope(env, new Uint8Array(shared), ctx)).equals(
        channelKey,
      ),
    ).toBe(true);
    expect(() =>
      openEnvelope(env, new Uint8Array(shared), { ...ctx, epoch: 4 }),
    ).toThrow();
    expect(createHash("sha256").update(channelKey).digest().length).toBe(32);
  });
});

describe("transmit lease belongs to this enrollment", () => {
  it("refuses a lease for another community, epoch or device", async () => {
    const release = key();
    const enrollment = {
      communityId: randomUUID(),
      epoch: 2,
      deviceId: randomUUID(),
    };
    const make = async (over: Partial<typeof enrollment>) => {
      const f = { ...enrollment, ...over };
      return Buffer.from(
        await encodeLeaseIntroduction(
          {
            communityId: f.communityId,
            epoch: f.epoch,
            deviceId: f.deviceId,
            expiresAt: NOW + 60,
            releaseKeyId: keyId(nobleEmergencyCrypto, release.publicKey),
          },
          release,
        ),
      ).toString("base64");
    };
    expect(
      leaseFrom(await make({}), enrollment, release.publicKey).expiresAt,
    ).toBe(NOW + 60);
    for (const over of [
      { communityId: randomUUID() },
      { epoch: 1 },
      { deviceId: randomUUID() },
    ]) {
      await expect(
        (async () =>
          leaseFrom(await make(over), enrollment, release.publicKey))(),
      ).rejects.toThrow(/not for this phone/);
    }
  });

  it("refuses a lease not signed by the pinned release key, or with a changed expiry (Codex round 2)", async () => {
    const release = key();
    const other = key();
    const enrollment = {
      communityId: randomUUID(),
      epoch: 2,
      deviceId: randomUUID(),
    };
    const signedBy = async (
      signer: ReturnType<typeof key>,
      idOf: ReturnType<typeof key>,
    ) =>
      encodeLeaseIntroduction(
        {
          ...enrollment,
          expiresAt: NOW + 60,
          releaseKeyId: keyId(nobleEmergencyCrypto, idOf.publicKey),
        },
        signer,
      );
    const b64 = (b: Uint8Array) => Buffer.from(b).toString("base64");
    // Another key signs and names itself; another key signs but names the pinned key.
    expect(() =>
      leaseFrom(b64(Buffer.from([])), enrollment, release.publicKey),
    ).toThrow();
    await expect(
      (async () =>
        leaseFrom(
          b64(await signedBy(other, other)),
          enrollment,
          release.publicKey,
        ))(),
    ).rejects.toThrow(/not signed by the pinned/);
    await expect(
      (async () =>
        leaseFrom(
          b64(await signedBy(other, release)),
          enrollment,
          release.publicKey,
        ))(),
    ).rejects.toThrow(/not signed by the pinned/);
    // A valid lease with its expiry bytes changed no longer verifies.
    const good = await signedBy(release, release);
    const tampered = Uint8Array.from(good);
    const at = Buffer.from(tampered).indexOf(Buffer.from(u32be(NOW + 60)));
    expect(at).toBeGreaterThan(0);
    tampered.set(u32be(NOW + 86_400), at);
    await expect(
      (async () => leaseFrom(b64(tampered), enrollment, release.publicKey))(),
    ).rejects.toThrow();
    expect(leaseFrom(b64(good), enrollment, release.publicKey).expiresAt).toBe(
      NOW + 60,
    );
  });
});

function u32be(n: number): Uint8Array {
  return Uint8Array.from([
    (n >>> 24) & 255,
    (n >>> 16) & 255,
    (n >>> 8) & 255,
    n & 255,
  ]);
}

describe("message store under concurrent use", () => {
  /** A store whose reads and writes yield, so unserialised operations would interleave. */
  function slowKv(): EmergencyKeyValue {
    const data = new Map<string, string>();
    const tick = () => new Promise((r) => setImmediate(r));
    return {
      getItem: async (k) => {
        await tick();
        return data.get(k) ?? null;
      },
      setItem: async (k, v) => {
        await tick();
        data.set(k, v);
      },
      deleteItem: async (k) => {
        await tick();
        data.delete(k);
      },
    };
  }
  const scope = { communityId: randomUUID(), epoch: 1 };

  it("keeps every message when several are saved at once", async () => {
    const store = new EmergencyStore(slowKv(), () => NOW);
    const ids = Array.from({ length: 5 }, () => randomUUID());
    await Promise.all(ids.map((id) => store.queue(id, "AA==", scope)));
    expect((await store.outbox(scope)).map((r) => r.messageId).sort()).toEqual(
      [...ids].sort(),
    );
  });

  it("a radio handoff and a receipt at the same time both stay recorded", async () => {
    const store = new EmergencyStore(slowKv(), () => NOW);
    const id = randomUUID();
    await store.queue(id, "AA==", scope);
    await Promise.all([
      store.markHandedToRadio(id, "ble"),
      store.markPeerReceived(id, randomUUID()),
    ]);
    const [r] = await store.outbox(scope);
    expect(r.handedToRadioAt).toBe(NOW);
    expect(r.peerReceivedAt).toBe(NOW);
  });

  it("retries only this community and epoch's messages, and none older than a credential can last", async () => {
    let now = NOW;
    const store = new EmergencyStore(slowKv(), () => now);
    const mine = randomUUID();
    await store.queue(mine, "AA==", scope);
    await store.queue(randomUUID(), "AA==", { ...scope, epoch: 2 });
    await store.queue(randomUUID(), "AA==", {
      communityId: randomUUID(),
      epoch: 1,
    });
    expect((await store.pending(scope)).map((r) => r.messageId)).toEqual([
      mine,
    ]);
    now = NOW + 31 * 86_400;
    expect(await store.pending(scope)).toEqual([]);
  });
});
