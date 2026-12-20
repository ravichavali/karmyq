/**
 * Encode and decode the four bounded emergency radio frames.
 *
 *   member introduction  admin-signed: this device's signing key belongs to a member, for this epoch
 *   lease introduction   backend-signed: this device may transmit until expiry, for this epoch
 *   status               member-signed: one of three fixed statuses, optional coarse location index
 *   receipt              receiving-member-signed: "I stored message X from device Y"
 *
 * Every frame has a fixed length, so an unknown field or a trailing byte is a malformed frame. The
 * signature covers a context string plus every byte before it, including the type byte, so a
 * signature made for one frame type never verifies as another.
 */
import { ascii, bytesToUuid, concat, readU16, readU32, u16, u32, uuidToBytes } from './bytes';
import {
  EMERGENCY_STATUS,
  FRAME_SIZES,
  FRAME_TYPE,
  FRAME_VERSION,
  HEADER_BYTES,
  KEY_ID_BYTES,
  MAX_RADIO_PAYLOAD,
  PUBLIC_KEY_BYTES,
  SIGNATURE_BYTES,
  type EmergencyStatus,
  type FrameType,
} from './constants';
import type { EmergencyCrypto, EmergencySigner } from './types';

const SIGNING_CONTEXT = ascii('karmyq-emergency-frame-v1');

interface Header { communityId: string; epoch: number }

export interface MemberIntroduction extends Header {
  type: typeof FRAME_TYPE.memberIntroduction;
  deviceId: string;
  memberSigningKey: Uint8Array;
  expiresAt: number;
  adminKeyId: Uint8Array;
}
export interface LeaseIntroduction extends Header {
  type: typeof FRAME_TYPE.leaseIntroduction;
  deviceId: string;
  expiresAt: number;
  releaseKeyId: Uint8Array;
}
export interface StatusFrame extends Header {
  type: typeof FRAME_TYPE.status;
  messageId: string;
  deviceId: string;
  status: EmergencyStatus;
  /** 0 = no location; n = the community's n-th coarse location (1-based). */
  location: number;
  createdAt: number;
}
export interface ReceiptFrame extends Header {
  type: typeof FRAME_TYPE.receipt;
  messageId: string;
  receiverDeviceId: string;
  senderDeviceId: string;
}
export type Frame = MemberIntroduction | LeaseIntroduction | StatusFrame | ReceiptFrame;
export type DecodedFrame = Frame & { signedBytes: Uint8Array; signature: Uint8Array };
export type DecodeResult = { ok: true; frame: DecodedFrame } | { ok: false; reason: string };

/** First 8 bytes of SHA-256 of a public key: names which admin or release key signed a frame. */
export function keyId(crypto: EmergencyCrypto, publicKey: Uint8Array): Uint8Array {
  return crypto.sha256(publicKey).slice(0, KEY_ID_BYTES);
}

function header(type: FrameType, f: Header): Uint8Array {
  return concat(Uint8Array.of(FRAME_VERSION, type), uuidToBytes(f.communityId), u32(f.epoch));
}

function fixed(bytes: Uint8Array, length: number, what: string): Uint8Array {
  if (bytes.length !== length) throw new Error(`${what} must be ${length} bytes`);
  return bytes;
}

async function seal(body: Uint8Array, signer: EmergencySigner): Promise<Uint8Array> {
  const signature = await signer.sign(concat(SIGNING_CONTEXT, body));
  if (!(signature instanceof Uint8Array) || signature.length !== SIGNATURE_BYTES) {
    throw new Error(`signature must be ${SIGNATURE_BYTES} raw bytes`);
  }
  const frame = concat(body, signature);
  if (frame.length > MAX_RADIO_PAYLOAD) throw new Error('frame exceeds the radio payload limit');
  return frame;
}

export function encodeMemberIntroduction(f: Omit<MemberIntroduction, 'type'>, adminSigner: EmergencySigner): Promise<Uint8Array> {
  return seal(concat(
    header(FRAME_TYPE.memberIntroduction, f), uuidToBytes(f.deviceId),
    fixed(f.memberSigningKey, PUBLIC_KEY_BYTES, 'member signing key'), u32(f.expiresAt),
    fixed(f.adminKeyId, KEY_ID_BYTES, 'admin key id'),
  ), adminSigner);
}

