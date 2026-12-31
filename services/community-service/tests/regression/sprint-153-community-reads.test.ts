import express from 'express';
import request from 'supertest';

// Sprint 153 (ADR-111, R1/R2/R4, D7): norms keep their text and count for anyone but name proposers and
// approvers only to live members; links and fusion proposals name the admins who made them only to a live
// admin of either party; a staff member update answers with the row cut to the caller's audience; a
// create that matches a private community points at it without its creator.
const mockQuery = jest.fn();
jest.mock('../../src/database/db', () => ({
  __esModule: true,
  default: { query: (...args: unknown[]) => mockQuery(...args), connect: jest.fn() },
  query: (...args: unknown[]) => mockQuery(...args),
  withTransaction: (fn: any) => fn((...args: unknown[]) => mockQuery(...args)),
}));
jest.mock('../../src/events/publisher', () => ({ publishEvent: jest.fn().mockResolvedValue(undefined) }));

import normsRouter from '../../src/routes/norms';
import linksRouter from '../../src/routes/links';
import fusionsRouter from '../../src/routes/fusions';
import membersRouter from '../../src/routes/members';
import communitiesRouter from '../../src/routes/communities';
import configRouter from '../../src/routes/config';
import { responseOutsideAllowlists } from '../../../../tests/regression/helpers/r4-response';

const A = '99999999-9999-9999-9999-999999999999';
const B = '88888888-8888-8888-8888-888888888888';
const CALLER = '11111111-1111-1111-1111-111111111111';
const OTHER = '22222222-2222-2222-2222-222222222222';
const INVITER = '33333333-3333-3333-3333-333333333333';
const PROPOSER = '44444444-4444-4444-4444-444444444444';
const NORM = '55555555-5555-5555-5555-555555555555';
const FUSION = '66666666-6666-6666-6666-666666666666';
const LINK = '77777777-7777-7777-7777-777777777777';

type Role = 'admin' | 'moderator' | 'member';
let roles: Record<string, Role> = {};
/** Who proposed the norm, for the archive tests. */
let normCreator = PROPOSER;

function app() {
  const server = express();
  server.use(express.json());
  server.use((req: any, _res, next) => {
    // The claim says admin of both; only live roles may count.
    req.user = { userId: CALLER, email: 'caller@example.test', communities: [{ id: A, role: 'admin' }, { id: B, role: 'admin' }] };
    next();
  });
  for (const router of [normsRouter, linksRouter, fusionsRouter, membersRouter, communitiesRouter, configRouter]) {
    server.use('/communities', router);
  }
  return server;
}

const fusion = {
  secret_column: 'leak',
  id: FUSION, community_a_id: A, community_b_id: B, proposed_by: PROPOSER, accepted_by: OTHER,
  merged_community_name: 'AB', rationale: 'r', status: 'voting', quorum_pct: 60, approval_pct: 60,
  voting_ends_at: null, executed_at: null, merged_community_id: null, created_at: '2026-01-01',
};
const link = {
  id: LINK, community_a_id: A, community_b_id: B, link_type: 'sister', trust_carry_factor: 0.4,
  show_in_sister_feeds: false, created_by_admin_a: PROPOSER, created_by_admin_b: OTHER, status: 'active',
  created_at: '2026-01-01', updated_at: '2026-01-01', community_a_name: 'A', community_b_name: 'B',
  partner_community_id: B, partner_community_name: 'B',
};

