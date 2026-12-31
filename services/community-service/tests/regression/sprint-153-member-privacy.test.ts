import express from 'express';
import request from 'supertest';

// Sprint 153 (ADR-111, R1/R2/R4): member rows, creator fields and partner admins' ids are for live
// members; who invited a member is for that member and live admins. Roles are read live, never from
// the JWT claim, and every row goes through the shared per-audience allowlist.
const mockQuery = jest.fn();
jest.mock('../../src/database/db', () => ({
  __esModule: true,
  default: { query: (...args: unknown[]) => mockQuery(...args), connect: jest.fn() },
  query: (...args: unknown[]) => mockQuery(...args),
  withTransaction: (fn: any) => fn((...args: unknown[]) => mockQuery(...args)),
}));
jest.mock('../../src/events/publisher', () => ({ publishEvent: jest.fn() }));
/** The community's active fusion, and the last one whose vote ended on its date (Sprint 163). */
let fusions: { active?: object; recent?: object } = {};

import communitiesRouter from '../../src/routes/communities';
import membersRouter from '../../src/routes/members';
import { responseOutsideAllowlists } from '../../../../tests/regression/helpers/r4-response';

const COMMUNITY = '99999999-9999-9999-9999-999999999999';
const OTHER_COMMUNITY = '88888888-8888-8888-8888-888888888888';
const CALLER = '11111111-1111-1111-1111-111111111111';
const OTHER = '22222222-2222-2222-2222-222222222222';
const INVITER = '33333333-3333-3333-3333-333333333333';
const CREATOR = '44444444-4444-4444-4444-444444444444';

type LiveRole = 'admin' | 'moderator' | 'member' | null;

function app(jwtClaimRole = 'admin') {
  const server = express();
  server.use(express.json());
  server.use((req: any, _res, next) => {
    // The claim says admin everywhere; only the live role may count.
    req.user = { userId: CALLER, email: 'caller@example.test', communities: [{ id: COMMUNITY, name: 'C', role: jwtClaimRole }] };
    next();
  });
  server.use('/communities', membersRouter);
  server.use('/communities', communitiesRouter);
  return server;
}

const memberRow = (userId: string, extra: Record<string, unknown> = {}) => ({
  id: `m-${userId}`, user_id: userId, role: 'member', status: 'active', joined_at: '2026-01-01',
  user_name: `name-${userId}`, user_email: `${userId}@private.test`, layer: 'inner_circle',
  invited_by: INVITER, invited_by_name: 'Inviter', join_request_message: 'let me in',
  // A column added to the query later must not reach the client.
  secret_column: 'leak',
  ...extra,
});

const communityRow = (id: string) => ({
  id, name: `Community ${id.slice(0, 2)}`, description: 'd', current_members: 2, max_members: 150,
  access_type: 'public', status: 'active', community_type: 'mutual_aid',
  creator_id: CREATOR, creator_name: 'Creator', secret_column: 'leak',
});

function mockDb(roles: Record<string, LiveRole>, callerStatus = 'active') {
  mockQuery.mockImplementation(async (sql: string, params: unknown[] = []) => {
    if (/SELECT role FROM communities\.members/i.test(sql)) {
      const role = roles[String(params[0])] ?? null;
      const rows = role && callerStatus === 'active' ? [{ role }] : [];
      return { rows, rowCount: rows.length };
    }
    if (/SELECT community_id, role FROM communities\.members/i.test(sql)) {
      const rows = Object.entries(roles).filter(([, r]) => r).map(([community_id, role]) => ({ community_id, role }));
      return { rows, rowCount: rows.length };
    }
    if (/FROM communities\.communities c/i.test(sql) && /WHERE c\.id = \$1/.test(sql)) {
      return { rows: [communityRow(COMMUNITY)], rowCount: 1 };
    }
    if (/FROM communities\.communities c/i.test(sql)) {
      const rows = [communityRow(COMMUNITY), communityRow(OTHER_COMMUNITY)];
      return { rows, rowCount: rows.length };
    }
    if (/FROM communities\.fusion_proposals/.test(sql)) {
      const row = /status NOT IN/.test(sql) ? fusions.active : /status = 'rejected'/.test(sql) ? fusions.recent : undefined;
      return { rows: row ? [row] : [], rowCount: row ? 1 : 0 };
    }
    if (/split_proposals/.test(sql)) return { rows: [], rowCount: 0 };
    if (/FROM communities\.members m/i.test(sql)) {
      // The caller has a row only if they are a member or an applicant.
      const callerHasRow = Boolean(roles[COMMUNITY]) || callerStatus !== 'active';
      const rows = [...(callerHasRow ? [memberRow(CALLER, { status: callerStatus })] : []), memberRow(OTHER)];
      return { rows, rowCount: rows.length };
    }
    return { rows: [], rowCount: 0 };
  });
}

const byUser = (rows: any[]) => Object.fromEntries(rows.map((r) => [r.user_id, r]));
const memberSqlRan = () => mockQuery.mock.calls.some(([sql]) => /FROM communities\.members m/.test(String(sql)));

