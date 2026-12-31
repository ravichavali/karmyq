import { useState, useCallback } from 'react'
import { communityService } from '@/lib/api'
import type { Community } from '@/hooks/useCommunityData'
import {
  CurrentProposalLink, LoadFailure, ProposalUnavailable, StepFailure, VoteClosed, VoteDeadline, isUnavailable,
} from '@/components/community/ProposalNotices'
import FusionProposalModal from '@/components/FusionProposalModal'
import { useLatestRead } from '@/hooks/useLatestRead'
import { useProposalPhase } from '@/hooks/useProposalPhase'
import { useVoteClock, votingTimeOf, type VotingTime } from '@/hooks/useVoteClock'
import { useExclusiveWrite } from '@/lib/exclusiveWrites'

interface Props {
  community: Community
  currentUserId: string
  isAdmin: boolean
  /** Read the community again. `unasked` keeps what is shown when the server can't be reached. */
  onRefresh: (how?: { unasked?: boolean }) => void
  /** The proposal a notice links to. Without it, the one the community has now, or the last that voting closed on. */
  proposalId?: string
  /** Show another proposal: with no id, the community's own. */
  onProposalChange?: (proposalId?: string) => void
}

interface VoteTally {
  total_members: number
  voted_count: number
  quorum_pct: number
  approval_pct: number
  weighted_yes: number
  weighted_total: number
  approval_ratio: number
  quorum_ratio: number
}

interface ProposalDetail {
  proposal: {
    id: string
    status: string
    community_a_id: string
    community_b_id: string
    merged_community_name: string
    rationale: string
    voting_ends_at: string | null
    quorum_pct: number
    approval_pct: number
    merged_community_id: string | null
  }
  vote_tally_a: VoteTally
  vote_tally_b: VoteTally
  my_vote: string | null
  /** Read from the server's clock when the detail arrived; null when no vote is open. */
  voting: VotingTime | null
  my_community: 'a' | 'b'
}

function TallyBar({ tally, label }: { tally: VoteTally; label: string }) {
  return (
    <div className="bg-gray-50 rounded-lg p-4 space-y-2">
      <div className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">{label}</div>
      <div className="flex justify-between text-sm">
        <span className="text-gray-600">Quorum ({tally.quorum_pct}% needed)</span>
        <span className="font-medium">{tally.quorum_ratio}%</span>
      </div>
      <div className="w-full bg-gray-200 rounded-full h-1.5">
        <div
          className="bg-blue-500 h-1.5 rounded-full"
          style={{ width: `${Math.min(tally.quorum_ratio, 100)}%` }}
        />
      </div>
      <div className="flex justify-between text-sm mt-2">
        <span className="text-gray-600">Approval ({tally.approval_pct}% needed)</span>
        <span className="font-medium">{tally.approval_ratio}%</span>
      </div>
      <div className="w-full bg-gray-200 rounded-full h-1.5">
        <div
          className="bg-green-500 h-1.5 rounded-full"
          style={{ width: `${Math.min(tally.approval_ratio, 100)}%` }}
        />
      </div>
    </div>
  )
}

/**
 * Like FissionTab: everything below belongs to one proposal of one community, seen by one account, and the key starts it
 * afresh when any of them changes, so an answer still on its way to the old one has nowhere to land.
 */
export default function FusionTab(props: Props) {
  const { community, currentUserId, proposalId } = props
  return <FusionPanel key={JSON.stringify([community.id, currentUserId, proposalId ?? ownProposal(community)?.id])} {...props} />
}

/** The community's active fusion, or the last one that voting closed on. */
const ownProposal = (community: Community) => community.active_fusion_proposal ?? community.recent_fusion_proposal ?? undefined

