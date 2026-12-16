import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import type { PoolClient } from 'pg';
import { createPool, ServiceUrls } from '../fixtures';
import { executeSplit } from '../../services/community-service/src/services/fissionService';
import { executeFusion } from '../../services/community-service/src/services/fusionService';

const postgres = path.resolve(__dirname, '../../infrastructure/postgres');
const sql = (name: string) => readFileSync(path.join(postgres, 'migrations', name), 'utf8');
const migrationName = '20261216-community-decay-settings.sql';
const legacyView = () => {
  const file = sql('20260526-interaction-halflife.sql');
  return file.slice(file.indexOf('CREATE OR REPLACE VIEW social_graph.trust_edges_live'));
};

describe('Sprint 155 migration on disposable integration PostgreSQL', () => {
  const pool = createPool();
  let client: PoolClient;

  beforeAll(async () => {
    client = await pool.connect();
  });
  afterAll(async () => {
    client?.release();
    await pool.end();
  });
  beforeEach(async () => { await client.query('BEGIN'); });
  afterEach(async () => { await client.query('ROLLBACK'); });

  const weight = async (id: string) => {
    const result = await client.query('SELECT current_weight FROM social_graph.trust_edges_live WHERE community_id = $1', [id]);
    expect(result.rows).toHaveLength(1);
    return Number(result.rows[0].current_weight);
  };
  const fixture = async () => {
    const pair = [randomUUID(), randomUUID()].sort();
    for (const id of pair) {
      await client.query('INSERT INTO auth.users(id, name, email, password_hash) VALUES ($1,$2,$3,$4)',
        [id, 'Sprint 155 fixture', `${id}@test.example`, 'not-a-login']);
    }
    return async (karma?: number | null, bond?: number | null, legacy?: number) => {
      const id = randomUUID();
      await client.query('INSERT INTO communities.communities(id, name, description, creator_id) VALUES ($1,$2,$3,$4)',
        [id, `Sprint 155 ${id}`, 'Fixture', pair[0]]);
      if (karma !== undefined) {
        await client.query(`INSERT INTO communities.community_configs
          (community_id, karma_decay_half_life_days, trust_decay_half_life_days) VALUES ($1,$2,$3)`, [id, karma, bond]);
      }
      if (legacy !== undefined) {
        await client.query('INSERT INTO social_graph.trust_decay_config(community_id,base_half_life_days) VALUES ($1,$2)', [id, legacy]);
      }
      await client.query(`INSERT INTO social_graph.trust_edges
        (user_id_a,user_id_b,community_id,raw_weight,stability,last_interaction_at)
        VALUES ($1,$2,$3,10,1,now() - interval '60 days')`, [...pair, id]);
      return id;
    };
  };

  it('uses exact per-community fade times and keeps the replay-safe view column order', async () => {
    const makeCommunity = await fixture();
    expect(await weight(await makeCommunity(180, 60))).toBeCloseTo(3.6788, 4);
    expect(await weight(await makeCommunity(180, 30))).toBeCloseTo(1.3534, 4);
    const { rows } = await client.query(`SELECT table_name, column_name FROM information_schema.columns
      WHERE table_schema = 'social_graph' AND table_name IN ('trust_edges','trust_edges_live')
      ORDER BY table_name, ordinal_position`);
    const columns = (table: string) => rows.filter(row => row.table_name === table).map(row => row.column_name);
    expect(columns('trust_edges').slice(-2)).toEqual(['stability', 'carried_weight']);
    expect(columns('trust_edges_live')).toEqual([...columns('trust_edges'), 'current_weight']);
  });

  it.each([{ global: 45, expected: 45 }, { global: 45.5, expected: 46 }, { global: 400, expected: 365 }])(
    'runs the guarded data steps with a legacy global value of $global, then preserves admin edits on replay',
    async ({ global, expected }) => {
      // The existing migration must be present; this assertion is the intentional red before Task 3.
      const migration = sql(migrationName);
      await client.query(`DROP VIEW social_graph.trust_edges_live;
        ALTER TABLE social_graph.trust_edges DROP COLUMN IF EXISTS carried_weight;
        ALTER TABLE communities.community_configs
          ALTER COLUMN karma_decay_half_life_days DROP NOT NULL,
          ALTER COLUMN trust_decay_half_life_days DROP NOT NULL,
          ALTER COLUMN karma_decay_half_life_days SET DEFAULT 0,
          ALTER COLUMN trust_decay_half_life_days SET DEFAULT 90`);
      await client.query(`ALTER TABLE social_graph.trust_decay_config
        DROP CONSTRAINT IF EXISTS trust_decay_config_global_fade_time_check`);
      const { rows: checks } = await client.query(`SELECT conname FROM pg_constraint
        WHERE conrelid = 'social_graph.trust_decay_config'::regclass AND contype = 'c'
          AND pg_get_constraintdef(oid) LIKE '%base_half_life_days%'`);
      expect(checks).toEqual([]);
      await client.query(legacyView());
      const oldEphemeral = sql('001_ephemeral_data_and_decay.sql');
      const oldFunction = oldEphemeral.match(/CREATE OR REPLACE FUNCTION reputation\.calculate_decayed_karma\([\s\S]*?\$\$ LANGUAGE plpgsql;/);
      // Recreate both historical signatures: the age overload has no live caller.
      if (!oldFunction) throw new Error('Legacy karma fixture function not found');
      await client.query(oldFunction[0]);
      await client.query(`CREATE OR REPLACE FUNCTION reputation.calculate_decayed_karma(integer,timestamptz,integer)
        RETURNS numeric LANGUAGE sql AS $$ SELECT $1::numeric $$`);
      await client.query(`UPDATE communities.config_templates SET config_json = config_json ||
        '{"karma_decay_half_life_days":0,"trust_decay_half_life_days":90}'::jsonb
        WHERE name IN ('Cohousing Default','Neighborhood Cautious','Experimental Reciprocal')`);
      await client.query(`UPDATE communities.trust_question_choices AS choice
        SET config_delta=choice.config_delta || jsonb_build_object('trust_decay_half_life_days',
          CASE choice.value WHEN 'forever' THEN 365 WHEN 'seasonal' THEN 180 ELSE 60 END)
        FROM communities.trust_questions AS question
        WHERE question.id=choice.question_id AND question.slug='generosity_memory'`);
      await client.query(`INSERT INTO social_graph.trust_decay_config(community_id,base_half_life_days)
        VALUES(NULL,$1) ON CONFLICT ((community_id IS NULL)) WHERE community_id IS NULL
        DO UPDATE SET base_half_life_days = EXCLUDED.base_half_life_days`, [global]);
      const makeCommunity = await fixture();
      const fallback = await makeCommunity(0, null);
      const representable = await makeCommunity(null, 90, 60);
      const fractional = await makeCommunity(90, 90, 45.5);
      const clamped = await makeCommunity(180, 90, 400);
      const legacyOnly = await makeCommunity(undefined, undefined, 60);
      const rowless = await makeCommunity();
      const before = await weight(representable);

      const notices: string[] = [];
      const recordNotice = (notice: { message?: string }) => { if (notice.message !== undefined) notices.push(notice.message); };
      client.on('notice', recordNotice);
      try { await client.query(migration); } finally { client.off('notice', recordNotice); }

      const config = async (id: string) => (await client.query('SELECT * FROM communities.community_configs WHERE community_id = $1', [id])).rows[0];
      expect(await config(fallback)).toMatchObject({ karma_decay_half_life_days: 180, trust_decay_half_life_days: expected });
      expect(await config(representable)).toMatchObject({ karma_decay_half_life_days: 180, trust_decay_half_life_days: 60 });
      expect(await config(fractional)).toMatchObject({ karma_decay_half_life_days: 90, trust_decay_half_life_days: 46 });
      expect(await config(clamped)).toMatchObject({ karma_decay_half_life_days: 180, trust_decay_half_life_days: 365 });
      expect(await config(legacyOnly)).toMatchObject({ trust_decay_half_life_days: 60, visibility_mode: 'members_only', community_evolution_enabled: false });
      expect(await config(rowless)).toBeUndefined();
      expect(await weight(representable)).toBe(before);
      expect(await weight(fractional)).toBeCloseTo(10 * Math.exp(-60 / 46), 9);
      expect(await weight(clamped)).toBeCloseTo(10 * Math.exp(-60 / 365), 9);
      expect(await weight(rowless)).toBeCloseTo(10 * Math.exp(-60 / expected), 9);
      expect(await weight(fallback)).toBeCloseTo(10 * Math.exp(-60 / expected), 9);
      expect(notices.join('\n')).toContain(fractional);
      expect(notices.join('\n')).toContain(clamped);
      if (global !== expected) expect(notices.some(message => message.includes(String(global)) && message.includes(String(expected)))).toBe(true);

      for (const statement of [
        'UPDATE communities.community_configs SET karma_decay_half_life_days = NULL WHERE community_id = $1',
        'UPDATE communities.community_configs SET trust_decay_half_life_days = NULL WHERE community_id = $1',
        'UPDATE social_graph.trust_decay_config SET base_half_life_days = 400 WHERE community_id IS NULL AND $1::uuid IS NOT NULL',
        'UPDATE social_graph.trust_decay_config SET base_half_life_days = 45.5 WHERE community_id IS NULL AND $1::uuid IS NOT NULL',
      ]) {
        await client.query('SAVEPOINT invalid_decay_value');
        await expect(client.query(statement, [fallback])).rejects.toMatchObject({ code: expect.stringMatching(/^23(?:502|514)$/) });
        await client.query('ROLLBACK TO SAVEPOINT invalid_decay_value');
        await client.query('RELEASE SAVEPOINT invalid_decay_value');
      }
      await client.query(`UPDATE communities.community_configs
        SET karma_decay_half_life_days=0, trust_decay_half_life_days=45 WHERE community_id=$1`, [fallback]);
      await client.query(migration);
      expect(await config(fallback)).toMatchObject({ karma_decay_half_life_days: 0, trust_decay_half_life_days: 45 });
      const { rows } = await client.query(`SELECT
        to_regprocedure('reputation.calculate_decayed_karma(uuid,uuid)') AS by_community,
        to_regprocedure('reputation.calculate_decayed_karma(integer,timestamp with time zone,integer)') AS by_age`);
      expect(rows).toEqual([{ by_community: null, by_age: null }]);
      const choices = await client.query(`SELECT choice.value, choice.config_delta->>'trust_decay_half_life_days' AS days
        FROM communities.trust_question_choices AS choice
        JOIN communities.trust_questions AS question ON question.id=choice.question_id
        WHERE question.slug='generosity_memory' ORDER BY choice.value`);
      expect(choices.rows).toEqual([
        { value: 'forever', days: '180' }, { value: 'present', days: '30' }, { value: 'seasonal', days: '60' },
      ]);
    },
  );
});

describe('Sprint 155 Settings against the integration stack', () => {
  const pool = createPool();
  const founder = randomUUID();
  const admin = randomUUID();
  const community = randomUUID();
  const olderChild = randomUUID();
  const ids: string[] = [community, olderChild];
  let originalGlobal: number | undefined;
  let globalChanged = false;
  const api = request(ServiceUrls.COMMUNITY);
  const authorization = (userId: string) => `Bearer ${jwt.sign(
    { userId, email: `${userId}@test.example`, communities: [] },
    process.env.JWT_SECRET || 'dev-secret-key',
  )}`;
  const settings = (id: string) => `/communities/${id}/settings`;
  const config = (id: string) => `/communities/${id}/config`;
  const addCommunity = async (creator: string) => {
    const id = randomUUID();
    ids.push(id);
    await pool.query('INSERT INTO communities.communities(id,name,description,creator_id) VALUES ($1,$2,$3,$4)',
      [id, `Sprint 155 ${id}`, 'Fixture', creator]);
    return id;
  };
  const addMember = (id: string, user: string) => pool.query(`INSERT INTO communities.members
    (community_id,user_id,role,status) VALUES ($1,$2,'admin','active')`, [id, user]);

  beforeAll(async () => {
    for (const user of [founder, admin]) {
      await pool.query('INSERT INTO auth.users(id,name,email,password_hash) VALUES ($1,$2,$3,$4)',
        [user, 'Sprint 155 admin', `${user}@test.example`, 'not-a-login']);
    }
    for (const id of ids) {
      await pool.query('INSERT INTO communities.communities(id,name,description,creator_id) VALUES ($1,$2,$3,$4)',
        [id, `Sprint 155 ${id}`, 'Fixture', founder]);
    }
    await pool.query(`INSERT INTO communities.members (community_id,user_id,role,status)
      VALUES ($1,$2,'admin','active'),($3,$4,'admin','active')`, [community, founder, olderChild, admin]);
    const { rows } = await pool.query('SELECT base_half_life_days FROM social_graph.trust_decay_config WHERE community_id IS NULL');
    originalGlobal = rows[0]?.base_half_life_days;
    await pool.query(`INSERT INTO social_graph.trust_decay_config (community_id,base_half_life_days)
      VALUES(NULL,45) ON CONFLICT ((community_id IS NULL)) WHERE community_id IS NULL
      DO UPDATE SET base_half_life_days=EXCLUDED.base_half_life_days`);
    globalChanged = true;
  });

  afterAll(async () => {
    try {
      if (globalChanged && originalGlobal === undefined) {
        await pool.query('DELETE FROM social_graph.trust_decay_config WHERE community_id IS NULL');
      } else if (globalChanged) {
        await pool.query('UPDATE social_graph.trust_decay_config SET base_half_life_days=$1 WHERE community_id IS NULL', [originalGlobal]);
      }
      await pool.query(`DELETE FROM communities.fusion_proposals
        WHERE community_a_id=ANY($1::uuid[]) OR community_b_id=ANY($1::uuid[])
          OR merged_community_id=ANY($1::uuid[])`, [ids]);
      await pool.query(`DELETE FROM communities.split_proposals
        WHERE community_id=ANY($1::uuid[]) OR child_community_a_id=ANY($1::uuid[])
          OR child_community_b_id=ANY($1::uuid[])`, [ids]);
      await pool.query('DELETE FROM reputation.karma_records WHERE community_id=ANY($1::uuid[])', [ids]);
      await pool.query('DELETE FROM requests.help_requests WHERE requester_id=ANY($1::uuid[])', [[founder, admin]]);
      await pool.query('DELETE FROM communities.communities WHERE id=ANY($1::uuid[])', [ids]);
      await pool.query('DELETE FROM auth.users WHERE id=ANY($1::uuid[])', [[founder, admin]]);
    } finally {
      await pool.end();
    }
  });

  it('creates a private row on first decay save, keeps the omitted global value, and is savable with []', async () => {
    const token = authorization(founder);
    const res = await api.patch(settings(community)).set('Authorization', token).send({ karma_decay_half_life_days: 0 });
    expect(res.status).toBe(200);
    const saved = await api.get(config(community)).set('Authorization', token);
    expect(saved.status).toBe(200);
    expect(saved.body.data.config).toMatchObject({
      karma_decay_half_life_days: 0,
      trust_decay_half_life_days: 45,
      visibility_mode: 'members_only',
      enabled_request_types: [],
    });
    const { rows } = await pool.query('SELECT community_evolution_enabled FROM communities.community_configs WHERE community_id=$1', [community]);
    expect(rows).toEqual([{ community_evolution_enabled: false }]);
    const publicList = await api.get('/communities/configs/public').set('Authorization', token);
    expect(publicList.status).toBe(200);
    expect(publicList.body.data.communities).not.toEqual(expect.arrayContaining([
      expect.objectContaining({ community_id: community }),
    ]));
    const edited = await api.put(config(community)).set('Authorization', token).send({ member_cap: 100 });
    expect(edited.status).toBe(200);
    const after = await api.get(config(community)).set('Authorization', token);
    expect(after.body.data.config).toMatchObject({ member_cap: 100, enabled_request_types: [], trust_decay_half_life_days: 45 });
    const generic = await request(ServiceUrls.REQUEST).post('/requests').set('Authorization', token).send({
      community_id: community,
      request_type: 'generic',
      title: 'Sprint 155 unrestricted request',
      description: 'An empty community allowlist imposes no restriction on a valid request type.',
      urgency: 'medium',
    });
    expect(generic.status).toBe(201);
    expect(generic.body.data.request_type).toBe('generic');
  });

  it('keeps an older split child’s founder and existing founder-only gate when its admin saves decay', async () => {
    const res = await api.patch(settings(olderChild)).set('Authorization', authorization(admin))
      .send({ trust_decay_half_life_days: 60 });
    expect(res.status).toBe(200);
    const { rows } = await pool.query(`SELECT c.creator_id,cc.trust_decay_half_life_days
      FROM communities.communities c JOIN communities.community_configs cc ON cc.community_id=c.id WHERE c.id=$1`, [olderChild]);
    expect(rows).toEqual([{ creator_id: founder, trust_decay_half_life_days: 60 }]);
    for (const user of [founder, admin]) {
      const attemptedEdit = await api.put(config(olderChild)).set('Authorization', authorization(user)).send({ member_cap: 100 });
      expect(attemptedEdit.status).toBe(403);
    }
  });

  it('stores effective values when custom creation omits both decay fields', async () => {
    const name = `Sprint 155 custom ${randomUUID()}`;
    try {
      const res = await api.post('/communities').set('Authorization', authorization(founder))
        .send({ name, config: { custom_config: { ...creationConfig } } });
      expect(res.status).toBe(201);
      const id = res.body.data.community.id;
      const saved = await api.get(config(id)).set('Authorization', authorization(founder));
      expect(saved.body.data.config).toMatchObject({ karma_decay_half_life_days: 180, trust_decay_half_life_days: 45 });
    } finally {
      await pool.query('DELETE FROM communities.communities WHERE name=$1 AND creator_id=$2', [name, founder]);
    }
  });

  it('reports the configured 30-day setting and its effect on a known karma record', async () => {
    const token = authorization(founder);
    const id = await addCommunity(founder);
    await addMember(id, founder);
    await pool.query(`INSERT INTO communities.community_configs
      (community_id,karma_decay_half_life_days,trust_decay_half_life_days) VALUES ($1,30,45)`, [id]);
    await pool.query(`INSERT INTO reputation.karma_records (user_id,community_id,points,reason,created_at)
      VALUES ($1,$2,100,'Provided help',now() - interval '30 days')`, [founder, id]);
    const res = await request(ServiceUrls.REPUTATION).get('/reputation/me/community-summary')
      .query({ community_id: id }).set('Authorization', token);
    expect(res.status).toBe(200);
    expect(res.body.data.karma).toMatchObject({ current: 50, half_life_days: 30 });
  });

  it('makes each new split founder a live admin who can save inherited settings', async () => {
    const parent = await addCommunity(founder);
    await addMember(parent, founder);
    await addMember(parent, admin);
    await pool.query(`INSERT INTO communities.community_configs
      (community_id, karma_decay_half_life_days, trust_decay_half_life_days) VALUES ($1,0,60)`, [parent]);
    const { rows: [proposal] } = await pool.query(`INSERT INTO communities.split_proposals
      (community_id, proposed_by, split_type, group_a_name, group_b_name, status)
      VALUES ($1,$2,'admin_initiated',$3,$4,'approved') RETURNING id`,
    [parent, founder, `A ${parent}`, `B ${parent}`]);
    await pool.query(`INSERT INTO communities.split_member_assignments (proposal_id,user_id,assigned_to)
      VALUES ($1,$2,'group_a'),($1,$3,'group_b')`, [proposal.id, founder, admin]);
    const split = await executeSplit(proposal.id, founder, pool);
    ids.push(split.childAId, split.childBId);
    for (const [child, creator] of [[split.childAId, founder], [split.childBId, admin]]) {
      const { rows } = await pool.query(`SELECT c.creator_id,m.role,m.status,cc.karma_decay_half_life_days,cc.trust_decay_half_life_days
        FROM communities.communities c JOIN communities.members m ON m.community_id=c.id AND m.user_id=c.creator_id
        JOIN communities.community_configs cc ON cc.community_id=c.id WHERE c.id=$1`, [child]);
      expect(rows).toEqual([{ creator_id: creator, role: 'admin', status: 'active', karma_decay_half_life_days: 0, trust_decay_half_life_days: 60 }]);
      expect((await api.put(config(child)).set('Authorization', authorization(creator)).send({ member_cap: 100 })).status).toBe(200);
    }
  });

  it('keeps one fused carried bond through a real interaction', async () => {
    const a = await addCommunity(founder);
    const b = await addCommunity(admin);
    for (const id of [a, b]) {
      await addMember(id, founder);
      await addMember(id, admin);
    }
    await pool.query(`INSERT INTO communities.community_configs
      (community_id,karma_decay_half_life_days,trust_decay_half_life_days) VALUES ($1,0,30)`, [a]);
    const [left, right] = [founder, admin].sort();
    await pool.query(`INSERT INTO social_graph.trust_edges (user_id_a,user_id_b,community_id,raw_weight,stability)
      VALUES ($1,$2,$3,10,1),($1,$2,$4,20,2)`, [left, right, a, b]);
    const { rows: [proposal] } = await pool.query(`INSERT INTO communities.fusion_proposals
      (community_a_id,community_b_id,proposed_by,merged_community_name,status)
      VALUES ($1,$2,$3,$4,'approved') RETURNING id`, [a, b, founder, `Merged ${a}`]);
    const { mergedId } = await executeFusion(proposal.id, founder, pool);
    ids.push(mergedId);
    const readEdges = async () => (await pool.query(`SELECT carried_weight,raw_weight,stability
      FROM social_graph.trust_edges WHERE community_id=$1`, [mergedId])).rows;
    expect(await readEdges()).toEqual([{ carried_weight: 21, raw_weight: 21, stability: 2 }]);
    const found = await api.get(config(mergedId)).set('Authorization', authorization(founder));
    expect(found.body.data.config).toMatchObject({ karma_decay_half_life_days: 0, trust_decay_half_life_days: 45 });
    const { upsertTrustEdge, getInteractionWeightsForCommunity } = await import('../../services/social-graph-service/src/database/trustEdgeDb');
    const { pool: edgePool } = await import('../../services/social-graph-service/src/config/database');
    try {
      const weights = await getInteractionWeightsForCommunity(mergedId);
      await upsertTrustEdge({ userA: left, userB: right, communityId: mergedId, interactionType: 'match_completed' });
      expect(await readEdges()).toEqual([expect.objectContaining({ carried_weight: 21, raw_weight: 21 + weights.match_completed })]);
    } finally {
      await edgePool.end();
    }
  });
});

const creationConfig = {
  member_cap: 150, visibility_mode: 'members_only', outsider_response_allowed: false,
  enabled_request_types: [{ name: 'generic', description: 'General requests', karma_multiplier: 1 }],
  karma_split_helper: 60, karma_split_requestor: 40, base_karma_pool_per_request: 100,
  trust_depth_weight: 0.6, trust_breadth_weight: 0.4, trust_path_max_hops: 3, min_interactions_for_trust: 1,
  request_approval_required: false, new_member_karma_lockout_days: 0, join_approval_required: true,
  joining_counts_as_interaction: true, feed_weight_skill_match: 0.25, feed_weight_trust_distance: 0.2,
  feed_weight_community_relevance: 0.15, feed_weight_urgency: 0.1,
};
