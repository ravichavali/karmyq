/**
 * Sprint 163 PR A: who can read a community's settings and who can join it, on the real schema (BUG-149, BUG-152;
 * ADR-030, ADR-106, ADR-111).
 *
 * In-process routes with real JWT checks, both real service pools, real SQL and the real member-count trigger; only
 * event delivery is mocked. Each crossing uses `crossing` (crossingWrite.ts): one writer holds its row in an open
 * transaction, the request comes to wait for it, and only then does the writer commit. Both commit orders are run, so a
 * rule read outside the community's row lock, or a lock taken in the wrong order, fails a named case here.
 */
import { randomUUID } from 'node:crypto';
import express from 'express';
import jwt from 'jsonwebtoken';
import { Pool, type PoolClient } from 'pg';
import request from 'supertest';
import servicePool from '../../services/community-service/src/database/db';
import communitiesRouter from '../../services/community-service/src/routes/communities';
import configRouter from '../../services/community-service/src/routes/config';
import membersRouter from '../../services/community-service/src/routes/members';
import settingsRouter from '../../services/community-service/src/routes/settings';
import { publishEvent } from '../../services/community-service/src/events/publisher';
import { pool as socialGraphPool } from '../../services/social-graph-service/src/config/database';
import { executeSplit } from '../../services/community-service/src/services/fissionService';
import { executeFusion } from '../../services/community-service/src/services/fusionService';
import { applyCommunityEvolution } from '../../services/reputation-service/src/services/communityEvolutionService';
import reputationPool from '../../services/reputation-service/src/database/db';
import invitationsRouter from '../../services/social-graph-service/src/routes/invitations';
import { authMiddleware, optionalAuthMiddleware } from '../../packages/shared/middleware/auth';
import { crossing } from './crossingWrite';

jest.mock('../../services/community-service/src/events/publisher', () => ({ publishEvent: jest.fn(), initEventPublisher: jest.fn() }));

const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 8 });
const app = express();
app.use(express.json());
app.use('/communities', optionalAuthMiddleware, configRouter);
app.use('/communities', authMiddleware, settingsRouter);
app.use('/communities', authMiddleware, communitiesRouter);
app.use('/communities', authMiddleware, membersRouter);
app.use('/invitations', authMiddleware, invitationsRouter);

const users: string[] = [];
const communities: string[] = [];
const templates: string[] = [];

/** Requests as `id`. A supertest request is sent when it is awaited. */
const as = (id: string | null) => {
  const call = (method: 'get' | 'put' | 'post' | 'patch' | 'delete', path: string, body?: object) => {
    const sent = request(app)[method](path);
    if (id) sent.set('Authorization', `Bearer ${jwt.sign({ userId: id, email: `${id}@s163.invalid`, communities: [] }, process.env.JWT_SECRET!)}`);
    return body ? sent.send(body) : sent;
  };
  return {
    community: (c: string) => call('get', `/communities/${c}`),
    config: (c: string) => call('get', `/communities/${c}/config`),
    save: (c: string, body: object) => call('put', `/communities/${c}/config`, body),
    details: (c: string, body: object) => call('put', `/communities/${c}`, body),
    settings: (c: string, body: object) => call('patch', `/communities/${c}/settings`, body),
    copy: (c: string, from: string) => call('post', `/communities/${c}/config/copy-from/${from}`, {}),
    create: (body: object) => call('post', '/communities', body),
    join: (c: string) => call('post', `/communities/${c}/join`, {}),
    leave: (c: string) => call('delete', `/communities/${c}/members/${id}`, {}),
    setRole: (c: string, who: string, role: string) => call('put', `/communities/${c}/members/${who}`, { role }),
    approve: (c: string, who: string) => call('put', `/communities/${c}/members/${who}`, { status: 'active' }),
    accept: (code: string) => call('post', '/invitations/accept', { invitation_code: code }),
  };
};

async function user(): Promise<string> {
  const id = randomUUID();
  await pool.query('INSERT INTO auth.users (id,name,email,password_hash) VALUES ($1,$2,$3,$4)', [id, 'S163 person', `${id}@s163.invalid`, 'fixture-only']);
  users.push(id);
  return id;
}
const addMember = (c: string, u: string, status = 'active', role = 'member') => pool.query(
  'INSERT INTO communities.members (community_id,user_id,role,status) VALUES ($1,$2,$3,$4)', [c, u, role, status]);

type Shape = { access?: string | null; max?: number | null; config?: boolean };
/** A community with its founder as an active admin and one ordinary active member. */
async function community({ access = 'public', max = 150, config = true }: Shape = {}) {
  const [founder, member, c] = [await user(), await user(), randomUUID()];
  await pool.query('INSERT INTO communities.communities (id,name,location,creator_id,access_type,max_members) VALUES ($1,$2,$3,$4,$5,$6)',
    [c, `S163 ${c}`, `place ${c}`, founder, access, max]);
  communities.push(c);
  await addMember(c, founder, 'active', 'admin');
  await addMember(c, member);
  // The copies are wrong on purpose: nothing may read them.
  if (config) {
    await pool.query(`INSERT INTO communities.community_configs (community_id, join_approval_required, member_cap, karma_split_helper)
      VALUES ($1, $2, 77, 60)`, [c, access === 'public']);
  }
  return { c, founder, member };
}
async function invite(inviter: string, c: string): Promise<string> {
  const hex = randomUUID().replace(/-/g, '').toUpperCase();
  const code = `KARMYQ-S163${hex.slice(0, 8)}-2026-${hex.slice(8, 12)}`;
  await pool.query(`INSERT INTO auth.user_invitations (inviter_id,community_id,invitation_code,invitation_method) VALUES ($1,$2,$3,'link')`, [inviter, c, code]);
  return code;
}
const row = async (c: string) => (await pool.query(
  'SELECT access_type, max_members, current_members, status FROM communities.communities WHERE id=$1', [c])).rows[0];
