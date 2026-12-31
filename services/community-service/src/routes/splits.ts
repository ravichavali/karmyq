import { Router, Response } from 'express';
import pool from '../database/db';
import { getLiveRole, isLiveAdmin } from '../utils/liveRole';
import {
  getProposal,
  getActiveSplitProposal,
  getAssignments,
  getVotes,
  insertProposal,
  updateAssignments,
  openVote,
  castVote,
  tallyOf,
} from '../database/splitsDb';
import { clusterCommunityMembers, executeSplit } from '../services/fissionService';
import { publishEvent } from '../events/publisher';

const router = Router();

// Roles come from communities.members via ../utils/liveRole, never the JWT claim (BUG-069, ADR-102).

// POST /communities/:communityId/splits — admin creates proposal + seeds member assignments
router.post('/:communityId/splits', async (req: any, res: Response) => {
  const { communityId } = req.params;
  const userId = req.user?.userId;

  if (!(await isLiveAdmin(communityId, userId))) {
    return res.status(403).json({ success: false, message: 'Admin only' });
  }

  const { group_a_name, group_b_name, rationale } = req.body;
  if (!group_a_name || !group_b_name) {
    return res.status(400).json({ success: false, message: 'group_a_name and group_b_name are required' });
  }

  try {
    const { groupA, groupB } = await clusterCommunityMembers(communityId, pool);
    const assignments = [
      ...groupA.map((uid) => ({ userId: uid, assignedTo: 'group_a', clusterSuggestion: 'group_a' })),
      ...groupB.map((uid) => ({ userId: uid, assignedTo: 'group_b', clusterSuggestion: 'group_b' })),
    ];
    const proposal = await insertProposal({
      communityId,
      proposedBy: userId,
      splitType: 'admin_initiated',
      rationale: rationale ?? '',
      groupAName: group_a_name,
      groupBName: group_b_name,
      assignments,
    });

    res.status(201).json({ success: true, data: { proposal, assignments } });
  } catch (err: any) {
    if (err.code === '23505') {
      return res.status(409).json({ success: false, message: 'An active split proposal already exists for this community' });
    }
    console.error('[splits] createSplitProposal error:', err);
    res.status(500).json({ success: false, message: 'Failed to create split proposal' });
  }
});

// GET /communities/:communityId/splits/:splitId — get proposal detail + assignments + vote tally
router.get('/:communityId/splits/:splitId', async (req: any, res: Response) => {
  const { communityId, splitId } = req.params;
  const userId = req.user?.userId;

  if ((await getLiveRole(communityId, userId)) === null) {
    return res.status(403).json({ success: false, message: 'Must be an active member' });
  }

  try {
    const [proposal, assignments, votes] = await Promise.all([
      getProposal(splitId),
      getAssignments(splitId),
      getVotes(splitId),
    ]);

    if (!proposal || proposal.community_id !== communityId) {
      return res.status(404).json({ success: false, message: 'Split proposal not found' });
    }

    const totalMembers = assignments.length;
    const tally = tallyOf(votes, totalMembers);
    const myVote = votes.find((v: any) => v.user_id === userId)?.vote ?? null;

    res.json({
      success: true,
      data: {
        proposal,
        assignments,
        my_vote: myVote,
        vote_tally: {
          total_members: totalMembers,
          voted_count: tally.votedCount,
          quorum_pct: proposal.quorum_pct,
          approval_pct: proposal.approval_pct,
          weighted_yes: tally.weightedYes,
          weighted_total: tally.weightedTotal,
          approval_ratio: Math.round(tally.approvalPct),
          quorum_ratio: Math.round(tally.quorumPct),
        },
      },
    });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to fetch split proposal' });
  }
});

// PUT /communities/:communityId/splits/:splitId/assignments — admin bulk-update
router.put('/:communityId/splits/:splitId/assignments', async (req: any, res: Response) => {
  const { communityId, splitId } = req.params;

  if (!(await isLiveAdmin(communityId, req.user?.userId))) {
    return res.status(403).json({ success: false, message: 'Admin only' });
  }

  const changes: Array<{ userId: string; assignedTo: string }> = req.body;
  if (!Array.isArray(changes)) {
    return res.status(400).json({ success: false, message: 'Body must be an array of {userId, assignedTo}' });
  }

  try {
    // The gate checked :communityId, so the split must belong to it (as start-vote checks).
    const proposal = await getProposal(splitId);
    if (!proposal || proposal.community_id !== communityId) {
      return res.status(404).json({ success: false, message: 'Proposal not found' });
    }
    if (!(await updateAssignments(splitId, changes))) {
      return res.status(422).json({ success: false, message: 'Members can be moved only before the vote opens' });
    }
    const updated = await getAssignments(splitId);
    res.json({ success: true, data: updated });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to update assignments' });
  }
});

