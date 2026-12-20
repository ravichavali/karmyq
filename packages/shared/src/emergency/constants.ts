/**
 * Fixed radio frame contract (Sprint 158). Changing any value here changes the wire format, so a
 * change needs a new FRAME_VERSION.
 */
export const FRAME_VERSION = 1;

/**
 * Meshtastic Data.payload limit (meshtastic.Constants.DATA_PAYLOAD_LEN = 233 in @meshtastic/protobufs
 * 2.8.3). The encoded Data message adds 6 bytes (port field + payload length) within the 239-byte
 * LoRa budget after the 16-byte packet header.
 */
export const MAX_RADIO_PAYLOAD = 233;

export const FRAME_TYPE = {
  memberIntroduction: 1,
  leaseIntroduction: 2,
  status: 3,
  receipt: 4,
} as const;
export type FrameType = (typeof FRAME_TYPE)[keyof typeof FRAME_TYPE];

export const PUBLIC_KEY_BYTES = 33;
export const SIGNATURE_BYTES = 64;
export const KEY_ID_BYTES = 8;
export const UUID_BYTES = 16;
/** version(1) + type(1) + community id(16) + epoch(4) */
export const HEADER_BYTES = 22;

export const FRAME_SIZES: Record<FrameType, number> = {
  [FRAME_TYPE.memberIntroduction]: HEADER_BYTES + UUID_BYTES + PUBLIC_KEY_BYTES + 4 + KEY_ID_BYTES + SIGNATURE_BYTES,
  [FRAME_TYPE.leaseIntroduction]: HEADER_BYTES + UUID_BYTES + 4 + KEY_ID_BYTES + SIGNATURE_BYTES,
  [FRAME_TYPE.status]: HEADER_BYTES + UUID_BYTES + UUID_BYTES + 1 + 2 + 4 + SIGNATURE_BYTES,
  [FRAME_TYPE.receipt]: HEADER_BYTES + UUID_BYTES + UUID_BYTES + UUID_BYTES + SIGNATURE_BYTES,
};

/** The only three messages a member can send. No free text exists on the wire. */
export const EMERGENCY_STATUS = { safe: 1, need_help: 2, can_help: 3 } as const;
export type EmergencyStatus = keyof typeof EMERGENCY_STATUS;

/** A member or lease introduction is never valid for longer than this (30-day credential + 1 day skew). */
export const MAX_INTRODUCTION_LIFETIME_SECONDS = 31 * 86_400;
/** A status may be stamped at most this far in the future (clock skew between phones). */
export const MAX_CLOCK_SKEW_SECONDS = 600;
/** Frames waiting for introductions; the oldest is dropped beyond this. */
export const MAX_PENDING_FRAMES = 64;

/** LoRa region names a community may choose (Meshtastic's region codes, UNSET excluded). */
export const LORA_REGIONS = [
  'US', 'EU_433', 'EU_868', 'CN', 'JP', 'ANZ', 'ANZ_433', 'KR', 'TW', 'RU', 'IN', 'NZ_865', 'TH', 'LORA_24',
  'UA_433', 'UA_868', 'MY_433', 'MY_919', 'SG_923', 'PH_433', 'PH_868', 'PH_915', 'KZ_433', 'KZ_863',
  'NP_865', 'BR_902',
] as const;
