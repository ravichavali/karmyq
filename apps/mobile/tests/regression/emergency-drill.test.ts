/**
 * Sprint 157 (ADR-113): the Android emergency drill's core, tested in Node.
 *
 * What these tests prove: a queued check-in survives a restart, nothing is acknowledged before it is written, a
 * retransmitted check-in is stored once by the peer and once by the sync sink, late or repeated confirmations never
 * move a check-in backwards, and a sink that is down never reads as synced.
 *
 * What they do not prove: Bluetooth, LoRa, range, or two Android emulators. The transport is the local test relay
 * in `features/emergency-drill/fixture/`, reached over HTTP through the same adapters the Android drill uses.
 * Identities are generated fixtures; no real member data is read.
 */
import {
  DrillInbox,
  DrillOutbox,
  MemoryKeyValue,
  createHttpRelay,
  createHttpSink,
  runRecipientCycle,
  runSenderCycle,
  senderStage,
  type DrillMessage,
} from "../../features/emergency-drill";
// The fixture is plain Node so it can run beside two emulators without a build step.
const {
  startDrillFixture,
  // eslint-disable-next-line @typescript-eslint/no-require-imports
} = require("../../features/emergency-drill/fixture/server");

const SENDER = "drill-test-sender-a";
const RECIPIENT = "drill-test-recipient-b";

function fixedClock() {
  let t = Date.parse("2026-12-18T00:00:00.000Z");
  return () => new Date((t += 1000)).toISOString();
}

function counterIds() {
  let n = 0;
  return () => `drill-test-${String(++n).padStart(4, "0")}`;
}

async function openOutbox(kv: MemoryKeyValue, newId = counterIds()) {
  return DrillOutbox.open(kv, { clock: fixedClock(), newId });
}

async function openInbox(kv: MemoryKeyValue) {
  return DrillInbox.open(kv, { self: RECIPIENT, clock: fixedClock() });
}

