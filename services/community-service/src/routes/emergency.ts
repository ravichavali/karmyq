/**
 * Community emergency radio routes (Sprint 158). Online preparation only: no route relays an offline
 * packet, and no transmit lease is issued while EMERGENCY_LEASE_RELEASE_GATE is false.
 *
 * Every gate re-derives the caller's role live (ADR-102); the JWT claim is never read here. People data
 * leaves only through the person-field allowlist (the admin's pending-request list).
 */
import { Router, Request, Response } from 'express';
import { projectPersonRow, projectPersonRows } from '@karmyq/shared/privacy/person-fields';
import { query, withTransaction } from '../database/db';
import { getLiveRole } from '../utils/liveRole';
import {
  EMERGENCY_LEASE_RELEASE_GATE,
  EmergencyError,
  approveEnrollment,
  issueLease,
  memberView,
  ownEnrollment,
  pendingRequests,
  registerAdminKey,
  registerGateway,
  activeGateways,
  revokeGateway,
  rotate,
  submitConsent,
  updatePolicy,
} from '../services/emergencyPolicy';
import { loadReleaseKey, type ReleaseKey } from '../services/emergencyReleaseKey';

type Params = { communityId: string };
type GatewayParams = Params & { gatewayId: string };

/** Loaded once per process from the fixed secret mount; absent means no lease and not available. */
let releaseKey: ReleaseKey | null | undefined;
const currentReleaseKey = (): ReleaseKey | null => (releaseKey === undefined ? (releaseKey = loadReleaseKey()) : releaseKey);

const router = Router();

function respondError(req: Request<any>, res: Response, error: unknown, action: string) {
  if (error instanceof EmergencyError) {
    return res.status(error.status).json({ success: false, message: error.message, error: error.code });
  }
  (req as any).logger?.error(`Emergency ${action} failed`, error instanceof Error ? error : new Error(String(error)), { service: 'community-service' });
  return res.status(500).json({ success: false, message: `Failed to ${action}`, error: 'INTERNAL_ERROR' });
}

async function requireRole(req: Request<any>, res: Response, need: 'member' | 'admin'): Promise<string | null> {
  const userId = (req as any).user?.userId as string | undefined;
  if (!userId) {
    res.status(401).json({ success: false, message: 'Authentication required', error: 'UNAUTHORIZED' });
    return null;
  }
  const role = await getLiveRole(req.params.communityId, userId);
  if (!role || (need === 'admin' && role !== 'admin')) {
    res.status(403).json({
      success: false,
      message: need === 'admin' ? 'Only a community admin can do this' : 'You must be a member of this community',
      error: need === 'admin' ? 'ADMIN_REQUIRED' : 'MEMBERSHIP_REQUIRED',
    });
    return null;
  }
  return userId;
}

router.get('/:communityId/emergency', async (req: Request<Params>, res: Response) => {
  try {
    const userId = await requireRole(req, res, 'member');
    if (!userId) return;
    const view = await memberView(query, req.params.communityId, userId, currentReleaseKey());
    res.json({ success: true, data: projectPersonRow('emergency_policy_view', ['member'], view) });
  } catch (error) { respondError(req, res, error, 'read emergency mode'); }
});

router.put('/:communityId/emergency', async (req: Request<Params>, res: Response) => {
  try {
    const userId = await requireRole(req, res, 'admin');
    if (!userId) return;
    await withTransaction((q) => updatePolicy(q, req.params.communityId, userId, req.body ?? {}));
    const view = await memberView(query, req.params.communityId, userId, currentReleaseKey());
    res.json({ success: true, data: projectPersonRow('emergency_policy_view', ['member'], view) });
  } catch (error) { respondError(req, res, error, 'update emergency mode'); }
});

router.post('/:communityId/emergency/admin-keys', async (req: Request<Params>, res: Response) => {
  try {
    const userId = await requireRole(req, res, 'admin');
    if (!userId) return;
    const data = await withTransaction((q) => registerAdminKey(q, req.params.communityId, userId, req.body ?? {}));
    res.status(201).json({ success: true, data });
  } catch (error) { respondError(req, res, error, 'register the admin device'); }
});