beforeEach(() => {
  mockQuery.mockReset();
  fusions = {};
});

describe('GET /communities/:id/members (R1, R2)', () => {
  it('answers a signed-in non-member with 403 and reads no member rows (red case)', async () => {
    mockDb({});
    const res = await request(app()).get(`/communities/${COMMUNITY}/members`);
    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
    expect(memberSqlRan()).toBe(false);
  });

  it('answers a pending applicant, who is not yet a member, with 403', async () => {
    mockDb({ [COMMUNITY]: 'member' }, 'pending');
    const res = await request(app()).get(`/communities/${COMMUNITY}/members`);
    expect(res.status).toBe(403);
  });

  it('hides another member\'s inviter and email from an ordinary member (red case)', async () => {
    mockDb({ [COMMUNITY]: 'member' });
    const res = await request(app()).get(`/communities/${COMMUNITY}/members`);
    expect(res.status).toBe(200);
    const rows = byUser(res.body.data);
    expect(rows[OTHER]).toEqual({
      id: `m-${OTHER}`, user_id: OTHER, role: 'member', status: 'active', joined_at: '2026-01-01',
      user_name: `name-${OTHER}`, layer: 'inner_circle',
    });
    expect(rows[CALLER]).toMatchObject({ invited_by: INVITER, invited_by_name: 'Inviter', user_email: `${CALLER}@private.test` });
    expect(rows[CALLER]).not.toHaveProperty('secret_column');
  });

  it('hides another member\'s inviter from a moderator', async () => {
    mockDb({ [COMMUNITY]: 'moderator' });
    const res = await request(app()).get(`/communities/${COMMUNITY}/members`);
    const other = byUser(res.body.data)[OTHER];
    expect(other).not.toHaveProperty('invited_by');
    expect(other).not.toHaveProperty('invited_by_name');
    expect(other).not.toHaveProperty('user_email');
  });

  it('shows a live admin every member\'s inviter', async () => {
    mockDb({ [COMMUNITY]: 'admin' });
    const res = await request(app()).get(`/communities/${COMMUNITY}/members`);
    const other = byUser(res.body.data)[OTHER];
    expect(other).toMatchObject({ invited_by: INVITER, invited_by_name: 'Inviter', user_email: `${OTHER}@private.test` });
    expect(other).not.toHaveProperty('secret_column');
  });
});

describe('GET /communities/:id (R1)', () => {
  // Sprint 163: a merger under vote is a member's news, so a visitor is not told of it at all.
  it('gives a non-member the community fields and count, with no member rows, creator or merger (red case)', async () => {
    mockDb({});
    fusions = { active: { id: 'f1', status: 'voting', community_a_id: COMMUNITY, community_b_id: OTHER_COMMUNITY, proposed_by: CREATOR, accepted_by: OTHER } };
    const res = await request(app()).get(`/communities/${COMMUNITY}`);
    expect(res.status).toBe(200);
    const data = res.body.data;
    expect(data).toMatchObject({ id: COMMUNITY, current_members: 2, description: 'd' });
    expect(data).not.toHaveProperty('creator_id');
    expect(data).not.toHaveProperty('creator_name');
    expect(data).not.toHaveProperty('secret_column');
    expect(data.members ?? []).toEqual([]);
    // Sprint 163: a proposal, open or closed, is for active members.
    expect(data.active_fusion_proposal).toBeNull();
    expect(data.active_split_proposal).toBeNull();
    expect(data).not.toHaveProperty('recent_fusion_proposal');
    expect(data).not.toHaveProperty('recent_split_proposal');
    expect(mockQuery.mock.calls.some(([sql]) => /_proposals/.test(String(sql)))).toBe(false);
  });

  it('still shows a pending applicant their own row', async () => {
    mockDb({}, 'pending');
    const res = await request(app()).get(`/communities/${COMMUNITY}`);
    const ids = (res.body.data.members ?? []).map((m: any) => m.user_id);
    expect(ids).toEqual([CALLER]);
  });

  it('gives a member the creator and member rows, inviter only on their own row', async () => {
    mockDb({ [COMMUNITY]: 'member' });
    fusions = { active: { id: 'f1', status: 'voting', community_a_id: COMMUNITY, community_b_id: OTHER_COMMUNITY, proposed_by: CREATOR } };
    const res = await request(app()).get(`/communities/${COMMUNITY}`);
    const data = res.body.data;
    expect(data).toMatchObject({ creator_id: CREATOR, creator_name: 'Creator' });
    const rows = byUser(data.members);
    expect(rows[OTHER]).toBeDefined();
    expect(rows[OTHER]).not.toHaveProperty('invited_by');
    expect(rows[OTHER]).not.toHaveProperty('user_email');
    expect(data.active_fusion_proposal).toMatchObject({ id: 'f1', status: 'voting' });
    expect(data.active_fusion_proposal).not.toHaveProperty('proposed_by');
  });

  it('names the last fusion vote that closed to a member, without its proposer, when none is active', async () => {
    mockDb({ [COMMUNITY]: 'member' });
    fusions = { recent: { id: 'f0', status: 'rejected', community_a_id: COMMUNITY, community_b_id: OTHER_COMMUNITY, proposed_by: CREATOR } };
    const res = await request(app()).get(`/communities/${COMMUNITY}`);
    expect(res.body.data.active_fusion_proposal).toBeNull();
    expect(res.body.data.recent_fusion_proposal).toMatchObject({ id: 'f0', status: 'rejected' });
    expect(res.body.data.recent_fusion_proposal).not.toHaveProperty('proposed_by');
  });

  it('shows a live admin the fusion proposal\'s proposer', async () => {
    mockDb({ [COMMUNITY]: 'admin' });
    fusions = { active: { id: 'f1', status: 'voting', community_a_id: COMMUNITY, community_b_id: OTHER_COMMUNITY, proposed_by: CREATOR, accepted_by: OTHER } };
    const res = await request(app()).get(`/communities/${COMMUNITY}`);
    expect(res.body.data.active_fusion_proposal).toMatchObject({ proposed_by: CREATOR, accepted_by: OTHER });
  });
});

