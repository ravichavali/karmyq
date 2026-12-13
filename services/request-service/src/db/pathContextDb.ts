import { query } from '../database/db';
import { requestReadableSql } from './eligibility';
import { activeRequestCommunitiesSql } from './liveRole';

/**
 * Sprint 153 (ADR-111, R3): who a viewer may see a connection path or trust card for, and in which scope.
 * Each resolver returns the target only when the viewer and the target have the named context, else null.
 * The community is one the request was posted to in which the viewer is an active member: the one the caller
 * names (the surface it is showing, BUG-098-001) when it qualifies, otherwise the lowest id, so the choice is
 * stable; null for the platform scope.
 */
export type PathTarget = { targetId: string; communityId: string | null };

/**
 * A community the request was posted to in which `viewerParam` is an active member, preferring the one in
 * `preferredParam` (a uuid or null) when it is among them. A preference outside that set changes nothing.
 */
const viewerCommunitySql = (requestIdExpr: string, viewerParam: string, preferredParam = 'NULL') =>
  `(${activeRequestCommunitiesSql(requestIdExpr, viewerParam)}
  ORDER BY (rc.community_id IS NOT DISTINCT FROM ${preferredParam}::uuid) DESC, rc.community_id
  LIMIT 1
)`;

function toTarget(row: { target_id?: string; community_id?: string | null } | undefined): PathTarget | null {
  if (!row?.target_id) return null;
  return { targetId: row.target_id, communityId: row.community_id ?? null };
}

/**
 * C2: the requester of an open, unexpired request the viewer may read, other than the viewer. The scope prefers
 * `surfaceCommunityId` (the community page showing the card) when the viewer is active there.
 */
export async function requestPathTarget(
  requestId: string,
  viewerId: string,
  surfaceCommunityId: string | null = null,
): Promise<PathTarget | null> {
  const result = await query(
    `SELECT hr.requester_id AS target_id, ${viewerCommunitySql('hr.id', '$2', '$3')} AS community_id
     FROM requests.help_requests hr
     WHERE hr.id = $1
       AND hr.status = 'open'
       AND hr.expired = FALSE
       AND hr.requester_id <> $2
       AND ${requestReadableSql('hr', '$2')}`,
    [requestId, viewerId, surfaceCommunityId],
  );
  return toTarget(result.rows[0]);
}

/** C1: the other party of a match (requester and responder), any status, any scope, directed included. */
export async function matchPathTarget(requestId: string, matchId: string, viewerId: string): Promise<PathTarget | null> {
  const result = await query(
    `SELECT CASE WHEN hr.requester_id = $3 THEN m.responder_id ELSE hr.requester_id END AS target_id,
            ${viewerCommunitySql('m.request_id', '$3')} AS community_id
     FROM requests.matches m
     JOIN requests.help_requests hr ON hr.id = m.request_id
     WHERE m.request_id = $1 AND m.id = $2
       AND (hr.requester_id = $3 OR m.responder_id = $3)
       AND hr.requester_id <> m.responder_id`,
    [requestId, matchId, viewerId],
  );
  return toTarget(result.rows[0]);
}

/** C1: the other party of a provider offer (requester and offering provider), any status, any scope. */
export async function providerOfferPathTarget(requestId: string, offerId: string, viewerId: string): Promise<PathTarget | null> {
  const result = await query(
    `SELECT CASE WHEN hr.requester_id = $3 THEN o.provider_user_id ELSE hr.requester_id END AS target_id,
            ${viewerCommunitySql('o.request_id', '$3')} AS community_id
     FROM provider.offers o
     JOIN requests.help_requests hr ON hr.id = o.request_id
     WHERE o.request_id = $1 AND o.id = $2
       AND (hr.requester_id = $3 OR o.provider_user_id = $3)
       AND hr.requester_id <> o.provider_user_id`,
    [requestId, offerId, viewerId],
  );
  return toTarget(result.rows[0]);
}

/**
 * C3: the owner of a provider profile, other than the viewer. Platform scope. Any profile the provider detail
 * page serves (`GET /providers/:providerId` reads by id alone, active or not) resolves here too.
 */
export async function providerPathTarget(providerId: string, viewerId: string): Promise<PathTarget | null> {
  const result = await query(
    `SELECT pp.user_id AS target_id
     FROM requests.provider_profiles pp
     WHERE pp.id = $1 AND pp.user_id <> $2`,
    [providerId, viewerId],
  );
  return toTarget(result.rows[0]);
}
