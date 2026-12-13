import { Router, Request, Response } from 'express';
import { classifyDecayTier, DecayTier } from '@karmyq/shared';
import { getTrustGraphForCommunity, getTrustGraphAggregate } from '../services/trustEdgeService';
import {
  getFullCommunityGraph,
  getCommunityDepthGraph,
  getTrustNeighborhood,
  NeighborhoodDepth,
} from '../database/trustEdgeDb';
import { getDecayConfig, getGlobalDecayConfig } from '../database/trustDecayConfigDb';
import {
  projectPersonGraph,
  projectMemoryResponse,
  projectMemoryRelationship,
} from '../services/disclosureProjection';
import { logger } from '../config/logger';
import { pool } from '../config/database';
import { RouteParams } from '@karmyq/shared/middleware/auth';

const router = Router();

// ─── Sprint 90: Visible Decay (ADR-070) ──────────────────────────────────────────────────────────
// Pure helpers shared by the graph + memory endpoints and their tests. The band math lives ONLY in
// the shared classifyDecayTier — these just shape it into the API responses.

interface DecayableLink {
  effective_weight: number;
}

/** Attach currentWeight / disappearanceThreshold / decayTier to each graph edge (effective_weight is
 *  the live decayed weight already; currentWeight is its public alias). */
export function enrichLinksWithDecay<T extends DecayableLink>(
  links: T[],
  threshold: number
): (T & { currentWeight: number; disappearanceThreshold: number; decayTier: DecayTier })[] {
  return links.map((link) => {
    const currentWeight = Number(link.effective_weight) || 0;
    return {
      ...link,
      currentWeight,
      disappearanceThreshold: threshold,
      decayTier: classifyDecayTier(currentWeight, threshold),
    };
  });
}

export interface RelationshipRow {
  peer_id: string;
  peer_name: string;
  current_weight: number | string;
  last_interaction_at: Date | string | null;
  match_completed_count: number | string;
}

export interface Relationship {
  peerId: string;
  peerName: string;
  currentWeight: number;
  decayTier: DecayTier;
  lastInteractionAt: Date | string | null;
  matchCompletedCount: number;
}

export interface MemoryResponse {
  activeCount: number;
  fading: Relationship[];
  nearlyForgotten: Relationship[];
}

/** Partition a member's relationships into active (strong/warm) count + fading + nearly_forgotten lists.
 *  Swept edges (r < 1) are excluded — they no longer exist as bonds. */
export function buildMemoryResponse(rows: RelationshipRow[], threshold: number): MemoryResponse {
  const rels: Relationship[] = rows.map((r) => {
    const currentWeight = Number(r.current_weight) || 0;
    return {
      peerId: r.peer_id,
      peerName: r.peer_name,
      currentWeight,
      decayTier: classifyDecayTier(currentWeight, threshold),
      lastInteractionAt: r.last_interaction_at,
      matchCompletedCount: Number(r.match_completed_count) || 0,
    };
  });
  return {
    activeCount: rels.filter((r) => r.decayTier === 'strong' || r.decayTier === 'warm').length,
    fading: rels.filter((r) => r.decayTier === 'fading'),
    nearlyForgotten: rels.filter((r) => r.decayTier === 'nearly_forgotten'),
  };
}

/** Resolve a community's disappearance threshold (community row → global → 0.5 fallback). */
async function resolveThreshold(communityId: string): Promise<number> {
  try {
    const cfg = await getDecayConfig(communityId);
    return cfg.disappearanceThreshold ?? 0.5;
  } catch {
    return 0.5;
  }
}

/** Global disappearance threshold for cross-community (aggregate/ego) relationship-state banding. */
async function resolveGlobalThreshold(): Promise<number> {
  try {
    const cfg = await getGlobalDecayConfig();
    return cfg.disappearanceThreshold ?? 0.5;
  } catch {
    return 0.5;
  }
}

/** Verify the calling user is an active member of the community. */
async function isActiveMember(communityId: string, userId: string): Promise<boolean> {
  const check = await pool.query(
    `SELECT 1 FROM communities.members
     WHERE community_id = $1 AND user_id = $2 AND status = 'active'`,
    [communityId, userId]
  );
  return check.rows.length > 0;
}