beforeEach(() => {
  roles = {};
  normCreator = PROPOSER;
  mockQuery.mockReset();
  mockQuery.mockImplementation(async (sql: string, params: unknown[] = []) => {
    const one = (row: unknown) => ({ rows: [row], rowCount: 1 });
    if (/SELECT role FROM communities\.members\s+WHERE community_id = \$1 AND user_id = \$2 AND status = 'active'/i.test(sql)) {
      const role = roles[String(params[0])];
      return role ? one({ role }) : { rows: [], rowCount: 0 };
    }
    if (/SELECT community_id, role FROM communities\.members/i.test(sql)) {
      const ids = (params[1] as string[]) ?? [];
      const rows = ids.filter((id) => roles[id]).map((id) => ({ community_id: id, role: roles[id] }));
      return { rows, rowCount: rows.length };
    }
    if (/SELECT 1 FROM communities\.members/i.test(sql)) {
      return roles[String(params[0])] === 'admin' ? one({ '?column?': 1 }) : { rows: [], rowCount: 0 };
    }
    if (/FROM communities\.norms n/i.test(sql)) {
      return one({ id: NORM, description: 'Be kind', rationale: 'why', status: 'active', created_at: 'x', updated_at: 'x',
        created_by: PROPOSER, creator_name: 'Proposer', approval_count: '1', secret_column: 'leak' });
    }
    if (/SELECT created_by FROM communities\.norms/i.test(sql)) return one({ created_by: normCreator });
    // Sprint 163: the locked community, with its founder, state, join rule and size.
    if (/FROM communities\.communities WHERE id = \$1 FOR NO KEY UPDATE/i.test(sql)) {
      return one({ creator_id: CALLER, status: 'active', access_type: 'public', max_members: 150, current_members: 2 });
    }
    if (/FROM communities\.members m\s+JOIN communities\.communities c ON m\.community_id = c\.id/i.test(sql)) {
      // The caller's own active communities, with a column no allowlist names.
      return one({ id: A, name: 'Garden', creator_id: PROPOSER, creator_name: 'Proposer', role: 'member',
        joined_at: 'x', status: 'active', secret_column: 'leak' });
    }
    if (/FROM communities\.norm_approvals na/i.test(sql)) {
      return one({ id: 'na1', approved_by: OTHER, approved_at: 'x', approver_name: 'Approver', secret_column: 'leak' });
    }
    if (/FROM communities\.community_links cl/i.test(sql)) return one({ ...link, secret_column: 'leak' });
    if (/SELECT \*[^;]* FROM communities\.fusion_proposals WHERE id/i.test(sql)) return one(fusion);
    if (/FROM communities\.fusion_votes/i.test(sql)) return { rows: [], rowCount: 0 };
    if (/COUNT\(\*\)/i.test(sql)) return one({ count: '3' });
    // Staff PUT: lock rows, update, capacity.
    if (/ORDER BY user_id FOR UPDATE/i.test(sql)) return one({ user_id: OTHER, role: 'member', status: 'pending' });
    if (/UPDATE communities\.members SET/i.test(sql)) {
      return one({ id: 'm2', community_id: A, user_id: OTHER, role: 'member', status: 'active', joined_at: 'x',
        invited_by: INVITER, join_request_message: 'let me in', secret_column: 'leak' });
    }
    if (/SELECT current_members, max_members/i.test(sql)) return one({ current_members: 2, max_members: 150 });
    // Create that matches an existing private community.
    if (/SELECT \* FROM communities\.communities\s+WHERE status = 'active'/i.test(sql)) {
      return one({ id: B, name: 'Hidden', description: 'd', access_type: 'private', status: 'active', current_members: 4,
        max_members: 150, creator_id: PROPOSER, config: { secret: true } });
    }
    return { rows: [], rowCount: 0 };
  });
});

describe('norms (R1)', () => {
  it('gives a non-member the norm and its count without the proposer or approvers (red case)', async () => {
    const list = await request(app()).get(`/communities/${A}/norms`);
    expect(list.status).toBe(200);
    expect(list.body.data[0]).toMatchObject({ id: NORM, description: 'Be kind', approval_count: '1' });
    expect(list.body.data[0]).not.toHaveProperty('created_by');
    expect(list.body.data[0]).not.toHaveProperty('creator_name');
    expect(list.body.data[0]).not.toHaveProperty('secret_column');

    const detail = await request(app()).get(`/communities/${A}/norms/${NORM}`);
    expect(detail.status).toBe(200);
    expect(detail.body.data).toMatchObject({ id: NORM, approval_count: 1, approvals: [] });
    expect(detail.body.data).not.toHaveProperty('created_by');
    expect(detail.body.data).not.toHaveProperty('creator_name');
  });

  it('gives a member the proposer and approvers, allowlisted', async () => {
    roles = { [A]: 'member' };
    const detail = await request(app()).get(`/communities/${A}/norms/${NORM}`);
    expect(detail.body.data).toMatchObject({ created_by: PROPOSER, creator_name: 'Proposer' });
    expect(detail.body.data.approvals).toEqual([{ id: 'na1', approved_by: OTHER, approved_at: 'x', approver_name: 'Approver' }]);
    expect(detail.body.data).not.toHaveProperty('secret_column');
  });
});

describe('community links (D7)', () => {
  it('names the approving admins to no one but an admin of either party (red case)', async () => {
    roles = { [A]: 'member' };
    const res = await request(app()).get(`/communities/${A}/links`);
    expect(res.status).toBe(200);
    expect(res.body.data.links[0]).toMatchObject({ id: LINK, partner_community_name: 'B' });
    expect(res.body.data.links[0]).not.toHaveProperty('created_by_admin_a');
    expect(res.body.data.links[0]).not.toHaveProperty('created_by_admin_b');
    expect(res.body.data.links[0]).not.toHaveProperty('secret_column');
  });

  it('names them to an admin of the partner community', async () => {
    roles = { [B]: 'admin' };
    const res = await request(app()).get(`/communities/${A}/links`);
    expect(res.body.data.links[0]).toMatchObject({ created_by_admin_a: PROPOSER, created_by_admin_b: OTHER });
  });
});

describe('fusion proposal detail (D7)', () => {
  it('gives a voting member the proposal without who proposed or accepted it (red case)', async () => {
    roles = { [A]: 'member' };
    const res = await request(app()).get(`/communities/${A}/fusions/${FUSION}`);
    expect(res.status).toBe(200);
    expect(res.body.data.proposal).toMatchObject({ id: FUSION, merged_community_name: 'AB', status: 'voting' });
    expect(res.body.data.proposal).not.toHaveProperty('proposed_by');
    expect(res.body.data.proposal).not.toHaveProperty('accepted_by');
  });

  it('gives a member of A who is an admin of B the proposer', async () => {
    roles = { [A]: 'member', [B]: 'admin' };
    const res = await request(app()).get(`/communities/${A}/fusions/${FUSION}`);
    expect(res.body.data.proposal).toMatchObject({ proposed_by: PROPOSER, accepted_by: OTHER });
  });
});

