import { useState, useCallback, useMemo } from 'react'
import { communityService, socialGraphService } from '@/lib/api'
import type { Community } from '@/hooks/useCommunityData'
import {
  CurrentProposalLink, LoadFailure, ProposalUnavailable, StepFailure, VoteClosed, VoteDeadline, isUnavailable,
} from '@/components/community/ProposalNotices'
import BelongingGraph from '@/components/BelongingGraph'
import FissionProposalModal from '@/components/FissionProposalModal'
import FissionAssignmentView from '@/components/FissionAssignmentView'
import { buildSplitGraph } from '@/components/graphs/normalizeGraphData'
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

interface ProposalDetail {
  proposal: {
    id: string
    status: string
    group_a_name: string
    group_b_name: string
    rationale: string
    voting_ends_at: string | null
    quorum_pct: number
    approval_pct: number
  }
  assignments: Array<{
    user_id: string
    user_name: string
    assigned_to: string
    cluster_suggestion: string | null
    admin_overridden: boolean
  }>
  my_vote: string | null
  /** Read from the server's clock when the detail arrived; null when no vote is open. */
  voting: VotingTime | null
  vote_tally: {
    total_members: number
    voted_count: number
    quorum_pct: number
    approval_pct: number
    weighted_yes: number
    weighted_total: number
    approval_ratio: number
    quorum_ratio: number
  }
}

/** Group per person, for those who have one. Keyed by user id, like the graph and the assignments. */
const groupsOf = (assignments: ProposalDetail['assignments']): Record<string, 'group_a' | 'group_b'> => Object.fromEntries(
  assignments
    .filter((a) => a.assigned_to === 'group_a' || a.assigned_to === 'group_b')
    .map((a) => [a.user_id, a.assigned_to as 'group_a' | 'group_b']),
)

/**
 * Everything below belongs to one proposal of one community, seen by one account. The key starts it afresh when
 * any of them changes: the vote cast, the finished split, the detail and the graph all go together, and an answer
 * still on its way to the old one has nowhere to land.
 */
export default function FissionTab(props: Props) {
  const { community, currentUserId, proposalId } = props
  return <SplitPanel key={JSON.stringify([community.id, currentUserId, proposalId ?? ownProposal(community)?.id])} {...props} />
}

/** The community's active split, or the last one that voting closed on. */
const ownProposal = (community: Community) => community.active_split_proposal ?? community.recent_split_proposal ?? undefined

