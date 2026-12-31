/**
 * Sprint 163 PR A (BUG-152): creating a community asks one question about joining, and what the founder sees last is what
 * is sent. A template and the setup answers only suggest.
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'

const mockTemplates = jest.fn()
const mockCreate = jest.fn()
jest.mock('@/lib/api', () => ({
  communityService: { getConfigTemplates: (...args: unknown[]) => mockTemplates(...args), createCommunity: (...args: unknown[]) => mockCreate(...args) },
  requestService: { getSchemas: jest.fn().mockResolvedValue({ data: { schemas: [] } }) },
}))
const mockRouter = { query: {} as Record<string, string>, push: jest.fn(), replace: jest.fn() }
jest.mock('next/router', () => ({ useRouter: () => mockRouter }))
jest.mock('next/dynamic', () => () => require('@/components/CommunityConfigEditor').default)
jest.mock('@/hooks/usePlatformAdmin', () => ({ usePlatformAdmin: () => ({ platformAdmin: false }) }))
jest.mock('@/components/Layout', () => ({ __esModule: true, default: ({ children }: any) => <div>{children}</div> }))
let mockAnswers: Record<string, unknown> = {}
jest.mock('@/components/CommunityTrustQuestionnaire', () => ({ onComplete }: any) => (
  <button onClick={() => onComplete(mockAnswers)}>Finish the questions</button>
))

import NewCommunityPage from '../../src/pages/communities/new'

const TEMPLATE = {
  id: 't1', name: 'Quiet street', description: 'Small', usage_count: 3,
  full_config: {
    member_cap: 40, join_approval_required: true, visibility_mode: 'hybrid', karma_split_helper: 80, karma_split_requestor: 20,
    karma_decay_half_life_days: 90, trust_depth_weight: 0.8, trust_breadth_weight: 0.2, trust_decay_half_life_days: 60,
    min_interactions_for_trust: 2, enabled_request_types: [{ name: 'generic', description: 'Any help', karma_multiplier: 1 }],
  },
}
const approval = () => screen.getByRole('radio', { name: 'Approval required' })
const open = () => screen.getByRole('radio', { name: 'Open' })
const cap = () => screen.getByLabelText('Maximum members')
const named = () => {
  fireEvent.change(screen.getByLabelText(/Community Name/), { target: { value: 'Elm Street' } })
  fireEvent.click(screen.getByRole('button', { name: /^Next/ }))
}
const answered = () => fireEvent.click(screen.getByRole('button', { name: 'Finish the questions' }))
const created = async () => {
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Create Community' })) })
  return mockCreate.mock.calls.at(-1)?.[0]
}

beforeEach(() => {
  mockAnswers = {}
  mockRouter.query = {}
  mockTemplates.mockReset().mockResolvedValue({ data: { templates: [TEMPLATE] } })
  mockCreate.mockReset().mockResolvedValue({ data: { community: { id: 'new-1' } } })
  localStorage.setItem('user', JSON.stringify({ id: 'founder-1' }))
  jest.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => { jest.restoreAllMocks(); localStorage.clear() })

it('starts open with room for 150, asks once, and sends copies that agree with it', async () => {
  render(<NewCommunityPage />)
  named()
  answered()
  expect(screen.getAllByText('Can people join right away, or ask to join?')).toHaveLength(1)
  expect(open()).toBeChecked()
  const sent = await created()
  expect(sent).toMatchObject({ access_type: 'public', max_members: 150, config: { custom_config: { join_approval_required: false, member_cap: 150 } } })
  expect(sent.config.template_id).toBeUndefined()
  expect(JSON.stringify(sent)).not.toMatch(/outsider_response|base_karma_pool|max_hops|request_approval|lockout|joining_counts/)
  expect(document.body.textContent).not.toMatch(/invite only/i)
})

it('lets the setup answers suggest, and the founder’s own choice win', async () => {
  mockAnswers = { join_approval_required: true, member_cap: 50, visibility_mode: 'members_only' }
  render(<NewCommunityPage />)
  named()
  answered()
  expect(approval()).toBeChecked()
  expect(cap()).toHaveValue(50)
  fireEvent.change(cap(), { target: { value: '30' } })
  expect(await created()).toMatchObject({
    access_type: 'private', max_members: 30, config: { custom_config: { join_approval_required: true, member_cap: 30, visibility_mode: 'members_only' } },
  })
})

it('fills in a template and keeps its values under an edit of one of them', async () => {
  mockRouter.query = { template: 't1' }
  render(<NewCommunityPage />)
  await screen.findByText('Using Template: Quiet street')
  named()
  expect(approval()).toBeChecked()
  expect(cap()).toHaveValue(40)
  fireEvent.click(screen.getByRole('button', { name: 'Karma Mechanics' }))
  fireEvent.change(screen.getAllByRole('slider')[0], { target: { value: '55' } })
  fireEvent.click(open())
  expect(await created()).toMatchObject({
    access_type: 'public', max_members: 40,
    config: { template_id: 't1', custom_config: { karma_split_helper: 55, karma_split_requestor: 20, visibility_mode: 'hybrid', join_approval_required: false, member_cap: 40 } },
  })
})

it('goes back to the usual settings when the template is removed', async () => {
  mockRouter.query = { template: 't1' }
  render(<NewCommunityPage />)
  fireEvent.click(await screen.findByRole('button', { name: 'Remove Template' }))
  named()
  answered()
  const sent = await created()
  expect(sent).toMatchObject({ access_type: 'public', max_members: 150, config: { custom_config: { karma_split_helper: 60, visibility_mode: 'public' } } })
  expect(sent.config.template_id).toBeUndefined()
})

it('says so when the template can’t be loaded, and still works', async () => {
  mockRouter.query = { template: 't1' }
  mockTemplates.mockRejectedValue(new Error('down'))
  render(<NewCommunityPage />)
  await screen.findByText(/template could not be loaded/)
  named()
  answered()
  expect(await created()).toMatchObject({ access_type: 'public', max_members: 150 })
})

it.each(['', '0', '151', '1.5'])('sends nothing with a size of "%s"', async (value) => {
  render(<NewCommunityPage />)
  named()
  answered()
  fireEvent.change(cap(), { target: { value } })
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Create Community' })) })
  expect(mockCreate).not.toHaveBeenCalled()
  await waitFor(() => expect(screen.getByText('Please fix configuration errors before creating')).toBeInTheDocument())
})
