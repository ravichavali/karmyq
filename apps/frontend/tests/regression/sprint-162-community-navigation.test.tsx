/**
 * Sprint 162: the URL owns the community page's tab and Stewardship section, and everything the page loads
 * belongs to one community and one account.
 *
 * Before: `?tab=settings` and `?tab=fission` were rewritten to `?tab=stewardship`, the rewrite cleared the
 * section, and the link opened Decisions. A steward of two communities who switched between them on Stewardship
 * kept the first one's stats, trust, network figures, requests and collectives under the second one's name.
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { history, push, replace } from '../helpers/stateful-router'
import {
  STEWARDSHIP_SECTIONS, resolveCommunityLocation, resolveCommunityTab, resolveStewardshipSection,
} from '@/lib/communityTabs'

jest.mock('next/router', () => require('../helpers/stateful-router'))

const mockApi = {
  getCommunity: jest.fn(), getNorms: jest.fn(), getConfig: jest.fn(), getSettings: jest.fn(), getStats: jest.fn(),
  joinCommunity: jest.fn(), leaveCommunity: jest.fn(),
  getCommunityTrust: jest.fn(), getNetworkMetrics: jest.fn(), getRequests: jest.fn(), listCollectives: jest.fn(),
}
jest.mock('@/lib/api', () => {
  const call = (name: string) => (...args: unknown[]) => (mockApi as any)[name](...args)
  return {
    communityService: {
      getCommunity: call('getCommunity'), getNorms: call('getNorms'), getConfig: call('getConfig'),
      getSettings: call('getSettings'), getStats: call('getStats'),
      joinCommunity: call('joinCommunity'), leaveCommunity: call('leaveCommunity'),
    },
    reputationService: { getCommunityTrust: call('getCommunityTrust'), getNetworkMetrics: call('getNetworkMetrics') },
    requestService: { getRequests: call('getRequests') },
    collectiveService: { listCollectivesByCommunity: call('listCollectives') },
  }
})
jest.mock('@/hooks/useCommunityPulse', () => ({ useCommunityPulse: () => ({ pulse: null, loading: false }) }))
jest.mock('@/components/Layout', () => ({ __esModule: true, default: ({ children }: any) => <div>{children}</div> }))
jest.mock('@/components/ActivitiesTab', () => ({ __esModule: true, default: () => null }))
jest.mock('@/components/community/CommunityPulse', () => ({ __esModule: true, default: () => null }))
jest.mock('@/components/community/tabs/BrowseTab', () => ({ __esModule: true, default: () => <div data-testid="home-panel" /> }))
jest.mock('@/components/community/tabs/ActiveTab', () => ({ __esModule: true, default: () => <div data-testid="people-panel" /> }))
jest.mock('@/components/skills/FindASkillPanel', () => ({ __esModule: true, default: () => null }))
jest.mock('@/components/community/tabs/TrustGraphTab', () => ({ __esModule: true, default: () => null }))
jest.mock('@/components/community/tabs/InventoryTab', () => ({ __esModule: true, default: () => null }))
jest.mock('@/components/GovernanceTab', () => ({ __esModule: true, default: () => <div data-testid="decisions-panel" /> }))
const mockSplitProps: { onRefresh?: (how?: { unasked: true }) => Promise<void> } = {}
jest.mock('@/components/community/tabs/FissionTab', () => ({
  __esModule: true,
  default: ({ onRefresh, proposalId, onProposalChange }: any) => (mockSplitProps.onRefresh = onRefresh) && (
    <div data-testid="split-panel" data-proposal={proposalId}>
      <button onClick={onRefresh}>Refetch</button>
      <button onClick={() => onProposalChange()}>Current proposal</button>
    </div>
  ),
}))
const mockFusionProps: typeof mockSplitProps = {}
jest.mock('@/components/community/tabs/FusionTab', () => ({
  __esModule: true,
  default: ({ onRefresh, proposalId }: any) => (mockFusionProps.onRefresh = onRefresh) && <div data-testid="fusion-panel" data-proposal={proposalId} />,
}))
jest.mock('@/components/community/tabs/ProfileTab', () => ({
  __esModule: true,
  default: ({ section, settings }: any) => (
    <div data-testid={`${section}-panel`}>{settings?.community_id ?? 'no settings'}</div>
  ),
}))
jest.mock('@/components/community/StewardRequestsAdmin', () => ({
  __esModule: true,
  default: (p: any) => (
    <div data-testid="requests-panel">
      {JSON.stringify([p.stats, p.communityTrust, p.networkMetrics, p.communityRequests, p.loadingStats, p.loadingTrust, p.loadingRequests])}
    </div>
  ),
}))

import { clearAuthSession, setAuthSession } from '@/lib/session'
import CommunityDetailPage from '../../src/pages/communities/[id]'
import CommunityAdminRedirect from '../../src/pages/communities/[id]/admin'

const STEWARD = { id: 'steward', name: 'Steward', communities: [] }
const row = (role: string, status = 'active') => ({ id: `row-${role}`, user_id: STEWARD.id, user_name: 'Steward', role, status, joined_at: '2026-01-01' })
const community = (id: string, members: unknown[] = [row('admin')]) => ({
  id, name: `Community ${id}`, description: '', current_members: 3, max_members: 150, access_type: 'public',
  status: 'active', members, active_split_proposal: null, active_fusion_proposal: null,
})
function deferred<T = any>() {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no })
  return { promise, resolve, reject }
}
const settle = () => act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve() })
const section = (name: string) => screen.getByRole('button', { name: new RegExp(`^${name}`) })
const open = async (query: Record<string, string>) => {
  history.reset(query)
  const view = render(<CommunityDetailPage />)
  await settle()
  return view
}

beforeEach(() => {
  Object.values(mockApi).forEach((fn) => fn.mockReset())
  localStorage.clear()
  localStorage.setItem('token', 'not-a-decodable-jwt')
  localStorage.setItem('user', JSON.stringify(STEWARD))
  mockApi.getCommunity.mockImplementation(async (id: string) => ({ data: community(id) }))
  mockApi.getNorms.mockResolvedValue({ data: { norms: [] } })
  mockApi.getConfig.mockImplementation(async (id: string) => ({ data: { config: { community_id: id } } }))
  mockApi.getSettings.mockImplementation(async (id: string) => ({ data: { community_id: id } }))
  mockApi.getStats.mockImplementation(async (id: string) => ({ data: { stats: id } }))
  mockApi.getCommunityTrust.mockImplementation(async (id: string) => ({ data: { trust: id } }))
  mockApi.getNetworkMetrics.mockImplementation(async (id: string) => ({ data: { network: id } }))
  mockApi.getRequests.mockImplementation(async ({ community_id }: any) => ({ data: [{ request: community_id }] }))
  mockApi.listCollectives.mockImplementation(async (id: string) => ({ data: [{ collective: id }] }))
  jest.spyOn(window, 'alert').mockImplementation(() => {})
  jest.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => jest.restoreAllMocks())

describe('deep links keep their section', () => {
  it.each([
    ['settings', 'settings'], ['config', 'settings'], ['links', 'settings'],
    ['fission', 'split'], ['fusion', 'fusion'], ['governance', 'decisions'],
    ['providers', 'providers'], ['stats', 'requests'], ['insights', 'requests'], ['export', 'requests'],
  ])('?tab=%s opens %s and rewrites the URL once', async (tab, expected) => {
    await open({ id: 'A', tab, from: 'mail' })
    expect(screen.getByTestId(`${expected}-panel`)).toBeInTheDocument()
    expect(history.current()).toEqual({ id: 'A', tab: 'stewardship', section: expected, from: 'mail' })
    expect(replace).toHaveBeenCalledTimes(1)
    expect(push).not.toHaveBeenCalled()
    expect(history.length()).toBe(1)
  })

  it('opens the canonical link after a reload without rewriting it', async () => {
    await open({ id: 'A', tab: 'stewardship', section: 'split' })
    expect(screen.getByTestId('split-panel')).toBeInTheDocument()
    expect(replace).not.toHaveBeenCalled()
  })

  it('covers every section that the tab offers', () => {
    for (const name of STEWARDSHIP_SECTIONS) {
      expect(resolveCommunityLocation('stewardship', name)).toEqual({ tab: 'stewardship', section: name })
    }
  })

  it.each([
    [{ tab: 'stewardship', section: 'nonsense' }, { tab: 'stewardship' }, 'decisions-panel'],
    [{ tab: 'stewardship', section: 'fission' }, { tab: 'stewardship', section: 'split' }, 'split-panel'],
    [{ tab: 'settings', section: 'nonsense' }, { tab: 'stewardship', section: 'settings' }, 'settings-panel'],
    [{ tab: 'people', section: 'split' }, { tab: 'people' }, 'people-panel'],
    [{ tab: 'nonsense' }, { tab: 'home' }, 'home-panel'],
    [{ tab: 'constructor' }, { tab: 'home' }, 'home-panel'],
    [{ section: 'split' }, { tab: 'home' }, 'home-panel'],
  ])('normalizes %j', async (query, canonical, panel) => {
    await open({ id: 'A', ...query } as Record<string, string>)
    expect(screen.getByTestId(panel)).toBeInTheDocument()
    expect(history.current()).toEqual({ id: 'A', ...canonical })
  })

  it('never resolves an inherited object key to a tab or a section', () => {
    for (const raw of ['constructor', 'toString', '__proto__']) {
      expect(resolveCommunityTab(raw)).toBe('home')
      expect(resolveStewardshipSection(raw)).toBeUndefined()
      expect(resolveCommunityLocation('stewardship', raw)).toEqual({ tab: 'stewardship' })
    }
  })

  it('reads the first value when the query repeats a key', () => {
    expect(resolveCommunityLocation(['fission', 'people'], undefined)).toEqual({ tab: 'stewardship', section: 'split' })
  })
})

describe('navigation', () => {
  it('pushes one entry per click, and Back and Forward follow them', async () => {
    await open({ id: 'A' })
    fireEvent.click(screen.getByRole('button', { name: 'Stewardship' }))
    fireEvent.click(section('Split'))
    fireEvent.click(section('Settings'))
    expect(screen.getByTestId('settings-panel')).toBeInTheDocument()
    expect(history.length()).toBe(4)
    act(() => history.back())
    expect(screen.getByTestId('split-panel')).toBeInTheDocument()
    act(() => history.back())
    expect(screen.getByTestId('decisions-panel')).toBeInTheDocument()
    act(() => history.back())
    expect(screen.getByTestId('home-panel')).toBeInTheDocument()
    act(() => { history.forward(); history.forward() })
    expect(screen.getByTestId('split-panel')).toBeInTheDocument()
  })

  it('drops the section outside Stewardship and keeps other query values', async () => {
    await open({ id: 'A', tab: 'stewardship', section: 'split', from: 'mail' })
    fireEvent.click(screen.getByRole('button', { name: 'People' }))
    expect(history.current()).toEqual({ id: 'A', tab: 'people', from: 'mail' })
  })

  it('adds no entry for a click on what is already open, and never scrolls to the top', async () => {
    await open({ id: 'A' })
    fireEvent.click(screen.getByRole('button', { name: 'Home' }))
    expect(push).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Stewardship' }))
    fireEvent.click(section('Decisions'))
    fireEvent.click(screen.getByRole('button', { name: 'Stewardship' }))
    expect(push).toHaveBeenCalledTimes(1)
    expect(push.mock.calls[0][2]).toEqual({ shallow: true, scroll: false })
  })

  it('opens Split from the size notice, not Decisions', async () => {
    mockApi.getCommunity.mockImplementation(async (id: string) => ({ data: { ...community(id), size_alert: 'urgent_split' } }))
    await open({ id: 'A' })
    fireEvent.click(screen.getByRole('button', { name: /split/i }))
    expect(screen.getByTestId('split-panel')).toBeInTheDocument()
    expect(history.current()).toEqual({ id: 'A', tab: 'stewardship', section: 'split' })
  })

  it('stays on Split through Settings and a reload, and keeps the panel open while the reload is on its way', async () => {
    await open({ id: 'A', tab: 'settings' })
    fireEvent.click(section('Split'))
    const panel = screen.getByTestId('split-panel')
    const again = deferred()
    mockApi.getCommunity.mockReturnValueOnce(again.promise)
    fireEvent.click(screen.getByRole('button', { name: 'Refetch' }))
    expect(screen.getByTestId('split-panel')).toBe(panel)
    await act(async () => again.resolve({ data: { ...community('A'), name: 'Community A, renamed' } }))
    expect(screen.getByTestId('split-panel')).toBe(panel)
    expect(screen.getByText('Community A, renamed')).toBeInTheDocument()
  })

  it('shows the answer, not the page, when a reload finds the community closed to this account', async () => {
    await open({ id: 'A', tab: 'stewardship', section: 'split' })
    mockApi.getCommunity.mockRejectedValueOnce({ response: { status: 403, data: { message: 'Members only' } } })
    fireEvent.click(screen.getByRole('button', { name: 'Refetch' }))
    await settle()
    expect(screen.getByRole('alert')).toHaveTextContent('Members only')
    expect(screen.queryByTestId('split-panel')).not.toBeInTheDocument()
  })

  it('forwards the section and other values through the old admin page', async () => {
    history.reset({ id: 'A', tab: 'stewardship', section: 'split', from: 'mail' }, '/communities/[id]/admin')
    render(<CommunityAdminRedirect />)
    await settle()
    expect(replace).toHaveBeenCalledWith({
      pathname: '/communities/[id]', query: { id: 'A', tab: 'stewardship', section: 'split', from: 'mail' },
    })
  })
})

/** Sprint 163: a notice names its proposal, so an old one opens its own vote and not the community's next one. */
describe('a notice link to one proposal', () => {
  const PROPOSAL = '30000000-0000-4000-8000-000000000001'
  const asMember = () => mockApi.getCommunity.mockImplementation(async (id: string) => ({ data: community(id, [row('member')]) }))

  it.each(['split', 'fusion'])('opens that %s for a member, though the community names none now, and keeps the URL', async (name) => {
    asMember()
    await open({ id: 'A', tab: 'stewardship', section: name, proposal: PROPOSAL, from: 'notice' })
    expect(screen.getByTestId(`${name}-panel`)).toHaveAttribute('data-proposal', PROPOSAL)
    expect(replace).not.toHaveBeenCalled()
  })

  it('keeps the proposal when a legacy tab names its section', async () => {
    await open({ id: 'A', tab: 'fission', proposal: PROPOSAL })
    expect(screen.getByTestId('split-panel')).toHaveAttribute('data-proposal', PROPOSAL)
    expect(history.current()).toEqual({ id: 'A', tab: 'stewardship', section: 'split', proposal: PROPOSAL })
  })

  it.each([
    [{ tab: 'stewardship', section: 'split', proposal: '../../admin' }, { tab: 'stewardship', section: 'split' }],
    [{ tab: 'stewardship', section: 'split', proposal: '' }, { tab: 'stewardship', section: 'split' }],
    [{ tab: 'stewardship', section: 'settings', proposal: PROPOSAL }, { tab: 'stewardship', section: 'settings' }],
    [{ tab: 'stewardship', proposal: PROPOSAL }, { tab: 'stewardship' }],
    [{ tab: 'people', proposal: PROPOSAL }, { tab: 'people' }],
    [{ proposal: PROPOSAL }, { tab: 'home' }],
  ])('drops a proposal that is no id, or is outside Split and Fusion: %j', async (query, canonical) => {
    await open({ id: 'A', from: 'notice', ...query } as Record<string, string>)
    expect(history.current()).toEqual({ id: 'A', from: 'notice', ...canonical })
    expect(replace).toHaveBeenCalledTimes(1)
  })

  it('leaves the proposal behind with its section or tab, and Back returns to it', async () => {
    await open({ id: 'A', tab: 'stewardship', section: 'split', proposal: PROPOSAL, from: 'notice' })
    fireEvent.click(section('Fusion'))
    expect(history.current()).toEqual({ id: 'A', tab: 'stewardship', section: 'fusion', from: 'notice' })
    expect(screen.getByTestId('fusion-panel')).not.toHaveAttribute('data-proposal')
    act(() => history.back())
    expect(screen.getByTestId('split-panel')).toHaveAttribute('data-proposal', PROPOSAL)
    fireEvent.click(screen.getByRole('button', { name: 'People' }))
    expect(history.current()).toEqual({ id: 'A', tab: 'people', from: 'notice' })
  })

  it('goes from the linked proposal to the community\'s own', async () => {
    await open({ id: 'A', tab: 'stewardship', section: 'split', proposal: PROPOSAL })
    fireEvent.click(screen.getByRole('button', { name: 'Current proposal' }))
    expect(history.current()).toEqual({ id: 'A', tab: 'stewardship', section: 'split' })
    expect(screen.getByTestId('split-panel')).not.toHaveAttribute('data-proposal')
    expect(history.length()).toBe(2)
  })

  it.each([['split', mockSplitProps], ['fusion', mockFusionProps]])(
    'keeps the %s panel when the read it asked for by itself can\'t reach the server',
    async (name, props) => {
      await open({ id: 'A', tab: 'stewardship', section: name })
      const panel = screen.getByTestId(`${name}-panel`)
      mockApi.getCommunity.mockRejectedValueOnce(new Error('Network Error'))
      await act(async () => { await props.onRefresh!({ unasked: true }) })
      expect(screen.getByTestId(`${name}-panel`)).toBe(panel)
      expect(screen.getByText(/out of date/)).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
      await settle()
      expect(screen.queryByText(/out of date/)).not.toBeInTheDocument()
    },
  )

  it('shows a member the section again to read how the last vote ended', async () => {
    mockApi.getCommunity.mockImplementation(async (id: string) => ({
      data: { ...community(id, [row('member')]), recent_split_proposal: { id: PROPOSAL, status: 'rejected' } },
    }))
    await open({ id: 'A', tab: 'stewardship' })
    fireEvent.click(section('Split'))
    expect(screen.getByTestId('split-panel')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Fusion/ })).not.toBeInTheDocument()
  })
})