describe("Sprint 157 emergency drill: persistence", () => {
  it("keeps a queued check-in across a restart, with the same message ID", async () => {
    const kv = new MemoryKeyValue();
    const before = await openOutbox(kv);
    const queued = await before.queueCheckIn({
      sender: SENDER,
      recipient: RECIPIENT,
    });

    const after = await openOutbox(kv); // a restart: a new instance over the same durable storage
    const records = await after.list();
    expect(records).toHaveLength(1);
    expect(records[0].message.id).toBe(queued.message.id);
    expect(records[0].message.kind).toBe("im-safe");
    expect(senderStage(records[0])).toBe("queued");
  });

  it("does not report a check-in as queued when the write fails", async () => {
    const kv = new MemoryKeyValue();
    const outbox = await openOutbox(kv);
    kv.failNextWrites(1);
    await expect(
      outbox.queueCheckIn({ sender: SENDER, recipient: RECIPIENT }),
    ).rejects.toThrow();
    expect(await (await openOutbox(kv)).list()).toHaveLength(0);
  });

  it("sends no peer receipt until the incoming check-in is written", async () => {
    const kv = new MemoryKeyValue();
    const inbox = await openInbox(kv);
    const message: DrillMessage = {
      id: "drill-test-0001",
      kind: "im-safe",
      sender: SENDER,
      recipient: RECIPIENT,
      createdAt: "2026-12-18T00:00:01.000Z",
    };
    kv.failNextWrites(1);
    await expect(inbox.receive(message)).rejects.toThrow();
    expect(await (await openInbox(kv)).list()).toHaveLength(0);

    const receipt = await inbox.receive(message);
    expect(receipt).toMatchObject({
      messageId: message.id,
      recipient: RECIPIENT,
    });
    expect(await (await openInbox(kv)).list()).toHaveLength(1);
  });

  it("stores a retransmitted check-in once and receipts it each time", async () => {
    const kv = new MemoryKeyValue();
    const inbox = await openInbox(kv);
    const message: DrillMessage = {
      id: "drill-test-0002",
      kind: "im-safe",
      sender: SENDER,
      recipient: RECIPIENT,
      createdAt: "2026-12-18T00:00:01.000Z",
    };
    const first = await inbox.receive(message);
    const second = await inbox.receive({ ...message });
    expect(second.messageId).toBe(first.messageId);
    expect(second.receivedAt).toBe(first.receivedAt);
    expect(await (await openInbox(kv)).list()).toHaveLength(1);
  });

  it("refuses a check-in addressed to someone else or of another kind", async () => {
    const inbox = await openInbox(new MemoryKeyValue());
    const base = {
      id: "drill-test-0003",
      kind: "im-safe" as const,
      sender: SENDER,
      recipient: RECIPIENT,
      createdAt: "2026-12-18T00:00:01.000Z",
    };
    await expect(
      inbox.receive({ ...base, recipient: "someone-else" }),
    ).rejects.toThrow();
    await expect(
      inbox.receive({ ...base, kind: "help" } as unknown as DrillMessage),
    ).rejects.toThrow();
    await expect(inbox.receive({ ...base, id: "../escape" })).rejects.toThrow();
    expect(await inbox.list()).toHaveLength(0);
  });

  it("never moves a check-in backwards on late, repeated or foreign confirmations", async () => {
    const kv = new MemoryKeyValue();
    const outbox = await openOutbox(kv);
    const { message } = await outbox.queueCheckIn({
      sender: SENDER,
      recipient: RECIPIENT,
    });

    await outbox.applyPeerReceipt({
      messageId: message.id,
      recipient: RECIPIENT,
      receivedAt: "2026-12-18T00:01:00.000Z",
    });
    await outbox.applySyncConfirmation({
      messageId: message.id,
      storedAt: "2026-12-18T00:02:00.000Z",
    });
    // A late relay acceptance and a repeated receipt with another time arrive afterwards.
    await outbox.applyRelayAccepted(message.id);
    await outbox.applyPeerReceipt({
      messageId: message.id,
      recipient: RECIPIENT,
      receivedAt: "2026-12-18T09:00:00.000Z",
    });
    // A receipt from someone the check-in was not addressed to, and one for an unknown message.
    await outbox.applyPeerReceipt({
      messageId: message.id,
      recipient: "someone-else",
      receivedAt: "2026-12-18T09:00:00.000Z",
    });
    await outbox.applyPeerReceipt({
      messageId: "drill-test-9999",
      recipient: RECIPIENT,
      receivedAt: "2026-12-18T09:00:00.000Z",
    });

    const [record] = await (await openOutbox(kv)).list();
    expect(senderStage(record)).toBe("synced");
    expect(record.peerReceivedAt).toBe("2026-12-18T00:01:00.000Z");
    expect(record.syncedAt).toBe("2026-12-18T00:02:00.000Z");
    expect(await (await openOutbox(kv)).list()).toHaveLength(1);
  });

  it("keeps peer receipt and sync evidence apart: sync alone is not a peer receipt", async () => {
    const outbox = await openOutbox(new MemoryKeyValue());
    const { message } = await outbox.queueCheckIn({
      sender: SENDER,
      recipient: RECIPIENT,
    });
    await outbox.applySyncConfirmation({
      messageId: message.id,
      storedAt: "2026-12-18T00:02:00.000Z",
    });
    const [record] = await outbox.list();
    expect(record.peerReceivedAt).toBeNull();
    expect(record.syncedAt).toBe("2026-12-18T00:02:00.000Z");
    expect(senderStage(record)).not.toBe("synced");
    expect(senderStage(record)).not.toBe("peer-received");
  });
});

