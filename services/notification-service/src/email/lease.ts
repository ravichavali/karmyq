import { Client } from 'pg';
import pool from '../database/db';
import { MailConnection, MailFailure, openMailConnection } from './connection';
import { MailSettings, readMailSettings } from './settings';

/** notifications.mail_ready() looks for this lock, held by the connection that mail_state names. */
const LOCK = [164, 1];
const CHECK_EVERY_MS = 30_000;
const RECONNECT_WITHIN_MS = 10_000;
/** After a refusal that isn't about one recipient, wait before email is offered again: a minute, doubling to an hour. */
const WAIT_MS = { first: 60_000, most: 60 * 60_000 };

/** End a database connection, and with it the lease, without waiting for an answer that may never come. */
async function closeNow(db: Client): Promise<void> {
  let timer: NodeJS.Timeout | undefined;
  await Promise.race([
    db.end().catch(() => undefined),
    new Promise((resolve) => { timer = setTimeout(resolve, 2000); }),
  ]);
  clearTimeout(timer);
  (db as any).connection?.stream?.destroy();
}

export type MailHealth = 'off' | 'incomplete' | 'failing' | 'ok';

/**
 * Does email work? (Sprint 164.) The answer is a lease that the working sender holds: an advisory lock on a database
 * connection of its own, taken only with complete settings and an open, signed-in connection to the mail server.
 * notifications.mail_ready() asks whether that lock is held now. When this process stops for any reason its database
 * connection ends, and the lease with it, so nobody is promised an email that nobody can send.
 */
export class MailLease {
  private held?: { db: Client; mail: MailConnection; settings: MailSettings };
  private health: MailHealth = 'off';
  private refusals = 0;
  private notBefore = 0;
  private turn: Promise<unknown> = Promise.resolve();
  private timer?: NodeJS.Timeout;
  private stopped = false;
  private noted?: string;

  constructor(private readonly deps = { openMail: openMailConnection, readSettings: readMailSettings }) {}

  /** What this process can say, for GET /health. Another process that holds the lease makes it `ok` too. */
  get state(): MailHealth { return this.health; }

  /** The connection to send on, or undefined when this process isn't the sender. */
  get current() { return this.held; }

  start(): void {
    void this.check();
    this.timer = setInterval(() => void this.check(), CHECK_EVERY_MS);
    this.timer.unref();
  }

  async stop(): Promise<void> {
    this.stopped = true;
    clearInterval(this.timer);
    await this.inTurn(() => this.release('off'));
  }

  /** Take the lease if it can be had, or make sure that it still deserves to be held. One at a time; never throws. */
  async check(): Promise<void> {
    await this.inTurn(async () => {
      if (this.stopped) return;
      const config = this.deps.readSettings();
      if (config.state !== 'set') {
        if (config.state === 'incomplete' && this.health !== 'incomplete') {
          console.error(`Email is on, but these settings are missing or malformed: ${config.problems.join(', ')}`);
        }
        return this.release(config.state);
      }
      if (this.held) return this.renew();
      if (Date.now() >= this.notBefore) await this.take(config.settings);
    }).catch(() => undefined); // inTurn has said what went wrong
  }

  /** The mail service refused us, or the connection broke and won't come back: nobody may be promised an email. */
  giveUp(failure: MailFailure): Promise<void> {
    return this.inTurn(async () => {
      this.waitAfter(failure);
      await this.release('failing', failure.code);
    });
  }

  /** A service that refuses us, at the door or in the middle, isn't asked again at once: it may lock the account for that. */
  private waitAfter(failure: unknown): void {
    if (!(failure instanceof MailFailure) || failure.about === 'connection') return;
    this.notBefore = Date.now() + Math.min(WAIT_MS.first * 2 ** this.refusals, WAIT_MS.most);
    this.refusals += 1;
  }

  /** A mail server may close a connection that is idle. One new connection, within ten seconds, keeps the lease. */
  reconnect(): Promise<boolean> {
    return this.inTurn(() => this.openAgain());
  }

  messageSent(): void { this.refusals = 0; }

  private inTurn<T>(run: () => Promise<T>): Promise<T> {
    const turn = this.turn.then(run, run);
    this.turn = turn.catch((error) => console.error('Mail lease:', error));
    return turn;
  }

  private async renew(): Promise<void> {
    const { db, mail } = this.held!;
    try {
      await mail.test();
    } catch {
      mail.destroy();
      if (!(await this.openAgain())) return;
    }
    // On the lease's own connection: if that is gone, so is the lease. It says who holds the lease each time, because a
    // demo reset empties the table while it is held.
    await this.declare(db).catch(() => this.release('failing', 'database_lost'));
  }

