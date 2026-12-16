import { getKarmaDecayDays } from '../../src/database/communityDecayDb';
import { getUserKarmaWithDecay } from '../../src/services/karmaService';
import * as karmaService from '../../src/services/karmaService';

const mockQuery = jest.fn();
jest.mock('../../src/database/db', () => ({
  query: (...args: unknown[]) => mockQuery(...args),
}));

const now = Date.parse('2026-12-15T12:00:00Z');
const day = 86_400_000;
const userId = '10000000-0000-4000-8000-000000000001';
const communityId = '20000000-0000-4000-8000-000000000001';

beforeEach(() => {
  jest.spyOn(Date, 'now').mockReturnValue(now);
  mockQuery.mockReset();
});

afterEach(() => jest.restoreAllMocks());

it.each([[0, 100], [30, 50], [180, 100 * Math.pow(0.5, 1 / 6)]])(
  'computes the exact unrounded score for a %s-day half-life',
  (halfLife, expected) => {
    type Compute = (records: { points: number; created_at: Date }[], days: number, clock: number) => number;
    const { computeDecayedKarma } = karmaService as typeof karmaService & { computeDecayedKarma: Compute };
    // Establish a meaningful red while the new pure entry point is not exported yet.
    expect(computeDecayedKarma).toEqual(expect.any(Function));
    expect(computeDecayedKarma([{ points: 100, created_at: new Date(now - 30 * day) }], halfLife, now))
      .toBeCloseTo(expected, 10);
  },
);

it.each([
  { configured: 0, expected: 100, trend: 'stable' },
  { configured: 30, expected: 50, trend: 'stable' },
  { configured: 180, expected: 89, trend: 'stable' },
  { configured: undefined, expected: 89, trend: 'stable' },
])('scores and reports a community with karma half-life $configured', async ({ configured, expected, trend }) => {
  mockQuery.mockImplementation(async (sql: string) => {
    if (/communities\.community_configs/.test(sql)) {
      return { rows: configured === undefined ? [] : [{ karma_decay_half_life_days: configured }] };
    }
    return { rows: [{ points: 100, created_at: new Date(now - 30 * day), reason: 'Provided help' }] };
  });
  const value = await getUserKarmaWithDecay(userId, communityId);
  expect(value).toMatchObject({ karma: expected, trend });
  expect(mockQuery.mock.calls).toContainEqual([
    expect.stringMatching(/karma_decay_half_life_days/),
    [communityId],
  ]);
});

it('uses the same half-life for the current score and the week-ago comparison', async () => {
  mockQuery.mockImplementation(async (sql: string) => {
    if (/communities\.community_configs/.test(sql)) {
      return { rows: [{ karma_decay_half_life_days: 30 }] };
    }
    return { rows: [{ points: 200, created_at: new Date(now - 30 * day), reason: 'Provided help' }] };
  });
  await expect(getUserKarmaWithDecay(userId, communityId)).resolves.toMatchObject({
    karma: 100,
    trend: 'declining',
  });
});

it.each([[[], 180], [[{ karma_decay_half_life_days: 0 }], 0]])(
  'distinguishes a missing config from disabled decay',
  async (rows, expected) => {
    mockQuery.mockResolvedValueOnce({ rows });
    await expect(getKarmaDecayDays(communityId)).resolves.toBe(expected);
  },
);