const configRow = async (c: string) => (await pool.query('SELECT * FROM communities.community_configs WHERE community_id=$1', [c])).rows[0];
const statusOf = async (c: string, u: string) => (await pool.query(
  'SELECT status FROM communities.members WHERE community_id=$1 AND user_id=$2', [c, u])).rows[0]?.status;
const answer = (res: request.Response) => `${res.status} ${res.body?.error ?? ''}`.trim();
/** The stored count is the number of active rows, whatever happened. */
async function expectCounted(c: string) {
  const { rows: [{ n }] } = await pool.query(`SELECT count(*)::int AS n FROM communities.members WHERE community_id=$1 AND status='active'`, [c]);
  expect((await row(c)).current_members).toBe(n);
}

beforeAll(async () => {
  expect((await pool.query('SELECT current_database() AS db')).rows[0].db).toMatch(/test/); // never a real database
});
afterAll(async () => {
  await pool.query('DELETE FROM communities.split_proposals WHERE proposed_by = ANY($1)', [users]);
  await pool.query('DELETE FROM communities.fusion_proposals WHERE proposed_by = ANY($1)', [users]);
  await pool.query('DELETE FROM auth.user_invitations WHERE inviter_id = ANY($1) OR invitee_id = ANY($1)', [users]);
  await pool.query('DELETE FROM communities.communities WHERE id = ANY($1) OR creator_id = ANY($2)', [communities, users]);
  await pool.query('DELETE FROM communities.config_templates WHERE id = ANY($1)', [templates]);
  await pool.query('DELETE FROM auth.users WHERE id = ANY($1)', [users]);
  await Promise.all([servicePool.end(), socialGraphPool.end(), reputationPool.end(), pool.end()]);
});

describe('who can read a community’s settings (BUG-149)', () => {
  let c: string, bare: string;
  const people: Record<string, string | null> = { 'someone signed out': null };
  beforeAll(async () => {
    const made = await community({ access: 'private', max: 40 });
    const without = await community({ config: false });
    [c, bare] = [made.c, without.c];
    Object.assign(people, { 'the active founder': made.founder, 'an active member': made.member });
    for (const [who, status, role] of [
      ['an outsider', null, ''], ['a pending applicant', 'pending', 'member'], ['someone who left', 'left', 'admin'],
      ['a blocked member', 'inactive', 'member'], ['an admin', 'active', 'admin'], ['a moderator', 'active', 'moderator'],
    ] as const) {
      people[who] = await user();
      if (status) await addMember(c, people[who]!, status, role);
    }
    await pool.query(`INSERT INTO communities.split_proposals (community_id, proposed_by, split_type, group_a_name, group_b_name, status)
      VALUES ($1, $2, 'admin_initiated', 'S163 secret half', 'The other half', 'discussion')`, [c, made.founder]);
    await pool.query('INSERT INTO communities.members (community_id,user_id,role,status) VALUES ($1,$2,$3,$4)', [bare, made.member, 'member', 'active']);
  });

  it.each([
    ['someone signed out', 401], ['an outsider', 403], ['a pending applicant', 403], ['someone who left', 403],
    ['a blocked member', 403], ['an active member', 200], ['a moderator', 200], ['an admin', 200], ['the active founder', 200],
  ])('%s gets %i', async (who, status) => {
    const res = await as(people[who]).config(c);
    expect(res.status).toBe(status);
    if (status === 200) {
      // The community's own rule and cap, not the wrong copies in the config row.
      expect(res.body.data.config).toMatchObject({ join_approval_required: true, member_cap: 40, karma_split_helper: 60 });
    } else {
      expect(JSON.stringify(res.body)).not.toMatch(/member_cap|karma_split|visibility_mode/);
    }
    if (!people[who]) return;
    const page = await as(people[who]).community(c);
    expect(page.status).toBe(200);
    expect(page.body.data).toMatchObject({ access_type: 'private', max_members: 40 });
    if (status === 200) expect(page.body.data.active_split_proposal).toMatchObject({ group_a_name: 'S163 secret half' });
    else expect(JSON.stringify(page.body)).not.toContain('S163 secret half');
  });

  it('refuses a founder who has left', async () => {
    const { c: left, founder, member } = await community();
    await pool.query(`UPDATE communities.members SET role='admin' WHERE community_id=$1 AND user_id=$2`, [left, member]);
    expect((await as(founder).leave(left)).status).toBe(200);
    expect((await as(founder).config(left)).status).toBe(403);
    expect((await as(founder).save(left, { member_cap: 9 })).status).toBe(403);
    expect((await row(left)).max_members).toBe(150);
  });

  it('answers a member 404 when there is no configuration', async () => {
    expect((await as(people['an active member']).config(bare)).status).toBe(404);
  });

  it('lists public and hybrid communities openly, with the true rule and cap and no withdrawn setting', async () => {
    const modes = { public: await community(), hybrid: await community({ access: 'private', max: 12 }), members_only: await community() };
    for (const [mode, { c }] of Object.entries(modes)) {
      await pool.query('UPDATE communities.community_configs SET visibility_mode=$2 WHERE community_id=$1', [c, mode]);
    }
    // The listing takes the 20 largest, so these three get as many members as any other community has. Only member rows
    // change a stored count.
    const { rows: [{ most }] } = await pool.query('SELECT max(current_members)::int AS most FROM communities.communities');
    const crowd = Array.from({ length: most }, () => randomUUID());
    users.push(...crowd);
    await pool.query(`INSERT INTO auth.users (id,name,email,password_hash) SELECT id, 'S163 person', id || '@s163.invalid', 'fixture-only' FROM unnest($1::uuid[]) id`, [crowd]);
    for (const { c } of Object.values(modes)) {
      await pool.query(`INSERT INTO communities.members (community_id,user_id,role,status) SELECT $1, id, 'member', 'active' FROM unnest($2::uuid[]) id`, [c, crowd]);
      expect((await row(c)).current_members).toBe(most + 2);
    }
    const { body } = await request(app).get('/communities/configs/public');
    const listed = (mode: keyof typeof modes) => body.data.communities.find((entry: any) => entry.community_id === modes[mode].c)?.config;
    expect(listed('public')).toMatchObject({ visibility_mode: 'public', join_approval_required: false, member_cap: 150 });
    expect(listed('hybrid')).toMatchObject({ visibility_mode: 'hybrid', join_approval_required: true, member_cap: 12 });
    expect(listed('members_only')).toBeUndefined();
    expect(JSON.stringify(body)).not.toMatch(/outsider_response|base_karma_pool|max_hops|request_approval|lockout|joining_counts/);
  });
});