export function encodeLeaseIntroduction(f: Omit<LeaseIntroduction, 'type'>, releaseSigner: EmergencySigner): Promise<Uint8Array> {
  return seal(concat(
    header(FRAME_TYPE.leaseIntroduction, f), uuidToBytes(f.deviceId), u32(f.expiresAt),
    fixed(f.releaseKeyId, KEY_ID_BYTES, 'release key id'),
  ), releaseSigner);
}

export async function encodeStatus(f: Omit<StatusFrame, 'type'>, memberSigner: EmergencySigner): Promise<Uint8Array> {
  const code = (EMERGENCY_STATUS as Record<string, number>)[f.status];
  if (!code || !Object.prototype.hasOwnProperty.call(EMERGENCY_STATUS, f.status)) throw new Error('unknown status');
  if (!Number.isInteger(f.location) || f.location < 0 || f.location > 0xffff) throw new Error('location out of range');
  return seal(concat(
    header(FRAME_TYPE.status, f), uuidToBytes(f.messageId), uuidToBytes(f.deviceId),
    Uint8Array.of(code), u16(f.location), u32(f.createdAt),
  ), memberSigner);
}

export function encodeReceipt(f: Omit<ReceiptFrame, 'type'>, receiverSigner: EmergencySigner): Promise<Uint8Array> {
  return seal(concat(
    header(FRAME_TYPE.receipt, f), uuidToBytes(f.messageId), uuidToBytes(f.receiverDeviceId), uuidToBytes(f.senderDeviceId),
  ), receiverSigner);
}

const STATUS_BY_CODE = new Map<number, EmergencyStatus>(
  (Object.entries(EMERGENCY_STATUS) as Array<[EmergencyStatus, number]>).map(([name, code]) => [code, name]),
);

export function decodeFrame(bytes: Uint8Array): DecodeResult {
  if (!(bytes instanceof Uint8Array) || bytes.length < HEADER_BYTES + SIGNATURE_BYTES) return { ok: false, reason: 'too short' };
  if (bytes.length > MAX_RADIO_PAYLOAD) return { ok: false, reason: 'oversize' };
  if (bytes[0] !== FRAME_VERSION) return { ok: false, reason: 'unknown version' };
  const type = bytes[1] as FrameType;
  const size = FRAME_SIZES[type];
  if (size === undefined) return { ok: false, reason: 'unknown frame type' };
  if (bytes.length !== size) return { ok: false, reason: 'wrong length for frame type' };

  const uuid = (at: number) => bytesToUuid(bytes.subarray(at, at + 16));
  const base = {
    communityId: uuid(2),
    epoch: readU32(bytes, 18),
    signedBytes: concat(SIGNING_CONTEXT, bytes.subarray(0, size - SIGNATURE_BYTES)),
    signature: bytes.slice(size - SIGNATURE_BYTES),
  };
  let at = HEADER_BYTES;
  switch (type) {
    case FRAME_TYPE.memberIntroduction:
      return { ok: true, frame: { ...base, type, deviceId: uuid(at),
        memberSigningKey: bytes.slice(at + 16, at + 16 + PUBLIC_KEY_BYTES),
        expiresAt: readU32(bytes, at + 16 + PUBLIC_KEY_BYTES),
        adminKeyId: bytes.slice(at + 20 + PUBLIC_KEY_BYTES, at + 20 + PUBLIC_KEY_BYTES + KEY_ID_BYTES) } };
    case FRAME_TYPE.leaseIntroduction:
      return { ok: true, frame: { ...base, type, deviceId: uuid(at), expiresAt: readU32(bytes, at + 16),
        releaseKeyId: bytes.slice(at + 20, at + 20 + KEY_ID_BYTES) } };
    case FRAME_TYPE.status: {
      const status = STATUS_BY_CODE.get(bytes[at + 32]);
      if (!status) return { ok: false, reason: 'unknown status' };
      return { ok: true, frame: { ...base, type, messageId: uuid(at), deviceId: uuid(at + 16), status,
        location: readU16(bytes, at + 33), createdAt: readU32(bytes, at + 35) } };
    }
    case FRAME_TYPE.receipt:
      at = HEADER_BYTES;
      return { ok: true, frame: { ...base, type, messageId: uuid(at), receiverDeviceId: uuid(at + 16), senderDeviceId: uuid(at + 32) } };
    default:
      return { ok: false, reason: 'unknown frame type' };
  }
}