// POST /communities/:communityId/splits/:splitId/start-vote — transition discussion → voting
router.post('/:communityId/splits/:splitId/start-vote', async (req: any, res: Response) => {
  const { communityId, splitId } = req.params;

  if (!(await isLiveAdmin(communityId, req.user?.userId))) {
    return res.status(403).json({ success: false, message: 'Admin only' });
  }

  try {
    const proposal = await getProposal(splitId);
    if (!proposal || proposal.community_id !== communityId) {
      return res.status(404).json({ success: false, message: 'Proposal not found' });
    }

    // Voting window: 7 days
    const votingEndsAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const updated = await openVote(splitId, votingEndsAt);
    if (!updated) {
      return res.status(422).json({ success: false, message: 'Proposal must be in discussion status' });
    }

    // Notify all community members that the vote has opened
    publishEvent('split_vote_started', {
      community_id: communityId,
      proposal_id: splitId,
      group_a_name: proposal.group_a_name,
      group_b_name: proposal.group_b_name,
      voting_ends_at: votingEndsAt,
    }).catch((err: any) => console.error('[splits] split_vote_started publish failed:', err));

    res.json({ success: true, data: updated });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to start vote' });
  }
});

// POST /communities/:communityId/splits/:splitId/vote — member casts vote
router.post('/:communityId/splits/:splitId/vote', async (req: any, res: Response) => {
  const { communityId, splitId } = req.params;
  const userId = req.user?.userId;

  if ((await getLiveRole(communityId, userId)) === null) {
    return res.status(403).json({ success: false, message: 'Must be an active member' });
  }

  const { vote } = req.body;
  if (!['yes', 'no', 'abstain'].includes(vote)) {
    return res.status(400).json({ success: false, message: 'vote must be yes, no, or abstain' });
  }

  try {
    const proposal = await getProposal(splitId);
    if (!proposal || proposal.community_id !== communityId) {
      return res.status(404).json({ success: false, message: 'Proposal not found' });
    }

    // Prestige weight = community-scoped trust score
    const trustRes = await pool.query(
      `SELECT COALESCE(SUM(raw_weight), 0) AS trust_score
       FROM social_graph.trust_edges
       WHERE community_id = $1 AND (user_id_a = $2 OR user_id_b = $2)`,
      [communityId, userId]
    );
    const prestigeWeight = Math.max(1.0, parseFloat(trustRes.rows[0]?.trust_score) || 1.0);

    if (!(await castVote(splitId, userId, vote, prestigeWeight))) {
      return res.status(422).json({ success: false, message: 'Voting is not open for this proposal' });
    }

    res.json({ success: true, data: { vote, prestige_weight: prestigeWeight } });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to cast vote' });
  }
});

// POST /communities/:communityId/splits/:splitId/execute — admin executes approved split
router.post('/:communityId/splits/:splitId/execute', async (req: any, res: Response) => {
  const { communityId, splitId } = req.params;
  const userId = req.user?.userId;

  if (!(await isLiveAdmin(communityId, userId))) {
    return res.status(403).json({ success: false, message: 'Admin only' });
  }

  try {
    const proposal = await getProposal(splitId);
    if (!proposal || proposal.community_id !== communityId) {
      return res.status(404).json({ success: false, message: 'Proposal not found' });
    }
    const { childAId, childBId } = await executeSplit(splitId, userId, pool);
    res.json({ success: true, data: { child_community_a_id: childAId, child_community_b_id: childBId } });
  } catch (err: any) {
    if (err.message === 'Admin only') return res.status(403).json({ success: false, message: err.message });
    if (err.message === 'Proposal must be in approved status') {
      return res.status(422).json({ success: false, message: err.message });
    }
    res.status(500).json({ success: false, message: 'Failed to execute split' });
  }
});

// Also expose the active proposal for a community (used by GET /communities/:id)
export async function getActiveSplitProposalForCommunity(communityId: string) {
  return getActiveSplitProposal(communityId);
}

export default router;
