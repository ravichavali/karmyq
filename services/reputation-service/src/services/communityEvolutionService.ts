// services/reputation-service/src/services/communityEvolutionService.ts
import {
  getMemberPriorDeltas,
  getInteractionRate,
  getPreviousInteractionRate,
  getDaysSinceLastEvolution,
  getCommunityEvolvingParams,
  lockCommunityEvolvingParams,
  applyCommunityConfigNudge,
  insertCommunityEvolutionLog,
} from '../database/communityEvolutionDb';
import { withTransaction } from '../database/db';

const COMMUNITY_COOLDOWN_DAYS = 30;
const MIN_CONTRIBUTING_MEMBERS = 3;
const PRIOR_DAMPING = 0.30;

/** Pure: compute median of a list of deltas. Returns 0 for empty list. */
export function computeAggregateDeltas(deltas: number[]): number {
  if (deltas.length === 0) return 0;
  const sorted = [...deltas].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? round2((sorted[mid - 1] + sorted[mid]) / 2)
    : round2(sorted[mid]);
}

/** Pure: compute damping factor based on interaction rate trend.
 *  previousRate=null means first cycle — no dampening. */
export function computeDampingFactor(
  previousRate: number | null,
  currentRate: number
): number {
  if (previousRate === null || previousRate === 0) return 1.0;
  const change = (currentRate - previousRate) / previousRate;
  if (change <= -0.25) return 0.0;
  if (change <= -0.10) return 0.5;
  return 1.0;
}

function round2(n: number): number {
  return parseFloat(n.toFixed(2));
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

async function isCoolingDown(communityId: string): Promise<boolean> {
  const daysSinceLast = await getDaysSinceLastEvolution(communityId);
  return daysSinceLast !== null && daysSinceLast < COMMUNITY_COOLDOWN_DAYS;
}

/** Main entry point — called by Bull job handler.
 *  Never throws; errors are caught and logged. */
export async function applyCommunityEvolution(communityId: string): Promise<void> {
  try {
    // 1. Is a cycle worth starting? Plain reads; both are checked again under the lock below.
    if (!(await getCommunityEvolvingParams(communityId))?.community_evolution_enabled) return;
    if (await isCoolingDown(communityId)) return;

    // 2. Gather member deltas
    const memberDeltas = await getMemberPriorDeltas(communityId);
    if (memberDeltas.length < MIN_CONTRIBUTING_MEMBERS) return;

    const aggregateDelta = computeAggregateDeltas(memberDeltas.map(m => m.delta));
    if (aggregateDelta === 0) return;

    // 3. Interaction rate health check
    const [currentRate, previousRate] = await Promise.all([
      getInteractionRate(communityId),
      getPreviousInteractionRate(communityId),
    ]);
    const damping = computeDampingFactor(previousRate, currentRate);
    const priorNudge = round2(aggregateDelta * PRIOR_DAMPING * damping);

    // 4. Nudge the settings as they are now, and log exactly what was written, or do neither (Sprint 163, BUG-154).
    // The trust path limit no longer evolves: no request uses it. Its earlier log rows stay readable.
    await withTransaction(async () => {
      const current = await lockCommunityEvolvingParams(communityId);
      if (!current?.community_evolution_enabled) return;
      // A cycle that crossed this one has logged itself by now; without this, both would nudge.
      if (await isCoolingDown(communityId)) return;

      const log = (parameter: string, oldValue: number, newValue: number, delta: number) => insertCommunityEvolutionLog({
        community_id: communityId,
        parameter,
        old_value: oldValue,
        new_value: newValue,
        aggregate_delta: delta,
        contributing_member_count: memberDeltas.length,
        interaction_rate_snapshot: currentRate,
        damping_applied: damping,
      });

      // Damped to zero: log the cycle, change nothing.
      if (priorNudge === 0) {
        await log('cross_community_prior', current.cross_community_prior, current.cross_community_prior, aggregateDelta);
        return;
      }

      // Karma split follows the prior's direction, one point at a time.
      const splitDirection = priorNudge > 0 ? 1 : -1;
      const next = {
        cross_community_prior: round2(clamp(current.cross_community_prior + priorNudge, 0.05, 0.95)),
        karma_split_helper: clamp(current.karma_split_helper + splitDirection, 0, 100),
      };
      await applyCommunityConfigNudge(communityId, next);
      await log('cross_community_prior', current.cross_community_prior, next.cross_community_prior, aggregateDelta);
      if (next.karma_split_helper !== current.karma_split_helper) {
        await log('karma_split_helper', current.karma_split_helper, next.karma_split_helper, splitDirection);
      }
    });
  } catch (err) {
    console.error(`[communityEvolution] Error for community ${communityId}:`, err);
    // Never rethrow — evolution failure must not affect caller
  }
}