describe('the founder’s save (BUG-152)', () => {
  it('changes the community, its copies and other settings together, and answers with what is stored', async () => {
    const { c, founder } = await community();
    const res = await as(founder).save(c, { config_updates: { join_approval_required: true, member_cap: 1, karma_split_helper: 70 } });
    expect(res.status).toBe(200);
    expect(res.body.data.config).toMatchObject({ join_approval_required: true, member_cap: 1, karma_split_helper: 70 });
    expect(await row(c)).toMatchObject({ access_type: 'private', max_members: 1, current_members: 2 }); // nobody is removed
    expect(await configRow(c)).toMatchObject({ join_approval_required: true, member_cap: 1, karma_split_helper: 70 });
    expect((await as(founder).config(c)).body.data.config).toMatchObject({ join_approval_required: true, member_cap: 1 });
  });

  it.each([[0], [151], [12.5], ['30'], [null], [-1]])('refuses a cap of %p and stores nothing of that save', async (member_cap) => {
    const { c, founder } = await community();
    const before = [await row(c), await configRow(c)];
    const res = await as(founder).save(c, { member_cap, join_approval_required: true, karma_split_helper: 70 });
    expect(res.status).toBe(400);
    expect([await row(c), await configRow(c)]).toEqual(before);
  });

  it.each([['yes'], [1], [null]])('refuses a join rule of %p', async (join_approval_required) => {
    const { c, founder } = await community();
    expect((await as(founder).save(c, { join_approval_required, member_cap: 20 })).status).toBe(400);
    expect(await row(c)).toMatchObject({ access_type: 'public', max_members: 150 });
  });

  it.each([[400], [0], [null]])('keeps an older cap of %p until it is changed', async (max) => {
    const { c, founder } = await community({ max });
    expect((await as(founder).save(c, { member_cap: max, karma_split_helper: 55 })).status).toBe(200);
    expect(await row(c)).toMatchObject({ max_members: max });
    expect(await configRow(c)).toMatchObject({ member_cap: max, karma_split_helper: 55 });
    expect((await as(founder).save(c, { member_cap: 151 })).status).toBe(400);
    expect((await as(founder).save(c, { member_cap: 150 })).status).toBe(200);
    expect(await row(c)).toMatchObject({ max_members: 150 });
  });

  it('ignores the withdrawn settings an older page still sends, and keeps what was stored', async () => {
    const { c, founder } = await community();
    const before = await configRow(c);
    const res = await as(founder).save(c, { member_cap: 30, trust_path_max_hops: 5, new_member_karma_lockout_days: 14, request_approval_required: true });
    expect(res.status).toBe(200);
    const { trust_path_max_hops, new_member_karma_lockout_days, request_approval_required } = before;
    expect(await configRow(c)).toMatchObject({ member_cap: 30, trust_path_max_hops, new_member_karma_lockout_days, request_approval_required });
  });

  it('without a configuration saves the rule and cap alone, and refuses anything else whole', async () => {
    const { c, founder } = await community({ config: false });
    const res = await as(founder).save(c, { join_approval_required: true, member_cap: 25 });
    expect(res.status).toBe(200);
    expect(res.body.data.config).toEqual({ join_approval_required: true, member_cap: 25 });
    expect(await row(c)).toMatchObject({ access_type: 'private', max_members: 25 });
    expect((await as(founder).save(c, { member_cap: 60, karma_split_helper: 70 })).status).toBe(404);
    expect((await as(founder).save(c, { nonsense: 1 })).status).toBe(404);
    expect(await row(c)).toMatchObject({ access_type: 'private', max_members: 25 });
    expect(await configRow(c)).toBeUndefined();
  });

  it('is the only way to change the cap: an admin who is not the founder has none', async () => {
    const { c, founder, member } = await community();
    await pool.query(`UPDATE communities.members SET role='admin' WHERE community_id=$1 AND user_id=$2`, [c, member]);
    expect((await as(member).save(c, { member_cap: 5 })).status).toBe(403);
    expect((await as(member).details(c, { max_members: 5, description: 'S163 changed' })).status).toBe(403);
    expect((await as(founder).details(c, { max_members: 5 })).status).toBe(403);
    expect(await row(c)).toMatchObject({ max_members: 150 });
    expect((await as(member).details(c, { description: 'S163 changed' })).status).toBe(200);
  });

  it('is not undone by copying another community’s configuration', async () => {
    const source = await community({ access: 'private', max: 9 });
    await pool.query(`UPDATE communities.community_configs SET visibility_mode='public', karma_split_helper=88, trust_path_max_hops=5 WHERE community_id=$1`, [source.c]);
    const { c, founder } = await community({ max: 33 });
    const hops = (await configRow(c)).trust_path_max_hops;
    const res = await as(founder).copy(c, source.c);
    expect(res.status).toBe(200);
    expect(res.body.data.config).toMatchObject({ karma_split_helper: 88, join_approval_required: false, member_cap: 33 });
    expect(await row(c)).toMatchObject({ access_type: 'public', max_members: 33 });
    expect((await configRow(c)).trust_path_max_hops).toBe(hops);
  });
});

