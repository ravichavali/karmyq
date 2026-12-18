/**
 * One pass of the drill (Sprint 157, ADR-113). Each pass retries whatever still lacks evidence, so a restart or an
 * outage needs no re-entry: the next pass picks the work up from storage. A failed step is reported, never
 * counted as success.
 */
import type { DrillInbox } from "./inbox";
import type { DrillOutbox } from "./outbox";
import type { DrillRelay, DrillSink } from "./transport";

export interface CycleReport {
  submitted: number;
  receipts: number;
  synced: number;
  received: number;
  errors: string[];
}

function emptyReport(): CycleReport {
  return { submitted: 0, receipts: 0, synced: 0, received: 0, errors: [] };
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export async function runSenderCycle(
  outbox: DrillOutbox,
  relay: DrillRelay,
  sink: DrillSink,
): Promise<CycleReport> {
  const report = emptyReport();
  const records = await outbox.list();

  for (const record of records) {
    if (record.relayAcceptedAt || record.peerReceivedAt) continue;
    try {
      await relay.submit(record.message);
      await outbox.applyRelayAccepted(record.message.id);
      report.submitted += 1;
    } catch (error) {
      report.errors.push(
        `relay submit ${record.message.id}: ${describe(error)}`,
      );
    }
  }

  for (const sender of new Set(records.map((r) => r.message.sender))) {
    try {
      for (const receipt of await relay.fetchReceipts(sender)) {
        await outbox.applyPeerReceipt(receipt);
        report.receipts += 1;
      }
    } catch (error) {
      report.errors.push(`relay receipts: ${describe(error)}`);
    }
  }

  for (const record of records) {
    if (record.syncedAt) continue;
    try {
      await outbox.applySyncConfirmation(await sink.upsert(record.message));
      report.synced += 1;
    } catch (error) {
      report.errors.push(`sync ${record.message.id}: ${describe(error)}`);
    }
  }

  return report;
}

export async function runRecipientCycle(
  inbox: DrillInbox,
  relay: DrillRelay,
): Promise<CycleReport> {
  const report = emptyReport();
  let messages;
  try {
    messages = await relay.fetchMessages(inbox.self);
  } catch (error) {
    report.errors.push(`relay fetch: ${describe(error)}`);
    return report;
  }
  for (const message of messages) {
    try {
      const receipt = await inbox.receive(message);
      report.received += 1;
      await relay.submitReceipt(receipt);
    } catch (error) {
      report.errors.push(`receive ${message.id}: ${describe(error)}`);
    }
  }
  return report;
}
