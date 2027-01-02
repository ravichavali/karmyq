import jwt from 'jsonwebtoken';
import type { JWTPayload } from '@karmyq/shared/middleware/auth';
import { generateRawToken, storeRefreshToken } from './refreshToken';

export type TxQuery = (text: string, params?: any[]) => Promise<any>;

/** Most recently joined communities to embed: keeps the token small. Full membership is always checked in the database. */
const JWT_COMMUNITIES_LIMIT = 15;

export interface IssuedSession {
  token: string;
  refreshToken: string;
  communities: JWTPayload['communities'];
}

/**
 * The account row, held until the transaction ends, so a reset waits for this sign-in or this sign-in sees the reset. Held
 * for a change, because a refresh may find that it has to sign the account out. A delivery doesn't wait for it.
 */
export async function lockAccountForSession(q: TxQuery, userId: string) {
  const { rows } = await q(
    `SELECT id, email, name, password_hash, created_at, extract(epoch FROM sessions_valid_from)::float8 AS valid_from
     FROM auth.users WHERE id = $1 FOR NO KEY UPDATE`,
    [userId]
  );
  return rows[0];
}

/**
 * End every session of an account, in every service, for a caller that holds its row (Sprint 164). Issue times have whole
 * seconds, so the new beginning is the start of the next one, and always later than the one before: a session that began
 * after the last reset ends too, within the same second as well. The refresh tokens are deleted, not marked, so that a
 * copy of one that comes back after this ends nothing more.
 */
export async function signOutEverywhere(q: TxQuery, userId: string): Promise<void> {
  await q(
    `UPDATE auth.users SET updated_at = now(),
       sessions_valid_from = GREATEST(date_trunc('second', clock_timestamp()), sessions_valid_from) + interval '1 second'
     WHERE id = $1`,
    [userId]
  );
  await q('DELETE FROM auth.refresh_tokens WHERE user_id = $1', [userId]);
  await q('DELETE FROM auth.sessions WHERE user_id = $1', [userId]);
}

/**
 * Start a session: a new access token, its row, and a refresh token (Sprint 164).
 *
 * This is the only place where auth-service starts a new issue time, so it is called only where someone has just proved
 * who they are or made the account: registration, sign-in and refresh. `q` is the caller's transaction, and the caller
 * already holds the account row (`lockAccountForSession`, or the row that it has just inserted).
 * tests/regression/sprint-164-session-gates.test.ts holds the list of callers.
 */
export async function issueSession(
  q: TxQuery,
  account: { id: string; email: string; valid_from?: number | null },
  { replaceOthers = false }: { replaceOthers?: boolean } = {}
): Promise<IssuedSession> {
  const { rows } = await q(
    `SELECT cm.community_id AS id, cm.role, c.name
     FROM communities.members cm
     JOIN communities.communities c ON cm.community_id = c.id
     WHERE cm.user_id = $1 AND cm.status = 'active'
     ORDER BY cm.joined_at DESC`,
    [account.id]
  );
  const communities: JWTPayload['communities'] = rows.map((row: any) => ({ id: row.id, role: row.role, name: row.name }));

  // `iat` has whole seconds. After a reset the valid-from time is the start of the next second, so a sign-in within the
  // same second takes the later of the two; otherwise its own token would be refused.
  const payload: JWTPayload = {
    userId: account.id,
    email: account.email,
    communities: communities.slice(0, JWT_COMMUNITIES_LIMIT),
    currentCommunityId: communities[0]?.id,
    iat: Math.max(Math.floor(Date.now() / 1000), Math.ceil(account.valid_from ?? 0)),
  };
  const token = jwt.sign(payload, process.env.JWT_SECRET!, { expiresIn: '1h' });

  // One row per sign-in adds up, so a refresh replaces them all.
  if (replaceOthers) await q('DELETE FROM auth.sessions WHERE user_id = $1', [account.id]);
  await q(
    `INSERT INTO auth.sessions (user_id, token, expires_at) VALUES ($1, $2, $3)
     ON CONFLICT (token) DO UPDATE SET expires_at = EXCLUDED.expires_at`,
    [account.id, token, new Date(Date.now() + 60 * 60 * 1000)]
  );

  const refreshToken = generateRawToken();
  await storeRefreshToken(q, account.id, refreshToken);
  return { token, refreshToken, communities };
}
