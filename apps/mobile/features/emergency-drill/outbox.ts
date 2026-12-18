/**
 * The sender's side of the drill (Sprint 157, ADR-113): queue a check-in durably, then record each piece of
 * evidence exactly once. Evidence is never cleared or overwritten, so a late or repeated confirmation cannot move a
 * check-in backwards.
 */
import {
  CHECK_IN_KIND,
  isParticipant,
  newMessageId,
  type DrillMessage,
  type OutboxRecord,
  type PeerReceipt,
  type SyncConfirmation,
} from "./model";
import {
  RecordCollection,
  createSerializer,
  type DrillKeyValue,
} from "./storage";

export interface DrillClockOptions {
  clock?: () => string;
  newId?: () => string;
}

type Evidence = "relayAcceptedAt" | "peerReceivedAt" | "syncedAt";

export class DrillOutbox {
  private readonly serialize = createSerializer();

  private constructor(
    private readonly records: RecordCollection<OutboxRecord>,
    private readonly clock: () => string,
    private readonly newId: () => string,
  ) {}

  static async open(
    kv: DrillKeyValue,
    options: DrillClockOptions = {},
  ): Promise<DrillOutbox> {
    return new DrillOutbox(
      new RecordCollection<OutboxRecord>(kv, "outbox"),
      options.clock ?? (() => new Date().toISOString()),
      options.newId ?? (() => newMessageId()),
    );
  }

  /** Resolves only once the check-in is durably stored; a failed write rejects and nothing is reported queued. */
  queueCheckIn(input: {
    sender: string;
    recipient: string;
  }): Promise<OutboxRecord> {
    return this.serialize(async () => {
      if (!isParticipant(input.sender) || !isParticipant(input.recipient)) {
        throw new Error("Drill participants must be fixture identities");
      }
      const message: DrillMessage = {
        id: this.newId(),
        kind: CHECK_IN_KIND,
        sender: input.sender,
        recipient: input.recipient,
        createdAt: this.clock(),
      };
      const record: OutboxRecord = {
        message,
        relayAcceptedAt: null,
        peerReceivedAt: null,
        syncedAt: null,
      };
      await this.records.put(message.id, record);
      return record;
    });
  }

  list(): Promise<OutboxRecord[]> {
    return this.records.list();
  }

  applyRelayAccepted(messageId: string): Promise<void> {
    return this.setOnce(messageId, "relayAcceptedAt", this.clock());
  }

  /** Only a receipt from the check-in's own recipient counts. */
  applyPeerReceipt(receipt: PeerReceipt): Promise<void> {
    return this.setOnce(
      receipt.messageId,
      "peerReceivedAt",
      receipt.receivedAt,
      (record) => record.message.recipient === receipt.recipient,
    );
  }

  applySyncConfirmation(confirmation: SyncConfirmation): Promise<void> {
    return this.setOnce(
      confirmation.messageId,
      "syncedAt",
      confirmation.storedAt,
    );
  }

  private setOnce(
    messageId: string,
    field: Evidence,
    value: string,
    accept: (record: OutboxRecord) => boolean = () => true,
  ): Promise<void> {
    return this.serialize(async () => {
      const record = await this.records.get(messageId);
      if (!record || record[field] !== null || !accept(record)) return;
      await this.records.put(messageId, { ...record, [field]: value });
    });
  }
}
