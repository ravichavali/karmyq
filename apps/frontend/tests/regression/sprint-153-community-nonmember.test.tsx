/**
 * Sprint 153 (R1, AC10): a non-member's community view shows the count and a join prompt, with no
 * member list and no steward name; optional people fields render only when the API sends them.
 */
import * as fs from 'fs'
import * as path from 'path'
import { render, screen } from '@testing-library/react'

jest.mock('../../src/lib/api', () => ({ communityService: {} }))
jest.mock('../../src/hooks/usePlatformAdmin', () => ({ usePlatformAdmin: () => ({ platformAdmin: false }) }), { virtual: false })
jest.mock('../../src/contexts/MessagingContext', () => ({ useMessaging: jest.fn() }))

import ActiveTab from '../../src/components/community/tabs/ActiveTab'
import CommunityHero from '../../src/components/community/CommunityHero'

const NON_MEMBER_COMMUNITY: any = {
  id: 'c-1', name: 'Neighbours', description: 'Help each other', current_members: 7, max_members: 150,
  access_type: 'public', status: 'active',
}

it.each([
  ['no members field', NON_MEMBER_COMMUNITY],
  ['an empty member list', { ...NON_MEMBER_COMMUNITY, members: [] }],
])('ActiveTab shows the count and a join prompt for a non-member (%s)', (_label, community) => {
  render(
    <ActiveTab community={community} norms={[]} currentUser={{ id: 'u-9' }} isAdmin={false}
      isAdminOrMod={false} isMember={false} communityId="c-1" refetchCommunity={async () => {}} refetchNorms={async () => {}} />,
  )
  expect(screen.getByText(/members \(7\)/i)).toBeInTheDocument()
  expect(screen.getByText(/join this community to see who/i)).toBeInTheDocument()
  expect(screen.queryByText(/invited by/i)).not.toBeInTheDocument()
  expect(document.querySelector('.animate-pulse')).toBeNull()
})

it('CommunityHero names no steward when the API sends no creator', () => {
  render(
    <CommunityHero community={NON_MEMBER_COMMUNITY} isMember={false} isPending={false} isAdmin={false}
      joiningCommunity={false} onJoin={() => {}} onLeave={() => {}} onShowFission={() => {}} />,
  )
  expect(screen.queryByText(/stewarded by/i)).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: /join community/i })).toBeInTheDocument()
})

it('the community list renders "by" only when a creator name is sent', () => {
  const src = fs.readFileSync(path.resolve(__dirname, '../../src/pages/communities/index.tsx'), 'utf8')
  expect(src).toMatch(/\{community\.creator_name && <span>by \{community\.creator_name\}<\/span>\}/)
})

it('ChatWindow shows no email subtitle when the other party carries none', () => {
  const { useMessaging } = require('../../src/contexts/MessagingContext')
  useMessaging.mockReturnValue({
    messages: [], loading: false, error: null, typing: [], sendMessage: jest.fn(), startTyping: jest.fn(),
    selectConversation: jest.fn(),
    currentConversation: { id: 'conv-1', participants: [{ id: 'me', name: 'Me', email: 'me@example.com' }, { id: 'them', name: 'Sam' }] },
  })
  localStorage.setItem('user', JSON.stringify({ id: 'me' }))
  window.HTMLElement.prototype.scrollIntoView = jest.fn()
  const ChatWindow = require('../../src/components/ChatWindow').default
  const { container } = render(<ChatWindow conversationId="conv-1" />)
  expect(container.querySelector('.chat-subtitle')).toBeNull()
})

it('ActiveTab names no proposer on an expanded norm when the API sends none (non-member)', () => {
  const { fireEvent } = require('@testing-library/react')
  const norm = { id: 'n-1', description: 'Be kind', rationale: '', status: 'active', approval_count: 2, created_at: '2026-12-01' }
  render(
    <ActiveTab community={NON_MEMBER_COMMUNITY} norms={[norm]} currentUser={{ id: 'u-9' }} isAdmin={false}
      isAdminOrMod={false} isMember={false} communityId="c-1" refetchCommunity={async () => {}} refetchNorms={async () => {}} />,
  )
  fireEvent.click(screen.getByText(/Community Norms \(1\)/))
  fireEvent.click(screen.getByText('Be kind'))
  expect(screen.getByText(/2 approvals/)).toBeInTheDocument()
  expect(screen.queryByText(/Proposed by/)).toBeNull()
})
