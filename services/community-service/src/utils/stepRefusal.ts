import type { Response } from 'express';
import type { Refused } from '../database/voting';

/** Answer a proposal step that was refused under its lock (Sprint 163). `wrongPhase` says which phase the step needs. */
export function refuse(res: Response, refused: Refused, wrongPhase: string) {
  switch (refused.reason) {
    case 'missing':
      return res.status(404).json({ success: false, error: 'PROPOSAL_NOT_FOUND', message: 'Proposal not found' });
    case 'forbidden':
      return res.status(403).json({
        success: false, error: 'ROLE_REQUIRED', message: 'You no longer have the role this step needs',
      });
    case 'closed':
      return res.status(422).json({
        success: false, error: 'VOTING_CLOSED', message: 'Voting closed on its closing date, and the proposal was rejected',
      });
    default:
      return res.status(422).json({ success: false, error: 'WRONG_PHASE', message: wrongPhase });
  }
}
