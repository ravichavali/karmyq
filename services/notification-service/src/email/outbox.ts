import type { Query } from '@karmyq/shared';
import { allowsActivityEmail } from '../services/preferences';
import type { ActivityKind, EmailKind, OutboxRow } from './messages';

/** How long a message is worth sending: nobody waits half an hour for a reset, and a day-old offer is old news. */
const WORTH_SENDING = { confirm_email: '30 minutes', reset_password: '30 minutes', other: '24 hours' };
/** Of one account kind to one person in an hour. auth-service queues no more; this holds however they were queued. */
const ACCOUNT_KIND_PER_HOUR = 3;
/** Everything but a reset may use this share of the day's limit, so that nothing but resets can block a reset. */
const SHARE_BEFORE_RESETS = 0.8;
const KEEP_DONE = '30 days';

/**
 * Queue an activity email in the transaction that stores its notice. Nothing is written when email doesn't work, when
 * the member hasn't confirmed an address or has switched this off, or when they already have this one.
 */
export async function queueActivityEmail(q: Query, userId: string, kind: ActivityKind, subjectId: string): Promise<void> {
  if (!(await allowsActivityEmail(q, userId, kind))) return;
  await q(
    `INSERT INTO notifications.email_outbox (user_id, kind, subject_id)
     SELECT id, $2, $3 FROM auth.users
     WHERE id = $1 AND email_confirmed_at IS NOT NULL AND notifications.mail_ready()
     ON CONFLICT (user_id, kind, subject_id) WHERE subject_id IS NOT NULL DO NOTHING`,
    [userId, kind, subjectId]
  );
}

/** Take back what a stopped sender left behind, and give up on what is too old to send. */
export async function tidy(q: Query): Promise<void> {
  await q(`UPDATE notifications.email_outbox SET state = 'queued', claimed_at = NULL
           WHERE state = 'sending' AND claimed_at < now() - interval '10 minutes'`);
  await q(
    `UPDATE notifications.email_outbox SET state = 'failed', last_error = 'too_old'
     WHERE state = 'queued' AND created_at < now() - (CASE kind
       WHEN 'confirm_email' THEN $1 WHEN 'reset_password' THEN $2 ELSE $3 END)::interval`,
    [WORTH_SENDING.confirm_email, WORTH_SENDING.reset_password, WORTH_SENDING.other]
  );
  await q(`DELETE FROM notifications.email_outbox
           WHERE state IN ('sent', 'failed', 'dropped') AND created_at < now() - $1::interval`, [KEEP_DONE]);
  await q("DELETE FROM auth.account_tokens WHERE expires_at < now() - interval '1 day'");
}

/** The next message that the day's limit allows, resets first. Claimed in one statement, so no two senders take one row. */
export async function claimNext(q: Query, dailyLimit: number): Promise<(OutboxRow & { attempts: number }) | undefined> {
  const { rows: [{ sent }] } = await q(
    "SELECT count(*)::int AS sent FROM notifications.email_outbox WHERE sent_at > now() - interval '24 hours'");
  if (sent >= dailyLimit) return undefined;
  const { rows } = await q(
    `UPDATE notifications.email_outbox SET state = 'sending', claimed_at = now(), attempts = attempts + 1
     WHERE id = (
       SELECT id FROM notifications.email_outbox
       WHERE state = 'queued' AND next_attempt_at <= now() AND ($1 OR kind = 'reset_password')
       ORDER BY (kind = 'reset_password') DESC, next_attempt_at LIMIT 1
       FOR UPDATE SKIP LOCKED)
     RETURNING id, user_id, kind, subject_id, attempts`,
    [sent < Math.floor(dailyLimit * SHARE_BEFORE_RESETS)]
  );
  return rows[0];
}

/** Has this person had their share of this account kind within the hour? */
export async function hadEnough(q: Query, row: OutboxRow): Promise<boolean> {
  const { rows: [{ had }] } = await q(
    `SELECT count(*)::int AS had FROM notifications.email_outbox
     WHERE user_id = $1 AND kind = $2 AND sent_at > now() - interval '1 hour'`,
    [row.user_id, row.kind]
  );
  return had >= ACCOUNT_KIND_PER_HOUR;
}

export type Outcome = { state: 'sent' } | { state: 'dropped' | 'failed'; code: string } | { state: 'queued'; code: string };

export async function finish(q: Query, row: { id: string; attempts: number }, outcome: Outcome): Promise<void> {
  // A retry waits a minute, then two, four, up to an hour. `tidy` ends it when the message is too old.
  const waitMinutes = Math.min(2 ** (row.attempts - 1), 60);
  await q(
    `UPDATE notifications.email_outbox
     SET state = $2, last_error = $3, claimed_at = NULL,
         sent_at = CASE WHEN $2 = 'sent' THEN now() END,
         next_attempt_at = CASE WHEN $2 = 'queued' THEN now() + make_interval(mins => $4) ELSE next_attempt_at END
     WHERE id = $1 AND state = 'sending'`,
    [row.id, outcome.state, 'code' in outcome ? outcome.code : null, waitMinutes]
  );
}

export type { EmailKind };
