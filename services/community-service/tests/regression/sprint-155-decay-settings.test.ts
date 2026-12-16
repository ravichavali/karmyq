import express from 'express';
import request from 'supertest';
import settingsRouter from '../../src/routes/settings';
import { writeDecaySettings } from '../../src/services/decaySettings';

const mockQuery = jest.fn();
jest.mock('../../src/database/db', () => ({
  query: (...args: unknown[]) => mockQuery(...args),
  withTransaction: (run: (query: typeof mockQuery) => unknown) => run(mockQuery),
}));

const communityId = '20000000-0000-4000-8000-000000000001';
const userId = '10000000-0000-4000-8000-000000000001';
const endpoint = `/communities/${communityId}/settings`;
let role: 'admin' | 'member';

const app = express();
app.use(express.json());
app.use((req, _res, next) => {
  Object.assign(req, { user: { userId, communities: [{ id: communityId, role: 'admin' }] } });
  next();
});
app.use('/communities', settingsRouter);

const decay = { karma_decay_half_life_days: 0, trust_decay_half_life_days: 45 };
const writeCalls = () => mockQuery.mock.calls.filter(([sql]) => /\b(?:INSERT INTO|UPDATE) communities\./i.test(sql));

beforeEach(() => {
  role = 'admin';
  mockQuery.mockReset();
  mockQuery.mockImplementation(async (sql: string) => {
    if (/FROM communities\.members/i.test(sql)) return { rows: [{ role }], rowCount: 1 };
    if (/FROM communities\.settings/i.test(sql)) {
      const row = { community_id: communityId, request_ttl_days: 60 };
      return { rows: [row], rowCount: 1 };
    }
    if (/social_graph\.trust_decay_config/i.test(sql)) {
      return { rows: [{ base_half_life_days: 45, ...decay }], rowCount: 1 };
    }
    return { rows: [], rowCount: 0 };
  });
});

it('lets an active member read the effective decay settings without a retired field', async () => {
  role = 'member';
  const response = await request(app).get(endpoint);
  expect(response.status).toBe(200);
  expect(response.body.data).toMatchObject(decay);
  expect(response.body.data).not.toHaveProperty('reputation_half_life_months');
});

it.each([
  { karma_decay_half_life_days: 0 },
  { trust_decay_half_life_days: 60 },
  { karma_decay_half_life_days: 180, trust_decay_half_life_days: 365 },
])('lets a live admin PATCH %j into the config store', async (body) => {
  const response = await request(app).patch(endpoint).send(body);
  expect(response.status).toBe(200);
  expect(writeCalls().some(([sql]) => /communities\.community_configs/.test(sql))).toBe(true);
});

it('refuses a member with a stale admin claim before writing decay values', async () => {
  role = 'member';
  const response = await request(app).patch(endpoint).send(decay);
  expect(response.status).toBe(403);
  expect(writeCalls()).toHaveLength(0);
});

it.each([
  { reputation_half_life_months: 6 },
  { karma_half_life_months: 6 },
  { karma_decay_enabled: true },
  { karma_decay_half_life_days: -1 },
  { karma_decay_half_life_days: 30.5 },
  { trust_decay_half_life_days: 29 },
  { trust_decay_half_life_days: 366 },
])('rejects %j without also writing a valid TTL field', async (body) => {
  const response = await request(app).patch(endpoint).send({ request_ttl_days: 40, ...body });
  expect(response.status).toBe(400);
  expect(response.body.error).toEqual(expect.any(String));
  expect(writeCalls()).toHaveLength(0);
});

it('preserves zero karma days and leaves the omitted bond value to the upsert', async () => {
  await writeDecaySettings(communityId, { karma_decay_half_life_days: 0 }, mockQuery);
  expect(writeCalls()[0][0]).toContain('COALESCE($2::integer, $4::integer)');
  expect(writeCalls()[0][0]).toContain('COALESCE($3::integer, (');
  expect(writeCalls()[0][0]).toContain(')::integer, $5::integer)');
  expect(writeCalls()).toEqual([[
    expect.stringContaining('trust_decay_half_life_days = COALESCE($3::integer, community_configs.trust_decay_half_life_days)'),
    [communityId, 0, null, 180, 30],
  ]]);
});
