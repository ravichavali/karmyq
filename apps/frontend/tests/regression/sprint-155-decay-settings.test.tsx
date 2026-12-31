import React from 'react'
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react'
import ProfileTab from '@/components/community/tabs/ProfileTab'
import { useCommunityData } from '@/hooks/useCommunityData'
import { onUnseenWrite, writeKey } from '@/lib/exclusiveWrites'

const mockUpdateSettings = jest.fn()
const mockUpdateConfig = jest.fn()
const mockGetSettings = jest.fn()
const mockEvolutionStatus = jest.fn()
const mockUpdateEvolution = jest.fn()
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
    getCommunityEvolutionStatus: (...args: unknown[]) => mockEvolutionStatus(...args),
    updateCommunityEvolution: (...args: unknown[]) => mockUpdateEvolution(...args),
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
    isCurrentVisit={() => true}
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
  mockEvolutionStatus.mockReset().mockResolvedValue({ data: { community_evolution_enabled: true } })
  mockUpdateEvolution.mockReset().mockResolvedValue({})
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
  // Sprint 162: only what was changed, so the untouched bond time and the retired fields stay out.
  expect(mockUpdateSettings).toHaveBeenCalledWith(communityId, { karma_decay_half_life_days: 0 })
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
  fireEvent.change(screen.getAllByRole('slider').at(-1)!, { target: { value: '0.4' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save Configuration' }))
  await waitFor(() => expect(mockUpdateConfig).toHaveBeenCalledWith(communityId, { feed_weight_recency: 0.4 }))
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
    expect(mockUpdateSettings.mock.calls[0][1]).toEqual({ request_ttl_days: 45 })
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
      currentUser={{ id: userId }} isAdmin refetchCommunityCollectives={jest.fn()} isCurrentVisit={() => true} {...overrides}
    />)
    return Promise.resolve(props)
  }

  /** Change one value in the form, then press its Save: with nothing changed there is nothing to send. */
  const editAndSave = (name: string, button: RegExp) => {
    if (name === 'Settings') fireEvent.change(screen.getByLabelText('Help Requests (days)'), { target: { value: '21' } })
    else if (name === 'Configuration') fireEvent.change(screen.getAllByRole('slider').at(-1)!, { target: { value: '0.4' } })
    else fireEvent.click(screen.getByText('Enable provider services').closest('div')!.parentElement!.querySelector('button')!)
    fireEvent.click(screen.getByRole('button', { name: button }))
  }

  it.each(SAVES)('%s: refuses values loaded for another community', async (name, button, write, extra) => {
    await show(extra, {
      config: { ...config, community_id: other }, settings: { ...settings, community_id: other },
    } as Partial<Props>)
    editAndSave(name, button)
    expect(write).not.toHaveBeenCalled()
    // Settings also says why in the form and disables its button; the other two explain when pressed.
    if (name === 'Settings') expect(screen.getByRole('button', { name: button })).toBeDisabled()
    else expect(window.alert).toHaveBeenCalledWith(expect.stringMatching(/nothing was saved/i))
  })

  it.each(SAVES)('%s: refuses once the page shows another community or account', async (name, button, write, extra) => {
    await show(extra, { isCurrentVisit: () => false })
    editAndSave(name, button)
    expect(write).not.toHaveBeenCalled()
  })

  it.each(SAVES)('%s: an answer after the switch neither refetches nor reports success', async (name, button, write, extra) => {
    let current = true
    let answer!: (value: unknown) => void
    write.mockReturnValueOnce(new Promise((resolve) => { answer = resolve }))
    const { refetchConfig, refetchSettings } = await show(extra, { isCurrentVisit: () => current })
    editAndSave(name, button)
    current = false
    await act(async () => answer({}))
    expect(refetchConfig).not.toHaveBeenCalled()
    expect(refetchSettings).not.toHaveBeenCalled()
    expect(window.alert).not.toHaveBeenCalled()
  })

  it.each(SAVES)('%s: a failure after the switch still names the community that was not saved', async (name, button, write, extra) => {
    localStorage.setItem('user', JSON.stringify({ id: userId }))
    let current = true
    let fail!: (reason: unknown) => void
    write.mockReturnValueOnce(new Promise((_resolve, reject) => { fail = reject }))
    await show(extra, { isCurrentVisit: () => current })
    editAndSave(name, button)
    current = false
    await act(async () => fail({ response: { data: { message: 'Database is down' } } }))
    expect(window.alert).toHaveBeenCalledWith('Fixture: Database is down')
    localStorage.clear()
  })

  it.each(SAVES)('%s: sends nothing, and says so, when nothing was changed', async (_name, button, write, extra) => {
    await show(extra, {})
    fireEvent.click(screen.getByRole('button', { name: button }))
    expect(write).not.toHaveBeenCalled()
    expect(window.alert).toHaveBeenCalledWith(expect.stringMatching(/nothing has changed/i))
  })

  // Codex round 1, finding 3: two saves in flight together wrote each other's decay values back.
  it('lets one save of these settings run at a time, up to the end of its reload', async () => {
    let answer!: (value: unknown) => void
    let reloaded!: () => void
    mockUpdateSettings.mockReturnValueOnce(new Promise((resolve) => { answer = resolve }))
    await showSettings(true, config, { refetchConfig: () => new Promise((resolve) => { reloaded = () => resolve() }) })
    fireEvent.change(screen.getByLabelText(/bond fade time/i), { target: { value: '90' } })
    fireEvent.click(screen.getByRole('button', { name: /save settings/i }))
    const locked = () => {
      const saves = screen.getAllByRole('button', { name: 'Saving...' })
      expect(saves).toHaveLength(2)
      for (const button of [...saves, screen.getByRole('button', { name: 'Enabled' })]) expect(button).toBeDisabled()
    }
    locked()
    await act(async () => answer({}))
    locked()
    await act(async () => reloaded())
    expect(screen.getByRole('button', { name: 'Save Configuration' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Enabled' })).toBeEnabled()
  })

  it('keeps the lock when the section is closed and opened again while a save is on its way', async () => {
    let answer!: (value: unknown) => void
    mockUpdateSettings.mockReturnValueOnce(new Promise((resolve) => { answer = resolve }))
    const props = await showSettings(true, config)
    editAndSave('Settings', /save settings/i)
    cleanup()
    await showProviders({})
    expect(screen.getByRole('button', { name: 'Saving...' })).toBeDisabled()
    // Codex round 2, finding 3: the save belongs to a closed section now, so it reloads and says nothing itself. The
    // page hears of it, and the lock opens only once the page has read the values again.
    let read!: () => void
    const heard = jest.fn(() => new Promise<void>((resolve) => { read = resolve }))
    const stop = onUnseenWrite(heard)
    await act(async () => answer({}))
    expect(props.refetchSettings).not.toHaveBeenCalled()
    expect(props.refetchConfig).not.toHaveBeenCalled()
    expect(window.alert).not.toHaveBeenCalled()
    expect(heard).toHaveBeenCalledWith(writeKey('settings', userId, communityId))
    expect(screen.getByRole('button', { name: 'Saving...' })).toBeDisabled()
    await act(async () => read())
    stop()
    expect(screen.getByRole('button', { name: /save provider settings/i })).toBeEnabled()
  })

  it.each(SAVES)('%s: says nothing when its section closes during the reload', async (name, button, _write, extra) => {
    let reloaded!: () => void
    await show(extra, { refetchConfig: () => new Promise((resolve) => { reloaded = () => resolve() }) })
    editAndSave(name, button)
    await act(async () => {})
    cleanup()
    await act(async () => reloaded())
    expect(window.alert).not.toHaveBeenCalled()
  })

  it.each(SAVES)('%s: a failure after its section closed still names the community that was not saved', async (name, button, write, extra) => {
    localStorage.setItem('user', JSON.stringify({ id: userId }))
    let fail!: (reason: unknown) => void
    write.mockReturnValueOnce(new Promise((_resolve, reject) => { fail = reject }))
    await show(extra, {})
    editAndSave(name, button)
    cleanup()
    await act(async () => fail({ response: { data: { message: 'Database is down' } } }))
    expect((window.alert as jest.Mock).mock.calls).toEqual([['Fixture: Database is down']])
    localStorage.clear()
  })

  it('does not let the fallback defaults overwrite saved settings that could not be read', async () => {
    const { community_id: _absent, ...defaults } = settings
    await showSettings(true, null, { settings: defaults as Props['settings'] })
    expect(screen.getByText(/could not be loaded/i)).toBeInTheDocument()
    const save = screen.getByRole('button', { name: /save settings/i })
    expect(save).toBeDisabled()
    expect(screen.getByLabelText('Help Requests (days)')).toBeDisabled()
  })

  // Codex round 1, finding 4: what was never read has no switch, because its first press would write a guess.
  it('offers no provider switch until the saved provider settings have loaded', async () => {
    await showProviders({ config: null })
    expect(screen.getByRole('status')).toHaveTextContent(/hasn.t loaded/)
    expect(screen.queryByRole('button', { name: /save provider settings/i })).not.toBeInTheDocument()
    expect(screen.queryByText('Enable provider services')).not.toBeInTheDocument()
  })

  it.each([
    ['fails', () => Promise.reject(new Error('down'))],
    ['comes back without the setting', () => Promise.resolve({ data: {} })],
  ])('offers no trust evolution switch when its read %s, and can read it again', async (_what, read) => {
    mockEvolutionStatus.mockImplementationOnce(read)
    render(<ProfileTab
      section="settings" community={{ id: communityId, name: 'Fixture', creator_id: userId } as Props['community']}
      communityId={communityId} config={config} settings={settings} stats={null} communityCollectives={[]}
      currentUser={{ id: userId }} isAdmin refetchCommunityCollectives={jest.fn()} isCurrentVisit={() => true}
    />)
    expect(await screen.findByRole('alert')).toHaveTextContent(/could not be loaded/i)
    expect(screen.queryByRole('button', { name: /^(enabled|disabled)$/i })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('button', { name: 'Enabled' })).toBeEnabled()
  })

  it('reads trust evolution again in a panel opened while an earlier one was switching it', async () => {
    let answer!: (value: unknown) => void
    mockUpdateEvolution.mockReturnValueOnce(new Promise((resolve) => { answer = resolve }))
    await showSettings(true, config)
    fireEvent.click(screen.getByRole('button', { name: 'Enabled' }))
    cleanup()
    await showSettings(true, config)
    expect(screen.getByRole('button', { name: 'Enabled' })).toBeDisabled()
    mockEvolutionStatus.mockResolvedValue({ data: { community_evolution_enabled: false } })
    await act(async () => answer({}))
    expect(await screen.findByRole('button', { name: 'Disabled' })).toBeEnabled()
  })

  it('keeps the newest reading of trust evolution when two answer out of order', async () => {
    const answers: Array<(value: unknown) => void> = []
    mockEvolutionStatus.mockImplementation(() => new Promise((resolve) => { answers.push(resolve) }))
    render(<ProfileTab
      section="settings" community={{ id: communityId, name: 'Fixture', creator_id: userId } as Props['community']}
      communityId={communityId} config={config} settings={settings} stats={null} communityCollectives={[]}
      currentUser={{ id: userId }} isAdmin refetchCommunityCollectives={jest.fn()} isCurrentVisit={() => true}
    />)
    editAndSave('Configuration', /save configuration/i) // a save that ends asks again
    await waitFor(() => expect(answers).toHaveLength(2))
    await act(async () => answers[1]({ data: { community_evolution_enabled: false } }))
    await act(async () => answers[0]({ data: { community_evolution_enabled: true } }))
    expect(screen.getByRole('button', { name: 'Disabled' })).toBeInTheDocument()
  })

  it('sends one save for two presses that come before the button is disabled', async () => {
    let answer!: (value: unknown) => void
    mockUpdateSettings.mockReturnValue(new Promise((resolve) => { answer = resolve }))
    await showSettings(true, config)
    fireEvent.change(screen.getByLabelText('Help Requests (days)'), { target: { value: '21' } })
    const button = screen.getByRole('button', { name: /save settings/i })
    act(() => { button.click(); button.click() })
    expect(mockUpdateSettings).toHaveBeenCalledTimes(1)
    await act(async () => answer({}))
  })

  it('switches trust evolution from the value that was read, and says so when that fails', async () => {
    await showSettings(true, config)
    mockUpdateEvolution.mockRejectedValueOnce({ response: { data: { message: 'Not now' } } })
    fireEvent.click(screen.getByRole('button', { name: 'Enabled' }))
    await waitFor(() => expect(window.alert).toHaveBeenCalledWith('Not now'))
    expect(mockUpdateEvolution).toHaveBeenCalledWith(communityId, { community_evolution_enabled: false })
    mockEvolutionStatus.mockResolvedValue({ data: { community_evolution_enabled: false } })
    fireEvent.click(screen.getByRole('button', { name: 'Enabled' }))
    expect(await screen.findByRole('button', { name: 'Disabled' })).toBeEnabled()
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
    const reload = async () => { setData(next) }
    return <ProfileTab
      section="settings" community={{ id: communityId, name: 'Fixture', creator_id: userId } as Props['community']}
      communityId={communityId} stats={null} communityCollectives={[]} currentUser={{ id: userId }} isAdmin
      refetchCommunityCollectives={jest.fn()} refetchConfig={reload} refetchSettings={reload} isCurrentVisit={() => true}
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
    // The bond time that Settings just saved is not in it, so this save cannot put 45 back.
    await waitFor(() => expect(mockUpdateConfig).toHaveBeenCalledWith(communityId, { feed_weight_recency: 0.4 }))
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

// Codex round 2, finding 4: after a save whose reload failed, the forms went on writing from what was read before it.
describe('when the saved values cannot be read again', () => {
  const config = {
    community_id: communityId, karma_decay_half_life_days: 30, trust_decay_half_life_days: 45,
    trust_depth_weight: 0.6, trust_breadth_weight: 0.4, enabled_request_types: [], feed_weight_recency: 0.05,
    provider_services_enabled: true, provider_min_personal_trust_score: 10, provider_services_list: [],
  } as unknown as NonNullable<Props['config']>
  const { community_id: _absent, ...DEFAULTS } = settings
  const working = { config, settings: settings as Props['settings'] }
  let answers: Partial<typeof working>

  function Page({ section }: { section: Props['section'] }) {
    const [data, setData] = React.useState<{ config: Props['config']; settings: Props['settings'] }>(working)
    return <ProfileTab
      section={section} community={{ id: communityId, name: 'Fixture', creator_id: userId } as Props['community']}
      communityId={communityId} stats={null} communityCollectives={[]} currentUser={{ id: userId }} isAdmin
      refetchCommunityCollectives={jest.fn()} isCurrentVisit={() => true}
      // As useCommunityData does: a failed read leaves no configuration, and the platform defaults for the settings.
      refetchConfig={async () => setData((d) => ({ ...d, config: answers.config ?? null }))}
      refetchSettings={async () => setData((d) => ({ ...d, settings: answers.settings ?? (DEFAULTS as Props['settings']) }))}
      {...data}
    />
  }

  it('Providers keeps the draft but holds every control until a read succeeds', async () => {
    answers = {}
    render(<Page section="providers" />)
    fireEvent.change(screen.getByRole('slider'), { target: { value: '40' } })
    fireEvent.click(screen.getByRole('button', { name: /save provider settings/i }))
    expect(await screen.findByRole('status')).toHaveTextContent(/hasn.t loaded/)
    expect(screen.getByRole('slider')).toHaveValue('40')
    expect(screen.getByRole('slider')).toBeDisabled()
    const save = screen.getByRole('button', { name: /save provider settings/i })
    expect(save).toBeDisabled()
    answers = { config: { ...config, provider_min_personal_trust_score: 40 } }
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(save).toBeEnabled())
    expect(screen.getByRole('slider')).toHaveValue('40')
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('Settings keeps an unsaved draft through a failed read, and takes it up again', async () => {
    answers = {}
    render(<Page section="settings" />)
    await screen.findByText('Community Trust Evolution')
    fireEvent.click(screen.getByRole('button', { name: /advanced/i }))
    fireEvent.change(screen.getByLabelText('Help Requests (days)'), { target: { value: '21' } })
    fireEvent.change(screen.getAllByRole('slider').at(-1)!, { target: { value: '0.4' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save Configuration' }))
    await waitFor(() => expect(screen.getAllByRole('status')).toHaveLength(2))
    // The configuration's own controls go; who can join stays, because the community holds it (Sprint 163).
    expect(screen.queryByText('Feed Signal Weights')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Help Requests (days)')).toHaveValue(21)
    for (const control of [screen.getByLabelText('Help Requests (days)'), screen.getAllByRole('button', { name: 'Reset' }).at(-1)!, screen.getByRole('button', { name: 'Save Settings' })]) {
      expect(control).toBeDisabled()
    }
    expect(screen.queryByText(/platform defaults/)).not.toBeInTheDocument()
    answers = { config: { ...config, feed_weight_recency: 0.4 } as typeof config, settings: { ...settings, offer_ttl_days: 14 } }
    for (const button of screen.getAllByRole('button', { name: 'Try again' })) fireEvent.click(button)
    await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument())
    expect(screen.getByLabelText('Help Offers (days)')).toHaveValue(14)
    fireEvent.click(screen.getByRole('button', { name: 'Save Settings' }))
    await waitFor(() => expect(mockUpdateSettings).toHaveBeenCalledWith(communityId, { request_ttl_days: 21 }))
  })

  it('holds the trust evolution switch from the end of a save until its own new read, and after one that fails', async () => {
    answers = working
    render(<Page section="settings" />)
    await screen.findByRole('button', { name: 'Enabled' })
    let answer!: (value: unknown) => void
    mockEvolutionStatus.mockReturnValueOnce(new Promise((_resolve, reject) => { answer = reject }))
    fireEvent.change(screen.getAllByRole('slider').at(-1)!, { target: { value: '0.4' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save Configuration' }))
    await waitFor(() => expect(mockEvolutionStatus).toHaveBeenCalledTimes(2))
    expect(screen.getByRole('button', { name: 'Save Configuration' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Enabled' })).toBeDisabled()
    await act(async () => answer(new Error('down')))
    expect(screen.getByRole('alert')).toHaveTextContent(/could not be loaded/i)
    expect(screen.getByRole('button', { name: 'Enabled' })).toBeDisabled()
    mockEvolutionStatus.mockResolvedValue({ data: { community_evolution_enabled: false } })
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('button', { name: 'Disabled' })).toBeEnabled()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
