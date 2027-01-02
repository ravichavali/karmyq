import type { AccountEmailKind } from './accountEmail';
import { hashToken } from '../utils/refreshToken';
import type { TxQuery } from '../utils/session';

/**
 * Use a one-time link (Sprint 164). Everyone who touches an account's links takes the account row first, here `FOR
 * UPDATE`, so two presses take turns and the second finds nothing. Using one link removes every link of its purpose.
 * Returns undefined for a link that is unknown, used or expired: the three are never told apart.
 */
export async function useAccountToken(
  q: TxQuery, purpose: AccountEmailKind, rawToken: string
): Promise<{ userId: string; sentTo: string; currentEmail: string } | undefined> {
  const tokenHash = hashToken(rawToken);
  const owner = (await q('SELECT user_id FROM auth.account_tokens WHERE token_hash = $1', [tokenHash])).rows[0];
  if (!owner) return undefined;
  const account = (await q('SELECT email FROM auth.users WHERE id = $1 FOR UPDATE', [owner.user_id])).rows[0];
  const used = (await q(
    `DELETE FROM auth.account_tokens
     WHERE token_hash = $1 AND purpose = $2 AND expires_at > now() RETURNING email`,
    [tokenHash, purpose]
  )).rows[0];
  if (!account || !used) return undefined;
  await q('DELETE FROM auth.account_tokens WHERE user_id = $1 AND purpose = $2', [owner.user_id, purpose]);
  return { userId: owner.user_id, sentTo: used.email, currentEmail: account.email };
}
