/**
 * Sprint 153 (ADR-111, D7): a conversation belongs to the two parties of its match, read from the match.
 * A body list of participants is ignored, a socket joins a conversation's room only for a party, and the
 * people a conversation lists are the parties, with an email only on the caller's own entry.
 */
import express from 'express';
import type { AddressInfo } from 'net';

const mockQuery = jest.fn();
jest.mock('../../src/database/db', () => ({ query: (...args: unknown[]) => mockQuery(...args) }));
jest.mock('../../src/config/redis', () => ({
  redisClient: { hSet: jest.fn(), hDel: jest.fn(), publish: jest.fn() },
  redisSubscriber: { subscribe: jest.fn() },
}));

import messagesRouter from '../../src/routes/messages';
import { getConversation } from '../../src/services/messageService';
import { initializeMessageSocket } from '../../src/socket/messageHandler';

const MATCH = 'aaaaaaaa-0000-4000-8000-000000000001';
const CONVERSATION = 'cccccccc-0000-4000-8000-000000000002';
const REQUESTER = '11111111-0000-4000-8000-000000000003';
const RESPONDER = '22222222-0000-4000-8000-000000000004';
const OUTSIDER = '33333333-0000-4000-8000-000000000005';

const rows = (r: unknown[]) => ({ rows: r, rowCount: r.length });
const PARTY_SQL = /\$2 IN \(mt\.responder_id, hr\.requester_id\)/;

function app(userId: string) {
  const server = express();
  server.use(express.json());
  server.use((req: any, _res, next) => { req.user = { userId, email: 'x@example.test' }; next(); });
  server.use('/', messagesRouter);
  return server;
}

/** POST a JSON body to the router through a real local server (no extra test dependency). */
async function post(userId: string, path: string, body: object): Promise<{ status: number; body: string }> {
  const listener = app(userId).listen(0);
  try {
    const { port } = listener.address() as AddressInfo;
    const res = await fetch(`http://127.0.0.1:${port}${path}`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
    });
    return { status: res.status, body: await res.text() };
  } finally {
    await new Promise((resolve) => listener.close(resolve));
  }
}

/** Match parties are REQUESTER and RESPONDER; the outsider is a participant row only (planted earlier). */
function installDb() {
  mockQuery.mockImplementation(async (sql: string, params: unknown[] = []) => {
    if (/FROM requests\.matches m\s+JOIN requests\.help_requests r/i.test(sql)) {
      return params[0] === MATCH ? rows([{ responder_id: RESPONDER, requester_id: REQUESTER }]) : rows([]);
    }
    if (PARTY_SQL.test(sql)) {
      return [REQUESTER, RESPONDER].includes(String(params[1])) ? rows([{ '?column?': 1 }]) : rows([]);
    }
    if (/FROM messaging\.conversations c\s+WHERE c\.request_match_id/i.test(sql)) return rows([]);
    if (/INSERT INTO messaging\.conversations/i.test(sql)) return rows([{ id: CONVERSATION, request_match_id: MATCH }]);
    if (/INSERT INTO messaging\.conversation_participants/i.test(sql)) return rows([]);
    if (/FROM messaging\.conversations c\s+WHERE c\.id = \$1/i.test(sql)) return rows([{ id: CONVERSATION, participants: [] }]);
    return rows([]);
  });
}

/** The party ids written to conversation_participants, across every statement that writes them. */
const participantInserts = () => mockQuery.mock.calls
  .filter(([sql]) => /INSERT INTO messaging\.conversation_participants/.test(String(sql)))
  .flatMap(([, params]) => (params as unknown[])[1] as string[]);

beforeEach(() => {
  // The root jest config resets mock implementations before each test, so they are installed here.
  const redis = jest.requireMock('../../src/config/redis');
  redis.redisClient.hSet.mockResolvedValue(1);
  redis.redisClient.hDel.mockResolvedValue(1);
  redis.redisClient.publish.mockResolvedValue(1);
  redis.redisSubscriber.subscribe.mockResolvedValue(undefined);
  mockQuery.mockReset();
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  jest.spyOn(console, 'log').mockImplementation(() => undefined);
  installDb();
});

