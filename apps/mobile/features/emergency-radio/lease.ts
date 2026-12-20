/** Read a transmit lease from the backend and check it belongs to this phone's enrollment (Sprint 158). */
import { FRAME_TYPE, decodeFrame } from "@/shared/src/emergency";
import { unb64 } from "./provisioning/flows";

export function leaseFrom(
  leaseFrameBase64: string,
  enrollment: { communityId: string; epoch: number; deviceId: string },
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
  return { frame, expiresAt: d.frame.expiresAt };
}
