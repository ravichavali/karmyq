import { query } from '../database/db';
import { isUuid } from '../utils/uuid';

/**
 * The caller's LIVE community role (BUG-069, ADR-102). Every authorization decision reads
 * communities.members, never the JWT `communities` claim: the claim is a login-time snapshot that a
 * demoted or removed admin keeps until the token expires, and it lists at most 15 communities.
 *
 * Arguments are always (communityId, userId). A malformed id is simply not a community the caller
 * belongs to: answering null/false (not a Postgres 22P02 → 500) keeps every gate's 403 identical for
 * bad and foreign ids. userId comes from the verified JWT.
 */
export type LiveRole = 'admin' | 'moderator' | 'member' | null;
type Role = Exclude<LiveRole, null>;

export async function getLiveRole(communityId: unknown, userId: string | undefined): Promise<LiveRole> {
  if (!userId || !isUuid(communityId)) return null;
  const result = await query(
    `SELECT role FROM communities.members
     WHERE community_id = $1 AND user_id = $2 AND status = 'active'`,
    [communityId, userId]
  );
  if (result.rows.length === 0) return null;
  // `role` is nullable with DEFAULT 'member': an active row is a membership whatever its role says.
  return (result.rows[0].role ?? 'member') as LiveRole;
}

export async function isLiveAdmin(communityId: unknown, userId: string | undefined): Promise<boolean> {
  return (await getLiveRole(communityId, userId)) === 'admin';
}

/** Active membership, regardless of role. Arguments match all live-role helpers: community first. */
export async function isActiveMember(communityId: unknown, userId: string | undefined): Promise<boolean> {
  return (await getLiveRole(communityId, userId)) !== null;
}

/**
 * The admin-actions prefilter (`requireAnyCommunityAdmin`): an admin of SOME community. The handlers then scope to the
 * request's own communities. Never a platform role (BUG-073): platform surfaces use `isLivePlatformAdmin`.
 */
export async function isLiveAdminOfAnyCommunity(userId: string | undefined): Promise<boolean> {
  if (!userId) return false;
  const result = await query(
    `SELECT 1 FROM communities.members
     WHERE user_id = $1 AND status = 'active' AND role = 'admin' LIMIT 1`,
    [userId]
  );
  return result.rows.length > 0;
}

/** Platform admin (ADR-105): an explicit auth.platform_admins grant, read live. Grants no community role. */
export async function isLivePlatformAdmin(userId: string | undefined): Promise<boolean> {
  if (!userId) return false;
  const result = await query('SELECT 1 FROM auth.platform_admins WHERE user_id = $1 LIMIT 1', [userId]);
  return result.rows.length > 0;
}

/**
 * Sprint 153 (R1): SQL selecting the request's communities in which `userParam` is an active member. One
 * definition for the dibs candidate pool and the path-context scope, so both agree on who counts.
 */
export const activeRequestCommunitiesSql = (requestIdExpr: string, userParam: string) => `
  SELECT rc.community_id
  FROM requests.request_communities rc
  JOIN communities.members vm
    ON vm.community_id = rc.community_id AND vm.user_id = ${userParam} AND vm.status = 'active'
  WHERE rc.request_id = ${requestIdExpr}`;

/** An active row with one of `roles` in ANY community the request belongs to. */
export async function hasLiveRoleInRequestCommunities(
  requestId: unknown,
  userId: string | undefined,
  roles: readonly Role[]
): Promise<boolean> {
  if (!userId || !isUuid(requestId)) return false;
  const result = await query(
    `SELECT 1 FROM requests.request_communities rc
     JOIN communities.members m ON m.community_id = rc.community_id
     WHERE rc.request_id = $1 AND m.user_id = $2 AND m.status = 'active' AND m.role = ANY($3::text[])
     LIMIT 1`,
    [requestId, userId, roles]
  );
  return result.rows.length > 0;
}
