import { render, screen, fireEvent, waitFor, act } from '@testing-library/react'
const mockRouter = { query: {} as Record<string, unknown>, push: jest.fn(), replace: jest.fn(), pathname: '/invite/[code]' }
jest.mock('next/router', () => ({ useRouter: () => mockRouter }))
jest.mock('@/lib/api', () => ({
  api: { post: jest.fn() }, refreshAuthSession: jest.fn(),
  communityService: { getMyCommunities: jest.fn() },
  socialGraphService: { validateInvitationCode: jest.fn(), acceptInvitationCode: jest.fn() },
}))
const { api, refreshAuthSession, socialGraphService, communityService } = require('@/lib/api')
import InvitePage from '../../src/pages/invite/[code]'
import { setAuthSession, ARRIVAL_KEY } from '../../src/lib/session'
const CODE = 'KARMYQ-S148-2026-Z9QX'
const USER = { id: 'member-a', name: 'Ines Invitee', email: 'ines@example.com', communities: [] }
const INFO = { inviter_name: '李明', community_name: 'Neighbours', community_id: 'community-a' }
const ACCEPTED = { inviter_id: 'inviter-a', community_id: 'community-a', accepted_at: '2026-12-02T20:00:00Z' }
const token = (mode?: string) => `e30.${btoa(JSON.stringify({ userId: USER.id, sessionMode: mode, communities: [] }))}.sig`
const httpError = (status: number, error: string, message = error, headers = {}) =>
  Object.assign(new Error(message), { response: { status, data: { success: false, error, message }, headers } })
const deferred = () => { let resolve!: (value: any) => void; const promise = new Promise(r => { resolve = r }); return { promise, resolve } }
beforeEach(() => {
  jest.resetAllMocks(); localStorage.clear(); sessionStorage.clear(); mockRouter.query = { code: CODE }
  socialGraphService.validateInvitationCode.mockResolvedValue({ data: { success: true, data: INFO } })
  socialGraphService.acceptInvitationCode.mockResolvedValue({ data: ACCEPTED })
  api.post.mockImplementation((url: string) => url === '/auth/register'
    ? Promise.resolve({ data: { token: token(), refreshToken: 'refresh-a', user: USER } })
    : Promise.reject(new Error('Login must not be used to refresh an invitation session')))
  refreshAuthSession.mockResolvedValue({ token: token(), userId: USER.id, communities: [{ id: 'community-a', name: 'Neighbours', role: 'member' }] })
  communityService.getMyCommunities.mockResolvedValue({ data: { communities: [], count: 0, total: 0 } })
  jest.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => { jest.restoreAllMocks(); jest.useRealTimers() })
async function register() {
  render(<InvitePage />)
  await screen.findByLabelText(/full name/i)
  fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: USER.name } })
  fireEvent.change(screen.getByLabelText(/email/i), { target: { value: USER.email } })
  fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'a-valid-password' } })
  fireEvent.change(screen.getByLabelText(/confirm password/i), { target: { value: 'a-valid-password' } })
  fireEvent.click(screen.getByRole('button', { name: /^join/i }))
}
async function continueExisting() {
  setAuthSession({ token: token(), refreshToken: 'refresh-a', user: USER })
  render(<InvitePage />)
  fireEvent.click(await screen.findByRole('button', { name: /continue as.*ines.*ines@example.com/i }))
}