describe('every way in follows the stored rule and cap', () => {
  type Way = 'join' | 'invitation' | 'duplicate create';
  const enter = async (way: Way, c: string, member: string, u: string) => {
    if (way === 'join') return as(u).join(c);
    if (way === 'invitation') return as(u).accept(await invite(member, c));
    const { rows: [{ name, location }] } = await pool.query('SELECT name, location FROM communities.communities WHERE id=$1', [c]);
    return as(u).create({ name, location });
  };
  const cases = (['public', 'private', null] as const).flatMap((access) => [true, false].flatMap((room) =>
    [undefined, 'left'].flatMap((before) => (['join', 'invitation', 'duplicate create'] as const).map((way) => ({ access, room, before, way })))));

  it.each(cases)('$way, access $access, room $room, member row before: $before', async ({ access, room, before, way }) => {
    const { c, member } = await community({ access, max: room ? 3 : 2 });
    const u = await user();
    if (before) await addMember(c, u, before);
    const res = await enter(way, c, member, u);
    const open = access === 'public';
    if (way === 'duplicate create' && !open) {
      expect(res.body.data).toMatchObject({ existing: true, joined: false }); // pointed at it, never let in
      expect(await statusOf(c, u)).toBe(before);
    } else if (!room) {
      expect(answer(res)).toBe('400 COMMUNITY_FULL');
      expect(await statusOf(c, u)).toBe(before);
    } else {
      expect(answer(res)).toBe('200');
      expect(await statusOf(c, u)).toBe(way === 'join' && !open ? 'pending' : 'active'); // an invitation needs no approval
    }
    await expectCounted(c);
  });

  it('holds an approval to the cap in force when it is given', async () => {
    const { c, founder } = await community({ access: 'private', max: 3 });
    const [first, second] = [await user(), await user()];
    for (const u of [first, second]) expect((await as(u).join(c)).status).toBe(200);
    expect(answer(await as(founder).approve(c, first))).toBe('200');
    expect(answer(await as(founder).approve(c, second))).toBe('400 COMMUNITY_FULL');
    expect(await statusOf(c, second)).toBe('pending');
    // Opening the community leaves the request for staff to answer.
    expect((await as(founder).save(c, { join_approval_required: false, member_cap: 4 })).status).toBe(200);
    expect(await statusOf(c, second)).toBe('pending');
    expect(answer(await as(founder).approve(c, second))).toBe('200');
    await expectCounted(c);
  });
});

