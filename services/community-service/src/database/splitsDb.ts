import pool, { withTransaction, type TxQuery } from './db';
import { getLiveRole } from '../utils/liveRole';
import { closeExpiredVotes, passes, takeStep, tallyOf, voteWeight, VOTING_PERIOD, type StepResult } from './voting';

export async function getProposal(splitId: string) {
  const res = await pool.query(
    `SELECT * FROM communities.split_proposals WHERE id = $1`,
    [splitId]
  );
  return res.rows[0] ?? null;
}

export async function getActiveSplitProposal(communityId: string) {
  const res = await pool.query(
    `SELECT id, status, group_a_name, group_b_name, rationale, voting_ends_at, created_at
     FROM communities.split_proposals
     WHERE community_id = $1 AND status NOT IN ('executed', 'rejected')
     LIMIT 1`,
    [communityId]
  );
  return res.rows[0] ?? null;
}

/** The last split of this community whose vote ended on its date without passing. */
export async function getLastClosedSplit(communityId: string) {
  const res = await pool.query(
    `SELECT id, status, group_a_name, group_b_name, voting_ends_at
     FROM communities.split_proposals
     WHERE community_id = $1 AND status = 'rejected' AND voting_ends_at IS NOT NULL
     ORDER BY voting_ends_at DESC LIMIT 1`,
    [communityId]
  );
  return res.rows[0] ?? null;
}

export async function getAssignments(splitId: string) {
  const res = await pool.query(
    `SELECT sma.user_id, sma.assigned_to, sma.cluster_suggestion, sma.admin_overridden,
            u.name as user_name
     FROM communities.split_member_assignments sma
     JOIN auth.users u ON u.id = sma.user_id
     WHERE sma.proposal_id = $1
     ORDER BY u.name ASC`,
    [splitId]
  );
  return res.rows;
}

export async function getVotes(splitId: string) {
  const res = await pool.query(
    `SELECT user_id, vote, prestige_weight, voted_at
     FROM communities.split_votes
     WHERE proposal_id = $1`,
    [splitId]
  );
  return res.rows;
}

const isAdminOf = (userId: string) => async (q: TxQuery, proposal: { community_id: string }) =>
  (await getLiveRole(proposal.community_id, userId, q)) === 'admin';
const isMemberOf = (userId: string) => async (q: TxQuery, proposal: { community_id: string }) =>
  (await getLiveRole(proposal.community_id, userId, q)) !== null;

/**
 * Create a proposal with everyone's suggested group, both or neither: one without members could never be moved on.
 * A community has one active split at a time, held by a unique index, so a vote past its date is closed first. One that
 * runs out between that and the insert is closed on a second try. Answers undefined when the caller is no longer an
 * admin.
 */
export async function insertProposal(data: {
  communityId: string;
  proposedBy: string;
  splitType: string;
  rationale: string;
  groupAName: string;
  groupBName: string;
  assignments: Array<{ userId: string; assignedTo: string; clusterSuggestion: string }>;
}) {
  const insert = async () => {
    await closeExpiredVotes('split', { communityIds: [data.communityId] });
    return withTransaction(async (q) => {
      if (!(await isAdminOf(data.proposedBy)(q, { community_id: data.communityId }))) return undefined;
      const { rows: [proposal] } = await q(
        `INSERT INTO communities.split_proposals
           (community_id, proposed_by, split_type, rationale, group_a_name, group_b_name)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING *`,
        [data.communityId, data.proposedBy, data.splitType, data.rationale, data.groupAName, data.groupBName]
      );
      if (data.assignments.length) {
        const values = data.assignments.map((_a, i) => `($1, $${i * 3 + 2}, $${i * 3 + 3}, $${i * 3 + 4})`).join(', ');
        await q(
          `INSERT INTO communities.split_member_assignments (proposal_id, user_id, assigned_to, cluster_suggestion)
           VALUES ${values}`,
          [proposal.id, ...data.assignments.flatMap((a) => [a.userId, a.assignedTo, a.clusterSuggestion])]
        );
      }
      return proposal;
    });
  };
  try {
    return await insert();
  } catch (err: any) {
    if (err.code !== '23505') throw err;
    return insert();
  }
}

/**
 * Run one step of a split while it is held in `phase`, all or nothing (Sprint 162; the closing date, Sprint 163). The
 * proposal's row stays locked from the check to the commit, and `executeSplit` locks the same row, so two steps can't
 * pass each other: the second sees what the first left. This is the only way a move, the opening of the vote or a vote
 * is written, and `run` must use the `q` it is given.
 */
const inPhase = <T>(
  proposalId: string, phase: string, allowed: ReturnType<typeof isAdminOf>, run: (q: TxQuery, proposal: any) => Promise<T>,
): Promise<StepResult<T>> => takeStep('split', proposalId, { phase, allowed, run });

/** Move members between the groups. Only during the discussion: members vote on the groups they were shown. */
export async function updateAssignments(
  proposalId: string,
  adminId: string,
  changes: Array<{ userId: string; assignedTo: string }>
) {
  return inPhase(proposalId, 'discussion', isAdminOf(adminId), async (q) => {
    for (const change of changes) {
      await q(
        `UPDATE communities.split_member_assignments
         SET assigned_to = $1, admin_overridden = TRUE
         WHERE proposal_id = $2 AND user_id = $3`,
        [change.assignedTo, proposalId, change.userId]
      );
    }
  });
}

/** Open the vote on the groups as they stand, for a period counted by the database's clock. Answers the proposal. */
export async function openVote(proposalId: string, adminId: string) {
  return inPhase(proposalId, 'discussion', isAdminOf(adminId), async (q) => (await q(
    `UPDATE communities.split_proposals SET status = 'voting', voting_ends_at = clock_timestamp() + ${VOTING_PERIOD}
     WHERE id = $1 RETURNING *`,
    [proposalId]
  )).rows[0]);
}

/**
 * Cast or change one member's vote, count, and approve the split if it now has its quorum and majority. Answers the
 * vote's weight. A vote that arrives at the closing date or once the split is approved is refused and leaves the tally
 * as it was.
 */
export async function castVote(proposalId: string, userId: string, vote: string) {
  return inPhase(proposalId, 'voting', isMemberOf(userId), async (q, proposal) => {
    const weight = await voteWeight(proposal.community_id, userId, q);
    await q(
      `INSERT INTO communities.split_votes (proposal_id, user_id, vote, prestige_weight)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (proposal_id, user_id) DO UPDATE
         SET vote = EXCLUDED.vote, prestige_weight = EXCLUDED.prestige_weight, voted_at = NOW()`,
      [proposalId, userId, vote, weight]
    );
    const tally = tallyOf(
      (await q(`SELECT vote, prestige_weight FROM communities.split_votes WHERE proposal_id = $1`, [proposalId])).rows,
      Number((await q(
        `SELECT COUNT(*) AS members FROM communities.split_member_assignments WHERE proposal_id = $1`, [proposalId]
      )).rows[0].members)
    );
    if (passes(tally, proposal)) {
      await q(`UPDATE communities.split_proposals SET status = 'approved' WHERE id = $1`, [proposalId]);
    }
    return weight;
  });
}
