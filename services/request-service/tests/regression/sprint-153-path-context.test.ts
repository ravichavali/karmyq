/**
 * Sprint 153 (ADR-111, R3, P3): a connection path or trust card goes to a viewer about a target only in a
 * context: C1 the two parties of a match or provider offer (either direction, any status), C2 the requester
 * of an open, unexpired request the viewer may read (`requestReadableSql`), C3 a provider's owner. Without a
 * context, and when social-graph fails, the answer is the no-path response, so a denial cannot be told from
 * a missing path. request-service calls social-graph's internal routes with the service secret and no user
 * token. PostgreSQL and HTTP are mocked; the SQL and the outgoing calls are checked.
 */
const mockQuery = jest.fn();
jest.mock('../../src/database/db', () => ({
  __esModule: true,
  default: { query: (...a: unknown[]) => mockQuery(...a), connect: jest.fn() },
  query: (...a: unknown[]) => mockQuery(...a),
}));
jest.mock('axios');

import axios from 'axios';
import express from 'express';
import request from 'supertest';
import { readFileSync } from 'fs';
import { join } from 'path';
import pathContextRouter, { PATH_CONTEXT_ROUTES } from '../../src/routes/pathContext';
import {
  R4_PROBE_KEY, inventoryRoutesBoundTo, responseOutsideAllowlists, routeOfTitle,
} from '../../../../tests/regression/helpers/r4-response';
import { BasicFeedRanker } from '../../src/services/feed/basicFeedRanker';

const mockedAxios = axios as jest.Mocked<typeof axios>;

const VIEWER = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const COMMUNITY = '33333333-3333-4333-8333-333333333333';
const REQUEST = '44444444-4444-4444-8444-444444444444';
const MATCH = '55555555-5555-4555-8555-555555555555';
const OFFER = '66666666-6666-4666-8666-666666666666';
const PROVIDER = '77777777-7777-4777-8777-777777777777';
const SECRET = 'sprint-153-internal-secret';
const ORIGIN = 'http://social-graph-service:3010';

const NO_PATH = { degrees_of_separation: null, path: null, connection_type: null };
const NO_CARD = { targetUser: null, trustPath: [], invitationPath: null, degrees: null, path_type: null };

const PATH_FROM_GRAPH = {
  degrees_of_separation: 2,
  path: [
    { id: VIEWER, name: 'Asha', email: 'asha@example.test' },
    { id: '88888888-8888-4888-8888-888888888888', name: 'Jo', exchanged_at: '2026-11-01T00:00:00Z' },
    { id: OTHER, name: 'Ben' },
  ],
  connection_type: 'exchange',
  community_name: undefined,
  scope: 'community',
  cached: true,
  computed_at: '2026-12-01T00:00:00Z',
  trust_score: 0.7,
};

function app() {
  const server = express();
  server.use(express.json());
  server.use((req: any, _res, next) => {
    req.user = { userId: VIEWER, email: 'v@example.test', communities: [] };
    next();
  });
  server.use(pathContextRouter);
  return server;
}

const sqls = () => mockQuery.mock.calls.map(([sql]) => String(sql));

function rows(r: Record<string, unknown>[]) {
  return { rows: r, rowCount: r.length };
}

beforeEach(() => {
  mockQuery.mockReset();
  mockQuery.mockResolvedValue(rows([]));
  mockedAxios.get.mockReset();
  mockedAxios.post.mockReset();
  mockedAxios.get.mockResolvedValue({ data: { success: true, data: PATH_FROM_GRAPH } });
  process.env.INTERNAL_SECRET = SECRET;
  process.env.SOCIAL_GRAPH_API_URL = ORIGIN;
});

afterAll(() => {
  delete process.env.INTERNAL_SECRET;
  delete process.env.SOCIAL_GRAPH_API_URL;
});