describe('GET /communities (R1)', () => {
  it.each(['', '?mode=interests&tags=garden', '?mode=geography&lat=1&lng=2'])(
    'keeps creator fields to the communities the caller belongs to (%s)',
    async (qs) => {
      mockDb({ [COMMUNITY]: 'member' });
      const res = await request(app()).get(`/communities${qs}`);
      expect(res.status).toBe(200);
      const rows = Object.fromEntries(res.body.data.communities.map((c: any) => [c.id, c]));
      expect(rows[COMMUNITY]).toMatchObject({ creator_id: CREATOR, creator_name: 'Creator' });
      expect(rows[OTHER_COMMUNITY]).toMatchObject({ id: OTHER_COMMUNITY, current_members: 2 });
      expect(rows[OTHER_COMMUNITY]).not.toHaveProperty('creator_id');
      expect(rows[OTHER_COMMUNITY]).not.toHaveProperty('creator_name');
      for (const c of Object.values(rows) as any[]) expect(c).not.toHaveProperty('secret_column');
    },
  );
});

// Codex PR round 2: each read's response, as sent, carries only fields its inventoried allowlists permit. The
// widest viewer (a live admin, on their own row too) is checked, and for the member lists a plain member too.
describe('R4 response (Codex PR round 2)', () => {
  const SERVICE = 'community-service';
  const ADMIN = { id: CALLER, audiences: ['admin' as const] };
  const MEMBER = { id: CALLER, audiences: ['member' as const] };
  const fusion = { id: 'f1', status: 'voting', community_a_id: COMMUNITY, community_b_id: OTHER_COMMUNITY, proposed_by: CREATOR, accepted_by: OTHER, secret_column: 'leak' };

  it('R4 response: GET /communities/:communityId/members', async () => {
    mockDb({ [COMMUNITY]: 'admin' });
    const res = await request(app()).get(`/communities/${COMMUNITY}/members`);
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThan(0);
    expect(responseOutsideAllowlists(SERVICE, '/communities/:communityId/members', res.body, { viewer: ADMIN })).toEqual([]);

    // A plain member's response holds no admin-only field (the inviter, others' emails) on others' rows.
    mockDb({ [COMMUNITY]: 'member' });
    const asMember = await request(app()).get(`/communities/${COMMUNITY}/members`);
    expect(asMember.body.data.length).toBeGreaterThan(1);
    expect(responseOutsideAllowlists(SERVICE, '/communities/:communityId/members', asMember.body, { viewer: MEMBER })).toEqual([]);
  });

  it('R4 response: GET /communities/:id', async () => {
    mockDb({ [COMMUNITY]: 'admin' });
    fusions = { active: fusion };
    const res = await request(app()).get(`/communities/${COMMUNITY}`);
    expect(res.status).toBe(200);
    expect(res.body.data.members.length).toBeGreaterThan(0);
    expect(responseOutsideAllowlists(SERVICE, '/communities/:id', res.body, { viewer: ADMIN, envelope: ['members'] })).toEqual([]);

    mockDb({ [COMMUNITY]: 'member' });
    const asMember = await request(app()).get(`/communities/${COMMUNITY}`);
    expect(asMember.body.data.members.length).toBeGreaterThan(1);
    expect(responseOutsideAllowlists(SERVICE, '/communities/:id', asMember.body, { viewer: MEMBER, envelope: ['members'] })).toEqual([]);
  });

  it('R4 response: GET /communities', async () => {
    mockDb({ [COMMUNITY]: 'admin' });
    const res = await request(app()).get('/communities');
    expect(res.status).toBe(200);
    expect(res.body.data.communities.length).toBe(2);
    expect(responseOutsideAllowlists(SERVICE, '/communities', res.body, { viewer: ADMIN, envelope: ['communities'] })).toEqual([]);
  });
});
