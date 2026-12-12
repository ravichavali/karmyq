/**
 * Sprint 153 (ADR-111, R3): connection paths, the feed's batch degrees and trust cards are internal. Only
 * request-service calls them, with the service secret and the viewer it has already placed in a context
 * (a match or offer party, a readable request, a provider). A member's token reaches no path route.
 */
jest.mock('bull', () =>
  jest.fn().mockImplementation(() => ({
    process: jest.fn(),
    on: jest.fn(),
    close: jest.fn().mockResolvedValue(undefined),
  })),
);

jest.mock('../../src/config/database', () => ({
  pool: {
    query: jest.fn(),
    end: jest.fn().mockResolvedValue(undefined),
  },
}));

jest.mock('../../src/services/pathComputation', () => {
  const actual = jest.requireActual('../../src/services/pathComputation');
  return {
    ...actual,
    computeTrustPath: jest.fn(),
    computeInvitationPath: jest.fn(),
  };
});

import request from 'supertest';
import jwt from 'jsonwebtoken';
import { pool } from '../../src/config/database';
import { computeTrustPath, computeInvitationPath } from '../../src/services/pathComputation';
import app from '../../src/index';

const mockQuery = pool.query as jest.Mock;
const mockCompute = computeTrustPath as jest.Mock;
const mockInvitation = computeInvitationPath as jest.Mock;

const VIEWER = '11111111-1111-4111-8111-111111111111';
const TARGET = '22222222-2222-4222-8222-222222222222';
const COMMUNITY = '33333333-3333-4333-8333-333333333333';
const SECRET = 'sprint-153-internal-secret';
const JWT_SECRET = 'sprint-153-jwt-secret';
const memberToken = () => `Bearer ${jwt.sign({ userId: VIEWER, email: 'v@example.test', communities: [] }, JWT_SECRET)}`;

beforeAll(() => {
  process.env.JWT_SECRET = JWT_SECRET;
});

beforeEach(() => {
  mockQuery.mockReset();
  mockQuery.mockResolvedValue({ rows: [], rowCount: 0 });
  mockCompute.mockReset();
  mockCompute.mockResolvedValue({
    degrees: 1,
    path: [{ id: VIEWER, name: 'Asha' }, { id: TARGET, name: 'Ben' }],
    trustScore: 0.5,
    connectionType: 'exchange',
  });
  mockInvitation.mockReset();
  mockInvitation.mockResolvedValue(null);
  process.env.INTERNAL_SECRET = SECRET;
});

afterAll(async () => {
  delete process.env.INTERNAL_SECRET;
  await pool.end();
});

describe('public path routes are gone', () => {
  it.each([
    ['get', `/paths/${TARGET}`],
    ['post', '/paths/batch'],
    ['get', `/trust-card/${TARGET}`],
  ])('a member token on %s %s reaches no path route', async (method, url) => {
    const res = await (request(app) as any)[method](url).set('Authorization', memberToken()).send({ target_user_ids: [TARGET] });
    expect(res.status).toBe(404);
    expect(mockCompute).not.toHaveBeenCalled();
  });
});

describe('internal path routes', () => {
  it.each([
    ['get', `/internal/paths/${TARGET}`],
    ['post', '/internal/paths/batch'],
    ['get', `/internal/trust-card/${TARGET}`],
  ])('%s %s rejects a member token without the service secret', async (method, url) => {
    const res = await (request(app) as any)[method](url)
      .set('Authorization', memberToken())
      .set('x-viewer-id', VIEWER)
      .send({ target_user_ids: [TARGET] });
    expect(res.status).toBe(403);
    expect(mockCompute).not.toHaveBeenCalled();
  });

  it('fails closed when the service has no secret configured', async () => {
    delete process.env.INTERNAL_SECRET;
    const res = await request(app).get(`/internal/paths/${TARGET}`).set('x-internal-secret', SECRET).set('x-viewer-id', VIEWER);
    expect(res.status).toBe(503);
    expect(mockCompute).not.toHaveBeenCalled();
  });

  it('requires a valid viewer id from the caller', async () => {
    const res = await request(app).get(`/internal/paths/${TARGET}`).set('x-internal-secret', SECRET).set('x-viewer-id', 'not-a-uuid');
    expect(res.status).toBe(400);
    expect(mockCompute).not.toHaveBeenCalled();
  });

  it('computes the path for the viewer the caller names, in the community scope it sends', async () => {
    const res = await request(app)
      .get(`/internal/paths/${TARGET}`)
      .set('x-internal-secret', SECRET)
      .set('x-viewer-id', VIEWER)
      .set('x-community-id', COMMUNITY);
    expect(res.status).toBe(200);
    expect(mockCompute).toHaveBeenCalledWith(VIEWER, TARGET, COMMUNITY);
    expect(res.body.data.degrees_of_separation).toBe(1);
    expect(res.body.data.scope).toBe('community');
  });

  it('uses the platform scope when the caller sends no community', async () => {
    await request(app).get(`/internal/paths/${TARGET}`).set('x-internal-secret', SECRET).set('x-viewer-id', VIEWER).expect(200);
    expect(mockCompute).toHaveBeenCalledWith(VIEWER, TARGET, '00000000-0000-0000-0000-000000000000');
  });

  it('serves batch degrees and trust cards the same way', async () => {
    const batch = await request(app)
      .post('/internal/paths/batch')
      .set('x-internal-secret', SECRET)
      .set('x-viewer-id', VIEWER)
      .send({ target_user_ids: [TARGET] });
    expect(batch.status).toBe(200);
    expect(batch.body.data[0]).toMatchObject({ target_user_id: TARGET, degrees_of_separation: 1 });

    const card = await request(app).get(`/internal/trust-card/${TARGET}`).set('x-internal-secret', SECRET).set('x-viewer-id', VIEWER);
    expect(card.status).toBe(200);
    expect(card.body.data.degrees).toBe(1);
  });
});
