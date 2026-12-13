/**
 * Sprint 153 (BUG-113, AC8): once membership is confirmed by the membership read after a lost
 * acceptance response, "Sign in again" returns to /login, not to the invitation.
 */
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
const mockRouter = { query: {} as Record<string, unknown>, push: jest.fn(), replace: jest.fn(), pathname: '/invite/[code]' }
jest.mock('next/router', () => ({ useRouter: () => mockRouter }))
jest.mock('@/lib/api', () => ({
  api: { post: jest.fn() }, refreshAuthSession: jest.fn(),
  communityService: { getMyCommunities: jest.fn() },
  socialGraphService: { validateInvitationCode: jest.fn(), acceptInvitationCode: jest.fn() },
}))
const { api, refreshAuthSession, socialGraphService, communityService } = require('@/lib/api')
import InvitePage from '../../src/pages/invite/[code]'

const CODE = 'KARMYQ-S153-2026-B113'
const USER = { id: 'member-a', name: 'Ines Invitee', email: 'ines@example.com', communities: [] }
const INFO = { inviter_name: 'Ada', community_name: 'Neighbours', community_id: 'community-a' }
const token = () => `e30.${btoa(JSON.stringify({ userId: USER.id, communities: [] }))}.sig`

beforeEach(() => {
  jest.resetAllMocks(); localStorage.clear(); sessionStorage.clear(); mockRouter.query = { code: CODE }
  socialGraphService.validateInvitationCode.mockResolvedValue({ data: { success: true, data: INFO } })
  api.post.mockResolvedValue({ data: { token: token(), refreshToken: 'refresh-a', user: USER } })
  refreshAuthSession.mockResolvedValue({ token: token(), userId: USER.id, communities: [] })
  jest.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => jest.restoreAllMocks())

async function register() {
  render(<InvitePage />)
  await screen.findByLabelText(/full name/i)
  fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: USER.name } })
  fireEvent.change(screen.getByLabelText(/email/i), { target: { value: USER.email } })
  fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'a-valid-password' } })
  fireEvent.change(screen.getByLabelText(/confirm password/i), { target: { value: 'a-valid-password' } })
  fireEvent.click(screen.getByRole('button', { name: /^join/i }))
}

it('links "Sign in again" to /login when only the membership read confirmed membership', async () => {
  socialGraphService.acceptInvitationCode.mockRejectedValue(new Error('connection lost after possible commit'))
  communityService.getMyCommunities.mockResolvedValue({ data: { communities: [{ id: INFO.community_id }] } })
  await register()
  await screen.findByRole('button', { name: /open community/i })
  expect(screen.getByRole('link', { name: /sign in again/i })).toHaveAttribute('href', '/login')
})

it('keeps the invitation in the sign-in link while membership is unconfirmed', async () => {
  socialGraphService.acceptInvitationCode.mockRejectedValue(new Error('connection lost after possible commit'))
  communityService.getMyCommunities.mockResolvedValue({ data: { communities: [] } })
  await register()
  await waitFor(() => expect(communityService.getMyCommunities).toHaveBeenCalled())
  await screen.findByText(/couldn't confirm an active membership/i)
  expect(screen.getByRole('link', { name: /sign in again/i }).getAttribute('href')).not.toBe('/login')
})
