/**
 * Sprint 153 (R4, D7): conversation participants go out through the shared conversation_participant
 * allowlist: id and name for each party, an email only on the caller's own entry, nothing else.
 */
const mockQuery = jest.fn();
jest.mock('../../src/database/db', () => ({ query: (...args: unknown[]) => mockQuery(...args) }));

import { getConversation, getMessages, getUserConversations, sendMessage } from '../../src/services/messageService';
import { routerRequest } from '../helpers/routerRequest';
import { R4_PROBE_KEY, responseOutsideAllowlists } from '../../../../tests/regression/helpers/r4-response';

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

// Codex PR round 1: the last message, the message history and the sent message go out through the shared
// conversation_message allowlist too, with the sender cut to id and name.
describe('messages through the shared allowlist (R4)', () => {
  const stored = { id: 'm1', conversation_id: CONVERSATION, sender_id: THEM, content: 'hi', status: 'sent',
    created_at: 'x', expires_at: 'y', forgotten_at: null };

  it('cuts the listed conversation\'s last message and drops unknown conversation columns', async () => {
    mockQuery.mockResolvedValueOnce(rows([{ id: CONVERSATION, participants, secret_column: 'leak',
      last_message: { ...stored, sender_email: 'them@example.test' } }]));
    const [conversation] = await getUserConversations(ME);
    expect(conversation).not.toHaveProperty('secret_column');
    expect(conversation.last_message).toEqual({ id: 'm1', conversation_id: CONVERSATION, sender_id: THEM,
      content: 'hi', status: 'sent', created_at: 'x' });
  });

  it('cuts each message in the history and its sender', async () => {
    mockQuery
      .mockResolvedValueOnce(rows([{ '?column?': 1 }]))
      .mockResolvedValueOnce(rows([{ ...stored, sender: { id: THEM, name: 'Them', email: 'them@example.test' } }]));
    const [message] = await getMessages(CONVERSATION, ME);
    expect(message).toEqual({ id: 'm1', conversation_id: CONVERSATION, sender_id: THEM, content: 'hi', status: 'sent',
      created_at: 'x', sender: { id: THEM, name: 'Them' } });
  });

  it('cuts the sent message and its sender', async () => {
    mockQuery
      .mockResolvedValueOnce(rows([{ '?column?': 1 }]))
      .mockResolvedValueOnce(rows([stored]))
      .mockResolvedValueOnce(rows([]))
      .mockResolvedValueOnce(rows([{ id: ME, name: 'Me', email: 'me@example.test' }]));
    const message = await sendMessage(CONVERSATION, ME, 'hi');
    expect(message).not.toHaveProperty('expires_at');
    expect(message.sender).toEqual({ id: ME, name: 'Me' });
  });
});

// Sprint 153 (R4, Codex PR round 2): what each conversation read really sends, through the real router. Every
// mocked row carries extra columns (a phone, a sender email, an expiry and a probe column).
describe('R4 response (Codex PR round 2)', () => {
  const MATCH = 'aaaaaaaa-0000-4000-8000-000000000004';
  const leak = { [R4_PROBE_KEY]: 'leak', phone: '555-0100' };
  const message = { id: 'm1', conversation_id: CONVERSATION, sender_id: THEM, content: 'hi', status: 'sent',
    created_at: 'x', expires_at: 'y', forgotten_at: null, ...leak,
    sender: { id: THEM, name: 'Them', email: 'them@example.test', ...leak } };
  const conversation = { id: CONVERSATION, request_match_id: MATCH, created_at: 'x', updated_at: 'x', ...leak,
    participants: participants.map((p) => ({ ...p, ...leak })), last_message: message };

  /** GET a path from the real router as ME. */
  async function get(path: string): Promise<{ status: number; body: any }> {
    const res = await routerRequest(ME, path);
    return { status: res.status, body: JSON.parse(res.text) };
  }

  beforeEach(() => {
    mockQuery.mockImplementation(async (sql: string) => {
      if (/FROM requests\.matches m\s+JOIN requests\.help_requests r/i.test(sql)) return rows([{ requester_id: ME, responder_id: THEM }]);
      if (/party_count/.test(sql)) return rows([{ ...conversation, party_count: 2 }]);
      if (/json_agg/.test(sql)) return rows([conversation]);
      if (/requester_id/.test(sql) && /responder_id/.test(sql)) return rows([{ requester_id: ME, responder_id: THEM }]);
      if (/FROM messaging\.messages/.test(sql)) return rows([message]);
      return rows([{ '?column?': 1 }]);
    });
  });

  const check = async (url: string, route: string, envelope: string[] = []) => {
    const res = await get(url);
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body.data)).toContain('hi');
    expect(responseOutsideAllowlists('messaging-service', route, res.body, { viewer: { id: ME, audiences: ['member'] }, envelope })).toEqual([]);
  };

  it('R4 response: GET /conversations', () => check('/conversations', '/conversations'));
  it('R4 response: GET /conversations/:conversationId', () =>
    check(`/conversations/${CONVERSATION}`, '/conversations/:conversationId'));
  it('R4 response: GET /conversations/:conversationId/messages', () =>
    check(`/conversations/${CONVERSATION}/messages`, '/conversations/:conversationId/messages'));
  it('R4 response: GET /match/:matchId', () => check(`/match/${MATCH}`, '/match/:matchId', ['conversation_id', 'messages']));
});
