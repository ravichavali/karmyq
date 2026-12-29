import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { communityService, socialGraphService } from '@/lib/api'
import type { Community } from '@/hooks/useCommunityData'
import BelongingGraph from '@/components/BelongingGraph'
import FissionProposalModal from '@/components/FissionProposalModal'
import FissionAssignmentView from '@/components/FissionAssignmentView'
import { buildSplitGraph } from '@/components/graphs/normalizeGraphData'
import { UNSEEN, useExclusiveWrite } from '@/lib/exclusiveWrites'

interface Props {
  community: Community
  currentUserId: string
  isAdmin: boolean
  onRefresh: () => void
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
  const { community, currentUserId } = props
  return <SplitPanel key={JSON.stringify([community.id, currentUserId, community.active_split_proposal?.id])} {...props} />
}

/** A proposal only moves forward, so of two answers about it the further one is the newer. */
const PHASES = ['discussion', 'voting', 'approved', 'rejected', 'executed']
const furthest = (a: string | undefined, b: string | undefined) => (
  PHASES.indexOf(a ?? '') >= PHASES.indexOf(b ?? '') ? a : b
)

function LoadFailure({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="py-3 px-4 bg-red-50 border border-red-200 text-red-700 rounded text-sm flex items-center justify-between gap-4">
      <span>{message}</span>
      <button onClick={onRetry} className="font-medium underline shrink-0">Try again</button>
    </div>
  )
}

