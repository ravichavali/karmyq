/**
 * Sprint 163 PR A: the migration that makes a community's stored copies of its join rule and cap true, run on rows as
 * they were before it, and the join rule and cap that a split child or a merged community starts with (BUG-152).
 *
 * The migration runs inside a transaction that is rolled back, as the deploy wraps it. Its autocommit replay is CI's
 * schema step.
 */
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { PoolClient } from 'pg';
import { createPool } from '../fixtures';
import { executeSplit } from '../../services/community-service/src/services/fissionService';
import { crossing } from './crossingWrite';
import { executeFusion } from '../../services/community-service/src/services/fusionService';

const migrations = path.resolve(__dirname, '../../infrastructure/postgres/migrations');
const sql = (name: string) => readFileSync(path.join(migrations, name), 'utf8');
const WITHDRAWN = ['outsider_response_allowed', 'base_karma_pool_per_request', 'trust_path_max_hops',
  'request_approval_required', 'new_member_karma_lockout_days', 'joining_counts_as_interaction'];

const pool = createPool();
const founder = randomUUID(), other = randomUUID();
const people = `INSERT INTO auth.users (id,name,email,password_hash) SELECT id, 'S163 person', id || '@s163.invalid', 'fixture-only' FROM unnest($1::uuid[]) id`;

beforeAll(async () => {
  expect((await pool.query('SELECT current_database() AS db')).rows[0].db).toMatch(/test/); // never a real database
});
afterAll(async () => { await pool.end(); });

describe('20261230-community-admission-truth.sql on older rows', () => {
  let client: PoolClient;
  beforeEach(async () => {
    client = await pool.connect();
    await client.query('BEGIN');
    await client.query(people, [[founder]]);
  });
  afterEach(async () => {
    await client.query('ROLLBACK');
    client.release();
  });
  const migrate = () => client.query(sql('20261230-community-admission-truth.sql'));

  it('makes every copy say what the community enforces, changes no community, and creates no configuration', async () => {
    const add = async (access: string | null, max: number | null, copy?: [boolean, number]) => {
      const id = randomUUID();
      await client.query('INSERT INTO communities.communities (id,name,creator_id,access_type,max_members) VALUES ($1,$2,$3,$4,$5)', [id, `S163 ${id}`, founder, access, max]);
      if (copy) {
        await client.query(`INSERT INTO communities.community_configs (community_id, join_approval_required, member_cap, karma_split_helper, trust_path_max_hops)
          VALUES ($1,$2,$3,71,5)`, [id, ...copy]);
      }
      return id;
    };
    const ids = [
      await add('public', 150, [true, 50]), await add('private', 5, [false, 50]), await add('public', 400, [true, 150]),
      await add(null, null, [false, 10]), await add('private', 20),
    ];
    const communities = async () => (await client.query('SELECT * FROM communities.communities WHERE id = ANY($1) ORDER BY id', [ids])).rows;
    const before = await communities();
    // Twice: a second run finds nothing left to do.
    for (let run = 0; run < 2; run++) {
      await migrate();
      const copies = new Map((await client.query('SELECT * FROM communities.community_configs WHERE community_id = ANY($1)', [ids])).rows.map((row) => [row.community_id, row]));
      expect(ids.map((id) => copies.get(id) && [copies.get(id).join_approval_required, copies.get(id).member_cap])).toEqual([
        [false, 150], [true, 5], [false, 400], [true, null], undefined,
      ]);
      for (const row of copies.values()) expect(row).toMatchObject({ karma_split_helper: 71, trust_path_max_hops: 5 });
      expect(await communities()).toEqual(before);
    }
  });

  it('takes the withdrawn settings out of templates and answers, stops asking what set only those, and keeps an admin’s wording', async () => {
    await client.query('DELETE FROM communities.trust_questions');
    await client.query(sql('20260404-trust-questions.sql').replace(/^(BEGIN|COMMIT);$/gm, ''));
    await client.query(`UPDATE communities.trust_question_choices SET description = 'Our own words' WHERE value = 'cautious'`);
    // Questions an admin added: what each answer sets decides whether it is still asked.
    const added: Array<[slug: string, asked: boolean, answers: object[]]> = [
      ['s163_feed', true, [{ feed_weight_urgency: 0.9 }, { feed_weight_recency: 0.5 }]],
      ['s163_providers', true, [{ provider_services_enabled: true, trust_path_max_hops: 2 }, { request_approval_required: true }]],
      ['s163_says_nothing', true, [{}, {}]],
      ['s163_withdrawn', false, [{ trust_path_max_hops: 2 }, {}]],
    ];
    for (const [slug, , answers] of added) {
      const { rows: [question] } = await client.query(`INSERT INTO communities.trust_questions (slug, question_text, display_order) VALUES ($1,'S163?',90) RETURNING id`, [slug]);
      for (const [i, delta] of answers.entries()) {
        await client.query(`INSERT INTO communities.trust_question_choices (question_id, value, label, config_delta, display_order) VALUES ($1,$2,'S163',$3,$4)`,
          [question.id, `${slug}_${i}`, JSON.stringify(delta), i]);
      }
    }
    const config = Object.fromEntries([...WITHDRAWN.map((field) => [field, 1]), ['karma_split_helper', 64]]);
    await client.query(`INSERT INTO communities.config_templates (name, description, config_json) VALUES ('S163 older', 'fixture', $1)`, [JSON.stringify(config)]);
    await migrate();

    const { rows: templates } = await client.query('SELECT name, config_json FROM communities.config_templates');
    const { rows: all } = await client.query(`SELECT q.slug, q.active, c.value, c.description, c.config_delta
      FROM communities.trust_questions q JOIN communities.trust_question_choices c ON c.question_id = q.id`);
    for (const stored of [...templates.map((t) => t.config_json), ...all.map((a) => a.config_delta)]) {
      expect(WITHDRAWN.filter((field) => field in stored)).toEqual([]);
    }
    expect(templates.find((t) => t.name === 'S163 older')!.config_json).toEqual({ karma_split_helper: 64 });
    for (const [slug, asked] of added) expect([slug, all.find((a) => a.slug === slug)!.active]).toEqual([slug, asked]);
    const answers = all.filter((a) => !a.slug.startsWith('s163_'));
    const active = answers.filter((a) => a.active);
    expect(new Set(active.map((a) => a.slug)).size).toBe(5);
    expect(answers.filter((a) => !a.active).map((a) => a.slug)).toEqual(['request_curation', 'request_curation']);
    for (const slug of new Set(active.map((a) => a.slug))) {
      expect(active.some((a) => a.slug === slug && Object.keys(a.config_delta).length > 0)).toBe(true);
    }
    const said = (value: string) => answers.find((a) => a.value === value)!.description;
    expect(said('cautious')).toBe('Our own words');
    expect(said('just_us')).toMatch(/needs approval/);
    expect(JSON.stringify(answers)).not.toMatch(/invite-only|gated|waiting period/i);
  });
});

