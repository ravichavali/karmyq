/**
 * Sprint 163 (Codex round 1): the queue runs a failed job again from its start, so a vote's notice must reach each member
 * once however often the job runs, and one member's failure must not keep it from the others.
 *
 * The real handlers and `createNotification` run here on a table kept in memory. The lock is proven on real SQL in
 * tests/integration/sprint-163-votes-that-end.integration.test.ts.
 */
const mockHandlers: Record<string, (job: any) => Promise<void>> = {};
const mockQuery = jest.fn();
jest.mock('bull', () => function MockBull() {
  return { process: (type: string, handler: any) => { mockHandlers[type] = handler; }, on: () => undefined };
});
jest.mock('../../src/database/db', () => ({
  query: (...args: any[]) => mockQuery(...args),
  getClient: async () => ({ query: (...args: any[]) => mockQuery(...args), release: () => undefined }),
}));
jest.mock('../../src/lib/expoPush', () => ({ sendPush: jest.fn() }));

import { initEventSubscriber } from '../../src/events/subscriber';
import { notificationEmitter } from '../../src/services/notificationService';

const members: Record<string, string[]> = { A: ['ada', 'ben'], B: ['ben', 'cy'] };
const payload = {
  community_id: 'A', community_a_id: 'A', community_b_id: 'B', proposal_id: 'p1',
  voting_ends_at: '2027-01-07T15:04:00.000Z',
};
let stored: Array<{ user: string; type: string; data: any }>;
let failFor: string | null;

beforeAll(async () => { await initEventSubscriber(); });
beforeEach(() => {
  stored = [];
  failFor = null;
  mockQuery.mockReset().mockImplementation(async (sql: string, params: any[] = []) => {
    if (/FROM communities\.(split|fusion)_proposals/.test(sql)) return { rows: [{ name: 'A', group_a_name: 'North', group_b_name: 'South', merged_community_name: 'Both' }] };
    if (/SELECT user_id FROM communities\.members/.test(sql)) return { rows: members[params[0]].map((user_id) => ({ user_id })) };
    if (/SELECT id FROM notifications\.notifications/.test(sql)) {
      const wanted = Object.entries(JSON.parse(params[2]));
      return { rows: stored.filter((n) => n.user === params[0] && n.type === params[1] && wanted.every(([key, value]) => n.data[key] === value)) };
    }
    if (/INSERT INTO notifications\.notifications/.test(sql)) {
      if (params[0] === failFor) throw new Error(`could not notify ${failFor}`);
      stored.push({ user: params[0], type: params[1], data: JSON.parse(params[4]) });
      return { rows: [{ id: 'n' }] };
    }
    return { rows: [] };
  });
});
const told = () => stored.map((n) => `${n.user}@${n.data.community_id}`).sort();

it.each([
  ['split_vote_started', 'ada', ['ada@A', 'ben@A']],
  ['split_vote_closed', 'ada', ['ada@A', 'ben@A']],
  ['fusion_vote_started', 'ada', ['ada@A', 'ben@A', 'ben@B', 'cy@B']],
  ['fusion_vote_closed', 'ada', ['ada@A', 'ben@A', 'ben@B', 'cy@B']],
])('%s reaches everyone once, though it fails for one person and runs again', async (type, unlucky, everyone) => {
  const emit = jest.spyOn(notificationEmitter, 'emit');
  failFor = unlucky;
  await expect(mockHandlers[type]({ data: { payload } })).rejects.toThrow('could not notify');
  expect(told()).toEqual(everyone.filter((who) => !who.startsWith(unlucky))); // nobody else waits for the second run
  failFor = null;
  await mockHandlers[type]({ data: { payload } });
  await mockHandlers[type]({ data: { payload } });
  expect(told()).toEqual(everyone);
  expect(emit.mock.calls.filter(([name]) => name === 'notification')).toHaveLength(everyone.length);
  emit.mockRestore();
});

it('tells members of the next vote too, and of the same vote closing', async () => {
  await mockHandlers.split_vote_started({ data: { payload } });
  await mockHandlers.split_vote_closed({ data: { payload } });
  await mockHandlers.split_vote_started({ data: { payload: { ...payload, proposal_id: 'p2' } } });
  expect(stored).toHaveLength(6);
});
