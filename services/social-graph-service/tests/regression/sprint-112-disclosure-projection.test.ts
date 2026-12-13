/**
 * Sprint 112 PR A — Social-graph disclosure projection contract tests (ADR-082).
 *
 * Seeds internal graph/memory objects with NON-ZERO sentinel reputation values and proves the
 * outward projections omit every forbidden key at any depth while preserving identity, structure,
 * degrees, dates, counts, and the qualitative relationship state. A response full of zeroes cannot
 * prove a leak is absent — hence the deliberate sentinels.
 */
// Sprint 153 (Codex PR round 2): the R4 response tests at the end call the real trust routes over mocked data.
const mockPoolQuery = jest.fn();
jest.mock('../../src/config/database', () => ({ pool: { query: (...a: unknown[]) => mockPoolQuery(...a) } }));
jest.mock('../../src/config/logger', () => ({ logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() } }));
jest.mock('../../src/services/trustEdgeService', () => ({
  getTrustGraphForCommunity: jest.fn(), getTrustGraphAggregate: jest.fn(),
}));
jest.mock('../../src/database/trustEdgeDb', () => ({
  getFullCommunityGraph: jest.fn(), getCommunityDepthGraph: jest.fn(), getTrustNeighborhood: jest.fn(),
}));
jest.mock('../../src/database/trustDecayConfigDb', () => ({
  getDecayConfig: jest.fn(async () => ({ disappearanceThreshold: 0.5 })),
  getGlobalDecayConfig: jest.fn(async () => ({ disappearanceThreshold: 0.5 })),
}));

import {
  projectPersonGraph,
  projectPersonNode,
  projectPersonLink,
  projectMemoryResponse,
  projectMemoryRelationship,
  projectPathNodes,
  relationshipState,
  toRelationshipState,
} from '../../src/services/disclosureProjection';
import express from 'express';
import request from 'supertest';
import { R4_PROBE_KEY, responseOutsideAllowlists } from '../../../../tests/regression/helpers/r4-response';
import {
  SafeBelongingNodeSchema,
  SafeBelongingLinkSchema,
  assertNoForbiddenReputationKeys,
} from '@karmyq/shared';

const CALLER = '11111111-1111-1111-1111-111111111111';
const PEER = '22222222-2222-2222-2222-222222222222';

const S_TRUST = 827;
const S_KARMA = 913;
const S_RAW = 41;
const S_EFF = 37;
const S_CURRENT = 29;

describe('projectPersonNode', () => {
  it('keeps identity/current-user/degrees and drops trust_score + karma', () => {
    const safe = projectPersonNode(
      { id: PEER, name: 'Sam', trust_score: S_TRUST, karma: S_KARMA, isCurrentUser: false, degrees_of_separation: 2 } as any,
      CALLER,
    );
    expect(safe).toEqual({ user_id: PEER, name: 'Sam', is_current_user: false, degrees_of_separation: 2 });
    expect(() => SafeBelongingNodeSchema.parse(safe)).not.toThrow();
    expect(() => assertNoForbiddenReputationKeys(safe)).not.toThrow();
  });

  it('drops the caller node metrics too — self metrics come from the reputation summary only', () => {
    const safe = projectPersonNode(
      { id: CALLER, name: 'Me', trust_score: S_TRUST, karma: S_KARMA, isCurrentUser: true } as any,
      CALLER,
    );
    expect(safe).not.toHaveProperty('trust_score');
    expect(safe).not.toHaveProperty('karma');
    expect(safe.is_current_user).toBe(true);
  });
});

describe('projectPersonLink', () => {
  it('drops raw/effective weights and exposes only a relationship state', () => {
    const safe = projectPersonLink(
      { source: CALLER, target: PEER, raw_weight: S_RAW, effective_weight: S_EFF, currentWeight: S_CURRENT, decayTier: 'warm', type: 'organic' } as any,
      0.5,
    );
    // Sprint 118 (ADR-085): links also carry the qualitative formed_recently boolean (false when
    // no formed_at was supplied — fail closed). Still no weights, no timestamps.
    expect(safe).toEqual({ source: CALLER, target: PEER, relationship_state: 'warm', formed_recently: false, type: 'organic' });
    expect(() => SafeBelongingLinkSchema.parse(safe)).not.toThrow();
    expect(() => assertNoForbiddenReputationKeys(safe)).not.toThrow();
  });

  it('derives relationship_state from weight + threshold when no decayTier is present', () => {
    const safe = projectPersonLink({ source: CALLER, target: PEER, effective_weight: 2.0 } as any, 0.5);
    // r = 2.0/0.5 = 4 -> strong
    expect(safe.relationship_state).toBe('strong');
  });
});

