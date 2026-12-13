/**
 * Sprint 153 (ADR-111): member data, inviters and connection paths, driven across the running
 * community, social-graph and request services against real SQL.
 *
 * - AC1 (R1): a signed-in non-member gets the community's own fields and count, but no member row and no creator
 *   field, from the member list, the community detail and the community list; a member gets them.
 * - AC2 (R2, P5): the inviter fields reach only the member's own row and a live admin's view (not a moderator's);
 *   the invite preview names the inviter to a code holder, and the invitation list shows each link to its parties.
 * - AC3 (R3, P3): a path and a trust card come back for a match (both directions), a provider offer (both
 *   directions), a readable open request (C2) and a provider profile (C3), and for no other pair: a member who
 *   shares a community with the target, but no context, gets the no-path response.
 * - AC4 (R3): social-graph's internal path, batch and trust-card routes refuse a caller without the service
 *   secret, one carrying only a user token included; the old public path, trust-card and network routes are gone.
 *
 * Added in Task 11, later than the plan put it (Tasks 4–7); see the handoff ledger for the red runs.
 * Unavailable infrastructure fails, including under CI.
 */
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { randomUUID } from 'crypto';
import { createPool, ServiceUrls } from '../fixtures';

const NO_PATH = { degrees_of_separation: null, path: null, connection_type: null };
const NO_TRUST_CARD = { targetUser: null, trustPath: [], invitationPath: null, degrees: null, path_type: null };
const INVITER_FIELDS = ['invited_by', 'invited_by_name'];

