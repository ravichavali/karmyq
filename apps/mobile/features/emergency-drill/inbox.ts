/**
 * The recipient's side of the drill (Sprint 157, ADR-113): store an incoming check-in, then — only then — return
 * the receipt. A retransmitted check-in is stored once and receipted again with its original time.
 */
import {
  assertDrillMessage,
  type DrillMessage,
  type InboxRecord,
  type PeerReceipt,
} from "./model";
import {
  RecordCollection,
  createSerializer,
  type DrillKeyValue,
} from "./storage";

export class DrillInbox {
  private readonly serialize = createSerializer();

  private constructor(
    private readonly records: RecordCollection<InboxRecord>,
    readonly self: string,
    private readonly clock: () => string,
  ) {}

  static async open(
    kv: DrillKeyValue,
    options: { self: string; clock?: () => string },
  ): Promise<DrillInbox> {
    return new DrillInbox(
      new RecordCollection<InboxRecord>(kv, "inbox"),
      options.self,
      options.clock ?? (() => new Date().toISOString()),
    );
  }

  /** Rejects, and returns no receipt, unless the check-in is valid, addressed here and durably stored. */
  receive(message: DrillMessage): Promise<PeerReceipt> {
    return this.serialize(async () => {
      assertDrillMessage(message);
      if (message.recipient !== this.self)
        throw new Error("Check-in is addressed to someone else");

      const existing = await this.records.get(message.id);
      const record: InboxRecord = existing ?? {
        message: { ...message },
        receivedAt: this.clock(),
      };
      // Re-putting an existing record is idempotent and repairs an index write that failed before its receipt.
      await this.records.put(message.id, record);
      return {
        messageId: record.message.id,
        recipient: this.self,
        receivedAt: record.receivedAt,
      };
    });
  }

  list(): Promise<InboxRecord[]> {
    return this.records.list();
  }
}
