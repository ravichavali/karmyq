import type { Pool } from 'pg';
import pool, { withTransaction, type TxQuery } from './db';
import { getLiveRole } from '../utils/liveRole';
import {
  closeExpiredVotes, lockCommunities, passes, takeStep, tallyOf, voteWeight, VOTING_PERIOD, type StepResult,
} from './voting';

const ACTIVE = `status NOT IN ('rejected', 'executed')`;

type Parties = { community_a_id: string; community_b_id: string };
type Allowed = (q: TxQuery, proposal: Parties) => Promise<boolean>;

/** Who may take a step, by the live role read on the step's own client. */
export const adminOfEither = (userId: string): Allowed => async (q, proposal) =>
  (await getLiveRole(proposal.community_a_id, userId, q)) === 'admin'
  || (await getLiveRole(proposal.community_b_id, userId, q)) === 'admin';
const adminOfTarget = (userId: string): Allowed => async (q, proposal) =>
  (await getLiveRole(proposal.community_b_id, userId, q)) === 'admin';
const memberOf = (communityId: string, userId: string): Allowed => async (q, proposal) =>
  [proposal.community_a_id, proposal.community_b_id].includes(communityId)
  && (await getLiveRole(communityId, userId, q)) !== null;

/**
 * Run one step of a fusion while it is held in `phase`, all or nothing (Sprint 163). Both communities' rows are locked
 * in id order, then the proposal's, from the check to the commit. Every write to a proposal goes through here: accept,
 * decline, open the vote, vote and execute. `run` must use the `q` it is given. `hold` is `Step.hold`: the merge keeps
 * its admin until the commit.
 */
export const inFusionPhase = <T>(
  proposalId: string, phase: string, allowed: Allowed, run: (q: TxQuery, proposal: any) => Promise<T>,
  { from, hold }: { from?: Pool; hold?: Allowed } = {},
): Promise<StepResult<T>> => takeStep('fusion', proposalId, { phase, allowed, run, hold }, from);

/**
 * Create a proposal between two communities, if neither is in an active one. Both rows are locked in id order, so two
 * proposals that share a community are decided one after the other. A vote past its date is closed first, under its own
 * two communities; one that runs out while this waited is closed on another try, never with a third community's lock
 * taken out of order.
 */
export async function insertFusionProposal(opts: {
  communityAId: string;
  communityBId: string;
  proposedBy: string;
  mergedCommunityName: string;
  rationale?: string;
}): Promise<{ created: any } | { refused: 'forbidden' | 'taken' }> {
  const parties = [opts.communityAId, opts.communityBId];
  const insert = async () => {
    await closeExpiredVotes('fusion', { communityIds: parties });
    return withTransaction<{ created: any } | { refused: 'forbidden' | 'taken' }>(async (q) => {
      await lockCommunities(q, parties);
      if ((await getLiveRole(opts.communityAId, opts.proposedBy, q)) !== 'admin') return { refused: 'forbidden' };
      const { rows: active } = await q(
        `SELECT id FROM communities.fusion_proposals
         WHERE (community_a_id = ANY($1::uuid[]) OR community_b_id = ANY($1::uuid[])) AND ${ACTIVE}
         LIMIT 1`,
        [parties]
      );
      if (active.length) return { refused: 'taken' };
      const { rows: [created] } = await q(
        `INSERT INTO communities.fusion_proposals
           (community_a_id, community_b_id, proposed_by, merged_community_name, rationale)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING *`,
        [opts.communityAId, opts.communityBId, opts.proposedBy, opts.mergedCommunityName, opts.rationale ?? '']
      );
      return { created };
    });
  };
  const outcome = await insert();
  return 'refused' in outcome && outcome.refused === 'taken' ? insert() : outcome;
}

export async function getFusionProposal(proposalId: string) {
  const res = await pool.query(
    `SELECT * FROM communities.fusion_proposals WHERE id = $1`,
    [proposalId]
  );
  return res.rows[0] ?? null;
}

