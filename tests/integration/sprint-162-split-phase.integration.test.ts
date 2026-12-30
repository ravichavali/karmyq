/**
 * Sprint 162 (Codex round 1, finding 6, and round 2, findings 7 and 8): each step of a split counts only in its own
 * phase, against the running community service and real SQL. Members are moved during the discussion, and votes are
 * cast while the vote is open.
 *
 * Before, the assignment write never looked at the phase, so a move that crossed the opening of the vote changed the
 * groups under a vote that was already open, and a vote that crossed the approval changed a tally already decided. A
 * proposal also could be taken back a phase by a second opening.
 */
import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createPool, ServiceUrls } from '../fixtures';
import { crossing } from './crossingWrite';

describe('Sprint 162: each step of a split counts only in its own phase', () => {
  const pool = createPool();
  const admin = randomUUID(), member = randomUUID(), community = randomUUID();
  let split = '';
  const token = (id: string) => jwt.sign({ userId: id, email: `${id}@s162.test.invalid` }, process.env.JWT_SECRET || 'test_jwt_secret_change_me');
  const url = (step: string) => `/communities/${community}/splits/${split}/${step}`;
  const as = (call: request.Test, id: string = admin) => call.set('Authorization', `Bearer ${token(id)}`);
  const move = (to: string, users = [member]) => as(request(ServiceUrls.COMMUNITY).put(url('assignments')))
    .send(users.map((userId) => ({ userId, assignedTo: to })));
  const openVote = () => as(request(ServiceUrls.COMMUNITY).post(url('start-vote'))).send();
  const vote = (id: string, choice: string) => as(request(ServiceUrls.COMMUNITY).post(url('vote')), id).send({ vote: choice });
  const setStatus = (to: string) => ({ text: 'UPDATE communities.split_proposals SET status=$2 WHERE id=$1', values: [split, to] });
  const votes = async () => (await pool.query(
    'SELECT user_id, vote FROM communities.split_votes WHERE proposal_id=$1 ORDER BY voted_at', [split])).rows;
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
    await pool.query(setStatus(phase));
    const res = await move('group_b');
    expect(res.status).toBe(422);
    expect(res.body.message).toMatch(/before the vote opens/);
    expect(await groupOf(member)).toBe('group_a');
  });

  it('refuses a move that waited for the vote to open', async () => {
    const res = await crossing(pool, (opening) => opening.query(setStatus('voting')), () => move('group_b'));
    expect(res.status).toBe(422);
    expect(await groupOf(member)).toBe('group_a');
  });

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

  describe('voting', () => {
    beforeEach(async () => { await pool.query(setStatus('voting')); });

    it('keeps the last choice of each member and approves the split once it has its quorum and majority', async () => {
      await pool.query('UPDATE communities.split_proposals SET quorum_pct=100, approval_pct=60 WHERE id=$1', [split]);
      expect((await vote(admin, 'yes')).status).toBe(200);
      expect(await status()).toBe('voting'); // one of two has voted
      expect((await vote(member, 'no')).status).toBe(200);
      expect(await status()).toBe('voting'); // half is short of 60%
      expect((await vote(member, 'yes')).status).toBe(200);
      expect(await votes()).toEqual([{ user_id: admin, vote: 'yes' }, { user_id: member, vote: 'yes' }]);
      expect(await status()).toBe('approved');
    });

    it('counts both of two votes cast together, so the split is approved by whichever is second', async () => {
      await pool.query('UPDATE communities.split_proposals SET quorum_pct=100, approval_pct=60 WHERE id=$1', [split]);
      const answers = await Promise.all([vote(admin, 'yes'), vote(member, 'yes')]);
      expect(answers.map((res) => res.status)).toEqual([200, 200]);
      expect(await status()).toBe('approved');
    });

    it.each(['discussion', 'approved', 'rejected', 'executed'])('refuses a vote while the split is %s, and records nothing', async (phase) => {
      await pool.query(setStatus(phase));
      const res = await vote(member, 'yes');
      expect(res.status).toBe(422);
      expect(res.body.message).toMatch(/not open/);
      expect(await votes()).toEqual([]);
      expect(await status()).toBe(phase);
    });

    it.each(['approved', 'executed'])('refuses a vote that waited while the split was being %s, and leaves the tally', async (phase) => {
      await pool.query(`INSERT INTO communities.split_votes(proposal_id,user_id,vote,prestige_weight) VALUES($1,$2,'yes',1)`, [split, member]);
      const res = await crossing(pool, (deciding) => deciding.query(setStatus(phase)), () => vote(member, 'no'));
      expect(res.status).toBe(422);
      expect(await votes()).toEqual([{ user_id: member, vote: 'yes' }]);
      expect(await status()).toBe(phase);
    });
  });

  it('never shows a new proposal without its members', async () => {
    await pool.query(setStatus('rejected')); // makes room for another
    const create = () => as(request(ServiceUrls.COMMUNITY).post(`/communities/${community}/splits`)).send({ group_a_name: 'North', group_b_name: 'South' });
    const active = async () => (await pool.query(`SELECT id FROM communities.split_proposals WHERE community_id=$1 AND status='discussion'`, [community])).rows;
    const res = await crossing(pool, (other) => other.query('LOCK TABLE communities.split_member_assignments IN EXCLUSIVE MODE'), create,
      { meanwhile: async () => expect(await active()).toEqual([]) });
    expect(res.status).toBe(201);
    expect(res.body.data.assignments.map((a: { userId: string }) => a.userId).sort()).toEqual([admin, member].sort());
    const { rows } = await pool.query('SELECT user_id FROM communities.split_member_assignments WHERE proposal_id=$1', [res.body.data.proposal.id]);
    expect(rows).toHaveLength(2);
    expect((await create()).status).toBe(409);
    expect(await active()).toHaveLength(1);
  });

  it('leaves no lock behind when a crossing test fails', async () => {
    const neverWaits = () => as(request(ServiceUrls.COMMUNITY).get(`/communities/${community}/splits/${split}`));
    await expect(crossing(pool, (writer) => writer.query(setStatus('voting')), neverWaits, { waitMs: 100 })).rejects.toThrow(/never waited/);
    expect(await status()).toBe('discussion'); // rolled back
    expect((await openVote()).status).toBe(200); // and the row is free
  });
});
