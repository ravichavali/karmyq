/**
 * Sprint 153 (R4): the people in a relationship context go out through the shared
 * relationship_context_node allowlist, so a column a query adds later stays hidden.
 */
import {
  getContextLinks,
  getPlatformShortestPath,
  getPublicIdentities,
  getPublicOneHop,
  getVisibleCommunities,
} from '../../src/database/relationshipContextDb';
import { buildRelationshipContext } from '../../src/services/relationshipContextService';

jest.mock('../../src/database/relationshipContextDb', () => ({
  getContextLinks: jest.fn(),
  getPlatformShortestPath: jest.fn(),
  getPublicIdentities: jest.fn(),
  getPublicOneHop: jest.fn(),
  getVisibleCommunities: jest.fn(),
}));

const A = '11111111-1111-1111-1111-111111111111';
const B = '22222222-2222-2222-2222-222222222222';
const C = '33333333-3333-3333-3333-333333333333';
const COMMUNITY = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

const keysDeep = (value: unknown, out = new Set<string>()): Set<string> => {
  if (Array.isArray(value)) value.forEach(v => keysDeep(v, out));
  else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) { out.add(k); keysDeep(v, out); }
  }
  return out;
};

beforeEach(() => {
  jest.resetAllMocks();
  const link = (sourceId: string, targetId: string) =>
    ({ sourceId, targetId, interactionCount: 1, currentWeight: 2, disappearanceThreshold: 0.5 });
  (getPublicOneHop as jest.Mock).mockResolvedValue([link(A, C), link(C, B)]);
  (getPlatformShortestPath as jest.Mock).mockResolvedValue([A, C, B]);
  (getPublicIdentities as jest.Mock).mockImplementation(async (ids: string[]) =>
    ids.map(id => ({ id, name: `Person ${id[0]}`, email: `${id[0]}@example.test` })));
  (getVisibleCommunities as jest.Mock).mockImplementation(async (ids: string[]) =>
    new Map(ids.map(id => [id, [{ id: COMMUNITY, name: 'Visible Community' }]])));
  (getContextLinks as jest.Mock).mockResolvedValue([link(A, C), link(C, B)]);
});

it('drops a column the identity read adds, on every person in the context', async () => {
  const result = await buildRelationshipContext(A, B, { capPerSide: 8 });
  expect(keysDeep(result).has('email')).toBe(false);
  expect(result.viewer).toEqual({ id: A, name: 'Person 1' });
  expect(result.path.nodes[1]).toEqual({ id: C, name: 'Person 3' });
});
