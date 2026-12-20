/**
 * Read a transmit lease from the backend and check it on the phone before any radio work (Sprint 158):
 * it must be a lease introduction for this phone's enrollment (device, community, key epoch), name the
 * pinned release key, and carry that key's valid signature. Only the expiry inside the verified frame is
 * used, never a value the server sent beside it.
 */
import {
  FRAME_TYPE,
  decodeFrame,
  equalBytes,
  keyId,
} from "@/shared/src/emergency";
import { nobleEmergencyCrypto as crypto } from "./crypto";
import { unb64 } from "./provisioning/flows";

export function leaseFrom(
  leaseFrameBase64: string,
  enrollment: { communityId: string; epoch: number; deviceId: string },
  releaseKey: Uint8Array,
): { frame: Uint8Array; expiresAt: number } {
  const frame = unb64(leaseFrameBase64);
  const d = decodeFrame(frame);
  if (
    !d.ok ||
    d.frame.type !== FRAME_TYPE.leaseIntroduction ||
    d.frame.deviceId !== enrollment.deviceId.toLowerCase() ||
    d.frame.communityId !== enrollment.communityId.toLowerCase() ||
    d.frame.epoch !== enrollment.epoch
  )
    throw new Error(
      "The transmit lease is not for this phone, community and key epoch",
    );
  const f = d.frame;
  if (
    !equalBytes(f.releaseKeyId, keyId(crypto, releaseKey)) ||
    !crypto.verify(releaseKey, f.signedBytes, f.signature)
  )
    throw new Error(
      "The transmit lease is not signed by the pinned release key",
    );
  return { frame, expiresAt: f.expiresAt };
}
