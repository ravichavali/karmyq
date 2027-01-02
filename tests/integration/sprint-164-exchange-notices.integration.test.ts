/**
 * Sprint 164 PR A: who hears about an exchange, in which words, and what is left of it in Redis. Over HTTP, through the
 * real queues, with the running notification-service on the other end.
 */
import { randomUUID } from 'node:crypto';
import Queue from 'bull';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createPool, ServiceUrls } from '../fixtures';
import { settle } from './queueHelpers';

const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6380';
const pool = createPool();
const q = (sql: string, params?: unknown[]) => pool.query(sql, params as any[]);
const api = request(ServiceUrls.REQUEST);
const [asker, helper, admin] = [randomUUID(), randomUUID(), randomUUID()];
const community = randomUUID();
/** Words that only these tests use, so finding one in Redis means that a producer put it there. */
const WORD = `planted${randomUUID().slice(0, 8)}`;
const NAMES: Record<string, string> = { [asker]: `Ada ${WORD}`, [helper]: `Ben ${WORD}`, [admin]: `Cy ${WORD}` };
const addressOf = (id: string) => `${id}@${WORD}.local`;
const as = (id: string) => ({ Authorization: `Bearer ${jwt.sign({ userId: id, email: addressOf(id), communities: [{ id: community, role: 'member' }] }, process.env.JWT_SECRET!)}` });

beforeAll(async () => {
  for (const id of [asker, helper, admin]) {
    await q('INSERT INTO auth.users(id,name,email,password_hash) VALUES($1,$2,$3,$4)', [id, NAMES[id], addressOf(id), 'x']);
  }
  await q('INSERT INTO communities.communities(id,name,description,creator_id,access_type) VALUES($1,$2,$3,$4,$5)', [community, `s164 ${community}`, 'x', admin, 'private']);
  for (const id of [asker, helper, admin]) {
    await q("INSERT INTO communities.members(community_id,user_id,role,status) VALUES($1,$2,$3,'active')", [community, id, id === admin ? 'admin' : 'member']);
  }
});
afterEach(() => q('DELETE FROM notifications.notifications WHERE user_id = ANY($1)', [[asker, helper, admin]]));
afterAll(async () => {
  await q('DELETE FROM requests.help_requests WHERE requester_id=$1', [asker]);
  await q('DELETE FROM communities.communities WHERE id=$1', [community]);
  await q('DELETE FROM auth.users WHERE id = ANY($1)', [[asker, helper, admin]]);
  await pool.end();
});

async function offer({ byAdmin = false, status = 'proposed' } = {}) {
  const { rows: [ask] } = await q(
    `INSERT INTO requests.help_requests(requester_id,title,description,category,status) VALUES($1,$2,'x','other','open') RETURNING id`,
    [asker, `Carry a sofa ${WORD}`]);
  await q('INSERT INTO requests.request_communities(request_id,community_id) VALUES($1,$2)', [ask.id, community]);
  const { rows: [match] } = await q(
    'INSERT INTO requests.matches(request_id,responder_id,status,admin_proposed) VALUES($1,$2,$3,$4) RETURNING id', [ask.id, helper, status, byAdmin]);
  return { ask: ask.id as string, match: match.id as string };
}
const notices = async (id: string, match: string) =>
  (await q("SELECT type, title, body, data, action_url FROM notifications.notifications WHERE user_id=$1 AND data->>'match_id'=$2 ORDER BY type", [id, match])).rows;
