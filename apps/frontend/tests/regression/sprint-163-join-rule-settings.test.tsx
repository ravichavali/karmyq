/**
 * Sprint 163 PR A (BUG-149, BUG-152): the founder's Settings show and save the community's own join rule and cap, with
 * or without a configuration, and a configuration that this account may not read is quiet.
 */
import React from 'react'
import { act, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react'

const mockApi = {
  updateConfig: jest.fn(), getCommunity: jest.fn(), getNorms: jest.fn(), getConfig: jest.fn(), getSettings: jest.fn(),
}
jest.mock('@/lib/api', () => ({
  communityService: Object.fromEntries(['updateConfig', 'getCommunity', 'getNorms', 'getConfig', 'getSettings']
    .map((name) => [name, (...args: unknown[]) => (mockApi as any)[name](...args)])),
  reputationService: {
    getCommunityEvolutionStatus: jest.fn().mockResolvedValue({ data: { community_evolution_enabled: true } }),
    getCommunityEvolutionSummary: jest.fn().mockResolvedValue(null),
  },
  requestService: { getSchemas: jest.fn().mockResolvedValue({ data: { schemas: [] } }) },
  collectiveService: {},
}))
jest.mock('next/dynamic', () => () => require('@/components/CommunityConfigEditor').default)
jest.mock('@/hooks/usePlatformAdmin', () => ({ usePlatformAdmin: () => ({ platformAdmin: false }) }))
jest.mock('@/components/community/CommunityLinks', () => () => null)
jest.mock('@/components/providers/CollectiveCardRich', () => () => null)
jest.mock('@/components/providers/CollectiveDiscoveryPanel', () => () => null)
let mockAnswers: Record<string, unknown> = {}
jest.mock('@/components/CommunityTrustQuestionnaire', () => ({ onComplete }: any) => (
  <button onClick={() => onComplete(mockAnswers)}>Finish the questions</button>
))

import ProfileTab from '@/components/community/tabs/ProfileTab'
import { useCommunityData, type Community } from '@/hooks/useCommunityData'
import type { CommunityConfig } from '@/types/community-config'

const ID = 'community-1'
const FOUNDER = 'founder-1'
const community = (over: Partial<Community> = {}): Community => ({
  id: ID, name: 'Elm Street', description: '', current_members: 12, max_members: 60, access_type: 'public',
  creator_id: FOUNDER, status: 'active', ...over,
})
/** Its copies of the join rule and cap are wrong on purpose. */
const config = {
  community_id: ID, member_cap: 77, join_approval_required: true, visibility_mode: 'public', enabled_request_types: [],
  karma_split_helper: 60, karma_split_requestor: 40, karma_decay_half_life_days: 180, trust_depth_weight: 0.6,
  trust_breadth_weight: 0.4, trust_decay_half_life_days: 30, min_interactions_for_trust: 1,
  base_karma_pool_per_request: 100, trust_path_max_hops: 3, request_approval_required: true, new_member_karma_lockout_days: 7,
} as CommunityConfig

const reads = () => ({
  refetchCommunity: jest.fn().mockResolvedValue(undefined), refetchConfig: jest.fn().mockResolvedValue(undefined),
  refetchSettings: jest.fn().mockResolvedValue(undefined),
})
type Props = React.ComponentProps<typeof ProfileTab>
async function show(over: Partial<Props> = {}) {
  const refetch = reads()
  const props: Props = {
    section: 'settings', community: community(), config, settings: null, stats: null, communityCollectives: [],
    currentUser: { id: FOUNDER }, isAdmin: true, communityId: ID, refetchCommunityCollectives: jest.fn(),
    isCurrentVisit: () => true, ...refetch, ...over,
  }
  const view = render(<ProfileTab {...props} />)
  await screen.findByText('Community Trust Evolution')
  return { ...refetch, again: (next: Partial<Props>) => view.rerender(<ProfileTab {...props} {...next} />) }
}
const open = () => screen.getByRole('radio', { name: 'Open' })
const approval = () => screen.getByRole('radio', { name: 'Approval required' })
const cap = () => screen.getByLabelText('Maximum members')
const save = async () => {
  fireEvent.click(screen.getByRole('button', { name: 'Save Configuration' }))
  await act(async () => { await Promise.resolve() })
}

let consoleError: jest.SpyInstance
beforeEach(() => {
  Object.values(mockApi).forEach((fn) => fn.mockReset())
  mockApi.updateConfig.mockResolvedValue({})
  localStorage.setItem('user', JSON.stringify({ id: FOUNDER }))
  jest.spyOn(window, 'alert').mockImplementation(() => {})
  consoleError = jest.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => { jest.restoreAllMocks(); localStorage.clear() })

describe('the join rule and cap in Settings', () => {
  it('come from the community, not from the copies in its configuration', async () => {
    await show()
    expect(open()).toBeChecked()
    expect(cap()).toHaveValue(60)
  })

  it('are saved together with other changes in one request, and everything they show is read again', async () => {
    const { refetchCommunity, refetchConfig, refetchSettings } = await show()
    fireEvent.click(approval())
    fireEvent.change(cap(), { target: { value: '45' } })
    fireEvent.change(screen.getAllByRole('slider').at(-1)!, { target: { value: '0.4' } })
    await save()
    expect(mockApi.updateConfig.mock.calls).toEqual([[ID, { join_approval_required: true, member_cap: 45, feed_weight_recency: 0.4 }]])
    for (const read of [refetchCommunity, refetchConfig, refetchSettings]) expect(read).toHaveBeenCalledTimes(1)
  })

  it('can be saved when the community has no configuration', async () => {
    await show({ config: null })
    expect(screen.getByText(/configuration hasn.t loaded, or it has none yet/)).toBeInTheDocument()
    fireEvent.click(approval())
    await save()
    expect(mockApi.updateConfig).toHaveBeenCalledWith(ID, { join_approval_required: true })
  })

  it.each([[''], ['0'], ['151'], ['2.5']])('refuse a cap of "%s" before anything is sent', async (value) => {
    await show()
    fireEvent.change(cap(), { target: { value } })
    expect(screen.getByText('Choose a whole number from 1 to 150')).toBeInTheDocument()
    await save()
    expect(mockApi.updateConfig).not.toHaveBeenCalled()
  })

  it.each([[400, 400], [0, 0], [null, null]])('show an older cap of %p as it is, and leave it out of a save that is not about it', async (max_members, shown) => {
    await show({ community: community({ max_members }) })
    expect(cap()).toHaveValue(shown)
    expect(screen.getByText(/stays until you change it/)).toBeInTheDocument()
    fireEvent.click(approval())
    await save()
    expect(mockApi.updateConfig).toHaveBeenCalledWith(ID, { join_approval_required: true })
  })

  it('keep an edit through a reload that something else asked for', async () => {
    const { again } = await show()
    fireEvent.change(cap(), { target: { value: '45' } })
    again({ community: community({ access_type: 'private', current_members: 13 }) })
    expect(cap()).toHaveValue(45)
    expect(approval()).toBeChecked()
  })

  it('can’t be changed or saved from a community that could not be read again', async () => {
    await show({ communityOutdated: true })
    expect(cap()).toBeDisabled()
    expect(open()).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Save Configuration' })).toBeDisabled()
  })

  it('are only shown, not offered, to an admin who is not the founder', async () => {
    await show({ currentUser: { id: 'someone-else' }, community: community({ access_type: 'private' }), config: null })
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save Configuration' })).not.toBeInTheDocument()
    expect(screen.getByText('Join approval:').parentElement).toHaveTextContent('Required')
    expect(screen.getByText('Member cap:').parentElement).toHaveTextContent('60')
  })

  it('take what the setup questions propose, compared with the community’s own', async () => {
    mockAnswers = { join_approval_required: true, member_cap: 50, karma_split_helper: 80 }
    await show()
    fireEvent.click(screen.getByRole('button', { name: 'Revisit' }))
    fireEvent.click(screen.getByRole('button', { name: 'Finish the questions' }))
    expect(within(screen.getByText('Member Cap').closest('tr')!).getByText('60')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Apply All Changes' }))
    expect(approval()).toBeChecked()
    expect(cap()).toHaveValue(50)
    expect(mockApi.updateConfig).not.toHaveBeenCalled()
    await save()
    expect(mockApi.updateConfig).toHaveBeenCalledWith(ID, mockAnswers)
  })
})

it('offers no setting that nothing applies, in Settings or in the overview', async () => {
  const WITHDRAWN = /outsider|base karma|base pool|max hops|request approval|lockout|joining counts/i
  await show()
  for (const name of ['Visibility', 'Karma Mechanics', 'Trust Mechanics']) {
    const header = screen.getByRole('button', { name })
    if (!screen.queryByText(/Controls who can see/) || name !== 'Visibility') fireEvent.click(header)
    expect(document.body.textContent).not.toMatch(WITHDRAWN)
  }
  render(<ProfileTab {...({ section: 'overview', community: community({ access_type: 'private' }), config, settings: null, stats: null,
    communityCollectives: [], currentUser: { id: FOUNDER }, isAdmin: true, communityId: ID, refetchCommunityCollectives: jest.fn(), isCurrentVisit: () => true } as Props)} />)
  expect(document.body.textContent).not.toMatch(WITHDRAWN)
  expect(screen.getByText('12 / 60 members')).toBeInTheDocument()
  expect(screen.getByText('✓ Join approval required')).toBeInTheDocument()
})

describe('loading a configuration (BUG-149)', () => {
  beforeEach(() => {
    mockApi.getCommunity.mockResolvedValue({ data: community({ members: [] }) })
    mockApi.getNorms.mockResolvedValue({ data: { norms: [] } })
    mockApi.getSettings.mockResolvedValue({ data: { community_id: ID } })
  })
  it.each([401, 403, 404])('is quiet when the answer is %i, and shows no settings', async (status) => {
    mockApi.getConfig.mockRejectedValue({ response: { status } })
    const { result } = renderHook(() => useCommunityData(ID))
    await waitFor(() => expect(result.current.settings).not.toBeNull())
    expect(result.current.config).toBeNull()
    expect(consoleError).not.toHaveBeenCalled()
  })
  it('happens again after a join and after a leave, in the same visit', async () => {
    mockApi.getConfig.mockRejectedValueOnce({ response: { status: 403 } }).mockResolvedValueOnce({ data: { config } })
      .mockRejectedValueOnce({ response: { status: 403 } })
    const { result } = renderHook(() => useCommunityData(ID))
    await waitFor(() => expect(result.current.settings).not.toBeNull())
    expect(result.current.config).toBeNull()
    await act(() => result.current.refetchMembership())
    expect(result.current.config).toEqual(config)
    await act(() => result.current.refetchMembership())
    expect(result.current.config).toBeNull()
  })
  it('ignores the visitor’s refusal when it arrives after the member’s answer', async () => {
    let refuse!: (reason: unknown) => void
    mockApi.getConfig.mockReturnValueOnce(new Promise((_, no) => { refuse = no })).mockResolvedValueOnce({ data: { config } })
    const { result } = renderHook(() => useCommunityData(ID))
    await waitFor(() => expect(result.current.settings).not.toBeNull())
    await act(() => result.current.refetchMembership())
    await act(async () => refuse({ response: { status: 403 } }))
    expect(result.current.config).toEqual(config)
  })
})
