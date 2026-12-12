/**
 * Sprint 153 (ADR-111, R1, P4, P6): request-service reads that name people. The feed returns a request only
 * to a caller who may read it (`requestReadableSql`), from communities the caller is an active member of;
 * community stories name only helpers who are active members; the dibs suggestion draws only from
 * communities the requester is active in and makes no path call. PostgreSQL is mocked; the SQL is checked.
 */
const mockQuery = jest.fn();
jest.mock('../../src/database/db', () => ({
  __esModule: true,
  default: { query: (...a: unknown[]) => mockQuery(...a), connect: jest.fn() },
  query: (...a: unknown[]) => mockQuery(...a),
  withTransaction: (fn: any) => fn((...a: unknown[]) => mockQuery(...a)),
}));
jest.mock('../../src/events/publisher', () => ({ publishEvent: jest.fn() }));
jest.mock('axios');
const mockGetMutualAidBestCandidate = jest.fn();
jest.mock('../../src/services/dibsScoringService', () => ({
  getBestCandidate: jest.fn(),
  getMutualAidBestCandidate: (...a: unknown[]) => mockGetMutualAidBestCandidate(...a),
}));

import express from 'express';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { BasicFeedRanker } from '../../src/services/feed/basicFeedRanker';
import requestsRouter from '../../src/routes/requests';
import dibsRouter from '../../src/routes/dibs';

const VIEWER = '11111111-1111-4111-8111-111111111111';
const NEIGHBOR = '22222222-2222-4222-8222-222222222222';
const COMMUNITY = '33333333-3333-4333-8333-333333333333';
const REQUEST = '44444444-4444-4444-8444-444444444444';
process.env.JWT_SECRET = 'sprint-153-test-secret';
const TOKEN = () => `Bearer ${jwt.sign({ userId: VIEWER, email: 'v@example.test', communities: [] }, 'sprint-153-test-secret')}`;
const sqls = () => mockQuery.mock.calls.map(([sql]) => String(sql));

function app(router: express.Router) {
  const server = express();
  server.use(express.json());
  server.use((req: any, _res, next) => {
    req.user = { userId: VIEWER, email: 'v@example.test', communities: [] };
    req.logger = { error: () => {}, info: () => {}, warn: () => {} };
    next();
  });
  server.use('/requests', router);
  return server;
}

beforeEach(() => {
  mockQuery.mockReset();
  mockQuery.mockImplementation(async () => ({ rows: [], rowCount: 0 }));
  (global as any).fetch = jest.fn().mockRejectedValue(new Error('fetch must not be called'));
});

describe('feed request read (R1, P6)', () => {
  it('returns only requests the caller may read, from communities they are active in, open and unexpired', async () => {
    await new BasicFeedRanker().generateFeed(VIEWER);
    const sql = sqls()[0];
    expect(sql).toContain('/* request-readable */');
    expect(sql).toMatch(/requester_id = \$1/);
    expect(sql).toMatch(/FROM communities\.members\s+WHERE user_id = \$1 AND status = 'active'/);
    expect(sql).toMatch(/hr\.expired = FALSE/);
  });

  it('sends each card through the request-card allowlist (P6, R4)', async () => {
    mockQuery.mockImplementationOnce(async () => ({ rows: [{
      request_id: REQUEST, title: 'Ladder', description: 'd', requester_id: NEIGHBOR, requester_name: 'Sam',
      community_id: COMMUNITY, community_name: 'Garden', urgency: 'low', status: 'open', request_type: 'borrow',
      category: 'tools', created_at: new Date().toISOString(), offers_count: 0, requester_email: 'sam@example.test',
    }], rowCount: 1 }));
    const [item] = await new BasicFeedRanker().generateFeed(VIEWER);
    expect(item.data.requester_name).toBe('Sam');
    expect(item.data.community_name).toBe('Garden');
    expect(item.data).not.toHaveProperty('requester_email');
  });
});

