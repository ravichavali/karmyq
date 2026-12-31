/**
 * Sprint 163 (BUG-151, BUG-153): the Split and Fusion panels show a vote's closing time, stop offering the vote when it
 * comes, and say how it ended. A notice opens its own proposal, whatever the community has now.
 *
 * Before, a failed load, vote or merge replaced the whole Fusion panel with the error, two of its steps could run at
 * once, and the answer that came last won. Both panels showed only the closing day, and went on offering the vote after
 * it.
 */
import { act, fireEvent, render, screen } from '@testing-library/react'

const NAMES = [
  'getSplitProposal', 'castSplitVote', 'createSplitProposal', 'getFusionProposal', 'castFusionVote', 'acceptFusionProposal',
  'rejectFusionProposal', 'startFusionVote', 'executeFusion', 'createFusionProposal',
] as const
const mockApi = Object.fromEntries(NAMES.map((name) => [name, jest.fn()])) as Record<(typeof NAMES)[number], jest.Mock>
jest.mock('@/lib/api', () => ({
  communityService: new Proxy({}, { get: (_target, name: string) => (...args: unknown[]) => (mockApi as any)[name](...args) }),
  socialGraphService: { getTrustGraph: async () => ({ data: { nodes: [], links: [] } }) },
}))
jest.mock('@/components/BelongingGraph', () => ({ __esModule: true, default: () => null }))

import FissionTab from '@/components/community/tabs/FissionTab'
import FusionTab from '@/components/community/tabs/FusionTab'
import { onUnseenWrite, writeKey } from '@/lib/exclusiveWrites'

const TALLY = {
  total_members: 4, voted_count: 1, quorum_pct: 60, approval_pct: 60, weighted_yes: 1, weighted_total: 1, approval_ratio: 100, quorum_ratio: 25,
}
const ENDS = '2027-01-07T15:04:00.000Z'
const LOCAL_ENDS = new Date(ENDS).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
const refused = (status: number, data: object = {}) => ({ response: { status, data } })

const KINDS = {
  split: {
    Tab: FissionTab, read: mockApi.getSplitProposal, cast: mockApi.castSplitVote, create: mockApi.createSplitProposal,
    yes: 'Yes — Split', propose: 'Create Split Proposal', none: /No split proposal/, closed: /The split into North and South did not pass by/,
    fill: () => {
      const [a, b] = screen.getAllByRole('textbox')
      fireEvent.change(a, { target: { value: 'East' } })
      fireEvent.change(b, { target: { value: 'West' } })
    },
    detail: (id: string, status: string, over: object = {}) => ({ data: {
      proposal: { id, status, group_a_name: 'North', group_b_name: 'South', rationale: '', quorum_pct: 60, approval_pct: 60, voting_ends_at: status === 'discussion' ? null : ENDS },
      assignments: [], my_vote: null, vote_tally: TALLY, voting_seconds_left: status === 'voting' ? 3 * 86400 : null, ...over,
    } }),
  },
  fusion: {
    Tab: FusionTab, read: mockApi.getFusionProposal, cast: mockApi.castFusionVote, create: mockApi.createFusionProposal,
    yes: 'Yes — Merge', propose: 'Propose Fusion', none: /No fusion proposal/, closed: /The merge into Both did not pass by/,
    fill: () => {
      const [a, b] = screen.getAllByRole('textbox')
      fireEvent.change(a, { target: { value: 'target-id' } })
      fireEvent.change(b, { target: { value: 'New' } })
    },
    detail: (id: string, status: string, over: object = {}) => ({ data: {
      proposal: {
        id, status, community_a_id: 'A', community_b_id: 'B', merged_community_name: 'Both', rationale: '', quorum_pct: 60, approval_pct: 60,
        voting_ends_at: ['pending_acceptance', 'discussion'].includes(status) ? null : ENDS, merged_community_id: status === 'executed' ? 'M' : null,
      },
      vote_tally_a: TALLY, vote_tally_b: TALLY, my_vote: null, my_community: 'a', voting_seconds_left: status === 'voting' ? 3 * 86400 : null, ...over,
    } }),
  },
} as const
type Kind = keyof typeof KINDS

function deferred<T = any>() {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no })
  return { promise, resolve, reject }
}
const settle = () => act(async () => { for (let i = 0; i < 6; i += 1) await Promise.resolve() })
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const noButton = (name: string | RegExp) => expect(screen.queryByRole('button', { name })).not.toBeInTheDocument()