describe('Sprint 153: member privacy across services (ADR-111)', () => {
  const pool = createPool();
  // Community C: A admin (creator), D moderator, M and M2 members invited by A, N a signed-in non-member.
  // Requests in C: R asks, P responds and offers as a provider, V is a member with no context.
  const A = randomUUID(), D = randomUUID(), M = randomUUID(), M2 = randomUUID(), N = randomUUID();
  const R = randomUUID(), P = randomUUID(), V = randomUUID();
  const users = [A, D, M, M2, N, R, P, V];
  const C = randomUUID();
  const communityName = `S153 privacy ${C.slice(0, 8)}`;
  const openAsk = randomUUID(), closedAsk = randomUUID(), match = randomUUID();
  const profile = randomUUID(), offer = randomUUID();
  const hex = () => randomUUID().replace(/-/g, '').toUpperCase();
  const acceptedCode = `KARMYQ-SPRINTONE-2026-${hex()}`;
  const pendingCode = `KARMYQ-SPRINTONE-2026-${hex()}`;
  const secret = process.env.INTERNAL_SECRET || 'test_internal_secret_change_me';

  const token = (id: string) => jwt.sign({ userId: id, email: `${id}@s153.test.invalid` },
    process.env.JWT_SECRET || 'test_jwt_secret_change_me');
  const get = (base: string, path: string, as?: string) => {
    const call = request(base).get(path);
    return as ? call.set('Authorization', `Bearer ${token(as)}`) : call;
  };
  const rowOf = (rows: any[], id: string) => rows.find((row) => row.user_id === id);

  beforeAll(async () => {
    const db = (await pool.query('SELECT current_database() AS db')).rows[0].db;
    expect(db).toMatch(/test/); // never a real database
    for (const id of users) {
      await pool.query('INSERT INTO auth.users (id,name,email,password_hash) VALUES ($1,$2,$3,$4)',
        [id, `S153 ${id.slice(0, 6)}`, `${id}@s153.test.invalid`, 'fixture-only']);
    }
    await pool.query('INSERT INTO communities.communities (id,name,creator_id) VALUES ($1,$2,$3)', [C, communityName, A]);
    const member = (id: string, role: string, invitedBy: string | null) => pool.query(
      `INSERT INTO communities.members (user_id,community_id,role,status,invited_by) VALUES ($1,$2,$3,'active',$4)`,
      [id, C, role, invitedBy]);
    await member(A, 'admin', null);
    await member(D, 'moderator', A);
    await member(M, 'member', A);
    await member(M2, 'member', A);
    for (const id of [R, P, V]) await member(id, 'member', null);

    await pool.query(`INSERT INTO auth.user_invitations (inviter_id,invitee_id,community_id,invitation_code,invitation_accepted_at)
      VALUES ($1,$2,$3,$4,NOW())`, [A, M, C, acceptedCode]);
    await pool.query(`INSERT INTO auth.user_invitations (inviter_id,community_id,invitation_code) VALUES ($1,$2,$3)`,
      [A, C, pendingCode]);

    const ask = (id: string, status: string) => pool.query(`INSERT INTO requests.help_requests
      (id,requester_id,title,description,category,request_type,visibility_scope,status,expired,expires_at)
      VALUES ($1,$2,'Sprint 153 ask','Fixture','generic','generic','community',$3,FALSE,NOW() + INTERVAL '1 day')`,
      [id, R, status]);
    await ask(openAsk, 'open');
    await ask(closedAsk, 'completed');
    for (const id of [openAsk, closedAsk]) {
      await pool.query('INSERT INTO requests.request_communities (request_id,community_id) VALUES ($1,$2)', [id, C]);
    }
    await pool.query(`INSERT INTO requests.matches (id,request_id,responder_id,status) VALUES ($1,$2,$3,'proposed')`,
      [match, openAsk, P]);
    await pool.query(`INSERT INTO requests.provider_profiles (id,user_id,service_type,display_name,is_active)
      VALUES ($1,$2,'generic','S153 provider',true)`, [profile, P]);
    await pool.query(`INSERT INTO provider.offers (id,provider_id,provider_user_id,request_id) VALUES ($1,$2,$3,$4)`,
      [offer, profile, P, openAsk]);
  });

  afterAll(async () => {
    try {
      await pool.query('DELETE FROM auth.social_distances WHERE user_a_id = ANY($1) OR user_b_id = ANY($1)', [users]);
      await pool.query('DELETE FROM provider.offers WHERE id = $1', [offer]);
      await pool.query('DELETE FROM requests.matches WHERE request_id = ANY($1)', [[openAsk, closedAsk]]);
      await pool.query('DELETE FROM requests.request_communities WHERE request_id = ANY($1)', [[openAsk, closedAsk]]);
      await pool.query('DELETE FROM requests.help_requests WHERE id = ANY($1)', [[openAsk, closedAsk]]);
      await pool.query('DELETE FROM requests.provider_profiles WHERE id = $1', [profile]);
      await pool.query('DELETE FROM auth.user_invitations WHERE community_id = $1', [C]);
      await pool.query('DELETE FROM auth.inviter_stats WHERE community_id = $1', [C]);
      await pool.query('DELETE FROM communities.members WHERE community_id = $1', [C]);
      await pool.query('DELETE FROM communities.communities WHERE id = $1', [C]);
      await pool.query('DELETE FROM auth.users WHERE id = ANY($1)', [users]);
    } finally {
      await pool.end();
    }
  });

  describe('AC1 (R1): member data goes to live members only', () => {
    it('a signed-in non-member reading the member list gets no member row', async () => {
      const res = await get(ServiceUrls.COMMUNITY, `/communities/${C}/members`, N);
      expect(res.status).toBe(403);
      expect(JSON.stringify(res.body)).not.toContain(M);
      expect(res.body.data).toBeUndefined();
    });

    it('a member gets every active member row', async () => {
      const res = await get(ServiceUrls.COMMUNITY, `/communities/${C}/members`, M);
      expect(res.status).toBe(200);
      expect(res.body.data.map((row: any) => row.user_id).sort()).toEqual([A, D, M, M2, R, P, V].sort());
    });

    it('community detail: a non-member gets the community fields and count, no creator field and no members', async () => {
      const res = await get(ServiceUrls.COMMUNITY, `/communities/${C}`, N);
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ id: C, name: communityName });
      expect(res.body.data).toHaveProperty('current_members');
      expect(res.body.data).not.toHaveProperty('creator_id');
      expect(res.body.data).not.toHaveProperty('creator_name');
      expect(res.body.data.members ?? []).toEqual([]);
    });

    it('community detail: a member gets the creator and the member rows', async () => {
      const res = await get(ServiceUrls.COMMUNITY, `/communities/${C}`, M);
      expect(res.status).toBe(200);
      expect(res.body.data.creator_id).toBe(A);
      expect(res.body.data.creator_name).toBeTruthy();
      expect(res.body.data.members.map((row: any) => row.user_id)).toEqual(expect.arrayContaining([A, M, M2]));
    });

    it('community list: creator fields reach members of that community only', async () => {
      const find = async (as: string) => {
        const res = await get(ServiceUrls.COMMUNITY, `/communities?search=${encodeURIComponent(communityName)}`, as);
        expect(res.status).toBe(200);
        return res.body.data.communities.find((row: any) => row.id === C);
      };
      const asNonMember = await find(N);
      expect(asNonMember).toMatchObject({ id: C, name: communityName });
      expect(asNonMember).not.toHaveProperty('creator_id');
      expect(asNonMember).not.toHaveProperty('creator_name');
      expect((await find(M)).creator_id).toBe(A);
    });
  });

  describe('AC2 (R2, P5): the inviter goes to the member, live admins and the two parties', () => {
    const list = async (as: string) => (await get(ServiceUrls.COMMUNITY, `/communities/${C}/members`, as)).body.data;

    it("an ordinary member's view of another member's row carries no inviter and no email", async () => {
      const other = rowOf(await list(M), M2);
      for (const key of [...INVITER_FIELDS, 'user_email']) expect(other).not.toHaveProperty(key);
    });

    it("a member's own row carries their inviter", async () => {
      expect(rowOf(await list(M), M)).toMatchObject({ invited_by: A, invited_by_name: expect.any(String) });
    });

    it("a moderator sees only their own inviter", async () => {
      const rows = await list(D);
      expect(rowOf(rows, D)).toMatchObject({ invited_by: A });
      for (const key of INVITER_FIELDS) expect(rowOf(rows, M2)).not.toHaveProperty(key);
    });

    it("a live admin sees every member's inviter", async () => {
      const rows = await list(A);
      for (const id of [D, M, M2]) expect(rowOf(rows, id)).toMatchObject({ invited_by: A, invited_by_name: expect.any(String) });
    });

    it('the invite preview names the inviter to a code holder (P5)', async () => {
      const res = await get(ServiceUrls.SOCIAL_GRAPH, `/invitations/validate/${pendingCode}`);
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ community_id: C, inviter_name: expect.any(String) });
      expect(res.body.data).not.toHaveProperty('inviter_id');
    });

    it('the invitation list shows the link to its inviter and its invitee, and to nobody else', async () => {
      const as = (id: string) => get(ServiceUrls.SOCIAL_GRAPH, '/invitations', id).set('x-community-id', C);
      const inviter = await as(A);
      expect(inviter.status).toBe(200);
      expect(inviter.body.data.sent.map((row: any) => row.invitee?.id)).toContain(M);
      const invitee = await as(M);
      expect(invitee.body.data.received.inviter.id).toBe(A);
      const other = await as(M2);
      expect(other.status).toBe(200);
      expect(JSON.stringify(other.body.data)).not.toContain(acceptedCode);
      expect(other.body.data.received).toBeNull();
    });
  });

  describe('AC3 (R3, P3): paths and trust cards only where two people meet', () => {
    const path = async (route: string, as: string) => {
      const res = await get(ServiceUrls.REQUEST, `${route}/path`, as);
      expect(res.status).toBe(200);
      return res.body.data;
    };
    const card = async (route: string, as: string) => {
      const res = await get(ServiceUrls.REQUEST, `${route}/trust-card`, as);
      expect(res.status).toBe(200);
      return res.body.data;
    };
    const matchRoute = `/requests/${openAsk}/matches/${match}`;
    const offerRoute = `/requests/${openAsk}/provider-offers/${offer}`;

    it.each([
      ['the requester of a match', matchRoute, R, P],
      ['the responder of a match', matchRoute, P, R],
      ['the requester of a provider offer', offerRoute, R, P],
      ['the provider of a provider offer', offerRoute, P, R],
    ])('C1: %s gets a path and a trust card for the other party', async (_name, route, viewer, target) => {
      const found = await path(route, viewer);
      expect(found.degrees_of_separation).toEqual(expect.any(Number));
      expect(found.path.map((node: any) => node.id ?? node.user_id)).toContain(target);
      expect((await card(route, viewer)).targetUser).toMatchObject({ id: target });
    });

    it('C2: a reader of an open request gets a path to its requester', async () => {
      expect((await path(`/requests/${openAsk}`, V)).degrees_of_separation).toEqual(expect.any(Number));
      expect((await card(`/requests/${openAsk}`, V)).targetUser).toMatchObject({ id: R });
    });

    it('C3: a viewer of a provider page gets a path and a trust card for its owner', async () => {
      expect((await path(`/providers/${profile}`, V)).degrees_of_separation).toEqual(expect.any(Number));
      expect((await card(`/providers/${profile}`, V)).targetUser).toMatchObject({ id: P });
    });

    it.each([
      ['a member outside the match', matchRoute],
      ['a member outside the provider offer', offerRoute],
      ['a reader of a request that is no longer open', `/requests/${closedAsk}`],
    ])('%s gets the no-path response though they share a community with the target', async (_name, route) => {
      expect(await path(route, V)).toEqual(NO_PATH);
      expect(await card(route, V)).toEqual(NO_TRUST_CARD);
    });

    it('a denial looks the same as a missing request (P3)', async () => {
      expect(await path(`/requests/${randomUUID()}`, V)).toEqual(NO_PATH);
      expect(await path(matchRoute, N)).toEqual(NO_PATH);
    });
  });

  describe('AC4 (R3): the path routes are service-only', () => {
    const internal = (method: 'get' | 'post', route: string) => request(ServiceUrls.SOCIAL_GRAPH)[method](route);

    it.each([
      ['get', `/internal/paths/${P}`],
      ['get', `/internal/trust-card/${P}`],
      ['post', '/internal/paths/batch'],
    ] as const)('%s %s refuses a user token and a wrong secret', async (method, route) => {
      const userOnly = await internal(method, route).set('Authorization', `Bearer ${token(R)}`).send({ targetIds: [P] });
      expect(userOnly.status).toBe(403);
      const wrong = await internal(method, route).set('x-internal-secret', 'not-the-secret').set('x-viewer-id', R)
        .send({ targetIds: [P] });
      expect(wrong.status).toBe(403);
    });

    it('the internal path route answers request-service with the secret and a viewer', async () => {
      const res = await internal('get', `/internal/paths/${P}`).set('x-internal-secret', secret).set('x-viewer-id', R)
        .set('x-community-id', C);
      expect(res.status).toBe(200);
    });

    it.each([`/paths/${P}`, `/trust-card/${P}`, '/network'])('the old public route %s no longer answers', async (route) => {
      const res = await get(ServiceUrls.SOCIAL_GRAPH, route, R);
      expect(res.status).toBe(404);
    });
  });
});