describe('access', () => {
  it('waits for the member list before it shows a protected section', async () => {
    const members = deferred()
    mockApi.getCommunity.mockReturnValue(members.promise)
    await open({ id: 'A', tab: 'settings' })
    expect(screen.queryByTestId('settings-panel')).not.toBeInTheDocument()
    expect(screen.queryByTestId('decisions-panel')).not.toBeInTheDocument()
    expect(mockApi.getStats).not.toHaveBeenCalled()
    await act(async () => members.resolve({ data: community('A') }))
    expect(screen.getByTestId('settings-panel')).toBeInTheDocument()
    expect(screen.queryByTestId('decisions-panel')).not.toBeInTheDocument()
  })

  it.each(['settings', 'providers', 'requests', 'split', 'fusion'])('shows a plain member Decisions for %s', async (name) => {
    mockApi.getCommunity.mockImplementation(async (id: string) => ({ data: community(id, [row('member')]) }))
    await open({ id: 'A', tab: 'stewardship', section: name })
    expect(screen.getByTestId('decisions-panel')).toBeInTheDocument()
    expect(screen.queryByTestId(`${name}-panel`)).not.toBeInTheDocument()
    expect(mockApi.getStats).not.toHaveBeenCalled()
  })

  it('shows a non-member no Stewardship and fetches none of its data', async () => {
    mockApi.getCommunity.mockImplementation(async (id: string) => ({ data: community(id, []) }))
    await open({ id: 'A', tab: 'settings' })
    expect(screen.queryByTestId('settings-panel')).not.toBeInTheDocument()
    expect(screen.queryByTestId('decisions-panel')).not.toBeInTheDocument()
    for (const name of ['getStats', 'getCommunityTrust', 'getNetworkMetrics', 'getRequests', 'listCollectives'] as const) {
      expect(mockApi[name]).not.toHaveBeenCalled()
    }
  })
})

