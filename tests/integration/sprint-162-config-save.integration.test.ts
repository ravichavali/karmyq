/**
 * Sprint 162 (Codex round 2, finding 5): saving a community's configuration changes the fields it was sent and no
 * others, against the running community service and real SQL.
 *
 * The save reads the whole row, validates it together with the change and writes every column back. The read was
 * outside the write's transaction, so whatever another writer saved in between was put back to its old value, although
 * the page sends only what was edited. Every writer of this row is crossed with it here.
 */
import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import type { PoolClient } from 'pg';
import request from 'supertest';
import { createPool, ServiceUrls } from '../fixtures';
import { crossing } from './crossingWrite';

describe('Sprint 162: a configuration save keeps what others saved meanwhile', () => {
  const pool = createPool();
  const founder = randomUUID(), community = randomUUID(), bare = randomUUID();
  const token = jwt.sign({ userId: founder, email: `${founder}@s162.test.invalid` }, process.env.JWT_SECRET || 'test_jwt_secret_change_me');
  const save = (body: object, id = community) => request(ServiceUrls.COMMUNITY).put(`/communities/${id}/config`)
    .set('Authorization', `Bearer ${token}`).send(body);
  const row = async () => (await pool.query('SELECT * FROM communities.community_configs WHERE community_id=$1', [community])).rows[0];

  beforeAll(async () => {
    expect((await pool.query('SELECT current_database() AS db')).rows[0].db).toMatch(/test/); // never a real database
    await pool.query('INSERT INTO auth.users (id,name,email,password_hash) VALUES ($1,$2,$3,$4)',
      [founder, 'S162 founder', `${founder}@s162.test.invalid`, 'fixture-only']);
    for (const id of [community, bare]) {
      await pool.query('INSERT INTO communities.communities (id,name,creator_id) VALUES ($1,$2,$3)', [id, `S162 save ${id}`, founder]);
      await pool.query(`INSERT INTO communities.members (user_id,community_id,role,status) VALUES ($1,$2,'admin','active')`, [founder, id]);
    }
  });
  beforeEach(async () => {
    await pool.query('DELETE FROM communities.community_configs WHERE community_id=$1', [community]);
    await pool.query(`INSERT INTO communities.community_configs
      (community_id, member_cap, karma_decay_half_life_days, trust_decay_half_life_days, provider_services_enabled, community_evolution_enabled)
      VALUES ($1, 50, 180, 30, false, false)`, [community]);
  });
  afterAll(async () => {
    await pool.query('DELETE FROM communities.communities WHERE id = ANY($1)', [[community, bare]]);
    await pool.query('DELETE FROM auth.users WHERE id=$1', [founder]);
    await pool.end();
  });

  const set = (assignments: string) => (writer: PoolClient) => writer.query(
    `UPDATE communities.community_configs SET ${assignments} WHERE community_id=$1`, [community]);
  it.each([
    ['another configuration save', set('trust_path_max_hops = 5'), { trust_path_max_hops: 5 }],
    ['a provider save', set('provider_services_enabled = true, provider_min_personal_trust_score = 12'),
      { provider_services_enabled: true, provider_min_personal_trust_score: 12 }],
    ['a decay save', set('karma_decay_half_life_days = 0, trust_decay_half_life_days = 90'),
      { karma_decay_half_life_days: 0, trust_decay_half_life_days: 90 }],
    // A copy leaves the join rule and cap alone (Sprint 163).
    ['a copy from another community', set(`visibility_mode = 'hybrid', karma_split_helper = 80`),
      { visibility_mode: 'hybrid', karma_split_helper: 80 }],
    ['the trust evolution switch', set('community_evolution_enabled = true'), { community_evolution_enabled: true }],
  ])('keeps %s that it crossed', async (_what, other, kept) => {
    const res = await crossing(pool, other, () => save({ member_cap: 77 }));
    expect(res.status).toBe(200);
    expect(await row()).toMatchObject({ member_cap: 77, ...kept });
    expect(res.body.data.config).toMatchObject({ member_cap: 77, ...kept });
  });

  it('keeps both of two saves of different fields sent together', async () => {
    const answers = await Promise.all([
      save({ member_cap: 61 }), save({ provider_services_enabled: true }), save({ karma_decay_half_life_days: 45 }),
    ]);
    expect(answers.map((res) => res.status)).toEqual([200, 200, 200]);
    expect(await row()).toMatchObject({ member_cap: 61, provider_services_enabled: true, karma_decay_half_life_days: 45 });
  });

  it('refuses an invalid change, and one that a community without a configuration has no place for, and holds nothing afterwards', async () => {
    const before = await row();
    expect((await save({ member_cap: -1 })).status).toBe(400);
    expect(await row()).toEqual(before);
    // The cap alone belongs to the community itself (Sprint 163), so it is what the other setting brings down with it.
    expect((await save({ member_cap: 77, karma_split_helper: 70 }, bare)).status).toBe(404);
    expect((await pool.query('SELECT max_members FROM communities.communities WHERE id=$1', [bare])).rows[0].max_members).toBe(150);
    expect((await pool.query('SELECT 1 FROM communities.community_configs WHERE community_id=$1', [bare])).rows).toEqual([]);
    expect((await save({ member_cap: 78 })).status).toBe(200);
  });
});
