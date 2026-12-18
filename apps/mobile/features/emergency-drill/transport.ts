/**
 * The drill's transport (Sprint 157, ADR-113): a SIMULATED relay and an isolated sync sink, both local test
 * fixtures reached over HTTP. This is not Bluetooth, LoRa or any radio, and says nothing about range.
 *
 * The same adapters run in the Node tests and on the Android emulators, so fault injection in the fixture
 * exercises the path the drill really uses.
 */
import {
  assertDrillMessage,
  isPeerReceipt,
  isSyncConfirmation,
  type DrillMessage,
  type PeerReceipt,
  type SyncConfirmation,
} from "./model";

export interface DrillRelay {
  /** Resolves once the relay has accepted the check-in. Acceptance is not peer receipt. */
  submit(message: DrillMessage): Promise<void>;
  fetchMessages(recipient: string): Promise<DrillMessage[]>;
  submitReceipt(receipt: PeerReceipt): Promise<void>;
  fetchReceipts(sender: string): Promise<PeerReceipt[]>;
}

export interface DrillSink {
  /** Upserts by message ID; resolves only with the sink's own confirmation for that ID. */
  upsert(message: DrillMessage): Promise<SyncConfirmation>;
}

const REQUEST_TIMEOUT_MS = 5000;

type Fetch = typeof fetch;

async function request(
  fetchImpl: Fetch,
  url: string,
  init: RequestInit = {},
): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetchImpl(url, {
      ...init,
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

function base(url: string): string {
  return url.replace(/\/+$/, "");
}

export function createHttpRelay(
  relayUrl: string,
  fetchImpl: Fetch = fetch,
): DrillRelay {
  const root = base(relayUrl);
  return {
    async submit(message) {
      const body = (await request(fetchImpl, `${root}/messages`, {
        method: "POST",
        body: JSON.stringify(message),
      })) as { accepted?: unknown; messageId?: unknown } | null;
      if (body?.accepted !== true || body.messageId !== message.id) {
        throw new Error("Relay did not accept the check-in");
      }
    },
    async fetchMessages(recipient) {
      const body = (await request(
        fetchImpl,
        `${root}/messages?recipient=${encodeURIComponent(recipient)}`,
      )) as { messages?: unknown } | null;
      const messages = Array.isArray(body?.messages) ? body.messages : [];
      return messages.filter((m): m is DrillMessage => {
        try {
          assertDrillMessage(m);
          return m.recipient === recipient;
        } catch {
          return false;
        }
      });
    },
    async submitReceipt(receipt) {
      await request(fetchImpl, `${root}/receipts`, {
        method: "POST",
        body: JSON.stringify(receipt),
      });
    },
    async fetchReceipts(sender) {
      const body = (await request(
        fetchImpl,
        `${root}/receipts?sender=${encodeURIComponent(sender)}`,
      )) as { receipts?: unknown } | null;
      return Array.isArray(body?.receipts)
        ? body.receipts.filter(isPeerReceipt)
        : [];
    },
  };
}

export function createHttpSink(
  sinkUrl: string,
  fetchImpl: Fetch = fetch,
): DrillSink {
  const root = base(sinkUrl);
  return {
    async upsert(message) {
      const body = await request(
        fetchImpl,
        `${root}/checkins/${encodeURIComponent(message.id)}`,
        {
          method: "PUT",
          body: JSON.stringify(message),
        },
      );
      if (!isSyncConfirmation(body) || body.messageId !== message.id) {
        throw new Error("Sink did not confirm this check-in");
      }
      return { messageId: body.messageId, storedAt: body.storedAt };
    },
  };
}
