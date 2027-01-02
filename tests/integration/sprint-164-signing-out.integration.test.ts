/**
 * Sprint 164 PR A: signing out everywhere, and the moments at which it crosses something else, against the running
 * services and real SQL. Each crossing holds one side open and lets the other come to wait for it, in both orders.
 */
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import type { PoolClient } from 'pg';
import request from 'supertest';
import { createPool, ServiceUrls } from '../fixtures';
import { crossing } from './crossingWrite';

const pool = createPool();
const auth = request(ServiceUrls.AUTH);
const community = request(ServiceUrls.COMMUNITY);
const q = (sql: string, params?: unknown[]) => pool.query(sql, params as any[]);
const sha256 = (raw: string) => createHash('sha256').update(raw).digest('hex');
const PASSWORD = 'a first password';
const NEW_PASSWORD = 'a second password';
// Their bcrypt hashes, at the lowest cost.
const PASSWORD_HASH = '$2a$04$OKBgxa4h8.N8GX6r9Foymu28GpIruyCYxrAOM7EizoXWPLri1l.Mu';
const NEW_PASSWORD_HASH = '$2a$04$DG613w7uen6j3tWf9o8Mpe3XDo2X.Wf5OIUvZT/Dd0VxebhFMiQfy';
const people: string[] = [];
const addressOf = (id: string) => `${id}@people.local`;

async function person() {
  const id = randomUUID();
  await q('INSERT INTO auth.users(id,name,email,password_hash) VALUES($1,$2,$3,$4)', [id, 'Ada', addressOf(id), PASSWORD_HASH]);
  people.push(id);
  return id;
}
const signIn = (id: string, password = PASSWORD) => auth.post('/auth/login').send({ email: addressOf(id), password });
const refresh = (refreshToken: string) => auth.post('/auth/refresh').send({ refreshToken });
const reset = (token: string) => auth.post('/auth/password-reset/complete').send({ token, password: NEW_PASSWORD });
const works = async (token: string) => (await auth.get('/auth/email').set('Authorization', `Bearer ${token}`)).status === 200;
/** A reset link as the sender leaves it: the person has the raw token, the table its hash. */
async function resetLink(id: string) {
  const raw = randomBytes(32).toString('hex');
  await q(`INSERT INTO auth.account_tokens(user_id,purpose,token_hash,email,expires_at) VALUES($1,'reset_password',$2,$3,now() + interval '1 hour')`,
    [id, sha256(raw), addressOf(id)]);
  return raw;
}
/** What a reset writes, for the crossings where the reset is the one that is held open. */
const resetWrites = async (client: PoolClient, id: string) => {
  await client.query('SELECT 1 FROM auth.users WHERE id=$1 FOR UPDATE', [id]);
  await client.query(
    `UPDATE auth.users SET password_hash=$2, sessions_valid_from=date_trunc('second', clock_timestamp()) + interval '1 second' WHERE id=$1`,
    [id, NEW_PASSWORD_HASH]);
  await client.query('UPDATE auth.refresh_tokens SET revoked=TRUE WHERE user_id=$1', [id]);
};

afterEach(async () => {
  await q('DELETE FROM communities.communities WHERE creator_id = ANY($1)', [people]);
  await q('DELETE FROM auth.users WHERE id = ANY($1)', [people.splice(0)]);
});
afterAll(() => pool.end());

