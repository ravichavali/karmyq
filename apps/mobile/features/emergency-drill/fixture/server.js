#!/usr/bin/env node
/**
 * Local test fixture for the Android emergency drill (Sprint 157, ADR-113).
 *
 * Two independent HTTP servers on the developer's machine:
 *   - a SIMULATED peer relay (not Bluetooth, not LoRa, no range), and
 *   - an isolated drill sync sink that upserts by message ID, standing in for "the server is back".
 * Turning the sink off leaves the relay working, and the other way round. A third, optional control server
 * switches them and injects faults while two emulators run the drill.
 *
 * Everything binds to 127.0.0.1 by default; an Android emulator reaches it as 10.0.2.2. The relay's state is in
 * memory, so a restart forgets what it held, as a real relay may. The sink writes each record to its file before it
 * confirms, so a confirmation survives a restart. All of it holds generated drill identities, never real member data. This file is not bundled into the app: nothing
 * under app/ or the drill's own entry imports it.
 *
 * Run:  node apps/mobile/features/emergency-drill/fixture/server.js
 *       (DRILL_RELAY_PORT, DRILL_SINK_PORT, DRILL_CONTROL_PORT override 8787, 8788, 8789;
 *        the sink's file is DEFAULT_SINK_FILE, in a git-ignored folder beside this file; no setting moves it,
 *        so the path never comes from outside input, see docs/gotchas/fixture-file-paths-from-env-or-temp-fail-codeql.md)
 */
"use strict";

const { Buffer } = require("node:buffer");
const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");

// Mirrors model.ts: IDs double as SecureStore keys. Kept in sync by the drill's regression tests, which run the
// app's own validation against messages this fixture returns.
const ID_PATTERN = /^[A-Za-z0-9._-]{8,64}$/;

/** Where the command-line fixture keeps confirmed sync records between runs. Git ignores the folder. */
const DEFAULT_SINK_FILE = path.join(__dirname, ".drill-data", "sink.json");
const PARTICIPANT_PATTERN = /^[A-Za-z0-9._-]{1,64}$/;
const MAX_BODY_BYTES = 16 * 1024;
/** Switches and one-shot faults, set through `set()` or `POST /control`. */
const FLAGS = [
  "relayOnline",
  "sinkOnline",
  "dropNextReceipt",
  "dropNextSinkResponse",
];
const MAX_RECORDS = 500;

function isTimestamp(value) {
  return (
    typeof value === "string" &&
    value.length <= 40 &&
    !Number.isNaN(Date.parse(value))
  );
}

function isCheckIn(value) {
  return (
    !!value &&
    typeof value === "object" &&
    typeof value.id === "string" &&
    ID_PATTERN.test(value.id) &&
    value.kind === "im-safe" &&
    typeof value.sender === "string" &&
    PARTICIPANT_PATTERN.test(value.sender) &&
    typeof value.recipient === "string" &&
    PARTICIPANT_PATTERN.test(value.recipient) &&
    isTimestamp(value.createdAt)
  );
}

function isReceipt(value) {
  return (
    !!value &&
    typeof value === "object" &&
    typeof value.messageId === "string" &&
    ID_PATTERN.test(value.messageId) &&
    typeof value.recipient === "string" &&
    PARTICIPANT_PATTERN.test(value.recipient) &&
    isTimestamp(value.receivedAt)
  );
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(Object.assign(new Error("Body too large"), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        resolve(
          chunks.length
            ? JSON.parse(Buffer.concat(chunks).toString("utf8"))
            : null,
        );
      } catch {
        reject(Object.assign(new Error("Invalid JSON"), { status: 400 }));
      }
    });
    req.on("error", reject);
  });
}

function send(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
}

/** An unreachable endpoint: the connection drops with no response, as it would during an outage. */
function dropConnection(req) {
  req.socket.destroy();
}

function listen(server, port, host) {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => {
      server.off("error", reject);
      resolve(server.address().port);
    });
  });
}

function close(server) {
  return new Promise((resolve) => {
    server.closeAllConnections?.();
    server.close(() => resolve());
  });
}

