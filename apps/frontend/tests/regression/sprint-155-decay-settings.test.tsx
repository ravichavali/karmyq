import React from 'react'
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react'
import ProfileTab from '@/components/community/tabs/ProfileTab'
import { useCommunityData } from '@/hooks/useCommunityData'

const mockUpdateSettings = jest.fn()
const mockUpdateConfig = jest.fn()
const mockGetSettings = jest.fn()
jest.mock('@/lib/api', () => ({
  communityService: {
    updateSettings: (...args: unknown[]) => mockUpdateSettings(...args),
    updateConfig: (...args: unknown[]) => mockUpdateConfig(...args),
    getSettings: (...args: unknown[]) => mockGetSettings(...args),
    getCommunity: jest.fn().mockResolvedValue({ data: {} }),
    getNorms: jest.fn().mockResolvedValue({ data: [] }),
    getConfig: jest.fn().mockRejectedValue({ response: { status: 404 } }),
  },
  reputationService: {
    getCommunityEvolutionStatus: jest.fn().mockResolvedValue({ data: {} }),
    getCommunityEvolutionSummary: jest.fn().mockResolvedValue(null),
  },
}))
jest.mock('next/dynamic', () => () => () => null)
jest.mock('@/components/community/CommunityLinks', () => () => null)
jest.mock('@/components/providers/CollectiveCardRich', () => () => null)
jest.mock('@/components/providers/CollectiveDiscoveryPanel', () => () => null)
jest.mock('@/components/CommunityTrustQuestionnaire', () => () => null)
jest.mock('@/components/TrustModelDiff', () => () => null)

const communityId = '20000000-0000-4000-8000-000000000001'
const userId = '10000000-0000-4000-8000-000000000001'
const settings = {
  community_id: communityId,
  request_ttl_days: 60,
  offer_ttl_days: 60,
  notification_ttl_days: 30,
  message_ttl_days: 90,
  match_ttl_days: 90,
  session_ttl_days: 30,
  karma_decay_half_life_days: 30,
  trust_decay_half_life_days: 45,
  karma_decay_enabled: true,
  karma_half_life_months: 6,
}

type Props = React.ComponentProps<typeof ProfileTab>

async function showSettings(isAdmin: boolean, config: Props['config'] = null, overrides: Partial<Props> = {}) {
  const refetchConfig = jest.fn().mockResolvedValue(undefined)
  const refetchSettings = jest.fn().mockResolvedValue(undefined)
  // Pass the refetch callback through the props spread so the initial red run
  // also works before production declares the callback on its Props interface.
  const props = { refetchConfig, refetchSettings }
  render(<ProfileTab
    {...props}
    section="settings"
    community={{ id: communityId, name: 'Fixture', creator_id: userId } as Props['community']}
    communityId={communityId}
    config={config}
    settings={settings}
    stats={null}
    communityCollectives={[]}
    currentUser={{ id: userId }}
    isAdmin={isAdmin}
    refetchCommunityCollectives={jest.fn().mockResolvedValue(undefined)}
    isCurrentScope={() => true}
    {...overrides}
  />)
  if (isAdmin) await screen.findByText('Community Trust Evolution')
  const advanced = screen.queryByRole('button', { name: /advanced/i })
  if (advanced) fireEvent.click(advanced)
  return props
}

beforeEach(() => {
  mockUpdateSettings.mockReset().mockResolvedValue({})
  mockUpdateConfig.mockReset().mockResolvedValue({})
  mockGetSettings.mockReset()
  jest.spyOn(window, 'alert').mockImplementation(() => {})
})
afterEach(() => jest.restoreAllMocks())

