/**
 * Sprint 153 (D7): joining a provider collective yourself is always as a plain member. Only a collective
 * admin adding another provider may name a role. Real app and middleware; PostgreSQL is mocked.
 */
import request from 'supertest';
import jwt from 'jsonwebtoken';

const mockQuery = jest.fn();
process.env.JWT_SECRET = 'sprint-153-collective-test-secret';
jest.mock('../../src/database/db', () => ({
  __esModule: true,
  default: {
    query: (...args: any[]) => mockQuery(...args),
    connect: async () => ({ query: (...args: any[]) => mockQuery(...args), release: () => {} }),
  },
  query: (...args: any[]) => mockQuery(...args),
  withTransaction: (fn: any) => fn((...args: any[]) => mockQuery(...args)),
  initDatabase: jest.fn(),
}));

const U = '10000000-0000-4000-8000-000000000001';
const COLLECTIVE = '40000000-0000-4000-8000-000000000001';
const OWN_PROFILE = '50000000-0000-4000-8000-000000000001';
const OTHER_PROFILE = '50000000-0000-4000-8000-000000000002';
const token = () => jwt.sign({ userId: U, email: 'u@test.example', communities: [] }, process.env.JWT_SECRET!);

let app: any;
let callerIsCollectiveAdmin = false;
beforeAll(async () => {
  app = (await import('../../src/index')).default;
});
beforeEach(() => {
  callerIsCollectiveAdmin = false;
  mockQuery.mockImplementation(async (sql: string) => {
    if (/FROM requests\.provider_profiles WHERE user_id = \$1/.test(sql)) return { rows: [{ id: OWN_PROFILE }], rowCount: 1 };
    if (/pcm\.role = 'admin'/.test(sql)) return callerIsCollectiveAdmin ? { rows: [{ role: 'admin' }], rowCount: 1 } : { rows: [], rowCount: 0 };
    return { rows: [], rowCount: 1 };
  });
});

const join = (body: object) =>
  request(app).post(`/collectives/${COLLECTIVE}/members`).set('Authorization', `Bearer ${token()}`).send(body);
const insertParams = () => mockQuery.mock.calls.find(([sql]) => /INSERT INTO requests\.provider_collective_members/.test(String(sql)))?.[1];

describe('collective self-join role (Sprint 153, D7)', () => {
  it('ignores a body role when joining yourself', async () => {
    const res = await join({ role: 'admin' });
    expect(res.status).toBe(201);
    expect(insertParams()).toEqual([COLLECTIVE, OWN_PROFILE, 'member']);
  });

  it('joins as a member with no role given', async () => {
    const res = await join({});
    expect(res.status).toBe(201);
    expect(insertParams()).toEqual([COLLECTIVE, OWN_PROFILE, 'member']);
  });

  it('refuses a non-admin adding another provider', async () => {
    const res = await join({ provider_id: OTHER_PROFILE, role: 'admin' });
    expect(res.status).toBe(403);
    expect(insertParams()).toBeUndefined();
  });

  it('lets a collective admin add another provider as admin', async () => {
    callerIsCollectiveAdmin = true;
    const res = await join({ provider_id: OTHER_PROFILE, role: 'admin' });
    expect(res.status).toBe(201);
    expect(insertParams()).toEqual([COLLECTIVE, OTHER_PROFILE, 'admin']);
  });

  it('refuses an unknown role even from a collective admin', async () => {
    callerIsCollectiveAdmin = true;
    const res = await join({ provider_id: OTHER_PROFILE, role: 'owner' });
    expect(res.status).toBe(400);
    expect(insertParams()).toBeUndefined();
  });
});