function FusionPanel({ community, currentUserId, isAdmin, onRefresh, proposalId: linkedId, onProposalChange }: Props) {
  const [showModal, setShowModal] = useState(false)
  // A step that failed: said beside the buttons, which stay, so it can be tried again.
  const [actionError, setActionError] = useState('')
  // One lock for the community's fusion: a proposal, an answer to it, opening the vote, voting and the merge itself.
  const { busy, finished, run } = useExclusiveWrite('fusion', currentUserId, community.id)

  const active = community.active_fusion_proposal
  const own = ownProposal(community)
  // A notice can name an older proposal than the community's own, whose summary then says nothing about it.
  const proposalId = linkedId ?? own?.id
  const status = own?.id === proposalId ? own?.status : undefined

  // Read again after every step, whichever panel took it and whether or not it worked: a refused one means that the
  // proposal has moved on. Until that answer is in, every step waits.
  const {
    value: proposalDetail, fresh, failed: loadFailed, failure, reload: fetchDetail, amend: amendDetail,
  } = useLatestRead<ProposalDetail | null>(
    useCallback(
      async () => {
        if (!proposalId) return null
        const { data } = await communityService.getFusionProposal(community.id, proposalId)
        return { ...data, voting: votingTimeOf(data.voting_seconds_left) }
      },
      [community.id, proposalId],
    ),
    `${status} ${finished}`,
  )
  const secondsLeft = useVoteClock(proposalDetail?.voting ?? null, fetchDetail) // at the closing time, read how it ended
  const waiting = busy || !fresh || secondsLeft === 0

  /** Send one step of this proposal. What follows a success is for this panel only; a failure keeps its buttons. */
  const step = async (write: () => Promise<unknown>, failed: string, done: () => unknown = () => onRefresh()) => {
    setActionError('')
    await run({ write, done, failed: (err) => setActionError(err.response?.data?.message || failed) })
  }
  const handleAccept = () => step(() => communityService.acceptFusionProposal(community.id, proposalId!), 'Failed to accept proposal')
  const handleReject = () => step(() => communityService.rejectFusionProposal(community.id, proposalId!), 'Failed to reject proposal')
  const handleStartVote = () => step(() => communityService.startFusionVote(community.id, proposalId!), 'Failed to start vote')
  const handleVote = (vote: 'yes' | 'no' | 'abstain') => step(
    () => communityService.castFusionVote(community.id, proposalId!, vote), 'Failed to cast vote',
    () => {
      amendDetail((detail) => detail && { ...detail, my_vote: vote })
      return onRefresh()
    },
  )
  // The community names no proposal once it has merged, so the URL keeps this one, with its link to the new community.
  const handleExecute = () => step(
    () => communityService.executeFusion(community.id, proposalId!), 'Failed to execute fusion',
    () => {
      onProposalChange?.(proposalId)
      return onRefresh()
    },
  )

  // What this panel has read itself can be ahead of the community the page loaded.
  const phase = useProposalPhase(status, proposalDetail?.proposal.status, onRefresh)
  const merged = phase === 'executed' ? proposalDetail?.proposal : undefined

  if (merged || (community.status === 'merged' && !linkedId)) {
    return (
      <div className="space-y-4">
        <div className="bg-green-50 border border-green-200 rounded-xl p-6 text-center">
          <div className="text-4xl mb-3">✓</div>
          <h3 className="text-xl font-semibold text-green-800 mb-1">Fusion Complete</h3>
          <p className="text-green-700 text-sm mb-4">
            {merged
              ? <>The communities have merged into <strong>{merged.merged_community_name}</strong>.</>
              : 'This community has merged into a new one. Its history remains here.'}
          </p>
          {merged?.merged_community_id && (
            <a
              href={`/communities/${merged.merged_community_id}`}
              className="inline-block px-4 py-2 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-700"
            >
              View Merged Community →
            </a>
          )}
        </div>
      </div>
    )
  }

  // A new fusion can be proposed once no other is active, whatever ended the last one.
  const activeElsewhere = Boolean(active && active.id !== proposalId)
  const offerNew = isAdmin && !activeElsewhere && community.status !== 'merged' && (
    <>
      <div className="text-center py-8">
        <h3 className="text-lg font-semibold mb-2">Propose a Community Fusion</h3>
        <p className="text-sm text-gray-500 mb-6 max-w-md mx-auto">
          When two communities share values and trust, merging into one can strengthen mutual aid capacity. Both communities vote independently — both must approve.
        </p>
        <button
          onClick={() => setShowModal(true)}
          className="px-6 py-2.5 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700"
        >
          Propose Fusion
        </button>
      </div>
      {showModal && (
        <FusionProposalModal
          busy={busy}
          onSubmit={(proposal) => run({
            write: () => communityService.createFusionProposal(community.id, proposal),
            done: () => {
              setShowModal(false)
              onProposalChange?.()
              return onRefresh()
            },
          })}
          onCancel={() => setShowModal(false)}
        />
      )}
    </>
  )
  const showCurrent = activeElsewhere && <CurrentProposalLink onOpen={() => onProposalChange?.()} />

  if (!proposalId) {
    return offerNew || (
      <div className="text-center py-12 text-gray-500 text-sm">
        No fusion proposal is currently active for this community.
      </div>
    )
  }

  if (loadFailed && isUnavailable(failure)) {
    return <div className="space-y-4"><ProposalUnavailable />{showCurrent}</div>
  }

  // The first load only: a refresh keeps what is on screen.
  if (!proposalDetail) {
    if (loadFailed) return <LoadFailure message="Failed to load proposal details." onRetry={fetchDetail} />
    return <div className="py-8 text-center text-gray-400 text-sm">Loading proposal…</div>
  }

  const { proposal: detail, my_community: myCommunity, my_vote: myVote } = proposalDetail
  const isPartyB = community.id === detail.community_b_id
  const failures = (
    <>
      {loadFailed && <LoadFailure message="This page could not be refreshed, so it may be out of date." onRetry={fetchDetail} />}
      <StepFailure message={actionError} />
    </>
  )

  // Pending acceptance — waiting for Admin B
  if (phase === 'pending_acceptance') {
    // Admin B sees accept/reject
    if (isPartyB && isAdmin) {
      return (
        <div className="space-y-4">
          <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
            <h3 className="font-semibold text-amber-800 mb-1">Fusion Proposal Received</h3>
            <p className="text-sm text-amber-700">
              Another community admin has proposed merging into <strong>{detail.merged_community_name}</strong>.
            </p>
            {detail.rationale && (
              <p className="text-sm text-amber-600 italic mt-2">"{detail.rationale}"</p>
            )}
          </div>
          {failures}
          <div className="flex gap-3">
            <button
              onClick={handleAccept}
              disabled={waiting}
              className="flex-1 py-2 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-700 disabled:opacity-50"
            >
              {busy ? '…' : 'Accept Proposal'}
            </button>
            <button
              onClick={handleReject}
              disabled={waiting}
              className="flex-1 py-2 bg-red-500 text-white rounded-lg text-sm font-medium hover:bg-red-600 disabled:opacity-50"
            >
              {busy ? '…' : 'Reject Proposal'}
            </button>
          </div>
        </div>
      )
    }
    // Admin A (or member) sees waiting state
    return (
      <div className="space-y-4">
        {failures}
        <div className="bg-gray-50 border border-gray-200 rounded-lg p-4 text-sm text-gray-600 text-center">
          <p>Fusion proposal sent. Waiting for the target community's admin to accept or reject.</p>
          <p className="mt-1 text-gray-400">Proposed merger name: <strong className="text-gray-600">{detail.merged_community_name}</strong></p>
        </div>
      </div>
    )
  }

  // Discussion phase
  if (phase === 'discussion') {
    return (
      <div className="space-y-4">
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
          <h3 className="font-semibold text-blue-800 mb-1">Proposal Accepted — Discussion Phase</h3>
          <p className="text-sm text-blue-700">
            Both communities are considering merging into <strong>{detail.merged_community_name}</strong>.
          </p>
          {detail.rationale && (
            <p className="text-sm text-blue-600 italic mt-2">"{detail.rationale}"</p>
          )}
        </div>
        {failures}
        {isAdmin && (
          <div className="flex justify-end">
            <button
              onClick={handleStartVote}
              disabled={waiting}
              className="px-6 py-2.5 bg-blue-600 text-white rounded-lg text-sm font-semibold hover:bg-blue-700 disabled:opacity-50"
            >
              {busy ? 'Opening Vote…' : 'Start Community Vote'}
            </button>
          </div>
        )}
      </div>
    )
  }

  // Voting phase
  if (phase === 'voting') {
    const myTally = myCommunity === 'a' ? proposalDetail.vote_tally_a : proposalDetail.vote_tally_b
    const otherTally = myCommunity === 'a' ? proposalDetail.vote_tally_b : proposalDetail.vote_tally_a

    return (
      <div className="space-y-5">
        <div>
          <h3 className="text-base font-semibold mb-1">Community Vote — Proposed Fusion</h3>
          <p className="text-sm text-gray-500">
            Merging into <strong>{detail.merged_community_name}</strong>. Both communities must reach quorum and approval.
          </p>
        </div>

        <TallyBar tally={myTally} label="Your Community" />
        <TallyBar tally={otherTally} label="Partner Community" />

        {failures}

        {!myVote ? (
          <div className="flex gap-3">
            <button onClick={() => handleVote('yes')} disabled={waiting}
              className="flex-1 py-2 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-700 disabled:opacity-50">
              {busy ? '…' : 'Yes — Merge'}
            </button>
            <button onClick={() => handleVote('no')} disabled={waiting}
              className="flex-1 py-2 bg-red-500 text-white rounded-lg text-sm font-medium hover:bg-red-600 disabled:opacity-50">
              {busy ? '…' : 'No — Stay Separate'}
            </button>
            <button onClick={() => handleVote('abstain')} disabled={waiting}
              className="flex-1 py-2 border border-gray-300 text-gray-600 rounded-lg text-sm font-medium hover:bg-gray-50 disabled:opacity-50">
              {busy ? '…' : 'Abstain'}
            </button>
          </div>
        ) : (
          <div className="text-sm text-gray-500 text-center">
            You voted <strong>{myVote}</strong>. Thank you.
          </div>
        )}

        <VoteDeadline endsAt={detail.voting_ends_at} secondsLeft={secondsLeft} onRetry={fetchDetail} />
      </div>
    )
  }

  // Approved — admin can execute
  if (phase === 'approved') {
    return (
      <div className="space-y-4">
        <div className="bg-green-50 border border-green-200 rounded-lg p-4">
          <div className="font-semibold text-green-800 mb-1">Both Communities Approved ✓</div>
          <p className="text-sm text-green-700">
            Ready to merge into <strong>{detail.merged_community_name}</strong>.
            {isAdmin && ' Execute the merger when you are ready.'}
          </p>
        </div>
        {failures}
        {isAdmin && (
          <div className="flex justify-end">
            <button
              onClick={handleExecute}
              disabled={waiting}
              className="px-6 py-2.5 bg-blue-600 text-white rounded-lg text-sm font-semibold hover:bg-blue-700 disabled:opacity-50"
            >
              {busy ? 'Executing Fusion…' : 'Execute Fusion'}
            </button>
          </div>
        )}
      </div>
    )
  }

  // Rejected
  if (phase === 'rejected') {
    return (
      <div className="space-y-4">
        {failures}
        {detail.voting_ends_at
          ? <VoteClosed what={`The merge into ${detail.merged_community_name}`} endsAt={detail.voting_ends_at} />
          : <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-sm text-red-700">The fusion proposal was rejected.</div>}
        {showCurrent}
        {offerNew}
      </div>
    )
  }

  return null
}
