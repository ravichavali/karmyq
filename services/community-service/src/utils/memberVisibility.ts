import { audiencesFor, projectPersonRow } from '@karmyq/shared/privacy/person-fields';
import type { LiveRole } from './liveRole';

/**
 * Member-row visibility (BUG-062 Sprint 133; R1/R2/R4 Sprint 153, ADR-111).
 *
 * - Member rows are for live members only (R1). A caller who is not an active member sees no rows but
 *   their own (a pending applicant still sees their own request).
 * - Non-active rows (pending join requests) are shown only to live admins and moderators, who approve
 *   joins (members.ts PUT), and to the member themself.
 * - Each row is then cut to the shared per-audience allowlist (R4): who invited a member and their email
 *   go only to live admins and the member themself (R2); a join request message also to moderators.
 *   A column added to a query later is dropped until the allowlist names it.
 *
 * The role is always read from `communities.members` — the JWT `communities` claim is a login-time
 * snapshot and never decides visibility (CLAUDE.md *Authentication*). The caller passes the role from
 * ./liveRole `getLiveRole`.
 */

export function canSeeNonActiveMembers(role: LiveRole): boolean {
  return role === 'admin' || role === 'moderator';
}

/** Applies the row rules to rows that carry `user_id` and `status`. */
export function shapeMemberRows<T extends { user_id: string; status: string }>(
  rows: T[],
  callerId: string | undefined,
  role: LiveRole
): Record<string, unknown>[] {
  const seesNonActive = canSeeNonActiveMembers(role);
  return rows
    .filter((row) => {
      const isSelf = callerId !== undefined && row.user_id === callerId;
      if (isSelf) return true;
      if (!role) return false;
      return row.status === 'active' || seesNonActive;
    })
    .map((row) => projectPersonRow('member', audiencesFor(role, row.user_id === callerId), row as unknown as Record<string, unknown>));
}

/** A community row cut to the caller's live standing in it: creator fields for members only (R1). */
export function shapeCommunityRow(row: Record<string, unknown>, role: LiveRole): Record<string, unknown> {
  return projectPersonRow('community', audiencesFor(role, false), row);
}