/** Fetch the calling user's relationships in a community from the decay-adjusted live view. */
async function fetchRelationships(communityId: string, userId: string): Promise<RelationshipRow[]> {
  const result = await pool.query(
    `SELECT
        CASE WHEN tel.user_id_a = $2 THEN tel.user_id_b ELSE tel.user_id_a END AS peer_id,
        u.name AS peer_name,
        tel.current_weight,
        tel.last_interaction_at,
        tel.match_completed_count
     FROM social_graph.trust_edges_live tel
     JOIN auth.users u
       ON u.id = CASE WHEN tel.user_id_a = $2 THEN tel.user_id_b ELSE tel.user_id_a END
     -- Sprint 153 (R1): only peers who are still active members of this community.
     JOIN communities.members pm
       ON pm.community_id = tel.community_id
      AND pm.user_id = u.id
      AND pm.status = 'active'
     WHERE tel.community_id = $1
       AND (tel.user_id_a = $2 OR tel.user_id_b = $2)`,
    [communityId, userId]
  );
  return result.rows as RelationshipRow[];
}

// ─── Sprint 111: Privacy-scoped neighborhood (ADR-081) ───────────────────────────────────────────
// Pure helpers shared by the /neighborhood route + its tests. Depth parsing and shared-community
// scope resolution gate the recursive read so the explorer can never enumerate users outside the
// caller's active shared-community visibility.

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Parse the `depth` query param to 1–3 (default 1); throw on out-of-range / non-numeric input. */
export function parseNeighborhoodDepth(value: string | undefined): NeighborhoodDepth {
  if (value === undefined) return 1;
  if (value === '1' || value === '2' || value === '3') return Number(value) as NeighborhoodDepth;
  throw new Error('depth must be between 1 and 3');
}

/**
 * Resolve which communities a caller may traverse to read `centerUserId`'s neighborhood.
 * - With `communityId`: caller AND center must both be active members of it → [communityId].
 * - Without: the set of communities where both are active members (shared-active scope).
 * Returns `null` when there is no shared active visibility — the route maps that to 404 so an
 * inaccessible center is indistinguishable from a non-existent one (no account-existence leak).
 */
export async function resolveNeighborhoodScope(
  callingUserId: string,
  centerUserId: string,
  communityId?: string
): Promise<string[] | null> {
  if (communityId) {
    const result = await pool.query(
      `SELECT 1
       FROM communities.members caller
       JOIN communities.members center ON center.community_id = caller.community_id
       WHERE caller.user_id = $1::uuid
         AND center.user_id = $2::uuid
         AND caller.community_id = $3::uuid
         AND caller.status = 'active'
         AND center.status = 'active'
       LIMIT 1`,
      [callingUserId, centerUserId, communityId]
    );
    return result.rows.length > 0 ? [communityId] : null;
  }

  const result = await pool.query(
    `SELECT DISTINCT caller.community_id
     FROM communities.members caller
     JOIN communities.members center ON center.community_id = caller.community_id
     WHERE caller.user_id = $1::uuid
       AND center.user_id = $2::uuid
       AND caller.status = 'active'
       AND center.status = 'active'`,
    [callingUserId, centerUserId]
  );
  return result.rows.length > 0 ? result.rows.map(r => r.community_id as string) : null;
}

// GET /trust/graph — aggregate ego-network across all of the calling user's communities
// MUST be declared before /:communityId to avoid param matching
router.get('/graph', async (req: Request, res: Response) => {
  try {
    const callingUserId = (req as any).user?.userId;
    const graph = await getTrustGraphAggregate(callingUserId);
    const threshold = await resolveGlobalThreshold();
    res.json({ success: true, data: projectPersonGraph(graph, threshold, callingUserId) });
  } catch (error) {
    logger.error('Error fetching aggregate trust graph', error instanceof Error ? error : undefined);
    res.status(500).json({ success: false, message: 'Failed to fetch aggregate trust graph' });
  }
});

