import { neverWriteTo } from '@karmyq/shared';
import { query } from '../database/db';
import type { TxQuery } from '../utils/session';

export type AccountEmailKind = 'confirm_email' | 'reset_password';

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

/** Can this kind be sent now? notifications.can_mail() is the only answer; auth-service holds no mail setting to guess from. */
export async function canMail(kind: AccountEmailKind): Promise<boolean> {
  return (await db('SELECT notifications.can_mail($1) AS ready', [kind])).rows[0].ready;
}

/**
 * Queue a message for one account, and say whether one was: notifications.queue_email() holds the limits. The caller may
 * be inside the transaction that makes the account, and queues last, because callers take turns until they commit.
 */
export async function queueAccountEmail(q: TxQuery, kind: AccountEmailKind, userId: string): Promise<boolean> {
  return (await q('SELECT notifications.queue_email($1, $2) AS queued', [userId, kind])).rows[0].queued;
}

/**
 * One message for each account that has this address in any case, sent to the spelling that the account holds. Nobody is
 * told when one had its three within the hour, because that would tell a stranger something. Every account is held before
 * the first is queued.
 */
export async function queueReset(typed: string): Promise<void> {
  const address = typed.trim();
  await db(
    `SELECT notifications.queue_email(found.id, 'reset_password')
     FROM unnest((SELECT array_agg(held.id) FROM (
       SELECT id FROM auth.users WHERE ${COMPARED} = lower($1) AND NOT $2::boolean ORDER BY id FOR KEY SHARE
     ) AS held)) AS found(id)`,
    [address, neverWriteTo(address)]
  );
}