it('loads both values and sends zero for unchecked karma without sending retired fields', async () => {
  const { refetchConfig, refetchSettings } = await showSettings(true)
  expect(screen.getByLabelText(/bond fade time/i)).toHaveValue(45)
  expect(screen.getByLabelText(/karma.*half.life.*days/i)).toHaveValue(30)
  fireEvent.click(screen.getByRole('checkbox', { name: /enable karma decay/i }))
  expect(screen.getByText(/no decay/i)).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: /save settings/i }))
  await waitFor(() => expect(refetchSettings).toHaveBeenCalledTimes(1))
  expect(refetchConfig).toHaveBeenCalledTimes(1)
  expect(mockUpdateSettings).toHaveBeenCalledWith(communityId, expect.objectContaining({
    karma_decay_half_life_days: 0,
    trust_decay_half_life_days: 45,
  }))
  const payload = mockUpdateSettings.mock.calls[0][1]
  for (const retired of ['karma_decay_enabled', 'karma_half_life_months', 'reputation_half_life_months']) {
    expect(payload).not.toHaveProperty(retired)
  }
})

it('does not render a decay save action for a non-admin', async () => {
  await showSettings(false)
  expect(screen.queryByRole('button', { name: /save settings/i })).not.toBeInTheDocument()
})

it('keeps the edited bond time and does not refetch either copy after a failed save', async () => {
  mockUpdateSettings.mockRejectedValueOnce(new Error('save unavailable'))
  const { refetchConfig, refetchSettings } = await showSettings(true)
  const bond = screen.getByLabelText(/bond fade time/i)
  fireEvent.change(bond, { target: { value: '60' } })
  fireEvent.click(screen.getByRole('button', { name: /save settings/i }))
  await waitFor(() => expect(window.alert).toHaveBeenCalled())
  expect(bond).toHaveValue(60)
  expect(refetchConfig).not.toHaveBeenCalled()
  expect(refetchSettings).not.toHaveBeenCalled()
})

it('reloads both copies after a successful config editor save', async () => {
  const { refetchConfig, refetchSettings } = await showSettings(true, {
    community_id: communityId,
    karma_decay_half_life_days: 30,
    trust_decay_half_life_days: 45,
    trust_depth_weight: 0.6,
    trust_breadth_weight: 0.4,
    enabled_request_types: [],
  } as Props['config'])
  fireEvent.click(screen.getByRole('button', { name: 'Save Configuration' }))
  await waitFor(() => expect(mockUpdateConfig).toHaveBeenCalledWith(communityId, expect.objectContaining({
    karma_decay_half_life_days: 30,
    trust_decay_half_life_days: 45,
    enabled_request_types: [],
  })))
  await waitFor(() => expect(refetchSettings).toHaveBeenCalledTimes(1))
  expect(refetchConfig).toHaveBeenCalledTimes(1)
})

it('falls back to values in days if Settings cannot be fetched', async () => {
  mockGetSettings.mockRejectedValueOnce(new Error('settings unavailable'))
  const { result } = renderHook(() => useCommunityData(communityId))
  await waitFor(() => expect(result.current.settings).not.toBeNull())
  expect(result.current.settings).toMatchObject({
    karma_decay_half_life_days: 180,
    trust_decay_half_life_days: 30,
  })
})

// Sprint 162, BUG-135: match and session lifetimes were editable but no route ever stored them.
describe('unsupported lifetime controls', () => {
  it('offers only the lifetimes that save, and submits only those', async () => {
    await showSettings(true)
    for (const kept of [/help requests \(days\)/i, /help offers \(days\)/i, /notifications \(days\)/i, /^messages \(days\)/i]) {
      expect(screen.getByLabelText(kept)).toBeInTheDocument()
    }
    expect(screen.queryByText(/completed matches \(days\)/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/sessions \(days\)/i)).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText(/help requests \(days\)/i), { target: { value: '45' } })
    fireEvent.click(screen.getByRole('button', { name: /save settings/i }))
    await waitFor(() => expect(mockUpdateSettings).toHaveBeenCalledTimes(1))
    expect(mockUpdateSettings.mock.calls[0][1]).toEqual({
      request_ttl_days: 45, offer_ttl_days: 60, notification_ttl_days: 30, message_ttl_days: 90,
      karma_decay_half_life_days: 30, trust_decay_half_life_days: 45,
    })
  })

  it('does not invent them when Settings cannot be fetched', async () => {
    mockGetSettings.mockRejectedValueOnce(new Error('settings unavailable'))
    const { result } = renderHook(() => useCommunityData(communityId))
    await waitFor(() => expect(result.current.settings).not.toBeNull())
    expect(Object.keys(result.current.settings!)).toEqual([
      'request_ttl_days', 'offer_ttl_days', 'notification_ttl_days', 'message_ttl_days',
      'karma_decay_half_life_days', 'trust_decay_half_life_days',
    ])
  })
})