router.post('/:communityId/emergency/enrollment/me/consent', async (req: Request<Params>, res: Response) => {
  try {
    const userId = await requireRole(req, res, 'member');
    if (!userId) return;
    const data = await withTransaction((q) => submitConsent(q, req.params.communityId, userId, req.body ?? {}));
    res.status(201).json({ success: true, data });
  } catch (error) { respondError(req, res, error, 'record consent'); }
});

router.get('/:communityId/emergency/enrollment-requests', async (req: Request<Params>, res: Response) => {
  try {
    const userId = await requireRole(req, res, 'admin');
    if (!userId) return;
    const rows = await pendingRequests(query, req.params.communityId);
    res.json({ success: true, data: projectPersonRows('emergency_enrollment_request', rows, () => ['admin']) });
  } catch (error) { respondError(req, res, error, 'list enrollment requests'); }
});

router.post('/:communityId/emergency/enrollments', async (req: Request<Params>, res: Response) => {
  try {
    const userId = await requireRole(req, res, 'admin');
    if (!userId) return;
    const data = await withTransaction((q) => approveEnrollment(q, req.params.communityId, userId, req.body ?? {}));
    res.status(201).json({ success: true, data });
  } catch (error) { respondError(req, res, error, 'enroll the member'); }
});

router.get('/:communityId/emergency/enrollment/me', async (req: Request<Params>, res: Response) => {
  try {
    const userId = await requireRole(req, res, 'member');
    if (!userId) return;
    const data = await ownEnrollment(query, req.params.communityId, userId);
    if (!data) return res.status(404).json({ success: false, message: 'No current enrollment for you', error: 'NOT_ENROLLED' });
    res.json({ success: true, data: projectPersonRow('emergency_own_enrollment', ['self'], data) });
  } catch (error) { respondError(req, res, error, 'read your enrollment'); }
});

router.post('/:communityId/emergency/transmit-lease/me', async (req: Request<Params>, res: Response) => {
  try {
    const userId = await requireRole(req, res, 'member');
    if (!userId) return;
    const data = await issueLease(query, req.params.communityId, userId, req.body ?? {}, {
      gateOpen: EMERGENCY_LEASE_RELEASE_GATE,
      releaseKey: EMERGENCY_LEASE_RELEASE_GATE ? currentReleaseKey() : null,
    });
    res.json({ success: true, data });
  } catch (error) { respondError(req, res, error, 'issue a transmit lease'); }
});

router.get('/:communityId/emergency/gateways', async (req: Request<Params>, res: Response) => {
  try {
    const userId = await requireRole(req, res, 'admin');
    if (!userId) return;
    const rows = await activeGateways(query, req.params.communityId);
    res.json({ success: true, data: projectPersonRows('emergency_gateway', rows, () => ['admin']) });
  } catch (error) { respondError(req, res, error, 'list gateways'); }
});

router.post('/:communityId/emergency/gateways', async (req: Request<Params>, res: Response) => {
  try {
    const userId = await requireRole(req, res, 'admin');
    if (!userId) return;
    const data = await withTransaction((q) => registerGateway(q, req.params.communityId, userId, req.body ?? {}, currentReleaseKey()));
    res.status(201).json({ success: true, data });
  } catch (error) { respondError(req, res, error, 'approve the gateway'); }
});

router.post('/:communityId/emergency/gateways/:gatewayId/revoke', async (req: Request<GatewayParams>, res: Response) => {
  try {
    const userId = await requireRole(req, res, 'admin');
    if (!userId) return;
    const data = await withTransaction((q) => revokeGateway(q, req.params.communityId, req.params.gatewayId));
    res.json({ success: true, data });
  } catch (error) { respondError(req, res, error, 'revoke the gateway'); }
});

router.post('/:communityId/emergency/rotate', async (req: Request<Params>, res: Response) => {
  try {
    const userId = await requireRole(req, res, 'admin');
    if (!userId) return;
    const data = await withTransaction((q) => rotate(q, req.params.communityId, userId, req.body ?? {}, currentReleaseKey()));
    res.json({ success: true, data });
  } catch (error) { respondError(req, res, error, 'rotate the community key'); }
});

export default router;
