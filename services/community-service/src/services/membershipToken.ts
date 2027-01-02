import jwt from 'jsonwebtoken';
import type { JWTPayload } from '@karmyq/shared/middleware/auth';
import { query } from '../database/db';

/**
 * The caller's own token again, with their communities as they are now: after a join, a leave or a new community the old
 * one would be refused where the new one is needed.
 *
 * It never outlives the token it is made from (Sprint 164): the issue and expiry times are copied. A new issue time here
 * would let a request that is in flight during a password reset come back with a token that the reset doesn't end.
 */
export async function withCurrentCommunities(
  caller: JWTPayload, currentCommunityId?: string
): Promise<{ token: string; communities: Array<{ id: string; role: string; name: string }> }> {
  const { rows } = await query(
    `SELECT c.id, c.name, m.role
     FROM communities.communities c
     JOIN communities.members m ON m.community_id = c.id
     WHERE m.user_id = $1 AND m.status = 'active'
     ORDER BY c.name`,
    [caller.userId]
  );
  const communities = rows.map((row: any) => ({ id: row.id, role: row.role, name: row.name }));
  const token = jwt.sign({
    userId: caller.userId,
    email: caller.email,
    communities,
    ...(currentCommunityId && { currentCommunityId }),
    iat: caller.iat,
    ...(caller.exp !== undefined && { exp: caller.exp }),
  }, process.env.JWT_SECRET!);
  return { token, communities };
}
