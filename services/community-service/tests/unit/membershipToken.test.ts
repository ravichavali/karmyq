/** Sprint 164: a token made from a token is as old as the one it is made from, and never outlives it. */
import jwt from 'jsonwebtoken';

const mockQuery = jest.fn();
jest.mock('../../src/database/db', () => ({ query: (...args: unknown[]) => mockQuery(...args) }));
import { withCurrentCommunities } from '../../src/services/membershipToken';

const caller = { userId: 'u', email: 'ada@x.org', communities: [], iat: Math.floor(Date.now() / 1000) - 600, exp: Math.floor(Date.now() / 1000) + 60 };
const read = (token: string) => jwt.verify(token, process.env.JWT_SECRET!) as Record<string, unknown>;

beforeAll(() => { process.env.JWT_SECRET ??= 'test'; });

it('copies both times, and holds the communities as they are now', async () => {
  mockQuery.mockResolvedValue({ rows: [{ id: 'c', name: 'Elm Street', role: 'member' }] });
  const { token, communities } = await withCurrentCommunities(caller, 'c');
  expect(communities).toEqual([{ id: 'c', name: 'Elm Street', role: 'member' }]);
  expect(read(token)).toEqual({ userId: 'u', email: 'ada@x.org', communities, currentCommunityId: 'c', iat: caller.iat, exp: caller.exp });
});

it('names no current community after a leave', async () => {
  mockQuery.mockResolvedValue({ rows: [] });
  expect(read((await withCurrentCommunities(caller)).token)).not.toHaveProperty('currentCommunityId');
});
