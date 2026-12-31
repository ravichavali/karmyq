/**
 * Sprint 162: the Split graph draws each person once, coloured by their own assignment, and what it shows belongs
 * to one proposal.
 *
 * Before: both views looked people up by `node.id`, but the person graph carries `user_id` and no `id`, so everyone
 * with a tie was drawn twice: once unassigned from the graph and once, isolated, from the assignments.
 *
 * The real renderer runs here (only `next/dynamic` is unwrapped), and people are counted inside its svg: the same
 * names appear in the assignments table when it is open.
 */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'

const mockApi = {
  getSplitProposal: jest.fn(), updateSplitAssignments: jest.fn(), startSplitVote: jest.fn(),
  castSplitVote: jest.fn(), executeSplit: jest.fn(), createSplitProposal: jest.fn(), getTrustGraph: jest.fn(),
}
jest.mock('@/lib/api', () => {
  const call = (name: string) => (...args: unknown[]) => (mockApi as any)[name](...args)
  return {
    communityService: Object.fromEntries(
      ['getSplitProposal', 'updateSplitAssignments', 'startSplitVote', 'castSplitVote', 'executeSplit', 'createSplitProposal'].map((n) => [n, call(n)]),
    ),
    socialGraphService: { getTrustGraph: call('getTrustGraph') },
  }
})
jest.mock('next/dynamic', () => {
  // D3 takes its frame clock when it loads. Its transitions read SVG transform lists, which jsdom doesn't have, so
  // no frame ever comes: nodes, names and colours are drawn at once, and only their glide into place is skipped.
  window.requestAnimationFrame = () => 0
  return () => require('@/components/graphs/TrustGraphHEB').default
})

import FissionTab from '@/components/community/tabs/FissionTab'
import { onUnseenWrite, writeKey } from '@/lib/exclusiveWrites'
import { peopleDrawn } from '../../../../tests/e2e/capture/people-drawn'

const BLUE = '#3b82f6'
const ORANGE = '#f97316'
const GRAY = '#94a3b8'
const person = (user_id: string, name: string, extra = {}) => ({ user_id, name, ...extra })
const assign = (user_id: string, user_name: string, assigned_to: string) => ({
  user_id, user_name, assigned_to, cluster_suggestion: assigned_to, admin_overridden: false,
})
// The shape `projectPersonGraph` returns: nodes and links name people by `user_id`, and nothing has an `id`.
const GRAPH = {
  nodes: [person('ada', 'Ada', { is_current_user: true }), person('ben', 'Ben'), person('cy', 'Cy')],
  links: [
    { source: 'ada', target: 'ben', relationship_state: 'strong', formed_recently: false },
    { source: 'ada', target: 'cy', relationship_state: 'fading', formed_recently: false },
  ],
}
const ASSIGNMENTS = [
  assign('ada', 'Ada', 'group_a'), assign('ben', 'Ben', 'group_a'), assign('cy', 'Cy', 'group_b'), assign('dee', 'Dee', 'group_b'),
]
const TALLY = {
  total_members: 4, voted_count: 0, quorum_pct: 50, approval_pct: 60,
  weighted_yes: 0, weighted_total: 0, approval_ratio: 0, quorum_ratio: 0,
}
const detail = (id: string, status: string, over: Record<string, unknown> = {}) => ({
  data: {
    proposal: {
      id, status, group_a_name: `Left ${id}`, group_b_name: `Right ${id}`, rationale: '',
      voting_ends_at: null, quorum_pct: 50, approval_pct: 60,
    },
    assignments: ASSIGNMENTS, my_vote: null, vote_tally: TALLY, ...over,
  },
})
const community = (id: string, proposalId: string, status: string): any => ({
  id, name: id,
  active_split_proposal: { id: proposalId, status, group_a_name: `Left ${proposalId}`, group_b_name: `Right ${proposalId}` },
})
function deferred<T = any>() {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no })
  return { promise, resolve, reject }
}
const settle = () => act(async () => { for (let i = 0; i < 6; i += 1) await Promise.resolve() })

const nodes = (container: HTMLElement) => [...container.querySelectorAll<SVGGElement>('svg g.node')]
const names = (container: HTMLElement) => nodes(container).map((node) => node.getAttribute('aria-label')).sort()
const nodeOf = (container: HTMLElement, id: string) => nodes(container).find((node) => node.getAttribute('data-node-id') === id)!
const colorOf = (container: HTMLElement, id: string) => nodeOf(container, id).querySelector('circle.node-dot')!.getAttribute('fill')

