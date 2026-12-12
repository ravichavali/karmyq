import { Router, type Response } from 'express';
import type { AuthenticatedRequest } from '@karmyq/shared/middleware/auth';
import { projectPersonRow, projectPersonRows } from '@karmyq/shared/privacy/person-fields';
import {
  matchPathTarget,
  providerOfferPathTarget,
  providerPathTarget,
  requestPathTarget,
  type PathTarget,
} from '../db/pathContextDb';
import {
  fetchContextPath,
  fetchContextTrustCard,
  RelationshipContextUnavailableError,
} from '../services/socialGraphContextClient';
import { isUuid } from '../utils/uuid';

/**
 * Sprint 153 (ADR-111, R3, P3): connection paths and trust cards, keyed by the context that allows them.
 *
 * - C1 `/requests/:requestId/matches/:matchId/…` and `/requests/:requestId/provider-offers/:offerId/…`: the
 *   two parties, either direction.
 * - C2 `/requests/:requestId/…`: the requester of an open, unexpired request the viewer may read.
 * - C3 `/providers/:providerId/…`: the provider's owner.
 *
 * Without a context, and when social-graph fails or is not configured, the answer is the no-path response,
 * identical to a real missing path, so a denial cannot be told from one. social-graph is called only after
 * the pair resolves, so nothing is computed or cached for a pair without a context.
 */
const router = Router();
const NO_PATH = Object.freeze({ degrees_of_separation: null, path: null, connection_type: null });
const NO_TRUST_CARD = Object.freeze({
  targetUser: null,
  trustPath: [],
  invitationPath: null,
  degrees: null,
  path_type: null,
});

type Kind = 'path' | 'trust-card';
type Resolve = (req: AuthenticatedRequest) => Promise<PathTarget | null>;

const nodes = (value: unknown) =>
  Array.isArray(value)
    ? projectPersonRows('trust_path_node', value as Record<string, unknown>[], () => ['member'])
    : null;

function projectPath(data: Record<string, unknown>) {
  if (data.degrees_of_separation === null || data.degrees_of_separation === undefined) return NO_PATH;
  return projectPersonRow('trust_path', ['member'], { ...data, path: nodes(data.path) });
}

function projectTrustCard(data: Record<string, unknown>) {
  const invitationPath = nodes(data.invitationPath);
  if ((data.degrees === null || data.degrees === undefined) && !invitationPath?.length) return NO_TRUST_CARD;
  const target = data.targetUser as Record<string, unknown> | undefined;
  return projectPersonRow('trust_card', ['member'], {
    ...data,
    targetUser: target ? projectPersonRow('trust_path_node', ['member'], target) : null,
    trustPath: nodes(data.trustPath) ?? [],
    invitationPath,
  });
}

function respond(kind: Kind, idParams: string[], resolve: Resolve) {
  const empty = kind === 'path' ? NO_PATH : NO_TRUST_CARD;
  return async (req: AuthenticatedRequest, res: Response) => {
    const surface = req.query.community_id;
    if (!idParams.every(name => isUuid(req.params[name])) || (surface !== undefined && !isUuid(surface))) {
      return res.status(400).json({ success: false, message: 'Valid IDs are required', error: 'VALIDATION_ERROR' });
    }
    try {
      const pair = await resolve(req);
      if (!pair) return res.json({ success: true, data: empty });
      const viewerId = req.user!.userId;
      const data = kind === 'path'
        ? projectPath(await fetchContextPath(viewerId, pair.targetId, pair.communityId))
        : projectTrustCard(await fetchContextTrustCard(viewerId, pair.targetId, pair.communityId));
      return res.json({ success: true, data });
    } catch (error) {
      if (error instanceof RelationshipContextUnavailableError) {
        const logger = (req as any).logger;
        const context = { service: 'request-service', failureKind: error.kind, route: kind };
        if (error.kind === 'configuration' || error.kind === 'contract') {
          logger?.error('Path context dependency misconfigured', error.cause instanceof Error ? error.cause : error, context);
        } else {
          logger?.warn('Path context dependency unavailable', context);
        }
        return res.json({ success: true, data: empty });
      }
      (req as any).logger?.error('Unable to return a path in context', error instanceof Error ? error : new Error(String(error)));
      return res.status(500).json({ success: false, message: 'Unable to return connection', error: 'INTERNAL_ERROR' });
    }
  };
}

const userOf = (req: AuthenticatedRequest) => req.user!.userId;
const contexts: Array<[string, string[], Resolve]> = [
  ['/requests/:requestId/matches/:matchId', ['requestId', 'matchId'],
    req => matchPathTarget(req.params.requestId, req.params.matchId, userOf(req))],
  ['/requests/:requestId/provider-offers/:offerId', ['requestId', 'offerId'],
    req => providerOfferPathTarget(req.params.requestId, req.params.offerId, userOf(req))],
  // `?community_id=` names the community page showing the card (BUG-098-001); it only picks among the
  // request's communities the viewer is active in, so it can widen nothing.
  ['/requests/:requestId', ['requestId'],
    req => requestPathTarget(req.params.requestId, userOf(req), (req.query.community_id as string | undefined) ?? null)],
  ['/providers/:providerId', ['providerId'],
    req => providerPathTarget(req.params.providerId, userOf(req))],
];

/** Every context route, for index.ts to put behind member authentication before mounting the router. */
export const PATH_CONTEXT_ROUTES: string[] = [];
for (const [base, ids, resolve] of contexts) {
  for (const kind of ['path', 'trust-card'] as const) {
    const route = `${base}/${kind}`;
    PATH_CONTEXT_ROUTES.push(route);
    router.get(route, respond(kind, ids, resolve));
  }
}

export default router;
