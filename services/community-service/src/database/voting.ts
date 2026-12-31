import type { Pool } from 'pg';
import { query, withTransaction, type TxQuery } from './db';
import { announceVoteClosed } from '../events/votes';

/**
 * The phases and the closing date of split and merge proposals (Sprint 163, BUG-153): one policy for both.
 *
 * Only the database's clock decides whether a vote is over, and only while the proposal's row is locked. A proposal
 * still in `voting` at its date becomes `rejected`; one that passed first keeps its approval. Nothing here depends on
 * the sweep having run: whatever touches a proposal closes it first if its date has passed.
 */
export type ProposalKind = 'split' | 'fusion';

const TABLES = { split: 'communities.split_proposals', fusion: 'communities.fusion_proposals' } as const;

/** How long a vote stays open, added to the database's clock when it opens. */
export const VOTING_PERIOD = `INTERVAL '7 days'`;

/** True for a proposal still in its vote at or after its closing date, by the database's clock at that moment. */
const PAST_ITS_DATE = `(status = 'voting' AND voting_ends_at IS NOT NULL AND clock_timestamp() >= voting_ends_at)`;

/** `closed`: the vote ended on its date without passing. `phase`: any other phase than the step needs. */
export type Refused =
  | { ok: false; reason: 'missing' | 'forbidden' }
  | { ok: false; reason: 'closed' | 'phase'; proposal: any };
export type StepResult<T> = { ok: true; value: T } | Refused;

export interface Step<T> {
  /** The phase the step is taken in. */
  phase: string;
  /** Asked again here, on the transaction's client: the caller may have lost the role since the route looked. */
  allowed: (q: TxQuery, proposal: any) => Promise<boolean>;
  /** Must use the `q` it is given, and nothing else, for every statement. */
  run: (q: TxQuery, proposal: any) => Promise<T>;
  /**
   * For a fusion's step whose caller must keep a role until the commit: hold the rows that say so and answer whether they
   * do (`holdAdminRole`). It runs before the communities are locked, because member rows come first in the lock order: a
   * member who leaves holds their own row while the member count waits for the community's (Sprint 163).
   */
  hold?: (q: TxQuery, proposal: any) => Promise<boolean>;
}

/**
 * Hold these communities' rows in id order. `FOR NO KEY UPDATE` waits for a founder's save and for a change of
 * membership, and lets an insert that only refers to the community through (docs/gotchas, "Foreign keys join the
 * lock order").
 */
export async function lockCommunities(q: TxQuery, ids: string[]): Promise<void> {
  await q(`SELECT id FROM communities.communities WHERE id = ANY($1::uuid[]) ORDER BY id FOR NO KEY UPDATE`, [ids]);
}

/**
 * Hold one proposal and either close it, if its date has passed, or hand it to `next`. The lock order is the same
 * everywhere: what `first` holds, a fusion's two communities, then its proposal. Closing commits even though the step that
 * found it is refused, so a late vote frees the community for a new proposal.
 */
async function withProposal<T>(
  kind: ProposalKind, id: string, next: (q: TxQuery, proposal: any) => Promise<StepResult<T>>, from?: Pool,
  first?: (q: TxQuery, proposal: any) => Promise<void>,
): Promise<{ result: StepResult<T>; closedNow?: any }> {
  const table = TABLES[kind];
  const outcome = await withTransaction<{ result: StepResult<T>; closedNow?: any }>(async (q) => {
    if (kind === 'fusion') {
      // Its two communities never change, so they can be read before the locks they name.
      const { rows: [seen] } = await q(`SELECT * FROM ${table} WHERE id = $1`, [id]);
      if (!seen) return { result: { ok: false, reason: 'missing' } };
      await first?.(q, seen);
      await lockCommunities(q, [seen.community_a_id, seen.community_b_id]);
    }
    const { rows: [proposal] } = await q(`SELECT * FROM ${table} WHERE id = $1 FOR UPDATE`, [id]);
    if (!proposal) return { result: { ok: false, reason: 'missing' } };
    if (proposal.status === 'voting') {
      // A statement of its own, after the lock: a clock read in the locking statement is from before the wait for it.
      const { rows: [clock] } = await q(`SELECT ${PAST_ITS_DATE} AS past FROM ${table} WHERE id = $1`, [id]);
      if (clock?.past) {
        const { rows: [closed] } = await q(`UPDATE ${table} SET status = 'rejected' WHERE id = $1 RETURNING *`, [id]);
        return { result: { ok: false, reason: 'closed', proposal: closed }, closedNow: closed };
      }
    }
    return { result: await next(q, proposal) };
  }, from);
  // After the commit, and only by whoever closed it, so members hear of it once.
  if (outcome.closedNow) announceVoteClosed(kind, outcome.closedNow);
  return outcome;
}

/** Did this proposal's vote end on its date? A merge that the other community declined was never put to a vote. */
export const closedOnItsDate = (proposal: { status: string; voting_ends_at: unknown }): boolean =>
  proposal.status === 'rejected' && proposal.voting_ends_at != null;