async function show(status: string, props: Record<string, unknown> = {}) {
  const view = render(
    <FissionTab community={community('A', 'p1', status)} currentUserId="ada" isAdmin onRefresh={jest.fn()} {...props} />,
  )
  await settle()
  return view
}

beforeEach(() => {
  Object.values(mockApi).forEach((fn) => fn.mockReset())
  mockApi.getSplitProposal.mockImplementation(async (_community: string, id: string) => detail(id, 'discussion'))
  mockApi.getTrustGraph.mockResolvedValue({ data: GRAPH })
  mockApi.updateSplitAssignments.mockResolvedValue({ data: [] })
})

describe.each(['discussion', 'voting'])('the %s graph', (status) => {
  beforeEach(() => {
    mockApi.getSplitProposal.mockImplementation(async (_community: string, id: string) => detail(id, status))
  })

  it('draws every person once, tied or not, in their own group colour', async () => {
    const { container } = await show(status)
    expect(names(container)).toEqual(['Ada (you)', 'Ben', 'Cy', 'Dee'])
    expect(['ada', 'ben', 'cy', 'dee'].map((id) => colorOf(container, id))).toEqual([BLUE, BLUE, ORANGE, ORANGE])
  })

  it('keeps the ties, coloured by whether they cross the split, and marks only the untied person', async () => {
    const { container } = await show(status)
    const strokes = [...container.querySelectorAll('svg path.edge')].map((edge) => edge.getAttribute('stroke')).sort()
    expect(strokes).toEqual(['#22c55e', '#ef4444'])
    expect(nodes(container).filter((node) => node.querySelector('circle.iso-ring')).map((node) => node.getAttribute('data-node-id')))
      .toEqual(['dee'])
  })

  it('draws a person once when the graph itself repeats them', async () => {
    mockApi.getTrustGraph.mockResolvedValue({ data: { ...GRAPH, nodes: [...GRAPH.nodes, person('ben', 'Ben')] } })
    const { container } = await show(status)
    expect(names(container)).toEqual(['Ada (you)', 'Ben', 'Cy', 'Dee'])
  })

  it('still draws someone in the graph who has no assignment, uncoloured', async () => {
    mockApi.getTrustGraph.mockResolvedValue({ data: { ...GRAPH, nodes: [...GRAPH.nodes, person('eve', 'Eve')] } })
    const { container } = await show(status)
    expect(names(container)).toEqual(['Ada (you)', 'Ben', 'Cy', 'Dee', 'Eve'])
    expect(colorOf(container, 'eve')).toBe(GRAY)
  })
})