describe("Sprint 157 emergency drill: the spec's outage sequence over the local test relay", () => {
  let fixture: Awaited<ReturnType<typeof startDrillFixture>>;

  beforeEach(async () => {
    fixture = await startDrillFixture({
      host: "127.0.0.1",
      relayPort: 0,
      sinkPort: 0,
      controlPort: null,
    });
  });

  afterEach(async () => {
    await fixture.close();
  });

  it("delivers one check-in to one inbox and one sink record through restart, dropped receipt and dropped sync response", async () => {
    const senderKv = new MemoryKeyValue();
    const recipientKv = new MemoryKeyValue();
    const relay = createHttpRelay(fixture.relayUrl);
    const sink = createHttpSink(fixture.sinkUrl);

    // 1. Queue while the relay and the sink are both unreachable.
    fixture.set({ relayOnline: false, sinkOnline: false });
    let outbox = await openOutbox(senderKv);
    const { message } = await outbox.queueCheckIn({
      sender: SENDER,
      recipient: RECIPIENT,
    });
    const offline = await runSenderCycle(outbox, relay, sink);
    expect(offline.errors.length).toBeGreaterThan(0);
    expect(senderStage((await outbox.list())[0])).toBe("queued");

    // 2. Restart the sender, then bring up only the local peer relay. The sink stays down.
    outbox = await openOutbox(senderKv);
    fixture.set({ relayOnline: true });
    await runSenderCycle(outbox, relay, sink);
    expect(senderStage((await outbox.list())[0])).toBe("accepted-by-simulator");

    // 3. The recipient stores it, but the relay drops its first receipt.
    const inbox = await openInbox(recipientKv);
    fixture.set({ dropNextReceipt: true });
    await runRecipientCycle(inbox, relay);
    await runSenderCycle(outbox, relay, sink);
    expect((await outbox.list())[0].peerReceivedAt).toBeNull();

    // 4. Replay: the relay delivers again, the inbox keeps one record, and the receipt arrives.
    await runRecipientCycle(inbox, relay);
    await runSenderCycle(outbox, relay, sink);
    expect(senderStage((await outbox.list())[0])).toBe("peer-received");
    expect(await (await openInbox(recipientKv)).list()).toHaveLength(1);

    // 5. Restore the sink and drop its first response: stored, but not confirmed to the sender.
    fixture.set({ sinkOnline: true, dropNextSinkResponse: true });
    const lost = await runSenderCycle(outbox, relay, sink);
    expect(lost.errors.length).toBeGreaterThan(0);
    expect((await outbox.list())[0].syncedAt).toBeNull();
    expect(fixture.sinkRecords()).toHaveLength(1);

    // 6. The retry confirms it without a second logical record.
    await runSenderCycle(outbox, relay, sink);
    const [record] = await (await openOutbox(senderKv)).list();
    expect(senderStage(record)).toBe("synced");
    expect(record.message.id).toBe(message.id);
    expect(fixture.sinkRecords()).toHaveLength(1);
    expect(fixture.sinkRecords()[0].messageId).toBe(message.id);
    expect(await (await openInbox(recipientKv)).list()).toHaveLength(1);
  });

  it("resends a check-in the relay accepted but lost before the recipient fetched it", async () => {
    const senderKv = new MemoryKeyValue();
    const recipientKv = new MemoryKeyValue();
    const relayPort = Number(new URL(fixture.relayUrl).port);
    const sinkPort = Number(new URL(fixture.sinkUrl).port);
    const relay = createHttpRelay(fixture.relayUrl);
    const sink = createHttpSink(fixture.sinkUrl);
    const outbox = await openOutbox(senderKv);
    await outbox.queueCheckIn({ sender: SENDER, recipient: RECIPIENT });
    await runSenderCycle(outbox, relay, sink);
    expect(senderStage((await outbox.list())[0])).toBe("accepted-by-simulator");

    // The relay restarts and forgets what it held. Acceptance was never a peer receipt.
    await fixture.close();
    fixture = await startDrillFixture({
      host: "127.0.0.1",
      relayPort,
      sinkPort,
      controlPort: null,
    });

    // A pass may first hit a connection the old relay dropped; the drill retries on its next pass, as here.
    await runSenderCycle(outbox, relay, sink);
    await runSenderCycle(outbox, relay, sink);
    expect(fixture.state().pending).toHaveLength(1);
    await runRecipientCycle(await openInbox(recipientKv), relay);
    await runSenderCycle(outbox, relay, sink);
    expect((await outbox.list())[0].peerReceivedAt).not.toBeNull();
    expect(await (await openInbox(recipientKv)).list()).toHaveLength(1);
  });

  it("keeps a stored receipt when the same receipt arrives again late", async () => {
    const outbox = await openOutbox(new MemoryKeyValue());
    const inbox = await openInbox(new MemoryKeyValue());
    const relay = createHttpRelay(fixture.relayUrl);
    const sink = createHttpSink(fixture.sinkUrl);
    const { message } = await outbox.queueCheckIn({
      sender: SENDER,
      recipient: RECIPIENT,
    });
    await runSenderCycle(outbox, relay, sink);
    await runRecipientCycle(inbox, relay);

    // A repeat of the receipt the relay already holds, e.g. a retry after a timed-out response.
    const receipt = await inbox.receive(message);
    await relay.submitReceipt(receipt);

    await runSenderCycle(outbox, relay, sink);
    expect((await outbox.list())[0].peerReceivedAt).toBe(receipt.receivedAt);
  });

  it("never reports synced while the sink is down, even with the relay up", async () => {
    const outbox = await openOutbox(new MemoryKeyValue());
    await outbox.queueCheckIn({ sender: SENDER, recipient: RECIPIENT });
    fixture.set({ sinkOnline: false });
    const report = await runSenderCycle(
      outbox,
      createHttpRelay(fixture.relayUrl),
      createHttpSink(fixture.sinkUrl),
    );
    expect(report.synced).toBe(0);
    expect(report.errors.some((e: string) => /sync/i.test(e))).toBe(true);
    expect((await outbox.list())[0].syncedAt).toBeNull();
    expect(fixture.sinkRecords()).toHaveLength(0);
  });
});