describe('switching community on Stewardship', () => {
  const panel = () => screen.getByTestId('requests-panel').textContent!
  const openRequests = () => open({ id: 'A', tab: 'stewardship', section: 'requests' })
  const visitB = () => act(async () => history.visit({ id: 'B', tab: 'stewardship', section: 'requests' }))

  it('loads every B figure for an administrator of both', async () => {
    await openRequests()
    expect(panel()).toContain('"stats":"A"')
    await visitB()
    await settle()
    expect(panel()).not.toContain('"A"')
    for (const key of ['stats', 'trust', 'network', 'request']) expect(panel()).toContain(`"${key}":"B"`)
    expect(mockApi.listCollectives).toHaveBeenCalledWith('B')
  })

  it('reads as loading during the switch, never as A and never as not found', async () => {
    await openRequests()
    const slow = deferred()
    mockApi.getCommunity.mockReturnValueOnce(slow.promise)
    await visitB()
    expect(screen.getByText('Loading...')).toBeInTheDocument()
    expect(screen.queryByText('Community not found')).not.toBeInTheDocument()
    expect(screen.queryByText('Community A')).not.toBeInTheDocument()
    await act(async () => slow.resolve({ data: community('B') }))
    expect(screen.getByTestId('requests-panel')).toBeInTheDocument()
  })

  it('shows no A figure when every B figure fails', async () => {
    await openRequests()
    for (const name of ['getStats', 'getCommunityTrust', 'getNetworkMetrics', 'getRequests', 'listCollectives', 'getNorms', 'getConfig', 'getSettings'] as const) {
      mockApi[name].mockRejectedValue(new Error('down'))
    }
    await visitB()
    await settle()
    expect(JSON.parse(panel())).toEqual([null, null, null, [], false, false, false])
  })

  it('shows the B error, not A, when B itself fails to load', async () => {
    await openRequests()
    mockApi.getCommunity.mockRejectedValue({ response: { data: { message: 'No access to B' } } })
    await visitB()
    await settle()
    expect(screen.getByRole('alert')).toHaveTextContent('No access to B')
    expect(screen.queryByText('Community A')).not.toBeInTheDocument()
  })

  it('discards A results, failures and loading flags that arrive after the switch', async () => {
    const late = { stats: deferred(), trust: deferred(), network: deferred(), requests: deferred() }
    mockApi.getStats.mockReturnValueOnce(late.stats.promise)
    mockApi.getCommunityTrust.mockReturnValueOnce(late.trust.promise)
    mockApi.getNetworkMetrics.mockReturnValueOnce(late.network.promise)
    mockApi.getRequests.mockReturnValueOnce(late.requests.promise)
    await openRequests()
    const slowB = deferred()
    mockApi.getStats.mockReturnValueOnce(slowB.promise)
    await visitB()
    await settle()
    await act(async () => {
      late.stats.resolve({ data: { stats: 'A' } })
      late.trust.resolve({ data: { trust: 'A' } })
      late.network.resolve({ data: { network: 'A' } })
      late.requests.reject(new Error('late failure'))
    })
    expect(panel()).not.toContain('"A"')
    expect(panel()).toContain('"request":"B"')
    expect(JSON.parse(panel())[4]).toBe(true) // B's stats are still loading; A's late answer must not end that
    await act(async () => slowB.resolve({ data: { stats: 'B' } }))
    expect(JSON.parse(panel())[0]).toEqual({ stats: 'B' })
  })

  it('keeps the newest answer when A is opened, left and opened again', async () => {
    const first = deferred()
    mockApi.getStats.mockReturnValueOnce(first.promise)
    await openRequests()
    await visitB()
    await settle()
    mockApi.getStats.mockResolvedValueOnce({ data: { stats: 'A, new' } })
    await act(async () => history.back())
    await settle()
    await act(async () => first.resolve({ data: { stats: 'A, old' } }))
    expect(JSON.parse(panel())[0]).toEqual({ stats: 'A, new' })
  })
})