const community = (kind: Kind, active: [string, string] | null, recent: string | null = null, over: object = {}): any => ({
  id: 'A', name: 'A', status: 'active',
  [`active_${kind}_proposal`]: active && { id: active[0], status: active[1] },
  [`recent_${kind}_proposal`]: recent && { id: recent, status: 'rejected' },
  ...over,
})
const onRefresh = jest.fn()
const onProposalChange = jest.fn()
const view = (kind: Kind, props: Record<string, unknown>) => {
  const { Tab } = KINDS[kind]
  return <Tab community={community(kind, ['p1', 'voting'])} currentUserId="ada" isAdmin={false} onRefresh={onRefresh} onProposalChange={onProposalChange} {...props} />
}
const show = async (kind: Kind, props: Record<string, unknown> = {}) => {
  const rendered = render(view(kind, props))
  await settle()
  return rendered
}

beforeEach(() => {
  Object.values(mockApi).forEach((fn) => fn.mockReset())
  onRefresh.mockReset()
  onProposalChange.mockReset()
  for (const kind of ['split', 'fusion'] as const) {
    KINDS[kind].read.mockImplementation(async (_community: string, id: string) => KINDS[kind].detail(id, 'voting'))
  }
})
afterEach(() => { jest.useRealTimers() })

describe.each(['split', 'fusion'] as const)('the %s vote', (kind) => {
  const { read, cast, create, detail, yes, propose, none, closed, fill } = KINDS[kind]

  it('names the closing date and time here, and how long is left', async () => {
    await show(kind)
    expect(screen.getByText(`Voting closes ${LOCAL_ENDS} (3 days left)`)).toBeInTheDocument()
    expect(button(yes)).toBeEnabled()
  })

  it('stops offering the vote when the time is up, and shows the result once it is read', async () => {
    jest.useFakeTimers()
    read.mockResolvedValue(detail('p1', 'voting', { voting_seconds_left: 90 }))
    await show(kind)
    expect(screen.getByText(/1 minute left/)).toBeInTheDocument()
    const result = deferred()
    read.mockReturnValue(result.promise)
    await act(async () => { await jest.advanceTimersByTimeAsync(90_000) })
    expect(read).toHaveBeenCalledTimes(2)
    expect(button(yes)).toBeDisabled()
    expect(screen.queryByText(/left\)/)).not.toBeInTheDocument()
    expect(screen.queryByText(/rejected/)).not.toBeInTheDocument() // nobody knows yet
    expect(onRefresh).not.toHaveBeenCalled()
    await act(async () => result.resolve(detail('p1', 'rejected')))
    expect(screen.getByText('Voting closed — rejected')).toBeInTheDocument()
    expect(screen.getByText(closed)).toHaveTextContent(LOCAL_ENDS)
    noButton(yes)
    // The page still says a vote is open, on the tab and in its menus, so it reads the community again, once.
    expect(onRefresh.mock.calls).toEqual([[{ unasked: true }]])
  })

  it('shows an approval that came at the last moment, not a rejection', async () => {
    jest.useFakeTimers()
    read.mockResolvedValueOnce(detail('p1', 'voting', { voting_seconds_left: 5 })).mockResolvedValue(detail('p1', 'approved'))
    await show(kind)
    await act(async () => { await jest.advanceTimersByTimeAsync(5_000) })
    expect(screen.getByText(/Vote Passed|Both Communities Approved/)).toBeInTheDocument()
    expect(screen.queryByText(/rejected/)).not.toBeInTheDocument()
  })

  it('asks again rather than guess when the server could not close the vote', async () => {
    read.mockResolvedValue(detail('p1', 'voting', { voting_seconds_left: 0 }))
    await show(kind)
    expect(screen.getByText(/result is not in yet/)).toBeInTheDocument()
    expect(button(yes)).toBeDisabled()
    expect(read).toHaveBeenCalledTimes(1) // it doesn't keep asking by itself
    read.mockResolvedValue(detail('p1', 'rejected'))
    fireEvent.click(button('Try again'))
    await settle()
    expect(screen.getByText('Voting closed — rejected')).toBeInTheDocument()
  })

  it('does not trust this device\'s clock', async () => {
    jest.useFakeTimers({ now: new Date('2031-01-01T00:00:00Z') }) // years after the vote ends
    await show(kind)
    expect(button(yes)).toBeEnabled()
    expect(screen.getByText(/3 days left/)).toBeInTheDocument()
  })

  it('shows the result when a vote arrives too late, and has the page read the community again', async () => {
    await show(kind)
    cast.mockRejectedValue(refused(422, { error: 'VOTING_CLOSED', message: 'Voting closed on its closing date, and the proposal was rejected' }))
    read.mockResolvedValue(detail('p1', 'rejected'))
    fireEvent.click(button(yes))
    await settle()
    expect(screen.getByRole('alert')).toHaveTextContent('Voting closed on its closing date')
    expect(screen.getByText('Voting closed — rejected')).toBeInTheDocument()
    expect(onRefresh).toHaveBeenCalledTimes(1)
  })

  it('keeps the vote buttons after a vote fails', async () => {
    await show(kind)
    cast.mockRejectedValueOnce(refused(500))
    fireEvent.click(button(yes))
    await settle()
    expect(screen.getByRole('alert')).toHaveTextContent('Failed to cast vote')
    expect(button(yes)).toBeEnabled()
  })

  it('shows a member the last vote that closed, and an admin a way to propose again', async () => {
    read.mockImplementation(async (_community: string, id: string) => detail(id, 'rejected'))
    const closedVote = { community: community(kind, null, 'p0') }
    const { rerender } = await show(kind, closedVote)
    expect(read).toHaveBeenCalledWith('A', 'p0')
    expect(screen.getByText(closed)).toBeInTheDocument()
    noButton(propose)
    rerender(view(kind, { ...closedVote, isAdmin: true }))
    expect(button(propose)).toBeEnabled()
  })

  it('leaves the old proposal behind when a new one is created', async () => {
    read.mockImplementation(async (_community: string, id: string) => detail(id, 'rejected'))
    create.mockResolvedValue({ data: {} })
    await show(kind, { community: community(kind, null, 'p0'), isAdmin: true, proposalId: 'p0' })
    fireEvent.click(button(propose))
    fill()
    fireEvent.submit(screen.getAllByRole('textbox')[0].closest('form')!)
    await settle()
    expect(create).toHaveBeenCalledTimes(1)
    expect(onProposalChange).toHaveBeenCalledWith()
    expect(onRefresh).toHaveBeenCalled()
  })

  it('opens the proposal that a notice names, not the one that replaced it', async () => {
    read.mockImplementation(async (_community: string, id: string) => detail(id, id === 'old' ? 'rejected' : 'voting'))
    await show(kind, { proposalId: 'old', isAdmin: true })
    expect(read.mock.calls.map(([, id]: [string, string]) => id)).toEqual(['old'])
    expect(screen.getByText('Voting closed — rejected')).toBeInTheDocument()
    noButton(propose) // another is active
    noButton(yes)
    fireEvent.click(button('See the current proposal'))
    expect(onProposalChange).toHaveBeenCalledWith()
  })

  it.each([403, 404])('says a proposal it may not read is not available (%s), without offering to retry', async (status) => {
    read.mockRejectedValue(refused(status))
    await show(kind, { proposalId: 'forged', community: community(kind, null) })
    expect(screen.getByText('This proposal is not available to you.')).toBeInTheDocument()
    noButton('Try again')
    noButton(yes)
  })

  it('says there is none to a member of a community without one', async () => {
    await show(kind, { community: community(kind, null) })
    expect(screen.getByText(none)).toBeInTheDocument()
    expect(read).not.toHaveBeenCalled()
  })

  it.each([
    ['proposal', { community: community(kind, ['p2', 'voting']) }],
    ['linked proposal', { proposalId: 'p2' }],
    ['community', { community: { ...community(kind, ['p1', 'voting']), id: 'B' } }],
    ['account', { currentUserId: 'ben' }],
  ])('drops an answer for an earlier %s', async (_what, next) => {
    const late = deferred()
    read.mockReturnValueOnce(late.promise)
    const { rerender } = await show(kind)
    rerender(view(kind, next))
    await settle()
    expect(button(yes)).toBeEnabled()
    await act(async () => late.resolve(detail('p1', 'approved', { my_vote: 'yes' })))
    expect(button(yes)).toBeEnabled()
    expect(screen.queryByText(/you voted/i)).not.toBeInTheDocument()
  })
})