function SplitPanel({ community, currentUserId, isAdmin, onRefresh }: Props) {
  const [showModal, setShowModal] = useState(false)
  const [proposalDetail, setProposalDetail] = useState<ProposalDetail | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  // A move on the graph, a vote or a split that failed: said on the page, whose buttons stay, so it can be tried again.
  const [actionError, setActionError] = useState('')
  const [myVote, setMyVote] = useState<string | null>(null)
  const [executed, setExecuted] = useState(false)
  const [graph, setGraph] = useState<Parameters<typeof buildSplitGraph>[0] | null>(null)
  const [graphFailed, setGraphFailed] = useState(false)
  const [tableExpanded, setTableExpanded] = useState(false)
  const mounted = useRef(false)
  const detailTurn = useRef(0)
  const graphTurn = useRef(0)
  // One lock for the proposal: a move from the table or the graph, opening the vote, voting and the split itself.
  const { busy, finished, run } = useExclusiveWrite('split', currentUserId, community.id)

  const proposal = community.active_split_proposal
  const proposalId = proposal?.id
  const status = proposal?.status

  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  // Only the newest answer counts: a refresh sent before a move or a vote must not undo what the later one shows.
  const fetchDetail = useCallback(async () => {
    if (!proposalId || !mounted.current) return
    const turn = ++detailTurn.current
    const isLatest = () => mounted.current && turn === detailTurn.current
    try {
      const res = await communityService.getSplitProposal(community.id, proposalId)
      if (!isLatest()) return
      setProposalDetail(res.data)
      setMyVote(res.data.my_vote ?? null)
      setLoadFailed(false)
    } catch {
      if (isLatest()) setLoadFailed(true)
    }
  }, [community.id, proposalId])

  // Read again after every step on this split, whichever panel took it and whether or not it worked: a refused one
  // means that the proposal has moved on.
  useEffect(() => {
    fetchDetail()
  }, [fetchDetail, status, finished])

  const fetchGraph = useCallback(async () => {
    const turn = ++graphTurn.current
    const isLatest = () => mounted.current && turn === graphTurn.current
    setGraphFailed(false)
    try {
      const res: any = await socialGraphService.getTrustGraph(community.id)
      if (isLatest()) setGraph(res.data)
    } catch {
      if (isLatest()) setGraphFailed(true)
    }
  }, [community.id])

  useEffect(() => {
    if (status && ['discussion', 'voting', 'approved'].includes(status)) fetchGraph()
  }, [fetchGraph, status])

  const splitGraph = useMemo(
    () => (graph && proposalDetail ? buildSplitGraph(graph, proposalDetail.assignments) : null),
    [graph, proposalDetail],
  )
  const groupMap = useMemo(() => groupsOf(proposalDetail?.assignments ?? []), [proposalDetail])

  /**
   * The one way this panel writes. The panel can close, or give way to another proposal's, before the answer: then
   * it reports nothing and asks for no reload of a page that has moved on. The page reads the community again itself
   * if it is still showing it, and so does any panel open by then.
   */
  const act = (write: () => Promise<unknown>, done: () => unknown) => run(async () => {
    await write()
    if (!mounted.current) return UNSEEN
    await done()
  })

  /**
   * Save one person's move, from the table or the graph, and put it in the assignments both draw from. A reload sent
   * before the save would undo it on screen, so its answer no longer counts.
   */
  const movePerson = async (userId: string, to: 'group_a' | 'group_b') => {
    if (!proposalId) return
    await act(() => communityService.updateSplitAssignments(community.id, proposalId, [{ userId, assignedTo: to }]), () => {
      detailTurn.current += 1
      setProposalDetail((detail) => detail && {
        ...detail,
        assignments: detail.assignments.map((a) => (a.user_id === userId ? { ...a, assigned_to: to } : a)),
      })
    })
  }

  const openVoting = async () => {
    if (!proposalId) return
    await act(() => communityService.startSplitVote(community.id, proposalId), onRefresh)
  }

  const handleVote = async (vote: 'yes' | 'no' | 'abstain') => {
    if (!proposalId) return
    setActionError('')
    await act(() => communityService.castSplitVote(community.id, proposalId, vote), () => {
      detailTurn.current += 1
      setMyVote(vote)
      return onRefresh()
    }).catch((err: any) => setActionError(err.response?.data?.message || 'Failed to cast vote'))
  }

  const handleExecute = async () => {
    if (!proposalId) return
    setActionError('')
    await act(() => communityService.executeSplit(community.id, proposalId), () => {
      setExecuted(true)
      return onRefresh()
    }).catch((err: any) => setActionError(err.response?.data?.message || 'Failed to execute split'))
  }

  // What this panel has read itself can be ahead of the community the page loaded.
  const phase = furthest(status, proposalDetail?.proposal.status)

  // Executed state — show completion view. The page reloads after a split and the server then names no proposal, so
  // the community's own status keeps this on screen; without it an admin would be offered a second split.
  if (executed || community.status === 'split' || phase === 'executed') {
    const names = proposalDetail?.proposal ?? proposal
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

  // No proposal yet — admin can create one
  if (!proposal) {
    if (!isAdmin) {
      return (
        <div className="text-center py-12 text-gray-500 text-sm">
          No split proposal is currently active for this community.
        </div>
      )
    }
    return (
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
            onSubmit={(names) => act(() => communityService.createSplitProposal(community.id, names), () => {
              setShowModal(false)
              return onRefresh()
            })}
            onCancel={() => setShowModal(false)}
          />
        )}
      </>
    )
  }

  // The first load only: a refresh keeps what is on screen, so a move doesn't close the table or blank the graph.
  if (!proposalDetail) {
    if (loadFailed) return <LoadFailure message="Failed to load proposal details." onRetry={fetchDetail} />
    return <div className="py-8 text-center text-gray-400 text-sm">Loading proposal…</div>
  }

  const failures = (
    <>
      {loadFailed && <LoadFailure message="This page could not be refreshed, so it may be out of date." onRetry={fetchDetail} />}
      {actionError && (
        <div role="alert" className="py-3 px-4 bg-red-50 border border-red-200 text-red-700 rounded text-sm">{actionError}</div>
      )}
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
            switchDisabled={busy}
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
                busy={busy}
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
    const { vote_tally: tally, proposal: detail, assignments } = proposalDetail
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
            <button onClick={() => handleVote('yes')} disabled={busy}
              className="flex-1 py-2 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-700 disabled:opacity-50">
              {busy ? '…' : 'Yes — Split'}
            </button>
            <button onClick={() => handleVote('no')} disabled={busy}
              className="flex-1 py-2 bg-red-500 text-white rounded-lg text-sm font-medium hover:bg-red-600 disabled:opacity-50">
              {busy ? '…' : 'No — Stay Together'}
            </button>
            <button onClick={() => handleVote('abstain')} disabled={busy}
              className="flex-1 py-2 border border-gray-300 text-gray-600 rounded-lg text-sm font-medium hover:bg-gray-50 disabled:opacity-50">
              {busy ? '…' : 'Abstain'}
            </button>
          </div>
        ) : (
          <div className="text-sm text-gray-500 text-center">
            You voted <strong>{myVote}</strong>. Thank you.
          </div>
        )}

        {detail.voting_ends_at && (
          <p className="text-xs text-gray-400 text-center">
            Voting closes {new Date(detail.voting_ends_at).toLocaleDateString()}
          </p>
        )}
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
              disabled={busy}
              className="px-6 py-2.5 bg-blue-600 text-white rounded-lg text-sm font-semibold hover:bg-blue-700 disabled:opacity-50"
            >
              {busy ? 'Executing Split…' : 'Execute Split'}
            </button>
          </div>
        )}
      </div>
    )
  }

  // Rejected
  if (phase === 'rejected') {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-sm text-red-700">
        The split proposal was rejected by the community vote.
      </div>
    )
  }

  return null
}
