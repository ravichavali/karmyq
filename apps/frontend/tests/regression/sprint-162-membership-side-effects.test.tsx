/**
 * Sprint 162 (Codex round 2, finding 2): what follows a join or a new community is for the sign-in that asked, on the
 * page it asked from.
 *
 * Before, a token that came back to another sign-in was dropped, but the page went on: the list marked the membership
 * and opened /welcome with the first account's arrival, and Create opened the new community. The community page has
 * its own cases in sprint-162-community-navigation.test.tsx.
 */
import { act, fireEvent, render, screen } from '@testing-library/react'

const mockPush = jest.fn()
const mockRouter = { query: {}, pathname: '/communities', push: mockPush, replace: jest.fn() }
jest.mock('next/router', () => ({ useRouter: () => mockRouter }))
const mockApi = { getCommunities: jest.fn(), joinCommunity: jest.fn(), createCommunity: jest.fn() }
jest.mock('@/lib/api', () => ({
  communityService: {
    getCommunities: (...args: unknown[]) => mockApi.getCommunities(...args),
    joinCommunity: (...args: unknown[]) => mockApi.joinCommunity(...args),
    createCommunity: (...args: unknown[]) => mockApi.createCommunity(...args),
    getCommunityTags: async () => ({ data: { tags: [] } }),
  },
  reputationService: { getCommunityTrust: async () => ({ data: null }) },
}))
jest.mock('next/dynamic', () => () => () => null)
jest.mock('@/components/Layout', () => ({ __esModule: true, default: ({ children }: any) => <div>{children}</div> }))
jest.mock('@/components/OnboardingOverlay', () => ({ __esModule: true, default: () => null }))
jest.mock('@/hooks/useOnboarding', () => ({ useOnboarding: () => ({ shouldShow: false, markSeen: jest.fn() }) }))
jest.mock('@/components/DiscoveryToggle', () => ({ __esModule: true, default: () => null, readDiscoveryMode: () => 'interests' }))
jest.mock('@/components/CommunityTrustQuestionnaire', () => ({
  __esModule: true, default: ({ onComplete }: any) => <button onClick={() => onComplete({})}>Continue</button>,
}))

import CommunitiesPage from '@/pages/communities/index'
import NewCommunityPage from '@/pages/communities/new'
import { clearAuthSession, setAuthSession } from '@/lib/session'

const token = (id: string, communities: unknown[] = []) => `e30.${btoa(JSON.stringify({ userId: id, communities }))}.sig`
const signIn = (id = 'ada') => setAuthSession({ token: token(id), user: { id, name: id, communities: [] } })
const listed = { id: 'c1', name: 'Oak Street', description: '', location: '', category: '', current_members: 3, max_members: 150, access_type: 'public', created_at: '2026-01-01' }
function deferred<T = any>() {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no })
  return { promise, resolve, reject }
}

async function pressJoin() {
  const view = render(<CommunitiesPage />)
  fireEvent.click(await screen.findByRole('button', { name: /^join/i }))
  await act(async () => {})
  return view
}
async function pressCreate() {
  const view = render(<NewCommunityPage />)
  for (const box of view.container.querySelectorAll<HTMLInputElement>('input[type=text], textarea')) {
    fireEvent.change(box, { target: { value: 'Oak Street' } })
  }
  for (const select of view.container.querySelectorAll('select')) fireEvent.change(select, { target: { value: select.options[1]?.value } })
  for (let i = 0; i < 6 && !mockApi.createCommunity.mock.calls.length; i += 1) {
    const buttons = screen.getAllByRole('button')
    const next = buttons.find((b) => /^create community/i.test(b.textContent!.trim())) ?? buttons.find((b) => /skip|next|review|continue/i.test(b.textContent!))
    fireEvent.click(next!)
    await act(async () => {})
  }
  return view
}
const PAGES = [
  ['Join on the list', pressJoin, 'joinCommunity', { data: { token: token('ada', [{ id: 'c1' }]) } }, '/welcome'],
  ['Create', pressCreate, 'createCommunity', { data: { token: token('ada', [{ id: 'c2' }]), community: { id: 'c2' } } }, '/communities/c2'],
] as const

beforeEach(() => {
  localStorage.clear(); sessionStorage.clear(); jest.clearAllMocks()
  signIn()
  mockApi.getCommunities.mockResolvedValue({ data: { communities: [listed] } })
})

describe.each(PAGES)('%s', (_name, press, call, success, opens) => {
  it('goes on to its page in the sign-in that asked', async () => {
    mockApi[call].mockResolvedValue(success)
    await press()
    expect(mockApi[call]).toHaveBeenCalledTimes(1)
    expect(mockPush.mock.calls).toEqual([[opens]])
    expect(localStorage.getItem('token')).toBe(success.data.token)
  })

  it.each([
    ['someone else', () => signIn('ben')],
    ['the same person again', () => { clearAuthSession(); signIn() }],
  ])('changes and opens nothing once the sign-in is %s, and says so', async (_who, change) => {
    const answer = deferred()
    mockApi[call].mockReturnValue(answer.promise)
    await press()
    act(change)
    const [kept, lists] = [localStorage.getItem('token'), mockApi.getCommunities.mock.calls.length]
    await act(async () => answer.resolve(success))
    expect(mockPush).not.toHaveBeenCalled()
    expect(sessionStorage.getItem('karmyq_arrival')).toBeNull()
    expect(localStorage.getItem('token')).toBe(kept)
    expect(mockApi.getCommunities).toHaveBeenCalledTimes(lists)
    expect(screen.queryByText(/^(joined|member|✓ member)/i)).not.toBeInTheDocument()
    expect(screen.getByText(/sign-in changed/i)).toBeInTheDocument()
  })

  it("does not show one account's failure to the next", async () => {
    const answer = deferred()
    mockApi[call].mockReturnValue(answer.promise)
    await press()
    act(() => signIn('ben'))
    await act(async () => answer.reject({ response: { data: { message: 'Ada is not allowed' } } }))
    expect(screen.queryByText(/Ada is not allowed/)).not.toBeInTheDocument()
  })

  it('opens nothing over the page the member has gone to meanwhile, but keeps the token', async () => {
    const answer = deferred()
    mockApi[call].mockReturnValue(answer.promise)
    const view = await press()
    view.unmount()
    await act(async () => answer.resolve(success))
    expect(mockPush).not.toHaveBeenCalled()
    expect(sessionStorage.getItem('karmyq_arrival')).toBeNull()
    expect(localStorage.getItem('token')).toBe(success.data.token)
  })
})

it('keeps each Join on the list busy until its own answer', async () => {
  mockApi.getCommunities.mockResolvedValue({ data: { communities: [listed, { ...listed, id: 'c2', name: 'Elm Street' }] } })
  const answers: Record<string, ReturnType<typeof deferred>> = { c1: deferred(), c2: deferred() }
  mockApi.joinCommunity.mockImplementation((id: string) => answers[id].promise)
  localStorage.setItem('karmyq_onboarded:ada', '1') // not a first join, which would open /welcome
  render(<CommunitiesPage />)
  await screen.findByText('Elm Street')
  for (const button of screen.getAllByRole('button', { name: /^join/i })) fireEvent.click(button)
  const busy = () => screen.queryAllByRole('button', { name: /joining/i })
  expect(busy()).toHaveLength(2)
  await act(async () => {})
  await act(async () => answers.c1.reject({ response: { data: { message: 'Community is full' } } }))
  expect(busy()).toHaveLength(1)
  expect(busy()[0]).toBeDisabled()
  await act(async () => answers.c2.reject(new Error('down')))
  expect(busy()).toHaveLength(0)
})
