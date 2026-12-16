import { pool } from '../../src/config/database';
import { upsertTrustEdge } from '../../src/database/trustEdgeDb';
import { getDecayConfig, upsertDecayConfig } from '../../src/database/trustDecayConfigDb';
import { reconcileEndorsementPairLocked } from '../../src/services/endorsementReconcile';
import { computeShortestPath } from '../../src/services/pathComputation';

jest.mock('../../src/config/database', () => ({ pool: { query: jest.fn(), connect: jest.fn() } }));
jest.mock('../../src/config/logger', () => ({ logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() } }));

const a = '10000000-0000-4000-8000-000000000001';
const b = '10000000-0000-4000-8000-000000000002';
const communityId = '20000000-0000-4000-8000-000000000001';
const mockPool = pool as unknown as { query: jest.Mock; connect: jest.Mock };

beforeEach(() => {
  mockPool.query.mockReset().mockResolvedValue({ rows: [] });
  mockPool.connect.mockReset();
});

it('uses the live view’s edge value for the internal path score', async () => {
  mockPool.query.mockImplementation(async (sql: string) => {
    if (/AS user_a/.test(sql)) return { rows: [{ user_a: a, user_b: b }] };
    if (/FROM auth\.users/.test(sql)) return { rows: [{ id: a, name: 'A' }, { id: b, name: 'B' }] };
    if (/FROM social_graph\.trust_edges/.test(sql)) {
      return { rows: [{ raw_weight: 80, last_interaction_at: new Date(), current_weight: 4.25 }] };
    }
    return { rows: [] };
  });
  const path = await computeShortestPath(a, b, communityId);
  expect(path).toMatchObject({ trustScore: 4.25 });
  expect(mockPool.query.mock.calls).toContainEqual([
    expect.stringMatching(/FROM social_graph\.trust_edges_live/),
    [a, b, communityId],
  ]);
});

it('adds the carried column in the in-place recompute after an interaction', async () => {
  const query = jest.fn(async (sql: string) => /RETURNING id/.test(sql) ? { rows: [{ id: 'edge' }] } : { rows: [] });
  mockPool.connect.mockResolvedValue({ query, release: jest.fn() });
  await upsertTrustEdge({ userA: a, userB: b, communityId, interactionType: 'match_completed' });
  const update = query.mock.calls.find(([sql]) => /SET raw_weight\s*=/.test(sql));
  expect(update?.[0]).toMatch(/\bcarried_weight\b/);
});

it('adds the carried column when reconciling a withdrawn endorsement', async () => {
  const query = jest.fn(async (sql: string) => {
    if (/SELECT id, community_id, endorsement_count/.test(sql)) {
      return { rows: [{ id: 'edge', community_id: communityId, endorsement_count: 1 }] };
    }
    return { rows: [] };
  });
  const client = { query } as unknown as Parameters<typeof reconcileEndorsementPairLocked>[0];
  await reconcileEndorsementPairLocked(client, a, b);
  const update = query.mock.calls.find(([sql]) => /SET raw_weight\s*=/.test(sql));
  expect(update?.[0]).toMatch(/\bcarried_weight\b/);
});

it('reports the effective base on read and write even when the legacy row disagrees', async () => {
  mockPool.query.mockImplementation(async (sql: string) => {
    const legacy = {
      community_id: communityId,
      base_half_life_days: 120,
      stability_growth_rate: 0.3,
      disappearance_threshold: 0.05,
    };
    if (/community_configs/i.test(sql)) {
      return { rows: [{ ...legacy, base_half_life_days: 45, trust_decay_half_life_days: 45 }] };
    }
    return { rows: [legacy] };
  });
  const current = await getDecayConfig(communityId);
  const updated = await upsertDecayConfig(communityId, { stabilityGrowthRate: 0.3 });
  expect(current).toMatchObject({ baseHalfLifeDays: 45, disappearanceThreshold: 0.05 });
  expect(updated).toMatchObject({ baseHalfLifeDays: 45, stabilityGrowthRate: 0.3 });
});