describe('the fusion panel', () => {
  const { read, detail } = KINDS.fusion
  const STEPS = [
    ['pending_acceptance', 'Accept Proposal', 'acceptFusionProposal', 'Failed to accept proposal'],
    ['pending_acceptance', 'Reject Proposal', 'rejectFusionProposal', 'Failed to reject proposal'],
    ['discussion', 'Start Community Vote', 'startFusionVote', 'Failed to start vote'],
    ['voting', 'Yes — Merge', 'castFusionVote', 'Failed to cast vote'],
    ['approved', 'Execute Fusion', 'executeFusion', 'Failed to execute fusion'],
  ] as const
  /** An admin of the target community, who can take every step. */
  const asTarget = (status: string) => ({ community: { ...community('fusion', ['p1', status]), id: 'B' }, isAdmin: true })

  it.each(STEPS)('%s: keeps "%s" after it fails, and it can be tried again', async (status, name, call, message) => {
    read.mockResolvedValue(detail('p1', status))
    await show('fusion', asTarget(status))
    mockApi[call].mockRejectedValueOnce(refused(500)).mockResolvedValue({ data: {} })
    fireEvent.click(button(name))
    await settle()
    expect(screen.getByRole('alert')).toHaveTextContent(message)
    fireEvent.click(button(name))
    await settle()
    expect(mockApi[call]).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(onRefresh).toHaveBeenCalledTimes(1)
  })

  it('offers to load the proposal again when that failed', async () => {
    read.mockRejectedValueOnce(new Error('offline'))
    await show('fusion')
    fireEvent.click(button('Try again'))
    await settle()
    expect(button('Yes — Merge')).toBeEnabled()
  })

  it('takes one step at a time, and waits for the new detail before the next', async () => {
    read.mockResolvedValue(detail('p1', 'pending_acceptance'))
    await show('fusion', asTarget('pending_acceptance'))
    const [accepting, reading] = [deferred(), deferred()]
    mockApi.acceptFusionProposal.mockReturnValue(accepting.promise)
    fireEvent.click(button('Accept Proposal'))
    for (const each of screen.getAllByRole('button', { name: '…' })) {
      expect(each).toBeDisabled()
      fireEvent.click(each)
    }
    expect(mockApi.acceptFusionProposal).toHaveBeenCalledTimes(1)
    expect(mockApi.rejectFusionProposal).not.toHaveBeenCalled()
    read.mockReturnValue(reading.promise)
    await act(async () => accepting.resolve({ data: {} }))
    expect(button('Reject Proposal')).toBeDisabled()
    await act(async () => reading.resolve(detail('p1', 'discussion')))
    expect(button('Start Community Vote')).toBeEnabled()
  })

  it('leaves what follows a step to the page when the panel has closed', async () => {
    const [voting, heard] = [deferred(), jest.fn()]
    const stop = onUnseenWrite(heard)
    const { unmount } = await show('fusion')
    mockApi.castFusionVote.mockReturnValue(voting.promise)
    fireEvent.click(button('Yes — Merge'))
    unmount()
    await act(async () => voting.resolve({ data: {} }))
    stop()
    expect(onRefresh).not.toHaveBeenCalled()
    expect(heard).toHaveBeenCalledWith(writeKey('fusion', 'ada', 'A'))
  })

  it('keeps the merged proposal on screen, with its link, once the community names none', async () => {
    read.mockResolvedValue(detail('p1', 'approved'))
    mockApi.executeFusion.mockResolvedValue({ data: { merged_community_id: 'M' } })
    const { rerender } = await show('fusion', { community: community('fusion', ['p1', 'approved']), isAdmin: true })
    read.mockResolvedValue(detail('p1', 'executed'))
    fireEvent.click(button('Execute Fusion'))
    await settle()
    expect(onProposalChange).toHaveBeenCalledWith('p1')
    rerender(view('fusion', { community: community('fusion', null, null, { status: 'merged' }), isAdmin: true, proposalId: 'p1' }))
    await settle()
    expect(screen.getByRole('link', { name: /View Merged Community/ })).toHaveAttribute('href', '/communities/M')
  })

  it.each([true, false])('says a merged community has merged, and offers no new fusion (admin: %s)', async (isAdmin) => {
    await show('fusion', { community: community('fusion', null, 'p0', { status: 'merged' }), isAdmin })
    expect(screen.getByText('Fusion Complete')).toBeInTheDocument()
    noButton('Propose Fusion')
  })

  it('does not call a declined proposal a closed vote', async () => {
    read.mockResolvedValue({ data: { ...detail('old', 'rejected').data, proposal: { ...detail('old', 'rejected').data.proposal, voting_ends_at: null } } })
    await show('fusion', { proposalId: 'old', community: community('fusion', null) })
    expect(screen.getByText('The fusion proposal was rejected.')).toBeInTheDocument()
    expect(screen.queryByText(/Voting closed/)).not.toBeInTheDocument()
  })
})

it('a split community names no groups from an earlier vote that was rejected', async () => {
  KINDS.split.read.mockResolvedValue(KINDS.split.detail('p0', 'rejected'))
  await show('split', { community: community('split', null, 'p0', { status: 'split' }) })
  expect(screen.getByText(/has split into two/)).toBeInTheDocument()
  expect(screen.queryByText('North')).not.toBeInTheDocument()
})