function SplitPanel({ community, currentUserId, isAdmin, onRefresh, proposalId: linkedId, onProposalChange }: Props) {
  const [showModal, setShowModal] = useState(false)
  // A move on the graph, a vote or a split that failed: said on the page, whose buttons stay, so it can be tried again.
  const [actionError, setActionError] = useState('')
  const [executed, setExecuted] = useState(false)
  const [tableExpanded, setTableExpanded] = useState(false)
  // One lock for the proposal: a move from the table or the graph, opening the vote, voting and the split itself.
  const { busy, finished, run } = useExclusiveWrite('split', currentUserId, community.id)

  const active = community.active_split_proposal
  const own = ownProposal(community)
  // A notice can name an older proposal than the community's own, whose summary then says nothing about it.
  const proposalId = linkedId ?? own?.id
  const proposal = own?.id === proposalId ? own : undefined
  const status = proposal?.status

  // Read again after every step on this split, whichever panel took it and whether or not it worked: a refused one
  // means that the proposal has moved on. Until that answer is in, every step waits: it would be taken on groups, a
  // vote or a phase from before the last one.
  const {
    value: proposalDetail, fresh, failed: loadFailed, failure, reload: fetchDetail, amend: amendDetail,
  } = useLatestRead<ProposalDetail | null>(
    useCallback(
      async () => {
        if (!proposalId) return null
        const { data } = await communityService.getSplitProposal(community.id, proposalId)
        return { ...data, voting: votingTimeOf(data.voting_seconds_left) }
      },
      [community.id, proposalId],
    ),
    `${status} ${finished}`,
  )
  const secondsLeft = useVoteClock(proposalDetail?.voting ?? null, fetchDetail) // at the closing time, read how it ended
  const waiting = busy || !fresh || secondsLeft === 0
  // What this panel has read itself can be ahead of the community the page loaded.
  const phase = useProposalPhase(status, proposalDetail?.proposal.status, onRefresh)

  const drawsGraph = Boolean(phase && ['discussion', 'voting', 'approved'].includes(phase))
  const { value: graph, failed: graphFailed, reload: fetchGraph } = useLatestRead<Parameters<typeof buildSplitGraph>[0] | null>(
    useCallback(
      async () => (drawsGraph ? ((await socialGraphService.getTrustGraph(community.id)) as any).data : null),
      [community.id, drawsGraph],
    ),
    `${status}`,
  )

  const splitGraph = useMemo(
    () => (graph && proposalDetail ? buildSplitGraph(graph, proposalDetail.assignments) : null),
    [graph, proposalDetail],
  )
  const groupMap = useMemo(() => groupsOf(proposalDetail?.assignments ?? []), [proposalDetail])

  /**
   * Save one person's move, from the table or the graph, and put it in the assignments both draw from. The panel can
   * close, or give way to another proposal's, before the answer: `run` then leaves the rest to the page.
   */
  const movePerson = async (userId: string, to: 'group_a' | 'group_b') => {
    if (!proposalId) return
    await run({
      write: () => communityService.updateSplitAssignments(community.id, proposalId, [{ userId, assignedTo: to }]),
      done: () => amendDetail((detail) => detail && {
        ...detail,
        assignments: detail.assignments.map((a) => (a.user_id === userId ? { ...a, assigned_to: to } : a)),
      }),
    })
  }

  const openVoting = async () => {
    if (!proposalId) return
    await run({ write: () => communityService.startSplitVote(community.id, proposalId), done: () => onRefresh() })
  }

  const handleVote = async (vote: 'yes' | 'no' | 'abstain') => {
    if (!proposalId) return
    setActionError('')
    await run({
      write: () => communityService.castSplitVote(community.id, proposalId, vote),
      done: () => {
        amendDetail((detail) => detail && { ...detail, my_vote: vote })
        return onRefresh()
      },
      failed: (err) => setActionError(err.response?.data?.message || 'Failed to cast vote'),
    })
  }

  const handleExecute = async () => {
    if (!proposalId) return
    setActionError('')
    await run({
      write: () => communityService.executeSplit(community.id, proposalId),
      done: () => {
        setExecuted(true)
        return onRefresh()
      },
      failed: (err) => setActionError(err.response?.data?.message || 'Failed to execute split'),
    })
  }

  // Executed state — show completion view. The page reloads after a split and the server then names no proposal, so
  // the community's own status keeps this on screen; without it an admin would be offered a second split.
  if (executed || phase === 'executed' || (community.status === 'split' && !linkedId)) {
    const names = executed || phase === 'executed' ? proposalDetail?.proposal ?? proposal : undefined
    return (
      <div className="space-y-4">
        <div className="bg-green-50 border border-green-200 rounded-xl p-6 text-center">
          <div className="text-4xl mb-3">✓</div>
          <h3 className="text-xl font-semibold text-green-800 mb-1">Split Complete</h3>
          <p className="text-green-700 text-sm">
            This community has split into{' '}
            {names ? <><strong>{names.group_a_name}</strong> and <strong>{names.group_b_name}</strong></> : 'two'}.
            Both communities are now active. This community's history and karma records remain here.
          </p>
        </div>
      </div>
    )
  }

  // A new split can be proposed once no other is active, whatever ended the last one.
  const activeElsewhere = Boolean(active && active.id !== proposalId)
  const offerNew = isAdmin && !activeElsewhere && community.status !== 'split' && (
    <>
      <div className="text-center py-8">
        <h3 className="text-lg font-semibold mb-2">Propose a Community Split</h3>
        <p className="text-sm text-gray-500 mb-6 max-w-md mx-auto">
          When a community grows beyond its optimal size, splitting into two smaller communities can help maintain trust and cohesion.
          The trust graph will automatically suggest initial groupings.
        </p>
        <button
          onClick={() => setShowModal(true)}
          className="px-6 py-2.5 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700"
        >
          Create Split Proposal
        </button>
      </div>
      {showModal && (
        <FissionProposalModal
          busy={busy}
          onSubmit={(names) => run({
            write: () => communityService.createSplitProposal(community.id, names),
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
        No split proposal is currently active for this community.
      </div>
    )
  }

  if (loadFailed && isUnavailable(failure)) {
    return <div className="space-y-4"><ProposalUnavailable />{showCurrent}</div>
  }

  // The first load only: a refresh keeps what is on screen, so a move doesn't close the table or blank the graph.
  if (!proposalDetail) {
    if (loadFailed) return <LoadFailure message="Failed to load proposal details." onRetry={fetchDetail} />
    return <div className="py-8 text-center text-gray-400 text-sm">Loading proposal…</div>
  }

  const failures = (
    <>
      {loadFailed && <LoadFailure message="This page could not be refreshed, so it may be out of date." onRetry={fetchDetail} />}
      <StepFailure message={actionError} />
    </>
  )
  const graphPending = graphFailed
    ? <LoadFailure message="The trust graph could not be loaded." onRetry={fetchGraph} />
    : <div className="py-8 text-center text-gray-300 text-sm">Loading trust graph…</div>

  // Discussion phase — admin reviews assignments
  if (phase === 'discussion') {
    const groupACount = proposalDetail.assignments.filter(a => a.assigned_to === 'group_a').length
    const groupBCount = proposalDetail.assignments.filter(a => a.assigned_to === 'group_b').length

    return (
      <div className="space-y-4">
        {splitGraph ? (
          <BelongingGraph
            mode="fission"
            graphData={splitGraph}
            currentUserId={currentUserId}
            groupMap={groupMap}
            groupALabel={proposalDetail.proposal.group_a_name}
            groupBLabel={proposalDetail.proposal.group_b_name}
            switchDisabled={waiting}
            onSwitchGroup={isAdmin ? async (nodeId, currentGroup) => {
              setActionError('')
              await movePerson(nodeId, currentGroup === 'group_a' ? 'group_b' : 'group_a')
                .catch((err: any) => setActionError(err.response?.data?.message || 'Failed to save assignment'))
            } : undefined}
          />
        ) : graphPending}

        {failures}

        <div className="border border-gray-200 rounded-lg overflow-hidden">
          <button
            onClick={() => setTableExpanded(v => !v)}
            className="w-full px-4 py-3 flex items-center justify-between bg-gray-50 hover:bg-gray-100 text-sm text-left"
          >
            <span className="text-gray-700">
              <span className="font-medium">Member assignments</span>
              {' — '}
              <span className="text-blue-600">{groupACount} in {proposalDetail.proposal.group_a_name}</span>
              {', '}
              <span className="text-orange-600">{groupBCount} in {proposalDetail.proposal.group_b_name}</span>
            </span>
            <span className="text-gray-400 text-xs shrink-0 ml-4">{tableExpanded ? 'collapse ↑' : 'expand ↓'}</span>
          </button>
          {tableExpanded && (
            <div className="p-4 border-t border-gray-200">
              <FissionAssignmentView
                proposal={proposalDetail.proposal}
                assignments={proposalDetail.assignments}
                busy={waiting}
                onOpenVoting={openVoting}
                onMove={movePerson}
              />
            </div>
          )}
        </div>
      </div>
    )
  }

  // Voting phase — all members vote
  if (phase === 'voting') {
    const { vote_tally: tally, proposal: detail, assignments, my_vote: myVote } = proposalDetail
    const userAssignment = assignments.find(a => a.user_id === currentUserId)

    return (
      <div className="space-y-5">
        {splitGraph ? (
          <BelongingGraph
            mode="fission"
            graphData={splitGraph}
            currentUserId={currentUserId}
            groupMap={groupMap}
            groupALabel={detail.group_a_name}
            groupBLabel={detail.group_b_name}
          />
        ) : graphPending}

        <div>
          <h3 className="text-base font-semibold mb-1">Community Vote — Proposed Split</h3>
          {detail.rationale && (
            <p className="text-sm text-gray-500 italic">"{detail.rationale}"</p>
          )}
          {userAssignment && (
            <p className="text-sm text-gray-500 mt-1">
              You are in: <strong className={userAssignment.assigned_to === 'group_a' ? 'text-blue-600' : 'text-orange-600'}>
                {userAssignment.assigned_to === 'group_a' ? detail.group_a_name : detail.group_b_name}
              </strong>
            </p>
          )}
        </div>

        <div className="bg-gray-50 rounded-lg p-4 space-y-2">
          <div className="flex justify-between text-sm">
            <span className="text-gray-600">Quorum ({tally.quorum_pct}% needed)</span>
            <span className="font-medium">{tally.quorum_ratio}%</span>
          </div>
          <div className="w-full bg-gray-200 rounded-full h-1.5">
            <div className="bg-blue-500 h-1.5 rounded-full" style={{ width: `${Math.min(tally.quorum_ratio, 100)}%` }} />
          </div>
          <div className="flex justify-between text-sm mt-2">
            <span className="text-gray-600">Approval ({tally.approval_pct}% needed)</span>
            <span className="font-medium">{tally.approval_ratio}%</span>
          </div>
          <div className="w-full bg-gray-200 rounded-full h-1.5">
            <div className="bg-green-500 h-1.5 rounded-full" style={{ width: `${Math.min(tally.approval_ratio, 100)}%` }} />
          </div>
        </div>

        {failures}

        {!myVote ? (
          <div className="flex gap-3">
            <button onClick={() => handleVote('yes')} disabled={waiting}
              className="flex-1 py-2 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-700 disabled:opacity-50">
              {busy ? '…' : 'Yes — Split'}
            </button>
            <button onClick={() => handleVote('no')} disabled={waiting}
              className="flex-1 py-2 bg-red-500 text-white rounded-lg text-sm font-medium hover:bg-red-600 disabled:opacity-50">
              {busy ? '…' : 'No — Stay Together'}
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
          <div className="font-semibold text-green-800 mb-1">Vote Passed ✓</div>
          <p className="text-sm text-green-700">
            The community has approved the split into{' '}
            <strong>{proposalDetail.proposal.group_a_name}</strong> and{' '}
            <strong>{proposalDetail.proposal.group_b_name}</strong>.
            {isAdmin && ' Ready to execute when you are.'}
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
              {busy ? 'Executing Split…' : 'Execute Split'}
            </button>
          </div>
        )}
      </div>
    )
  }

  if (phase === 'rejected') {
    const { voting_ends_at: endsAt, group_a_name: groupA, group_b_name: groupB } = proposalDetail.proposal
    return (
      <div className="space-y-4">
        {failures}
        {endsAt
          ? <VoteClosed what={`The split into ${groupA} and ${groupB}`} endsAt={endsAt} />
          : <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-sm text-red-700">The split proposal was rejected.</div>}
        {showCurrent}
        {offerNew}
      </div>
    )
  }

  return null
}