describe('POST /conversations (D7)', () => {
  it('refuses a caller who is not a party of the match, whatever participant ids they send (red case)', async () => {
    const res = await post(OUTSIDER, '/conversations', { match_id: MATCH, participant_ids: [OUTSIDER, REQUESTER] });
    expect(res.status).toBe(403);
    expect(mockQuery.mock.calls.some(([sql]) => /INSERT INTO/.test(String(sql)))).toBe(false);
  });

  it('puts only the match parties on a new conversation, ignoring extra ids (red case)', async () => {
    const res = await post(REQUESTER, '/conversations', { match_id: MATCH, participant_ids: [REQUESTER, OUTSIDER] });
    expect(res.status).toBe(200);
    expect(participantInserts().sort()).toEqual([REQUESTER, RESPONDER].sort());
  });

  it('writes a new conversation and both parties in one statement (Codex PR round 1)', async () => {
    const res = await post(REQUESTER, '/conversations', { match_id: MATCH, participant_ids: [REQUESTER] });
    expect(res.status).toBe(200);
    const writes = mockQuery.mock.calls.filter(([sql]) => /INSERT INTO/.test(String(sql)));
    expect(writes).toHaveLength(1);
    expect(String(writes[0][0])).toMatch(/INSERT INTO messaging\.conversations[\s\S]*INSERT INTO messaging\.conversation_participants/);
    expect([...(writes[0][1] as unknown[])[1] as string[]].sort()).toEqual([REQUESTER, RESPONDER].sort());
  });

  it('adds a missing party to an existing conversation (Codex PR round 1, red case)', async () => {
    const base = mockQuery.getMockImplementation()!;
    // An existing conversation whose participant rows hold only the requester: the responder must be added.
    mockQuery.mockImplementation(async (sql: string, params: unknown[] = []) =>
      /FROM messaging\.conversations c\s+WHERE c\.request_match_id/i.test(sql)
        ? rows([{ id: CONVERSATION, request_match_id: MATCH, party_count: 1 }])
        : base(sql, params));
    const res = await post(RESPONDER, '/conversations', { match_id: MATCH, participant_ids: [] });
    expect(res.status).toBe(200);
    expect(mockQuery.mock.calls.some(([sql]) => /INSERT INTO messaging\.conversations\b(?!_)/.test(String(sql)))).toBe(false);
    expect(participantInserts().sort()).toEqual([REQUESTER, RESPONDER].sort());
    const upsert = mockQuery.mock.calls.find(([sql]) => /INSERT INTO messaging\.conversation_participants/.test(String(sql)))!;
    expect(String(upsert[0])).toMatch(/ON CONFLICT \(conversation_id, participant_id\) DO NOTHING/);
    expect((upsert[1] as unknown[])[0]).toBe(CONVERSATION);
  });

  it('writes nothing when both parties are already on the existing conversation', async () => {
    const base = mockQuery.getMockImplementation()!;
    mockQuery.mockImplementation(async (sql: string, params: unknown[] = []) =>
      /FROM messaging\.conversations c\s+WHERE c\.request_match_id/i.test(sql)
        ? rows([{ id: CONVERSATION, request_match_id: MATCH, party_count: 2 }])
        : base(sql, params));
    const res = await post(RESPONDER, '/conversations', { match_id: MATCH, participant_ids: [] });
    expect(res.status).toBe(200);
    expect(mockQuery.mock.calls.some(([sql]) => /INSERT INTO/.test(String(sql)))).toBe(false);
    expect(res.body).not.toContain('party_count');
  });

  it('gives a missing match the same refusal as someone else\'s match', async () => {
    const res = await post(REQUESTER, '/conversations', { match_id: 'aaaaaaaa-0000-4000-8000-0000000000ff', participant_ids: [REQUESTER] });
    expect(res.status).toBe(403);
  });
});

describe('conversation reads (D7, R4)', () => {
  it('refuses a participant row that is not a party of the match', async () => {
    await expect(getConversation(CONVERSATION, OUTSIDER)).rejects.toThrow('not a participant');
  });

  it('lists only the parties, with an email on the caller\'s own entry only', async () => {
    await getConversation(CONVERSATION, REQUESTER);
    const [sql, params] = mockQuery.mock.calls.find(([s]) => /FROM messaging\.conversations c\s+WHERE c\.id = \$1/.test(String(s)))!;
    expect(sql).toMatch(/'email', CASE WHEN u\.id = \$2 THEN u\.email END/);
    expect(sql).toMatch(/u\.id IN \(pm\.responder_id, pr\.requester_id\)/);
    expect(params).toEqual([CONVERSATION, REQUESTER]);
  });
});

describe('socket join_conversation (D7)', () => {
  function connect(userId: string) {
    let onConnection: (socket: any) => Promise<void> = async () => undefined;
    const io: any = { on: (_event: string, cb: any) => { onConnection = cb; }, to: () => ({ emit: jest.fn() }) };
    initializeMessageSocket(io);
    const handlers: Record<string, (...args: any[]) => any> = {};
    const socket = {
      id: 'socket-1', data: { userId },
      on: (event: string, cb: any) => { handlers[event] = cb; },
      join: jest.fn(), leave: jest.fn(), emit: jest.fn(), disconnect: jest.fn(),
      to: () => ({ emit: jest.fn() }),
    };
    return { ready: onConnection(socket), socket, handlers };
  }

  it('does not join a non-party to the room (red case)', async () => {
    const { ready, socket, handlers } = connect(OUTSIDER);
    await ready;
    await handlers.join_conversation(CONVERSATION);
    expect(socket.join).not.toHaveBeenCalled();
    expect(socket.emit).toHaveBeenCalledWith('conversation_error', expect.objectContaining({ conversationId: CONVERSATION }));
  });

  it('joins a party to the room', async () => {
    const { ready, socket, handlers } = connect(RESPONDER);
    await ready;
    await handlers.join_conversation(CONVERSATION);
    expect(socket.join).toHaveBeenCalledWith(CONVERSATION);
  });

  it('does not join for a malformed conversation id, and reads nothing', async () => {
    const { ready, socket, handlers } = connect(RESPONDER);
    await ready;
    mockQuery.mockClear();
    await handlers.join_conversation('not-a-uuid');
    expect(socket.join).not.toHaveBeenCalled();
    expect(mockQuery).not.toHaveBeenCalled();
  });
});
