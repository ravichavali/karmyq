/**
 * Sprint 153 (R4, D7): conversation participants go out through the shared conversation_participant
 * allowlist: id and name for each party, an email only on the caller's own entry, nothing else.
 */
const mockQuery = jest.fn();
jest.mock('../../src/database/db', () => ({ query: (...args: unknown[]) => mockQuery(...args) }));

import { getConversation, getUserConversations } from '../../src/services/messageService';

const ME = '11111111-0000-4000-8000-000000000001';
const THEM = '22222222-0000-4000-8000-000000000002';
const CONVERSATION = 'cccccccc-0000-4000-8000-000000000003';
const rows = (r: unknown[]) => ({ rows: r, rowCount: r.length });

const participants = [
  { id: ME, name: 'Me', email: 'me@example.test', phone: '555-0100' },
  { id: THEM, name: 'Them', email: 'them@example.test', phone: '555-0101' },
];

beforeEach(() => mockQuery.mockReset());

it('lists conversations with participants cut to the allowlist', async () => {
  mockQuery.mockResolvedValueOnce(rows([{ id: CONVERSATION, participants }]));
  const [conversation] = await getUserConversations(ME);
  expect(conversation.participants).toEqual([
    { id: ME, name: 'Me', email: 'me@example.test' },
    { id: THEM, name: 'Them' },
  ]);
});

it('returns one conversation with participants cut to the allowlist', async () => {
  mockQuery
    .mockResolvedValueOnce(rows([{ requester_id: ME, responder_id: THEM }]))
    .mockResolvedValueOnce(rows([{ id: CONVERSATION, participants }]));
  const conversation = await getConversation(CONVERSATION, ME);
  expect(conversation.participants).toEqual([
    { id: ME, name: 'Me', email: 'me@example.test' },
    { id: THEM, name: 'Them' },
  ]);
});