export async function getActiveFusionProposalForCommunity(communityId: string) {
  const res = await pool.query(
    `SELECT * FROM communities.fusion_proposals
     WHERE (community_a_id = $1 OR community_b_id = $1) AND ${ACTIVE}
     ORDER BY created_at DESC LIMIT 1`,
    [communityId]
  );
  return res.rows[0] ?? null;
}

/**
 * The last fusion of this community whose vote ended on its date without passing. One that the other community declined
 * never had a vote, so it has no closing date and is not among these.
 */
export async function getLastClosedFusion(communityId: string) {
  const res = await pool.query(
    `SELECT id, community_a_id, community_b_id, merged_community_name, status, voting_ends_at
     FROM communities.fusion_proposals
     WHERE (community_a_id = $1 OR community_b_id = $1) AND status = 'rejected' AND voting_ends_at IS NOT NULL
     ORDER BY voting_ends_at DESC LIMIT 1`,
    [communityId]
  );
  return res.rows[0] ?? null;
}

/** The target community's admin takes the proposal up for discussion. Answers the proposal. */
export async function acceptFusion(proposalId: string, adminId: string) {
  return inFusionPhase(proposalId, 'pending_acceptance', adminOfTarget(adminId), async (q) => (await q(
    `UPDATE communities.fusion_proposals SET status = 'discussion', accepted_by = $2 WHERE id = $1 RETURNING *`,
    [proposalId, adminId]
  )).rows[0]);
}

/** The target community's admin declines, before any vote. Answers the proposal. */
export async function declineFusion(proposalId: string, adminId: string) {
  return inFusionPhase(proposalId, 'pending_acceptance', adminOfTarget(adminId), async (q) => (await q(
    `UPDATE communities.fusion_proposals SET status = 'rejected' WHERE id = $1 RETURNING *`,
    [proposalId]
  )).rows[0]);
}

/** Open the vote in both communities, for a period counted by the database's clock. Answers the proposal. */
export async function openFusionVote(proposalId: string, adminId: string) {
  return inFusionPhase(proposalId, 'discussion', adminOfEither(adminId), async (q) => (await q(
    `UPDATE communities.fusion_proposals SET status = 'voting', voting_ends_at = clock_timestamp() + ${VOTING_PERIOD}
     WHERE id = $1 RETURNING *`,
    [proposalId]
  )).rows[0]);
}

/**
 * Cast or change one member's vote for their community, count both communities, and approve the fusion if each now has
 * its quorum and majority. Answers the vote's weight. The count and the approval are in the vote's own transaction, so
 * two votes can't each miss the other, and none is counted once the outcome is decided.
 */
export async function castFusionVote(proposalId: string, communityId: string, userId: string, vote: string) {
  return inFusionPhase(proposalId, 'voting', memberOf(communityId, userId), async (q, proposal) => {
    const weight = await voteWeight(communityId, userId, q);
    await q(
      `INSERT INTO communities.fusion_votes (proposal_id, community_id, user_id, vote, prestige_weight)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (proposal_id, user_id) DO UPDATE SET vote = $4, prestige_weight = $5`,
      [proposalId, communityId, userId, vote, weight]
    );
    const passesIn = async (party: string) => passes(
      tallyOf(await getFusionVotesForCommunity(proposalId, party, q), await getFusionMemberCount(party, q)), proposal,
    );
    if ((await passesIn(proposal.community_a_id)) && (await passesIn(proposal.community_b_id))) {
      await q(`UPDATE communities.fusion_proposals SET status = 'approved' WHERE id = $1`, [proposalId]);
    }
    return weight;
  });
}

const read: TxQuery = (text, params) => pool.query(text, params);

export async function getFusionVotesForCommunity(proposalId: string, communityId: string, q: TxQuery = read) {
  const res = await q(
    `SELECT * FROM communities.fusion_votes
     WHERE proposal_id = $1 AND community_id = $2`,
    [proposalId, communityId]
  );
  return res.rows;
}

export async function getFusionMemberCount(communityId: string, q: TxQuery = read): Promise<number> {
  const res = await q(
    `SELECT COUNT(*) AS cnt FROM communities.members
     WHERE community_id = $1 AND status = 'active'`,
    [communityId]
  );
  return parseInt(res.rows[0].cnt, 10);
}
