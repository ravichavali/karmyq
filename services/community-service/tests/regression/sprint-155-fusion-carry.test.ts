import type { Pool } from 'pg';
import { executeFusion } from '../../src/services/fusionService';

// Real ids: the role is read again under the merge's own locks (Sprint 163), and a malformed id has no role.
const a = '20000000-0000-4000-8000-00000000000a';
const b = '20000000-0000-4000-8000-00000000000b';
const merged = 'merged';
const left = 'person-a';
const right = 'person-b';

function fusionPool(parents: { community_id: string; karma_decay_half_life_days: number; trust_decay_half_life_days: number }[]) {
  const query = jest.fn(async (sql: string, params: unknown[] = []) => {
    if (/SELECT role FROM communities\.members/i.test(sql)) return { rows: [{ role: 'admin' }] };
    if (/FROM communities\.fusion_proposals/i.test(sql)) {
      return { rows: [{ status: 'approved', community_a_id: a, community_b_id: b, merged_community_name: merged }] };
    }
    if (/SELECT description, location/i.test(sql)) {
      return { rows: [{ description: 'fixture', location: '', category: '', community_type: 'mutual_aid', access_type: 'public' }] };
    }
    if (/SELECT id FROM communities\.members/i.test(sql)) return { rows: [{ id: left }] };
    if (/INSERT INTO communities\.communities/i.test(sql)) return { rows: [{ id: merged }] };
    if (/FROM social_graph\.trust_edges\b/i.test(sql) || /FROM social_graph\.trust_edges_live\b/i.test(sql)) {
      return { rows: [
        { community_id: a, user_id_a: left, user_id_b: right, raw_weight: 100, current_weight: 8.5, stability: 1 },
        { community_id: b, user_id_a: left, user_id_b: right, raw_weight: 90, current_weight: 6.5, stability: 2 },
      ] };
    }
    if (/LEFT JOIN communities\.community_configs/i.test(sql)) {
      const parent = parents.find(row => row.community_id === params[0]);
      const effective = parent ?? { karma_decay_half_life_days: 180, trust_decay_half_life_days: 45 };
      return { rows: [{ ...effective, hasConfig: Boolean(parent) }] };
    }
    if (/FROM social_graph\.trust_decay_config/i.test(sql)) return { rows: [{ base_half_life_days: 45 }] };
    return { rows: [] };
  });
  const pool = { connect: async () => ({ query, release: jest.fn() }) } as unknown as Pool;
  return { pool, query };
}

it('carries 70% of the sum of present strength once per pair, keeping higher stability', async () => {
  const { pool, query } = fusionPool([]);
  await executeFusion('proposal', left, pool);
  const calls = query.mock.calls;
  expect(calls.some(([sql]) => /FROM social_graph\.trust_edges_live/i.test(sql))).toBe(true);
  const edges = calls.filter(([sql]) => /INSERT INTO social_graph\.trust_edges\b/i.test(sql));
  expect(edges).toHaveLength(1);
  expect(edges[0][0]).toMatch(/\bcarried_weight\b/i);
  expect(edges[0][1]).toEqual(expect.arrayContaining([merged, left, right, 10.5, 2]));
});

it('retains karma zero and uses the global fade time for a row-less original', async () => {
  const { pool, query } = fusionPool([{ community_id: a, karma_decay_half_life_days: 0, trust_decay_half_life_days: 30 }]);
  await executeFusion('proposal', left, pool);
  const insert = query.mock.calls.find(([sql]) => /INSERT INTO communities\.community_configs/i.test(sql));
  expect(insert?.[1]).toEqual(expect.arrayContaining([merged, 0, 45]));
});

it('does not create a config row when neither original has one', async () => {
  const { pool, query } = fusionPool([]);
  await executeFusion('proposal', left, pool);
  expect(query.mock.calls.some(([sql]) => /INSERT INTO communities\.community_configs/i.test(sql))).toBe(false);
});
