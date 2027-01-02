/**
 * Sprint 164 PR A: email that gets you back in, against the running services, real SQL, and a mail server on this
 * machine that the real client signs in to over TLS.
 *
 * The sender of this file is notification-service's own code with its settings filled in; the running
 * notification-service has none, so it never competes for the lease. Every other step goes over HTTP.
 * The passes are run one by one here, so nothing waits for a timer.
 */
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { deliver, HAND_OVER_MS } from '@karmyq/shared';
import { createPool, ServiceUrls } from '../fixtures';
import servicePool from '../../services/notification-service/src/database/db';
import { openMailConnection } from '../../services/notification-service/src/email/connection';
import { MailLease } from '../../services/notification-service/src/email/lease';
import { queueActivityEmail, tidy } from '../../services/notification-service/src/email/outbox';
import { sendDue } from '../../services/notification-service/src/email/sender';
import { readMailSettings } from '../../services/notification-service/src/email/settings';
import { createNotification } from '../../services/notification-service/src/services/notificationService';
import { crossing } from './crossingWrite';
import { header, plainText, StubMailServer } from './stubMailServer';

const pool = createPool();
const auth = request(ServiceUrls.AUTH);
const notification = request(ServiceUrls.NOTIFICATION);
const q = (sql: string, params?: unknown[]) => pool.query(sql, params as any[]);
const sha256 = (raw: string) => createHash('sha256').update(raw).digest('hex');
const SITE = 'https://karmyq.local';
const PASSWORD = 'a first password';
const PASSWORD_HASH = '$2a$04$OKBgxa4h8.N8GX6r9Foymu28GpIruyCYxrAOM7EizoXWPLri1l.Mu';

let mail: StubMailServer;
let lease: MailLease;
const people: string[] = [];

const settings = (changes: Record<string, string> = {}) => () => readMailSettings({
  MAIL_ENABLED: 'true', SMTP_HOST: 'localhost', SMTP_PORT: String(mail.port), SMTP_USER: 'karmyq', SMTP_PASSWORD: 'secret',
  MAIL_FROM: 'Karmyq <hello@karmyq.local>', FRONTEND_URL: SITE, ...changes,
} as unknown as NodeJS.ProcessEnv);
const newLease = (changes?: Record<string, string>) => new MailLease({
  openMail: (given) => openMailConnection(given, { ca: mail.certificate }), readSettings: settings(changes),
});
const capabilities = async () => (await auth.get('/auth/capabilities')).body.data;
const capability = async () => (await capabilities()).reset_password;

const addressOf = (id: string) => `${id}@people.local`;
async function person({ confirmed = true, name = 'Ada', email }: { confirmed?: boolean; name?: string; email?: string } = {}) {
  const id = randomUUID();
  await q(`INSERT INTO auth.users(id,name,email,password_hash,email_confirmed_at) VALUES($1,$2,$3,$4,CASE WHEN $5 THEN now() END)`,
    [id, name, email ?? addressOf(id), PASSWORD_HASH, confirmed]);
  people.push(id);
  return id;
}
const bearer = (id: string) => `Bearer ${jwt.sign({ userId: id, email: addressOf(id), communities: [] }, process.env.JWT_SECRET!)}`;
/** An ask with one offer on it, as the two people left it. */
async function exchange(requester: string, helper: string, { status = 'proposed', title = 'Carry a sofa', directed = false } = {}) {
  const { rows: [ask] } = await q(
    `INSERT INTO requests.help_requests(requester_id,title,description,category,is_directed,directed_to_user_id)
     VALUES($1,$2,'x','other',$3,CASE WHEN $3 THEN $4::uuid END) RETURNING id`, [requester, title, directed, helper]);
  const { rows: [match] } = await q(
    'INSERT INTO requests.matches(request_id,responder_id,status) VALUES($1,$2,$3) RETURNING id', [ask.id, helper, status]);
  return { ask: ask.id as string, match: match.id as string };
}
const outbox = async (id: string) => (await q(
  'SELECT kind, state, attempts, last_error, subject_id, next_attempt_at > now() AS later FROM notifications.email_outbox WHERE user_id=$1 ORDER BY created_at', [id])).rows;
