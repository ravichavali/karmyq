/**
 * What a phone (or gateway) believes about the other devices it hears on the radio.
 *
 * A status is shown only when both current introductions for its sender have verified: the admin-
 * signed member introduction (whose key signed the status) and the backend-signed lease (that device
 * may transmit this epoch). Until then it waits, bounded, and is released by drainVerified() when the
 * introductions arrive. A receipt counts as peer receipt only for a message this device sent, from a
 * receiver whose own introductions verify, signed by that receiver's member key. A radio ACK, a BLE
 * write or a gateway acceptance never passes through here and never counts.
 */
import { equalBytes, toHex } from './bytes';
import {
  FRAME_TYPE,
  MAX_CLOCK_SKEW_SECONDS,
  MAX_INTRODUCTION_LIFETIME_SECONDS,
  MAX_PENDING_FRAMES,
  type EmergencyStatus,
} from './constants';
import { decodeFrame, keyId, type DecodedFrame, type ReceiptFrame, type StatusFrame } from './frames';
import type { EmergencyCrypto } from './types';

export interface PeerDirectoryOptions {
  crypto: EmergencyCrypto;
  communityId: string;
  epoch: number;
  /** This device; receipts must be addressed to it. */
  selfDeviceId: string;
  /** Admin device public keys from the locally stored, verified admin-key bundle (never from a radio frame). */
  adminKeys: Uint8Array[];
  /** The backend release-signing public key pinned over authenticated HTTPS. */
  releaseKey: Uint8Array;
  /** Number of coarse locations the community defined; a status location must be 0..locationCount. */
  locationCount: number;
  /** Unix seconds. */
  now: () => number;
}

export interface VerifiedStatus {
  messageId: string;
  deviceId: string;
  status: EmergencyStatus;
  location: number;
  createdAt: number;
}

export type ReceiveResult =
  | { state: 'accepted'; frameType: 'member_introduction' | 'lease_introduction'; deviceId: string }
  | { state: 'verified'; frameType: 'status'; status: VerifiedStatus }
  | { state: 'peer_received'; frameType: 'receipt'; messageId: string; receiverDeviceId: string }
  | { state: 'pending'; frameType: 'status' | 'receipt'; reason: string }
  | { state: 'rejected'; frameType?: string; reason: string };

interface Introduced { key?: Uint8Array; memberExpiresAt?: number; leaseExpiresAt?: number }

const reject = (reason: string, frameType?: string): ReceiveResult => ({ state: 'rejected', reason, frameType });

export class EmergencyPeerDirectory {
  private readonly peers = new Map<string, Introduced>();
  private readonly pending: DecodedFrame[] = [];
  private readonly ready: ReceiveResult[] = [];
  private readonly awaitingReceipt = new Set<string>();
  private readonly adminKeyIds: Map<string, Uint8Array>;
  private readonly releaseKeyId: string;

  constructor(private readonly o: PeerDirectoryOptions) {
    this.adminKeyIds = new Map(o.adminKeys.map((k) => [toHex(keyId(o.crypto, k)), k]));
    this.releaseKeyId = toHex(keyId(o.crypto, o.releaseKey));
  }

  /** Register a message this device sent, so a receipt for it can be accepted. */
  expectReceipt(messageId: string): void {
    this.awaitingReceipt.add(messageId.toLowerCase());
  }

