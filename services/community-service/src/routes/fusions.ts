import { Router, Response } from 'express';
import pool from '../database/db';
import { getLiveRole, isLiveAdmin } from '../utils/liveRole';
import { announceVoteStarted } from '../events/votes';
import { shapePartyRow } from '../utils/partyDisclosure';
import { executeFusion } from '../services/fusionService';
import {
  insertFusionProposal,
  getFusionProposal,
  acceptFusion,
  declineFusion,
  openFusionVote,
  castFusionVote,
  getFusionVotesForCommunity,
  getFusionMemberCount,
} from '../database/fusionsDb';
import { closeBeforeReading, readProposal, tallyForReading } from '../database/voting';
import { refuse } from '../utils/stepRefusal';

const router = Router();

// Roles come from communities.members via ../utils/liveRole, never the JWT claim (BUG-069, ADR-102).
// Every proposal a route returns goes through shapePartyRow: who proposed and accepted it reaches only an
// admin of either party (Sprint 153, D7).

// The role checks here answer an outsider before anything is locked. Each step checks the role, the phase and the closing
// date again under its locks (`inFusionPhase`), and that check decides.

// POST /:communityId/fusions — Admin A creates proposal
router.post('/:communityId/fusions', async (req: any, res: Response) => {
  const { communityId } = req.params;
  const userId = req.user?.userId;

  if (!(await isLiveAdmin(communityId, userId))) return res.status(403).json({ success: false, message: 'Admin only' });

  const { target_community_id, merged_community_name, rationale } = req.body;
  if (!target_community_id || !merged_community_name) {
    return res.status(400).json({ success: false, message: 'target_community_id and merged_community_name are required' });
  }

  try {
    const outcome = await insertFusionProposal({
      communityAId: communityId,
      communityBId: target_community_id,
      proposedBy: userId,
      mergedCommunityName: merged_community_name,
      rationale,
    });
    if ('refused' in outcome) {
      return outcome.refused === 'forbidden'
        ? res.status(403).json({ success: false, message: 'Admin only' })
        : res.status(409).json({ success: false, message: 'An active fusion proposal already exists for one of these communities' });
    }
    res.status(201).json({ success: true, data: { proposal: await shapePartyRow('fusion_proposal', outcome.created, userId) } });
  } catch (err) {
    console.error('[fusions] create error:', err);
    res.status(500).json({ success: false, message: 'Failed to create fusion proposal' });
  }
});

// POST /:communityId/fusions/:fusionId/accept — Admin B accepts
router.post('/:communityId/fusions/:fusionId/accept', async (req: any, res: Response) => {
  const { fusionId } = req.params;
  const userId = req.user?.userId;

  const proposal = await getFusionProposal(fusionId);
  if (!proposal) return res.status(404).json({ success: false, message: 'Proposal not found' });
  if (!(await isLiveAdmin(proposal.community_b_id, userId))) return res.status(403).json({ success: false, message: 'Admin of target community only' });

  try {
    const accepted = await acceptFusion(fusionId, userId);
    if (accepted.ok === false) return refuse(res, accepted, 'Proposal must be in pending_acceptance status');
    res.json({ success: true, data: await shapePartyRow('fusion_proposal', accepted.value, userId) });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to accept proposal' });
  }
});

// POST /:communityId/fusions/:fusionId/reject — Admin B rejects
router.post('/:communityId/fusions/:fusionId/reject', async (req: any, res: Response) => {
  const { fusionId } = req.params;

  const proposal = await getFusionProposal(fusionId);
  if (!proposal) return res.status(404).json({ success: false, message: 'Proposal not found' });
  if (!(await isLiveAdmin(proposal.community_b_id, req.user?.userId))) return res.status(403).json({ success: false, message: 'Admin of target community only' });

  try {
    const declined = await declineFusion(fusionId, req.user?.userId);
    if (declined.ok === false) return refuse(res, declined, 'Proposal must be in pending_acceptance status');
    res.json({ success: true, data: await shapePartyRow('fusion_proposal', declined.value, req.user?.userId) });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to reject proposal' });
  }
});

