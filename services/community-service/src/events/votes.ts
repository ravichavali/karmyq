import { publishEvent } from './publisher';

/**
 * What members are told about a split or merge vote (Sprint 163): that it opened, and that it closed on its date
 * without passing. Call these after the commit. The names stay literal, for the event routing gate (ADR-101).
 */
const splitVote = (proposal: any) => ({
  community_id: proposal.community_id,
  proposal_id: proposal.id,
  group_a_name: proposal.group_a_name,
  group_b_name: proposal.group_b_name,
  voting_ends_at: proposal.voting_ends_at,
});
const fusionVote = (proposal: any) => ({
  proposal_id: proposal.id,
  community_a_id: proposal.community_a_id,
  community_b_id: proposal.community_b_id,
  merged_community_name: proposal.merged_community_name,
  voting_ends_at: proposal.voting_ends_at,
});

const underway = new Set<Promise<unknown>>();
/** Nobody waits for a publish but a shutdown, which would otherwise cut it off after its vote was already closed. */
const send = (what: string, publishing: Promise<unknown>): void => {
  const done = publishing
    .catch((err) => console.error(`[votes] ${what} publish failed:`, err))
    .finally(() => { underway.delete(done); });
  underway.add(done);
};
/** Resolves once every publish begun so far has been handed over or has failed. */
export const announcementsSent = async (): Promise<void> => { await Promise.all(underway); };

export function announceVoteStarted(kind: 'split' | 'fusion', proposal: any): void {
  if (kind === 'split') send('split_vote_started', publishEvent('split_vote_started', splitVote(proposal)));
  else send('fusion_vote_started', publishEvent('fusion_vote_started', fusionVote(proposal)));
}

export function announceVoteClosed(kind: 'split' | 'fusion', proposal: any): void {
  if (kind === 'split') send('split_vote_closed', publishEvent('split_vote_closed', splitVote(proposal)));
  else send('fusion_vote_closed', publishEvent('fusion_vote_closed', fusionVote(proposal)));
}
