/**
 * One pass of the drill (Sprint 157, ADR-113). Each pass retries whatever still lacks evidence, so a restart or an
 * outage needs no re-entry: the next pass picks the work up from storage. A failed step is reported, never
 * counted as success.
 */
import type { DrillInbox } from "./inbox";
import type { DrillOutbox } from "./outbox";
import type { DrillRelay, DrillSink } from "./transport";

export interface CycleReport {
  /** Check-ins the sink confirmed in this pass. */
  synced: number;
  errors: string[];
}

function emptyReport(): CycleReport {
  return { synced: 0, errors: [] };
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

  // Collect receipts first, so a check-in the recipient already has is not offered to the relay again.
  const senders = new Set((await outbox.list()).map((r) => r.message.sender));
  for (const sender of senders) {
    try {
      for (const receipt of await relay.fetchReceipts(sender)) {
        await outbox.applyPeerReceipt(receipt);
      }
    } catch (error) {
      report.errors.push(`relay receipts: ${describe(error)}`);
    }
  }

  const records = await outbox.list();
  for (const record of records) {
    // Relay acceptance is not delivery: keep offering the check-in until its peer receipt arrives, so a relay
    // that restarts and forgets it cannot strand it. The inbox stores a repeat once.
    if (record.peerReceivedAt) continue;
    try {
      await relay.submit(record.message);
      await outbox.applyRelayAccepted(record.message.id);
    } catch (error) {
      report.errors.push(
        `relay submit ${record.message.id}: ${describe(error)}`,
      );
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
      await relay.submitReceipt(await inbox.receive(message));
    } catch (error) {
      report.errors.push(`receive ${message.id}: ${describe(error)}`);
    }
  }
  return report;
}
