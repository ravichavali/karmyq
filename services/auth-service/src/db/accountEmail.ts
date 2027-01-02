import { neverWriteTo } from '@karmyq/shared';
import { query } from '../database/db';
import type { TxQuery } from '../utils/session';

export type AccountEmailKind = 'confirm_email' | 'reset_password';

/**
 * At most this many of one kind for one person in an hour, to whatever address. A reset reaches it quietly, because saying
 * so would tell a stranger something. Members are told about their own confirmation link.
 */
const PER_HOUR = 3;

const db: TxQuery = query;

/** An address as it is compared: in any case, and without the spaces that an old phone sign-up may have stored. Indexed. */
export const COMPARED = 'lower(btrim(email))';

/** Two requests for one address, compared as above, take turns until the transaction ends. */
export async function withAddressLock(q: TxQuery, address: string): Promise<void> {
  await q("SELECT pg_advisory_xact_lock(hashtextextended('account-address:' || lower(btrim($1)), 0))", [address]);
}

/** The account that signs in with this address: the exact spelling, or any case when only one account has it. */
export async function findAccountByAddress(typed: string) {
  const address = typed.trim();
  const { rows } = await db(
    `SELECT id, email, password_hash FROM auth.users WHERE ${COMPARED} = lower($1)`,
    [address]
  );
  return rows.find((row: any) => row.email === typed) ?? rows.find((row: any) => row.email === address) ?? (rows.length === 1 ? rows[0] : undefined);
}

/** notifications.mail_ready() is the only answer to "does email work". auth-service holds no mail setting to guess from. */
export async function mailReady(): Promise<boolean> {
  return (await db('SELECT notifications.mail_ready() AS ready')).rows[0].ready;
}

// Whoever `who` picks gets a row, if email works and they haven't had their share. One statement, so nothing is queued
// for a sender that has just stopped, and a request does the same work whether or not it finds anyone.
const queueWhere = (who: string) => `
  INSERT INTO notifications.email_outbox (user_id, kind)
  SELECT account.id, $1 FROM auth.users AS account
  WHERE ${who} AND notifications.mail_ready()
    AND (SELECT count(*) FROM notifications.email_outbox AS earlier
         WHERE earlier.user_id = account.id AND earlier.kind = $1
           AND earlier.created_at > now() - interval '1 hour') < ${PER_HOUR}`;

/** Queue a message for one account, and say whether one was. The caller may be inside the transaction that makes it. */
export async function queueAccountEmail(q: TxQuery, kind: AccountEmailKind, userId: string): Promise<boolean> {
  return (await q(`${queueWhere('account.id = $2')} RETURNING id`, [kind, userId])).rows.length > 0;
}

/** One message for each account that has this address in any case, sent to the spelling that the account holds. */
export async function queueReset(typed: string): Promise<void> {
  const address = typed.trim();
  await db(queueWhere('lower(btrim(account.email)) = lower($2) AND NOT $3::boolean'),
    ['reset_password', address, neverWriteTo(address)]);
}
