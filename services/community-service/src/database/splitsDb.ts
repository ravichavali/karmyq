import pool, { withTransaction, type TxQuery } from './db';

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

/** Create a proposal with everyone's suggested group, both or neither: one without members could never be moved on. */
export async function insertProposal(data: {
  communityId: string;
  proposedBy: string;
  splitType: string;
  rationale: string;
  groupAName: string;
  groupBName: string;
  assignments: Array<{ userId: string; assignedTo: string; clusterSuggestion: string }>;
}) {
  return withTransaction(async (q) => {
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
}

/**
 * Run one step of a proposal while it is held in `phase`, all or nothing (Sprint 162). Answers undefined, having
 * changed nothing, when the proposal is in another phase. The proposal's row stays locked from the check to the commit,
 * and `executeSplit` locks the same row, so two steps can't pass each other: the second sees what the first left. This
 * is the only way a move, the opening of the vote or a vote is written, and `step` must use the `q` it is given.
 */
async function inPhase<T>(proposalId: string, phase: string, step: (q: TxQuery, proposal: any) => Promise<T>): Promise<T | undefined> {
  return withTransaction(async (q) => {
    const { rows: [proposal] } = await q(`SELECT * FROM communities.split_proposals WHERE id = $1 FOR UPDATE`, [proposalId]);
    return proposal?.status === phase ? step(q, proposal) : undefined;
  });
}

/** Move members between the groups. Only during the discussion: members vote on the groups they were shown. */
export async function updateAssignments(
  proposalId: string,
  changes: Array<{ userId: string; assignedTo: string }>
): Promise<true | undefined> {
  return inPhase(proposalId, 'discussion', async (q) => {
    for (const change of changes) {
      await q(
        `UPDATE communities.split_member_assignments
         SET assigned_to = $1, admin_overridden = TRUE
         WHERE proposal_id = $2 AND user_id = $3`,
        [change.assignedTo, proposalId, change.userId]
      );
    }
    return true as const;
  });
}

/** Open the vote on the groups as they stand. Answers the proposal. */
export async function openVote(proposalId: string, votingEndsAt: string) {
  return inPhase(proposalId, 'discussion', async (q) => (await q(
    `UPDATE communities.split_proposals SET status = 'voting', voting_ends_at = $2 WHERE id = $1 RETURNING *`,
    [proposalId, votingEndsAt]
  )).rows[0]);
}

/**
 * Cast or change one member's vote, count, and approve the split if it now has its quorum and majority. A vote that
 * arrives once the split is approved, or later, is refused and leaves the tally as it was.
 */
export async function castVote(
  proposalId: string,
  userId: string,
  vote: string,
  prestigeWeight: number
): Promise<true | undefined> {
  return inPhase(proposalId, 'voting', async (q, proposal) => {
    await q(
      `INSERT INTO communities.split_votes (proposal_id, user_id, vote, prestige_weight)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (proposal_id, user_id) DO UPDATE
         SET vote = EXCLUDED.vote, prestige_weight = EXCLUDED.prestige_weight, voted_at = NOW()`,
      [proposalId, userId, vote, prestigeWeight]
    );
    const tally = tallyOf(
      (await q(`SELECT vote, prestige_weight FROM communities.split_votes WHERE proposal_id = $1`, [proposalId])).rows,
      Number((await q(
        `SELECT COUNT(*) AS members FROM communities.split_member_assignments WHERE proposal_id = $1`, [proposalId]
      )).rows[0].members)
    );
    if (tally.quorumPct >= proposal.quorum_pct && tally.approvalPct >= proposal.approval_pct && tally.weightedTotal > 0) {
      await q(`UPDATE communities.split_proposals SET status = 'approved' WHERE id = $1`, [proposalId]);
    }
    return true as const;
  });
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
