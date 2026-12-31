/**
 * Sprint 162 (BUG-136): copying a community's configuration, against the running community service and real SQL.
 *
 * The route selected `communities.communities.visibility_mode`, a column that does not exist, so every copy
 * answered 500. The repair reads the source's own config row and widens nothing: the caller must be the target's
 * founder and still an active member there, and the source must be `public` or have the caller as an active member.
 * `hybrid` communities are listed publicly but are not public for copying.
 *
 * Every refusal is checked for the absence of a write, not only for its status.
 */
import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createPool, ServiceUrls } from '../fixtures';

describe('Sprint 162: copy a community configuration', () => {
  const pool = createPool();
  const founder = randomUUID(), other = randomUUID();
  const communities: string[] = [];

  const token = (id: string) => jwt.sign({ userId: id, email: `${id}@s162.test.invalid` },
    process.env.JWT_SECRET || 'test_jwt_secret_change_me');
  const copy = (target: string, source: string, { as = founder, body = {} }: { as?: string | null; body?: object } = {}) => {
    const call = request(ServiceUrls.COMMUNITY).post(`/communities/${target}/config/copy-from/${source}`);
    return (as ? call.set('Authorization', `Bearer ${token(as)}`) : call).send(body);
  };
  const configOf = async (id: string) =>
    (await pool.query('SELECT * FROM communities.community_configs WHERE community_id = $1', [id])).rows[0];

  const TYPES = { source: [{ name: 'ride', karma_multiplier: 1.5 }], target: [{ name: 'generic', karma_multiplier: 1 }] };
  type Options = { creator?: string; members?: Array<[string, string, string]>; config?: 'source' | 'target' | null; visibility?: string };

  /** A community with its members as [user, role, status], and a config row unless `config` is null. */
  async function community({ creator = other, members = [], config = 'source', visibility = 'public' }: Options = {}) {
    const id = randomUUID();
    communities.push(id);
    // Sprint 163: the community holds its join rule and cap, and its config row the copies of them.
    await pool.query('INSERT INTO communities.communities (id,name,creator_id,access_type,max_members) VALUES ($1,$2,$3,$4,$5)',
      [id, `S162 ${id}`, creator, config === 'source' ? 'private' : 'public', config === 'source' ? 77 : 33]);
    for (const [user, role, status] of members) {
      await pool.query('INSERT INTO communities.members (user_id,community_id,role,status) VALUES ($1,$2,$3,$4)', [user, id, role, status]);
    }
    if (config === 'source') {
      await pool.query(`INSERT INTO communities.community_configs
        (community_id, member_cap, visibility_mode, outsider_response_allowed, enabled_request_types, karma_split_helper,
         karma_split_requestor, base_karma_pool_per_request, karma_decay_half_life_days, trust_depth_weight,
         trust_breadth_weight, trust_decay_half_life_days, trust_path_max_hops, min_interactions_for_trust,
         request_approval_required, new_member_karma_lockout_days, join_approval_required, joining_counts_as_interaction,
         feed_weight_urgency, provider_services_enabled)
        VALUES ($1,77,$2,true,$3,70,30,120,45,0.7,0.3,60,2,4,true,9,true,true,0.9,true)`,
        [id, visibility, JSON.stringify(TYPES.source)]);
    } else if (config === 'target') {
      await pool.query(`INSERT INTO communities.community_configs
        (community_id, member_cap, visibility_mode, enabled_request_types, join_approval_required, feed_weight_urgency,
         provider_services_enabled)
        VALUES ($1,33,'members_only',$2,false,0.1,false)`, [id, JSON.stringify(TYPES.target)]);
    }
    return id;
  }
  const ownTarget = (over: Options = {}) =>
    community({ creator: founder, members: [[founder, 'admin', 'active']], config: 'target', ...over });

  beforeAll(async () => {
    const db = (await pool.query('SELECT current_database() AS db')).rows[0].db;
    expect(db).toMatch(/test/); // never a real database
    for (const id of [founder, other]) {
      await pool.query('INSERT INTO auth.users (id,name,email,password_hash) VALUES ($1,$2,$3,$4)',
        [id, `S162 ${id.slice(0, 6)}`, `${id}@s162.test.invalid`, 'fixture-only']);
    }
  });
  afterAll(async () => {
    await pool.query('DELETE FROM communities.communities WHERE id = ANY($1)', [communities]);
    await pool.query('DELETE FROM auth.users WHERE id = ANY($1)', [[founder, other]]);
    await pool.end();
  });

  const COPIED = {
    karma_split_helper: 70, karma_split_requestor: 30, karma_decay_half_life_days: 45, trust_depth_weight: 0.7,
    trust_breadth_weight: 0.3, trust_decay_half_life_days: 60, min_interactions_for_trust: 4,
  };
  /** The target's own join rule and cap, and the column defaults of the settings that nothing applies (Sprint 163). */
  const KEPT = {
    join_approval_required: false, member_cap: 33, outsider_response_allowed: false, base_karma_pool_per_request: 100,
    trust_path_max_hops: 3, request_approval_required: false, new_member_karma_lockout_days: 0,
  };
  const numbers = (row: any) => ({
    ...row, trust_depth_weight: Number(row.trust_depth_weight), trust_breadth_weight: Number(row.trust_breadth_weight),
    feed_weight_urgency: Number(row.feed_weight_urgency),
  });

  it('copies a public community the founder does not belong to, visibility included, and not who can join', async () => {
    const [target, source] = [await ownTarget(), await community({ visibility: 'public' })];
    const sourceBefore = await configOf(source);
    const res = await copy(target, source);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ community_id: target, copied_from: source });
    expect(numbers(await configOf(target))).toMatchObject({ ...COPIED, ...KEPT, visibility_mode: 'public' });
    expect(numbers(res.body.data.config)).toMatchObject({ ...COPIED, ...KEPT, visibility_mode: 'public' });
    expect((await pool.query('SELECT access_type, max_members FROM communities.communities WHERE id=$1', [target])).rows[0])
      .toEqual({ access_type: 'public', max_members: 33 });
    expect(await configOf(source)).toEqual(sourceBefore);
  });

  it('leaves request types alone by default, and replaces them when asked', async () => {
    const [target, source] = [await ownTarget(), await community()];
    expect((await copy(target, source)).status).toBe(200);
    expect((await configOf(target)).enabled_request_types).toEqual(TYPES.target);
    expect((await copy(target, source, { body: { include_request_types: true } })).status).toBe(200);
    const row = numbers(await configOf(target));
    expect(row.enabled_request_types).toEqual(TYPES.source);
    expect(row).toMatchObject(COPIED);
  });

  it('never copies feed weights or provider settings', async () => {
    const [target, source] = [await ownTarget(), await community()];
    expect((await copy(target, source, { body: { include_request_types: true } })).status).toBe(200);
    expect(numbers(await configOf(target))).toMatchObject({ feed_weight_urgency: 0.1, provider_services_enabled: false });
  });

  it.each(['members_only', 'hybrid'])('copies a %s community for its active member', async (visibility) => {
    const [target, source] = [await ownTarget(), await community({ visibility, members: [[founder, 'member', 'active']] })];
    expect((await copy(target, source)).status).toBe(200);
    expect(numbers(await configOf(target))).toMatchObject({ ...COPIED, visibility_mode: visibility });
  });

  const refusals: Array<[string, number, () => Promise<{ target: string; source: string; as?: string | null }>]> = [
    ['a members_only community, for an outsider', 403, async () => ({ target: await ownTarget(), source: await community({ visibility: 'members_only' }) })],
    ['a hybrid community, for an outsider', 403, async () => ({ target: await ownTarget(), source: await community({ visibility: 'hybrid' }) })],
    ['a hybrid community, for a pending applicant', 403, async () => ({
      target: await ownTarget(), source: await community({ visibility: 'hybrid', members: [[founder, 'member', 'pending']] }),
    })],
    ['a members_only community, for someone who left it', 403, async () => ({
      target: await ownTarget(), source: await community({ visibility: 'members_only', members: [[founder, 'admin', 'left']] }),
    })],
    ['into a community whose founder has left', 403, async () => ({
      target: await ownTarget({ members: [[founder, 'admin', 'left']] }), source: await community(),
    })],
    ['into a community whose founder has no member row', 403, async () => ({ target: await ownTarget({ members: [] }), source: await community() })],
    ['into a community the caller administers but did not found', 403, async () => ({
      target: await ownTarget({ creator: other }), source: await community(),
    })],
    ["into someone else's community", 403, async () => ({ target: await ownTarget(), source: await community(), as: other })],
    ['without signing in', 401, async () => ({ target: await ownTarget(), source: await community(), as: null })],
    ['from a community with no configuration', 404, async () => ({ target: await ownTarget(), source: await community({ config: null }) })],
    ['from a community that does not exist', 404, async () => ({ target: await ownTarget(), source: randomUUID() })],
  ];
  it.each(refusals)('refuses to copy %s (%i) and writes nothing', async (_what, status, arrange) => {
    const { target, source, as } = await arrange();
    const before = await configOf(target);
    const res = await copy(target, source, { as, body: { include_request_types: true } });
    expect(res.status).toBe(status);
    expect(res.body.success).toBe(false);
    expect(res.body.data).toBeUndefined();
    expect(await configOf(target)).toEqual(before);
  });

  it('answers 404 for a target with no configuration, without claiming success or creating one', async () => {
    const [target, source] = [await ownTarget({ config: null }), await community()];
    for (const body of [{}, { include_request_types: true }]) {
      const res = await copy(target, source, { body });
      expect(res.status).toBe(404);
      expect(res.body).toMatchObject({ success: false, message: 'Community configuration not found' });
      expect(await configOf(target)).toBeUndefined();
    }
  });
});