// GET /:communityId/fusions/:fusionId — proposal detail + both tallies. A vote past its date is closed first;
// `voting_seconds_left` is 0 if that failed, and the page then offers no vote.
router.get('/:communityId/fusions/:fusionId', async (req: any, res: Response) => {
  const { communityId, fusionId } = req.params;
  const userId = req.user?.userId;

  const found = await getFusionProposal(fusionId);
  if (!found) return res.status(404).json({ success: false, message: 'Proposal not found' });

  const isPartyA = communityId === found.community_a_id;
  const isPartyB = communityId === found.community_b_id;
  if (!isPartyA && !isPartyB) return res.status(403).json({ success: false, message: 'Not a party to this proposal' });

  if ((await getLiveRole(communityId, userId)) === null) return res.status(403).json({ success: false, message: 'Must be an active member' });

  try {
    await closeBeforeReading('fusion', { id: fusionId });
    const { proposal, secondsLeft } = (await readProposal('fusion', fusionId))!;
    const [votesA, votesB, membersA, membersB, shaped] = await Promise.all([
      getFusionVotesForCommunity(fusionId, proposal.community_a_id),
      getFusionVotesForCommunity(fusionId, proposal.community_b_id),
      getFusionMemberCount(proposal.community_a_id),
      getFusionMemberCount(proposal.community_b_id),
      shapePartyRow('fusion_proposal', proposal, userId),
    ]);

    const myVote = (isPartyA ? votesA : votesB).find((v: any) => v.user_id === userId)?.vote ?? null;

    res.json({
      success: true,
      data: {
        proposal: shaped,
        voting_seconds_left: secondsLeft,
        vote_tally_a: tallyForReading(votesA, membersA, proposal),
        vote_tally_b: tallyForReading(votesB, membersB, proposal),
        my_vote: myVote,
        my_community: isPartyA ? 'a' : 'b',
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to fetch fusion proposal' });
  }
});

// POST /:communityId/fusions/:fusionId/start-vote — either admin starts voting
router.post('/:communityId/fusions/:fusionId/start-vote', async (req: any, res: Response) => {
  const { fusionId } = req.params;

  const proposal = await getFusionProposal(fusionId);
  if (!proposal) return res.status(404).json({ success: false, message: 'Proposal not found' });
  if (!(await isLiveAdmin(proposal.community_a_id, req.user?.userId)) && !(await isLiveAdmin(proposal.community_b_id, req.user?.userId))) {
    return res.status(403).json({ success: false, message: 'Admin of either community required' });
  }

  try {
    const opened = await openFusionVote(fusionId, req.user?.userId);
    if (opened.ok === false) return refuse(res, opened, 'Proposal must be in discussion status');
    announceVoteStarted('fusion', opened.value);
    res.json({ success: true, data: await shapePartyRow('fusion_proposal', opened.value, req.user?.userId) });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to start vote' });
  }
});

// POST /:communityId/fusions/:fusionId/vote — member casts vote
router.post('/:communityId/fusions/:fusionId/vote', async (req: any, res: Response) => {
  const { communityId, fusionId } = req.params;
  const userId = req.user?.userId;

  const proposal = await getFusionProposal(fusionId);
  if (!proposal) return res.status(404).json({ success: false, message: 'Proposal not found' });

  const isPartyA = communityId === proposal.community_a_id;
  const isPartyB = communityId === proposal.community_b_id;
  if (!isPartyA && !isPartyB) return res.status(403).json({ success: false, message: 'Not a party to this proposal' });
  if ((await getLiveRole(communityId, userId)) === null) return res.status(403).json({ success: false, message: 'Must be an active member' });

  const { vote } = req.body;
  if (!['yes', 'no', 'abstain'].includes(vote)) return res.status(400).json({ success: false, message: 'vote must be yes, no, or abstain' });

  try {
    const cast = await castFusionVote(fusionId, communityId, userId, vote);
    if (cast.ok === false) return refuse(res, cast, 'Voting is not open');

    res.json({ success: true, data: { vote, prestige_weight: cast.value } });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to cast vote' });
  }
});

// POST /:communityId/fusions/:fusionId/execute — execute approved fusion
router.post('/:communityId/fusions/:fusionId/execute', async (req: any, res: Response) => {
  const { fusionId } = req.params;
  const userId = req.user?.userId;

  const proposal = await getFusionProposal(fusionId);
  if (!proposal) return res.status(404).json({ success: false, message: 'Proposal not found' });
  if (!(await isLiveAdmin(proposal.community_a_id, userId)) && !(await isLiveAdmin(proposal.community_b_id, userId))) {
    return res.status(403).json({ success: false, message: 'Admin of either community required' });
  }

  try {
    const { mergedId } = await executeFusion(fusionId, userId, pool);
    res.json({ success: true, data: { merged_community_id: mergedId } });
  } catch (err: any) {
    if (err.message === 'Admin of either community required') return res.status(403).json({ success: false, message: err.message });
    if (err.message === 'Proposal must be in approved status') {
      return res.status(422).json({ success: false, message: err.message });
    }
    if (err.message === 'Admin of either community required') {
      return res.status(403).json({ success: false, message: err.message });
    }
    res.status(500).json({ success: false, message: 'Failed to execute fusion' });
  }
});

export default router;
