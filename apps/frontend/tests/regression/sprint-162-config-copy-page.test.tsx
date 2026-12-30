/** Sprint 162 (BUG-136): the browse page says who can copy a hybrid community, and what a copy replaces. */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'

const mockCopy = jest.fn()
jest.mock('@/lib/api', () => ({
  communityService: {
    getThrivingCommunities: jest.fn().mockResolvedValue({
      data: { communities: ['public', 'hybrid'].map((mode) => ({ community_id: mode, name: `The ${mode} one`, member_count: 9, config: { visibility_mode: mode } })) },
    }),
    getMyCommunities: jest.fn().mockResolvedValue({
      data: { communities: [{ id: 'mine', name: 'Mine', creator_id: 'me' }, { id: 'hybrid', name: 'The hybrid one', creator_id: 'them' }] },
    }),
    copyConfigFrom: (...args: unknown[]) => mockCopy(...args),
  },
}))
// One router object, as Next gives: the shared mock returns a new one per render, and the page's effect depends on it.
const mockRouter = { push: jest.fn() }
jest.mock('next/router', () => ({ useRouter: () => mockRouter }))
jest.mock('@/components/Layout', () => ({ __esModule: true, default: ({ children }: any) => <div>{children}</div> }))

import ThrivingCommunitiesPage from '@/pages/communities/configs/public'

const NOTE = /only the community's active members can copy it/i
const card = (name: string) => screen.getByRole('heading', { name }).closest('.bg-surface-raised') as HTMLElement

beforeEach(async () => {
  localStorage.setItem('token', 'token')
  localStorage.setItem('user', JSON.stringify({ id: 'me' }))
  jest.spyOn(window, 'alert').mockImplementation(() => {})
  render(<ThrivingCommunitiesPage />)
  await screen.findAllByRole('button', { name: 'Copy Configuration' })
})
afterEach(() => { localStorage.clear(); jest.restoreAllMocks(); mockCopy.mockReset() })

it('explains hybrid copying on hybrid communities only', () => {
  expect(within(card('The hybrid one')).getByText(NOTE)).toBeInTheDocument()
  expect(within(card('The public one')).queryByText(NOTE)).not.toBeInTheDocument()
})

it('says what a copy replaces and that access stays as it is, and shows the reason when a copy is refused', async () => {
  mockCopy.mockRejectedValue({ response: { data: { message: 'Not a member' } } })
  fireEvent.click(within(card('The hybrid one')).getByRole('button', { name: 'Copy Configuration' }))
  // Codex round 1, finding 10: the copy changes listed rules only. Joining goes by the community's own access type.
  const says = screen.getByText(/replaces that community's karma and trust settings/i)
  expect(says).toHaveTextContent(/such as visibility, member cap and join approval/)
  expect(says).toHaveTextContent(/does not change who can find or join that community, or how many members it takes/)
  fireEvent.click(screen.getAllByRole('button', { name: 'Copy Configuration' }).at(-1)!)
  await waitFor(() => expect(mockCopy).toHaveBeenCalledWith('mine', 'hybrid', true))
  await waitFor(() => expect(window.alert).toHaveBeenCalledWith('Not a member'))
})