function expectInternalCall(route: 'paths' | 'trust-card', target: string, community: string | null) {
  expect(mockedAxios.get).toHaveBeenCalledTimes(1);
  const [url, config] = mockedAxios.get.mock.calls[0] as [string, any];
  expect(url).toBe(`${ORIGIN}/internal/${route}/${target}`);
  expect(config.headers['x-internal-secret']).toBe(SECRET);
  expect(config.headers['x-viewer-id']).toBe(VIEWER);
  expect(config.headers).not.toHaveProperty('Authorization');
  expect(config.headers).not.toHaveProperty('authorization');
  if (community) expect(config.headers['x-community-id']).toBe(community);
  else expect(config.headers).not.toHaveProperty('x-community-id');
  expect(config.timeout).toBeGreaterThan(0);
}

describe('C2: the requester of a request the viewer may read', () => {
  it('reads the request with the canonical read predicate, open and unexpired, and sends a community the viewer is active in', async () => {
    mockQuery.mockResolvedValueOnce(rows([{ target_id: OTHER, community_id: COMMUNITY }]));
    const res = await request(app()).get(`/requests/${REQUEST}/path`);
    expect(res.status).toBe(200);
    const [sql, params] = mockQuery.mock.calls[0];
    expect(String(sql)).toContain('/* request-readable */');
    expect(String(sql)).toMatch(/status = 'open'/);
    expect(String(sql)).toMatch(/expired = FALSE/);
    expect(String(sql)).toMatch(/JOIN communities\.members/);
    expect(String(sql)).toMatch(/status = 'active'/);
    expect(params).toEqual([REQUEST, VIEWER, null]);
    expectInternalCall('paths', OTHER, COMMUNITY);
  });

  it('prefers the community page showing the card, only among the viewer\'s active request communities (BUG-098-001)', async () => {
    mockQuery.mockResolvedValueOnce(rows([{ target_id: OTHER, community_id: COMMUNITY }]));
    await request(app()).get(`/requests/${REQUEST}/path?community_id=${COMMUNITY}`).expect(200);
    const [sql, params] = mockQuery.mock.calls[0];
    expect(params).toEqual([REQUEST, VIEWER, COMMUNITY]);
    // The preference only orders the viewer's own active request communities; it adds none.
    expect(String(sql)).toMatch(/vm\.status = 'active'[\s\S]*ORDER BY \(rc\.community_id IS NOT DISTINCT FROM \$3::uuid\) DESC, rc\.community_id\s+LIMIT 1/);
    expectInternalCall('paths', OTHER, COMMUNITY);
  });

  it('rejects a malformed surface community before any read', async () => {
    const res = await request(app()).get(`/requests/${REQUEST}/path?community_id=not-a-uuid`);
    expect(res.status).toBe(400);
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it('sends the platform scope when the viewer shares none of the request\'s communities', async () => {
    mockQuery.mockResolvedValueOnce(rows([{ target_id: OTHER, community_id: null }]));
    await request(app()).get(`/requests/${REQUEST}/path`).expect(200);
    expectInternalCall('paths', OTHER, null);
  });

  it('gives the no-path response and computes nothing for a request the viewer may not read', async () => {
    const res = await request(app()).get(`/requests/${REQUEST}/path`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, data: NO_PATH });
    expect(mockedAxios.get).not.toHaveBeenCalled();
  });

  it('serves the trust card in the same context', async () => {
    mockQuery.mockResolvedValueOnce(rows([{ target_id: OTHER, community_id: COMMUNITY }]));
    mockedAxios.get.mockResolvedValueOnce({ data: { success: true, data: {
      targetUser: { id: OTHER, name: 'Ben', email: 'ben@example.test' }, trustPath: PATH_FROM_GRAPH.path,
      invitationPath: null, degrees: 2, path_type: 'exchange', scope: 'community', karma: 99,
    } } });
    const res = await request(app()).get(`/requests/${REQUEST}/trust-card`);
    expect(res.status).toBe(200);
    expectInternalCall('trust-card', OTHER, COMMUNITY);
    expect(res.body.data.degrees).toBe(2);
    expect(res.body.data).not.toHaveProperty('karma');
    expect(res.body.data.targetUser).toEqual({ id: OTHER, name: 'Ben' });
    expect(res.body.data.trustPath[0]).not.toHaveProperty('email');
  });
});

describe('C1: the two parties of a match or provider offer', () => {
  it.each([
    ['requester sees the responder', OTHER],
    ['responder sees the requester', OTHER],
  ])('match: %s', async (_label, target) => {
    mockQuery.mockResolvedValueOnce(rows([{ target_id: target, community_id: COMMUNITY }]));
    const res = await request(app()).get(`/requests/${REQUEST}/matches/${MATCH}/path`);
    expect(res.status).toBe(200);
    const [sql, params] = mockQuery.mock.calls[0];
    expect(String(sql)).toMatch(/FROM requests\.matches/);
    expect(String(sql)).toMatch(/requester_id = \$3 OR m\.responder_id = \$3/);
    expect(params).toEqual([REQUEST, MATCH, VIEWER]);
    expectInternalCall('paths', target, COMMUNITY);
  });

  it('match: a viewer who is neither party gets the no-path response', async () => {
    const res = await request(app()).get(`/requests/${REQUEST}/matches/${MATCH}/trust-card`);
    expect(res.body).toEqual({ success: true, data: NO_CARD });
    expect(mockedAxios.get).not.toHaveBeenCalled();
  });

  it('provider offer: checks the requester and the offering provider', async () => {
    mockQuery.mockResolvedValueOnce(rows([{ target_id: OTHER, community_id: null }]));
    await request(app()).get(`/requests/${REQUEST}/provider-offers/${OFFER}/path`).expect(200);
    const [sql, params] = mockQuery.mock.calls[0];
    expect(String(sql)).toMatch(/FROM provider\.offers/);
    expect(String(sql)).toMatch(/requester_id = \$3 OR o\.provider_user_id = \$3/);
    expect(params).toEqual([REQUEST, OFFER, VIEWER]);
    expectInternalCall('paths', OTHER, null);
  });
});

describe('C3: a provider\'s owner', () => {
  it('reads the provider profile by id, as the detail page does, and sends the platform scope', async () => {
    mockQuery.mockResolvedValueOnce(rows([{ target_id: OTHER }]));
    await request(app()).get(`/providers/${PROVIDER}/path`).expect(200);
    const [sql, params] = mockQuery.mock.calls[0];
    expect(String(sql)).toMatch(/FROM requests\.provider_profiles/);
    // Codex PR round 1: an inactive profile the detail page still serves resolves too.
    expect(String(sql)).not.toMatch(/is_active/);
    expect(params).toEqual([PROVIDER, VIEWER]);
    expectInternalCall('paths', OTHER, null);
  });
});

describe('the no-path response hides denials and failures (P3)', () => {
  it('a missing path from social-graph gives exactly the denial body', async () => {
    mockQuery.mockResolvedValueOnce(rows([{ target_id: OTHER, community_id: COMMUNITY }]));
    mockedAxios.get.mockResolvedValueOnce({ data: { success: true, data: {
      degrees_of_separation: null, path: null, connection_type: null, scope: 'community', cached: false, message: 'No connection found',
    } } });
    const res = await request(app()).get(`/requests/${REQUEST}/path`);
    expect(res.body).toEqual({ success: true, data: NO_PATH });
  });

  it('only allowlisted fields of a found path go out', async () => {
    mockQuery.mockResolvedValueOnce(rows([{ target_id: OTHER, community_id: COMMUNITY }]));
    const res = await request(app()).get(`/requests/${REQUEST}/path`);
    expect(res.body.data).not.toHaveProperty('trust_score');
    expect(res.body.data).not.toHaveProperty('cached');
    expect(res.body.data.path[0]).toEqual({ id: VIEWER, name: 'Asha' });
    expect(res.body.data.path[1]).toHaveProperty('exchanged_at');
  });

  it('a social-graph error or timeout gives the no-path response', async () => {
    mockQuery.mockResolvedValueOnce(rows([{ target_id: OTHER, community_id: COMMUNITY }]));
    mockedAxios.get.mockRejectedValueOnce(new Error('timeout of 2500ms exceeded'));
    const res = await request(app()).get(`/requests/${REQUEST}/path`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, data: NO_PATH });
  });

  it('with no service secret configured, nothing is sent and the answer is no path', async () => {
    delete process.env.INTERNAL_SECRET;
    mockQuery.mockResolvedValueOnce(rows([{ target_id: OTHER, community_id: COMMUNITY }]));
    const res = await request(app()).get(`/requests/${REQUEST}/path`);
    expect(res.body).toEqual({ success: true, data: NO_PATH });
    expect(mockedAxios.get).not.toHaveBeenCalled();
  });

  it('with a social-graph address outside the allowlist, nothing carries the secret', async () => {
    process.env.SOCIAL_GRAPH_API_URL = 'https://elsewhere.example.test';
    mockQuery.mockResolvedValueOnce(rows([{ target_id: OTHER, community_id: COMMUNITY }]));
    const res = await request(app()).get(`/requests/${REQUEST}/path`);
    expect(res.body).toEqual({ success: true, data: NO_PATH });
    expect(mockedAxios.get).not.toHaveBeenCalled();
  });

  it('rejects malformed ids before any read', async () => {
    const res = await request(app()).get('/requests/not-a-uuid/path');
    expect(res.status).toBe(400);
    expect(mockQuery).not.toHaveBeenCalled();
  });
});