describe('a reset crosses', () => {
  it('a refresh that came first: the token it stores is revoked with the others', async () => {
    const id = await person();
    const link = await resetLink(id);
    const late = randomBytes(32).toString('hex');
    const done = await crossing(pool, async (client) => { // as the refresh does it: the account row, then its token
      await client.query('SELECT 1 FROM auth.users WHERE id=$1 FOR SHARE', [id]);
      await client.query("INSERT INTO auth.refresh_tokens(user_id,token_hash,expires_at) VALUES($1,$2,now() + interval '7 days')", [id, sha256(late)]);
    }, () => reset(link));
    expect(done.status).toBe(200);
    expect((await refresh(late)).status).toBe(401);
  });

  it('a refresh that comes second: it is refused, and leaves nothing that works', async () => {
    const id = await person();
    const { refreshToken } = (await signIn(id)).body.data;
    const late = await crossing(pool, (client) => resetWrites(client, id), () => refresh(refreshToken));
    expect(late.status).toBe(401);
    expect((await q('SELECT 1 FROM auth.refresh_tokens WHERE user_id=$1 AND NOT revoked', [id])).rows).toEqual([]);
  });

  it('a sign-in with the old password that comes second: it is refused', async () => {
    const id = await person();
    const late = await crossing(pool, (client) => resetWrites(client, id), () => signIn(id));
    expect(late.status).toBe(401);
    expect((await q('SELECT 1 FROM auth.refresh_tokens WHERE user_id=$1 AND NOT revoked', [id])).rows).toEqual([]);
  });

  it('a session that began after the last reset, within the same second: the next reset ends it too', async () => {
    const id = await person();
    // The clock hasn't reached the start that the last reset set, so the sign-in takes that start for its own.
    await q("UPDATE auth.users SET sessions_valid_from = date_trunc('second', now()) + interval '20 seconds' WHERE id=$1", [id]);
    const { token } = (await signIn(id)).body.data;
    expect(await works(token)).toBe(true);
    expect((await reset(await resetLink(id))).status).toBe(200);
    expect(await works(token)).toBe(false);
    expect(await works((await signIn(id, NEW_PASSWORD)).body.data.token)).toBe(true);
  });

  it('a second press of the same link: one sets the password, the other is told that the link is used', async () => {
    const id = await person();
    const link = await resetLink(id);
    const both = await Promise.all([reset(link), reset(link)]);
    expect(both.map(({ status }) => status).sort()).toEqual([200, 400]);
  });

  it('a join or a leave: the token it gives back is no younger than the one it was asked with', async () => {
    const [id, founder] = [await person(), await person()];
    const c = randomUUID();
    await q('INSERT INTO communities.communities(id,name,description,creator_id,access_type) VALUES($1,$2,$3,$4,$5)', [c, `s164 ${c}`, 'x', founder, 'public']);
    await q("INSERT INTO communities.members(community_id,user_id,role,status) VALUES($1,$2,'admin','active')", [c, founder]);
    const iat = Math.floor(Date.now() / 1000) - 600;
    const own = jwt.sign({ userId: id, email: addressOf(id), communities: [], iat, exp: iat + 3600 }, process.env.JWT_SECRET!);

    const joined = await community.post(`/communities/${c}/join`).set('Authorization', `Bearer ${own}`).send({});
    expect(joined.status).toBe(200);
    const { token } = joined.body.data;
    expect(jwt.decode(token)).toMatchObject({ userId: id, iat, exp: iat + 3600, communities: [{ id: c }] });
    expect(await works(token)).toBe(true);
    const founded = await community.post('/communities').set('Authorization', `Bearer ${own}`)
      .send({ name: `s164 own ${id}`, description: 'A community for one test', access_type: 'public' });
    expect(founded.status).toBe(201);
    expect(jwt.decode(founded.body.data.token ?? founded.body.token)).toMatchObject({ iat, exp: iat + 3600 });

    expect((await reset(await resetLink(id))).status).toBe(200);
    expect(await works(token)).toBe(false);
  });
});

describe('sign-up', () => {
  /** Email works for as long as this connection is open: what notification-service holds while it can send. */
  async function emailWorks(run: () => Promise<void>) {
    const sender = await pool.connect();
    try {
      await sender.query('SELECT pg_advisory_lock(164, 1)');
      await sender.query(`INSERT INTO notifications.mail_state(ready,reason,holder_pid,daily_limit) VALUES(TRUE,'ok',pg_backend_pid(),200)
        ON CONFLICT (singleton) DO UPDATE SET ready=TRUE, holder_pid=pg_backend_pid(), daily_limit=200`);
      await run();
    } finally {
      sender.release(true);
    }
  }
  const register = (email: string) => auth.post('/auth/register').send({ name: 'Ben', email, password: PASSWORD });
  const remember = async (email: string) => {
    const { rows } = await q('SELECT id FROM auth.users WHERE lower(email)=lower($1)', [email]);
    people.push(...rows.map((row) => row.id));
    return rows;
  };

  it('is one step for everyone else: a reset for that address finds no account until its tokens are there too', async () => {
    const email = `${randomUUID()}@people.local`;
    await emailWorks(async () => {
      const held = await pool.connect();
      const id = randomUUID();
      try {
        await held.query('BEGIN');
        await held.query('INSERT INTO auth.users(id,name,email,password_hash) VALUES($1,$2,$3,$4)', [id, 'Ben', email, 'x']);
        await auth.post('/auth/password-reset/request').send({ email }).expect(202);
        await held.query('COMMIT');
      } finally {
        held.release();
      }
      await remember(email);
      expect((await q('SELECT 1 FROM notifications.email_outbox WHERE user_id=$1', [id])).rows).toEqual([]);
    });
  });

  it('leaves no account behind when its last step fails', async () => {
    const email = `${randomUUID()}@people.local`;
    const name = `s164_refuse_${randomUUID().replace(/-/g, '')}`;
    await q(`CREATE FUNCTION auth.${name}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
      IF EXISTS (SELECT 1 FROM auth.users WHERE id = NEW.user_id AND email = '${email}') THEN RAISE EXCEPTION 'refused by a test'; END IF;
      RETURN NEW; END $$`);
    await q(`CREATE TRIGGER ${name} BEFORE INSERT ON auth.refresh_tokens FOR EACH ROW EXECUTE FUNCTION auth.${name}()`);
    try {
      expect((await register(email)).status).toBe(500);
      expect(await remember(email)).toEqual([]);
    } finally {
      await q(`DROP TRIGGER ${name} ON auth.refresh_tokens`);
      await q(`DROP FUNCTION auth.${name}()`);
    }
    expect((await register(email)).status).toBe(201);
    await remember(email);
  });

  it('gives one address one account, whatever its case and however close together', async () => {
    const email = `${randomUUID()}@people.local`;
    const all = await Promise.all([register(email), register(email.toUpperCase()), register(` ${email} `)]);
    expect(all.map(({ status }) => status).sort()).toEqual([201, 409, 409]);
    expect(await remember(email)).toHaveLength(1);
  });
});

