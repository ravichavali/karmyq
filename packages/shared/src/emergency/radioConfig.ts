/**
 * Check a radio's configuration as read back over BLE (or by the gateway over serial) before any
 * send: the region must be set explicitly to the community's lawful region, and the channel must be
 * private with a 256-bit key. Meshtastic's default channel uses a public 1-byte or 16-byte key and
 * the name "LongFast"; anything like it is refused.
 */
export interface RadioConfigReadback {
  region: string;
  expectedRegion: string;
  channelName: string;
  psk: Uint8Array;
}

const PUBLIC_CHANNEL_NAMES = new Set(['', 'longfast', 'longslow', 'longmoderate', 'mediumfast', 'mediumslow', 'shortfast', 'shortslow', 'shortturbo', 'default']);

export function verifyRadioConfig(c: RadioConfigReadback): { ok: true } | { ok: false; reason: string } {
  if (!c.expectedRegion) return { ok: false, reason: 'community region not set' };
  if (!c.region || c.region.toUpperCase() === 'UNSET') return { ok: false, reason: 'radio region not set' };
  if (c.region !== c.expectedRegion) return { ok: false, reason: 'radio region differs from the community region' };
  if (PUBLIC_CHANNEL_NAMES.has(c.channelName.trim().toLowerCase())) return { ok: false, reason: 'public or default channel name' };
  if (c.psk.length !== 32) return { ok: false, reason: 'channel key is not 256-bit' };
  if (c.psk.every((b) => b === 0)) return { ok: false, reason: 'channel key is empty' };
  return { ok: true };
}

/** Every community radio puts the emergency channel in secondary slot 1, named for its key epoch. */
export const COMMUNITY_CHANNEL_INDEX = 1;
export function communityChannelName(epoch: number): string {
  if (!Number.isInteger(epoch) || epoch < 1) throw new Error('epoch must be a positive integer');
  return `karmyq-e${epoch}`;
}
