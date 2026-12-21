/**
 * The emergency outbox and inbox (Sprint 158, plan Task 9): a store that THROWS when a write fails, so
 * nothing is acknowledged, marked handed to the radio, or receipted before it is durably stored.
 *
 * Production storage is expo-secure-store (already a declared dependency; the maintainer's pick), one
 * record per message under `karmyq.emergency.v1.*`, plus an index record. Frames are under 150 bytes,
 * well inside the store's per-value limit. `utils/storage.ts` swallows write errors and is never used here.
 */
export interface EmergencyKeyValue {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  deleteItem(key: string): Promise<void>;
}

/** What each message's record says. Radio handoff, peer receipt and server sync are separate facts. */
export interface OutboxRecord {
  messageId: string;
  /** The community and key epoch the frame was signed for; retries never cross into another. */
  communityId: string;
  epoch: number;
  frame: string; // base64 status frame
  createdAt: number;
  /** A local radio ACK, BLE write or gateway acceptance: NOT peer receipt. */
  handedToRadioAt: number | null;
  transport: "ble" | "gateway" | null;
  /** Only a verified, receiver-signed receipt frame sets this. */
  peerReceivedAt: number | null;
  receivedBy: string | null;
  attempts: number;
}

export interface InboxRecord {
  messageId: string;
  /** The community and key epoch the status was verified for; the screen shows one at a time. */
  communityId: string;
  epoch: number;
  deviceId: string;
  status: string;
  location: number;
  createdAt: number;
  storedAt: number;
}

const PREFIX = "karmyq.emergency.v1";
/** A status older than a credential's longest life can never be verified by a peer: it is not retried. */
const MAX_RETRY_AGE_SECONDS = 31 * 86_400;

export interface MessageScope {
  communityId: string;
  epoch: number;
}
const MAX_RECORDS = 64;
const isId = (id: string) => /^[0-9a-f-]{36}$/i.test(id);

export class EmergencyStore {
  /** Every operation reads and rewrites whole records and the index, so they run one at a time. */
  private chain: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly kv: EmergencyKeyValue,
    private readonly now: () => number,
  ) {}

  private locked<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.chain.then(fn, fn);
    this.chain = run.catch(() => undefined);
    return run;
  }

  private async index(kind: "out" | "in"): Promise<string[]> {
    const raw = await this.kv.getItem(`${PREFIX}.${kind}.index`);
    if (!raw) return [];
    const ids = JSON.parse(raw);
    if (
      !Array.isArray(ids) ||
      !ids.every((id) => typeof id === "string" && isId(id))
    )
      throw new Error("corrupt emergency index");
    return ids;
  }

  private async put(
    kind: "out" | "in",
    id: string,
    value: unknown,
  ): Promise<void> {
    if (!isId(id)) throw new Error("invalid message id");
    const ids = await this.index(kind);
    // Record first, then index: a crash between them leaves an unindexed record, never an index entry
    // pointing at nothing.
    await this.kv.setItem(`${PREFIX}.${kind}.${id}`, JSON.stringify(value));
    if (!ids.includes(id)) {
      const next = [...ids, id];
      const dropped =
        next.length > MAX_RECORDS
          ? next.splice(0, next.length - MAX_RECORDS)
          : [];
      await this.kv.setItem(`${PREFIX}.${kind}.index`, JSON.stringify(next));
      for (const old of dropped)
        await this.kv.deleteItem(`${PREFIX}.${kind}.${old}`);
    }
  }

  private async get<T>(kind: "out" | "in", id: string): Promise<T | null> {
    const raw = await this.kv.getItem(`${PREFIX}.${kind}.${id}`);
    return raw ? (JSON.parse(raw) as T) : null;
  }

  /** Persist a new status before any transport sees it. Rejects if storage fails. */
  queue(
    messageId: string,
    frameBase64: string,
    scope: MessageScope,
  ): Promise<OutboxRecord> {
    return this.locked(async () => {
      const existing = await this.get<OutboxRecord>("out", messageId);
      if (existing) return existing;
      const record: OutboxRecord = {
        messageId,
        communityId: scope.communityId.toLowerCase(),
        epoch: scope.epoch,
        frame: frameBase64,
        createdAt: this.now(),
        handedToRadioAt: null,
        transport: null,
        peerReceivedAt: null,
        receivedBy: null,
        attempts: 0,
      };
      await this.put("out", messageId, record);
      return record;
    });
  }

  markHandedToRadio(
    messageId: string,
    transport: "ble" | "gateway",
  ): Promise<OutboxRecord> {
    return this.locked(async () => {
      const r = await this.get<OutboxRecord>("out", messageId);
      if (!r) throw new Error("unknown message");
      const next = {
        ...r,
        handedToRadioAt: r.handedToRadioAt ?? this.now(),
        transport,
        attempts: r.attempts + 1,
      };
      await this.put("out", messageId, next);
      return next;
    });
  }

  /** Call only with a receipt the peer directory verified. Idempotent across retries. */
  markPeerReceived(
    messageId: string,
    receiverDeviceId: string,
  ): Promise<OutboxRecord> {
    return this.locked(async () => {
      const r = await this.get<OutboxRecord>("out", messageId);
      if (!r) throw new Error("unknown message");
      if (r.peerReceivedAt) return r;
      const next = {
        ...r,
        peerReceivedAt: this.now(),
        receivedBy: receiverDeviceId,
      };
      await this.put("out", messageId, next);
      return next;
    });
  }

  /** Store an inbound verified status; returns false if it was already stored (dedup by message id). */
  storeInbound(r: Omit<InboxRecord, "storedAt">): Promise<boolean> {
    return this.locked(async () => {
      if (await this.get<InboxRecord>("in", r.messageId)) return false;
      await this.put("in", r.messageId, {
        ...r,
        communityId: r.communityId.toLowerCase(),
        storedAt: this.now(),
      });
      return true;
    });
  }

  /**
   * This community and epoch's sent messages. A scope is required: no caller can list another
   * community's messages by leaving it out (Codex round 3).
   */
  outbox(scope: MessageScope): Promise<OutboxRecord[]> {
    return this.list<OutboxRecord>("out", scope);
  }

  /** Statuses received and verified for this community and epoch, newest first. */
  async inbox(scope: MessageScope): Promise<InboxRecord[]> {
    return (await this.list<InboxRecord>("in", scope)).sort(
      (a, b) => b.storedAt - a.storedAt,
    );
  }

  private list<T extends { communityId: string; epoch: number }>(
    kind: "out" | "in",
    scope: MessageScope,
  ): Promise<T[]> {
    return this.locked(async () => {
      const out: T[] = [];
      for (const id of await this.index(kind)) {
        const r = await this.get<T>(kind, id);
        if (
          r &&
          r.communityId === scope.communityId.toLowerCase() &&
          r.epoch === scope.epoch
        )
          out.push(r);
      }
      return out;
    });
  }

  /** Messages to retry: this community and epoch only, not yet received, and young enough to verify. */
  async pending(scope: MessageScope): Promise<OutboxRecord[]> {
    const now = this.now();
    return (await this.outbox(scope)).filter(
      (r) => !r.peerReceivedAt && now - r.createdAt < MAX_RETRY_AGE_SECONDS,
    );
  }
}