// GET /trust/graph/:communityId/full — full community trust graph (up to 150 members + all inter-member edges)
// MUST be declared before /graph/:communityId — Express matches "full" as a communityId otherwise
router.get('/graph/:communityId/full', async (req: Request<RouteParams>, res: Response) => {
  try {
    const { communityId } = req.params;
    const callingUserId = (req as any).user?.userId;

    const memberCheck = await pool.query(
      `SELECT 1 FROM communities.members
       WHERE community_id = $1 AND user_id = $2 AND status = 'active'`,
      [communityId, callingUserId]
    );

    if (memberCheck.rows.length === 0) {
      return res.status(403).json({
        success: false,
        message: 'Not a member of this community',
      });
    }

    const graph = await getFullCommunityGraph(communityId, callingUserId);
    const threshold = await resolveThreshold(communityId);

    res.json({
      success: true,
      data: projectPersonGraph(graph, threshold, callingUserId),
    });
  } catch (error) {
    logger.error('Error fetching full community trust graph', error instanceof Error ? error : undefined);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch full community trust graph',
    });
  }
});

// GET /trust/graph/:communityId — ego-network centered on calling user (or ?center=userId for expansion)
router.get('/graph/:communityId', async (req: Request<RouteParams>, res: Response) => {
  try {
    const { communityId } = req.params;
    const callingUserId = (req as any).user?.userId;
    const centerUserId = (req.query.center as string) || callingUserId;

    // Verify caller is a member of the community
    const memberCheck = await pool.query(
      `SELECT 1 FROM communities.members
       WHERE community_id = $1 AND user_id = $2 AND status = 'active'`,
      [communityId, callingUserId]
    );

    if (memberCheck.rows.length === 0) {
      return res.status(403).json({
        success: false,
        message: 'Not a member of this community',
      });
    }

    // When center differs from caller, verify center user is also a member
    if (centerUserId !== callingUserId) {
      const centerCheck = await pool.query(
        `SELECT 1 FROM communities.members
         WHERE community_id = $1 AND user_id = $2 AND status = 'active'`,
        [communityId, centerUserId]
      );
      if (centerCheck.rows.length === 0) {
        return res.status(404).json({ success: false, message: 'Center user is not a member of this community' });
      }
    }

    // Topology is centered on centerUserId (may be another member via ?center=), but identity +
    // reputation redaction always key off the authenticated caller — never the center.
    const graph = await getTrustGraphForCommunity(communityId, centerUserId, callingUserId);
    const threshold = await resolveThreshold(communityId);

    res.json({
      success: true,
      data: projectPersonGraph(graph, threshold, callingUserId),
    });
  } catch (error) {
    logger.error('Error fetching trust graph', error instanceof Error ? error : undefined);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch trust graph',
    });
  }
});

/**
 * GET /trust/neighborhood/:userId?depth=1|2|3&communityId=<uuid>
 * Privacy-scoped recursive ego-neighborhood for the `/network` explorer (ADR-081). Auth is applied
 * at the `/trust` router mount. Scope is resolved from shared active community membership BEFORE any
 * traversal; an inaccessible center returns 404 (no account-existence leak). Capped at 80 nodes; each
 * node carries `degrees_of_separation` (center = 0). `trust_edges_live` is read-only.
 */
router.get('/neighborhood/:userId', async (req: Request<RouteParams>, res: Response) => {
  try {
    const callingUserId = (req as any).user?.userId as string;
    const centerUserId = req.params.userId;

    if (!centerUserId || !UUID_RE.test(centerUserId)) {
      return res.status(400).json({
        success: false,
        message: 'A valid userId is required',
        error: 'INVALID_USER_ID',
      });
    }

    let depth: NeighborhoodDepth;
    try {
      depth = parseNeighborhoodDepth(req.query.depth as string | undefined);
    } catch {
      return res.status(400).json({
        success: false,
        message: 'depth must be between 1 and 3',
        error: 'INVALID_DEPTH',
      });
    }

    const communityId = req.query.communityId as string | undefined;
    if (communityId && !UUID_RE.test(communityId)) {
      return res.status(400).json({
        success: false,
        message: 'communityId must be a valid UUID',
        error: 'INVALID_COMMUNITY_ID',
      });
    }

    const scope = await resolveNeighborhoodScope(callingUserId, centerUserId, communityId);
    if (!scope) {
      return res.status(404).json({
        success: false,
        message: 'Neighborhood not found',
        error: 'NEIGHBORHOOD_NOT_FOUND',
      });
    }

    // The helper applies identity + reputation-metric privacy at the data boundary: only the
    // authenticated caller's node is isCurrentUser and keeps its trust_score/karma.
    const result = await getTrustNeighborhood(centerUserId, scope, depth, undefined, callingUserId);
    const threshold = communityId ? await resolveThreshold(communityId) : await resolveGlobalThreshold();

    res.json({ success: true, data: projectPersonGraph(result, threshold, callingUserId) });
  } catch (error) {
    logger.error('Error fetching trust neighborhood', error instanceof Error ? error : undefined);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch trust neighborhood',
      error: 'NEIGHBORHOOD_FETCH_FAILED',
    });
  }
});

