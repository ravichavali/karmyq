import { fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react'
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

async function showSettings(isAdmin: boolean, config: Props['config'] = null) {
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