describe('a refresh token is used once', () => {
  it('two at the same moment: one gets a session, and it keeps working', async () => {
    const id = await person();
    const { refreshToken } = (await signIn(id)).body.data;
    const both = await Promise.all([refresh(refreshToken), refresh(refreshToken)]);
    expect(both.map(({ status }) => status).sort()).toEqual([200, 401]);
    const winner = both.find(({ status }) => status === 200)!.body.data;
    expect((await refresh(winner.refreshToken)).status).toBe(200);
  });

  it('a refresh that had to wait counts from when it used the token, not from when it began', async () => {
    const id = await person();
    const { refreshToken } = (await signIn(id)).body.data;
    let waited: Date | undefined;
    const done = await crossing(pool, (client) => client.query('SELECT 1 FROM auth.users WHERE id=$1 FOR UPDATE', [id]),
      () => refresh(refreshToken),
      { meanwhile: async () => { waited = (await q('SELECT clock_timestamp() AS at')).rows[0].at; } });
    expect(done.status).toBe(200);
    const { rows: [{ late }] } = await q('SELECT used_at >= $2 AS late FROM auth.refresh_tokens WHERE token_hash=$1', [sha256(refreshToken), waited]);
    expect(late).toBe(true); // or a second tab's refresh would look like a thief's, ten seconds after the wait began
  });

  it('one that is used again later is a copy in other hands: every session of the account ends', async () => {
    const id = await person();
    const { refreshToken } = (await signIn(id)).body.data;
    const next = (await refresh(refreshToken)).body.data;
    await q("UPDATE auth.refresh_tokens SET used_at = used_at - interval '11 seconds' WHERE token_hash=$1", [sha256(refreshToken)]);
    expect(await works(next.token)).toBe(true);
    expect((await refresh(refreshToken)).status).toBe(401);
    expect((await refresh(next.refreshToken)).status).toBe(401);
    expect(await works(next.token)).toBe(false);
    expect((await q('SELECT 1 FROM auth.sessions WHERE user_id=$1', [id])).rows).toEqual([]);

    // The same copy can't be used to sign the person out again and again.
    const fresh = (await signIn(id)).body.data;
    expect((await refresh(refreshToken)).status).toBe(401);
    expect(await works(fresh.token)).toBe(true);
    expect((await refresh(fresh.refreshToken)).status).toBe(200);
  });

  it('two copies that come back at the same moment: both are refused, and neither trips over the other', async () => {
    const id = await person();
    const { refreshToken } = (await signIn(id)).body.data;
    await refresh(refreshToken);
    await q("UPDATE auth.refresh_tokens SET used_at = used_at - interval '11 seconds' WHERE token_hash=$1", [sha256(refreshToken)]);
    const all = await Promise.all(Array.from({ length: 4 }, () => refresh(refreshToken)));
    expect(all.map(({ status }) => status)).toEqual([401, 401, 401, 401]);
  });

  it('one that had expired says nothing: a phone restored from a backup signs nobody out', async () => {
    const id = await person();
    const { refreshToken } = (await signIn(id)).body.data;
    const next = (await refresh(refreshToken)).body.data;
    await q("UPDATE auth.refresh_tokens SET used_at = used_at - interval '8 days', expires_at = now() - interval '1 day' WHERE token_hash=$1", [sha256(refreshToken)]);
    expect((await refresh(refreshToken)).status).toBe(401);
    expect(await works(next.token)).toBe(true);
    expect((await refresh(next.refreshToken)).status).toBe(200);
  });
});
