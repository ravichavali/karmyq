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
import feedRouter from '../../src/routes/feed';
import { R4_PROBE_KEY, responseOutsideAllowlists } from '../../../../tests/regression/helpers/r4-response';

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
      if (/FROM auth\.user_tags WHERE user_id = \$1/.test(sql)) return { rows: [{ skill: 'carpentry' }], rowCount: 1 };
      return { rows: [], rowCount: 0 };
    });
    const res = await request(app(requestsRouter)).get(`/requests/curated?view=community&community_id=${COMMUNITY}`);
    expect(res.status).toBe(200);
    const story = sqls().find((s) => /m2\.completed_at < m\.completed_at/.test(s));
    expect(story).toBeDefined();
    expect(story).toMatch(/JOIN communities\.members mem\s+ON mem\.community_id = rc\.community_id\s+AND mem\.user_id = m\.responder_id\s+AND mem\.status = 'active'/);
  });
});

describe('community texture and cards through the shared allowlists (R4, Codex PR round 1)', () => {
  const member = (sql: string) =>
    /FROM communities\.members/.test(sql) && /status = 'active'/.test(sql) && !/JOIN/.test(sql);

  it('sends the pulse\'s recent helpers as name and count only', async () => {
    mockQuery.mockImplementation(async (sql: string) => {
      if (member(sql) || /SELECT 1 FROM communities\.members/.test(sql)) return { rows: [{ role: 'member', '?column?': 1 }], rowCount: 1 };
      if (/AS exchanges_completed_week/.test(sql)) {
        return { rows: [{ community_name: 'Garden', exchanges_completed_week: 1, new_members_count: 0, open_requests_count: 0, time_sensitive: 0 }], rowCount: 1 };
      }
      if (/COUNT\(\*\)::int AS help_count/.test(sql)) return { rows: [{ name: 'Sam', help_count: 2, responder_id: NEIGHBOR }], rowCount: 1 };
      return { rows: [], rowCount: 0 };
    });
    const res = await request(app(requestsRouter)).get(`/requests/community/${COMMUNITY}/pulse`);
    expect(res.status).toBe(200);
    expect(res.body.data.recentHelpers).toEqual([{ name: 'Sam', count: 2 }]);
  });

  it('builds the community feed\'s activity and stories from allowlisted rows', async () => {
    mockQuery.mockImplementation(async (sql: string) => {
      if (member(sql)) return { rows: [{ role: 'member' }], rowCount: 1 };
      if (/SELECT id, name FROM auth\.users WHERE id = \$1/.test(sql)) return { rows: [{ id: VIEWER, name: 'V' }], rowCount: 1 };
      if (/FROM auth\.user_tags WHERE user_id = \$1/.test(sql)) return { rows: [{ skill: 'carpentry' }], rowCount: 1 };
      if (/AS exchanges_completed_week/.test(sql)) {
        return { rows: [{ community_name: 'Garden', exchanges_completed_week: 1, new_members_count: 0, open_requests_count: 0, time_sensitive: 0 }], rowCount: 1 };
      }
      if (/COUNT\(\*\)::int AS help_count/.test(sql)) return { rows: [{ name: 'Sam', help_count: 2 }], rowCount: 1 };
      if (/m2\.completed_at < m\.completed_at/.test(sql)) {
        return { rows: [{ helper_name: 'Sam', title: 'Ladder', community_name: 'Garden', helper_email: 'sam@example.test' }], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    });
    const res = await request(app(requestsRouter)).get(`/requests/curated?view=community&community_id=${COMMUNITY}`);
    expect(res.status).toBe(200);
    const activity = res.body.data.items.find((i: any) => i.kind === 'activity');
    expect(activity.data.recent_helpers).toEqual([{ name: 'Sam', help_count: 2 }]);
    const story = res.body.data.items.find((i: any) => i.kind === 'story');
    expect(story.data.title).toBe('Sam helped for the first time');
    expect(JSON.stringify(res.body)).not.toContain('sam@example.test');
  });

  it('sends open-asks cards through the request-card allowlist', async () => {
    mockQuery.mockImplementation(async (sql: string) => {
      if (member(sql) || /SELECT 1 FROM communities\.members/.test(sql)) return { rows: [{ role: 'member', '?column?': 1 }], rowCount: 1 };
      if (/u\.name AS requester_name/.test(sql)) {
        return { rows: [{ id: REQUEST, requester_id: NEIGHBOR, requester_name: 'Sam', title: 'Ladder', description: 'd',
          status: 'open', created_at: 'x', updated_at: 'x', community_name: 'Garden' }], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    });
    const res = await request(app(requestsRouter)).get(`/requests/community/${COMMUNITY}/open-asks`);
    expect(res.status).toBe(200);
    expect(res.body.data.items[0]).toMatchObject({ request_id: REQUEST, author_name: 'Sam', requester_id: NEIGHBOR });
    expect(Object.keys(res.body.data.items[0]).every((k) => [
      'request_id', 'requester_id', 'title', 'description', 'author_name', 'community_id', 'community_name', 'urgency',
      'status', 'request_type', 'payload_type', 'payload', 'requirements', 'is_boosted', 'boosted_expires_at',
      'created_at', 'updated_at',
    ].includes(k))).toBe(true);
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

describe('asks the caller offered on (R4, Codex PR round 1 sweep)', () => {
  it('sends each offered-awaiting ask through the responder-ask allowlist', async () => {
    mockQuery.mockImplementation(async (sql: string) => {
      if (/COUNT\(DISTINCT m\.request_id\)/.test(sql)) return { rows: [{ n: 1 }], rowCount: 1 };
      if (/DISTINCT ON \(m\.request_id\)/.test(sql)) {
        return { rows: [{ match_id: 'm1', request_id: REQUEST, offered_at: 'x', title: 'Ladder', description: 'd',
          urgency: 'low', request_type: 'generic', category: null, payload: {}, requirements: {}, author_name: 'Sam',
          community_id: COMMUNITY, community_name: 'Garden', requester_email: 'sam@example.test' }], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    });
    const res = await request(app(requestsRouter)).get('/requests/offered-awaiting');
    expect(res.status).toBe(200);
    expect(res.body.data.count).toBe(1);
    // payload_type is left out when the category maps to none
    expect(Object.keys(res.body.data.items[0]).sort()).toEqual([
      'author_name', 'community_id', 'community_name', 'description', 'match_id', 'offered_at', 'payload',
      'request_id', 'request_type', 'requirements', 'status', 'title', 'urgency',
    ]);
    expect(JSON.stringify(res.body)).not.toContain('sam@example.test');
  });
});

// ─── Sprint 153 (R4, Codex PR round 2): what each request read really sends ─────────────────────────────────
// Every mocked row carries extra columns (an email and a probe). Each route, and each branch of the curated
// feed, must send only the fields its inventoried allowlists name, whatever its handler calls on the way.
describe('R4 response (Codex PR round 2)', () => {
  const MEMBER = { id: VIEWER, audiences: ['member' as const] };
  const SERVICE = 'request-service';
  const leak = { requester_email: 'sam@example.test', email: 'sam@example.test', [R4_PROBE_KEY]: 'leak' };
  const openRequest = {
    id: REQUEST, request_id: REQUEST, requester_id: NEIGHBOR, requester_name: 'Sam', title: 'Ladder', description: 'd',
    category: 'tools', urgency: 'low', status: 'open', created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
    request_type: 'generic', payload: {}, requirements: {}, visibility_scope: 'community', is_boosted: false,
    community_id: COMMUNITY, community_ids: COMMUNITY, community_name: 'Garden', in_user_community: true, offers_count: 0,
    ...leak,
  };
  const isMemberCheck = (sql: string) =>
    (/FROM communities\.members/.test(sql) && /status = 'active'/.test(sql) && !/JOIN/.test(sql))
    || /SELECT 1 FROM communities\.members/.test(sql);
  /** The data every curated branch reads: the caller, one readable open request and the community texture. */
  function seedCurated() {
    const now = new Date().toISOString();
    const decisionRow = { request_id: REQUEST, title: 'Ladder', description: 'd', payload: {}, category: 'tools',
      community_name: 'Garden', community_id: COMMUNITY, created_at: now, ...leak };
    mockQuery.mockImplementation(async (sql: string, params?: unknown[]) => {
      if (isMemberCheck(sql)) return { rows: [{ role: 'member', '?column?': 1 }], rowCount: 1 };
      if (/SELECT id, name FROM auth\.users WHERE id = \$1/.test(sql)) return { rows: [{ id: VIEWER, name: 'V' }], rowCount: 1 };
      if (/FROM auth\.user_tags WHERE user_id = \$1/.test(sql)) return { rows: [{ skill: 'carpentry' }], rowCount: 1 };
      if (/FROM requests\.help_requests r\s+LEFT JOIN auth\.users u/.test(sql)) return { rows: [openRequest], rowCount: 1 };
      if (/AS exchanges_completed_week/.test(sql)) {
        return { rows: [{ community_name: 'Garden', exchanges_completed_week: 1, new_members_count: 0, open_requests_count: 1,
          time_sensitive: 0, ...leak }], rowCount: 1 };
      }
      if (/COUNT\(\*\)::int AS help_count/.test(sql)) return { rows: [{ name: 'Sam', help_count: 2, responder_id: NEIGHBOR, ...leak }], rowCount: 1 };
      if (/m2\.completed_at < m\.completed_at/.test(sql)) {
        return { rows: [{ helper_name: 'Sam', title: 'Ladder', community_name: 'Garden', ...leak }], rowCount: 1 };
      }
      // Codex PR round 3: the home view's decisions and both responder-ask lists, each row with extra columns, so
      // the home check covers every people-data output the handler builds (the test asserts each is present).
      if (/FROM requests\.matches m\s+JOIN requests\.help_requests hr ON m\.request_id = hr\.id/.test(sql)) {
        const completed = /m\.status = 'completed'/.test(sql);
        return { rows: [{ ...decisionRow, id: completed ? 'match-rate' : 'match-done', status: completed ? 'completed' : 'matched',
          admin_proposed: false, requester_done_at: null, responder_done_at: null, completed_at: now,
          requester_id: NEIGHBOR, responder_id: VIEWER, requester_name: 'Sam', responder_name: 'V' }], rowCount: 1 };
      }
      if (/FROM requests\.dibs d/.test(sql)) return { rows: [{ ...decisionRow, id: 'dib', requester_name: 'Sam' }], rowCount: 1 };
      if (/FROM provider\.offers o/.test(sql)) return { rows: [{ ...decisionRow, id: 'offer', provider_name: 'Pat' }], rowCount: 1 };
      if (/COUNT\(DISTINCT m\.request_id\)::int AS n/.test(sql)) return { rows: [{ n: 1 }], rowCount: 1 };
      if (/SELECT DISTINCT ON \(m\.request_id\)/.test(sql)) {
        return { rows: [{ ...decisionRow, match_id: params?.[1] ? 'suggested' : 'offered', offered_at: now,
          urgency: 'low', request_type: 'generic', requirements: {}, author_name: 'Sam' }], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    });
  }
  const curatedEnvelope = [
    'requests', 'count', 'filters', 'minMatchScore', 'totalRequests', 'matchedRequests', 'subscribedTypes', 'tier',
    'tiers', 'community', 'feedPreferences', 'showTrustNetwork', 'trustNetworkMaxDegrees', 'showPlatform',
    'userProfile', 'skills', 'skillCount',
  ];
  const UNIFIED = ['items', 'kind', 'id', 'data', 'priority', 'altitude'];
  // The home feed's own counts and lists (its rows are the decision, ask and card allowlists'), and the community
  // feed's activity and story items, which the handler builds from allowlisted rows.
  const HOME = [...UNIFIED, 'offeredAwaiting', 'offeredAwaitingItems', 'suggestedAsHelper'];
  const COMMUNITY_FEED = [...UNIFIED, 'exchanges_completed_week', 'new_members_count', 'open_requests_count',
    'recent_helpers', 'help_count', 'type'];
  const curated = async (query: string, envelope: string[]) => {
    seedCurated();
    const res = await request(app(requestsRouter)).get(`/requests/curated?minScore=0${query}`);
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body)).toContain('Ladder');
    expect(responseOutsideAllowlists(SERVICE, '/requests/curated', res.body, { viewer: MEMBER, envelope })).toEqual([]);
    return res;
  };

  it('R4 response: GET /requests/curated (view=legacy)', () => curated('', curatedEnvelope));
  it('R4 response: GET /requests/curated (view=home)', async () => {
    const res = await curated('&view=home', HOME);
    // Every people-data output of the home view is present, so the check above covered each one.
    const decisions = res.body.data.items.filter((item: { kind: string }) => item.kind === 'decision');
    expect(decisions.map((item: { data: { subject_kind: string; actions: string[] } }) =>
      `${item.data.subject_kind}:${item.data.actions[0]}`).sort())
      .toEqual(['dibs:accept_dibs', 'match:mark_done', 'match:rate', 'offer:accept_offer']);
    expect(res.body.data.offeredAwaitingItems.map((item: { match_id: string }) => item.match_id)).toEqual(['offered']);
    expect(res.body.data.suggestedAsHelper.items.map((item: { match_id: string }) => item.match_id)).toEqual(['suggested']);
  });
  it('R4 response: GET /requests/curated (view=community)', () =>
    curated(`&view=community&community_id=${COMMUNITY}`, COMMUNITY_FEED));

  it('R4 response: GET /requests/feed', async () => {
    mockQuery.mockImplementation(async (sql: string) => (/request-readable/.test(sql)
      ? { rows: [openRequest], rowCount: 1 } : { rows: [], rowCount: 0 }));
    const server = express();
    server.use((req: any, _res, next) => { req.user = { userId: VIEWER }; next(); });
    server.use('/requests/feed', feedRouter);
    const res = await request(server).get('/requests/feed');
    expect(res.status).toBe(200);
    expect(res.body.data.count).toBe(1);
    expect(responseOutsideAllowlists(SERVICE, '/requests/feed', res.body,
      { viewer: MEMBER, envelope: ['items', 'count', 'id', 'type', 'priority', 'data'] })).toEqual([]);
  });

  it('R4 response: GET /requests/community/:communityId/pulse', async () => {
    seedCurated();
    const res = await request(app(requestsRouter)).get(`/requests/community/${COMMUNITY}/pulse`);
    expect(res.status).toBe(200);
    expect(res.body.data.recentHelpers).toHaveLength(1);
    expect(responseOutsideAllowlists(SERVICE, '/requests/community/:communityId/pulse', res.body, { viewer: MEMBER, envelope: [
      'communityName', 'windowDays', 'helpedThisWeek', 'recentJoins', 'openAsks', 'timeSensitive', 'recentHelpers',
    ] })).toEqual([]);
  });

  it('R4 response: GET /requests/community/:communityId/open-asks', async () => {
    mockQuery.mockImplementation(async (sql: string) => {
      if (isMemberCheck(sql)) return { rows: [{ role: 'member', '?column?': 1 }], rowCount: 1 };
      if (/u\.name AS requester_name/.test(sql)) return { rows: [openRequest], rowCount: 1 };
      return { rows: [], rowCount: 0 };
    });
    const res = await request(app(requestsRouter)).get(`/requests/community/${COMMUNITY}/open-asks`);
    expect(res.status).toBe(200);
    expect(res.body.data.items).toHaveLength(1);
    expect(responseOutsideAllowlists(SERVICE, '/requests/community/:communityId/open-asks', res.body,
      { viewer: MEMBER, envelope: ['items', 'count', 'total', 'hasMore'] })).toEqual([]);
  });

  it('R4 response: GET /requests/offered-awaiting', async () => {
    mockQuery.mockImplementation(async (sql: string) => {
      if (/COUNT\(DISTINCT m\.request_id\)/.test(sql)) return { rows: [{ n: 1 }], rowCount: 1 };
      if (/DISTINCT ON \(m\.request_id\)/.test(sql)) {
        return { rows: [{ match_id: 'm1', request_id: REQUEST, offered_at: 'x', title: 'Ladder', description: 'd',
          urgency: 'low', request_type: 'generic', category: null, payload: {}, requirements: {}, author_name: 'Sam',
          community_id: COMMUNITY, community_name: 'Garden', ...leak }], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    });
    const res = await request(app(requestsRouter)).get('/requests/offered-awaiting');
    expect(res.status).toBe(200);
    expect(res.body.data.items).toHaveLength(1);
    expect(responseOutsideAllowlists(SERVICE, '/requests/offered-awaiting', res.body, { viewer: MEMBER, envelope: ['items', 'count'] })).toEqual([]);
  });
});
