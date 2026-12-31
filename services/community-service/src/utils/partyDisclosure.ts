import { audiencesFor, projectPersonRow, type PersonRowType } from '@karmyq/shared/privacy/person-fields';
import { getLiveRoles, type LiveRole } from './liveRole';

/**
 * Rows shared by two communities, a link or a fusion proposal (Sprint 153, ADR-111, D7). The ids of the
 * admins who proposed, accepted or approved it go only to a live admin of either party community. A link is
 * otherwise open; a fusion proposal goes only to live members of either party (Sprint 163), and anyone else's
 * comes out empty. Roles are read live, never from the JWT claim.
 */
type PartyRow = Record<string, unknown> & { community_a_id?: unknown; community_b_id?: unknown };

/** The caller's widest live role across the two communities of `row`. */
function partyRole(row: PartyRow, roles: Map<string, LiveRole>): LiveRole {
  const held = [row.community_a_id, row.community_b_id].map((id) => roles.get(String(id)));
  if (held.includes('admin')) return 'admin';
  return held.some(Boolean) ? 'member' : null;
}

export async function shapePartyRows<T extends PartyRow>(
  type: Extract<PersonRowType, 'community_link' | 'fusion_proposal'>,
  rows: T[],
  callerId: string | undefined
): Promise<Partial<T>[]> {
  const roles = await getLiveRoles(rows.flatMap((row) => [row.community_a_id, row.community_b_id]), callerId);
  return rows.map((row) => projectPersonRow(type, audiencesFor(partyRole(row, roles), false), row));
}

export async function shapePartyRow<T extends PartyRow>(
  type: Extract<PersonRowType, 'community_link' | 'fusion_proposal'>,
  row: T | null | undefined,
  callerId: string | undefined
): Promise<Partial<T> | null> {
  if (!row) return null;
  const [shaped] = await shapePartyRows(type, [row], callerId);
  return shaped;
}