describe('staff member update response (R2)', () => {
  it('answers a moderator who approves a join without the inviter or email (red case)', async () => {
    roles = { [A]: 'moderator' };
    const res = await request(app()).put(`/communities/${A}/members/${OTHER}`).send({ status: 'active' });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ user_id: OTHER, status: 'active' });
    expect(res.body.data).not.toHaveProperty('invited_by');
    expect(res.body.data).not.toHaveProperty('secret_column');
  });
});

describe('norm archive (R1, Codex PR round 1)', () => {
  const archived = () => mockQuery.mock.calls.some(([sql]) => /UPDATE communities\.norms/.test(String(sql)));

  it('refuses the norm\'s proposer once they are no longer an active member (red case)', async () => {
    normCreator = CALLER;
    const res = await request(app()).delete(`/communities/${A}/norms/${NORM}`);
    expect(res.status).toBe(403);
    expect(archived()).toBe(false);
  });

  it('lets the proposer archive it while an active member', async () => {
    normCreator = CALLER;
    roles = { [A]: 'member' };
    const res = await request(app()).delete(`/communities/${A}/norms/${NORM}`);
    expect(res.status).toBe(200);
    expect(archived()).toBe(true);
  });
});

describe('community config founder check (R1, Step 5e sweep of the norm archive finding)', () => {
  it('refuses a founder who is no longer an active member, before reading the config (red case)', async () => {
    const res = await request(app()).put(`/communities/${A}/config`).send({ config_updates: {} });
    expect(res.status).toBe(403);
    expect(mockQuery.mock.calls.some(([sql]) => /FROM communities\.community_configs/.test(String(sql)))).toBe(false);
  });

  it('refuses a founder of the target who left it, on a copy (red case)', async () => {
    const res = await request(app()).post(`/communities/${A}/config/copy-from/${B}`).send({});
    expect(res.status).toBe(403);
  });
});

describe('the caller\'s own communities (R4, Codex PR round 1)', () => {
  it('sends each row through the community allowlist at the caller\'s role (red case)', async () => {
    const res = await request(app()).get('/communities/my/communities');
    expect(res.status).toBe(200);
    expect(res.body.data.communities).toEqual([{ id: A, name: 'Garden', creator_id: PROPOSER, creator_name: 'Proposer',
      role: 'member', joined_at: 'x', status: 'active' }]);
  });
});

describe('create that matches a private community (R1)', () => {
  it('points a non-member at it without its creator (red case)', async () => {
    const res = await request(app()).post('/communities').send({ name: 'Hidden', description: 'd' });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ existing: true, joined: false });
    expect(res.body.data.community).toMatchObject({ id: B, name: 'Hidden', access_type: 'private' });
    expect(res.body.data.community).not.toHaveProperty('creator_id');
    expect(res.body.data.community).not.toHaveProperty('config');
  });
});

// Codex PR round 2: each read's response, as sent, carries only fields its inventoried allowlists permit. The
// caller is a live admin of both communities, the widest audience these reads have.
describe('R4 response (Codex PR round 2)', () => {
  const SERVICE = 'community-service';
  /** `rows` picks the people-data rows out of `data`; at least one must be there, or the check proves nothing. */
  const check = async (url: string, route: string, rows: (data: any) => unknown[], envelope: string[] = [], opaque: string[] = []) => {
    roles = { [A]: 'admin', [B]: 'admin' };
    const res = await request(app()).get(url);
    expect(res.status).toBe(200);
    expect(rows(res.body.data).filter(Boolean).length).toBeGreaterThan(0);
    expect(responseOutsideAllowlists(SERVICE, route, res.body, { viewer: { id: CALLER, audiences: ['admin'] }, envelope, opaque })).toEqual([]);
  };

  it('R4 response: GET /communities/my/communities', () => check('/communities/my/communities', '/communities/my/communities', (d) => d.communities, ['communities']));
  it('R4 response: GET /communities/:id/norms', () => check(`/communities/${A}/norms`, '/communities/:id/norms', (d) => d));
  it('R4 response: GET /communities/:id/norms/:normId', () =>
    check(`/communities/${A}/norms/${NORM}`, '/communities/:id/norms/:normId', (d) => [d]));
  it('R4 response: GET /communities/:id/links', () => check(`/communities/${A}/links`, '/communities/:id/links', (d) => d.links, ['links']));
  it('R4 response: GET /communities/:id/fusions/:fusionId', () =>
    // The vote tallies are counts; the caller's own vote and side carry no person field.
    check(`/communities/${A}/fusions/${FUSION}`, '/communities/:id/fusions/:fusionId', (d) => [d.proposal],
      ['proposal', 'my_vote', 'my_community', 'voting_seconds_left'], ['vote_tally_a', 'vote_tally_b']));
});