describe('projectPersonGraph', () => {
  it('projects a whole graph free of forbidden keys, preserving meta + topology', () => {
    const internal = {
      nodes: [
        { id: CALLER, name: 'Me', trust_score: S_TRUST, karma: S_KARMA, isCurrentUser: true, degrees_of_separation: 0 },
        { id: PEER, name: 'Sam', trust_score: S_TRUST, karma: S_KARMA, isCurrentUser: false, degrees_of_separation: 1 },
      ],
      links: [
        { source: CALLER, target: PEER, raw_weight: S_RAW, effective_weight: S_EFF, currentWeight: S_CURRENT, decayTier: 'fading' },
      ],
      meta: { depth: 2, truncated: true, totalActiveMembers: 151 },
    };
    const safe = projectPersonGraph(internal as any, 0.5, CALLER);
    expect(() => assertNoForbiddenReputationKeys(safe)).not.toThrow();
    expect(safe.nodes.map((n) => n.user_id)).toEqual([CALLER, PEER]);
    expect(safe.links[0].relationship_state).toBe('fading');
    expect(safe.meta).toEqual({ depth: 2, truncated: true, totalActiveMembers: 151 });
  });
});

describe('relationship state mapping', () => {
  it('maps swept (never returned outward) to the weakest visible state', () => {
    expect(toRelationshipState('swept')).toBe('nearly_forgotten');
    expect(toRelationshipState('strong')).toBe('strong');
  });
  it('relationshipState bands a weight against the threshold', () => {
    expect(relationshipState(0.6, 0.5)).toBe('nearly_forgotten'); // r=1.2
    expect(relationshipState(5, 0.5)).toBe('strong'); // r=10
  });
});

describe('relationship-memory projection', () => {
  it('strips currentWeight from a peer entry, keeping decay tier + dates + counts', () => {
    const safe = projectMemoryRelationship({
      peerId: PEER,
      peerName: 'Sam',
      currentWeight: S_CURRENT,
      decayTier: 'fading',
      lastInteractionAt: '2026-05-01T00:00:00.000Z',
      matchCompletedCount: 3,
    });
    expect(safe).not.toHaveProperty('currentWeight');
    expect(safe).toEqual({
      peerId: PEER,
      peerName: 'Sam',
      decayTier: 'fading',
      lastInteractionAt: '2026-05-01T00:00:00.000Z',
      matchCompletedCount: 3,
    });
  });

  it('projects the full memory response with no embedded peer weights', () => {
    const safe = projectMemoryResponse({
      activeCount: 5,
      fading: [{ peerId: PEER, peerName: 'Sam', currentWeight: S_CURRENT, decayTier: 'fading' } as any],
      nearlyForgotten: [{ peerId: 'x', peerName: 'Y', currentWeight: S_CURRENT, decayTier: 'nearly_forgotten' } as any],
    });
    expect(safe.activeCount).toBe(5);
    // The peer-only forbidden key currentWeight must be gone at every depth.
    const json = JSON.stringify(safe);
    expect(json).not.toMatch(/currentWeight/);
  });
});

describe('cached path node projection (stale ≤7-day rows)', () => {
  it('strips karma + trust_score from cached intermediate path nodes, keeping identity', () => {
    // A path cached BEFORE Sprint 112 carried intermediate-node karma.
    const cached = [
      { id: CALLER, name: 'Me' },
      { id: PEER, name: 'Bridge', karma: S_KARMA, trust_score: S_TRUST, exchanged_at: '2026-05-01T00:00:00.000Z' },
    ];
    const safe = projectPathNodes(cached);
    expect(JSON.stringify(safe)).not.toMatch(/karma|trust_score|913|827/);
    expect((safe as any[])[1]).toEqual({ id: PEER, name: 'Bridge', exchanged_at: '2026-05-01T00:00:00.000Z' });
  });

  it('passes non-array path through unchanged (null/no connection)', () => {
    expect(projectPathNodes(null)).toBeNull();
  });
});