describe('moving people', () => {
  const moved = (id: string, to: string) => ASSIGNMENTS.map((row) => (row.user_id === id ? { ...row, assigned_to: to } : row))

  it('offers the move for a tied person and sends their user id', async () => {
    const { container } = await show('discussion')
    mockApi.getSplitProposal.mockResolvedValue(detail('p1', 'discussion', { assignments: moved('ben', 'group_b') }))
    fireEvent.click(nodeOf(container, 'ben'))
    fireEvent.click(screen.getByRole('button', { name: 'Move to Right p1' }))
    await waitFor(() => expect(colorOf(container, 'ben')).toBe(ORANGE))
    expect(mockApi.updateSplitAssignments).toHaveBeenCalledWith('A', 'p1', [{ userId: 'ben', assignedTo: 'group_b' }])
    expect(names(container)).toEqual(['Ada (you)', 'Ben', 'Cy', 'Dee'])
  })

  it('recolours the graph and both counts after a move in the table, without closing it', async () => {
    const { container } = await show('discussion')
    fireEvent.click(screen.getByRole('button', { name: /member assignments/i }))
    mockApi.getSplitProposal.mockResolvedValue(detail('p1', 'discussion', { assignments: moved('cy', 'group_a') }))
    const cy = within(screen.getByRole('table')).getByText('Cy').closest('tr')!
    fireEvent.click(within(cy).getByRole('button', { name: 'Move to Left p1' }))
    await waitFor(() => expect(colorOf(container, 'cy')).toBe(BLUE))
    expect(screen.getByText('3 in Left p1')).toBeInTheDocument()
    expect(within(within(screen.getByRole('table')).getByText('Cy').closest('tr')!).getByRole('button', { name: 'Move to Right p1' })).toBeEnabled()
  })

  it('shows a move made on the graph in the open table', async () => {
    const { container } = await show('discussion')
    fireEvent.click(screen.getByRole('button', { name: /member assignments/i }))
    mockApi.getSplitProposal.mockResolvedValue(detail('p1', 'discussion', { assignments: moved('ben', 'group_b') }))
    fireEvent.click(nodeOf(container, 'ben'))
    fireEvent.click(screen.getAllByRole('button', { name: 'Move to Right p1' })[0])
    await waitFor(() => expect(colorOf(container, 'ben')).toBe(ORANGE))
    const ben = within(screen.getByRole('table')).getByText('Ben').closest('tr')!
    expect(within(ben).getByRole('button', { name: 'Move to Left p1' })).toBeInTheDocument()
  })

  it('puts the row back and leaves the graph alone when a table move fails', async () => {
    const { container } = await show('discussion')
    fireEvent.click(screen.getByRole('button', { name: /member assignments/i }))
    mockApi.updateSplitAssignments.mockRejectedValue(new Error('down'))
    const row = () => within(screen.getByRole('table')).getByText('Cy').closest('tr')!
    fireEvent.click(within(row()).getByRole('button', { name: 'Move to Left p1' }))
    expect(await screen.findByText('Failed to save assignment')).toBeInTheDocument()
    expect(within(row()).getByRole('button', { name: 'Move to Left p1' })).toBeInTheDocument()
    expect(colorOf(container, 'cy')).toBe(ORANGE)
  })

  it('keeps the newest assignments when two refreshes answer out of order', async () => {
    const view = await show('discussion')
    const first = deferred()
    const second = deferred()
    mockApi.getSplitProposal.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
    fireEvent.click(screen.getByRole('button', { name: /member assignments/i }))
    fireEvent.click(within(within(screen.getByRole('table')).getByText('Ben').closest('tr')!).getByRole('button'))
    await settle()
    view.rerender(<FissionTab community={community('A', 'p1', 'voting')} currentUserId="ada" isAdmin onRefresh={jest.fn()} />)
    await settle()
    expect(mockApi.getSplitProposal).toHaveBeenCalledTimes(3)
    await act(async () => second.resolve(detail('p1', 'voting', { assignments: moved('cy', 'group_a') })))
    await act(async () => first.resolve(detail('p1', 'voting', { assignments: moved('ben', 'group_b') })))
    expect([colorOf(view.container, 'ben'), colorOf(view.container, 'cy')]).toEqual([BLUE, BLUE])
  })
})