it('trims copied route input for preview and acceptance', async () => {
  mockRouter.query = { code: ` \t${CODE}\u00a0` }
  await register()
  await waitFor(() => expect(socialGraphService.acceptInvitationCode).toHaveBeenCalledWith(CODE))
  expect(socialGraphService.validateInvitationCode).toHaveBeenCalledWith(CODE)
})
it('uses token refresh after confirmed admission, never password login', async () => {
  await register()
  await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith('/welcome'))
  expect(refreshAuthSession).toHaveBeenCalledTimes(1)
  expect(refreshAuthSession).toHaveBeenCalledWith({ afterPending: true })
  expect(api.post).toHaveBeenCalledTimes(1)
  expect(JSON.parse(sessionStorage.getItem(ARRIVAL_KEY)!)).toMatchObject({ path: 'invite', userId: USER.id, inviterId: ACCEPTED.inviter_id })
})
it.each([
  [400, 'COMMUNITY_FULL', "This community is full. Your account is ready, but you haven't joined this community."],
  [409, 'MEMBERSHIP_RESTORE_REQUIRES_STAFF', 'Ask a community admin to lift the block; then you can rejoin'],
  [409, 'INVITATION_CONFLICT', 'Ask a different member for an invitation.'],
  [400, 'INVITATION_UNAVAILABLE', 'This invitation cannot be used. Ask the person who invited you for a new link.'],
])('renders %s/%s without unsolicited navigation', async (status, code, message) => {
  socialGraphService.acceptInvitationCode.mockRejectedValue(httpError(status as number, code as string, message as string))
  await register()
  expect(await screen.findByText(message as string)).toBeInTheDocument()
  expect(mockRouter.push).not.toHaveBeenCalled()
  expect(localStorage.getItem('token')).toBe(token())
  expect(sessionStorage.getItem(ARRIVAL_KEY)).toBeNull()
  expect(screen.queryByLabelText(/full name/i)).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: /explore communities/i }))
  expect(mockRouter.push).toHaveBeenCalledWith('/communities?welcome=true')
  expect(api.post).toHaveBeenCalledTimes(1)
})
it('retries refresh alone after a confirmed success', async () => {
  refreshAuthSession.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ token: token(), userId: USER.id, communities: [] })
  await register()
  fireEvent.click(await screen.findByRole('button', { name: /try refreshing again/i }))
  await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith('/welcome'))
  expect(socialGraphService.acceptInvitationCode).toHaveBeenCalledTimes(1)
  expect(api.post).toHaveBeenCalledTimes(1)
  expect(refreshAuthSession).toHaveBeenCalledTimes(2)
})
it.each([false, true])('confirmed membership with failed refresh signs in without reopening the invitation (already_member=%s)', async alreadyMember => {
  socialGraphService.acceptInvitationCode.mockResolvedValue({ data: { ...ACCEPTED, already_member: alreadyMember } })
  refreshAuthSession.mockRejectedValue(new Error('offline'))
  await continueExisting()
  const signIn = await screen.findByRole('link', { name: /sign in again/i })
  expect(signIn).toHaveAttribute('href', '/login')
  expect(socialGraphService.acceptInvitationCode).toHaveBeenCalledTimes(1)
  expect(api.post).not.toHaveBeenCalled(); expect(mockRouter.push).not.toHaveBeenCalled()
  expect(sessionStorage.getItem(ARRIVAL_KEY)).toBeNull()
})
it('existing-account D1 refreshes and opens the community without a bond', async () => {
  socialGraphService.acceptInvitationCode.mockResolvedValue({ data: { ...ACCEPTED, accepted_at: null, already_member: true } })
  await continueExisting()
  await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith('/communities/community-a'))
  expect(api.post).not.toHaveBeenCalled(); expect(refreshAuthSession).toHaveBeenCalledTimes(1)
  expect(sessionStorage.getItem(ARRIVAL_KEY)).toBeNull()
})
it('refreshes and retries an expired-session acceptance once, then refreshes confirmed admission', async () => {
  socialGraphService.acceptInvitationCode.mockRejectedValueOnce(httpError(401, 'UNAUTHORIZED')).mockResolvedValueOnce({ data: ACCEPTED })
  await continueExisting()
  await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith('/welcome'))
  expect(socialGraphService.acceptInvitationCode.mock.calls).toEqual([[CODE], [CODE]])
  expect(refreshAuthSession).toHaveBeenCalledTimes(2); expect(api.post).not.toHaveBeenCalled()
})
it('terminates after a second 401 and preserves the invitation in sign-in recovery', async () => {
  socialGraphService.acceptInvitationCode.mockRejectedValue(httpError(401, 'UNAUTHORIZED'))
  await continueExisting()
  const link = await screen.findByRole('link', { name: /sign in again/i })
  expect(link).toHaveAttribute('href', `/login?returnTo=${encodeURIComponent(`/invite/${CODE}`)}`)
  expect(socialGraphService.acceptInvitationCode).toHaveBeenCalledTimes(2)
  expect(refreshAuthSession).toHaveBeenCalledTimes(1); expect(sessionStorage.getItem(ARRIVAL_KEY)).toBeNull()
})
it('does not refresh or retry an auth-guard 403', async () => {
  socialGraphService.acceptInvitationCode.mockRejectedValue(httpError(403, 'FORBIDDEN', 'This demo session is read-only'))
  await continueExisting()
  expect(await screen.findByText(/demo session is read.only/i)).toBeInTheDocument()
  expect(refreshAuthSession).not.toHaveBeenCalled(); expect(socialGraphService.acceptInvitationCode).toHaveBeenCalledTimes(1)
})
it('lets a demo visitor register and replace demo state', async () => {
  localStorage.setItem('token', token('demo_read_only')); localStorage.setItem('user', JSON.stringify(USER))
  localStorage.setItem('demoContext', '{"stories":[1]}')
  await register()
  await waitFor(() => expect(refreshAuthSession).toHaveBeenCalled())
  expect(localStorage.getItem('demoContext')).toBeNull()
  expect(api.post).toHaveBeenCalledWith('/auth/register', { name: USER.name, email: USER.email, password: 'a-valid-password' })
})
it('shows the selected real account and allows switching before consuming the code', async () => {
  setAuthSession({ token: token(), refreshToken: 'refresh-a', user: USER }); render(<InvitePage />)
  expect(await screen.findByRole('button', { name: /continue as.*ines.*ines@example.com/i })).toBeInTheDocument()
  expect(socialGraphService.acceptInvitationCode).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: /use a different account/i }))
  expect(await screen.findByLabelText(/full name/i)).toBeInTheDocument()
  expect(localStorage.getItem('token')).toBeNull(); expect(localStorage.getItem('refreshToken')).toBeNull()
  expect(socialGraphService.acceptInvitationCode).not.toHaveBeenCalled()
})
it('reconciles an uncertain acceptance through the full list, without inventing a bond', async () => {
  socialGraphService.acceptInvitationCode.mockRejectedValue(new Error('connection lost after possible commit'))
  // The fresh token may omit this community: it carries at most 15 memberships.
  refreshAuthSession.mockResolvedValue({ token: token(), userId: USER.id, communities: [] })
  communityService.getMyCommunities.mockResolvedValue({ data: { communities: [ { id: INFO.community_id } ], count: 1, total: 1 } })
  await register()
  await waitFor(() => expect(communityService.getMyCommunities).toHaveBeenCalledWith(USER.id))
  const open = await screen.findByRole('button', { name: /open community/i }); fireEvent.click(open)
  expect(mockRouter.push).toHaveBeenCalledWith('/communities/community-a')
  expect(sessionStorage.getItem(ARRIVAL_KEY)).toBeNull(); expect(socialGraphService.acceptInvitationCode).toHaveBeenCalledTimes(1)
})
it('does not infer nonmembership if the community disappeared from the available list', async () => {
  socialGraphService.acceptInvitationCode.mockRejectedValue(httpError(500, 'INTERNAL_ERROR'))
  await register()
  expect(await screen.findByText(/couldn't confirm an active membership/i)).toBeInTheDocument()
  expect(screen.queryByText(/haven't joined|aren't.*member/i)).not.toBeInTheDocument()
  expect(sessionStorage.getItem(ARRIVAL_KEY)).toBeNull(); expect(mockRouter.push).not.toHaveBeenCalled()
})
it.each([409, 503])('explicit transient %s retry never registers twice', async status => {
  socialGraphService.acceptInvitationCode.mockRejectedValueOnce(httpError(status, status === 409 ? 'CONFLICT' : 'ADMISSION_RETRY'))
    .mockResolvedValueOnce({ data: ACCEPTED })
  await register(); fireEvent.click(await screen.findByRole('button', { name: /try invitation again/i }))
  await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith('/welcome'))
  expect(api.post).toHaveBeenCalledTimes(1); expect(socialGraphService.acceptInvitationCode).toHaveBeenCalledTimes(2)
})
it('disables explicit quota retry until Retry-After expires', async () => {
  jest.useFakeTimers()
  socialGraphService.acceptInvitationCode.mockRejectedValue(httpError(429, 'RATE_LIMIT_EXCEEDED', 'Too many invitation attempts. Please try again later.', { 'retry-after': '2' }))
  await register(); const retry = await screen.findByRole('button', { name: /try invitation again/i })
  expect(retry).toBeDisabled(); await act(async () => { jest.advanceTimersByTime(2001) })
  expect(retry).toBeEnabled(); expect(api.post).toHaveBeenCalledTimes(1)
})
it('does not submit registration twice while a delayed response is pending', async () => {
  const pending = deferred(); api.post.mockReturnValue(pending.promise)
  await register()
  const button = screen.getByRole('button', { name: /creating account/i }); fireEvent.click(button)
  expect(api.post).toHaveBeenCalledTimes(1); expect(button).toBeDisabled()
  await act(async () => pending.resolve({ data: { token: token(), refreshToken: 'refresh-a', user: USER } }))
})
it('registration rejection leaves the form and never attempts admission', async () => {
  api.post.mockRejectedValue(httpError(409, 'CONFLICT', 'Email already registered'))
  await register()
  expect(await screen.findByText('Email already registered')).toBeInTheDocument()
  expect(socialGraphService.acceptInvitationCode).not.toHaveBeenCalled(); expect(mockRouter.push).not.toHaveBeenCalled()
})
it('D1 refresh failure retries refresh alone and never creates an arrival bond', async () => {
  socialGraphService.acceptInvitationCode.mockResolvedValue({ data: { ...ACCEPTED, already_member: true } })
  refreshAuthSession.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ userId: USER.id })
  await continueExisting(); expect(await screen.findByText("You're already a member")).toBeInTheDocument()
  fireEvent.click(await screen.findByRole('button', { name: /try refreshing again/i }))
  await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith('/communities/community-a'))
  expect(socialGraphService.acceptInvitationCode).toHaveBeenCalledTimes(1)
  expect(sessionStorage.getItem(ARRIVAL_KEY)).toBeNull()
})
it('does not apply a delayed registration after another account signs in', async () => {
  const pending = deferred(); api.post.mockReturnValue(pending.promise)
  await register()
  const other = { ...USER, id: 'other-account' }
  const otherToken = `e30.${btoa(JSON.stringify({ userId: other.id, communities: [] }))}.sig`
  setAuthSession({ token: otherToken, refreshToken: 'other-refresh', user: other })
  await act(async () => pending.resolve({ data: { token: token(), refreshToken: 'refresh-a', user: USER } }))
  expect(localStorage.getItem('refreshToken')).toBe('other-refresh')
  expect(socialGraphService.acceptInvitationCode).not.toHaveBeenCalled()
})
it('ignores a delayed acceptance after a new login generation selects the same account', async () => {
  const pending = deferred(); socialGraphService.acceptInvitationCode.mockReturnValue(pending.promise)
  await continueExisting()
  setAuthSession({ token: token(), refreshToken: 'new-login', user: USER })
  await act(async () => pending.resolve({ data: ACCEPTED }))
  expect(refreshAuthSession).not.toHaveBeenCalled(); expect(mockRouter.push).not.toHaveBeenCalled()
  expect(sessionStorage.getItem(ARRIVAL_KEY)).toBeNull()
})
it('ignores acceptance that completes after unmount', async () => {
  const pending = deferred(); socialGraphService.acceptInvitationCode.mockReturnValue(pending.promise)
  setAuthSession({ token: token(), refreshToken: 'refresh-a', user: USER })
  const view = render(<InvitePage />)
  fireEvent.click(await screen.findByRole('button', { name: /continue as/i }))
  view.unmount(); await act(async () => pending.resolve({ data: ACCEPTED }))
  expect(refreshAuthSession).not.toHaveBeenCalled(); expect(mockRouter.push).not.toHaveBeenCalled()
})
it('falls back to a 900 second quota wait when Retry-After is absent', async () => {
  jest.useFakeTimers()
  socialGraphService.acceptInvitationCode.mockRejectedValue(httpError(429, 'RATE_LIMIT_EXCEEDED'))
  await register(); const retry = await screen.findByRole('button', { name: /try invitation again/i })
  await act(async () => jest.advanceTimersByTime(899000)); expect(retry).toBeDisabled()
  await act(async () => jest.advanceTimersByTime(1001)); expect(retry).toBeEnabled()
  expect(socialGraphService.acceptInvitationCode).toHaveBeenCalledTimes(1)
})
it('treats a normal token with stale demoContext as an existing real account', async () => {
  setAuthSession({ token: token(), refreshToken: 'refresh-a', user: USER })
  localStorage.setItem('demoContext', '{}'); render(<InvitePage />)
  expect(await screen.findByRole('button', { name: /continue as/i })).toBeInTheDocument()
  expect(screen.queryByLabelText(/full name/i)).not.toBeInTheDocument()
  expect(socialGraphService.acceptInvitationCode).not.toHaveBeenCalled()
})
it('uses all 16 memberships rather than the capped JWT to reconcile a possible commit', async () => {
  socialGraphService.acceptInvitationCode.mockRejectedValue(httpError(500, 'INTERNAL_ERROR'))
  const communities = [...Array.from({ length: 15 }, (_, i) => ({ id: `other-${i}` })), { id: INFO.community_id }]
  refreshAuthSession.mockResolvedValue({ token: token(), userId: USER.id, communities: communities.slice(0, 15) })
  communityService.getMyCommunities.mockResolvedValue({ data: { communities } })
  await register(); expect(await screen.findByRole('button', { name: /open community/i })).toBeInTheDocument()
  expect(socialGraphService.acceptInvitationCode).toHaveBeenCalledTimes(1)
})
it('a used preview stays generic and does not manufacture a receipt', async () => {
  socialGraphService.validateInvitationCode.mockRejectedValue(httpError(400, 'INVITATION_UNAVAILABLE', 'used by someone else'))
  render(<InvitePage />)
  expect(await screen.findByText('This invitation cannot be used. Ask the person who invited you for a new link.')).toBeInTheDocument()
  expect(screen.queryByText(/used by someone else/i)).not.toBeInTheDocument()
  expect(socialGraphService.acceptInvitationCode).not.toHaveBeenCalled()
})
it('requires the newly selected account to be displayed before a stale confirmation can consume', async () => {
  setAuthSession({ token: token(), refreshToken: 'refresh-a', user: USER })
  render(<InvitePage />)
  const staleConfirmation = await screen.findByRole('button', { name: /continue as.*ines/i })
  const other = { id: 'other-account', name: 'Other Person', email: 'other@example.com' }
  const otherToken = `e30.${btoa(JSON.stringify({ userId: other.id, communities: [] }))}.sig`
  setAuthSession({ token: otherToken, refreshToken: 'other-refresh', user: other })
  fireEvent.click(staleConfirmation)
  expect(socialGraphService.acceptInvitationCode).not.toHaveBeenCalled()
  expect(await screen.findByRole('button', { name: /continue as.*other person.*other@example.com/i })).toBeInTheDocument()
  expect(localStorage.getItem('refreshToken')).toBe('other-refresh')
})
it('discards a confirmed receipt when client navigation selects a different invitation', async () => {
  setAuthSession({ token: token(), refreshToken: 'refresh-a', user: USER })
  refreshAuthSession.mockRejectedValueOnce(new Error('offline'))
  const view = render(<InvitePage />)
  fireEvent.click(await screen.findByRole('button', { name: /continue as/i }))
  expect(await screen.findByText('You joined the community')).toBeInTheDocument()
  await screen.findByRole('button', { name: /try refreshing again/i })
  const otherCode = 'KARMYQ-OTHER-2026-Z9QX'
  const otherInfo = { inviter_name: 'Other Inviter', community_name: 'Other Community', community_id: 'community-b' }
  socialGraphService.validateInvitationCode.mockResolvedValue({ data: { data: otherInfo } })
  mockRouter.query = { code: otherCode }; view.rerender(<InvitePage />)
  await screen.findAllByText('Other Inviter')
  expect(screen.queryByText('You joined the community')).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /try refreshing again/i })).not.toBeInTheDocument()
  expect(sessionStorage.getItem(ARRIVAL_KEY)).toBeNull()
  socialGraphService.acceptInvitationCode.mockResolvedValue({ data: { ...ACCEPTED, inviter_id: 'inviter-b', community_id: 'community-b' } })
  refreshAuthSession.mockResolvedValue({ userId: USER.id })
  fireEvent.click(await screen.findByRole('button', { name: /continue as/i }))
  await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith('/welcome'))
  expect(socialGraphService.acceptInvitationCode.mock.calls).toEqual([[CODE], [otherCode]])
  expect(JSON.parse(sessionStorage.getItem(ARRIVAL_KEY)!)).toMatchObject({ inviterId: 'inviter-b', communityId: 'community-b', inviterName: 'Other Inviter' })
})
it('rejects an all-whitespace route code instead of leaving validation pending', async () => {
  mockRouter.query = { code: ' \u00a0\t' }; render(<InvitePage />)
  expect(await screen.findByText('This invitation cannot be used. Ask the person who invited you for a new link.')).toBeInTheDocument()
  expect(socialGraphService.validateInvitationCode).not.toHaveBeenCalled()
})
it('lets a throttled preview retry the same link after Retry-After', async () => {
  jest.useFakeTimers()
  socialGraphService.validateInvitationCode.mockRejectedValueOnce(httpError(429, 'RATE_LIMIT_EXCEEDED', 'Too many requests', { 'retry-after': '2' }))
  render(<InvitePage />)
  expect(await screen.findByText(/too many invitation previews/i)).toBeInTheDocument()
  expect(screen.queryByText(/ask.*new link/i)).not.toBeInTheDocument()
  const retry = screen.getByRole('button', { name: /try this link again/i })
  expect(retry).toBeDisabled(); await act(async () => jest.advanceTimersByTime(2001))
  expect(retry).toBeEnabled(); fireEvent.click(retry)
  expect(await screen.findByLabelText(/full name/i)).toBeInTheDocument()
  expect(socialGraphService.validateInvitationCode.mock.calls).toEqual([[CODE], [CODE]])
  expect(api.post).not.toHaveBeenCalled(); expect(socialGraphService.acceptInvitationCode).not.toHaveBeenCalled()
})
it.each([new Error('network secret'), httpError(503, 'INTERNAL_ERROR', 'server secret')])('keeps transient preview failure retryable without claiming a bad link', async failure => {
  socialGraphService.validateInvitationCode.mockRejectedValueOnce(failure)
  render(<InvitePage />)
  expect(await screen.findByText(/couldn't check this invitation/i)).toBeInTheDocument()
  expect(screen.queryByText(/ask.*new link|network secret|server secret/i)).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: /try this link again/i }))
  expect(await screen.findByLabelText(/full name/i)).toBeInTheDocument()
  expect(api.post).not.toHaveBeenCalled(); expect(socialGraphService.acceptInvitationCode).not.toHaveBeenCalled()
})