// GET /trust/edge — RETIRED (Sprint 112, ADR-082). It had no runtime caller and permitted arbitrary
// member-pair metric lookup (raw/effective edge weights). The internal getTrustEdge() DB helper
// remains for path computation; only this public endpoint is gone.
router.get('/edge', async (_req: Request, res: Response) => {
  return res.status(410).json({
    success: false,
    message: 'The single trust-edge lookup endpoint has been retired.',
    error: 'TRUST_EDGE_ENDPOINT_RETIRED',
  });
});

/**
 * GET /trust/communities
 * Inter-community depth graph for the calling user: their communities (plus
 * edge/lineage-reachable ones) as nodes, with organic trust edges and fission
 * lineage edges. Distinct literal path — does not collide with /graph/:communityId.
 */
router.get('/communities', async (req: Request, res: Response) => {
  try {
    const callingUserId = (req as any).user?.userId;

    const graph = await getCommunityDepthGraph(callingUserId);

    res.json({ success: true, data: graph });
  } catch (error) {
    logger.error('Error fetching community depth graph', error instanceof Error ? error : undefined);
    res.status(500).json({ success: false, message: 'Failed to fetch community depth graph' });
  }
});

/**
 * GET /trust/me/memory?communityId=
 * The calling member's relationship memory: how many active bonds, which are fading, which are nearly
 * forgotten (about to be swept). Backs the profile Memory section. Membership-gated; no PII beyond
 * peer names the member already sees in the graph.
 */
router.get('/me/memory', async (req: Request, res: Response) => {
  try {
    const callingUserId = (req as any).user?.userId;
    const communityId = req.query.communityId as string;
    if (!communityId) {
      return res.status(400).json({ success: false, message: 'communityId is required' });
    }
    if (!(await isActiveMember(communityId, callingUserId))) {
      return res.status(403).json({ success: false, message: 'Not a member of this community' });
    }

    const threshold = await resolveThreshold(communityId);
    const rows = await fetchRelationships(communityId, callingUserId);
    res.json({ success: true, data: projectMemoryResponse(buildMemoryResponse(rows, threshold)) });
  } catch (error) {
    logger.error('Error fetching relationship memory', error instanceof Error ? error : undefined);
    res.status(500).json({ success: false, message: 'Failed to fetch relationship memory' });
  }
});

/**
 * GET /trust/relationships/fading?communityId=
 * Nearly-forgotten bonds for the re-warming nudge (decayTier === 'nearly_forgotten'). A focused slice
 * of /me/memory so the nudge can fetch just what it needs.
 */
router.get('/relationships/fading', async (req: Request, res: Response) => {
  try {
    const callingUserId = (req as any).user?.userId;
    const communityId = req.query.communityId as string;
    if (!communityId) {
      return res.status(400).json({ success: false, message: 'communityId is required' });
    }
    if (!(await isActiveMember(communityId, callingUserId))) {
      return res.status(403).json({ success: false, message: 'Not a member of this community' });
    }

    const threshold = await resolveThreshold(communityId);
    const rows = await fetchRelationships(communityId, callingUserId);
    const { nearlyForgotten } = buildMemoryResponse(rows, threshold);
    res.json({ success: true, data: nearlyForgotten.map(projectMemoryRelationship) });
  } catch (error) {
    logger.error('Error fetching fading relationships', error instanceof Error ? error : undefined);
    res.status(500).json({ success: false, message: 'Failed to fetch fading relationships' });
  }
});

export default router;
