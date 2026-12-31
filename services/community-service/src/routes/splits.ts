import { Router, Response } from 'express';
import pool from '../database/db';
import { getLiveRole, isLiveAdmin } from '../utils/liveRole';
import {
  getProposal,
  getAssignments,
  getVotes,
  insertProposal,
  updateAssignments,
  openVote,
  castVote,
} from '../database/splitsDb';
import { closeBeforeReading, readProposal, tallyForReading } from '../database/voting';
import { refuse } from '../utils/stepRefusal';
import { clusterCommunityMembers, executeSplit } from '../services/fissionService';
import { announceVoteStarted } from '../events/votes';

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
    if (!proposal) return res.status(403).json({ success: false, message: 'Admin only' });

    res.status(201).json({ success: true, data: { proposal, assignments } });
  } catch (err: any) {
    if (err.code === '23505') {
      return res.status(409).json({ success: false, message: 'An active split proposal already exists for this community' });
    }
    console.error('[splits] createSplitProposal error:', err);
    res.status(500).json({ success: false, message: 'Failed to create split proposal' });
  }
});

// GET /communities/:communityId/splits/:splitId — get proposal detail + assignments + vote tally. A vote past its date is
// closed first; `voting_seconds_left` is 0 if that failed, and the page then offers no vote.
router.get('/:communityId/splits/:splitId', async (req: any, res: Response) => {
  const { communityId, splitId } = req.params;
  const userId = req.user?.userId;

  if ((await getLiveRole(communityId, userId)) === null) {
    return res.status(403).json({ success: false, message: 'Must be an active member' });
  }

  try {
    await closeBeforeReading('split', { id: splitId });
    const [found, assignments, votes] = await Promise.all([
      readProposal('split', splitId),
      getAssignments(splitId),
      getVotes(splitId),
    ]);

    if (!found || found.proposal.community_id !== communityId) {
      return res.status(404).json({ success: false, message: 'Split proposal not found' });
    }
    const { proposal, secondsLeft } = found;

    res.json({
      success: true,
      data: {
        proposal,
        assignments,
        my_vote: votes.find((v: any) => v.user_id === userId)?.vote ?? null,
        voting_seconds_left: secondsLeft,
        vote_tally: tallyForReading(votes, assignments.length, proposal),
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
    const moved = await updateAssignments(splitId, req.user?.userId, changes);
    if (moved.ok === false) return refuse(res, moved, 'Members can be moved only before the vote opens');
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

    const opened = await openVote(splitId, req.user?.userId);
    if (opened.ok === false) return refuse(res, opened, 'Proposal must be in discussion status');

    // Notify all community members that the vote has opened
    announceVoteStarted('split', opened.value);

    res.json({ success: true, data: opened.value });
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

    const cast = await castVote(splitId, userId, vote);
    if (cast.ok === false) return refuse(res, cast, 'Voting is not open for this proposal');

    res.json({ success: true, data: { vote, prestige_weight: cast.value } });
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

export default router;
