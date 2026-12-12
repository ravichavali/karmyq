import { audiencesFor, projectPersonRow, type PersonRowType } from '@karmyq/shared/privacy/person-fields';
import { getLiveRoles } from './liveRole';

/**
 * Rows shared by two communities, a link or a fusion proposal (Sprint 153, ADR-111, D7). The ids of the
 * admins who proposed, accepted or approved it go only to a live admin of either party community; any
 * other caller gets the row without them. Roles are read live, never from the JWT claim.
 */
type PartyRow = Record<string, unknown> & { community_a_id?: unknown; community_b_id?: unknown };

async function adminParties(rows: PartyRow[], callerId: string | undefined): Promise<Set<string>> {
  const ids = rows.flatMap((row) => [row.community_a_id, row.community_b_id]);
  const roles = await getLiveRoles(ids, callerId);
  return new Set([...roles].filter(([, role]) => role === 'admin').map(([id]) => id));
}

export async function shapePartyRows<T extends PartyRow>(
  type: Extract<PersonRowType, 'community_link' | 'fusion_proposal'>,
  rows: T[],
  callerId: string | undefined
): Promise<Partial<T>[]> {
  const admins = await adminParties(rows, callerId);
  return rows.map((row) => {
    const isPartyAdmin = admins.has(String(row.community_a_id)) || admins.has(String(row.community_b_id));
    return projectPersonRow(type, audiencesFor(isPartyAdmin ? 'admin' : null, false), row);
  });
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
