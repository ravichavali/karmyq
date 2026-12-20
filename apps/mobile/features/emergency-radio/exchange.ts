/**
 * One member device's emergency exchange (Sprint 158, plan Tasks 3, 8 and 9), shared by both transports.
 *
 * Send: persist the status (throwing store) -> introductions if due -> status -> record radio handoff.
 * Receive: verify through the peer directory -> persist the status -> our introductions -> a signed receipt.
 * A receipt marks peer receipt only after the directory verified it against our own message and the
 * receiver's current introductions. A radio ACK, a BLE write or a gateway acceptance is only "handed to
 * radio". There is no fallback from one transport to another, or to the Sprint 157 HTTP simulation.
 */
import {
  EmergencyPeerDirectory,
  encodeReceipt,
  encodeStatus,
  introductionsDue,
  type EmergencySigner,
  type EmergencyStatus,
  type ReceiveResult,
} from "@/shared/src/emergency";
import type { EmergencyStore } from "./storage";
import { canTransmit, type EmergencyGates } from "./gates";

export interface RadioTransport {
  readonly kind: "ble" | "gateway";
  /** Resolves when the radio side accepted the frame. That is never peer receipt. */
  send(frame: Uint8Array): Promise<void>;
}

export interface ExchangeIdentity {
  communityId: string;
  epoch: number;
  deviceId: string;
  /** This device's admin-signed member introduction (its credential) and backend-signed lease. */
  memberIntroduction: Uint8Array;
  leaseIntroduction: Uint8Array;
  leaseExpiresAt: number;
  signer: EmergencySigner;
}

const b64 = (bytes: Uint8Array) => {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
};
const unb64 = (text: string) =>
  Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

export class EmergencyExchange {
  private intro = {
    lastSentAt: null as number | null,
    lastSentEpoch: null as number | null,
    sentInWindow: 0,
    windowStart: 0,
    restarted: true,
  };

  constructor(
    private readonly id: ExchangeIdentity,
    private readonly directory: EmergencyPeerDirectory,
    private readonly store: EmergencyStore,
    private readonly transport: RadioTransport,
    private readonly gates: EmergencyGates,
    private readonly now: () => number,
    private readonly newMessageId: () => string,
  ) {}

  private assertCanTransmit(): void {
    if (
      !canTransmit(
        this.gates,
        { expiresAt: this.id.leaseExpiresAt },
        this.now(),
      )
    ) {
      throw new Error("Emergency radio mode is not available");
    }
  }

  private async sendIntroductionsIfDue(force = false): Promise<void> {
    const now = this.now();
    if (now - this.intro.windowStart >= 3600) {
      this.intro.windowStart = now;
      this.intro.sentInWindow = 0;
    }
    const due =
      force || introductionsDue({ epoch: this.id.epoch, ...this.intro }, now);
    if (!due) return;
    await this.transport.send(this.id.memberIntroduction);
    await this.transport.send(this.id.leaseIntroduction);
    this.intro = {
      ...this.intro,
      lastSentAt: now,
      lastSentEpoch: this.id.epoch,
      sentInWindow: this.intro.sentInWindow + 1,
      restarted: false,
    };
  }

  /** Queue and send one of the three statuses. Storage failure rejects before anything is sent. */
  async sendStatus(status: EmergencyStatus, location: number): Promise<string> {
    this.assertCanTransmit();
    const messageId = this.newMessageId();
    const frame = await encodeStatus(
      {
        communityId: this.id.communityId,
        epoch: this.id.epoch,
        messageId,
        deviceId: this.id.deviceId,
        status,
        location,
        createdAt: this.now(),
      },
      this.id.signer,
    );
    await this.store.queue(messageId, b64(frame), {
      communityId: this.id.communityId,
      epoch: this.id.epoch,
    });
    this.directory.expectReceipt(messageId);
    await this.sendIntroductionsIfDue();
    await this.transport.send(frame);
    await this.store.markHandedToRadio(messageId, this.transport.kind);
    return messageId;
  }

  /** Re-send every status that has no peer receipt yet (after a restart or a lost response). */
  async retryPending(): Promise<number> {
    this.assertCanTransmit();
    const pending = await this.store.pending({
      communityId: this.id.communityId,
      epoch: this.id.epoch,
    });
    if (pending.length) await this.sendIntroductionsIfDue();
    for (const r of pending) {
      this.directory.expectReceipt(r.messageId);
      await this.transport.send(unb64(r.frame));
      await this.store.markHandedToRadio(r.messageId, this.transport.kind);
    }
    return pending.length;
  }

  /** Handle one frame from the radio. Returns what it became, for the UI. */
  async receive(frame: Uint8Array): Promise<ReceiveResult[]> {
    const results = [
      this.directory.receive(frame),
      ...this.directory.drainVerified(),
    ];
    for (const r of results) await this.apply(r);
    return results;
  }

  private async apply(r: ReceiveResult): Promise<void> {
    if (r.state === "verified") {
      const stored = await this.store.storeInbound({
        ...r.status,
        status: r.status.status,
        communityId: this.id.communityId,
        epoch: this.id.epoch,
      });
      // Receipt only after the status is durably stored. A duplicate gets the receipt again (its first
      // receipt may have been lost), never a second record.
      if (
        !canTransmit(
          this.gates,
          { expiresAt: this.id.leaseExpiresAt },
          this.now(),
        )
      )
        return;
      await this.sendIntroductionsIfDue(stored);
      const receipt = await encodeReceipt(
        {
          communityId: this.id.communityId,
          epoch: this.id.epoch,
          messageId: r.status.messageId,
          receiverDeviceId: this.id.deviceId,
          senderDeviceId: r.status.deviceId,
        },
        this.id.signer,
      );
      await this.transport.send(receipt);
    } else if (r.state === "peer_received") {
      await this.store.markPeerReceived(r.messageId, r.receiverDeviceId);
    }
  }
}