  receive(bytes: Uint8Array): ReceiveResult {
    const decoded = decodeFrame(bytes);
    if ('reason' in decoded) return reject(decoded.reason);
    const f = decoded.frame;
    if (f.communityId !== this.o.communityId.toLowerCase()) return reject('wrong community');
    if (f.epoch !== this.o.epoch) return reject('wrong epoch');
    const now = this.o.now();

    switch (f.type) {
      case FRAME_TYPE.memberIntroduction: {
        const admin = this.adminKeyIds.get(toHex(f.adminKeyId));
        if (!admin || !this.o.crypto.verify(admin, f.signedBytes, f.signature)) return reject('member introduction not signed by a pinned admin key', 'member_introduction');
        const life = this.lifetimeIssue(f.expiresAt, now);
        if (life) return reject(life, 'member_introduction');
        const peer = this.peer(f.deviceId);
        if (peer.key && !equalBytes(peer.key, f.memberSigningKey) && (peer.memberExpiresAt ?? 0) > now) {
          return reject('conflicting member key for device', 'member_introduction');
        }
        peer.key = f.memberSigningKey;
        peer.memberExpiresAt = f.expiresAt;
        this.retryPending();
        return { state: 'accepted', frameType: 'member_introduction', deviceId: f.deviceId };
      }
      case FRAME_TYPE.leaseIntroduction: {
        if (toHex(f.releaseKeyId) !== this.releaseKeyId || !this.o.crypto.verify(this.o.releaseKey, f.signedBytes, f.signature)) {
          return reject('lease not signed by the pinned release key', 'lease_introduction');
        }
        const life = this.lifetimeIssue(f.expiresAt, now);
        if (life) return reject(life, 'lease_introduction');
        this.peer(f.deviceId).leaseExpiresAt = f.expiresAt;
        this.retryPending();
        return { state: 'accepted', frameType: 'lease_introduction', deviceId: f.deviceId };
      }
      case FRAME_TYPE.status:
      case FRAME_TYPE.receipt:
        return this.evaluate(f, true);
      default:
        return reject('unknown frame type');
    }
  }

  /** Statuses and receipts that verified since the last call, after their introductions arrived. */
  drainVerified(): ReceiveResult[] {
    return this.ready.splice(0, this.ready.length);
  }

  private lifetimeIssue(expiresAt: number, now: number): string | null {
    if (expiresAt <= now) return 'expired';
    if (expiresAt > now + MAX_INTRODUCTION_LIFETIME_SECONDS) return 'lifetime longer than the 30-day limit';
    return null;
  }

  private peer(deviceId: string): Introduced {
    let p = this.peers.get(deviceId);
    if (!p) { p = {}; this.peers.set(deviceId, p); }
    return p;
  }

  /** The sender's member key if both introductions are current, else null. */
  private currentKey(deviceId: string, now: number): Uint8Array | null {
    const p = this.peers.get(deviceId);
    if (!p?.key || (p.memberExpiresAt ?? 0) <= now || (p.leaseExpiresAt ?? 0) <= now) return null;
    return p.key;
  }

  private evaluate(f: DecodedFrame & (StatusFrame | ReceiptFrame), fresh: boolean): ReceiveResult {
    const now = this.o.now();
    const frameType = f.type === FRAME_TYPE.status ? 'status' : 'receipt';
    if (f.type === FRAME_TYPE.status) {
      if (f.location > this.o.locationCount) return reject('location outside the community list', frameType);
      if (f.createdAt > now + MAX_CLOCK_SKEW_SECONDS) return reject('stamped in the future', frameType);
    } else {
      if (f.senderDeviceId !== this.o.selfDeviceId.toLowerCase()) return reject('receipt for another sender', frameType);
      if (!this.awaitingReceipt.has(f.messageId)) return reject('receipt for a message this device did not send', frameType);
    }
    const signerDevice = f.type === FRAME_TYPE.status ? f.deviceId : f.receiverDeviceId;
    const key = this.currentKey(signerDevice, now);
    if (!key) {
      if (fresh) this.hold(f);
      return { state: 'pending', frameType, reason: 'waiting for current member and lease introductions' };
    }
    if (!this.o.crypto.verify(key, f.signedBytes, f.signature)) return reject('signature does not match the introduced member key', frameType);
    if (f.type === FRAME_TYPE.status) {
      return { state: 'verified', frameType: 'status', status: {
        messageId: f.messageId, deviceId: f.deviceId, status: f.status, location: f.location, createdAt: f.createdAt,
      } };
    }
    this.awaitingReceipt.delete(f.messageId);
    return { state: 'peer_received', frameType: 'receipt', messageId: f.messageId, receiverDeviceId: f.receiverDeviceId };
  }

  private hold(f: DecodedFrame): void {
    this.pending.push(f);
    if (this.pending.length > MAX_PENDING_FRAMES) this.pending.shift();
  }

  private retryPending(): void {
    const waiting = this.pending.splice(0, this.pending.length);
    for (const f of waiting) {
      if (f.type !== FRAME_TYPE.status && f.type !== FRAME_TYPE.receipt) continue;
      const result = this.evaluate(f, false);
      if (result.state === 'pending') this.pending.push(f);
      else if (result.state !== 'rejected') this.ready.push(result);
    }
  }
}