describe('a refetch kept from an earlier community', () => {
  it('sends nothing and changes nothing once the page has moved on', async () => {
    await open({ id: 'A', tab: 'stewardship', section: 'split' })
    const refetchA = mockSplitProps.onRefresh!
    await act(async () => history.visit({ id: 'B', tab: 'stewardship', section: 'split' }))
    await settle()
    mockApi.getCommunity.mockClear()
    await act(async () => { await refetchA() })
    expect(mockApi.getCommunity).not.toHaveBeenCalled()
    expect(screen.getByTestId('split-panel')).toBeInTheDocument()
  })
})

// Codex round 1, finding 1: the scope reads the same on the way back, so it cannot tell the second visit from the first.
describe('leaving a community and coming back to it', () => {
  const leaveAndReturn = async (query: Record<string, string>) => {
    await act(async () => history.visit({ id: 'B' }))
    await settle()
    await act(async () => history.visit(query))
  }
  const REQUESTS = { id: 'A', tab: 'stewardship', section: 'requests' }

  it('drops every answer that the first visit sent for, and asks again', async () => {
    const first = {
      getStats: deferred(), getCommunityTrust: deferred(), getNetworkMetrics: deferred(), getRequests: deferred(),
    }
    for (const [name, { promise }] of Object.entries(first)) (mockApi as any)[name].mockReturnValueOnce(promise)
    await open(REQUESTS)
    // Back on Home, where nothing asks for these four again and moves their turn on.
    await leaveAndReturn({ id: 'A' })
    await settle()
    await act(async () => {
      first.getStats.resolve({ data: { stats: 'A, first visit' } })
      first.getCommunityTrust.resolve({ data: { trust: 'A, first visit' } })
      first.getNetworkMetrics.resolve({ data: { network: 'A, first visit' } })
      first.getRequests.resolve({ data: [{ request: 'A, first visit' }] })
    })
    fireEvent.click(screen.getByRole('button', { name: 'Stewardship' }))
    fireEvent.click(section('Steward requests'))
    await settle()
    const panel = screen.getByTestId('requests-panel').textContent!
    expect(panel).not.toContain('first visit')
    for (const key of ['stats', 'trust', 'network', 'request']) expect(panel).toContain(`"${key}":"A"`)
  })

  it('reads as loading until its own answer, even when the other community never answered', async () => {
    await open({ id: 'A' })
    const again = deferred()
    for (const name of ['getCommunity', 'getNorms', 'getConfig', 'getSettings'] as const) {
      mockApi[name].mockImplementation((id: string) => (name === 'getCommunity' && id === 'A' ? again.promise : new Promise(() => {})))
    }
    await leaveAndReturn({ id: 'A' })
    expect(screen.getByText('Loading...')).toBeInTheDocument()
    await act(async () => again.resolve({ data: community('A') }))
    expect(screen.getByTestId('home-panel')).toBeInTheDocument()
  })

  it('does nothing for a refetch kept from the first visit', async () => {
    await open({ id: 'A', tab: 'stewardship', section: 'split' })
    const refetch = mockSplitProps.onRefresh!
    await leaveAndReturn({ id: 'A', tab: 'stewardship', section: 'split' })
    await settle()
    mockApi.getCommunity.mockClear()
    await act(async () => { await refetch() })
    expect(mockApi.getCommunity).not.toHaveBeenCalled()
  })

  it('reads the community again, without a message, when a join from the first visit is done', async () => {
    mockApi.getCommunity.mockImplementation(async (id: string) => ({ data: community(id, []) }))
    const joining = deferred()
    mockApi.joinCommunity.mockReturnValueOnce(joining.promise)
    await open({ id: 'A' })
    fireEvent.click(screen.getByRole('button', { name: /join community/i }))
    await leaveAndReturn({ id: 'A' })
    await settle()
    mockApi.getCommunity.mockImplementation(async (id: string) => ({ data: community(id) }))
    await act(async () => joining.resolve({ data: {} }))
    await settle()
    expect(screen.queryByRole('button', { name: /join community/i })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Stewardship' })).toBeInTheDocument()
    expect(window.alert).not.toHaveBeenCalled()
  })
})

describe('switching account', () => {
  it('drops the first account data and loads the second account when another tab signs in', async () => {
    await open({ id: 'A', tab: 'stewardship', section: 'settings' })
    expect(screen.getByTestId('settings-panel')).toBeInTheDocument()
    const slow = deferred()
    mockApi.getCommunity.mockReturnValueOnce(slow.promise)
    await act(async () => {
      localStorage.setItem('user', JSON.stringify({ id: 'other', name: 'Other', communities: [] }))
      window.dispatchEvent(new StorageEvent('storage', { key: 'user' }))
    })
    expect(screen.getByText('Loading...')).toBeInTheDocument()
    expect(screen.queryByTestId('settings-panel')).not.toBeInTheDocument()
    await act(async () => slow.resolve({ data: community('A') }))
    expect(screen.queryByTestId('settings-panel')).not.toBeInTheDocument() // the other account is not in A
  })

  it('does not commit an answer fetched for the account that has since signed out', async () => {
    const slow = deferred()
    mockApi.getCommunity.mockReturnValueOnce(slow.promise)
    await open({ id: 'A', tab: 'stewardship', section: 'settings' })
    mockApi.getCommunity.mockResolvedValue({ data: community('A', []) })
    localStorage.setItem('user', JSON.stringify({ id: 'other', name: 'Other', communities: [] }))
    await act(async () => slow.resolve({ data: community('A') }))
    await settle()
    expect(screen.queryByTestId('settings-panel')).not.toBeInTheDocument()
    expect(mockApi.getCommunity).toHaveBeenCalledTimes(2)
  })
})

describe('joining and leaving', () => {
  beforeEach(() => mockApi.getCommunity.mockImplementation(async (id: string) => ({ data: community(id, []) })))

  it('does not act on B when a join of A answers after the switch', async () => {
    const joining = deferred()
    mockApi.joinCommunity.mockReturnValueOnce(joining.promise)
    await open({ id: 'A' })
    fireEvent.click(screen.getByRole('button', { name: /join community/i }))
    await act(async () => history.visit({ id: 'B' }))
    await settle()
    expect(screen.getByRole('button', { name: /join community/i })).toBeEnabled()
    push.mockClear()
    await act(async () => joining.resolve({ data: {} }))
    expect(push).not.toHaveBeenCalled()
    expect(window.alert).not.toHaveBeenCalled()
    expect(mockApi.getCommunity.mock.calls.filter(([id]) => id === 'A')).toHaveLength(1)
  })

  it('keeps A busy while its join is on its way, even after a join of B', async () => {
    const joins = [deferred(), deferred()]
    mockApi.joinCommunity.mockImplementation((id: string) => joins[id === 'A' ? 0 : 1].promise)
    await open({ id: 'A' })
    fireEvent.click(screen.getByRole('button', { name: /join community/i }))
    await act(async () => history.visit({ id: 'B' }))
    await settle()
    fireEvent.click(screen.getByRole('button', { name: /join community/i }))
    await act(async () => history.visit({ id: 'A' }))
    await settle()
    expect(screen.getByRole('button', { name: /join/i })).toBeDisabled()
    await act(async () => joins[0].resolve({ data: {} }))
    await settle()
    expect(screen.getByRole('button', { name: /join/i })).toBeEnabled()
    await act(async () => joins[1].resolve({ data: {} }))
  })

  it('still tells the same account, by name, that a join of A failed after the switch', async () => {
    const joining = deferred()
    mockApi.joinCommunity.mockReturnValueOnce(joining.promise)
    await open({ id: 'A' })
    fireEvent.click(screen.getByRole('button', { name: /join community/i }))
    await act(async () => history.visit({ id: 'B' }))
    await act(async () => joining.reject({ response: { data: { message: 'Community is full' } } }))
    expect(window.alert).toHaveBeenCalledWith('Community A: Community is full')
  })

  it("never writes one account's token over another account's session", async () => {
    const joining = deferred()
    mockApi.joinCommunity.mockReturnValueOnce(joining.promise)
    await open({ id: 'A' })
    fireEvent.click(screen.getByRole('button', { name: /join community/i }))
    localStorage.setItem('user', JSON.stringify({ id: 'other', communities: [] }))
    localStorage.setItem('token', 'other-token')
    await act(async () => joining.resolve({ data: { token: 'steward-token' } }))
    expect(localStorage.getItem('token')).toBe('other-token')
  })

  // Codex round 2, finding 2: the same person again is the same visit, so only the sign-in tells the two apart.
  it('reads the community again, and does nothing else, when a join answers after signing out and in again', async () => {
    const joining = deferred()
    mockApi.joinCommunity.mockReturnValueOnce(joining.promise)
    await open({ id: 'A' })
    fireEvent.click(screen.getByRole('button', { name: /join community/i }))
    await settle() // it has been sent
    clearAuthSession()
    setAuthSession({ token: 'second-sign-in', user: STEWARD })
    push.mockClear()
    await act(async () => joining.resolve({ data: { token: 'first-sign-in' } }))
    await settle()
    expect(localStorage.getItem('token')).toBe('second-sign-in')
    expect(push).not.toHaveBeenCalled() // a first join would open /welcome
    expect(sessionStorage.getItem('karmyq_arrival')).toBeNull()
    expect(window.alert).not.toHaveBeenCalled()
    expect(mockApi.getCommunity).toHaveBeenCalledTimes(2)
  })

  // Codex round 3, finding 1: the answer came in time, and the sign-in changed while the page read the community again.
  describe.each([
    ['join', () => community('A', []), /join community/i, 'joinCommunity', /^Successfully joined/],
    ['leave', () => community('A', [row('member')]), /leave/i, 'leaveCommunity', /^Successfully left/],
  ] as const)('a %s that worked', (_what, before, button, call, message) => {
    const changeAndHoldTheReload = async () => {
      localStorage.setItem('karmyq_onboarded:' + STEWARD.id, '1') // not a first join, which would open /welcome
      jest.spyOn(window, 'confirm').mockReturnValue(true)
      mockApi.getCommunity.mockResolvedValueOnce({ data: before() })
      await open({ id: 'A' })
      const reading = deferred()
      mockApi.getCommunity.mockReturnValueOnce(reading.promise)
      mockApi[call].mockResolvedValueOnce({ data: {} })
      fireEvent.click(screen.getByRole('button', { name: button }))
      await settle()
      expect(window.alert).not.toHaveBeenCalled()
      return async () => { await act(async () => reading.resolve({ data: before() })); await settle() }
    }

    it('says so after the reload', async () => {
      const finish = await changeAndHoldTheReload()
      await finish()
      expect(window.alert).toHaveBeenCalledWith(expect.stringMatching(message))
    })

    it('says nothing to a sign-in that began during the reload, even of the same person', async () => {
      const finish = await changeAndHoldTheReload()
      clearAuthSession()
      setAuthSession({ token: 'second-sign-in', user: STEWARD })
      await finish()
      expect(window.alert).not.toHaveBeenCalled()
    })
  })

  it('offers no membership change, and says why, while what a join changed cannot be read', async () => {
    const joining = deferred()
    mockApi.joinCommunity.mockReturnValueOnce(joining.promise)
    await open({ id: 'A' })
    fireEvent.click(screen.getByRole('button', { name: /join community/i }))
    await act(async () => history.visit({ id: 'B' }))
    await act(async () => history.visit({ id: 'A' }))
    await settle()
    mockApi.getCommunity.mockRejectedValueOnce(new Error('Network Error'))
    await act(async () => joining.resolve({ data: {} }))
    await settle()
    expect(screen.getByRole('alert')).toHaveTextContent(/could not be refreshed/)
    expect(screen.getByRole('button', { name: /join community/i })).toBeDisabled()
    mockApi.getCommunity.mockResolvedValueOnce({ data: community('A', [row('member')]) })
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await settle()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /leave/i })).toBeEnabled()
  })

  it('keeps Join disabled until the page has read what a join from an earlier visit changed', async () => {
    const joining = deferred()
    const reading = deferred()
    mockApi.joinCommunity.mockReturnValueOnce(joining.promise)
    await open({ id: 'A' })
    fireEvent.click(screen.getByRole('button', { name: /join community/i }))
    await act(async () => history.visit({ id: 'B' }))
    await act(async () => history.visit({ id: 'A' }))
    await settle()
    mockApi.getCommunity.mockReturnValueOnce(reading.promise)
    await act(async () => joining.resolve({ data: {} }))
    expect(screen.getByRole('button', { name: /join/i })).toBeDisabled()
    await act(async () => reading.resolve({ data: community('A', [row('member')]) }))
    expect(screen.queryByRole('button', { name: /join community/i })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /leave/i })).toBeEnabled()
  })
})
