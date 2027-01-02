/**
 * Sprint 133 PR B (ADR-100): endorsement reconcile, unit tier. The real-Postgres proofs (a)-(g) live
 * in root tests/integration/sprint-133-endorsement-trust.integration.test.ts; this file pins the pure
 * decision logic, the in-place raw_weight expression and the pair-lock transaction shape.
 */
jest.mock('bull', () => jest.fn().mockImplementation(() => ({ process: jest.fn(), on: jest.fn() })));
jest.mock('../../src/config/database', () => ({ pool: { query: jest.fn(), connect: jest.fn() } }));
jest.mock('../../src/config/logger', () => ({ logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() } }));

import { computeRawWeight, rawWeightSql, rawWeightParams, withPairLock, normalizePair } from '../../src/database/trustEdgeDb';
import { planEndorsementWrites } from '../../src/services/endorsementReconcile';
import { handleEndorsementChanged } from '../../src/events/subscriber';
import { pool } from '../../src/config/database';

const C1 = 'c1000000-0000-4000-8000-000000000001';
const C2 = 'c2000000-0000-4000-8000-000000000002';
const A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

describe('planEndorsementWrites (reconcile, never increment)', () => {
  const edge = (community_id: string, endorsement_count: number) => ({ id: `edge-${community_id}`, community_id, endorsement_count });

  it('sets an existing edge to the target count and records the stored count it replaces', () => {
    expect(planEndorsementWrites([{ community_id: C1, n: 1 }], [edge(C1, 0)])).toEqual({
      updates: [{ id: `edge-${C1}`, community_id: C1, n: 1, from: 0 }], inserts: [],
    });
    expect(planEndorsementWrites([{ community_id: C1, n: 1 }], [edge(C1, 2)])).toEqual({
      updates: [{ id: `edge-${C1}`, community_id: C1, n: 1, from: 2 }], inserts: [],
    });
  });

  it('is idempotent: a target equal to the stored count writes nothing (redelivery leaves the row alone)', () => {
    expect(planEndorsementWrites([{ community_id: C1, n: 1 }], [edge(C1, 1)])).toEqual({ updates: [], inserts: [] });
  });

  it('inserts a missing edge only when the target is > 0', () => {
    expect(planEndorsementWrites([{ community_id: C1, n: 2 }, { community_id: C2, n: 0 }], [])).toEqual({
      updates: [], inserts: [{ community_id: C1, n: 2 }],
    });
  });

  it('zeroes an edge whose community no longer has any active endorsement (withdrawal, tag deletion)', () => {
    expect(planEndorsementWrites([], [edge(C1, 1), edge(C2, 0)])).toEqual({
      updates: [{ id: `edge-${C1}`, community_id: C1, n: 0, from: 1 }], inserts: [],
    });
  });

  it('caps nothing itself: the SQL already counts DISTINCT endorsers, and a target outside 0..2 is a bug', () => {
    expect(() => planEndorsementWrites([{ community_id: C1, n: 3 }], [])).toThrow(/0\.\.2/);
  });
});

describe('in-place raw_weight expression', () => {
  it('evaluates to computeRawWeight over the row columns, for every weight position', () => {
    const weights = { match_completed: 1.5, endorsement: 0.75, karma_given: 0.2, event: 3 };
    const columns = { match_completed_count: 4, endorsement_count: 2, karma_given_count: 7, event_count: 1, carried_weight: 10.5 };
    const params = rawWeightParams(weights);
    let expr = rawWeightSql(1).split('::float8').join('');
    params.forEach((value, i) => { expr = expr.split(`$${i + 1}`).join(`(${value})`); });
    for (const [column, value] of Object.entries(columns)) expr = expr.split(column).join(`(${value})`);
    expect(expr).toMatch(/^[\d\s.()+*]+$/);
    // eslint-disable-next-line no-new-func
    const evaluated = new Function(`return ${expr}`)();
    const counts = { match_completed: 4, endorsement: 2, karma_given: 7, event: 1 };
    const expected = 10.5 + 6 + 1.5 + 1.4 + 3;
    expect(evaluated).toBeCloseTo(expected, 10);
    expect(Reflect.apply(computeRawWeight, undefined, [counts, weights, columns.carried_weight]))
      .toBeCloseTo(expected, 10);
  });

  it('types every weight parameter float8: integer * unknown would bind a fractional weight as integer', () => {
    expect(rawWeightSql(1).match(/\$\d+::float8/g)).toEqual(['$1::float8', '$2::float8', '$3::float8', '$4::float8']);
  });

  it('honours the parameter offset so it can be embedded after other parameters', () => {
    expect(rawWeightSql(3)).toContain('$3');
    expect(rawWeightSql(3)).toContain('$6');
    expect(rawWeightSql(3)).not.toContain('$2');
  });
});

