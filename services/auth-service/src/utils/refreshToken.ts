import crypto from 'crypto';
import { query } from '../database/db';
import type { TxQuery } from './session';

const REFRESH_TOKEN_EXPIRY_DAYS = 7;

/** Two tabs may refresh with one token at the same moment. Within this time the second is late, not a thief. */
const OVERLAP = '10 seconds';

export function generateRawToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

export async function storeRefreshToken(q: TxQuery, userId: string, rawToken: string): Promise<void> {
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + REFRESH_TOKEN_EXPIRY_DAYS);

  await q(
    `INSERT INTO auth.refresh_tokens (user_id, token_hash, expires_at)
     VALUES ($1, $2, $3)`,
    [userId, tokenHash, expiresAt.toISOString()]
  );
}

/** Whose token this is, whatever its state: the caller locks that account before it looks at the state. */
export async function refreshTokenOwner(q: TxQuery, rawToken: string): Promise<string | null> {
  const { rows } = await q('SELECT user_id FROM auth.refresh_tokens WHERE token_hash = $1', [hashToken(rawToken)]);
  return rows[0]?.user_id ?? null;
}

/**
 * Use the token, once: the check and the mark are one statement, so of two refreshes at the same moment one gets a new
 * session. A token that is used again later is a copy in someone else's hands, and every token of that account is revoked
 * (ADR-052). The caller commits either way.
 */
export async function claimRefreshToken(q: TxQuery, userId: string, rawToken: string): Promise<boolean> {
  const tokenHash = hashToken(rawToken);
  const claimed = await q(
    `UPDATE auth.refresh_tokens SET used_at = clock_timestamp(), revoked = TRUE
     WHERE token_hash = $1 AND user_id = $2 AND used_at IS NULL AND NOT revoked AND expires_at > now()
     RETURNING id`,
    [tokenHash, userId]
  );
  if (claimed.rows.length) return true;

  await q(
    `UPDATE auth.refresh_tokens SET revoked = TRUE
     WHERE user_id = $1 AND NOT revoked AND EXISTS (
       SELECT 1 FROM auth.refresh_tokens AS presented
       WHERE presented.token_hash = $2 AND presented.used_at < clock_timestamp() - $3::interval)`,
    [userId, tokenHash, OVERLAP]
  );
  return false;
}

export async function revokeRefreshToken(rawToken: string): Promise<void> {
  const tokenHash = hashToken(rawToken);
  await query(
    `UPDATE auth.refresh_tokens SET revoked = TRUE WHERE token_hash = $1`,
    [tokenHash]
  );
}
