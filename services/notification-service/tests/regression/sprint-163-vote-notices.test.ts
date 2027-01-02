/**
 * Sprint 163: what members are told when a split or fusion vote opens, and when it closes on its date without passing.
 * A notice is stored and read later, so it names the closing time in UTC and links the proposal by its id.
 */
const mockHandlers: Record<string, (job: any) => Promise<void>> = {};
const mockQuery = jest.fn();
const mockCreate = jest.fn();
jest.mock('bull', () => function MockBull() {
  return { process: (type: string, handler: any) => { mockHandlers[type] = handler; }, on: () => undefined };
});
jest.mock('../../src/database/db', () => ({ query: (...args: unknown[]) => mockQuery(...args) }));
jest.mock('../../src/services/notificationService', () => ({ createNotification: (...args: unknown[]) => mockCreate(...args) }));
jest.mock('../../src/lib/expoPush', () => ({ sendPush: jest.fn() }));

import { initEventSubscriber } from '../../src/events/subscriber';
import { generateNotification } from '../../src/templates/notificationTemplates';

const ENDS = '2027-01-07T15:04:30.123Z';
const members: Record<string, string[]> = { A: ['ada', 'ben'], B: ['ben', 'cy'] };

beforeAll(async () => { await initEventSubscriber(); });
beforeEach(() => {
  mockCreate.mockReset().mockResolvedValue(null);
  mockQuery.mockReset().mockImplementation(async (sql: string, [id]: [string]) => (
    /FROM communities\.(split|fusion)_proposals/.test(sql)
      ? { rows: [{ name: 'Community A', group_a_name: 'North', group_b_name: 'South', merged_community_name: 'Both' }] }
      : { rows: (members[id] ?? []).map((user_id) => ({ user_id })) }
  ));
});
const deliver = async (type: string, payload: object) => {
  await mockHandlers[type]({ data: { payload } });
  return mockCreate.mock.calls.map(([{ user_id, type: kind, data }]) => ({ user_id, ...generateNotification(kind, data) }));
};

const splitVote = { community_id: 'A', proposal_id: 'p1', voting_ends_at: ENDS };
const fusionVote = { community_a_id: 'A', community_b_id: 'B', proposal_id: 'p2', voting_ends_at: ENDS };

it('a split vote opened', async () => {
  const sent = await deliver('split_vote_started', splitVote);
  expect(sent.map((n) => n.user_id)).toEqual(['ada', 'ben']);
  expect(sent[0]).toMatchObject({
    title: 'Vote open: should Community A split?',
    body: 'A vote has started on splitting into "North" and "South". Vote by 7 Jan 2027, 15:04 UTC; open the proposal for its current result.',
    action_url: '/communities/A?tab=stewardship&section=split&proposal=p1',
  });
});

it('a split vote closed', async () => {
  const sent = await deliver('split_vote_closed', splitVote);
  expect(sent.map((n) => n.user_id)).toEqual(['ada', 'ben']);
  expect(sent[0]).toMatchObject({
    title: 'The split vote in Community A did not pass',
    body: 'Voting closed — rejected. The split into "North" and "South" did not pass by 7 Jan 2027, 15:04 UTC.',
    action_url: '/communities/A?tab=stewardship&section=split&proposal=p1',
  });
});

it.each([
  ['fusion_vote_started', 'Your community is voting on merging to form "Both". Vote by 7 Jan 2027, 15:04 UTC; open the proposal for its current result.'],
  ['fusion_vote_closed', 'Voting closed — rejected. The merge into "Both" did not pass by 7 Jan 2027, 15:04 UTC.'],
])('%s goes to both communities, each linked to its own page', async (type, body) => {
  const sent = await deliver(type, fusionVote);
  expect(sent.map((n) => [n.user_id, n.action_url])).toEqual([
    ['ada', '/communities/A?tab=stewardship&section=fusion&proposal=p2'], ['ben', '/communities/A?tab=stewardship&section=fusion&proposal=p2'],
    ['ben', '/communities/B?tab=stewardship&section=fusion&proposal=p2'], ['cy', '/communities/B?tab=stewardship&section=fusion&proposal=p2'],
  ]);
  for (const notice of sent) expect(notice.body).toBe(body);
});

it('an opened vote never says how it will end', async () => {
  for (const [type, payload] of [['split_vote_started', splitVote], ['fusion_vote_started', fusionVote]] as const) {
    mockCreate.mockClear();
    for (const notice of await deliver(type, payload)) expect(`${notice.title} ${notice.body}`).not.toMatch(/reject|closed|passed/i);
  }
});