describe('withPairLock', () => {
  const connect = (pool as any).connect as jest.Mock;
  let calls: Array<[string, unknown[] | undefined]>;
  let release: jest.Mock;
  beforeEach(() => {
    calls = [];
    release = jest.fn();
    connect.mockResolvedValue({ query: async (sql: string, params?: unknown[]) => { calls.push([sql.trim(), params]); return { rows: [] }; }, release });
  });

  it('takes the transaction-scoped advisory lock on the NORMALIZED pair before running the body, then commits', async () => {
    const result = await withPairLock(B, A, async client => { await client.query('SELECT body'); return 42; });
    expect(result).toBe(42);
    expect(calls.map(([sql]) => sql)).toEqual([
      'BEGIN',
      "SELECT pg_advisory_xact_lock(hashtextextended('trust-pair:' || $1 || ':' || $2, 0))",
      'SELECT body',
      'COMMIT',
    ]);
    const { userIdA, userIdB } = normalizePair(B, A);
    expect(calls[1][1]).toEqual([userIdA, userIdB]);
    expect(release).toHaveBeenCalledTimes(1);
  });

  it('hands the body the normalized pair, and a rollback run ends with ROLLBACK instead of COMMIT', async () => {
    const seen: unknown[] = [];
    await withPairLock(B, A, async (_client, pair) => { seen.push(pair); }, { rollback: true });
    expect(seen).toEqual([normalizePair(A, B)]);
    expect(calls.map(([sql]) => sql)).toEqual(['BEGIN', expect.stringContaining('pg_advisory_xact_lock'), 'ROLLBACK']);
  });

  it('rolls back, releases and rethrows when the body fails', async () => {
    await expect(withPairLock(A, B, async () => { throw new Error('boom'); })).rejects.toThrow('boom');
    expect(calls.map(([sql]) => sql)).toEqual(['BEGIN', expect.stringContaining('pg_advisory_xact_lock'), 'ROLLBACK']);
    expect(release).toHaveBeenCalledTimes(1);
  });
});

describe('handleEndorsementChanged payload validation', () => {
  beforeEach(() => ((pool as any).connect as jest.Mock).mockClear());
  it.each([
    undefined, {}, { endorser_id: A }, { endorser_id: A, endorsee_id: 'nope' }, { endorser_id: A, endorsee_id: A },
  ])('drops %j as terminal (logged, no retry storm) without touching the database', async payload => {
    const { logger } = require('../../src/config/logger');
    (logger.error as jest.Mock).mockClear();
    await expect(handleEndorsementChanged(payload as any)).resolves.toBeUndefined();
    expect((pool as any).connect).not.toHaveBeenCalled();
    expect(logger.error).toHaveBeenCalledWith(expect.stringMatching(/endorsement/i)); // and never what it held (Sprint 164)
  });
});

describe('handleEndorsementChanged invalidates cached paths retry-safely (Codex review P2)', () => {
  // A stateful fake: committed edges + a committed "cache cleared" flag; a transaction buffers its
  // writes and only COMMIT applies them. The first cache DELETE on ANY connection fails (fault injection).
  function fakeDb() {
    const committed = { edges: [] as Array<{ id: string; community_id: string; endorsement_count: number }>, cacheCleared: 0 };
    let failNextCacheDelete = true;
    const deleteCache = () => {
      if (failNextCacheDelete) { failNextCacheDelete = false; throw new Error('injected: cache delete failed'); }
    };
    ((pool as any).query as jest.Mock).mockReset().mockImplementation(async (sql: string) => {
      if (/DELETE FROM auth\.social_distances/.test(sql)) { deleteCache(); committed.cacheCleared++; }
      return { rows: [] };
    });
    ((pool as any).connect as jest.Mock).mockReset().mockImplementation(async () => {
      let pending: { edges: typeof committed.edges; cacheCleared: number } = { edges: [], cacheCleared: 0 };
      const query = jest.fn(async (sql: string) => {
        if (/^BEGIN/.test(sql)) pending = { edges: [], cacheCleared: 0 };
        if (/^COMMIT/.test(sql)) { committed.edges.push(...pending.edges); committed.cacheCleared += pending.cacheCleared; }
        if (/FROM auth\.skill_endorsements/.test(sql)) return { rows: [{ community_id: C1, n: 1 }] };
        if (/FROM social_graph\.trust_edges/.test(sql) && /FOR UPDATE/.test(sql)) return { rows: committed.edges };
        if (/INSERT INTO social_graph\.trust_edges/.test(sql)) { pending.edges.push({ id: 'edge-new', community_id: C1, endorsement_count: 1 }); return { rows: [{ id: 'edge-new' }] }; }
        if (/DELETE FROM auth\.social_distances/.test(sql)) { deleteCache(); pending.cacheCleared++; }
        return { rows: [] };
      });
      return { query, release: jest.fn() };
    });
    return committed;
  }

  it('a failed cache delete rolls the reconcile back, so the retry redoes the edge AND the invalidation', async () => {
    const db = fakeDb();
    await expect(handleEndorsementChanged({ endorser_id: A, endorsee_id: B })).rejects.toThrow(/cache delete failed/);
    expect(db.edges).toEqual([]);            // nothing committed without its invalidation
    await handleEndorsementChanged({ endorser_id: A, endorsee_id: B }); // Bull retry
    expect(db.edges).toHaveLength(1);
    expect(db.cacheCleared).toBe(1);         // stale paths cannot survive the retry
  });

  it('a redelivered no-op leaves the cache alone', async () => {
    const db = fakeDb();
    db.edges.push({ id: 'e', community_id: C1, endorsement_count: 1 });
    await handleEndorsementChanged({ endorser_id: A, endorsee_id: B });
    expect(db.cacheCleared).toBe(0);
  });
});
