jest.mock('../../src/db/relationshipContextDb', () => ({
  resolveRequestPair: jest.fn(),
  resolveMatchPair: jest.fn(),
  resolveProviderOfferPair: jest.fn(),
}));

jest.mock('../../src/services/socialGraphContextClient', () => {
  const actual = jest.requireActual('../../src/services/socialGraphContextClient');
  return { ...actual, fetchRelationshipTopology: jest.fn() };
});

import express from 'express';
import request from 'supertest';
import * as fs from 'fs';
import * as path from 'path';
import {
  resolveMatchPair,
  resolveProviderOfferPair,
  resolveRequestPair,
} from '../../src/db/relationshipContextDb';
import {
  fetchRelationshipTopology,
  RelationshipContextUnavailableError,
} from '../../src/services/socialGraphContextClient';
import relationshipContextRouter from '../../src/routes/relationshipContext';
import { R4_PROBE_KEY, responseOutsideAllowlists, routeOfTitle } from '../../../../tests/regression/helpers/r4-response';

const REQUEST = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const MATCH = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
const OFFER = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
const VIEWER = '11111111-1111-1111-1111-111111111111';
const COUNTERPART = '22222222-2222-2222-2222-222222222222';

const mockRequestPair = resolveRequestPair as jest.MockedFunction<typeof resolveRequestPair>;
const mockMatchPair = resolveMatchPair as jest.MockedFunction<typeof resolveMatchPair>;
const mockProviderPair = resolveProviderOfferPair as jest.MockedFunction<typeof resolveProviderOfferPair>;
const mockTopology = fetchRelationshipTopology as jest.MockedFunction<typeof fetchRelationshipTopology>;

const memberPair = {
  viewerId: VIEWER,
  counterpartId: COUNTERPART,
  requestId: REQUEST,
  visibilityScope: 'community' as const,
  reachability: 'sister_community' as const,
};

const topology = {
  viewer: { id: VIEWER, name: 'Asha' },
  counterpart: { id: COUNTERPART, name: 'Ben' },
  path: {
    scope: 'platform' as const,
    degrees: 1,
    nodes: [
      { id: VIEWER, name: 'Asha' },
      { id: COUNTERPART, name: 'Ben' },
    ],
  },
  networks: { viewer: [], counterpart: [], shared: [], truncated: false },
  links: [{
    source: VIEWER,
    target: COUNTERPART,
    relationship_state: 'warm' as const,
    bond_depth: 'growing' as const,
  }],
  summary: 'Asha and Ben have completed help directly.',
};

function appFor(userId = VIEWER) {
  const app = express();
  app.use(express.json());
  app.use((req: any, _res, next) => {
    req.user = { userId, email: `${userId}@test.karmyq.com`, communities: [] };
    next();
  });
  app.use('/requests', relationshipContextRouter);
  return app;
}

beforeEach(() => {
  jest.resetAllMocks();
  mockTopology.mockResolvedValue(topology);
});

it('returns strict member context for an eligible pre-offer request', async () => {
  mockRequestPair.mockResolvedValue({ kind: 'ok', pair: memberPair });

  const response = await request(appFor()).get(`/requests/${REQUEST}/relationship-context`);

  expect(response.status).toBe(200);
  expect(response.body.data).toMatchObject({
    viewer: topology.viewer,
    counterpart: { ...topology.counterpart, role: 'member' },
    request: {
      id: REQUEST,
      visibilityScope: 'community',
      reachability: 'sister_community',
    },
  });
  expect(mockTopology).toHaveBeenCalledWith(VIEWER, COUNTERPART);
});

it('returns no counterpart context for an owner viewing their own pre-offer request', async () => {
  mockRequestPair.mockResolvedValue({ kind: 'no_context' });

  const response = await request(appFor()).get(`/requests/${REQUEST}/relationship-context`);

  expect(response.status).toBe(204);
  expect(mockTopology).not.toHaveBeenCalled();
});

it.each([
  ['not_found', 404, 'NOT_FOUND'],
  ['forbidden', 403, 'FORBIDDEN'],
  ['unavailable', 503, 'RELATIONSHIP_CONTEXT_UNAVAILABLE'],
] as const)('maps %s authorization without calling social graph', async (kind, status, code) => {
  mockRequestPair.mockResolvedValue({ kind } as any);

  const response = await request(appFor()).get(`/requests/${REQUEST}/relationship-context`);

  expect(response.status).toBe(status);
  expect(response.body.error).toBe(code);
  expect(mockTopology).not.toHaveBeenCalled();
});

it('uses the match-bound resolver for reciprocal ordinary-offer review', async () => {
  mockMatchPair.mockResolvedValue({ kind: 'ok', pair: memberPair });

  const response = await request(appFor()).get(
    `/requests/${REQUEST}/matches/${MATCH}/relationship-context`,
  );

  expect(response.status).toBe(200);
  expect(response.body.data.counterpart.role).toBe('member');
  expect(mockMatchPair).toHaveBeenCalledWith(REQUEST, MATCH, VIEWER);
});