describe('a split and a merge carry the join rule and cap', () => {
  const made: string[] = [];
  const community = async (access: string, max: number) => {
    const id = randomUUID();
    made.push(id);
    await pool.query('INSERT INTO communities.communities (id,name,creator_id,access_type,max_members) VALUES ($1,$2,$3,$4,$5)', [id, `S163 ${id}`, founder, access, max]);
    // A copy that disagrees, as before the migration: what the new communities get must come from the community.
    await pool.query('INSERT INTO communities.community_configs (community_id, join_approval_required, member_cap) VALUES ($1,$2,50)', [id, access === 'public']);
    for (const [who, role] of [[founder, 'admin'], [other, 'member']]) {
      await pool.query(`INSERT INTO communities.members (community_id,user_id,role,status) VALUES ($1,$2,$3,'active')`, [id, who, role]);
    }
    return id;
  };
  const stored = async (id: string) => (await pool.query(`SELECT c.access_type, c.max_members, c.current_members, cc.join_approval_required, cc.member_cap
    FROM communities.communities c JOIN communities.community_configs cc ON cc.community_id = c.id WHERE c.id=$1`, [id])).rows[0];

  beforeAll(async () => { await pool.query(people, [[founder, other]]); });
  afterAll(async () => {
    await pool.query('DELETE FROM communities.split_proposals WHERE community_id = ANY($1)', [made]);
    await pool.query('DELETE FROM communities.fusion_proposals WHERE community_a_id = ANY($1)', [made]);
    await pool.query('DELETE FROM communities.communities WHERE id = ANY($1)', [made]);
    await pool.query('DELETE FROM auth.users WHERE id = ANY($1)', [[founder, other]]);
  });

  const rule = (id: string, access: string, max: number) => (client: Pick<PoolClient, 'query'>) =>
    client.query('UPDATE communities.communities SET access_type=$2, max_members=$3 WHERE id=$1', [id, access, max]);
  const approvedSplit = async (parent: string): Promise<string> => {
    const { rows: [proposal] } = await pool.query(`INSERT INTO communities.split_proposals
      (community_id, proposed_by, split_type, group_a_name, group_b_name, status) VALUES ($1,$2,'admin_initiated',$3,$4,'approved') RETURNING id`,
    [parent, founder, `A ${parent}`, `B ${parent}`]);
    await pool.query(`INSERT INTO communities.split_member_assignments (proposal_id,user_id,assigned_to) VALUES ($1,$2,'group_a'),($1,$3,'group_b')`, [proposal.id, founder, other]);
    return proposal.id;
  };
  const approvedFusion = async (a: string, b: string): Promise<string> => (await pool.query(`INSERT INTO communities.fusion_proposals
    (community_a_id,community_b_id,proposed_by,merged_community_name,status) VALUES ($1,$2,$3,$4,'approved') RETURNING id`, [a, b, founder, `Merged ${a}`])).rows[0].id;

  // The founder's save is under way when the split starts, so the split waits for it and takes the rule that it leaves.
  it.each([['private', 1], ['public', 90]])('both halves of a community that becomes %s, for %i, as it splits take that rule', async (access, max) => {
    const parent = await community(access === 'private' ? 'public' : 'private', 150);
    const proposal = await approvedSplit(parent);
    const { childAId, childBId } = await crossing(pool, rule(parent, access, max), () => executeSplit(proposal, founder, pool));
    made.push(childAId, childBId);
    for (const child of [childAId, childBId]) {
      expect(await stored(child)).toEqual({
        access_type: access, max_members: max, current_members: 1, join_approval_required: access === 'private', member_cap: max,
      });
    }
  });

  // An admin who loses the role after the route's check, and before the split or merge holds the community.
  const leaves = (id: string) => (client: Pick<PoolClient, 'query'>) =>
    client.query(`UPDATE communities.members SET status='left' WHERE community_id=$1 AND user_id=$2`, [id, founder]);
  const demoted = (id: string) => async (client: Pick<PoolClient, 'query'>) => {
    await client.query('SELECT 1 FROM communities.communities WHERE id=$1 FOR NO KEY UPDATE', [id]);
    await client.query(`UPDATE communities.members SET role='member' WHERE community_id=$1 AND user_id=$2`, [id, founder]);
  };
  it.each([['leaves', leaves], ['is demoted', demoted]])('an admin who %s first splits and merges nothing', async (_, loses) => {
    const [parent, a, b] = [await community('public', 150), await community('public', 150), await community('public', 150)];
    const split = await approvedSplit(parent);
    await expect(crossing(pool, loses(parent), () => executeSplit(split, founder, pool))).rejects.toThrow('Admin only');
    const fusion = await approvedFusion(a, b);
    await pool.query(`UPDATE communities.members SET role='member' WHERE community_id=$1 AND user_id=$2`, [b, founder]);
    await expect(crossing(pool, loses(a), () => executeFusion(fusion, founder, pool))).rejects.toThrow('Admin of either community required');
    const { rows } = await pool.query(`SELECT (SELECT status FROM communities.split_proposals WHERE id=$1) AS split,
      (SELECT status FROM communities.fusion_proposals WHERE id=$2) AS fusion,
      (SELECT count(*)::int FROM communities.communities WHERE name = ANY($3)) AS made`, [split, fusion, [`A ${parent}`, `B ${parent}`, `Merged ${a}`]]);
    expect(rows[0]).toEqual({ split: 'approved', fusion: 'approved', made: 0 });
  });

  it('a merged community takes community A’s, and keeps everyone when that is over the cap', async () => {
    const [a, b] = [await community('public', 150), await community('public', 150)];
    const proposal = await approvedFusion(a, b);
    const { mergedId } = await crossing(pool, rule(a, 'private', 1), () => executeFusion(proposal, founder, pool));
    made.push(mergedId);
    expect(await stored(mergedId)).toEqual({ access_type: 'private', max_members: 1, current_members: 2, join_approval_required: true, member_cap: 1 });
  });
});
