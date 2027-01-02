/**
 * Sprint 164: a chat message reaches a socket only through the delivery gate, for each person on their own, and only
 * ids go to the other server processes. An idle socket is closed within a minute of its account signing out.
 */
const mockQuery = jest.fn();
const mockSubscribed: Record<string, (text: string) => void> = {};
jest.mock('../../src/database/db', () => ({
  __esModule: true,
  default: { connect: async () => ({ query: (...args: unknown[]) => mockQuery(...args), release: () => undefined }) },
  query: (...args: unknown[]) => mockQuery(...args),
}));
jest.mock('../../src/config/redis', () => ({
  redisClient: { hSet: jest.fn(), hDel: jest.fn(), publish: jest.fn() },
  redisSubscriber: { subscribe: jest.fn() },
}));
import { installLiveAccountCheck } from '@karmyq/shared/middleware';
import { initializeMessageSocket } from '../../src/socket/messageHandler';

const [ADA, BEN, OUTSIDER] = ['1', '2', '3'].map((n) => `${n.repeat(8)}-0000-4000-8000-000000000000`);
const CONVERSATION = 'cccccccc-0000-4000-8000-000000000000';
const MESSAGE = { id: 'eeeeeeee-0000-4000-8000-000000000000', conversation_id: CONVERSATION, sender_id: ADA, content: 'See you at three', status: 'sent', created_at: 't' };
const redis = jest.requireMock('../../src/config/redis');
let accounts: Set<string>;
let parties: string[];
let stored: any;
let validFrom: number | null;

beforeEach(() => {
  accounts = new Set([ADA, BEN, OUTSIDER]);
  parties = [ADA, BEN];
  stored = MESSAGE;
  validFrom = null;
  installLiveAccountCheck(async () => ({ rows: [{ valid_from: validFrom }] }));
  redis.redisClient.hSet.mockResolvedValue(1);
  redis.redisClient.hDel.mockResolvedValue(1);
  redis.redisClient.publish.mockReset().mockResolvedValue(1);
  redis.redisSubscriber.subscribe.mockImplementation(async (channel: string, handler: (text: string) => void) => { mockSubscribed[channel] = handler; });
  for (const name of ['log', 'error'] as const) jest.spyOn(console, name).mockImplementation(() => undefined);
  mockQuery.mockReset().mockImplementation(async (sql: string, params: any[] = []) => {
    if (/FOR KEY SHARE/.test(sql)) return { rows: params[0].filter((id: string) => accounts.has(id)).map((id: string) => ({ id })) };
    if (/IN \(mt\.responder_id, hr\.requester_id\)/.test(sql)) return { rows: parties.includes(params[1]) ? [{}] : [] };
    if (/INSERT INTO messaging\.messages/.test(sql)) return { rows: [MESSAGE] };
    if (/SELECT sender_id FROM messaging\.messages/.test(sql)) return { rows: stored ? [{ sender_id: stored.sender_id }] : [] };
    if (/FROM messaging\.messages m JOIN auth\.users/.test(sql)) return { rows: stored ? [{ ...stored, sender: { id: ADA, name: 'Ada' } }] : [] };
    return { rows: [{ id: ADA, name: 'Ada' }] };
  });
});
afterEach(() => { jest.useRealTimers(); installLiveAccountCheck(undefined); });

/** One server process, with a socket for each person, each with the conversation open. */
async function process_(...people: string[]) {
  const sockets = new Map<string, any>();
  const rooms = new Map([[CONVERSATION, new Set<string>()]]);
  let connect: (socket: any) => Promise<void> = async () => undefined;
  initializeMessageSocket({ on: (_: string, handler: any) => { connect = handler; }, sockets: { sockets, adapter: { rooms } } } as any);
  for (const [i, person] of people.entries()) {
    const handlers: Record<string, any> = {};
    const socket = { id: `s${i}`, data: { userId: person, session: { userId: person, iat: 1000 } }, handlers, emit: jest.fn(), disconnect: jest.fn(), on: (name: string, handler: any) => { handlers[name] = handler; }, join: () => rooms.get(CONVERSATION)!.add(`s${i}`), leave: jest.fn() };
    sockets.set(socket.id, socket);
    await connect(socket);
    await handlers.join_conversation(CONVERSATION);
  }
  const all = [...sockets.values()];
  return { all, seen: () => all.map((socket) => socket.emit.mock.calls.filter(([name]: [string]) => name === 'new_message').map(([, message]: [string, any]) => message.content)) };
}
const send = (socket: any) => socket.handlers.send_message({ conversationId: CONVERSATION, content: MESSAGE.content });

it('shows a message to both people, the sender once, and tells the other processes its id and nothing else', async () => {
  const { all, seen } = await process_(ADA, BEN, BEN);
  await send(all[0]);
  expect(seen()).toEqual([['See you at three'], ['See you at three'], ['See you at three']]);
  const [[, published]] = redis.redisClient.publish.mock.calls;
  expect(JSON.parse(published)).toEqual({ type: 'message_stored', conversationId: CONVERSATION, messageId: MESSAGE.id, sourceInstanceId: expect.any(String) });
});

it.each([
  ['has left', () => { accounts.delete(BEN); }],
  ['is no longer a party of the conversation', () => { parties = [ADA]; }],
])('does not show it to someone who %s since they opened the conversation', async (_name, change) => {
  const { all, seen } = await process_(ADA, BEN);
  change();
  await send(all[0]);
  expect(seen()).toEqual([['See you at three'], []]);
});

it('shows a message that another process stored, after the same checks', async () => {
  const { seen } = await process_(BEN);
  const arrive = async () => {
    mockSubscribed['karmyq:messaging'](JSON.stringify({ type: 'message_stored', conversationId: CONVERSATION, messageId: MESSAGE.id, sourceInstanceId: 'another' }));
    await new Promise((resolve) => setTimeout(resolve, 20));
  };
  await arrive();
  expect(seen()).toEqual([['See you at three']]);
  stored = undefined; // taken back in between
  await arrive();
  expect(seen()).toEqual([['See you at three']]);
});

it('closes a socket that only listens within a minute, and one that speaks at once', async () => {
  jest.useFakeTimers();
  const { all } = await process_(ADA, BEN);
  validFrom = 2000;
  await send(all[0]);
  expect(all.map(({ disconnect }) => disconnect.mock.calls.length)).toEqual([1, 0]);
  expect(mockQuery.mock.calls.some(([sql]) => /INSERT INTO messaging\.messages/.test(sql))).toBe(false);
  await jest.advanceTimersByTimeAsync(60_000);
  expect(all[1].disconnect).toHaveBeenCalledWith(true);
});