describe('community stories (R1)', () => {
  it('names a first-time helper only when they are an active member of the community', async () => {
    mockQuery.mockImplementation(async (sql: string) => {
      if (/FROM communities\.members/.test(sql) && /status = 'active'/.test(sql) && !/JOIN/.test(sql)) {
        return { rows: [{ role: 'member' }], rowCount: 1 };
      }
      if (/SELECT id, name FROM auth\.users WHERE id = \$1/.test(sql)) return { rows: [{ id: VIEWER, name: 'V' }], rowCount: 1 };
      return { rows: [], rowCount: 0 };
    });
    const res = await request(app(requestsRouter)).get(`/requests/curated?view=community&community_id=${COMMUNITY}`);
    expect(res.status).toBe(200);
    const story = sqls().find((s) => /m2\.completed_at < m\.completed_at/.test(s));
    expect(story).toBeDefined();
    expect(story).toMatch(/JOIN communities\.members mem\s+ON mem\.community_id = rc\.community_id\s+AND mem\.user_id = m\.responder_id\s+AND mem\.status = 'active'/);
  });
});

describe('dibs candidate (R1, P4)', () => {
  function seed() {
    mockQuery.mockImplementation(async (sql: string) => {
      if (/FROM requests\.help_requests r WHERE/.test(sql)) {
        return { rowCount: 1, rows: [{ id: REQUEST, requester_id: VIEWER, request_type: 'borrow', category: 'tools', payload: {} }] };
      }
      if (/FROM requests\.request_communities/.test(sql)) return { rows: [{ community_id: COMMUNITY }], rowCount: 1 };
      return { rows: [], rowCount: 0 };
    });
    mockGetMutualAidBestCandidate.mockResolvedValue({
      providerId: NEIGHBOR, providerUserId: NEIGHBOR, displayName: 'Sam', trustScore: 1, score: 2,
      priorInteractions: 2, similarPriorInteractions: 0, trustGraphConnection: 'direct', isAvailable: true,
      kind: 'neighbor', extraColumn: 'dropped',
    });
  }

  it('draws candidates only from communities the requester is an active member of', async () => {
    seed();
    const res = await request(app(dibsRouter)).get(`/requests/${REQUEST}/dibs-candidate`).set('Authorization', TOKEN());
    expect(res.status).toBe(200);
    const [sql, params] = mockQuery.mock.calls.find(([s]) => /FROM requests\.request_communities/.test(String(s)))!;
    expect(String(sql)).toMatch(/JOIN communities\.members (\w+)\s+ON \1\.community_id = rc\.community_id AND \1\.user_id = \$2 AND \1\.status = 'active'/);
    expect(params).toEqual([REQUEST, VIEWER]);
  });

  it('makes no path call and returns no path (P4)', async () => {
    seed();
    const res = await request(app(dibsRouter)).get(`/requests/${REQUEST}/dibs-candidate`).set('Authorization', TOKEN());
    expect(res.status).toBe(200);
    expect((global as any).fetch).not.toHaveBeenCalled();
    expect(res.body.data.trustPath).toBeNull();
  });

  it('returns only the dibs-candidate allowlist (R4)', async () => {
    seed();
    const res = await request(app(dibsRouter)).get(`/requests/${REQUEST}/dibs-candidate`).set('Authorization', TOKEN());
    expect(res.body.data).not.toHaveProperty('extraColumn');
    expect(res.body.data).not.toHaveProperty('trustScore');
    expect(res.body.data).not.toHaveProperty('score');
    expect(res.body.data.displayName).toBe('Sam');
  });

  it('checks a nominee only against communities the requester is an active member of (POST /dibs)', async () => {
    mockQuery.mockImplementation(async (sql: string) => {
      if (/FROM requests\.help_requests r WHERE/.test(sql)) {
        return { rowCount: 1, rows: [{ id: REQUEST, requester_id: VIEWER, status: 'open', request_type: 'borrow', category: 'tools', payload: {} }] };
      }
      if (/FROM requests\.request_communities/.test(sql)) return { rows: [{ community_id: COMMUNITY }], rowCount: 1 };
      return { rows: [], rowCount: 0 };
    });
    const res = await request(app(dibsRouter)).post(`/requests/${REQUEST}/dibs`).set('Authorization', TOKEN())
      .send({ provider_user_id: NEIGHBOR });
    expect(res.status).toBe(403);
    const [sql, params] = mockQuery.mock.calls.find(([s]) => /FROM requests\.request_communities/.test(String(s)))!;
    expect(String(sql)).toMatch(/(\w+)\.user_id = \$2 AND \1\.status = 'active'/);
    expect(params).toEqual([REQUEST, VIEWER]);
  });
});