describe('changes that cross', () => {
  /** What a founder's save, a departure and an admission do in the database, for the side that gets there first. */
  const ruleChange = (c: string, change: string) => async (client: PoolClient) => {
    await client.query('SELECT 1 FROM communities.communities WHERE id=$1 FOR NO KEY UPDATE', [c]);
    await client.query(`UPDATE communities.communities SET ${change} WHERE id=$1`, [c]);
  };
  const setStatus = (c: string, u: string, status: string) => (client: PoolClient) =>
    client.query('UPDATE communities.members SET status=$3 WHERE community_id=$1 AND user_id=$2', [c, u, status]);
  const insertMember = (c: string, u: string, status: string) => (client: PoolClient) =>
    client.query(`INSERT INTO communities.members (community_id,user_id,role,status) VALUES ($1,$2,'member',$3)`, [c, u, status]);
  const duplicateOf = async (c: string) => (await pool.query('SELECT name, location FROM communities.communities WHERE id=$1', [c])).rows[0];

  it.each([['a new person', undefined], ['someone who left', 'left']])('a join by %s that waits for the community to close asks for approval', async (_who, before) => {
    const { c } = await community();
    const u = await user();
    if (before) await addMember(c, u, before);
    const res = await crossing(pool, ruleChange(c, `access_type='private'`), () => as(u).join(c));
    expect(answer(res)).toBe('200');
    expect(await statusOf(c, u)).toBe('pending');
    expect(res.body.data.token).toBeUndefined();
    await expectCounted(c);
  });

  it('a save that waits for a join closes the community behind the person who got in', async () => {
    const { c, founder } = await community();
    const u = await user();
    const res = await crossing(pool, insertMember(c, u, 'active'), () => as(founder).save(c, { join_approval_required: true }));
    expect(answer(res)).toBe('200');
    expect(await statusOf(c, u)).toBe('active');
    expect(await row(c)).toMatchObject({ access_type: 'private', current_members: 3 });
  });

  it.each([
    ['join', undefined], ['invitation', undefined], ['approval', 'pending'], ['duplicate create', undefined],
    ['join', 'left'], ['invitation', 'left'], ['duplicate create', 'left'],
  ] as const)('a cap lowered first refuses the %s that waited for it (their row before: %s)', async (way, before) => {
    const { c, founder, member } = await community();
    const u = await user();
    if (before) await addMember(c, u, before);
    const code = await invite(member, c);
    const body = await duplicateOf(c);
    const res = await crossing(pool, ruleChange(c, 'max_members=2'), () => ({
      join: () => as(u).join(c), invitation: () => as(u).accept(code), approval: () => as(founder).approve(c, u),
      'duplicate create': () => as(u).create(body),
    })[way]!());
    expect(answer(res)).toBe('400 COMMUNITY_FULL');
    expect(await statusOf(c, u)).toBe(before);
    expect((await row(c)).current_members).toBe(2);
  });

  it('a duplicate create that waits for the community to close is only pointed at it', async () => {
    const { c } = await community();
    const u = await user();
    const body = await duplicateOf(c);
    const res = await crossing(pool, ruleChange(c, `access_type='private'`), () => as(u).create(body));
    expect(res.body.data).toMatchObject({ existing: true, joined: false });
    expect(await statusOf(c, u)).toBeUndefined();
  });

  it.each(['join', 'invitation', 'approval'])('a community archived first takes nobody by %s', async (way) => {
    const { c, founder, member } = await community();
    const u = await user();
    if (way === 'approval') await addMember(c, u, 'pending');
    const code = await invite(member, c);
    const res = await crossing(pool, ruleChange(c, `status='archived'`), () => ({
      join: () => as(u).join(c), invitation: () => as(u).accept(code), approval: () => as(founder).approve(c, u),
    })[way]!());
    expect(res.status).toBe(400);
    expect(await statusOf(c, u)).toBe(way === 'approval' ? 'pending' : undefined);
  });

  // The other request's row is not there when this one looks, and is when it inserts. It can't be locked behind the
  // community, so the admission starts again from it.
  it.each([
    ['join', 'pending', '409 CONFLICT', 'pending'], ['join', 'active', '409 CONFLICT', 'active'],
    ['duplicate create', 'pending', '409 CONFLICT', 'pending'], ['duplicate create', 'active', '200', 'active'],
    ['invitation', 'pending', '200', 'active'], ['invitation', 'active', '200', 'active'],
  ])('a %s that loses the insert to a row that is %s starts again from it: %s', async (way, inserted, expected, after) => {
    const { c, member } = await community();
    const u = await user();
    const code = await invite(member, c);
    const body = await duplicateOf(c);
    const res = await crossing(pool, insertMember(c, u, inserted), () => ({
      join: () => as(u).join(c), 'duplicate create': () => as(u).create(body), invitation: () => as(u).accept(code),
    })[way]!());
    expect(answer(res)).toBe(expected);
    expect(await statusOf(c, u)).toBe(after);
    if (way === 'invitation' && inserted === 'active') expect(res.body.data).toMatchObject({ already_member: true });
    await expectCounted(c);
  });

  describe('a departure', () => {
    it('withdrawn first, a request can no longer be approved', async () => {
      const { c, founder } = await community({ access: 'private' });
      const u = await user();
      await addMember(c, u, 'pending');
      const res = await crossing(pool, setStatus(c, u, 'left'), () => as(founder).approve(c, u));
      expect(res.status).toBeGreaterThanOrEqual(400);
      expect(res.status).toBeLessThan(500);
      expect(await statusOf(c, u)).toBe('left');
      await expectCounted(c);
    });
    it('after an approval it waited for, still goes through', async () => {
      const { c } = await community({ access: 'private' });
      const u = await user();
      await addMember(c, u, 'pending');
      expect(answer(await crossing(pool, setStatus(c, u, 'active'), () => as(u).leave(c)))).toBe('200');
      expect(await statusOf(c, u)).toBe('left');
      await expectCounted(c);
    });
    it('first, then the same person’s join, ends as a member', async () => {
      const { c, member } = await community();
      expect(answer(await crossing(pool, setStatus(c, member, 'left'), () => as(member).join(c)))).toBe('200');
      expect(await statusOf(c, member)).toBe('active');
      await expectCounted(c);
    });
    it('after the rejoin it waited for, ends outside', async () => {
      const { c } = await community();
      const u = await user();
      await addMember(c, u, 'left');
      expect(answer(await crossing(pool, setStatus(c, u, 'active'), () => as(u).leave(c)))).toBe('200');
      expect(await statusOf(c, u)).toBe('left');
      await expectCounted(c);
    });
    it('of the inviter first makes the invitation unusable', async () => {
      const { c, member } = await community();
      const u = await user();
      const code = await invite(member, c);
      expect(answer(await crossing(pool, setStatus(c, member, 'left'), () => as(u).accept(code)))).toBe('400 INVITATION_UNAVAILABLE');
      expect(await statusOf(c, u)).toBeUndefined();
      await expectCounted(c);
    });
    it('of the inviter waits for an acceptance under way', async () => {
      const { c, member } = await community();
      const u = await user();
      const accept = async (client: PoolClient) => {
        await client.query('SELECT 1 FROM communities.members WHERE community_id=$1 AND user_id=$2 FOR SHARE', [c, member]);
        await insertMember(c, u, 'active')(client);
      };
      expect(answer(await crossing(pool, accept, () => as(member).leave(c)))).toBe('200');
      expect([await statusOf(c, u), await statusOf(c, member)]).toEqual(['active', 'left']);
      await expectCounted(c);
    });
  });

  // Splitting, merging and changing settings need an admin, and a change of role alone never touches the community row.
  describe('an admin who is being demoted', () => {
    const start = async (what: string) => {
      const [here, there] = [await community(), await community()];
      const { c, founder: admin, member: other } = here;
      await pool.query(`UPDATE communities.members SET role='admin' WHERE community_id=$1 AND user_id=$2`, [c, other]);
      const split = (await pool.query(`INSERT INTO communities.split_proposals (community_id, proposed_by, split_type, group_a_name, group_b_name, status)
        VALUES ($1,$2,'admin_initiated',$3,$4,'approved') RETURNING id`, [c, admin, `A ${c}`, `B ${c}`])).rows[0].id;
      await pool.query(`INSERT INTO communities.split_member_assignments (proposal_id,user_id,assigned_to) VALUES ($1,$2,'group_a'),($1,$3,'group_b')`, [split, admin, other]);
      const fusion = (await pool.query(`INSERT INTO communities.fusion_proposals (community_a_id, community_b_id, proposed_by, merged_community_name, status)
        VALUES ($1,$2,$3,$4,'approved') RETURNING id`, [c, there.c, admin, `Merged ${c}`])).rows[0].id;
      const made = async () => (await pool.query('SELECT 1 FROM communities.communities WHERE name = ANY($1)', [[`A ${c}`, `B ${c}`, `Merged ${c}`]])).rows.length;
      const ended = (sent: Promise<unknown>) => sent.then(() => 'done', (error: Error) => error.message);
      const acts: Record<string, () => Promise<string>> = {
        split: () => ended(executeSplit(split, admin, servicePool)),
        merge: () => ended(executeFusion(fusion, admin, servicePool)),
        'settings change': async () => {
          const { status } = await as(admin).settings(c, { karma_decay_half_life_days: 90 });
          return status === 200 ? 'done' : String(status);
        },
      };
      const roleOf = async () => (await pool.query('SELECT role FROM communities.members WHERE community_id=$1 AND user_id=$2', [c, admin])).rows[0].role;
      return { c, admin, other, act: acts[what]!, made, roleOf };
    };
    const refusal: Record<string, string> = { split: 'Admin only', merge: 'Admin of either community required', 'settings change': '403' };

    it.each(Object.keys(refusal).flatMap((way) => [[way, `role='member'`], [way, `status='left'`]]))('gets no %s once their change (%s) came first', async (way, loss) => {
      const { c, admin, act, made } = await start(way);
      const outcome = await crossing(pool, (client) => client.query(`UPDATE communities.members SET ${loss} WHERE community_id=$1 AND user_id=$2`, [c, admin]), act);
      expect(outcome).toBe(refusal[way]);
      expect(await made()).toBe(0);
      expect((await configRow(c)).karma_decay_half_life_days).not.toBe(90);
    });

    it.each(Object.keys(refusal))('keeps the role until a %s under way is done: the staff route’s demotion waits', async (way) => {
      const { c, admin, other, act, roleOf } = await start(way);
      let demotion: Promise<request.Response> | undefined;
      const outcome = await crossing(pool, ruleChange(c, 'max_members=140'), act, {
        // The act holds the admin's row and waits for the community, so the demotion has to queue behind the act.
        meanwhile: async () => {
          demotion = Promise.resolve(as(other).setRole(c, admin, 'member'));
          demotion.catch(() => undefined);
          for (const until = Date.now() + 5000; ;) {
            const { rows } = await pool.query(`SELECT 1 FROM pg_stat_activity waiting JOIN pg_stat_activity act ON act.pid = ANY(pg_blocking_pids(waiting.pid))
              WHERE cardinality(pg_blocking_pids(act.pid)) > 0`);
            if (rows.length) break;
            if (Date.now() > until) throw new Error('The demotion did not wait for the act');
            await new Promise((resolve) => setTimeout(resolve, 25));
          }
          expect(await roleOf()).toBe('admin');
        },
      });
      expect(outcome).toBe('done');
      expect(answer(await demotion!)).toBe('200');
      expect(await roleOf()).toBe('member');
    });
  });

  describe('the founder’s save', () => {
    /** A second admin, so the founder may leave. */
    const withSecondAdmin = async (shape?: Shape) => {
      const made = await community(shape);
      await pool.query(`UPDATE communities.members SET role='admin' WHERE community_id=$1 AND user_id=$2`, [made.c, made.member]);
      return made;
    };
    it('is refused when their departure came first', async () => {
      const { c, founder } = await withSecondAdmin();
      const res = await crossing(pool, setStatus(c, founder, 'left'), () => as(founder).save(c, { member_cap: 9, karma_split_helper: 70 }));
      expect(res.status).toBe(403);
      expect(await row(c)).toMatchObject({ max_members: 150, current_members: 1 });
      expect(await configRow(c)).toMatchObject({ karma_split_helper: 60 });
    });
    it('counts when their departure came after it', async () => {
      const { c, founder } = await withSecondAdmin();
      expect(answer(await crossing(pool, ruleChange(c, 'max_members=9'), () => as(founder).leave(c)))).toBe('200');
      expect(await row(c)).toMatchObject({ max_members: 9, current_members: 1 });
    });
    it.each([['valid', { member_cap: 9 }, 200], ['invalid', { member_cap: 0 }, 400]])('sent together with their departure, a %s one never deadlocks', async (_kind, body, ok) => {
      for (let round = 0; round < 5; round++) {
        const { c, founder } = await withSecondAdmin();
        const [saved, left] = await Promise.all([as(founder).save(c, body), as(founder).leave(c)]);
        expect([ok, 403]).toContain(saved.status);
        expect(left.status).toBe(200);
        expect((await row(c)).max_members).toBe(saved.status === 200 ? 9 : 150);
        await expectCounted(c);
      }
    });
    it('waits for a settings change that makes the configuration row, and corrects its copies', async () => {
      const { c, founder } = await community({ config: false });
      const decay = async (client: PoolClient) => {
        await client.query('SELECT 1 FROM communities.communities WHERE id=$1 FOR NO KEY UPDATE', [c]);
        await client.query('INSERT INTO communities.community_configs (community_id, join_approval_required, member_cap) VALUES ($1, false, 150)', [c]);
      };
      expect(answer(await crossing(pool, decay, () => as(founder).save(c, { join_approval_required: true, member_cap: 20 })))).toBe('200');
      expect(await row(c)).toMatchObject({ access_type: 'private', max_members: 20 });
      expect(await configRow(c)).toMatchObject({ join_approval_required: true, member_cap: 20 });
    });
    it('first, then a settings change that makes the row, gives it the new rule', async () => {
      const { c, founder } = await community({ config: false });
      const res = await crossing(pool, ruleChange(c, `access_type='private', max_members=20`), () => as(founder).settings(c, { karma_decay_half_life_days: 90 }));
      expect(answer(res)).toBe('200');
      expect(await configRow(c)).toMatchObject({ join_approval_required: true, member_cap: 20, karma_decay_half_life_days: 90 });
    });
    it('lets a writer of the configuration row that waits on nothing refer to the community (FOR NO KEY UPDATE)', async () => {
      const { c, founder } = await community();
      let holder: PoolClient;
      const res = await crossing(pool, async (client) => {
        holder = client;
        await client.query('UPDATE communities.community_configs SET karma_split_requestor=33 WHERE community_id=$1', [c]);
      }, () => as(founder).save(c, { member_cap: 20 }), {
        // The save holds the community by now. An evolution step logs its change, which checks that the community exists.
        meanwhile: () => holder.query(`INSERT INTO reputation.community_evolution_log
          (community_id, parameter, old_value, new_value, aggregate_delta, contributing_member_count) VALUES ($1,'karma_split_helper',1,1,0,1)`, [c]),
      });
      expect(answer(res)).toBe('200');
      expect(await configRow(c)).toMatchObject({ member_cap: 20, karma_split_requestor: 33 });
    });
  });

  // The save holds the community and then its configuration. An evolution step holds the configuration and then writes its
  // log, whose foreign key looks at the community. Both run here as they do in the services.
  describe('the founder’s save and a trust evolution step', () => {
    let c: string, founder: string;
    const evolved = async () => (await pool.query(
      `SELECT cross_community_prior::float8 AS prior, karma_split_helper AS helper FROM communities.community_configs WHERE community_id=$1`, [c])).rows[0];
    const logged = async () => (await pool.query(
      `SELECT parameter, old_value::float8 AS was, new_value::float8 AS now FROM reputation.community_evolution_log
       WHERE community_id=$1 ORDER BY parameter`, [c])).rows;
    const save = async () => as(founder).save(c, { join_approval_required: true, member_cap: 25, karma_split_helper: 20 });
    const waitsAt = async (sql: string) => {
      for (const until = Date.now() + 5000; Date.now() < until;) {
        const { rows } = await pool.query(
          `SELECT 1 FROM pg_stat_activity WHERE datname = current_database() AND cardinality(pg_blocking_pids(pid)) > 0 AND query LIKE $1`, [sql]);
        if (rows.length) return;
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
      throw new Error(`Nothing came to wait at ${sql}`);
    };

    beforeEach(async () => {
      const made = await community();
      ({ c, founder } = made);
      const third = await user();
      await addMember(c, third);
      await pool.query('UPDATE communities.community_configs SET cross_community_prior=0.30, community_evolution_enabled=TRUE WHERE community_id=$1', [c]);
      // Each member has moved 0.2 from where they began, so a step nudges the community by 0.2 x 0.30 = 0.06.
      for (const id of [founder, made.member, third]) {
        await pool.query(`INSERT INTO reputation.user_trust_evolution_log (user_id,community_id,parameter,old_value,new_value,trigger_signal)
          VALUES ($1,$2,'cross_community_prior',0.5,0.7,'test')`, [id, c]);
        await pool.query(`INSERT INTO reputation.user_trust_configs (user_id,community_id,cross_community_prior,evolution_enabled) VALUES ($1,$2,0.7,TRUE)`, [id, c]);
      }
    });
    afterEach(async () => {
      for (const table of ['community_evolution_log', 'user_trust_evolution_log', 'user_trust_configs']) {
        await pool.query(`DELETE FROM reputation.${table} WHERE community_id=$1`, [c]);
      }
    });

    it('a step under way writes its log while the save waits for it, and the save lands on top', async () => {
      let saved: Promise<request.Response> | undefined;
      // Nobody can add to the log, so the step stops there with the configuration in its hands.
      await crossing(pool, (gate) => gate.query('LOCK TABLE reputation.community_evolution_log IN SHARE MODE'), () => applyCommunityEvolution(c), {
        meanwhile: async () => {
          await waitsAt('INSERT INTO reputation.community_evolution_log%');
          saved = save();
          await waitsAt('%communities.community_configs%');
        },
      });
      expect(answer(await saved!)).toBe('200');
      expect(await logged()).toEqual([
        { parameter: 'cross_community_prior', was: 0.3, now: 0.36 }, { parameter: 'karma_split_helper', was: 60, now: 61 },
      ]);
      expect(await evolved()).toEqual({ prior: 0.36, helper: 20 });
      expect(await row(c)).toMatchObject({ access_type: 'private', max_members: 25 });
    });

    it('a save under way holds off the step, which starts from what it stored', async () => {
      let stepped: Promise<void> | undefined;
      const saved = await crossing(pool, (gate) => gate.query('SELECT 1 FROM communities.community_configs WHERE community_id=$1 FOR UPDATE', [c]), save, {
        meanwhile: async () => {
          stepped = applyCommunityEvolution(c);
          await waitsAt('SELECT community_evolution_enabled%FOR UPDATE');
        },
      });
      await stepped;
      expect(answer(saved)).toBe('200');
      expect(await logged()).toEqual([
        { parameter: 'cross_community_prior', was: 0.3, now: 0.36 }, { parameter: 'karma_split_helper', was: 20, now: 21 },
      ]);
      expect(await evolved()).toEqual({ prior: 0.36, helper: 21 });
      expect(await row(c)).toMatchObject({ access_type: 'private', max_members: 25 });
    });
  });
});

describe('creating a community', () => {
  const name = () => `S163 made ${randomUUID()}`;
  const created = async (body: object) => {
    const founder = await user();
    const res = await as(founder).create({ name: name(), ...body });
    return { res, founder, id: res.body.data?.community?.id as string };
  };
  async function template(config: object) {
    const { rows: [{ id }] } = await pool.query(
      `INSERT INTO communities.config_templates (name, description, config_json) VALUES ($1,'S163 fixture',$2) RETURNING id`,
      [`S163 template ${randomUUID()}`, JSON.stringify(config)]);
    templates.push(id);
    return id as string;
  }
  const TEMPLATE = { member_cap: 40, join_approval_required: true, visibility_mode: 'hybrid', karma_split_helper: 80, karma_split_requestor: 20, trust_depth_weight: 0.8, trust_breadth_weight: 0.2 };

  it.each([
    ['nothing chosen', async () => ({}), 'public', 150],
    ['an old page’s contradicting copy', async () => ({ access_type: 'public', max_members: 60, config: { custom_config: { join_approval_required: true, member_cap: 20 } } }), 'public', 60],
    ['the founder’s own configuration', async () => ({ config: { custom_config: { join_approval_required: true, member_cap: 20 } } }), 'private', 20],
    ['a template', async () => ({ config: { template_id: await template(TEMPLATE) } }), 'private', 40],
    ['a template, then an edit', async () => ({ config: { template_id: await template(TEMPLATE), custom_config: { member_cap: 25 } } }), 'private', 25],
    ['a template, then the controls', async () => ({ access_type: 'public', max_members: 99, config: { template_id: await template(TEMPLATE) } }), 'public', 99],
  ])('%s: stored once, with true copies', async (_what, body, access_type, max_members) => {
    const { res, id, founder } = await created(await body());
    expect(res.status).toBe(201);
    expect(await row(id)).toEqual({ access_type, max_members, current_members: 1, status: 'active' });
    expect(await configRow(id)).toMatchObject({ join_approval_required: access_type === 'private', member_cap: max_members });
    const u = await user();
    expect(answer(await as(u).join(id))).toBe('200');
    expect(await statusOf(id, u)).toBe(access_type === 'public' ? 'active' : 'pending');
    expect(await statusOf(id, founder)).toBe('active');
  });

  it('keeps a template’s other values under an edit of one of them, and counts the use', async () => {
    const template_id = await template(TEMPLATE);
    const { id } = await created({ config: { template_id, custom_config: { karma_split_helper: 55, trust_depth_weight: 0.5 } } });
    const stored = await configRow(id);
    expect(stored).toMatchObject({ karma_split_helper: 55, karma_split_requestor: 20, visibility_mode: 'hybrid' });
    expect([Number(stored.trust_depth_weight), Number(stored.trust_breadth_weight)]).toEqual([0.5, 0.5]);
    expect((await pool.query('SELECT usage_count FROM communities.config_templates WHERE id=$1', [template_id])).rows[0].usage_count).toBe(1);
  });

  it.each([
    ['a cap of 0', { max_members: 0 }], ['a cap of 151', { max_members: 151 }], ['a cap given as text', { max_members: '20' }],
    ['an unknown join rule', { access_type: 'invite' }], ['an unknown template', { config: { template_id: randomUUID() } }],
    ['an invalid setting', { config: { custom_config: { karma_split_helper: 900 } } }],
  ])('refuses %s and leaves nothing behind', async (_what, body) => {
    const { res, founder } = await created(body);
    expect(res.status).toBe(400);
    expect((await pool.query('SELECT 1 FROM communities.communities WHERE creator_id=$1', [founder])).rows).toEqual([]);
  });

  it('is all or nothing: a failure part-way leaves no community, and nothing is announced', async () => {
    (publishEvent as jest.Mock).mockClear();
    const connect = servicePool.connect.bind(servicePool) as (done?: unknown) => Promise<PoolClient>;
    const spy = jest.spyOn(servicePool, 'connect').mockImplementation((async (done?: unknown) => {
      if (done) return connect(done); // pool.query's own way in
      const client = await connect();
      const real = client.query.bind(client);
      (client as any).query = (text: any, params?: any) => (/INSERT INTO communities\.members/.test(String(text))
        ? Promise.reject(new Error('injected')) : real(text, params));
      const release = client.release.bind(client);
      client.release = (err?: any) => { (client as any).query = real; client.release = release; return release(err); };
      return client;
    }) as any);
    try {
      const { res, founder } = await created({});
      expect(res.status).toBe(500);
      expect((await pool.query('SELECT 1 FROM communities.communities WHERE creator_id=$1', [founder])).rows).toEqual([]);
      expect(publishEvent).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });
});