describe('when part of it fails', () => {
  const table = () => within(screen.getByRole('table'))
  const rowOf = (name: string) => table().getByText(name).closest('tr')!
  const openTable = () => fireEvent.click(screen.getByRole('button', { name: /member assignments/i }))

  it('keeps a saved move on screen when the reload after it fails, and offers to try again', async () => {
    const { container } = await show('discussion')
    openTable()
    mockApi.getSplitProposal.mockRejectedValueOnce(new Error('down'))
    fireEvent.click(within(rowOf('Cy')).getByRole('button', { name: 'Move to Left p1' }))
    expect(await screen.findByText(/could not be refreshed/i)).toBeInTheDocument()
    expect(within(rowOf('Cy')).getByRole('button', { name: 'Move to Right p1' })).toBeDisabled() // until it is read again
    expect(colorOf(container, 'cy')).toBe(BLUE)
    mockApi.getSplitProposal.mockResolvedValue(detail('p1', 'discussion', {
      assignments: ASSIGNMENTS.map((a) => (a.user_id === 'cy' ? { ...a, assigned_to: 'group_a' } : a)),
    }))
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await settle()
    expect(screen.queryByText(/could not be refreshed/i)).not.toBeInTheDocument()
    expect(within(rowOf('Cy')).getByRole('button', { name: 'Move to Right p1' })).toBeEnabled()
  })

  it('recolours the dashed ring of a person with no ties along with their dot', async () => {
    const { container } = await show('discussion')
    openTable()
    const ring = () => nodeOf(container, 'dee').querySelector('circle.iso-ring')!.getAttribute('stroke')
    expect(ring()).toBe(ORANGE)
    mockApi.getSplitProposal.mockResolvedValue(detail('p1', 'discussion', {
      assignments: ASSIGNMENTS.map((row) => (row.user_id === 'dee' ? { ...row, assigned_to: 'group_a' } : row)),
    }))
    fireEvent.click(within(rowOf('Dee')).getByRole('button', { name: 'Move to Left p1' }))
    await waitFor(() => expect(colorOf(container, 'dee')).toBe(BLUE))
    expect(ring()).toBe(BLUE)
  })

  it('says so when a move made on the graph fails, and leaves the person where they were', async () => {
    const { container } = await show('discussion')
    mockApi.updateSplitAssignments.mockRejectedValueOnce(new Error('down'))
    fireEvent.click(nodeOf(container, 'ben'))
    fireEvent.click(screen.getByRole('button', { name: 'Move to Right p1' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Failed to save assignment')
    expect(colorOf(container, 'ben')).toBe(BLUE)
    fireEvent.click(nodeOf(container, 'ben'))
    fireEvent.click(await screen.findByRole('button', { name: 'Move to Right p1' }))
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
  })

  it('keeps the vote buttons after a vote fails, so the member can try again', async () => {
    mockApi.getSplitProposal.mockImplementation(async (_community: string, id: string) => detail(id, 'voting'))
    mockApi.castSplitVote.mockRejectedValueOnce({})
    await show('voting')
    fireEvent.click(screen.getByRole('button', { name: 'Yes — Split' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Failed to cast vote')
    expect(screen.getByRole('button', { name: 'Yes — Split' })).toBeEnabled()
  })

  it('keeps the Execute button after a split fails', async () => {
    mockApi.getSplitProposal.mockResolvedValue(detail('p1', 'approved'))
    mockApi.executeSplit.mockRejectedValueOnce({ response: { data: { message: 'Not yet' } } })
    await show('approved')
    fireEvent.click(screen.getByRole('button', { name: 'Execute Split' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Not yet')
    expect(screen.getByRole('button', { name: 'Execute Split' })).toBeEnabled()
  })

  it('says so when the graph cannot be loaded, instead of loading forever, and can try again', async () => {
    mockApi.getTrustGraph.mockRejectedValueOnce(new Error('down'))
    const { container } = await show('discussion')
    expect(screen.queryByText('Loading trust graph…')).not.toBeInTheDocument()
    expect(screen.getByText(/trust graph could not be loaded/i)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await settle()
    expect(nodes(container)).toHaveLength(4)
  })

  it('offers to try again when the proposal itself cannot be loaded', async () => {
    mockApi.getSplitProposal.mockRejectedValueOnce(new Error('down'))
    const { container } = await show('discussion')
    expect(screen.getByText(/failed to load proposal details/i)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await settle()
    expect(nodes(container)).toHaveLength(4)
  })
})

describe('changing proposal, community or account', () => {
  const VOTED = detail('p1', 'voting', { my_vote: 'yes' })

  it.each([
    ['proposal', { community: community('A', 'p2', 'voting') }],
    ['community', { community: community('B', 'p1', 'voting') }],
    ['account', { currentUserId: 'ben' }],
  ])('forgets the vote, detail and graph with the %s', async (_what, next) => {
    mockApi.getSplitProposal.mockResolvedValueOnce(VOTED)
    const view = await show('voting')
    expect(screen.getByText(/you voted/i)).toBeInTheDocument()
    const slow = deferred()
    mockApi.getSplitProposal.mockReturnValueOnce(slow.promise)
    view.rerender(<FissionTab community={community('A', 'p1', 'voting')} currentUserId="ada" isAdmin onRefresh={jest.fn()} {...next} />)
    expect(screen.queryByText(/you voted/i)).not.toBeInTheDocument()
    expect(nodes(view.container)).toHaveLength(0)
    await act(async () => slow.resolve(detail('p2', 'voting')))
    expect(screen.queryByText(/you voted/i)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Yes — Split' })).toBeEnabled()
  })

  it('forgets a finished split when another proposal opens', async () => {
    mockApi.getSplitProposal.mockResolvedValue(detail('p1', 'approved'))
    mockApi.executeSplit.mockResolvedValue({ data: { child_community_a_id: 'x', child_community_b_id: 'y' } })
    const view = await show('approved')
    fireEvent.click(screen.getByRole('button', { name: 'Execute Split' }))
    expect(await screen.findByText('Split Complete')).toBeInTheDocument()
    mockApi.getSplitProposal.mockResolvedValue(detail('p2', 'voting'))
    view.rerender(<FissionTab community={community('A', 'p2', 'voting')} currentUserId="ada" isAdmin onRefresh={jest.fn()} />)
    await settle()
    expect(screen.queryByText('Split Complete')).not.toBeInTheDocument()
    expect(screen.getByText('Community Vote — Proposed Split')).toBeInTheDocument()
  })

  // The page refetches after the split, and the server no longer names a finished proposal (splitsDb.ts), so all that
  // is left to say what happened is the community's own status.
  it.each([true, false])('still says the split is complete once the page has reloaded (admin: %s)', async (isAdmin) => {
    render(<FissionTab
      community={{ id: 'A', name: 'A', status: 'split', active_split_proposal: null } as any}
      currentUserId="ada" isAdmin={isAdmin} onRefresh={jest.fn()} />)
    await settle()
    expect(screen.getByText('Split Complete')).toBeInTheDocument()
    expect(screen.getByText(/has split into two/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Create Split Proposal' })).not.toBeInTheDocument()
  })

  it('ignores an earlier community answer or failure that arrives after the switch', async () => {
    const late = { detail: deferred(), graph: deferred() }
    mockApi.getSplitProposal.mockReturnValueOnce(late.detail.promise)
    mockApi.getTrustGraph.mockReturnValueOnce(late.graph.promise)
    const view = await show('discussion')
    view.rerender(<FissionTab community={community('B', 'p2', 'discussion')} currentUserId="ada" isAdmin onRefresh={jest.fn()} />)
    await settle()
    await act(async () => {
      late.graph.resolve({ data: { nodes: [person('zed', 'Zed from A')], links: [] } })
      late.detail.reject(new Error('late failure'))
    })
    expect(names(view.container)).toEqual(['Ada (you)', 'Ben', 'Cy', 'Dee'])
    expect(screen.queryByText('Failed to load proposal details')).not.toBeInTheDocument()
  })

  it('does not reload or report on the new community when a vote on the old one answers late', async () => {
    mockApi.getSplitProposal.mockImplementation(async (_community: string, id: string) => detail(id, 'voting'))
    const vote = deferred()
    mockApi.castSplitVote.mockReturnValueOnce(vote.promise)
    const view = await show('voting')
    fireEvent.click(screen.getByRole('button', { name: 'Yes — Split' }))
    view.rerender(<FissionTab community={community('B', 'p2', 'voting')} currentUserId="ada" isAdmin onRefresh={jest.fn()} />)
    await settle()
    const calls = mockApi.getSplitProposal.mock.calls.length
    await act(async () => vote.resolve({ data: {} }))
    expect(mockApi.getSplitProposal).toHaveBeenCalledTimes(calls)
    expect(screen.queryByText(/you voted/i)).not.toBeInTheDocument()
  })
})

// Codex round 1, finding 6: a move and the opening of the vote could cross, so members voted on groups nobody saw.
describe('one step at a time', () => {
  const openTable = () => fireEvent.click(screen.getByRole('button', { name: /member assignments/i }))
  const rowButton = (name: string) => within(within(screen.getByRole('table')).getByText(name).closest('tr')!).getByRole('button')
  const openVoting = () => screen.getByRole('button', { name: /open/i })
  /** The Move button of the graph's own card for this person: it comes before the table's. */
  const graphMove = (container: HTMLElement, id: string) => {
    fireEvent.click(nodeOf(container, id))
    return screen.getAllByRole('button', { name: /^Move to/ })[0]
  }
  const refused = { response: { status: 422, data: { message: 'Members can be moved only before the vote opens' } } }

  it('holds the vote and the table while a move on the graph is being saved', async () => {
    const saving = deferred()
    const { container } = await show('discussion')
    openTable()
    mockApi.updateSplitAssignments.mockReturnValueOnce(saving.promise)
    fireEvent.click(graphMove(container, 'ben'))
    expect(openVoting()).toBeDisabled()
    expect(rowButton('Cy')).toBeDisabled()
    await act(async () => saving.resolve({ data: [] }))
    expect(openVoting()).toBeEnabled()
    expect(rowButton('Cy')).toBeEnabled()
  })

  it('holds both kinds of move while the vote is being opened', async () => {
    const opening = deferred()
    const onRefresh = jest.fn()
    const { container } = await show('discussion', { onRefresh })
    openTable()
    mockApi.startSplitVote.mockReturnValueOnce(opening.promise)
    fireEvent.click(openVoting())
    expect(rowButton('Cy')).toBeDisabled()
    expect(graphMove(container, 'ben')).toBeDisabled()
    fireEvent.click(rowButton('Cy'))
    expect(mockApi.updateSplitAssignments).not.toHaveBeenCalled()
    mockApi.getSplitProposal.mockResolvedValue(detail('p1', 'voting'))
    await act(async () => opening.resolve({ data: {} }))
    // The panel has read the new phase itself, so the moves are gone before the page has reloaded.
    expect(screen.getByText('Community Vote — Proposed Split')).toBeInTheDocument()
    // Once for the step. The page here never catches up, so the panel, now ahead of it, asks once more (Sprint 163).
    expect(onRefresh.mock.calls).toEqual([[], [{ unasked: true }]])
  })

  it('keeps the hold when the section is closed and opened again before the answer', async () => {
    const saving = deferred()
    const first = await show('discussion')
    openTable()
    mockApi.updateSplitAssignments.mockReturnValueOnce(saving.promise)
    fireEvent.click(rowButton('Cy'))
    first.unmount()
    const { container } = await show('discussion')
    openTable()
    expect(openVoting()).toBeDisabled()
    expect(colorOf(container, 'cy')).toBe(ORANGE)
    // The new panel read the groups before the move was saved, so it reads them again.
    mockApi.getSplitProposal.mockResolvedValue(detail('p1', 'discussion', {
      assignments: ASSIGNMENTS.map((row) => (row.user_id === 'cy' ? { ...row, assigned_to: 'group_a' } : row)),
    }))
    await act(async () => saving.resolve({ data: [] }))
    expect(openVoting()).toBeEnabled()
    await waitFor(() => expect(colorOf(container, 'cy')).toBe(BLUE))
  })

  it('shows the vote as cast in a panel opened while an earlier one was sending it', async () => {
    mockApi.getSplitProposal.mockResolvedValue(detail('p1', 'voting'))
    const voting = deferred()
    mockApi.castSplitVote.mockReturnValueOnce(voting.promise)
    const first = await show('voting')
    fireEvent.click(screen.getByRole('button', { name: 'Yes — Split' }))
    first.unmount()
    await show('voting')
    for (const button of screen.getAllByRole('button', { name: '…' })) expect(button).toBeDisabled()
    mockApi.getSplitProposal.mockResolvedValue(detail('p1', 'voting', { my_vote: 'yes' }))
    await act(async () => voting.resolve({ data: {} }))
    expect(await screen.findByText(/you voted/i)).toBeInTheDocument()
  })

  it.each(['table', 'graph'])('shows the vote when a move from the %s is refused because it opened elsewhere', async (from) => {
    const { container } = await show('discussion')
    openTable()
    mockApi.updateSplitAssignments.mockRejectedValueOnce(refused)
    mockApi.getSplitProposal.mockResolvedValue(detail('p1', 'voting'))
    fireEvent.click(from === 'table' ? rowButton('Cy') : graphMove(container, 'ben'))
    expect(await screen.findByText('Community Vote — Proposed Split')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Move to/ })).not.toBeInTheDocument()
  })
})

// Codex round 2, finding 6: the lock opened before the panel had read what the last step left, so the next one could be
// taken on the old groups or cast a second vote.
describe('after a step, everything waits for the new detail', () => {
  const later = detail('p1', 'discussion', {
    assignments: ASSIGNMENTS.map((row) => (row.user_id === 'cy' ? { ...row, assigned_to: 'group_a' } : row)),
  })
  const steps = () => screen.getAllByRole('button').filter((b) => /^(Move to|Open Voting|Yes|No|Abstain|Execute)/.test(b.textContent ?? ''))
  const held = (count: number) => {
    expect(steps()).toHaveLength(count)
    for (const button of steps()) expect(button).toBeDisabled()
  }

  it('holds the moves, on the graph too, and the vote in a panel opened while a move was being saved', async () => {
    const [saving, reading] = [deferred(), deferred()]
    const first = await show('discussion')
    fireEvent.click(screen.getByRole('button', { name: /member assignments/i }))
    mockApi.updateSplitAssignments.mockReturnValueOnce(saving.promise)
    fireEvent.click(within(screen.getByText('Cy', { selector: 'td' }).closest('tr')!).getByRole('button'))
    first.unmount()
    const { container } = await show('discussion')
    fireEvent.click(screen.getByRole('button', { name: /member assignments/i }))
    fireEvent.click(nodeOf(container, 'cy'))
    mockApi.getSplitProposal.mockReturnValueOnce(reading.promise)
    await act(async () => saving.resolve({ data: [] }))
    held(6) // four rows, the graph's card and Open Voting, all still drawn from before the move
    for (const button of steps()) fireEvent.click(button)
    expect(mockApi.updateSplitAssignments).toHaveBeenCalledTimes(1)
    expect(mockApi.startSplitVote).not.toHaveBeenCalled()
    await act(async () => reading.resolve(later))
    expect(colorOf(container, 'cy')).toBe(BLUE)
    for (const button of steps()) expect(button).toBeEnabled()
  })

  it.each([
    ['voting', 'castSplitVote', 'Yes — Split', 3],
    ['approved', 'executeSplit', 'Execute Split', 1],
  ] as const)('holds the %s buttons, and keeps holding them while the new detail cannot be read', async (status, call, name, count) => {
    mockApi.getSplitProposal.mockResolvedValue(detail('p1', status))
    mockApi[call].mockRejectedValueOnce({ response: { data: { message: 'Timed out' } } })
    await show(status)
    mockApi.getSplitProposal.mockRejectedValueOnce(new Error('down'))
    fireEvent.click(screen.getByRole('button', { name }))
    expect(await screen.findByText(/could not be refreshed/i)).toBeInTheDocument()
    held(count)
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await settle()
    for (const button of steps()) expect(button).toBeEnabled()
  })
})

// Codex round 1, finding 5: an answer belongs to the panel that asked, not to whatever the page shows by then.
describe('answers that come back to a closed panel', () => {
  const onRefresh = jest.fn()
  beforeEach(() => onRefresh.mockReset())
  const STEPS: Array<[string, string, keyof typeof mockApi, () => void]> = [
    ['a vote', 'voting', 'castSplitVote', () => fireEvent.click(screen.getByRole('button', { name: 'Yes — Split' }))],
    ['a split', 'approved', 'executeSplit', () => fireEvent.click(screen.getByRole('button', { name: 'Execute Split' }))],
    ['the opening of the vote', 'discussion', 'startSplitVote', () => {
      fireEvent.click(screen.getByRole('button', { name: /member assignments/i }))
      fireEvent.click(screen.getByRole('button', { name: 'Open Voting' }))
    }],
  ]

  it.each(STEPS)('%s asks for no reload once another proposal is on screen, but the page hears of it', async (_what, status, call, press) => {
    mockApi.getSplitProposal.mockImplementation(async (_community: string, id: string) => detail(id, id === 'p1' ? status : 'discussion'))
    const answer = deferred()
    mockApi[call].mockReturnValueOnce(answer.promise)
    const view = await show(status, { onRefresh })
    press()
    view.rerender(<FissionTab community={community('A', 'p2', 'discussion')} currentUserId="ada" isAdmin onRefresh={onRefresh} />)
    await settle()
    const heard = jest.fn()
    const stop = onUnseenWrite(heard)
    await act(async () => answer.resolve({ data: {} }))
    stop()
    expect(onRefresh).not.toHaveBeenCalled()
    expect(screen.queryByText('Split Complete')).not.toBeInTheDocument()
    expect(heard).toHaveBeenCalledWith(writeKey('split', 'ada', 'A'))
  })

  it('a new proposal asks for no reload once its panel has closed', async () => {
    const answer = deferred()
    mockApi.createSplitProposal.mockReturnValueOnce(answer.promise)
    const view = render(<FissionTab community={{ id: 'A', name: 'A', active_split_proposal: null } as any} currentUserId="ada" isAdmin onRefresh={onRefresh} />)
    fireEvent.click(screen.getByRole('button', { name: 'Create Split Proposal' }))
    const [left, right] = screen.getAllByRole('textbox')
    fireEvent.change(left, { target: { value: 'North' } })
    fireEvent.change(right, { target: { value: 'South' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create Proposal' }))
    expect(screen.getByRole('button', { name: 'Creating…' })).toBeDisabled()
    view.unmount()
    await act(async () => answer.resolve({ data: {} }))
    expect(mockApi.createSplitProposal).toHaveBeenCalledWith('A', { group_a_name: 'North', group_b_name: 'South', rationale: '' })
    expect(onRefresh).not.toHaveBeenCalled()
  })

  it('keeps the newest graph when two reads of it answer out of order', async () => {
    const older = deferred()
    const newer = deferred()
    mockApi.getTrustGraph.mockReturnValueOnce(older.promise).mockReturnValueOnce(newer.promise)
    const view = await show('discussion')
    mockApi.getSplitProposal.mockResolvedValue(detail('p1', 'voting'))
    view.rerender(<FissionTab community={community('A', 'p1', 'voting')} currentUserId="ada" isAdmin onRefresh={onRefresh} />)
    await act(async () => newer.resolve({ data: GRAPH }))
    await act(async () => older.resolve({ data: { nodes: [person('zed', 'Zed, long gone')], links: [] } }))
    expect(names(view.container)).toEqual(['Ada (you)', 'Ben', 'Cy', 'Dee'])
  })
})

// Codex round 1, finding 7: the capture counted ids, so a second dot without one went unseen. This is the function it
// runs in the page, on the real renderer; only the boxes, which jsdom doesn't lay out, are made up.
describe('what the capture counts in the graph', () => {
  const box = (x: number, width: number) => ({ x, y: 0, width, height: 10, left: x, right: x + width, top: 0, bottom: 10 }) as DOMRect
  let widthOf: (svg: Element) => number
  beforeEach(() => {
    widthOf = (svg) => (svg.hasAttribute('width') ? 390 : 24)
    jest.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      return this.tagName.toLowerCase() === 'svg' ? box(0, widthOf(this)) : box(10, 10)
    })
  })
  afterEach(() => jest.restoreAllMocks())
  const drawn = (container: HTMLElement) => peopleDrawn([...container.querySelectorAll('svg')]).map((ids) => [...ids].sort())
  const graphOf = (container: HTMLElement) => container.querySelector<SVGSVGElement>('svg[width]')!
  const copyOf = (container: HTMLElement, id: string) => {
    const copy = nodeOf(container, id).cloneNode(true) as SVGGElement
    nodeOf(container, id).parentElement!.append(copy)
    return copy
  }
  /** A second svg on the page, `width` px wide. */
  const beside = (container: HTMLElement, width: number, html: string) => {
    const holder = document.createElement('div')
    holder.innerHTML = `<svg data-w="${width}">${html}</svg>`
    container.append(holder.firstChild!)
    const before = widthOf
    widthOf = (svg) => Number(svg.getAttribute('data-w') ?? before(svg))
  }
  const EVERYONE = ['ada', 'ben', 'cy', 'dee']

  it('reads each person once, rings and icons left out', async () => {
    const { container } = await show('voting')
    expect(container.querySelectorAll('circle.iso-ring').length).toBeGreaterThan(0)
    beside(container, 48, '<circle r="4"/><path d="M0 0"/>') // an icon
    expect(drawn(container)).toEqual([EVERYONE])
  })

  it('sees a second dot, with its id or without', async () => {
    const { container } = await show('voting')
    copyOf(container, 'ben')
    expect(drawn(container)[0]).toEqual(['ada', 'ben', 'ben', 'cy', 'dee'])
    copyOf(container, 'cy').removeAttribute('data-node-id')
    expect(drawn(container)[0]).toContain(null)
    const bare = document.createElementNS('http://www.w3.org/2000/svg', 'circle')
    graphOf(container).append(bare)
    expect(drawn(container)[0].filter((id) => id === null)).toHaveLength(2)
  })

  // Codex round 2, finding 9: only an svg of 200 px or more was looked at.
  it.each([
    ['199 px wide, with ids', 199, '<g data-node-id="ben"><circle r="4"/></g>', ['ben']],
    ['icon sized, with ids', 30, '<g data-node-id="ben"><circle r="4"/></g>', ['ben']],
    ['icon sized, with names but no ids', 30, '<g><title>Ben</title><circle r="4"/></g>', [null]],
    ['small, with bare dots', 60, '<circle r="4"/><circle r="4"/>', [null, null]],
  ])('sees a second graph %s', async (_what, width, html, ids) => {
    const { container } = await show('voting')
    beside(container, width, html)
    expect(drawn(container)).toEqual([EVERYONE, ids])
  })

  it.each([
    ['display', 'none'], ['visibility', 'hidden'], ['visibility', 'collapse'], ['opacity', '0'], ['opacity', '0.01'],
  ])('does not count a person who cannot be seen: %s %s, on them or around the graph', async (property, value) => {
    const { container } = await show('voting')
    nodeOf(container, 'ben').style.setProperty(property, value)
    expect(drawn(container)).toEqual([['ada', 'cy', 'dee']])
    graphOf(container).parentElement!.style.setProperty(property, value)
    expect(drawn(container)).toEqual([])
  })

  it('can leave out what is too narrow to photograph', async () => {
    const { container } = await show('voting')
    beside(container, 199, '<g data-node-id="ben"><circle r="4"/></g>')
    expect(peopleDrawn([...container.querySelectorAll('svg')], 200)).toHaveLength(1)
  })
})