// ─── Sprint 153 (R4, Codex PR round 2): what each trust route really sends ────────────────────────────────
// Every mocked node, link and peer row carries extra fields (reputation, an email and a probe column). Each
// route must send only the fields its inventoried allowlists name, whatever its handler calls on the way.
describe('R4 response (Codex PR round 2)', () => {
  const SERVICE = 'social-graph-service';
  const COMMUNITY = '33333333-3333-4333-8333-333333333333';
  const trustEdgeService = jest.requireMock('../../src/services/trustEdgeService');
  const trustEdgeDb = jest.requireMock('../../src/database/trustEdgeDb');
  const extra = { trust_score: S_TRUST, karma: S_KARMA, email: 'leak@example.test', [R4_PROBE_KEY]: 'leak' };
  const rawGraph = () => ({
    nodes: [
      { id: CALLER, user_id: CALLER, name: 'Caller', isCurrentUser: true, degrees_of_separation: 0, ...extra },
      { id: PEER, user_id: PEER, name: 'Peer', isCurrentUser: false, degrees_of_separation: 1, ...extra },
    ],
    links: [{ source: CALLER, target: PEER, raw_weight: S_RAW, effective_weight: S_EFF, currentWeight: S_CURRENT,
      decayTier: 'active', type: 'exchange', formed_at: new Date().toISOString(), [R4_PROBE_KEY]: 'leak' }],
  });
  const trustRouter = require('../../src/routes/trustGraph').default;
  const app = () => {
    const server = express();
    server.use((req: any, _res, next) => { req.user = { userId: CALLER }; next(); });
    server.use('/trust', trustRouter);
    return server;
  };

  /** A remembered peer with extra columns the response must never carry. */
  const peerRow = (current_weight: number) => ({ peer_id: PEER, peer_name: 'Peer', current_weight,
    last_interaction_at: new Date(0).toISOString(), match_completed_count: 2, email: 'leak@example.test', [R4_PROBE_KEY]: 'leak' });

  /** The remembered peers the default mock returns; the memory test sets one per list. */
  let rememberedPeers: ReturnType<typeof peerRow>[] = [];
  beforeEach(() => {
    rememberedPeers = [peerRow(0.51)];
    mockPoolQuery.mockReset();
    mockPoolQuery.mockImplementation(async (sql: string) => {
      if (/FROM communities\.members/.test(sql) && /SELECT 1/.test(sql)) return { rows: [{ '?column?': 1 }] };
      if (/trust_edges_live/.test(sql)) return { rows: rememberedPeers };
      if (/community_id/.test(sql)) return { rows: [{ community_id: COMMUNITY }] };
      return { rows: [] };
    });
    trustEdgeService.getTrustGraphAggregate.mockResolvedValue(rawGraph());
    trustEdgeService.getTrustGraphForCommunity.mockResolvedValue(rawGraph());
    trustEdgeDb.getFullCommunityGraph.mockResolvedValue({ ...rawGraph(), meta: { totalActiveMembers: 2, truncated: false } });
    trustEdgeDb.getTrustNeighborhood.mockResolvedValue({ ...rawGraph(), meta: { depth: 1, truncated: false } });
  });

  /** `rows` picks the people-data rows out of `data`; at least one must be there, or the check proves nothing. */
  const check = async (url: string, route: string, envelope: string[], rows: (data: any) => unknown[] = (d) => d.nodes) => {
    const res = await request(app()).get(url);
    expect(res.status).toBe(200);
    expect(rows(res.body.data).length).toBeGreaterThan(0);
    expect(responseOutsideAllowlists(SERVICE, route, res.body, { viewer: { id: CALLER, audiences: ['member'] }, envelope })).toEqual([]);
    return res;
  };
  const GRAPH = ['nodes', 'links'];

  it('R4 response: GET /trust/graph', () => check('/trust/graph', '/trust/graph', GRAPH));
  it('R4 response: GET /trust/graph/:communityId', () =>
    check(`/trust/graph/${COMMUNITY}`, '/trust/graph/:communityId', GRAPH));
  it('R4 response: GET /trust/graph/:communityId/full', () =>
    check(`/trust/graph/${COMMUNITY}/full`, '/trust/graph/:communityId/full',
      [...GRAPH, 'totalActiveMembers', 'truncated']));
  it('R4 response: GET /trust/neighborhood/:userId', () =>
    check(`/trust/neighborhood/${PEER}?depth=1`, '/trust/neighborhood/:userId', [...GRAPH, 'depth', 'truncated']));
  it('R4 response: GET /trust/me/memory', async () => {
    // Codex PR round 3: one fading and one nearly forgotten peer, so the check covers both lists.
    rememberedPeers = [peerRow(0.7), peerRow(0.51)];
    const res = await check(`/trust/me/memory?communityId=${COMMUNITY}`, '/trust/me/memory',
      ['activeCount', 'fading', 'nearlyForgotten'], (d) => [...d.fading, ...d.nearlyForgotten]);
    expect(res.body.data.fading).toHaveLength(1);
    expect(res.body.data.nearlyForgotten).toHaveLength(1);
  });
  it('R4 response: GET /trust/relationships/fading', async () => {
    mockPoolQuery.mockImplementation(async (sql: string) => {
      if (/SELECT 1/.test(sql)) return { rows: [{ '?column?': 1 }] };
      if (/trust_edges_live/.test(sql)) {
        return { rows: [peerRow(0.55)] };
      }
      return { rows: [] };
    });
    await check(`/trust/relationships/fading?communityId=${COMMUNITY}`, '/trust/relationships/fading', [], (d) => d);
  });
});
