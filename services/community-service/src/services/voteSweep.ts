import { closeExpiredVotes } from '../database/voting';

/**
 * Closes split and merge votes whose date has passed when nobody opens the page (Sprint 163), so members hear of it
 * and nothing waits for a visit. No rule depends on it: every read and step closes an expired vote itself. Two
 * instances may pick the same proposals; the row lock lets one of them close each, and only that one tells members.
 */
const EVERY_MS = 5 * 60 * 1000;
/** At most 100 proposals a pass, so a long outage is caught up in steps. */
const PER_KIND = 50;

/** One pass, the longest overdue first. A failure on one kind doesn't stop the other. */
export async function sweepExpiredVotes(): Promise<void> {
  for (const kind of ['split', 'fusion'] as const) {
    try {
      await closeExpiredVotes(kind, { limit: PER_KIND });
    } catch (err) {
      console.error(`[votes] ${kind} sweep failed:`, err);
    }
  }
}

/** Sweep now and every five minutes, one pass at a time. Answers a stop that waits for a pass under way. */
export function startVoteSweep(sweep: () => Promise<unknown> = sweepExpiredVotes, everyMs = EVERY_MS): () => Promise<void> {
  let running: Promise<unknown> | undefined;
  const tick = () => {
    running ??= sweep()
      .catch((err) => console.error('[votes] sweep failed:', err))
      .finally(() => { running = undefined; });
  };
  const timer = setInterval(tick, everyMs);
  timer.unref();
  tick();
  return async () => {
    clearInterval(timer);
    await running;
  };
}
