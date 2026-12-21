/**
 * When a sender repeats its member and lease introductions. Peers drop statuses from devices they
 * have not been introduced to, so introductions go first on the first send, after an app restart and
 * after a key rotation, then again at most every 10 minutes, capped per hour to save airtime.
 */
export const INTRODUCTION_MIN_INTERVAL_SECONDS = 600;
export const INTRODUCTION_MAX_PER_HOUR = 6;

export interface IntroductionState {
  epoch: number;
  lastSentEpoch: number | null;
  /** Unix seconds of the last introduction send, or null if never sent. */
  lastSentAt: number | null;
  /** Introductions sent in the current rolling hour. */
  sentInWindow: number;
  restarted: boolean;
}

export function introductionsDue(s: IntroductionState, now: number): boolean {
  if (s.lastSentAt === null || s.restarted || s.lastSentEpoch !== s.epoch) return true;
  if (now - s.lastSentAt < INTRODUCTION_MIN_INTERVAL_SECONDS) return false;
  return s.sentInWindow < INTRODUCTION_MAX_PER_HOUR;
}
