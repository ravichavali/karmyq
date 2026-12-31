/**
 * Sprint 163 (BUG-153): a split or fusion vote ends on its date, with one outcome, against the running services and
 * real SQL. The database's clock decides, and only while the proposal is held.
 *
 * Before, nothing read the date: votes were accepted after it, and a vote that never passed blocked the next proposal
 * for good. A fusion's steps also checked the phase outside the write, so a vote could land after the approval and two
 * proposals could claim one community.
 */
import { randomUUID } from 'node:crypto';
import Queue from 'bull';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createPool, ServiceUrls } from '../fixtures';
import { crossing } from './crossingWrite';
import { settle } from './queueHelpers';

describe('Sprint 163: votes that end on their date', () => {
  const pool = createPool();
  const [admin, member, outsider] = [randomUUID(), randomUUID(), randomUUID()];
  const [a, b, c] = [randomUUID(), randomUUID(), randomUUID()].sort();
  const communities = [a, b, c];
  const token = (id: string) => jwt.sign({ userId: id, email: `${id}@s163.test.invalid` }, process.env.JWT_SECRET || 'test_jwt_secret_change_me');
  const api = request(ServiceUrls.COMMUNITY);
  const get = (path: string, as = admin) => api.get(path).set('Authorization', `Bearer ${token(as)}`);
  const post = (path: string, body: object = {}, as = admin) => api.post(path).set('Authorization', `Bearer ${token(as)}`).send(body);

  type Kind = 'split' | 'fusion';
  const table = (kind: Kind) => `communities.${kind}_proposals`;
  const PASSED = `clock_timestamp() - interval '1 second'`;
  const OPEN = `clock_timestamp() + interval '1 day'`;

  /** A proposal of community `a` in `status`, whose vote ends at `endsAt` (SQL, by the database's clock). */
  const seed = async (kind: Kind, status: string, endsAt: string | null) => {
    const { rows: [{ id }] } = kind === 'split'
      ? await pool.query(`INSERT INTO communities.split_proposals(community_id,proposed_by,split_type,group_a_name,group_b_name,status,voting_ends_at)
          VALUES($1,$2,'admin_initiated','North','South',$3,${endsAt ?? 'NULL'}) RETURNING id`, [a, admin, status])
      : await pool.query(`INSERT INTO communities.fusion_proposals(community_a_id,community_b_id,proposed_by,merged_community_name,status,voting_ends_at)
          VALUES($1,$2,$3,'Both',$4,${endsAt ?? 'NULL'}) RETURNING id`, [a, b, admin, status]);
    if (kind === 'split') {
      for (const user of [admin, member]) {
        await pool.query(`INSERT INTO communities.split_member_assignments(proposal_id,user_id,assigned_to) VALUES($1,$2,'group_a')`, [id, user]);
      }
    }
    return id as string;
  };
  const url = (kind: Kind, id: string, step = '', of = a) => `/communities/${of}/${kind}s/${id}${step && `/${step}`}`;
  const vote = (kind: Kind, id: string, as = member, choice = 'yes', of = a) => post(url(kind, id, 'vote', of), { vote: choice }, as);
  const statusOf = async (kind: Kind, id: string) => (await pool.query(`SELECT status FROM ${table(kind)} WHERE id=$1`, [id])).rows[0].status;
  const votesOf = async (kind: Kind, id: string) =>
    (await pool.query(`SELECT user_id, vote FROM communities.${kind}_votes WHERE proposal_id=$1 ORDER BY user_id`, [id])).rows;
  const activeOf = async (kind: Kind) => (await pool.query(kind === 'split'
    ? `SELECT id FROM communities.split_proposals WHERE community_id=$1 AND status NOT IN ('executed','rejected')`
    : `SELECT id FROM communities.fusion_proposals WHERE $1 IN (community_a_id,community_b_id) AND status NOT IN ('executed','rejected')`, [a])).rows;
  /** Let the proposal's own closing date go by, on the database's clock. */
  const untilItsDate = (kind: Kind, id: string) => pool.query(
    `SELECT pg_sleep(GREATEST(0, EXTRACT(EPOCH FROM voting_ends_at - clock_timestamp())) + 0.05) FROM ${table(kind)} WHERE id=$1`, [id]);
  const waitingOn = async (count: number) => {
    for (const until = Date.now() + 5000; ;) {
      const { rows } = await pool.query(`SELECT count(*)::int AS n FROM pg_stat_activity WHERE cardinality(pg_blocking_pids(pid)) > 0`);
      if (rows[0].n >= count) return;
      if (Date.now() > until) throw new Error(`${rows[0].n} of ${count} requests came to wait`);
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
  };
  /** Everyone's notices of one type about one proposal, once `count` have arrived and a moment more has passed. */
  const notices = async (type: string, id: string, count: number) => {
    const read = async () => (await pool.query(
      `SELECT user_id, body, action_url FROM notifications.notifications WHERE type=$1 AND data->>'proposal_id'=$2 ORDER BY user_id`, [type, id])).rows;
    for (const until = Date.now() + 8000; (await read()).length < count && Date.now() < until;) await new Promise((resolve) => setTimeout(resolve, 100));
    await new Promise((resolve) => setTimeout(resolve, 500));
    return read();
  };

  beforeAll(async () => {
    expect((await pool.query('SELECT current_database() AS db')).rows[0].db).toMatch(/test/); // never a real database
    for (const id of [admin, member, outsider]) {
      await pool.query('INSERT INTO auth.users (id,name,email,password_hash) VALUES ($1,$2,$3,$4)',
        [id, `S163 ${id.slice(0, 6)}`, `${id}@s163.test.invalid`, 'fixture-only']);
    }
    for (const id of communities) {
      await pool.query('INSERT INTO communities.communities (id,name,creator_id) VALUES ($1,$2,$3)', [id, `S163 ${id}`, admin]);
      for (const [user, role] of [[admin, 'admin'], [member, 'member']]) {
        await pool.query(`INSERT INTO communities.members (user_id,community_id,role,status) VALUES ($1,$2,$3,'active')`, [user, id, role]);
      }
    }
  });
  afterEach(async () => {
    await pool.query('DELETE FROM communities.split_proposals WHERE community_id = ANY($1)', [communities]);
    await pool.query('DELETE FROM communities.fusion_proposals WHERE community_a_id = ANY($1) OR community_b_id = ANY($1)', [communities]);
    await pool.query('DELETE FROM notifications.notifications WHERE user_id = ANY($1)', [[admin, member]]);
  });
  afterAll(async () => {
    await pool.query('DELETE FROM communities.communities WHERE id = ANY($1)', [communities]);
    await pool.query('DELETE FROM notifications.global_preferences WHERE user_id = ANY($1)', [[admin, member]]);
    await pool.query('DELETE FROM auth.users WHERE id = ANY($1)', [[admin, member, outsider]]);
    await pool.end();
  });

  describe.each(['split', 'fusion'] as const)('a %s', (kind) => {
    const start = kind === 'split' ? { group_a_name: 'East', group_b_name: 'West' } : { target_community_id: b, merged_community_name: 'New' };
    const create = () => post(`/communities/${a}/${kind}s`, start);

    it('opens its vote for seven days of the database clock, and its notice names that instant and this proposal', async () => {
      const id = await seed(kind, 'discussion', null);
      expect((await post(url(kind, id, 'start-vote'))).status).toBe(200);
      const { rows: [{ off, ends }] } = await pool.query(
        `SELECT ABS(EXTRACT(EPOCH FROM voting_ends_at - clock_timestamp() - interval '7 days'))::float8 AS off, voting_ends_at AS ends FROM ${table(kind)} WHERE id=$1`, [id]);
      expect(off).toBeLessThan(30);
      const sent = await notices(`${kind}_vote_started`, id, kind === 'split' ? 2 : 4);
      expect(sent).toHaveLength(kind === 'split' ? 2 : 4); // both people belong to both communities of the fusion
      const hourAndMinute = ends.toISOString().slice(11, 16);
      for (const notice of sent) {
        expect(notice.body).toContain(`${hourAndMinute} UTC; open the proposal for its current result`);
      }
      expect([...new Set(sent.map((notice) => notice.action_url))].sort()).toEqual((kind === 'split' ? [a] : [a, b])
        .map((of) => `/communities/${of}?tab=stewardship&section=${kind}&proposal=${id}`));
    });

    it('tells each member once when the same notice is delivered several times at once', async () => {
      const id = await seed(kind, 'rejected', PASSED);
      const type = `${kind}_vote_closed`;
      const payload = {
        proposal_id: id, community_id: a, community_a_id: a, community_b_id: b, group_a_name: 'North', group_b_name: 'South',
        merged_community_name: 'Both', voting_ends_at: new Date().toISOString(),
      };
      const queue = new Queue('karmyq-events-notification', process.env.REDIS_URL!);
      try {
        const jobs = await Promise.all(Array.from({ length: 4 }, () => queue.add(type, { eventType: type, payload })));
        expect((await settle(jobs, 10000)).map(({ state }) => state)).toEqual(Array(4).fill('completed'));
      } finally {
        await queue.close();
      }
      expect(await notices(type, id, 0)).toHaveLength(kind === 'split' ? 2 : 4);
    });

    it('refuses a vote on or after the date, records nothing and is rejected from then on', async () => {
      const id = await seed(kind, 'voting', PASSED);
      const res = await vote(kind, id);
      expect(res.status).toBe(422);
      expect(res.body.error).toBe('VOTING_CLOSED');
      expect(await votesOf(kind, id)).toEqual([]);
      expect(await statusOf(kind, id)).toBe('rejected');
      expect((await vote(kind, id)).body.error).toBe('VOTING_CLOSED');
    });

    it('refuses a vote that was sent in time but reached the proposal late', async () => {
      const id = await seed(kind, 'voting', `clock_timestamp() + interval '1500 milliseconds'`);
      const res = await crossing(pool, (other) => other.query(`SELECT 1 FROM ${table(kind)} WHERE id=$1 FOR UPDATE`, [id]), () => vote(kind, id),
        { meanwhile: () => untilItsDate(kind, id) });
      expect(res.status).toBe(422);
      expect(res.body.error).toBe('VOTING_CLOSED');
      expect(await votesOf(kind, id)).toEqual([]);
      expect(await statusOf(kind, id)).toBe('rejected');
    });

    it('keeps an approval that came before the date, and takes no vote after it', async () => {
      const id = await seed(kind, 'approved', PASSED);
      expect((await get(url(kind, id))).body.data.proposal.status).toBe('approved');
      expect((await vote(kind, id)).status).toBe(422);
      expect(await statusOf(kind, id)).toBe('approved');
      expect(await votesOf(kind, id)).toEqual([]);
    });

    it('lets an approval that is being written win over the close waiting for it', async () => {
      const id = await seed(kind, 'voting', PASSED);
      const res = await crossing(pool, (deciding) => deciding.query(`UPDATE ${table(kind)} SET status='approved' WHERE id=$1`, [id]), () => get(url(kind, id)));
      expect(res.body.data.proposal.status).toBe('approved');
      expect(await notices(`${kind}_vote_closed`, id, 0)).toEqual([]);
    });

    it('refuses a vote that waited while the outcome was decided, and leaves the tally', async () => {
      const id = await seed(kind, 'voting', OPEN);
      const res = await crossing(pool, (deciding) => deciding.query(`UPDATE ${table(kind)} SET status='approved' WHERE id=$1`, [id]), () => vote(kind, id, member, 'no'));
      expect(res.status).toBe(422);
      expect(await votesOf(kind, id)).toEqual([]);
      expect(await statusOf(kind, id)).toBe('approved');
    });

    it('closes when its page is read, tells each member once, and names it as the last vote', async () => {
      const id = await seed(kind, 'voting', PASSED);
      const [detail] = await Promise.all([get(url(kind, id)), get(url(kind, id), member), get(`/communities/${a}`)]);
      expect(detail.body.data).toMatchObject({ proposal: { status: 'rejected' }, voting_seconds_left: null });
      const { data } = (await get(`/communities/${a}`, member)).body;
      expect(data[`active_${kind}_proposal`]).toBeNull();
      expect(data[`recent_${kind}_proposal`]).toMatchObject({ id, status: 'rejected' });
      const sent = await notices(`${kind}_vote_closed`, id, kind === 'split' ? 2 : 4);
      expect(sent).toHaveLength(kind === 'split' ? 2 : 4);
      for (const notice of sent) {
        expect(notice.body).toContain('Voting closed — rejected.');
        expect(notice.action_url).toContain(`section=${kind}&proposal=${id}`);
      }
    });

    it('counts down on the database clock while it is open', async () => {
      const id = await seed(kind, 'voting', OPEN);
      const left = (await get(url(kind, id), member)).body.data.voting_seconds_left;
      expect(left).toBeGreaterThan(86400 - 60);
      expect(left).toBeLessThanOrEqual(86400);
    });

    it('makes room for a new proposal, while the old one can still be read', async () => {
      const id = await seed(kind, 'voting', PASSED);
      const res = await create();
      expect(res.status).toBe(201);
      expect(await statusOf(kind, id)).toBe('rejected');
      expect(await activeOf(kind)).toEqual([{ id: res.body.data.proposal.id }]);
      const { data } = (await get(`/communities/${a}`)).body;
      expect(data[`active_${kind}_proposal`]).toMatchObject({ id: res.body.data.proposal.id });
      expect(data[`recent_${kind}_proposal`]).toBeUndefined();
      expect((await get(url(kind, id), member)).body.data.proposal.status).toBe('rejected');
    });

    it('is not replaced while its vote is open', async () => {
      const id = await seed(kind, 'voting', OPEN);
      expect((await create()).status).toBe(409);
      expect(await activeOf(kind)).toEqual([{ id }]);
    });

    it('closes once when a late vote, a read and a new proposal arrive together', async () => {
      const id = await seed(kind, 'voting', PASSED);
      const [late, read, created] = await Promise.all([vote(kind, id), get(url(kind, id)), create()]);
      expect([late.status, read.status, created.status]).toEqual([422, 200, 201]);
      expect(await activeOf(kind)).toHaveLength(1);
      expect(await notices(`${kind}_vote_closed`, id, kind === 'split' ? 2 : 4)).toHaveLength(kind === 'split' ? 2 : 4);
    });

    it('shows a proposal to active members only', async () => {
      await seed(kind, 'voting', OPEN);
      const { data } = (await get(`/communities/${a}`, outsider)).body;
      expect(data[`active_${kind}_proposal`]).toBeNull();
      expect(data).not.toHaveProperty(`recent_${kind}_proposal`);
    });

    it('checks the role again once it holds the proposal', async () => {
      const id = await seed(kind, 'discussion', null);
      const demote = (to: string) => pool.query('UPDATE communities.members SET role=$1 WHERE user_id=$2 AND community_id = ANY($3)', [to, admin, communities]);
      try {
        const res = await crossing(pool, (other) => other.query(`SELECT 1 FROM ${table(kind)} WHERE id=$1 FOR UPDATE`, [id]),
          () => post(url(kind, id, 'start-vote')), { meanwhile: () => demote('member') });
        expect(res.status).toBe(403);
        expect(await statusOf(kind, id)).toBe('discussion');
      } finally {
        await demote('admin');
      }
    });
  });

  describe('fusion', () => {
    it('counts both communities in the vote that decides, whichever comes second', async () => {
      const id = await seed('fusion', 'voting', OPEN);
      await pool.query('UPDATE communities.fusion_proposals SET quorum_pct=50 WHERE id=$1', [id]);
      const answers = await Promise.all([vote('fusion', id, admin, 'yes', a), vote('fusion', id, member, 'yes', b)]);
      expect(answers.map((res) => res.status)).toEqual([200, 200]);
      expect(await statusOf('fusion', id)).toBe('approved');
      expect((await vote('fusion', id, member, 'no', b)).status).toBe(422);
      expect(await votesOf('fusion', id)).toEqual([admin, member].sort().map((user_id) => ({ user_id, vote: 'yes' })));
    });

    it('lets one of two proposals that share a community through', async () => {
      const propose = (from: string, to: string) => post(`/communities/${from}/fusions`, { target_community_id: to, merged_community_name: `${from}` });
      const [first, second] = await crossing(pool, (other) => other.query('SELECT 1 FROM communities.communities WHERE id=$1 FOR UPDATE', [b]),
        () => Promise.all([propose(a, b), propose(c, b)]), { meanwhile: () => waitingOn(2) });
      expect([first.status, second.status].sort()).toEqual([201, 409]);
      const { rows } = await pool.query(`SELECT 1 FROM communities.fusion_proposals WHERE $1 IN (community_a_id,community_b_id) AND status NOT IN ('executed','rejected')`, [b]);
      expect(rows).toHaveLength(1);
    });

    it('is not deadlocked by a step on the same two communities from the other side', async () => {
      const id = await seed('fusion', 'discussion', null); // a, then b
      const [opened, proposed] = await crossing(pool, (other) => other.query('SELECT 1 FROM communities.communities WHERE id=$1 FOR UPDATE', [a]),
        () => Promise.all([
          post(url('fusion', id, 'start-vote')),
          post(`/communities/${b}/fusions`, { target_community_id: a, merged_community_name: 'Reversed' }), // b, then a
        ]), { meanwhile: () => waitingOn(2) });
      expect([opened.status, proposed.status]).toEqual([200, 409]);
    });

    it('is merged once when it is asked for twice together', async () => {
      const id = await seed('fusion', 'approved', PASSED);
      let merged: string | undefined;
      try {
        const answers = await Promise.all([post(url('fusion', id, 'execute')), post(url('fusion', id, 'execute', b))]);
        expect(answers.map((res) => res.status).sort()).toEqual([200, 422]);
        merged = answers.find((res) => res.status === 200)!.body.data.merged_community_id;
        const detail = (await get(url('fusion', id), member)).body.data.proposal;
        expect(detail).toMatchObject({ status: 'executed', merged_community_id: merged });
      } finally {
        await pool.query('DELETE FROM communities.fusion_proposals WHERE id=$1', [id]);
        if (merged) {
          await pool.query('DELETE FROM communities.community_links WHERE community_a_id=$1', [merged]);
          await pool.query('DELETE FROM communities.communities WHERE id=$1', [merged]);
        }
        await pool.query(`UPDATE communities.communities SET status='active' WHERE id = ANY($1)`, [communities]);
      }
    });

    it('does not call a declined proposal a closed vote', async () => {
      const id = await seed('fusion', 'pending_acceptance', null);
      expect((await post(url('fusion', id, 'reject', b))).status).toBe(200);
      const { data } = (await get(`/communities/${a}`)).body;
      expect([data.active_fusion_proposal, data.recent_fusion_proposal]).toEqual([null, null]);
      expect((await get(url('fusion', id), member)).body.data.proposal).toMatchObject({ status: 'rejected', voting_ends_at: null });
      expect(await notices('fusion_vote_closed', id, 0)).toEqual([]);
    });
  });
});