const mailTo = (id: string) => mail.received.filter((message) => message.to === addressOf(id));
/** The link of the newest message to this person: page and token. */
const linkTo = (address: string) => {
  const text = plainText([...mail.received].reverse().find((message) => message.to === address)!.raw);
  const [, page, token] = text.match(/https:\/\/karmyq\.local\/([a-z-]+)#([0-9a-f]{64})/)!;
  return { page, token };
};
const askReset = (email: string) => auth.post('/auth/password-reset/request').send({ email });
/** Open the live notice stream and say only how it answered: an open one never ends by itself. */
const stream = async (id: string, token: string) => {
  const leave = new AbortController();
  const { status } = await fetch(`${ServiceUrls.NOTIFICATION}/notifications/stream/${id}?access_token=${token}`, { signal: leave.signal });
  leave.abort();
  return { status };
};
const signIn = (email: string, password: string) => auth.post('/auth/login').send({ email, password });

beforeAll(async () => {
  mail = await StubMailServer.start();
});
beforeEach(async () => {
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  mail.answer = () => undefined;
  mail.received.length = 0;
  mail.named.length = 0;
  lease = newLease();
  await lease.check();
  expect(lease.state).toBe('ok');
  expect(lease.current).toBeDefined();
});
afterEach(async () => {
  mail.letGo();
  await lease.stop();
  await q('DELETE FROM requests.help_requests WHERE requester_id = ANY($1)', [people]);
  await q('DELETE FROM auth.users WHERE id = ANY($1)', [people.splice(0)]);
});
afterAll(async () => {
  await mail.stop();
  await servicePool.end();
  await pool.end();
});

describe('does email work?', () => {
  /** What every reader says while email doesn't work: no offer of a link, and nothing queued by anyone. */
  const expectNobodyPromisesEmail = async () => {
    const id = await person({ confirmed: false });
    const [asker, helper] = [await person(), await person()];
    const { match } = await exchange(asker, helper);
    expect(await capability()).toBe(false);
    const reset = await askReset(addressOf(id));
    expect([reset.status, reset.body.error]).toEqual([503, 'EMAIL_UNAVAILABLE']);
    const resend = await auth.post('/auth/email/resend').set('Authorization', bearer(id));
    expect([resend.status, resend.body.error]).toEqual([503, 'EMAIL_UNAVAILABLE']);
    await queueActivityEmail(q, asker, 'offer_received', match);
    expect((await q('SELECT 1 FROM notifications.email_outbox WHERE user_id = ANY($1)', [[id, asker]])).rows).toEqual([]);
  };

  it('yes, while the sender holds its lease; a second process leaves it alone', async () => {
    expect(await capability()).toBe(true);
    const second = newLease();
    await second.check();
    expect([second.state, second.current]).toEqual(['ok', undefined]);
    await second.stop();
    expect(await capability()).toBe(true);
  });

  it.each([
    ['off', { MAIL_ENABLED: '' }, 'off'],
    ['on without SMTP_HOST', { SMTP_HOST: '' }, 'incomplete'],
    ['on with a malformed sender', { MAIL_FROM: 'Karmyq' }, 'incomplete'],
  ])('no, when it is %s', async (_name, changes, state) => {
    await lease.stop();
    lease = newLease(changes);
    await lease.check();
    expect(lease.state).toBe(state);
    await expectNobodyPromisesEmail();
  });

  it('no, when the mail server refuses the password, or has no TLS that we trust', async () => {
    await lease.stop();
    mail.answer = (command) => (command === 'AUTH' ? '535 5.7.8 no' : undefined);
    lease = newLease();
    await lease.check();
    expect(lease.state).toBe('failing');
    await expectNobodyPromisesEmail();
    const tried = mail.connections;
    await lease.check();
    expect(mail.connections).toBe(tried); // a service that is asked again at once may lock the account
    await lease.stop();

    mail.answer = () => undefined;
    lease = new MailLease({ openMail: (given) => openMailConnection(given), readSettings: settings() });
    await lease.check();
    expect(lease.state).toBe('failing');
    expect(await capability()).toBe(false);
  });

  it('no, on the very next request after the sender is gone without a word', async () => {
    const { rows: [{ holder_pid: pid }] } = await q('SELECT holder_pid FROM notifications.mail_state');
    await q('SELECT pg_terminate_backend($1)', [pid]); // what a killed process leaves: a closed connection
    await q('SELECT pg_sleep(0.1)');
    await expectNobodyPromisesEmail();
    expect((await q('SELECT ready FROM notifications.mail_state')).rows).toEqual([{ ready: true }]); // the row alone would lie
  });

  it('yes still, when the mail server closes an idle connection and lets us in again', async () => {
    const before = mail.connections;
    mail.cutAll();
    for (const until = Date.now() + 5000; mail.connections === before && Date.now() < until;) await q('SELECT pg_sleep(0.05)');
    await lease.check();
    expect(mail.connections).toBe(before + 1);
    expect(await capability()).toBe(true);
  });

  it('no, when it closes the connection and refuses us after that', async () => {
    mail.answer = (command) => (command === 'AUTH' ? '535 5.7.8 no' : undefined);
    mail.cutAll();
    for (const until = Date.now() + 5000; (await capability()) && Date.now() < until;) await q('SELECT pg_sleep(0.05)');
    await expectNobodyPromisesEmail();
  });

  it('a mail server that refuses us in the middle ends the promise at once, and the message waits', async () => {
    const [first, second] = [await person(), await person()];
    await askReset(addressOf(first)).expect(202);
    mail.answer = (command) => (command === 'MAIL' ? '550 5.7.1 account closed' : undefined);
    await sendDue(lease);
    expect(lease.current).toBeUndefined();
    expect((await askReset(addressOf(second))).status).toBe(503);
    expect(await outbox(first)).toMatchObject([{ state: 'queued', attempts: 1, last_error: 'service_refused', later: true }]);
  });
});

describe('what a refusal ends', () => {
  const offerTo = async (title: string) => {
    const [asker, helper] = [await person(), await person()];
    const { match } = await exchange(asker, helper, { title });
    await queueActivityEmail(q, asker, 'offer_received', match);
    return asker;
  };

  it('a text that a member wrote and the server refuses costs nobody else, however often', async () => {
    const askers = [await offerTo('FREE PILLS'), await offerTo('FREE PILLS'), await offerTo('FREE PILLS')];
    mail.answer = (command) => (command === 'DATA_END' ? '554 5.7.1 message rejected' : undefined);
    await sendDue(lease);
    for (const asker of askers) expect(await outbox(asker)).toMatchObject([{ state: 'failed', last_error: 'message_refused' }]);
    expect(await capability()).toBe(true);
  });

  it('our own words refused means that email does not work', async () => {
    const id = await person();
    await askReset(addressOf(id)).expect(202);
    mail.answer = (command) => (command === 'DATA_END' ? '550 5.4.5 daily limit' : undefined);
    await sendDue(lease);
    expect(await capability()).toBe(false);
  });

  it('one person refused for a policy costs nobody else, and three in a row end the promise', async () => {
    mail.answer = (command) => (command === 'RCPT' ? '550 5.7.1 not allowed' : undefined);
    for (const promised of [true, true, false]) {
      await askReset(addressOf(await person())).expect(202);
      await sendDue(lease);
      expect(await capability()).toBe(promised);
    }
  });
});

describe('getting back in', () => {
  it('gives the same answer for an address with an account and one without, and queues only for the first', async () => {
    const id = await person();
    const [known, unknown, odd] = [await askReset(` ${addressOf(id).toUpperCase()} `), await askReset('nobody@people.local'), await askReset('not an address')];
    expect([known.status, unknown.status, odd.status]).toEqual([202, 202, 202]);
    const words = ({ body }: any) => ({ success: body.success, data: body.data });
    expect(words(unknown)).toEqual(words(known));
    expect(words(odd)).toEqual(words(known));
    expect(await outbox(id)).toMatchObject([{ kind: 'reset_password', state: 'queued' }]);
    expect((await q("SELECT count(*)::int AS n FROM notifications.email_outbox WHERE state = 'queued'")).rows[0].n).toBe(1);
  });

  it('sets a new password with the link, once, and signs out every session in every service', async () => {
    const id = await person({ confirmed: false });
    const old = (await signIn(addressOf(id), PASSWORD)).body.data;
    await askReset(addressOf(id)).expect(202);
    await sendDue(lease);
    const { page, token } = linkTo(addressOf(id));
    expect(page).toBe('reset-password');
    expect(await outbox(id)).toMatchObject([{ state: 'sent', attempts: 1 }]);

    expect(await stream(id, old.token)).toEqual({ status: 200 }); // it opens until then
    await q('SELECT pg_sleep(1)'); // an ordinary session is older than the second in which the password changes
    const done = await auth.post('/auth/password-reset/complete').send({ token, password: 'a second password' });
    expect(done.status).toBe(200);
    expect(done.body.data).not.toHaveProperty('token'); // no session is made for whoever holds the link
    const again = await auth.post('/auth/password-reset/complete').send({ token, password: 'a third password' });
    expect([again.status, again.body.error]).toEqual([400, 'LINK_INVALID']);

    const headers = { Authorization: `Bearer ${old.token}` };
    const answers = await Promise.all([
      auth.get('/auth/email').set(headers),
      auth.get('/auth/verify').set(headers),
      request(ServiceUrls.COMMUNITY).get('/communities/my').set(headers),
      request(ServiceUrls.REQUEST).get('/requests').set(headers),
      request(ServiceUrls.REPUTATION).get(`/reputation/karma/${id}`).set(headers),
      notification.get(`/notifications/${id}`).set(headers),
      stream(id, old.token),
      request(ServiceUrls.SOCIAL_GRAPH).get(`/paths/${id}`).set(headers),
    ]);
    expect(answers.map(({ status }) => status)).toEqual(answers.map(() => 401));
    expect((await auth.post('/auth/refresh').send({ refreshToken: old.refreshToken })).status).toBe(401);

    expect((await signIn(addressOf(id), PASSWORD)).status).toBe(401);
    const fresh = await signIn(addressOf(id), 'a second password');
    expect(fresh.status).toBe(200);
    // In the same second as the reset, too: and the link reached the address, which confirms it.
    const mine = await auth.get('/auth/email').set('Authorization', `Bearer ${fresh.body.data.token}`);
    expect([mine.status, mine.body.data]).toEqual([200, { email: addressOf(id), confirmed: true }]);
  });

  it('keeps nothing that could be used: no link, token or address in the outbox or in the links table', async () => {
    const id = await person();
    await askReset(addressOf(id)).expect(202);
    await sendDue(lease);
    const { token } = linkTo(addressOf(id));
    const { rows } = await q(
      `SELECT row_to_json(o)::text AS row FROM notifications.email_outbox o WHERE user_id=$1
       UNION ALL SELECT row_to_json(t)::text FROM auth.account_tokens t WHERE user_id=$1`, [id]);
    expect(rows).toHaveLength(2);
    for (const { row } of rows) expect(row).not.toContain(token);
    expect(rows[0].row).not.toContain('@');
    expect((await q('SELECT token_hash FROM auth.account_tokens WHERE user_id=$1', [id])).rows[0].token_hash).toBe(sha256(token));
  });

  it('writes to each spelling of an address that two old accounts hold, and each link says whose it is', async () => {
    const local = randomUUID();
    const [lower, upper] = [`${local}@people.local`, `${local.toUpperCase()}@People.local`];
    await person({ email: lower });
    await person({ email: upper });
    expect((await signIn(upper, PASSWORD)).body.data.user.email).toBe(upper); // the exact spelling still signs in
    await askReset(lower).expect(202);
    await sendDue(lease);
    expect(mail.received.map((message) => message.to).sort()).toEqual([lower, upper].sort());
    for (const { to, raw } of mail.received) expect(plainText(raw)).toContain(`account ${to}`);
  });

  it('knows an address that an old sign-up stored with a space, typed with it or without', async () => {
    const address = `${randomUUID()}@people.local`;
    await person({ email: `${address} ` });
    expect((await signIn(`${address} `, PASSWORD)).status).toBe(200);
    expect((await signIn(address, PASSWORD)).status).toBe(200);
    expect((await auth.post('/auth/register').send({ name: 'Ben', email: address, password: PASSWORD })).status).toBe(409);
    await askReset(address).expect(202);
    await sendDue(lease);
    expect(mail.received.map((message) => message.to)).toEqual([address]);
    expect((await auth.post('/auth/password-reset/complete').send({ token: linkTo(address).token, password: 'a second password' })).status).toBe(200);
    const mine = await auth.get('/auth/email').set('Authorization', `Bearer ${(await signIn(address, 'a second password')).body.data.token}`);
    expect(mine.body.data.confirmed).toBe(true);
  });

  it('sends three in an hour and no more, whatever asks', async () => {
    const id = await person();
    for (let i = 0; i < 5; i += 1) await askReset(addressOf(id)).expect(202);
    expect(await outbox(id)).toHaveLength(3);
    await sendDue(lease);
    expect(mailTo(id)).toHaveLength(3);
    await q("DELETE FROM notifications.email_outbox WHERE user_id=$1", [id]);
    await Promise.all(Array.from({ length: 6 }, () => askReset(addressOf(id)).expect(202))); // all at the same moment
    expect(await outbox(id)).toHaveLength(3);
  });

  it('never writes to a demo account or to an address that can receive nothing', async () => {
    const [demo, nowhere] = [await person({ email: `${randomUUID()}@test.karmyq.com` }), await person({ email: `${randomUUID()}@deleted.invalid` })];
    for (const id of [demo, nowhere]) {
      const { rows: [{ email }] } = await q('SELECT email FROM auth.users WHERE id=$1', [id]);
      await askReset(email).expect(202);
      expect(await outbox(id)).toEqual([]);
      await q("INSERT INTO notifications.email_outbox(user_id,kind) VALUES($1,'confirm_email')", [id]); // a producer that forgot
    }
    await sendDue(lease);
    expect(mail.named).toEqual([]);
    for (const id of [demo, nowhere]) expect(await outbox(id)).toMatchObject([{ state: 'dropped', last_error: 'never_written_to' }]);
  });
});

describe('confirming an address', () => {
  it('a new member gets a link, and the old link is worthless once the address is corrected', async () => {
    const [typo, right] = [`${randomUUID()}@people.local`, `${randomUUID()}@people.local`];
    const joined = await auth.post('/auth/register').send({ name: 'Ben', email: ` ${typo} `, password: PASSWORD });
    expect(joined.status).toBe(201);
    const { token: session, user } = joined.body.data;
    people.push(user.id);
    const member = { Authorization: `Bearer ${session}` };
    await sendDue(lease);
    const wrong = linkTo(typo);
    expect(wrong.page).toBe('confirm-email');

    const change = (body: object) => auth.put('/auth/email').set(member).send(body);
    expect((await change({ email: right, password: 'wrong' })).body.error).toBe('WRONG_PASSWORD');
    const other = await person();
    expect((await change({ email: addressOf(other).toUpperCase(), password: PASSWORD })).body.error).toBe('ADDRESS_TAKEN');
    expect((await change({ email: right, password: PASSWORD })).status).toBe(200);

    expect((await auth.post('/auth/email/confirm').send({ token: wrong.token })).body.error).toBe('LINK_INVALID');
    expect((await auth.get('/auth/email').set(member)).body.data).toEqual({ email: right, confirmed: false });

    await sendDue(lease);
    expect((await auth.post('/auth/email/confirm').send({ token: linkTo(right).token })).status).toBe(200);
    expect((await auth.get('/auth/email').set(member)).body.data).toEqual({ email: right, confirmed: true });
    expect((await change({ email: typo, password: PASSWORD })).body.error).toBe('ADDRESS_CONFIRMED');
    expect((await auth.post('/auth/email/resend').set(member)).status).toBe(202);
    await sendDue(lease);
    expect(mail.received.filter((message) => message.to === right)).toHaveLength(1); // nothing left to confirm
  });

  it('says so when no new link was queued, instead of promising one', async () => {
    const id = await person({ confirmed: false });
    const member = { Authorization: bearer(id) };
    const queued: boolean[] = [];
    for (let i = 0; i < 4; i += 1) queued.push((await auth.post('/auth/email/resend').set(member).expect(202)).body.data.queued);
    expect(queued).toEqual([true, true, true, false]);
    const corrected = await auth.put('/auth/email').set(member).send({ email: `${randomUUID()}@people.local`, password: PASSWORD });
    expect(corrected.body.data).toMatchObject({ confirmed: false, queued: false });
  });

  it('a link for one thing does nothing else, and an expired one is refused', async () => {
    const id = await person({ confirmed: false });
    const link = async (purpose: string, expires = "now() + interval '1 hour'", sentTo = addressOf(id)) => {
      const raw = randomBytes(32).toString('hex');
      await q(`INSERT INTO auth.account_tokens(user_id,purpose,token_hash,email,expires_at) VALUES($1,$2,$3,$4,${expires})`,
        [id, purpose, sha256(raw), sentTo]);
      return raw;
    };
    const confirm = (token: string) => auth.post('/auth/email/confirm').send({ token });
    expect((await confirm(await link('reset_password'))).status).toBe(400);
    expect((await confirm(await link('confirm_email', "now() - interval '1 second'"))).status).toBe(400);
    expect((await confirm('0'.repeat(64))).body.error).toBe('LINK_INVALID');
    // One that went to another address proves nothing about this one.
    const elsewhere = [undefined, `other-${addressOf(id)}`] as const;
    expect((await confirm(await link('confirm_email', ...elsewhere))).status).toBe(400);
    const token = await link('reset_password', ...elsewhere);
    expect((await auth.post('/auth/password-reset/complete').send({ token, password: 'a second password' })).status).toBe(200);
    expect((await q('SELECT email_confirmed_at FROM auth.users WHERE id=$1', [id])).rows[0].email_confirmed_at).toBeNull();
    expect((await confirm(await link('confirm_email'))).status).toBe(200);
  });

  it('a demo account keeps its address', async () => {
    const id = await person({ confirmed: false, email: `${randomUUID()}@test.karmyq.com` });
    const res = await auth.put('/auth/email').set('Authorization', bearer(id)).send({ email: 'me@people.local', password: PASSWORD });
    expect([res.status, res.body.error]).toEqual([403, 'SIMULATED_ACCOUNT']);
  });
});

describe('email about an exchange', () => {
  const offerMade = async (title?: string, directed?: boolean) => {
    const [asker, helper] = [await person({ name: 'Ada' }), await person({ name: 'Ben\r\nBcc: x@y.z' })];
    const made = await exchange(asker, helper, { title, directed });
    await queueActivityEmail(q, asker, 'offer_received', made.match);
    return { asker, helper, ...made };
  };

  it('names the other person and the ask, links to it, and can be switched off in one press', async () => {
    const { asker, ask, match } = await offerMade('Carry a sofa');
    await queueActivityEmail(q, asker, 'offer_received', match); // a job that runs twice
    await sendDue(lease);
    expect(mailTo(asker)).toHaveLength(1);
    const [{ raw, from }] = mailTo(asker);
    expect(from).toBe('hello@karmyq.local');
    expect(raw.slice(0, raw.indexOf('\r\n\r\n'))).not.toMatch(/^bcc:/im);
    const text = plainText(raw);
    expect(text).toContain('Ben Bcc: x@y.z offered to help with “Carry a sofa”.');
    expect(text).toContain(`${SITE}/requests/${ask}`);
    const key = text.match(/email-off#([0-9a-f-]{36})/)![1];
    expect(header(raw, 'List-Unsubscribe')).toBe(`<${SITE}/api/notifications/email-off?key=${key}>`);
    expect(header(raw, 'List-Unsubscribe-Post')).toBe('List-Unsubscribe=One-Click');

    // Opening the address changes nothing. Posting to it does, with the body a mail program sends, and it never tells.
    const wanted = async () => (await q('SELECT email_enabled FROM notifications.global_preferences WHERE user_id=$1', [asker])).rows[0].email_enabled;
    await notification.get(`/notifications/email-off?key=${key}`);
    expect(await wanted()).toBe(true);
    const press = (value: string) => notification.post(`/notifications/email-off?key=${value}`).type('form').send('List-Unsubscribe=One-Click');
    const [pressed, unknown, malformed] = [await press(key), await press(randomUUID()), await press('x')];
    expect([pressed.status, unknown.status, malformed.status]).toEqual([200, 200, 200]);
    expect(unknown.body.data).toEqual(pressed.body.data);
    expect(await wanted()).toBe(false);
  });

  it('calls a private ask private, and says nothing about what it is', async () => {
    const { asker } = await offerMade('Borrow the blue ladder', true);
    await sendDue(lease);
    const [{ raw }] = mailTo(asker);
    expect(plainText(raw)).toContain('offered to help with your private ask.');
    expect(plainText(raw)).not.toContain('ladder');
  });

  it('is written for the person who reads it: the one who asked, and the one who helps', async () => {
    const [asker, helper] = [await person({ name: 'Ada' }), await person({ name: 'Ben' })];
    const { match } = await exchange(asker, helper, { status: 'matched' });
    for (const id of [asker, helper]) await queueActivityEmail(q, id, 'offer_accepted', match);
    await sendDue(lease);
    expect(plainText(mailTo(asker)[0].raw)).toContain('Ben agreed to help with “Carry a sofa”.');
    expect(plainText(mailTo(helper)[0].raw)).toContain('Ada accepted your offer to help with “Carry a sofa”.');
  });

  it.each([
    ['the offer is withdrawn', ({ match }: any) => q("UPDATE requests.matches SET status='cancelled' WHERE id=$1", [match]), 'no_longer_true'],
    ['the ask is gone', ({ ask }: any) => q('DELETE FROM requests.help_requests WHERE id=$1', [ask]), 'no_longer_true'],
    ['they switch email off, though an event row says on', async ({ asker }: any) => {
      await q('INSERT INTO notifications.global_preferences(user_id,email_enabled) VALUES($1,FALSE) ON CONFLICT (user_id) DO UPDATE SET email_enabled=FALSE', [asker]);
      await q("INSERT INTO notifications.preferences(user_id,event_type,email_enabled) VALUES($1,'match_created',TRUE)", [asker]);
    }, 'switched_off'],
    ['they switch this kind off', ({ asker }: any) => q("INSERT INTO notifications.preferences(user_id,event_type,email_enabled) VALUES($1,'offer_received',FALSE)", [asker]), 'switched_off'],
    ['their address is no longer confirmed', ({ asker }: any) => q('UPDATE auth.users SET email_confirmed_at=NULL WHERE id=$1', [asker]), 'not_confirmed'],
  ])('is dropped when %s before it goes', async (_name, change, why) => {
    const made = await offerMade();
    await change(made);
    await sendDue(lease);
    expect(mail.named).toEqual([]);
    expect(await outbox(made.asker)).toMatchObject([{ state: 'dropped', last_error: why }]);
  });

  it('is never queued for someone who has not confirmed an address, or who switched it off', async () => {
    const [asker, helper, quiet] = [await person({ confirmed: false }), await person(), await person()];
    await q('INSERT INTO notifications.global_preferences(user_id,email_enabled) VALUES($1,FALSE)', [quiet]);
    const { match } = await exchange(asker, helper);
    for (const id of [asker, quiet]) await queueActivityEmail(q, id, 'offer_received', match);
    expect([...await outbox(asker), ...await outbox(quiet)]).toEqual([]);
  });

  it('is queued with its notice or not at all, and neither switch turns the other off', async () => {
    const [asker, helper] = [await person(), await person()];
    const { ask, match } = await exchange(asker, helper);
    await q('INSERT INTO notifications.global_preferences(user_id,in_app_enabled) VALUES($1,FALSE)', [asker]);
    const notice = {
      user_id: asker, type: 'match_created' as const, actor_id: helper,
      data: { match_id: match, request_id: ask, request_title: 'Carry a sofa', responder_name: 'Ben' },
    };
    expect(await createNotification({ ...notice, email: { kind: 'offer_received', subject_id: match } })).toBeNull();
    expect(await outbox(asker)).toHaveLength(1);

    await q('DELETE FROM notifications.email_outbox WHERE user_id=$1', [asker]);
    await q('UPDATE notifications.global_preferences SET in_app_enabled=TRUE WHERE user_id=$1', [asker]);
    await expect(createNotification({ ...notice, email: { kind: 'no_such_kind' as any, subject_id: match } })).rejects.toThrow();
    expect((await q('SELECT 1 FROM notifications.notifications WHERE user_id=$1', [asker])).rows).toEqual([]);
  });
});

describe('sending', () => {
  const queued = async (kind = 'reset_password', changes = {}) => {
    const id = await person(changes);
    await q('INSERT INTO notifications.email_outbox(user_id,kind) VALUES($1,$2)', [id, kind]);
    return id;
  };

  it.each([
    ['refused for good', '550 5.1.1 no such person', { state: 'failed', last_error: 'address_refused' }],
    ['refused for now', '451 4.2.0 try later', { state: 'queued', last_error: 'address_deferred', later: true }],
  ])('an address that is %s costs nobody else', async (_name, answer, outcome) => {
    const [refused, fine] = [await queued(), await queued()];
    mail.answer = (command) => (command === 'RCPT' && mail.named[mail.named.length - 1] === addressOf(refused) ? answer : undefined);
    await sendDue(lease);
    expect(await outbox(refused)).toMatchObject([outcome]);
    expect(await outbox(fine)).toMatchObject([{ state: 'sent' }]);
    expect(await capability()).toBe(true);
  });

  it('takes back what a stopped sender left, and sends it once', async () => {
    const id = await queued();
    await q("UPDATE notifications.email_outbox SET state='sending', claimed_at=now() - interval '11 minutes' WHERE user_id=$1", [id]);
    await sendDue(lease);
    expect(mailTo(id)).toHaveLength(0); // it may still be in the other sender's hands
    await tidy(q);
    await sendDue(lease);
    await sendDue(lease);
    expect(mailTo(id)).toHaveLength(1);
  });

  it('gives up on a message that nobody waits for any more', async () => {
    const [reset, offer] = [await queued(), await person()];
    await q("UPDATE notifications.email_outbox SET created_at=now() - interval '31 minutes' WHERE user_id=$1", [reset]);
    await q("INSERT INTO notifications.email_outbox(user_id,kind,subject_id,created_at) VALUES($1,'offer_received',$2,now() - interval '23 hours')", [offer, randomUUID()]);
    await tidy(q);
    expect(await outbox(reset)).toMatchObject([{ state: 'failed', last_error: 'too_old' }]);
    expect(await outbox(offer)).toMatchObject([{ state: 'queued' }]);
  });

  it("promises only what the day's limit has room for, and keeps a share of it for resets", async () => {
    await q('DELETE FROM notifications.email_outbox');
    await lease.stop();
    lease = newLease({ MAIL_DAILY_LIMIT: '5' });
    await lease.check();
    const queue = async (kind: string, id: string) =>
      (await q('SELECT notifications.queue_email($1, $2) AS queued', [id, kind])).rows[0].queued;
    const unconfirmed = await Promise.all(Array.from({ length: 6 }, () => person({ confirmed: false })));
    expect((await Promise.all(unconfirmed.map((id) => queue('confirm_email', id)))).filter(Boolean)).toHaveLength(4); // 80 percent of five
    expect(await capabilities()).toEqual({ reset_password: true, confirm_email: false });
    await auth.post('/auth/email/resend').set('Authorization', bearer(unconfirmed[0])).expect(503);

    // Everyone asks for the last place at the same moment: one gets it, and the next is told that there is none.
    const locked = await Promise.all(Array.from({ length: 4 }, () => person()));
    const answers = await Promise.all(locked.map((id) => askReset(addressOf(id))));
    expect(answers.map(({ status }) => status).sort()).toEqual([202, 503, 503, 503]);
    const promised = locked[answers.findIndex(({ status }) => status === 202)];
    expect(await outbox(promised)).toHaveLength(1);
    expect(await capabilities()).toEqual({ reset_password: false, confirm_email: false });
    for (const address of [addressOf(locked[0]), 'nobody@people.local']) await askReset(address).expect(503); // the same for every address

    await sendDue(lease);
    expect(mail.received).toHaveLength(5); // what was promised was sent
    expect((await q("SELECT 1 FROM notifications.email_outbox WHERE state <> 'sent'")).rows).toEqual([]);
    await q("UPDATE notifications.email_outbox SET sent_at = sent_at - interval '25 hours'");
    expect(await capabilities()).toEqual({ reset_password: true, confirm_email: true });
  });

  it('someone who corrects an address while a notice for them is stored: both finish', async () => {
    const [asker, helper] = [await person({ confirmed: true }), await person()];
    const { match } = await exchange(asker, helper);
    const late = crossing(pool, async (client) => { // as PUT /auth/email does it: the account row, then the queue
      await client.query('SELECT 1 FROM auth.users WHERE id=$1 FOR UPDATE', [asker]);
    }, () => queueActivityEmail(q, asker, 'offer_received', match), {
      meanwhile: async () => {
        const { rows } = await q("SELECT 1 FROM pg_locks WHERE locktype='advisory' AND classid=164 AND objid=2 AND granted");
        expect(rows).toEqual([]); // whoever waits for the account doesn't hold up the queue
      },
    });
    await late;
    expect(await outbox(asker)).toHaveLength(1);
  });
});

describe('the delivery gate', () => {
  /** What a deletion or a block does first. */
  const lockAccount = (id: string) => q('SELECT id FROM auth.users WHERE id=$1 FOR UPDATE', [id]);
  const waiting = async () => (await q('SELECT 1 FROM pg_stat_activity WHERE cardinality(pg_blocking_pids(pid)) > 0')).rows.length > 0;
  const until = async (check: () => Promise<boolean> | boolean) => {
    for (const end = Date.now() + 5000; !(await check());) {
      if (Date.now() > end) throw new Error('It never happened');
      await q('SELECT pg_sleep(0.02)');
    }
  };

  it('holds its locks until the mail server has taken the message, for both people', async () => {
    const [asker, helper] = [await person(), await person()];
    const { match } = await exchange(asker, helper);
    await queueActivityEmail(q, asker, 'offer_received', match);
    mail.answer = (command) => (command === 'DATA_END' ? 'hang' : undefined);
    const sending = sendDue(lease);
    await until(() => mail.named.length === 1);
    const order: string[] = [];
    const changes = [asker, helper].map((id) => lockAccount(id).then(() => order.push('changed')));
    await until(waiting);
    expect(order).toEqual([]); // the message is in the server's hands, and it hasn't answered
    mail.answer = () => undefined;
    mail.letGo();
    await sending;
    await Promise.all(changes);
    expect(mailTo(asker)).toHaveLength(1);
  });

  it('a check of the connection waits for the message under way, and does not spoil it', async () => {
    const id = await person();
    await askReset(addressOf(id)).expect(202);
    for (const moment of ['MAIL', 'RCPT', 'DATA', 'DATA_END']) {
      mail.answer = (command) => (command === moment ? 'hang' : undefined);
      const sending = sendDue(lease);
      await q('SELECT pg_sleep(0.1)');
      const checking = lease.check();
      await q('SELECT pg_sleep(0.1)');
      mail.answer = () => undefined;
      mail.letGo();
      await Promise.all([sending, checking]);
      expect((await outbox(id)).map((row) => row.state)).toEqual(['sent']);
      await q("UPDATE notifications.email_outbox SET state='queued', sent_at=NULL, next_attempt_at=now() WHERE user_id=$1", [id]);
    }
    expect(mailTo(id)).toHaveLength(4);
    for (const { raw } of mailTo(id)) expect(raw).not.toMatch(/^RSET/m);
  });

  it('an offer that is withdrawn waits for the email about it, and none leaves after it', async () => {
    const [asker, helper] = [await person(), await person()];
    const { match } = await exchange(asker, helper);
    await queueActivityEmail(q, asker, 'offer_received', match);
    mail.answer = (command) => (command === 'DATA_END' ? 'hang' : undefined);
    const sending = sendDue(lease);
    await until(() => mail.named.length === 1);
    const order: string[] = [];
    const withdrawn = q("UPDATE requests.matches SET status='rejected' WHERE id=$1", [match]).then(() => order.push(`withdrawn, ${mailTo(asker).length} sent`));
    await until(waiting);
    expect(order).toEqual([]);
    mail.answer = () => undefined;
    mail.letGo();
    await Promise.all([sending, withdrawn]);
    expect(order).toEqual(['withdrawn, 1 sent']);

    const second = await exchange(asker, helper);
    await queueActivityEmail(q, asker, 'offer_received', second.match);
    await crossing(pool, (client) => client.query("UPDATE requests.matches SET status='rejected' WHERE id=$1", [second.match]), () => sendDue(lease));
    expect(mailTo(asker)).toHaveLength(1);
    expect((await outbox(asker)).map((row) => row.last_error)).toContain('no_longer_true');
  });

  it('a press of the off link waits for an email that is leaving, and none leaves after it', async () => {
    const [asker, helper] = [await person(), await person()];
    const { match } = await exchange(asker, helper);
    await queueActivityEmail(q, asker, 'offer_received', match);
    await q('INSERT INTO notifications.global_preferences(user_id) VALUES($1) ON CONFLICT DO NOTHING', [asker]);
    const { rows: [{ email_off_key: key }] } = await q('SELECT email_off_key FROM notifications.global_preferences WHERE user_id=$1', [asker]);
    mail.answer = (command) => (command === 'DATA_END' ? 'hang' : undefined);
    const sending = sendDue(lease);
    await until(() => mail.named.length === 1);
    const order: string[] = [];
    const off = notification.post(`/notifications/email-off?key=${key}`).then(() => order.push(`off, ${mailTo(asker).length} sent`));
    await until(waiting);
    expect(order).toEqual([]);
    mail.answer = () => undefined;
    mail.letGo();
    await Promise.all([sending, off]);
    expect(order).toEqual(['off, 1 sent']);

    // The other way round: the press came first, and the email that waited for it isn't sent.
    await q("UPDATE notifications.email_outbox SET state='queued', sent_at=NULL, next_attempt_at=now() WHERE user_id=$1", [asker]);
    await q('UPDATE notifications.global_preferences SET email_enabled=TRUE WHERE user_id=$1', [asker]);
    await crossing(pool, (client) => client.query('UPDATE notifications.global_preferences SET email_enabled=FALSE WHERE email_off_key=$1', [key]),
      () => sendDue(lease));
    expect(mailTo(asker)).toHaveLength(1);
    expect(await outbox(asker)).toMatchObject([{ state: 'dropped', last_error: 'switched_off' }]);
  });

  it('sends nothing once the other change has committed', async () => {
    const [asker, helper] = [await person(), await person()];
    const { match } = await exchange(asker, helper);
    await queueActivityEmail(q, asker, 'offer_received', match);
    await crossing(pool, async (client) => {
      await client.query('SELECT 1 FROM auth.users WHERE id=$1 FOR UPDATE', [helper]);
      await client.query('DELETE FROM requests.matches WHERE id=$1', [match]);
      await client.query('DELETE FROM auth.users WHERE id=$1', [helper]);
    }, () => sendDue(lease));
    expect(mail.named).toEqual([]);
    expect(await outbox(asker)).toMatchObject([{ state: 'dropped' }]);
  });

  it('cuts off a mail server that hangs after ten seconds, and the locks go with it', async () => {
    const id = await person();
    await askReset(addressOf(id)).expect(202);
    mail.answer = (command) => (command === 'DATA_END' ? 'hang' : undefined);
    const started = Date.now();
    const sending = sendDue(lease);
    await until(() => mail.named.length === 1);
    mail.answer = () => undefined;
    await lockAccount(id);
    expect(Date.now() - started).toBeGreaterThan(HAND_OVER_MS - 500);
    expect(Date.now() - started).toBeLessThan(HAND_OVER_MS + 2500);
    await sending;
    expect(mail.received).toEqual([]);
    expect(await outbox(id)).toMatchObject([{ state: 'queued', last_error: 'took_too_long' }]);
    expect((await q('SELECT 1 FROM auth.account_tokens WHERE user_id=$1', [id])).rows).toHaveLength(1); // the message may have arrived
  });

  it.each(['live', 'chat', 'push'] as const)('%s: waits for the change before it, and then shows nothing', async (channel) => {
    const [reader, writer] = [await person(), await person()];
    const shown: string[] = [];
    const tell = () => deliver(pool, { channel, recipient: reader, actor: writer, load: async () => 'hello' }, (words) => { shown.push(words); });
    expect(await tell()).toBe(true);
    expect(await crossing(pool, (client) => client.query('DELETE FROM auth.users WHERE id=$1', [writer]), tell)).toBe(false);
    expect(shown).toEqual(['hello']);
  });
});