/** Reads the sink's saved records; a missing file is an empty sink. Checks the format only, not who wrote it. */
function loadSinkRecords(file) {
  let text;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return new Map();
    throw error;
  }
  const records = JSON.parse(text);
  const valid =
    Array.isArray(records) &&
    records.length <= MAX_RECORDS &&
    records.every(
      (record) =>
        record !== null &&
        typeof record === "object" &&
        ID_PATTERN.test(record.messageId) &&
        isCheckIn(record.message) &&
        record.message.id === record.messageId &&
        isTimestamp(record.storedAt),
    ) &&
    new Set(records.map((record) => record.messageId)).size === records.length;
  if (!valid) throw new Error(`${file} is not in the drill sink format`);
  return new Map(records.map((record) => [record.messageId, record]));
}

/** Writes the whole sink and flushes it to disk before returning, so a confirmation sent after it survives a restart (and a power loss, except on Windows: see flushFolder). */
function saveSinkRecords(file, records) {
  const temp = `${file}.${process.pid}.tmp`;
  try {
    const fd = fs.openSync(temp, "w", 0o600);
    try {
      fs.writeFileSync(fd, JSON.stringify([...records.values()]));
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(temp, file);
  } catch (error) {
    fs.rmSync(temp, { force: true });
    throw error;
  }
  flushFolder(path.dirname(file));
}

/**
 * Flushes a folder, so a rename in it survives a power loss. Windows can open a folder but not flush it (EPERM):
 * there the file's own flush and the atomic rename stand, and a power loss just after a confirmation could
 * still undo the rename.
 */
function flushFolder(dir, platform = process.platform) {
  if (platform === "win32") return;
  const fd = fs.openSync(dir, "r");
  try {
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
}

/**
 * Flushes `dir` and every folder above it, so the path to a sink file survives a power loss even when an earlier
 * start made a folder and stopped before flushing it.
 */
function flushFolderChain(dir) {
  for (let current = path.resolve(dir); ; current = path.dirname(current)) {
    flushFolder(current);
    if (path.dirname(current) === current) return;
  }
}

/**
 * Claims the sink file for one fixture, so a second fixture on other ports cannot overwrite records the first
 * has confirmed. Returns the release function, which works once and removes the lock only while it still holds
 * this claim. A lock left by a fixture that crashed is never taken over: whoever runs the drill checks that no
 * fixture is running and deletes it.
 */
function claimSinkFile(file) {
  const lock = `${file}.lock`;
  const claim = `${process.pid} ${crypto.randomUUID()}`;
  let fd;
  try {
    fd = fs.openSync(lock, "wx", 0o600);
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
    throw new Error(
      `${file} is in use by another drill fixture (${lock}). If no drill fixture is running, delete the lock and start again.`,
    );
  }
  try {
    fs.writeFileSync(fd, claim);
  } finally {
    fs.closeSync(fd);
  }
  let held = true;
  return () => {
    if (!held) return;
    held = false;
    let current;
    try {
      current = fs.readFileSync(lock, "utf8");
    } catch (error) {
      if (error.code === "ENOENT") return;
      throw error;
    }
    if (current === claim) fs.rmSync(lock, { force: true });
  };
}

async function startDrillFixture(options = {}) {
  const host = options.host ?? "127.0.0.1";
  // Without a file of the caller's own, the sink still writes before it confirms, to a temporary folder removed on
  // close. Each write still flushes that folder (outside Windows), but the folders above it are not flushed at start:
  // nothing in it is meant to outlive the fixture, so it is outside the power-loss guarantee.
  const ownSinkDir = options.sinkFile
    ? null
    : fs.mkdtempSync(path.join(os.tmpdir(), "karmyq-drill-sink-"));
  const sinkFile = options.sinkFile ?? path.join(ownSinkDir, "sink.json");
  const sinkDir = path.dirname(sinkFile);
  fs.mkdirSync(sinkDir, { recursive: true, mode: 0o700 });
  if (!ownSinkDir) flushFolderChain(sinkDir);
  const release = claimSinkFile(sinkFile);
  try {
    return await serve(options, host, sinkFile, ownSinkDir, release);
  } catch (error) {
    release();
    if (ownSinkDir) fs.rmSync(ownSinkDir, { recursive: true, force: true });
    throw error;
  }
}

async function serve(options, host, sinkFile, ownSinkDir, release) {
  const state = {
    relayOnline: true,
    sinkOnline: true,
    dropNextReceipt: false,
    dropNextSinkResponse: false,
    /** Check-ins the relay holds until their recipient's receipt arrives. */
    pending: new Map(),
    /** Receipts by message ID, kept for the sender to collect (it applies them idempotently). */
    receipts: new Map(),
    /** The sink's records by message ID: one per logical check-in, however often it is retried. */
    sink: loadSinkRecords(sinkFile),
    /** Each injected fault as it fires, so the drill's later passes cannot hide that it happened. */
    events: [],
  };

  function recordEvent(type, messageId) {
    if (state.events.length >= MAX_RECORDS) state.events.shift();
    state.events.push({ type, messageId, at: new Date().toISOString() });
  }

  async function relay(req, res) {
    if (!state.relayOnline) return dropConnection(req);
    const url = new URL(req.url, "http://fixture");
    if (req.method === "POST" && url.pathname === "/messages") {
      const message = await readJson(req);
      if (!isCheckIn(message))
        return send(res, 400, { error: "INVALID_CHECK_IN" });
      // A check-in the recipient has already receipted is not held again: its receipt waits for the sender.
      if (state.receipts.has(message.id)) {
        return send(res, 202, { accepted: true, messageId: message.id });
      }
      if (!state.pending.has(message.id) && state.pending.size >= MAX_RECORDS) {
        return send(res, 507, { error: "RELAY_FULL" });
      }
      // Otherwise no de-duplication here on purpose: a retransmission reaches the inbox again, which must
      // de-duplicate.
      state.pending.set(message.id, message);
      return send(res, 202, { accepted: true, messageId: message.id });
    }
    if (req.method === "GET" && url.pathname === "/messages") {
      const recipient = url.searchParams.get("recipient");
      const messages = [...state.pending.values()].filter(
        (m) => m.recipient === recipient,
      );
      return send(res, 200, { messages });
    }
    if (req.method === "POST" && url.pathname === "/receipts") {
      const receipt = await readJson(req);
      if (!isReceipt(receipt))
        return send(res, 400, { error: "INVALID_RECEIPT" });
      if (state.dropNextReceipt) {
        // Lost in transit: the recipient sees success, the relay keeps the check-in pending and redelivers it.
        state.dropNextReceipt = false;
        recordEvent("receipt-dropped", receipt.messageId);
        return send(res, 200, { ok: true });
      }
      // A late or repeated receipt never replaces the one already held for the sender.
      const held = state.receipts.get(receipt.messageId);
      if (held) {
        if (held.recipient !== receipt.recipient) {
          return send(res, 403, { error: "NOT_THE_RECIPIENT" });
        }
        state.pending.delete(receipt.messageId);
        return send(res, 200, { ok: true });
      }
      const message = state.pending.get(receipt.messageId);
      if (!message) return send(res, 404, { error: "NOT_PENDING" });
      if (message.recipient !== receipt.recipient) {
        return send(res, 403, { error: "NOT_THE_RECIPIENT" });
      }
      if (
        !state.receipts.has(receipt.messageId) &&
        state.receipts.size >= MAX_RECORDS
      ) {
        return send(res, 507, { error: "RELAY_FULL" });
      }
      state.receipts.set(receipt.messageId, {
        ...receipt,
        sender: message.sender,
      });
      state.pending.delete(receipt.messageId);
      return send(res, 200, { ok: true });
    }
    if (req.method === "GET" && url.pathname === "/receipts") {
      const sender = url.searchParams.get("sender");
      const receipts = [...state.receipts.values()]
        .filter((r) => r.sender === sender)
        .map(({ messageId, recipient, receivedAt }) => ({
          messageId,
          recipient,
          receivedAt,
        }));
      return send(res, 200, { receipts });
    }
    return send(res, 404, { error: "NOT_FOUND" });
  }

  async function sink(req, res) {
    if (!state.sinkOnline) return dropConnection(req);
    const url = new URL(req.url, "http://fixture");
    const match = /^\/checkins\/([^/]+)$/.exec(url.pathname);
    if (req.method === "PUT" && match) {
      const id = decodeURIComponent(match[1]);
      const message = await readJson(req);
      if (!isCheckIn(message) || message.id !== id)
        return send(res, 400, { error: "INVALID_CHECK_IN" });
      let record = state.sink.get(id);
      if (!record) {
        if (state.sink.size >= MAX_RECORDS)
          return send(res, 507, { error: "SINK_FULL" });
        record = { messageId: id, message, storedAt: new Date().toISOString() };
        const next = new Map(state.sink).set(id, record);
        saveSinkRecords(sinkFile, next); // on disk before any confirmation leaves
        state.sink = next;
      }
      if (state.dropNextSinkResponse) {
        // Stored, but the confirmation never reaches the sender: its retry must not create a second record.
        state.dropNextSinkResponse = false;
        recordEvent("sink-response-dropped", id);
        return dropConnection(req);
      }
      return send(res, 200, {
        messageId: record.messageId,
        storedAt: record.storedAt,
      });
    }
    if (req.method === "GET" && url.pathname === "/checkins") {
      return send(res, 200, { checkins: [...state.sink.values()] });
    }
    return send(res, 404, { error: "NOT_FOUND" });
  }

  /** Applies only known boolean flags; anything else in `patch` is ignored. */
  function set(patch) {
    for (const key of FLAGS) {
      if (typeof patch?.[key] === "boolean") state[key] = patch[key];
    }
  }

  function snapshot() {
    return {
      ...Object.fromEntries(FLAGS.map((key) => [key, state[key]])),
      pending: [...state.pending.values()],
      receipts: [...state.receipts.values()],
      sink: [...state.sink.values()],
      events: [...state.events],
    };
  }

  async function control(req, res) {
    const url = new URL(req.url, "http://fixture");
    if (req.method === "GET" && url.pathname === "/state")
      return send(res, 200, snapshot());
    if (req.method === "POST" && url.pathname === "/control") {
      // A JSON content type cannot be sent cross-origin without a preflight, so a web page cannot flip these.
      if (!/^application\/json\b/i.test(req.headers["content-type"] ?? "")) {
        return send(res, 415, { error: "JSON_REQUIRED" });
      }
      set(await readJson(req));
      return send(res, 200, snapshot());
    }
    return send(res, 404, { error: "NOT_FOUND" });
  }

  function handler(route) {
    return (req, res) => {
      route(req, res).catch((error) => {
        if (!res.headersSent && !req.socket.destroyed)
          send(res, error.status ?? 500, { error: error.message });
      });
    };
  }

  const servers = [
    http.createServer(handler(relay)),
    http.createServer(handler(sink)),
  ];
  if (options.controlPort !== null)
    servers.push(http.createServer(handler(control)));
  let relayPort, sinkPort;
  let controlPort = null;
  try {
    relayPort = await listen(servers[0], options.relayPort ?? 8787, host);
    sinkPort = await listen(servers[1], options.sinkPort ?? 8788, host);
    if (servers[2])
      controlPort = await listen(servers[2], options.controlPort ?? 8789, host);
  } catch (error) {
    await Promise.all(servers.filter((s) => s.listening).map(close));
    throw error;
  }

  return {
    relayUrl: `http://${host}:${relayPort}`,
    sinkUrl: `http://${host}:${sinkPort}`,
    controlUrl: controlPort === null ? null : `http://${host}:${controlPort}`,
    sinkFile,
    set,
    sinkRecords() {
      return [...state.sink.values()];
    },
    state: snapshot,
    async close() {
      await Promise.all(servers.map(close));
      release();
      if (ownSinkDir) fs.rmSync(ownSinkDir, { recursive: true, force: true });
    },
  };
}

module.exports = { startDrillFixture, DEFAULT_SINK_FILE, flushFolder };

if (require.main === module) {
  const port = (name, fallback) => {
    const value = Number(process.env[name] ?? fallback);
    if (!Number.isInteger(value) || value < 0 || value > 65535)
      throw new Error(`${name} must be a port number`);
    return value;
  };
  startDrillFixture({
    relayPort: port("DRILL_RELAY_PORT", 8787),
    sinkPort: port("DRILL_SINK_PORT", 8788),
    controlPort: port("DRILL_CONTROL_PORT", 8789),
    sinkFile: DEFAULT_SINK_FILE,
  }).then((fixture) => {
    console.log("Emergency drill fixture (SIMULATED transport, local only)");
    console.log(`  relay   ${fixture.relayUrl}`);
    console.log(
      `  sink    ${fixture.sinkUrl}  (records in ${fixture.sinkFile})`,
    );
    console.log(`  control ${fixture.controlUrl}  (GET /state, POST /control)`);
    process.on("SIGINT", () => fixture.close().then(() => process.exit(0)));
  });
}