/** Wait for the notice, then a moment more for one that should not come. */
async function told(people: string[], match: string) {
  for (const until = Date.now() + 8000; Date.now() < until;) {
    if ((await Promise.all(people.map((id) => notices(id, match)))).some((rows) => rows.length)) break;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  await new Promise((resolve) => setTimeout(resolve, 400));
  return Promise.all(people.map((id) => notices(id, match)));
}

it('an accepted offer: the helper hears, and the person who pressed accept does not', async () => {
  const { ask, match } = await offer();
  await api.put(`/matches/${match}/accept`).set(as(asker)).send({}).expect(200);
  const [mine, theirs] = await told([asker, helper], match);
  expect(mine).toEqual([]);
  expect(theirs).toMatchObject([{
    type: 'match_accepted', title: 'Your offer was accepted', action_url: `/requests/${ask}`,
    body: `${NAMES[asker]} accepted your offer to help with "Carry a sofa ${WORD}"`, data: { actor_id: asker, request_id: ask },
  }]);
});

it('a match that an admin proposed: the helper presses accept, so the person who asked hears', async () => {
  const { match } = await offer({ byAdmin: true });
  await api.put(`/matches/${match}/accept`).set(as(helper)).send({}).expect(200);
  const [mine, theirs] = await told([asker, helper], match);
  expect(theirs).toEqual([]);
  expect(mine).toMatchObject([{ title: 'Someone will help you', body: `${NAMES[helper]} agreed to help with "Carry a sofa ${WORD}"`, data: { actor_id: helper } }]);
});

it('a cancelled exchange reads the same whoever cancelled it, and names nobody', async () => {
  const heard = [];
  for (const [who, other] of [[asker, helper], [helper, asker]]) {
    const { ask, match } = await offer({ status: 'matched' });
    await api.delete(`/matches/${match}`).set(as(who)).expect(200);
    const [own, others] = await told([who, other], match);
    expect(own).toEqual([]);
    expect(others).toHaveLength(1);
    expect(others[0].data).toEqual({ match_id: match, request_id: ask }); // nothing in the row tells either
    heard.push([others[0].title, others[0].body]);
  }
  expect(heard[0]).toEqual(['An exchange was cancelled', 'One of your exchanges was cancelled.']);
  expect(heard[1]).toEqual(heard[0]);
});

it('a job that runs twice tells nobody twice', async () => {
  const { ask, match } = await offer({ status: 'matched' });
  const ids = { match_id: match, request_id: ask, requester_id: asker, responder_id: helper };
  const queue = new Queue('karmyq-events-notification', REDIS_URL);
  try {
    const jobs = [];
    for (const [name, payload] of [
      ['match_created', ids], ['match_accepted', { ...ids, accepted_by: asker }], ['match_cancelled', { ...ids, cancelled_by: asker }],
    ] as const) {
      for (let i = 0; i < 2; i += 1) jobs.push(await queue.add(name, { eventType: name, payload, timestamp: new Date().toISOString(), source: 'test' }));
    }
    expect((await settle(jobs, 10_000)).map(({ state }) => state)).toEqual(jobs.map(() => 'completed'));
  } finally {
    await queue.close();
  }
  expect((await notices(asker, match)).map((row) => row.type)).toEqual(['match_created']);
  expect((await notices(helper, match)).map((row) => row.type)).toEqual(['match_accepted', 'match_cancelled']);
});

it('no job holds a name, an address, a title or a message', async () => {
  const joiner = await request(ServiceUrls.AUTH).post('/auth/register')
    .send({ name: `Di ${WORD}`, email: `${randomUUID()}@${WORD}.local`, password: 'a first password' });
  expect(joiner.status).toBe(201);
  const { token, user } = joiner.body.data;
  try {
    const joined = await request(ServiceUrls.COMMUNITY).post(`/communities/${community}/join`).set('Authorization', `Bearer ${token}`)
      .send({ message: `Please ${WORD}`, join_request_message: `Please ${WORD}` });
    expect(joined.status).toBeLessThan(300);
    const asked = await api.post('/requests').set(as(asker)).send({
      title: `Fix a tap ${WORD}`, description: `Details ${WORD}`, category: 'other', request_type: 'generic', community_ids: [community], community_id: community,
    });
    expect(asked.status).toBe(201);
    const { match } = await offer();
    await api.put(`/matches/${match}/accept`).set(as(asker)).send({}).expect(200);
    await told([helper], match);

    // Bull's own connection reads every queue's keys.
    const reader = new Queue('karmyq-sprint-164-reader', REDIS_URL);
    try {
      const redis = (await reader.isReady()).client;
      const holding: string[] = [];
      let jobs = 0;
      let cursor = '0';
      do {
        const [next, keys] = await redis.scan(cursor, 'MATCH', 'bull:karmyq-*', 'COUNT', 500);
        cursor = next;
        for (const key of keys) {
          if ((await redis.type(key)) !== 'hash') continue;
          const held = JSON.stringify(await redis.hgetall(key));
          if (held.includes(asker) || held.includes(user.id)) jobs += 1;
          if (held.includes(WORD)) holding.push(key);
        }
      } while (cursor !== '0');
      expect(jobs).toBeGreaterThan(3); // the jobs of these steps are there to be read
      expect(holding).toEqual([]);
    } finally {
      await reader.close();
    }
    // What the admin reads still has the words: they are looked up when the job runs.
    const { rows } = await q("SELECT body, data FROM notifications.notifications WHERE user_id=$1 AND type='join_request'", [admin]);
    expect(rows).toMatchObject([{ data: { actor_id: user.id, user_name: `Di ${WORD}`, message: `Please ${WORD}` } }]);
  } finally {
    await q('DELETE FROM auth.users WHERE id=$1', [user.id]);
  }
});