describe('the feed ranker', () => {
  it('gets degrees through the internal batch route with the viewer id and no user token', async () => {
    mockQuery.mockResolvedValueOnce(rows([{
      request_id: REQUEST, title: 't', description: 'd', requester_id: OTHER, requester_name: 'Ben',
      community_id: COMMUNITY, community_name: 'Garden', urgency: 'low', status: 'open', request_type: 'generic',
      category: 'c', created_at: new Date().toISOString(), offers_count: 0,
    }]));
    mockedAxios.post.mockResolvedValueOnce({ data: { success: true, data: [{ target_user_id: OTHER, degrees_of_separation: 1 }] } });
    const [item] = await new BasicFeedRanker().generateFeed(VIEWER);
    expect(mockedAxios.post).toHaveBeenCalledTimes(1);
    const [url, body, config] = mockedAxios.post.mock.calls[0] as [string, any, any];
    expect(url).toBe(`${ORIGIN}/internal/paths/batch`);
    expect(body).toEqual({ target_user_ids: [OTHER] });
    expect(config.headers['x-internal-secret']).toBe(SECRET);
    expect(config.headers['x-viewer-id']).toBe(VIEWER);
    expect(config.headers).not.toHaveProperty('Authorization');
    expect(item.data.social_proximity).toEqual({ degrees: 1 });
  });

  it('ranks without proximity when the internal call cannot be made', async () => {
    delete process.env.INTERNAL_SECRET;
    mockQuery.mockResolvedValueOnce(rows([{
      request_id: REQUEST, title: 't', description: 'd', requester_id: OTHER, requester_name: 'Ben',
      community_id: COMMUNITY, community_name: 'Garden', urgency: 'low', status: 'open', request_type: 'generic',
      category: 'c', created_at: new Date().toISOString(), offers_count: 0,
    }]));
    const items = await new BasicFeedRanker().generateFeed(VIEWER);
    expect(items).toHaveLength(1);
    expect(mockedAxios.post).not.toHaveBeenCalled();
  });
});

