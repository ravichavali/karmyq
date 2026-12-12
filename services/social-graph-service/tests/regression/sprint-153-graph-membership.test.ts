/**
 * Sprint 153 (ADR-111, R1, P7): every belonging-graph read returns a person or a link only when every person
 * it ties together is an active member of the community it is drawn from. The relationship-context
 * community lists hold only communities the viewer is active in, and `/network` is retired.
 * PostgreSQL is mocked; the SQL's membership joins are what these tests check.
 */
import express from 'express';
import request from 'supertest';

const mockQuery = jest.fn();
jest.mock('../../src/config/database', () => ({ pool: { query: (...a: unknown[]) => mockQuery(...a) } }));
jest.mock('../../src/config/logger', () => ({ logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() } }));

import { getTrustGraphAggregate, getTrustNeighborhood } from '../../src/database/trustEdgeDb';
import { getVisibleCommunities } from '../../src/database/relationshipContextDb';
import { projectPersonGraph, projectMemoryRelationship } from '../../src/services/disclosureProjection';
import trustGraphRouter from '../../src/routes/trustGraph';
import * as fs from 'fs';
import * as path from 'path';

const C = 'c1530000-0000-4000-8000-00000000000c';
const ME = 'a1530000-0000-4000-8000-00000000000a';
const VIEWER = 'b1530000-0000-4000-8000-00000000000b';
const sqls = () => mockQuery.mock.calls.map(([sql]) => String(sql));

beforeEach(() => {
  mockQuery.mockReset();
  mockQuery.mockImplementation(async () => ({ rows: [] }));
});

describe('aggregate graph links (R1)', () => {
  it('draws a link only when both its people are active members of the link\'s community', async () => {
    await getTrustGraphAggregate(ME);
    const edges = sqls().find((s) => /node_set AS/.test(s))!;
    expect(edges).toMatch(/JOIN communities\.members ma\s+ON ma\.user_id = te\.user_id_a AND ma\.community_id = te\.community_id AND ma\.status = 'active'/);
    expect(edges).toMatch(/JOIN communities\.members mb\s+ON mb\.user_id = te\.user_id_b AND mb\.community_id = te\.community_id AND mb\.status = 'active'/);
  });
});

describe('neighborhood walk (R1, P7)', () => {
  it('extends the walk across a tie only when the person walked from is active in that tie\'s community', async () => {
    await getTrustNeighborhood(ME, [C], 2, 80, ME);
    const walk = sqls().find((s) => /WITH RECURSIVE walk/.test(s))!;
    expect(walk).toMatch(/JOIN communities\.members mw\s+ON mw\.user_id = walk\.user_id\s+AND mw\.community_id = tel\.community_id\s+AND mw\.status = 'active'/);
  });
});

describe('relationship-context community lists (R1)', () => {
  it('lists only communities the viewer is an active member of', async () => {
    await (getVisibleCommunities as any)([ME], VIEWER);
    const [sql, params] = mockQuery.mock.calls[0];
    expect(String(sql)).toMatch(/EXISTS \(\s*SELECT 1 FROM communities\.members v\s+WHERE v\.community_id = m\.community_id AND v\.user_id = \$2::uuid AND v\.status = 'active'/);
    expect(params).toEqual([[ME], VIEWER]);
  });

  it('lists nothing without a viewer (fail closed)', async () => {
    const visible = await (getVisibleCommunities as any)([ME], '');
    expect(visible.get(ME)).toEqual([]);
    expect(mockQuery).not.toHaveBeenCalled();
  });
});

describe('relationship memory (R1)', () => {
  function app() {
    const server = express();
    server.use((req: any, _res, next) => { req.user = { userId: ME }; next(); });
    server.use('/trust', trustGraphRouter);
    return server;
  }

  it.each(['/trust/me/memory', '/trust/relationships/fading'])('%s names only peers still active in the community', async (route) => {
    mockQuery.mockImplementation(async (sql: string) =>
      /FROM communities\.members\s+WHERE community_id = \$1 AND user_id = \$2 AND status = 'active'/.test(sql)
        ? { rows: [{ '?column?': 1 }] } : { rows: [] });
    const res = await request(app()).get(`${route}?communityId=${C}`);
    expect(res.status).toBe(200);
    const peers = sqls().find((s) => /AS peer_id/.test(s))!;
    expect(peers).toMatch(/JOIN communities\.members pm\s+ON pm\.community_id = tel\.community_id\s+AND pm\.user_id = u\.id\s+AND pm\.status = 'active'/);
  });
});

describe('graph projections go through the shared allowlist (R4)', () => {
  it('drops a field no allowlist names from graph nodes and links', () => {
    const safe = projectPersonGraph({
      nodes: [{ id: ME, name: 'Me', isCurrentUser: true, email: 'leak@example.test' } as any],
      links: [{ source: ME, target: VIEWER, effective_weight: 2, community_id: C } as any],
    }, 0.5, ME);
    expect(Object.keys(safe.nodes[0]).sort()).toEqual(['is_current_user', 'name', 'user_id']);
    expect(safe.links[0]).not.toHaveProperty('community_id');
  });

  it('drops a field no allowlist names from a memory peer', () => {
    const safe = projectMemoryRelationship({ peerId: VIEWER, peerName: 'V', decayTier: 'warm', currentWeight: 3, peerEmail: 'x' } as any);
    expect(safe).toEqual({ peerId: VIEWER, peerName: 'V', decayTier: 'warm' });
  });
});

describe('/network is retired', () => {
  it('has no route module and no mount', () => {
    const root = path.join(__dirname, '../../src');
    expect(fs.existsSync(path.join(root, 'routes/network.ts'))).toBe(false);
    expect(fs.readFileSync(path.join(root, 'index.ts'), 'utf8')).not.toMatch(/['"]\/network['"]/);
  });
});
