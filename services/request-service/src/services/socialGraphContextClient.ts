import axios from 'axios';
import {
  ContextIdentitySchema,
  RelationshipContextSchema,
  type ContextIdentity,
  type RelationshipContext,
} from '@karmyq/shared';
import { isUuid } from '../utils/uuid';

const topologySchema = RelationshipContextSchema
  .omit({ request: true, counterpart: true })
  .extend({ counterpart: ContextIdentitySchema })
  .strict();

export type RelationshipTopology = Omit<RelationshipContext, 'request' | 'counterpart'> & {
  counterpart: ContextIdentity;
};

export type RelationshipContextFailureKind = 'configuration' | 'transport' | 'upstream' | 'contract';

export class RelationshipContextUnavailableError extends Error {
  readonly kind: RelationshipContextFailureKind;
  readonly cause?: unknown;

  constructor(kind: RelationshipContextFailureKind = 'transport', cause?: unknown) {
    super('Relationship context is temporarily unavailable');
    this.name = 'RelationshipContextUnavailableError';
    this.kind = kind;
    this.cause = cause;
  }
}

function requiredInternalSecret(): string {
  const secret = process.env.INTERNAL_SECRET;
  if (!secret) {
    throw new RelationshipContextUnavailableError(
      'configuration',
      new Error('INTERNAL_SECRET is not configured for relationship context'),
    );
  }
  return secret;
}

/**
 * The internal social-graph origin, from a fixed allowlist. Any other configured value fails closed before a
 * request is built, so the service secret never goes to an unexpected host.
 */
function internalSocialGraphOrigin(): string {
  const configured = (process.env.SOCIAL_GRAPH_API_URL || 'http://social-graph-service:3010')
    .replace(/\/+$/, '');

  switch (configured) {
    case 'http://social-graph-service:3010':
    case 'http://social-graph-service-test:3010':
    case 'http://localhost:3010':
      return configured;
    default:
      throw new RelationshipContextUnavailableError(
        'configuration',
        new Error('SOCIAL_GRAPH_API_URL is not a supported internal social-graph origin'),
      );
  }
}

function relationshipContextUrl(): string {
  return `${internalSocialGraphOrigin()}/internal/relationship-context`;
}

/**
 * One internal social-graph call (GET without a body, POST with one): 2.5 s timeout, a transport failure and a `success !== true` body both become
 * RelationshipContextUnavailableError. Returns the response body for the caller's own contract check.
 */
async function callInternal(
  config: { url: string; body?: unknown; headers: Record<string, string> },
  what: string,
): Promise<{ data?: unknown }> {
  const options = { timeout: 2500, headers: config.headers };
  let response;
  try {
    response = config.body === undefined
      ? await axios.get(config.url, options)
      : await axios.post(config.url, config.body, options);
  } catch (error) {
    throw new RelationshipContextUnavailableError('transport', error);
  }
  if (response.data?.success !== true) {
    throw new RelationshipContextUnavailableError('upstream', new Error(`Social graph ${what} call was unsuccessful`));
  }
  return response.data;
}

/** Strict, timeout-bounded service call. Browser auth is intentionally not accepted or forwarded. */
export async function fetchRelationshipTopology(
  viewerId: string,
  counterpartId: string,
): Promise<RelationshipTopology> {
  const secret = requiredInternalSecret();
  const endpoint = relationshipContextUrl();

  const body = await callInternal(
    { url: endpoint, body: { viewerId, counterpartId }, headers: { 'x-internal-secret': secret } },
    'relationship context',
  );

  let topology: RelationshipTopology;
  try {
    topology = topologySchema.parse(body.data) as RelationshipTopology;
  } catch (error) {
    throw new RelationshipContextUnavailableError('contract', error);
  }
  if (topology.viewer.id !== viewerId || topology.counterpart.id !== counterpartId) {
    throw new RelationshipContextUnavailableError(
      'contract',
      new Error('Social graph relationship context anchors do not match the requested pair'),
    );
  }
  return topology;
}

/**
 * Sprint 153 (ADR-111, R3): headers for social-graph's internal path, batch and trust-card routes. The caller
 * has already placed the viewer in a context; the community, when given, is one the viewer is active in.
 * No user token is sent.
 */
function internalPathHeaders(viewerId: string, communityId: string | null): Record<string, string> {
  if (!isUuid(viewerId) || (communityId !== null && !isUuid(communityId))) {
    throw new RelationshipContextUnavailableError('contract', new Error('Invalid viewer or community id'));
  }
  return {
    'x-internal-secret': requiredInternalSecret(),
    'x-viewer-id': viewerId,
    ...(communityId ? { 'x-community-id': communityId } : {}),
  };
}

async function internalGet(route: 'paths' | 'trust-card', viewerId: string, targetId: string, communityId: string | null) {
  if (!isUuid(targetId)) {
    throw new RelationshipContextUnavailableError('contract', new Error('Invalid target id'));
  }
  const headers = internalPathHeaders(viewerId, communityId);
  const url = `${internalSocialGraphOrigin()}/internal/${route}/${targetId}`;
  const body = await callInternal({ url, headers }, route);
  if (!body.data || typeof body.data !== 'object') {
    throw new RelationshipContextUnavailableError('upstream', new Error(`Social graph ${route} call was unsuccessful`));
  }
  return body.data as Record<string, unknown>;
}

/** A connection path between a viewer and a target the caller has placed in a context (R3). */
export function fetchContextPath(viewerId: string, targetId: string, communityId: string | null) {
  return internalGet('paths', viewerId, targetId, communityId);
}

/** A trust card for a target the caller has placed in a context (R3). */
export function fetchContextTrustCard(viewerId: string, targetId: string, communityId: string | null) {
  return internalGet('trust-card', viewerId, targetId, communityId);
}

/**
 * Degrees of separation for the feed ranker (R3, server-side caller): the targets are requesters of requests
 * the viewer may read. Platform scope; degrees only.
 */
export async function fetchBatchDegrees(
  viewerId: string,
  targetIds: string[],
): Promise<Map<string, number | null>> {
  const headers = internalPathHeaders(viewerId, null);
  const targets = targetIds.filter(isUuid);
  const body = await callInternal(
    { url: `${internalSocialGraphOrigin()}/internal/paths/batch`, body: { target_user_ids: targets }, headers },
    'batch',
  );
  if (!Array.isArray(body.data)) {
    throw new RelationshipContextUnavailableError('upstream', new Error('Social graph batch call was unsuccessful'));
  }
  const wanted = new Set(targets);
  const degrees = new Map<string, number | null>();
  for (const item of body.data as Array<{ target_user_id?: unknown; degrees_of_separation?: unknown }>) {
    if (typeof item?.target_user_id !== 'string' || !wanted.has(item.target_user_id)) continue;
    degrees.set(item.target_user_id, typeof item.degrees_of_separation === 'number' ? item.degrees_of_separation : null);
  }
  return degrees;
}