// Sprint 162: a save writes only values that were loaded for the community and account on screen.
describe('saves stay in their own community', () => {
  const config = {
    community_id: communityId, karma_decay_half_life_days: 30, trust_decay_half_life_days: 45,
    trust_depth_weight: 0.6, trust_breadth_weight: 0.4, enabled_request_types: [],
  } as unknown as NonNullable<Props['config']>
  const other = '20000000-0000-4000-8000-000000000002'
  const SAVES = [
    ['Settings', /save settings/i, mockUpdateSettings, {}],
    ['Configuration', /save configuration/i, mockUpdateConfig, {}],
    ['Provider settings', /save provider settings/i, mockUpdateConfig, { section: 'providers' }],
  ] as const
  const show = (extra: Partial<Props>, overrides: Partial<Props>) => (extra.section === 'providers'
    ? showProviders(overrides) : showSettings(true, config, overrides))

  function showProviders(overrides: Partial<Props>) {
    const props = { refetchConfig: jest.fn().mockResolvedValue(undefined), refetchSettings: jest.fn().mockResolvedValue(undefined) }
    render(<ProfileTab
      {...props} section="providers" config={config} settings={settings} stats={null} communityCollectives={[]}
      community={{ id: communityId, name: 'Fixture', creator_id: userId } as Props['community']} communityId={communityId}
      currentUser={{ id: userId }} isAdmin refetchCommunityCollectives={jest.fn()} isCurrentScope={() => true} {...overrides}
    />)
    return Promise.resolve(props)
  }

  it.each(SAVES)('%s: refuses values loaded for another community', async (name, button, write, extra) => {
    await show(extra, {
      config: { ...config, community_id: other }, settings: { ...settings, community_id: other },
    } as Partial<Props>)
    const action = screen.getByRole('button', { name: button })
    fireEvent.click(action)
    expect(write).not.toHaveBeenCalled()
    // Settings also says why in the form and disables its button; the other two explain when pressed.
    if (name === 'Settings') expect(action).toBeDisabled()
    else expect(window.alert).toHaveBeenCalledWith(expect.stringMatching(/nothing was saved/i))
  })

  it.each(SAVES)('%s: refuses once the page shows another community or account', async (_name, button, write, extra) => {
    await show(extra, { isCurrentScope: () => false })
    fireEvent.click(screen.getByRole('button', { name: button }))
    expect(write).not.toHaveBeenCalled()
  })

  it.each(SAVES)('%s: an answer after the switch neither refetches nor reports success', async (_name, button, write, extra) => {
    let current = true
    let answer!: (value: unknown) => void
    write.mockReturnValueOnce(new Promise((resolve) => { answer = resolve }))
    const { refetchConfig, refetchSettings } = await show(extra, { isCurrentScope: () => current })
    fireEvent.click(screen.getByRole('button', { name: button }))
    current = false
    await act(async () => answer({}))
    expect(refetchConfig).not.toHaveBeenCalled()
    expect(refetchSettings).not.toHaveBeenCalled()
    expect(window.alert).not.toHaveBeenCalled()
  })

  it.each(SAVES)('%s: a failure after the switch still names the community that was not saved', async (_name, button, write, extra) => {
    localStorage.setItem('user', JSON.stringify({ id: userId }))
    let current = true
    let fail!: (reason: unknown) => void
    write.mockReturnValueOnce(new Promise((_resolve, reject) => { fail = reject }))
    await show(extra, { isCurrentScope: () => current })
    fireEvent.click(screen.getByRole('button', { name: button }))
    current = false
    await act(async () => fail({ response: { data: { message: 'Database is down' } } }))
    expect(window.alert).toHaveBeenCalledWith('Fixture: Database is down')
    localStorage.clear()
  })

  it('does not let the fallback defaults overwrite saved settings that could not be read', async () => {
    const { community_id: _absent, ...defaults } = settings
    await showSettings(true, null, { settings: defaults as Props['settings'] })
    expect(screen.getByText(/could not be loaded/i)).toBeInTheDocument()
    const save = screen.getByRole('button', { name: /save settings/i })
    expect(save).toBeDisabled()
  })
})