describe('mounting', () => {
  it('the context routes sit behind member authentication in index.ts', () => {
    const src = readFileSync(join(__dirname, '../../src/index.ts'), 'utf8');
    expect(src).toMatch(/app\.get\(\s*PATH_CONTEXT_ROUTES,\s*rateLimiters\.readLight,\s*authMiddleware/);
    expect(src.indexOf('app.use(pathContextRouter)')).toBeGreaterThan(src.indexOf('PATH_CONTEXT_ROUTES,'));
    expect(src.indexOf('app.use(pathContextRouter)')).toBeLessThan(src.indexOf("app.use('/providers'"));
  });
});

// Sprint 153 (R4, Codex PR round 2): what each context route really sends. social-graph's answer carries extra
// fields on the path, its nodes and the card; each route must send only its inventoried allowlists' fields.
describe('R4 response (Codex PR round 2)', () => {
  const SERVICE = 'request-service';
  const leak = { email: 'leak@example.test', karma: 99, [R4_PROBE_KEY]: 'leak' };
  const node = (id: string, name: string) => ({ id, name, exchanged_at: '2026-11-01T00:00:00Z', ...leak });
  const graphPath = { ...PATH_FROM_GRAPH, ...leak, path: [node(VIEWER, 'Asha'), node(OTHER, 'Ben')] };
  const graphCard = {
    targetUser: node(OTHER, 'Ben'), trustPath: [node(VIEWER, 'Asha'), node(OTHER, 'Ben')],
    invitationPath: [node(VIEWER, 'Asha')], degrees: 1, path_type: 'exchange', scope: 'community', ...leak,
  };
  // One literal title per route: the root gate looks for each inventoried read's `R4 response` title.
  const cases: Array<[string, string]> = [
    ['R4 response: GET /requests/:requestId/matches/:matchId/path', `/requests/${REQUEST}/matches/${MATCH}/path`],
    ['R4 response: GET /requests/:requestId/matches/:matchId/trust-card', `/requests/${REQUEST}/matches/${MATCH}/trust-card`],
    ['R4 response: GET /requests/:requestId/provider-offers/:offerId/path', `/requests/${REQUEST}/provider-offers/${OFFER}/path`],
    ['R4 response: GET /requests/:requestId/provider-offers/:offerId/trust-card', `/requests/${REQUEST}/provider-offers/${OFFER}/trust-card`],
    ['R4 response: GET /requests/:requestId/path', `/requests/${REQUEST}/path`],
    ['R4 response: GET /requests/:requestId/trust-card', `/requests/${REQUEST}/trust-card`],
    ['R4 response: GET /providers/:providerId/path', `/providers/${PROVIDER}/path`],
    ['R4 response: GET /providers/:providerId/trust-card', `/providers/${PROVIDER}/trust-card`],
  ];

  it('every registered context route is in the inventory, and only those (the routes are registered in a loop)', () => {
    expect([...inventoryRoutesBoundTo('services/request-service/src/routes/pathContext.ts')].sort())
      .toEqual([...PATH_CONTEXT_ROUTES].sort());
  });

  it('has one case per registered context route', () => {
    expect(cases.map(([title]) => routeOfTitle(title)).sort()).toEqual([...PATH_CONTEXT_ROUTES].sort());
  });

  it.each(cases)('%s', async (title, url) => {
    const route = routeOfTitle(title);
    const kind = route.endsWith('/path') ? 'path' : 'trust-card';
    mockQuery.mockResolvedValueOnce(rows([{ target_id: OTHER, community_id: COMMUNITY, ...leak }]));
    mockedAxios.get.mockResolvedValueOnce({ data: { success: true, data: kind === 'path' ? graphPath : graphCard } });
    const res = await request(app()).get(url);
    expect(res.status).toBe(200);
    expect(kind === 'path' ? res.body.data.path : res.body.data.trustPath).toHaveLength(2);
    expect(responseOutsideAllowlists(SERVICE, route, res.body, { viewer: { id: VIEWER, audiences: ['member'] } })).toEqual([]);
  });
});