  private async openAgain(): Promise<boolean> {
    if (!this.held) return false;
    if (this.held.mail.isOpen()) return true;
    let timer: NodeJS.Timeout | undefined;
    const opening = this.deps.openMail(this.held.settings);
    try {
      const mail = await Promise.race([
        opening,
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new MailFailure('connection', 'connection_lost')), RECONNECT_WITHIN_MS);
        }),
      ]);
      if (!this.held) { mail.destroy(); return false; }
      this.hold(this.held.db, mail, this.held.settings);
      return true;
    } catch (error) {
      opening.then((late) => late.destroy(), () => undefined);
      this.waitAfter(error);
      await this.release('failing', error instanceof MailFailure ? error.code : 'connection_lost');
      return false;
    } finally {
      clearTimeout(timer);
    }
  }

  private async take(settings: MailSettings): Promise<void> {
    let mail: MailConnection | undefined;
    let db: Client | undefined;
    try {
      // Another process is the sender already: nothing to open.
      if ((await pool.query('SELECT notifications.mail_ready() AS taken')).rows[0].taken) {
        this.health = 'ok';
        return;
      }
      mail = await this.deps.openMail(settings);
      db = new Client({ connectionString: process.env.DATABASE_URL, keepAlive: true, connectionTimeoutMillis: 5000 });
      db.on('error', () => void this.lostDatabase(db!));
      await db.connect();
      // If this machine vanishes without closing anything, the server notices within half a minute and frees the lock.
      await db.query('SET tcp_keepalives_idle = 10; SET tcp_keepalives_interval = 5; SET tcp_keepalives_count = 3');
      const { rows: [{ taken }] } = await db.query('SELECT pg_try_advisory_lock($1, $2) AS taken', LOCK);
      if (!taken) {
        mail.destroy();
        await closeNow(db);
        this.health = 'ok';
        return;
      }
      this.hold(db, mail, settings);
      await this.declare(db);
      this.health = 'ok';
      console.log('Email works: this process is the sender');
    } catch (error) {
      mail?.destroy();
      this.waitAfter(error);
      const code = error instanceof MailFailure ? error.code : 'database_lost';
      if (this.held) return this.release('failing', code);
      if (db) await closeNow(db);
      if (this.health !== 'failing') console.error(`Email doesn't work: ${code}`);
      this.health = 'failing';
      await this.note('failing', code);
    }
  }

  private hold(db: Client, mail: MailConnection, settings: MailSettings): void {
    this.held = { db, mail, settings };
    mail.onLost = () => { if (this.held?.mail === mail) void this.reconnect().catch(() => undefined); };
  }

  private async declare(db: Client): Promise<void> {
    this.noted = undefined;
    await db.query(
      `INSERT INTO notifications.mail_state (singleton, ready, reason, holder_pid, daily_limit, checked_at)
       VALUES (TRUE, TRUE, 'ok', pg_backend_pid(), $1, now())
       ON CONFLICT (singleton) DO UPDATE SET ready = TRUE, reason = 'ok', holder_pid = pg_backend_pid(), daily_limit = $1, checked_at = now()`,
      [this.held!.settings.dailyLimit]
    );
  }

  private async lostDatabase(db: Client): Promise<void> {
    if (this.held?.db !== db) return;
    console.error("Email doesn't work: the lease's database connection was lost");
    this.held.mail.destroy();
    this.held = undefined;
    this.health = 'failing';
  }

  /** The lease first, then the explanation: a reader must never find the promise after the ability is gone. */
  private async release(state: MailHealth, reason: string = state): Promise<void> {
    const held = this.held;
    this.held = undefined;
    if (held) {
      held.mail.destroy();
      await closeNow(held.db);
      console.error(`Email stopped: ${reason}`);
    }
    this.health = state;
    await this.note(state, reason);
  }

  /** For people who read the row. It changes nothing while another process holds the lease. */
  private async note(state: MailHealth, reason: string): Promise<void> {
    const words = reason === state ? state : `${state}: ${reason}`;
    if (this.noted === words) return;
    this.noted = words;
    await pool.query(
      `INSERT INTO notifications.mail_state (singleton, ready, reason, holder_pid, checked_at)
       SELECT TRUE, FALSE, $1, NULL, now() WHERE NOT notifications.mail_ready()
       ON CONFLICT (singleton) DO UPDATE SET ready = FALSE, reason = $1, holder_pid = NULL, checked_at = now()
       WHERE NOT notifications.mail_ready()`,
      [words]
    ).catch((error) => console.error('Could not note the mail state:', error));
  }
}
