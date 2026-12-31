/**
 * Sprint 163 (BUG-154): a trust evolution cycle starts from the settings as they are when it holds the row, and its log
 * says what it wrote. Before, it read the settings, worked for a while and wrote back over whatever a founder had saved
 * in between, and its log named the old values.
 */
import { randomUUID } from 'node:crypto';
import express from 'express';
import jwt from 'jsonwebtoken';
import type { PoolClient } from 'pg';
import request from 'supertest';
import { createPool } from '../fixtures';
import { crossing } from './crossingWrite';
import { applyCommunityEvolution } from '../../services/reputation-service/src/services/communityEvolutionService';
import servicePool from '../../services/reputation-service/src/database/db';
import configRouter from '../../services/community-service/src/routes/config';
import communityPool from '../../services/community-service/src/database/db';
import { optionalAuthMiddleware } from '../../packages/shared/middleware/auth';

jest.mock('../../services/community-service/src/events/publisher', () => ({ publishEvent: jest.fn(), initEventPublisher: jest.fn() }));

const app = express();
app.use(express.json());
app.use('/communities', optionalAuthMiddleware, configRouter);

describe('Sprint 163: a nudge that crosses a save', () => {
  const pool = createPool();
  const community = randomUUID();
  const members = [randomUUID(), randomUUID(), randomUUID()];
  const settings = async () => (await pool.query(
    `SELECT cross_community_prior::float8 AS prior, karma_split_helper AS helper, trust_path_max_hops AS hops
     FROM communities.community_configs WHERE community_id=$1`, [community])).rows[0];
  const log = async () => (await pool.query(
    `SELECT parameter, old_value::float8 AS was, new_value::float8 AS now FROM reputation.community_evolution_log
     WHERE community_id=$1 AND applied_at > now() - interval '1 day' ORDER BY parameter`, [community])).rows;
  const addCycle = (client: Pick<PoolClient, 'query'>, daysAgo: number, parameter = 'cross_community_prior') => client.query(
    `INSERT INTO reputation.community_evolution_log
       (community_id,parameter,old_value,new_value,aggregate_delta,contributing_member_count,applied_at)
     VALUES ($1,$2,2,3,0.2,3,now() - make_interval(days => $3))`, [community, parameter, daysAgo]);

  beforeAll(async () => {
    expect((await pool.query('SELECT current_database() AS db')).rows[0].db).toMatch(/test/); // never a real database
    for (const id of members) {
      await pool.query('INSERT INTO auth.users (id,name,email,password_hash) VALUES ($1,$2,$3,$4)', [id, 'S163', `${id}@s163e.test.invalid`, 'fixture-only']);
    }
    await pool.query('INSERT INTO communities.communities (id,name,creator_id) VALUES ($1,$2,$3)', [community, `S163 evolution ${community}`, members[0]]);
    for (const id of members) {
      await pool.query(`INSERT INTO communities.members (user_id,community_id,role,status) VALUES ($1,$2,'member','active')`, [id, community]);
      // Each member has moved 0.2 from where they began, so a cycle nudges the community by 0.2 x 0.30 = 0.06.
      await pool.query(`INSERT INTO reputation.user_trust_evolution_log (user_id,community_id,parameter,old_value,new_value,trigger_signal)
        VALUES ($1,$2,'cross_community_prior',0.5,0.7,'test')`, [id, community]);
      await pool.query(`INSERT INTO reputation.user_trust_configs (user_id,community_id,cross_community_prior,evolution_enabled) VALUES ($1,$2,0.7,TRUE)`, [id, community]);
    }
  });
  beforeEach(async () => {
    await pool.query('DELETE FROM reputation.community_evolution_log WHERE community_id=$1', [community]);
    await pool.query('DELETE FROM communities.community_configs WHERE community_id=$1', [community]);
    await pool.query(`INSERT INTO communities.community_configs
      (community_id,cross_community_prior,karma_split_helper,trust_path_max_hops,community_evolution_enabled) VALUES ($1,0.30,60,3,TRUE)`, [community]);
  });
  afterAll(async () => {
    await pool.query('DELETE FROM reputation.community_evolution_log WHERE community_id=$1', [community]);
    await pool.query('DELETE FROM reputation.user_trust_evolution_log WHERE community_id=$1', [community]);
    await pool.query('DELETE FROM reputation.user_trust_configs WHERE community_id=$1', [community]);
    await pool.query('DELETE FROM communities.communities WHERE id=$1', [community]);
    await pool.query('DELETE FROM auth.users WHERE id = ANY($1)', [members]);
    await servicePool.end();
    await communityPool.end();
    await pool.end();
  });

  it('nudges the two settings and logs both, on its own', async () => {
    await applyCommunityEvolution(community);
    expect(await settings()).toEqual({ prior: 0.36, helper: 61, hops: 3 });
    expect(await log()).toEqual([
      { parameter: 'cross_community_prior', was: 0.3, now: 0.36 }, { parameter: 'karma_split_helper', was: 60, now: 61 },
    ]);
  });

  it('starts from what a founder saved while it waited, and logs that', async () => {
    await crossing(pool, (founder) => founder.query(
      'UPDATE communities.community_configs SET cross_community_prior=0.80, karma_split_helper=20 WHERE community_id=$1', [community]),
    () => applyCommunityEvolution(community));
    expect(await settings()).toEqual({ prior: 0.86, helper: 21, hops: 3 });
    expect(await log()).toEqual([
      { parameter: 'cross_community_prior', was: 0.8, now: 0.86 }, { parameter: 'karma_split_helper', was: 20, now: 21 },
    ]);
  });

  // The founder's save holds the community and then its configuration. A nudge holds the configuration and then writes its
  // log, whose foreign key looks at the community. Both run as they are in the services (PR A with PR C).
  describe('with the founder’s real save', () => {
    const save = async (body: object) => {
      const token = jwt.sign({ userId: members[0], email: 's163@test.invalid', communities: [] }, process.env.JWT_SECRET!);
      return request(app).put(`/communities/${community}/config`).set('Authorization', `Bearer ${token}`).send(body);
    };
    const waiting = async (sql: string) => {
      for (const until = Date.now() + 5000; Date.now() < until;) {
        const { rows } = await pool.query(
          `SELECT 1 FROM pg_stat_activity WHERE cardinality(pg_blocking_pids(pid)) > 0 AND query LIKE $1`, [sql]);
        if (rows.length) return;
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
      throw new Error(`Nothing came to wait at ${sql}`);
    };
    const rule = async () => (await pool.query('SELECT access_type, max_members FROM communities.communities WHERE id=$1', [community])).rows[0];
    const body = { join_approval_required: true, member_cap: 25, karma_split_helper: 20, karma_split_requestor: 80 };
    beforeEach(() => pool.query(`UPDATE communities.communities SET access_type='public', max_members=150 WHERE id=$1`, [community]));

    it('a nudge under way writes its log while the save waits for it, and the save lands on top', async () => {
      let saved: Promise<request.Response> | undefined;
      // Nobody can add to the log, so the nudge stops there with the configuration in its hands.
      const nudged = crossing(pool, (gate) => gate.query('LOCK TABLE reputation.community_evolution_log IN SHARE MODE'),
        () => applyCommunityEvolution(community), {
          meanwhile: async () => {
            await waiting('INSERT INTO reputation.community_evolution_log%');
            saved = save(body);
            await waiting('%communities.community_configs%');
          },
        });
      await nudged;
      expect((await saved!).status).toBe(200);
      expect(await log()).toEqual([
        { parameter: 'cross_community_prior', was: 0.3, now: 0.36 }, { parameter: 'karma_split_helper', was: 60, now: 61 },
      ]);
      expect(await settings()).toEqual({ prior: 0.36, helper: 20, hops: 3 });
      expect(await rule()).toEqual({ access_type: 'private', max_members: 25 });
    });

    it('a save under way holds off the nudge, which starts from what it stored', async () => {
      let nudged: Promise<void> | undefined;
      const saved = await crossing(pool, (gate) => gate.query('SELECT 1 FROM communities.community_configs WHERE community_id=$1 FOR UPDATE', [community]),
        () => save(body), {
          meanwhile: async () => {
            nudged = applyCommunityEvolution(community);
            await waiting('SELECT community_evolution_enabled%FOR UPDATE');
          },
        });
      await nudged;
      expect(saved.status).toBe(200);
      expect(await log()).toEqual([
        { parameter: 'cross_community_prior', was: 0.3, now: 0.36 }, { parameter: 'karma_split_helper', was: 20, now: 21 },
      ]);
      expect(await settings()).toEqual({ prior: 0.36, helper: 21, hops: 3 });
      expect(await rule()).toEqual({ access_type: 'private', max_members: 25 });
    });
  });

  it('does nothing when the founder switched it off while it waited', async () => {
    await crossing(pool, (founder) => founder.query(
      'UPDATE communities.community_configs SET community_evolution_enabled=FALSE WHERE community_id=$1', [community]),
    () => applyCommunityEvolution(community));
    expect(await settings()).toEqual({ prior: 0.3, helper: 60, hops: 3 });
    expect(await log()).toEqual([]);
  });

  it('nudges once when two cycles cross', async () => {
    await crossing(pool, async (first) => {
      await first.query('UPDATE communities.community_configs SET cross_community_prior=0.36 WHERE community_id=$1', [community]);
      await addCycle(first, 0);
    }, () => applyCommunityEvolution(community));
    expect(await settings()).toEqual({ prior: 0.36, helper: 60, hops: 3 });
    expect(await log()).toHaveLength(1);
  });

  it('never moves the path limit again, and keeps its history', async () => {
    for (const daysAgo of [130, 100, 70]) await addCycle(pool as any, daysAgo);
    await addCycle(pool as any, 70, 'trust_path_max_hops');
    await applyCommunityEvolution(community);
    expect((await settings()).hops).toBe(3);
    expect((await log()).map((row) => row.parameter)).toEqual(['cross_community_prior', 'karma_split_helper']);
    const { getCommunityEvolutionHistory } = await import('../../services/reputation-service/src/database/communityEvolutionDb');
    expect((await getCommunityEvolutionHistory(community)).filter((row) => row.parameter === 'trust_path_max_hops')).toHaveLength(1);
  });
});
