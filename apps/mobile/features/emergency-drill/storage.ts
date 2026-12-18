/**
 * Durable storage for the drill (Sprint 157, ADR-113).
 *
 * The drill writes through a minimal key-value interface whose writes THROW on failure. That is the point: the
 * app's `utils/storage.ts` logs and swallows write errors, which would let a check-in be acknowledged without being
 * stored. On Android the adapter is `secure-store-kv.ts`; tests use `MemoryKeyValue`, which survives "restarts" and
 * can fail writes on demand.
 *
 * Every key lives under its own namespace, never the app's: one key per record (small values) plus an index key.
 */

export interface DrillKeyValue {
  getItem(key: string): Promise<string | null>;
  /** Must reject if the value was not durably written. */
  setItem(key: string, value: string): Promise<void>;
}

const NAMESPACE = "karmyq.drill.v1";

/**
 * Records per collection. A drill sends a handful of check-ins; the cap keeps storage bounded and keeps the index
 * value (25 IDs of at most 64 characters) under SecureStore's 2048-byte guidance per value.
 */
export const MAX_RECORDS = 25;

/** One collection (outbox or inbox) of JSON records keyed by message ID. */
export class RecordCollection<T> {
  private readonly prefix: string;

  constructor(
    private readonly kv: DrillKeyValue,
    collection: "outbox" | "inbox",
  ) {
    this.prefix = `${NAMESPACE}.${collection}`;
  }

  private recordKey(id: string): string {
    return `${this.prefix}.${id}`;
  }

  private indexKey(): string {
    return `${this.prefix}.index`;
  }

  private async readIndex(): Promise<string[]> {
    const raw = await this.kv.getItem(this.indexKey());
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === "string")
      : [];
  }

  async get(id: string): Promise<T | null> {
    const raw = await this.kv.getItem(this.recordKey(id));
    return raw ? (JSON.parse(raw) as T) : null;
  }

  /**
   * Writes the record, then makes sure the index lists it. Either write may reject; the caller treats a rejection
   * as "not stored". Re-putting an existing record is safe, and repairs an index write that failed earlier.
   */
  async put(id: string, record: T): Promise<void> {
    const index = await this.readIndex();
    if (!index.includes(id) && index.length >= MAX_RECORDS) {
      throw new Error(`Drill storage is full (${MAX_RECORDS} records)`);
    }
    await this.kv.setItem(this.recordKey(id), JSON.stringify(record));
    if (!index.includes(id)) {
      await this.kv.setItem(this.indexKey(), JSON.stringify([...index, id]));
    }
  }

  /** Records the index lists. A record whose index write never landed was never reported as stored. */
  async list(): Promise<T[]> {
    const records: T[] = [];
    for (const id of await this.readIndex()) {
      const record = await this.get(id);
      if (record) records.push(record);
    }
    return records;
  }

  async has(id: string): Promise<boolean> {
    return (
      (await this.readIndex()).includes(id) && (await this.get(id)) !== null
    );
  }
}

/** Runs async steps one at a time, so a timer cycle and a button press cannot interleave writes. */
export function createSerializer() {
  let tail: Promise<unknown> = Promise.resolve();
  return function serialize<R>(step: () => Promise<R>): Promise<R> {
    const run = tail.then(step, step);
    tail = run.catch(() => undefined);
    return run;
  };
}

/** Test and fixture storage: shared by every instance opened on it, like a device's storage across restarts. */
export class MemoryKeyValue implements DrillKeyValue {
  private readonly values = new Map<string, string>();
  private failingWrites = 0;

  /** The next `count` writes reject and store nothing. */
  failNextWrites(count: number): void {
    this.failingWrites = count;
  }

  async getItem(key: string): Promise<string | null> {
    return this.values.get(key) ?? null;
  }

  async setItem(key: string, value: string): Promise<void> {
    if (this.failingWrites > 0) {
      this.failingWrites -= 1;
      throw new Error("Simulated storage write failure");
    }
    this.values.set(key, value);
  }
}