// Sprint 162 self-review: both forms sit on one page and each save reloads both copies, so a reload must not throw
// away what was typed in the other form.
describe('two forms on one page', () => {
  const config = {
    community_id: communityId, karma_decay_half_life_days: 30, trust_decay_half_life_days: 45,
    trust_depth_weight: 0.6, trust_breadth_weight: 0.4, enabled_request_types: [], feed_weight_recency: 0.05,
  } as unknown as Props['config']

  function Page({ next }: { next: { config: Props['config']; settings: Props['settings'] } }) {
    const [data, setData] = React.useState({ config, settings: settings as Props['settings'] })
    const reload = async () => { setData(next) }; 
    return <ProfileTab
      section="settings" community={{ id: communityId, name: 'Fixture', creator_id: userId } as Props['community']}
      communityId={communityId} stats={null} communityCollectives={[]} currentUser={{ id: userId }} isAdmin
      refetchCommunityCollectives={jest.fn()} refetchConfig={reload} refetchSettings={reload} isCurrentScope={() => true}
      {...data}
    />
  }
  const recency = () => screen.getAllByRole('slider').at(-1) as HTMLInputElement
  const requests = () => screen.getByLabelText('Help Requests (days)') as HTMLInputElement
  /** The saved copies are on screen: every reload here comes back with a bond fade time of 90 days. */
  const reloaded = () => waitFor(() => expect((screen.getByLabelText(/bond fade/i) as HTMLInputElement).value).toBe('90'))
  const showPage = async (next: { config: Props['config']; settings: Props['settings'] }) => {
    render(<Page next={next} />)
    await screen.findByText('Community Trust Evolution')
    fireEvent.click(screen.getByRole('button', { name: /advanced/i }))
    fireEvent.change(recency(), { target: { value: '0.4' } })
    fireEvent.change(requests(), { target: { value: '21' } })
  }

  it('saving Settings keeps unsaved edits above it, and both forms take the shared values the server now has', async () => {
    await showPage({
      config: { ...config, trust_decay_half_life_days: 90 } as Props['config'],
      settings: { ...settings, request_ttl_days: 21, trust_decay_half_life_days: 90 },
    })
    fireEvent.click(screen.getByRole('button', { name: /save settings/i }))
    await waitFor(() => expect(window.alert).toHaveBeenCalledWith('Settings saved successfully!'))
    await reloaded()
    expect(recency().value).toBe('0.4')
    fireEvent.click(screen.getByRole('button', { name: 'Save Configuration' }))
    await waitFor(() => expect(mockUpdateConfig).toHaveBeenCalledWith(communityId, expect.objectContaining({
      feed_weight_recency: 0.4, trust_decay_half_life_days: 90,
    })))
  })

  it('saving the configuration keeps unsaved retention edits below it', async () => {
    await showPage({ config: { ...config, feed_weight_recency: 0.4 } as Props['config'], settings: { ...settings, trust_decay_half_life_days: 90 } })
    fireEvent.click(screen.getByRole('button', { name: 'Save Configuration' }))
    await waitFor(() => expect(window.alert).toHaveBeenCalledWith('Configuration saved successfully!'))
    await reloaded()
    expect(requests().value).toBe('21')
  })

  it('shows what the server kept for the form that was saved, even if it is not what was typed', async () => {
    await showPage({ config, settings: { ...settings, request_ttl_days: 30 } })
    fireEvent.click(screen.getByRole('button', { name: /save settings/i }))
    await waitFor(() => expect(requests().value).toBe('30'))
  })
})
