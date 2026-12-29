/**
 * Sprint 162 (Codex round 1, finding 6): members are moved between the groups only while a split is being discussed,
 * against the running community service and real SQL.
 *
 * Before, the assignment write never looked at the phase, so a move that crossed the opening of the vote changed the
 * groups under a vote that was already open. A proposal also could be taken back a phase by a second opening.
 */
import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createPool, ServiceUrls } from '../fixtures';

describe('Sprint 162: a split keeps its groups once the vote opens', () => {
  const pool = createPool();
  const admin = randomUUID(), member = randomUUID(), community = randomUUID();
  let split = '';
  const token = jwt.sign({ userId: admin, email: `${admin}@s162.test.invalid` }, process.env.JWT_SECRET || 'test_jwt_secret_change_me');
  const url = (step: string) => `/communities/${community}/splits/${split}/${step}`;
  const as = (call: request.Test) => call.set('Authorization', `Bearer ${token}`);
  const move = (to: string, users = [member]) => as(request(ServiceUrls.COMMUNITY).put(url('assignments')))
    .send(users.map((userId) => ({ userId, assignedTo: to })));
  const openVote = () => as(request(ServiceUrls.COMMUNITY).post(url('start-vote'))).send();
  const groupOf = async (id: string) => (await pool.query(
    'SELECT assigned_to FROM communities.split_member_assignments WHERE proposal_id=$1 AND user_id=$2', [split, id])).rows[0].assigned_to;
  const status = async () => (await pool.query('SELECT status FROM communities.split_proposals WHERE id=$1', [split])).rows[0].status;

  beforeAll(async () => {
    expect((await pool.query('SELECT current_database() AS db')).rows[0].db).toMatch(/test/); // never a real database
    for (const id of [admin, member]) {
      await pool.query('INSERT INTO auth.users (id,name,email,password_hash) VALUES ($1,$2,$3,$4)',
        [id, `S162 ${id.slice(0, 6)}`, `${id}@s162.test.invalid`, 'fixture-only']);
    }
    await pool.query('INSERT INTO communities.communities (id,name,creator_id) VALUES ($1,$2,$3)', [community, `S162 split ${community}`, admin]);
    for (const [id, role] of [[admin, 'admin'], [member, 'member']]) {
      await pool.query(`INSERT INTO communities.members (user_id,community_id,role,status) VALUES ($1,$2,$3,'active')`, [id, community, role]);
    }
  });
  beforeEach(async () => {
    split = (await pool.query(`INSERT INTO communities.split_proposals(community_id,proposed_by,split_type,group_a_name,group_b_name)
      VALUES($1,$2,'admin_initiated','North','South') RETURNING id`, [community, admin])).rows[0].id;
    for (const id of [admin, member]) {
      await pool.query(`INSERT INTO communities.split_member_assignments(proposal_id,user_id,assigned_to) VALUES($1,$2,'group_a')`, [split, id]);
    }
  });
  afterEach(async () => { await pool.query('DELETE FROM communities.split_proposals WHERE community_id=$1', [community]); });
  afterAll(async () => {
    await pool.query('DELETE FROM communities.communities WHERE id=$1', [community]);
    await pool.query('DELETE FROM auth.users WHERE id = ANY($1)', [[admin, member]]);
    await pool.end();
  });

  it('moves a member while the split is being discussed', async () => {
    const res = await move('group_b');
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(2);
    expect(await groupOf(member)).toBe('group_b');
  });

  it.each(['voting', 'approved', 'rejected', 'executed'])('refuses a move once the split is %s, and changes nothing', async (phase) => {
    await pool.query('UPDATE communities.split_proposals SET status=$2 WHERE id=$1', [split, phase]);
    const res = await move('group_b');
    expect(res.status).toBe(422);
    expect(res.body.message).toMatch(/before the vote opens/);
    expect(await groupOf(member)).toBe('group_a');
  });

  it('refuses a move that waited for the vote to open', async () => {
    const opening = await pool.connect();
    try {
      await opening.query('BEGIN');
      await opening.query(`UPDATE communities.split_proposals SET status='voting' WHERE id=$1`, [split]);
      const crossing = move('group_b').then((res) => res); // sent while the opening is not yet committed
      await waitUntilBlocked();
      await opening.query('COMMIT');
      expect((await crossing).status).toBe(422);
    } finally {
      opening.release();
    }
    expect(await groupOf(member)).toBe('group_a');
  });

  /** A statement in this database is waiting for a row lock: the request has reached its phase check. */
  async function waitUntilBlocked() {
    for (let i = 0; i < 100; i += 1) {
      const { rows } = await pool.query(`SELECT 1 FROM pg_stat_activity WHERE datname=current_database()
        AND wait_event_type='Lock' AND query LIKE '%split_proposals%'`);
      if (rows.length) return;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw new Error('The move never waited for the opening of the vote');
  }

  it('makes every move in a request or none of them', async () => {
    const res = await as(request(ServiceUrls.COMMUNITY).put(url('assignments')))
      .send([{ userId: member, assignedTo: 'group_b' }, { userId: admin, assignedTo: 'nowhere' }]);
    expect(res.status).toBe(500); // the table refuses a group it does not know
    expect(await groupOf(member)).toBe('group_a');
  });

  it('opens the vote once when it is asked for twice together', async () => {
    const answers = await Promise.all([openVote(), openVote()]);
    expect(answers.map((res) => res.status).sort()).toEqual([200, 422]);
    expect(await status()).toBe('voting');
  });
});