it('adds provider role metadata only on requester-facing provider-offer context', async () => {
  mockProviderPair.mockResolvedValue({
    kind: 'ok',
    pair: { ...memberPair, provider: { serviceType: 'tutor' } },
  });

  const response = await request(appFor()).get(
    `/requests/${REQUEST}/provider-offers/${OFFER}/relationship-context`,
  );

  expect(response.status).toBe(200);
  expect(response.body.data.counterpart).toEqual({
    ...topology.counterpart,
    role: 'provider',
    provider: { serviceType: 'tutor' },
  });
  expect(mockProviderPair).toHaveBeenCalledWith(REQUEST, OFFER, VIEWER);
});

it('maps timeout, unavailable, and invalid internal output to a retryable 503', async () => {
  mockRequestPair.mockResolvedValue({ kind: 'ok', pair: memberPair });
  mockTopology.mockRejectedValue(new RelationshipContextUnavailableError());

  const response = await request(appFor()).get(`/requests/${REQUEST}/relationship-context`);

  expect(response.status).toBe(503);
  expect(response.body.error).toBe('RELATIONSHIP_CONTEXT_UNAVAILABLE');
});

it('rejects malformed route IDs and exposes no arbitrary target-user route', async () => {
  const malformed = await request(appFor()).get('/requests/not-a-uuid/relationship-context');
  expect(malformed.status).toBe(400);

  const source = fs.readFileSync(
    path.resolve(__dirname, '..', '..', 'src', 'routes', 'relationshipContext.ts'),
    'utf8',
  );
  expect(source).not.toMatch(/targetUserId|relationship-context\/:/);
});

// Sprint 153 (R4, Codex PR round 2): what each relationship-context route really sends. social-graph builds the
// nodes through the relationship_context_node allowlist; request-service relays them through the strict shared
// schema, which refuses a topology that carries any extra field rather than pass it on.
describe('R4 response (Codex PR round 2)', () => {
  const COMMUNITY = '33333333-3333-4333-8333-333333333333';
  const node = (id: string, name: string) => ({ id, name, communities: [{ id: COMMUNITY, name: 'Garden' }] });
  const fullTopology = {
    ...topology,
    // Codex PR round 3: every network list holds a person, so the check covers each one.
    networks: { viewer: [node(VIEWER, 'Asha')], counterpart: [node(COUNTERPART, 'Ben')],
      shared: [node('55555555-5555-4555-8555-555555555555', 'Cam')], truncated: false },
  };
  // The relationship-context schema's own structure; its people are the node allowlist's.
  const envelope = ['viewer', 'counterpart', 'role', 'provider', 'serviceType', 'request', 'visibilityScope',
    'reachability', 'path', 'scope', 'degrees', 'nodes', 'networks', 'shared', 'truncated', 'links', 'source',
    'target', 'relationship_state', 'bond_depth', 'summary'];
  const cases: Array<[string, string, () => void]> = [
    ['R4 response: GET /requests/:requestId/relationship-context', `/requests/${REQUEST}/relationship-context`,
      () => mockRequestPair.mockResolvedValue({ kind: 'ok', pair: memberPair })],
    ['R4 response: GET /requests/:requestId/matches/:matchId/relationship-context',
      `/requests/${REQUEST}/matches/${MATCH}/relationship-context`,
      () => mockMatchPair.mockResolvedValue({ kind: 'ok', pair: memberPair })],
    ['R4 response: GET /requests/:requestId/provider-offers/:offerId/relationship-context',
      `/requests/${REQUEST}/provider-offers/${OFFER}/relationship-context`,
      () => mockProviderPair.mockResolvedValue({ kind: 'ok', pair: { ...memberPair, provider: { serviceType: 'tutor' } } })],
  ];

  it.each(cases)('%s', async (title, url, seed) => {
    seed();
    mockTopology.mockResolvedValue(fullTopology as any);
    const ok = await request(appFor()).get(url);
    expect(ok.status).toBe(200);
    expect(ok.body.data.networks.viewer).toHaveLength(1);
    expect(ok.body.data.networks.shared).toHaveLength(1);
    expect(responseOutsideAllowlists('request-service', routeOfTitle(title), ok.body, { viewer: { id: VIEWER, audiences: ['member'] }, envelope }))
      .toEqual([]);

    // A topology node with an extra field is refused, never relayed (the client's own parse answers 503 in
    // service; with the client mocked, the route's strict parse answers 500).
    const leaky = { ...fullTopology, networks: { ...fullTopology.networks,
      viewer: [{ ...node(VIEWER, 'Asha'), email: 'leak@example.test', [R4_PROBE_KEY]: 'leak' }] } };
    mockTopology.mockResolvedValue(leaky as any);
    const refused = await request(appFor()).get(url);
    expect(refused.status).toBeGreaterThanOrEqual(500);
    expect(JSON.stringify(refused.body)).not.toContain(R4_PROBE_KEY);
  });
});