/** Take one step of a proposal, all or nothing, while it is held in the step's phase. */
export async function takeStep<T>(kind: ProposalKind, id: string, step: Step<T>, from?: Pool): Promise<StepResult<T>> {
  let held = true;
  const { result } = await withProposal<T>(kind, id, async (q, proposal) => {
    if (proposal.status !== step.phase) {
      return { ok: false, reason: closedOnItsDate(proposal) ? 'closed' : 'phase', proposal };
    }
    if (!held || !(await step.allowed(q, proposal))) return { ok: false, reason: 'forbidden' };
    return { ok: true, value: await step.run(q, proposal) };
  }, from, step.hold && (async (q, seen) => { held = await step.hold!(q, seen); }));
  return result;
}

type Which = { id: string } | { communityIds: string[] } | { limit: number };

/** The proposals to close, by a plain read: a proposal whose vote is still open is never locked to find that out. */
async function pastTheirDate(kind: ProposalKind, which: Which): Promise<string[]> {
  const past = `SELECT id FROM ${TABLES[kind]} WHERE ${PAST_ITS_DATE}`;
  if ('id' in which) return idsOf(await query(`${past} AND id = $1`, [which.id]));
  if ('limit' in which) return idsOf(await query(`${past} ORDER BY voting_ends_at LIMIT $1`, [which.limit]));
  const party = kind === 'split' ? 'community_id = ANY($1::uuid[])' : '(community_a_id = ANY($1::uuid[]) OR community_b_id = ANY($1::uuid[]))';
  return idsOf(await query(`${past} AND ${party}`, [which.communityIds]));
}
const idsOf = (res: { rows: Array<{ id: string }> }) => res.rows.map((row) => row.id);

/**
 * Close the votes among `which` whose date has passed. Each is tried even if one before it fails, so one bad row can't
 * hold up the rest; the first failure is thrown at the end.
 */
export async function closeExpiredVotes(kind: ProposalKind, which: Which): Promise<void> {
  const failures: unknown[] = [];
  for (const id of await pastTheirDate(kind, which)) {
    try {
      await withProposal(kind, id, async (_q, proposal) => ({ ok: false, reason: 'phase', proposal }));
    } catch (err) {
      failures.push(err);
    }
  }
  if (failures.length) throw failures[0];
}

/** Before a read. If closing fails the read goes on: it shows the committed phase, with no voting time left. */
export async function closeBeforeReading(kind: ProposalKind, which: Which): Promise<void> {
  try {
    await closeExpiredVotes(kind, which);
  } catch (err) {
    console.error(`[votes] could not close an expired ${kind} vote:`, err);
  }
}

/**
 * A proposal, and the seconds until its vote closes by the database's clock: 0 once it is due, null when no vote is
 * open. One statement, so the time always belongs to the phase beside it.
 */
export async function readProposal(kind: ProposalKind, id: string): Promise<{ proposal: any; secondsLeft: number | null } | null> {
  const { rows: [row] } = await query(
    `SELECT *, CASE WHEN status = 'voting' AND voting_ends_at IS NOT NULL
       THEN GREATEST(0, EXTRACT(EPOCH FROM voting_ends_at - clock_timestamp()))::float8 END AS seconds_left
     FROM ${TABLES[kind]} WHERE id = $1`, [id]
  );
  if (!row) return null;
  const { seconds_left: secondsLeft, ...proposal } = row;
  return { proposal, secondsLeft: secondsLeft ?? null };
}

/** A vote's weight is the member's trust in that community, and never less than 1. */
export async function voteWeight(communityId: string, userId: string, q: TxQuery): Promise<number> {
  const { rows: [row] } = await q(
    `SELECT COALESCE(SUM(raw_weight), 0) AS trust_score
     FROM social_graph.trust_edges
     WHERE community_id = $1 AND (user_id_a = $2 OR user_id_b = $2)`,
    [communityId, userId]
  );
  return Math.max(1.0, parseFloat(row?.trust_score) || 1.0);
}

/** Turnout counts people; approval counts the weight of each vote. */
export function tallyOf(votes: Array<{ vote: string; prestige_weight: string | number }>, totalMembers: number) {
  const weigh = (some: typeof votes) => some.reduce((sum, v) => sum + Number(v.prestige_weight), 0);
  const weightedYes = weigh(votes.filter((v) => v.vote === 'yes'));
  const weightedTotal = weigh(votes);
  return {
    votedCount: votes.length,
    weightedYes,
    weightedTotal,
    quorumPct: totalMembers > 0 ? (votes.length / totalMembers) * 100 : 0,
    approvalPct: weightedTotal > 0 ? (weightedYes / weightedTotal) * 100 : 0,
  };
}

/** Does this tally pass the proposal's quorum and majority? */
export const passes = (tally: ReturnType<typeof tallyOf>, needed: { quorum_pct: number; approval_pct: number }): boolean =>
  tally.weightedTotal > 0 && tally.quorumPct >= needed.quorum_pct && tally.approvalPct >= needed.approval_pct;

/** The tally as the detail reads answer it. */
export function tallyForReading(votes: Parameters<typeof tallyOf>[0], totalMembers: number, needed: { quorum_pct: number; approval_pct: number }) {
  const tally = tallyOf(votes, totalMembers);
  return {
    total_members: totalMembers,
    voted_count: tally.votedCount,
    quorum_pct: needed.quorum_pct,
    approval_pct: needed.approval_pct,
    weighted_yes: tally.weightedYes,
    weighted_total: tally.weightedTotal,
    approval_ratio: Math.round(tally.approvalPct),
    quorum_ratio: Math.round(tally.quorumPct),
  };
}
