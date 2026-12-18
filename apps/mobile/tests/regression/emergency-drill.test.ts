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
import { execFileSync } from "child_process";
import {
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "fs";
import { tmpdir } from "os";
import { join, resolve } from "path";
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
  DEFAULT_SINK_FILE,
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

  it("keeps the first receipt when the check-in is offered again and a later receipt follows", async () => {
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
    const [first] = fixture.state().receipts;

    // The sender offers the check-in again before it has collected that receipt, then a different receipt
    // for the same message reaches the relay.
    await relay.submit(message);
    await relay.submitReceipt({
      messageId: message.id,
      recipient: RECIPIENT,
      receivedAt: "2026-12-19T09:00:00.000Z",
    });

    expect(fixture.state().pending).toHaveLength(0);
    expect(fixture.state().receipts).toEqual([first]);
    // Someone other than the recipient cannot answer for it, before or after the first receipt.
    await expect(
      relay.submitReceipt({
        messageId: message.id,
        recipient: "drill-test-someone-c",
        receivedAt: "2026-12-19T09:01:00.000Z",
      }),
    ).rejects.toThrow(/403/);
    expect(fixture.state().receipts).toEqual([first]);
    await runSenderCycle(outbox, relay, sink);
    expect((await outbox.list())[0].peerReceivedAt).toBe(first.receivedAt);
  });

  it("keeps a confirmed sync record when the fixture restarts", async () => {
    const dir = mkdtempSync(join(tmpdir(), "karmyq-drill-sink-"));
    try {
      const sinkFile = join(dir, "sink.json");
      await fixture.close();
      fixture = await startDrillFixture({
        host: "127.0.0.1",
        relayPort: 0,
        sinkPort: 0,
        controlPort: null,
        sinkFile,
      });
      const relay = createHttpRelay(fixture.relayUrl);
      const sink = createHttpSink(fixture.sinkUrl);
      const outbox = await openOutbox(new MemoryKeyValue());
      await outbox.queueCheckIn({ sender: SENDER, recipient: RECIPIENT });
      await runSenderCycle(outbox, relay, sink);
      const [confirmed] = fixture.sinkRecords();
      expect((await outbox.list())[0].syncedAt).toBe(confirmed.storedAt);

      await fixture.close();
      fixture = await startDrillFixture({
        host: "127.0.0.1",
        relayPort: 0,
        sinkPort: 0,
        controlPort: null,
        sinkFile,
      });
      expect(fixture.sinkRecords()).toEqual([confirmed]);
      expect(readdirSync(dir)).toEqual(["sink.json"]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("refuses to start from a sync file it did not write", async () => {
    const dir = mkdtempSync(join(tmpdir(), "karmyq-drill-sink-"));
    try {
      const sinkFile = join(dir, "sink.json");
      for (const text of ["[null]", '[{"messageId":"x"}]', "{}"]) {
        writeFileSync(sinkFile, text);
        await expect(
          startDrillFixture({
            host: "127.0.0.1",
            relayPort: 0,
            sinkPort: 0,
            controlPort: null,
            sinkFile,
          }),
        ).rejects.toThrow(/not a drill sink file/);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("records each injected fault, so a later pass cannot hide that it happened", async () => {
    const outbox = await openOutbox(new MemoryKeyValue());
    const inbox = await openInbox(new MemoryKeyValue());
    const relay = createHttpRelay(fixture.relayUrl);
    const sink = createHttpSink(fixture.sinkUrl);
    const { message } = await outbox.queueCheckIn({
      sender: SENDER,
      recipient: RECIPIENT,
    });
    fixture.set({ sinkOnline: false });
    await runSenderCycle(outbox, relay, sink);
    fixture.set({ dropNextReceipt: true });
    await runRecipientCycle(inbox, relay);
    await runRecipientCycle(inbox, relay);
    fixture.set({ sinkOnline: true, dropNextSinkResponse: true });
    await runSenderCycle(outbox, relay, sink);
    await runSenderCycle(outbox, relay, sink);

    expect(senderStage((await outbox.list())[0])).toBe("synced");
    expect(
      fixture
        .state()
        .events.map((e: { type: string; messageId: string }) => [
          e.type,
          e.messageId,
        ]),
    ).toEqual([
      ["receipt-dropped", message.id],
      ["sink-response-dropped", message.id],
    ]);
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

describe("Sprint 157 emergency drill: reaches nothing but the local test relay and sync store", () => {
  const DRILL = resolve(__dirname, "../../features/emergency-drill");
  // An allowlist, so a new import stays out until someone adds it here on purpose.
  const APP_IMPORTS = new Set([
    "react",
    "react-native",
    "expo",
    "expo-secure-store",
  ]);

  function imports(file: string): string[] {
    const source = readFileSync(file, "utf8");
    const found = [
      ...source.matchAll(/\bfrom\s+["']([^"']+)["']/g),
      ...source.matchAll(/\brequire\(\s*["']([^"']+)["']\s*\)/g),
      ...source.matchAll(/\bimport\(\s*["']([^"']+)["']\s*\)/g),
      ...source.matchAll(/^\s*import\s+["']([^"']+)["']/gm),
    ];
    return found.map((m) => m[1]);
  }

  // Every app file, in any subfolder, except the fixture, which never runs on the phone.
  const appFiles = (readdirSync(DRILL, { recursive: true }) as string[])
    .map((f) => f.split("\\").join("/"))
    .filter((f) => /\.(ts|tsx|js)$/.test(f) && !f.startsWith("fixture/"));

  it("the drill's app files import only React Native, Expo SecureStore and each other", () => {
    expect(appFiles.length).toBeGreaterThan(5);
    const outside = appFiles.flatMap((f) =>
      imports(join(DRILL, f))
        .filter(
          (spec) =>
            !(spec.startsWith("./") && !spec.startsWith("./fixture")) &&
            !APP_IMPORTS.has(spec),
        )
        .map((spec) => `${f}: ${spec}`),
    );
    expect(outside).toEqual([]);
  });

  it("only transport.ts makes network calls", () => {
    const callers = appFiles.filter(
      (f) =>
        f !== "transport.ts" &&
        /\bfetch\b|XMLHttpRequest|WebSocket|EventSource/.test(
          // Text inside quotes, such as an error message, is not a call.
          readFileSync(join(DRILL, f), "utf8").replace(
            /(["'`])(?:\\.|(?!\1)[^\\])*\1/g,
            '""',
          ),
        ),
    );
    expect(callers).toEqual([]);
  });

  it("the fixture server uses only Node's own modules", () => {
    const specs = imports(join(DRILL, "fixture/server.js"));
    expect(specs.length).toBeGreaterThan(0);
    expect(specs.filter((spec) => !spec.startsWith("node:"))).toEqual([]);
  });

  // CodeQL (ADR-060 gate) blocks a file path read from the environment or a fixed name in the temp folder.
  it("the fixture keeps its sync records in a fixed, git-ignored folder beside it", () => {
    expect(DEFAULT_SINK_FILE).toBe(join(DRILL, "fixture/.drill-data/sink.json"));
    expect(() =>
      execFileSync("git", ["check-ignore", "-q", DEFAULT_SINK_FILE], {
        cwd: DRILL,
      }),
    ).not.toThrow();
    const source = readFileSync(join(DRILL, "fixture/server.js"), "utf8");
    expect(source).not.toMatch(/process\.env\.\w*FILE/);
    expect(source.match(/tmpdir\(\)/g) ?? []).toHaveLength(
      source.match(/mkdtempSync\(path\.join\(os\.tmpdir\(\)/g)?.length ?? 0,
    );
  });
});
