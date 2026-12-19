/**
 * Emergency drill data model (Sprint 157, ADR-113). Drill-only: nothing here touches a real member, a server
 * schema or the app's own storage namespace.
 */

/**
 * Present in every drill bundle. The release-exclusion test looks for it in an Android release bundle and must not
 * find it; its positive control must find it in a bundle of the drill entry.
 */
export const DRILL_BUILD_MARKER = "karmyq-emergency-drill:simulated-transport";

/** The only message kind the drill carries. */
export const CHECK_IN_KIND = "im-safe";

/** IDs double as storage keys, so they are restricted to characters SecureStore accepts. */
const ID_PATTERN = /^[A-Za-z0-9._-]{8,64}$/;
const PARTICIPANT_PATTERN = /^[A-Za-z0-9._-]{1,64}$/;

export interface DrillMessage {
  id: string;
  kind: typeof CHECK_IN_KIND;
  sender: string;
  recipient: string;
  createdAt: string;
}

/** The sender's record: the check-in plus each piece of evidence, each set once and never cleared. */
export interface OutboxRecord {
  message: DrillMessage;
  relayAcceptedAt: string | null;
  peerReceivedAt: string | null;
  syncedAt: string | null;
}

/** The recipient's record, written before its receipt is sent. */
export interface InboxRecord {
  message: DrillMessage;
  receivedAt: string;
}

export interface PeerReceipt {
  messageId: string;
  recipient: string;
  receivedAt: string;
}

export interface SyncConfirmation {
  messageId: string;
  storedAt: string;
}

export type SenderStage =
  "queued" | "accepted-by-simulator" | "peer-received" | "synced";

/**
 * Where a check-in stands. "synced" needs both a peer receipt and a sink confirmation, which are separate pieces of
 * evidence: a sync alone does not mean the peer has it, and a peer receipt alone does not mean it is synced.
 */
export function senderStage(record: OutboxRecord): SenderStage {
  if (record.peerReceivedAt && record.syncedAt) return "synced";
  if (record.peerReceivedAt) return "peer-received";
  if (record.relayAcceptedAt) return "accepted-by-simulator";
  return "queued";
}

export function isValidId(value: unknown): value is string {
  return typeof value === "string" && ID_PATTERN.test(value);
}

export function isParticipant(value: unknown): value is string {
  return typeof value === "string" && PARTICIPANT_PATTERN.test(value);
}

function isTimestamp(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length <= 40 &&
    !Number.isNaN(Date.parse(value))
  );
}

export function isDrillMessage(value: unknown): value is DrillMessage {
  const m = value as Partial<DrillMessage> | null;
  return (
    !!m &&
    isValidId(m.id) &&
    m.kind === CHECK_IN_KIND &&
    isParticipant(m.sender) &&
    isParticipant(m.recipient) &&
    isTimestamp(m.createdAt)
  );
}

/** Rejects anything that is not a well-formed check-in; used on every message that crosses the relay. */
export function assertDrillMessage(
  value: unknown,
): asserts value is DrillMessage {
  if (!isDrillMessage(value)) throw new Error("Not a drill check-in");
}

export function isPeerReceipt(value: unknown): value is PeerReceipt {
  const r = value as Partial<PeerReceipt> | null;
  return (
    !!r &&
    isValidId(r.messageId) &&
    isParticipant(r.recipient) &&
    isTimestamp(r.receivedAt)
  );
}

export function isSyncConfirmation(value: unknown): value is SyncConfirmation {
  const c = value as Partial<SyncConfirmation> | null;
  return !!c && isValidId(c.messageId) && isTimestamp(c.storedAt);
}

/** A new check-in ID. Not a secret: it only has to be unique within a drill. */
export function newMessageId(now: number = Date.now()): string {
  const random = Math.floor(Math.random() * 0xffffffff).toString(36);
  return `drill-${now.toString(36)}-${random}`;
}
