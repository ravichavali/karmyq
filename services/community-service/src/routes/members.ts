import { Router, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { query, withTransaction, TxQuery } from '../database/db';
import { publishEvent } from '../events/publisher';
import { canSeeNonActiveMembers, shapeMemberRows } from '../utils/memberVisibility';
import { getLiveRole, LiveRole } from '../utils/liveRole';
import { canSelfDepart, classifyExistingMembership, departureStatus } from '../utils/memberLifecycle';
import { canonicalUuid } from '../utils/uuid';
import { planStaffChange, validateStaffBody, Refusal } from '../utils/staffTransitions';
import { assertWithinCapacity, CommunityFullError, COMMUNITY_FULL_MESSAGE } from '../database/memberCapacity';
import {
  ADMISSION_RETRY_MESSAGE, isAdmissionRetry, lockCommunity, LostMemberInsert, requiresJoinApproval, withAdmission,
} from '../database/admission';
import {
  sendSuccess,
  sendError,
  sendValidationError,
  sendNotFound,
  sendUnauthorized,
  sendForbidden,
  sendConflict,
  sendInternalError,
  HTTP_STATUS
} from '@karmyq/shared/utils/response';

const router = Router();

/**
 * Lock the target membership and every active admin in ONE user-id-ordered statement. PUT and DELETE
 * both call this, so concurrent staff writes always lock rows in the same order (no deadlock), and the
 * sole-admin decision is made on locked rows. Ids must already be canonical (canonicalUuid).
 */
async function lockTargetAndAdmins(q: TxQuery, communityId: string, userId: string) {
  const locked = await q(
    `SELECT user_id,role,status FROM communities.members
     WHERE community_id=$1 AND (user_id=$2 OR (role='admin' AND status='active'))
     ORDER BY user_id FOR UPDATE`,
    [communityId, userId]
  );
  const target = locked.rows.find((row: any) => row.user_id === userId);
  const activeAdmins = locked.rows.filter((row: any) => row.role === 'admin' && row.status === 'active');
  const isSoleActiveAdmin = activeAdmins.length <= 1 && activeAdmins.some((row: any) => row.user_id === userId);
  return { target, isSoleActiveAdmin };
}

// GET /communities/:communityId/members - Get all members of a community
router.get('/:communityId/members', async (req: Request, res: Response) => {
  try {
    const { communityId } = req.params;
    const { status = 'active' } = req.query;
    const callerId = (req as any).user?.userId as string | undefined;

    // R1 (Sprint 153, ADR-111): the member list is for live members. The caller's live role is read
    // first, so a non-member's request never reads a member row; one answer (403) for a foreign,
    // malformed or unknown community. BUG-062: only live admins/moderators list non-active members.
    const callerRole: LiveRole = await getLiveRole(String(communityId), callerId);
    if (!callerRole) {
      return sendForbidden(res, 'Only members of this community can see its members', { requestId: (req as any).id });
    }
    if (status !== 'active' && !canSeeNonActiveMembers(callerRole)) {
      return sendForbidden(res, 'Only community admins or moderators can list non-active members', { requestId: (req as any).id });
    }
    const result = await query(
      `SELECT
        m.id, m.user_id, m.role, m.status, m.joined_at,
        m.invited_by,
        u.name as user_name, u.email as user_email,
        inviter.name as invited_by_name,
        calculate_community_layer(m.user_id, m.community_id) as layer
      FROM communities.members m
      LEFT JOIN auth.users u ON m.user_id = u.id
      LEFT JOIN auth.users inviter ON m.invited_by = inviter.id
      WHERE m.community_id = $1 AND m.status = $2
      ORDER BY m.joined_at ASC`,
      [communityId, status]
    );

    const rows = shapeMemberRows(result.rows, callerId, callerRole);
    res.json({
      success: true,
      data: rows,
      count: rows.length,
    });
  } catch (error: any) {
    (req as any).logger?.error('Error fetching members', error instanceof Error ? error : new Error(String(error)), { service: 'community-service', endpoint: 'GET /:communityId/members' });
    res.status(500).json({
      success: false,
      message: 'Failed to fetch members',
      error: error.message,
    });
  }
});

async function issueMembershipToken(req: Request, userId: string, communityId: string): Promise<string | undefined> {
  try {
    const communitiesResult = await query(
      `SELECT c.id, c.name, m.role
       FROM communities.communities c
       JOIN communities.members m ON m.community_id = c.id
       WHERE m.user_id = $1 AND m.status = 'active'
       ORDER BY c.name`,
      [userId]
    );
    return jwt.sign(
      {
        userId,
        email: (req as any).user.email,
        communities: communitiesResult.rows.map((row: any) => ({ id: row.id, role: row.role, name: row.name })),
      },
      process.env.JWT_SECRET!,
      { expiresIn: '7d' }
    );
  } catch {
    (req as any).logger?.warn('Failed to generate membership refresh token', { userId, communityId });
    return undefined;
  }
}

type JoinOutcome =
  | { refused: 'not_found' | 'inactive' | 'full' | 'already_active' | 'already_pending' | 'staff_only' | 'changed' }
  | { member: Record<string, any>; memberStatus: 'active' | 'pending' };

/**
 * One join, decided from the caller's locked member row and then the locked community row (Sprint 163): the rule and the
 * cap it reads are the ones that hold when it commits. A lost first insert starts it again (withAdmission).
 */
async function admitJoin(q: TxQuery, communityId: string, userId: string, message: string | null): Promise<JoinOutcome> {
  const existing = (await q(
    `SELECT id, status FROM communities.members WHERE community_id = $1 AND user_id = $2 FOR UPDATE`,
    [communityId, userId]
  )).rows[0];
  const community = await lockCommunity(q, communityId);
  if (!community) return { refused: 'not_found' };
  if (community.status !== 'active') return { refused: 'inactive' };
  // A full community takes no request to join either: staff could not approve it.
  if (community.current_members >= (community.max_members ?? 0)) return { refused: 'full' };

  const classification = classifyExistingMembership(existing ? existing.status : undefined);
  if (classification !== 'new' && classification !== 'rejoin') return { refused: classification };

  const memberStatus = requiresJoinApproval(community.access_type) ? 'pending' : 'active';
  const result = classification === 'rejoin'
    ? await q(`UPDATE communities.members
        SET role='member',status=$3,join_request_message=$4,joined_at=CURRENT_TIMESTAMP
        WHERE community_id=$1 AND user_id=$2 AND status='left' RETURNING *`,
      [communityId, userId, memberStatus, message])
    : await q(`INSERT INTO communities.members(community_id,user_id,role,status,join_request_message)
        VALUES($1,$2,'member',$3,$4) ON CONFLICT (community_id, user_id) DO NOTHING RETURNING *`,
      [communityId, userId, memberStatus, message]);
  if (result.rowCount === 0) {
    if (classification === 'new') throw new LostMemberInsert();
    return { refused: 'changed' };
  }
  // ADR-106: the sync trigger counted the active row; re-check capacity after it, on this client.
  if (memberStatus === 'active') await assertWithinCapacity(q, communityId);
  return { member: result.rows[0], memberStatus };
}

// POST /communities/:communityId/join - Join a community, or ask to where joining needs approval
router.post('/:communityId/join', async (req: any, res: Response) => {
  try {
    const { message } = req.body;
    const user_id = req.user?.userId;
    if (!user_id) return sendUnauthorized(res, 'Authentication required');
    const { communityId } = req.params;

    const outcome = await withAdmission((q) => admitJoin(q, communityId, user_id, message || null));
    if ('refused' in outcome) {
      switch (outcome.refused) {
        case 'not_found': return sendNotFound(res, 'Community');
        case 'inactive': return sendError(res, 'COMMUNITY_INACTIVE', 'Community is not active', 400);
        case 'full': return sendError(res, 'COMMUNITY_FULL', COMMUNITY_FULL_MESSAGE, 400);
        case 'already_active': return sendConflict(res, 'You are already a member of this community');
        case 'already_pending': return sendConflict(res, 'You already have a pending join request for this community');
        // Decision 8: staff never reactivate; an admin lifts the block (inactive → left) and the person
        // then rejoins through this route. The code stays for clients that key on it.
        case 'staff_only':
          return sendError(res, 'MEMBERSHIP_RESTORE_REQUIRES_STAFF', 'Ask a community admin to lift the block; then you can rejoin', 409);
        case 'changed': return sendConflict(res, 'Your membership changed; please refresh and try again');
      }
    }
    const { member, memberStatus } = outcome;

    if (memberStatus === 'active') {
      await publishEvent('user_joined_community', { community_id: communityId, user_id, role: 'member' });
    } else {
      await publishEvent('join_request_created', { community_id: communityId, user_id, message });
    }
    const newToken = memberStatus === 'active'
      ? await issueMembershipToken(req, user_id, communityId)
      : undefined;
    res.status(200).json({
      success: true,
      data: {
        ...member,
        message: memberStatus === 'active' ? 'Successfully joined community' : 'Join request submitted. Waiting for approval.',
        ...(newToken ? { token: newToken } : {}),
      },
    });
  } catch (error: any) {
    if (error instanceof CommunityFullError) {
      return sendError(res, 'COMMUNITY_FULL', COMMUNITY_FULL_MESSAGE, 400);
    }
    if (isAdmissionRetry(error)) return sendError(res, 'ADMISSION_RETRY', ADMISSION_RETRY_MESSAGE, 503);
    (req as any).logger?.error('Error joining community', error instanceof Error ? error : new Error(String(error)), { service: 'community-service', endpoint: 'POST /:communityId/join' });
    return sendInternalError(res, 'Failed to join community', error);
  }
});

// POST /communities/:communityId/members - RETIRED (Sprint 147, BUG-107).
// Staff direct-add activated a person without their own action (ADR-106 decision 10's consent exception).
// People now enter only through their own join request (POST /:communityId/join, then staff approval for a
// private community) or invitation acceptance (social-graph POST /invitations/accept). Every authenticated
// UUID caller gets 410, whatever the role, body or community path, and this handler runs no SQL, opens no
// transaction and publishes no event.
router.post('/:communityId/members', (req: Request, res: Response) => {
  if (!canonicalUuid((req as any).user?.userId)) {
    return sendUnauthorized(res, 'Authentication required');
  }
  return sendError(res, 'MEMBER_DIRECT_ADD_RETIRED',
    'Direct member addition is retired. Ask the person to join or accept an invitation.', 410);
});

// PUT /communities/:communityId/members/:userId - Staff change to someone else's membership
// Sprint 144 (BUG-104, BUG-105, decision 8): the route executes the transition table in
// utils/staffTransitions.ts. Inside ONE transaction it locks the target and the active admins in the
// same user-id order as DELETE, then reads the caller's LIVE role on that client (ADR-102), plans, and
// writes. Every demotion or removal of staff is itself a locked PUT/DELETE over the same admin rows,
// so it serializes with this request: a moderator demoted before this lock is granted cannot write.
// SECURITY: the caller comes from the verified JWT; the legacy body admin_user_id is ignored.
router.put('/:communityId/members/:userId', async (req: Request, res: Response) => {
  try {
    const caller = (req as any).user?.userId;
    if (!caller) {
      return sendUnauthorized(res, 'Authentication required');
    }

    const communityId = canonicalUuid(req.params.communityId);
    const userId = canonicalUuid(req.params.userId);
    if (!communityId || !userId) {
      return sendValidationError(res, 'communityId and userId must be valid UUIDs');
    }
    const parsed = validateStaffBody(req.body);
    if (parsed.kind === 'refuse') return sendRefusal(res, parsed);

    // Early, lock-free refusal: a caller who is not staff now (or a moderator sending a role) never takes
    // row locks. The authoritative live-role read is repeated below, after the lock.
    const early = planStaffChange(await getLiveRole(communityId, caller), null, req.body);
    if (early.kind === 'refuse' && early.http === 403) return sendRefusal(res, early);

    const outcome = await withTransaction(async (q) => {
      const { target: targetRow, isSoleActiveAdmin } = await lockTargetAndAdmins(q, communityId, userId);
      const callerRole = await getLiveRole(communityId, caller, q);
      const target = targetRow ? { status: targetRow.status, role: targetRow.role, isSoleActiveAdmin } : null;

      const plan = planStaffChange(callerRole, target, req.body);
      if (plan.kind === 'refuse') return plan;
      if (plan.admits) {
        // Sprint 163: member rows first, then the community, whose live state and cap this approval is held to.
        const community = await lockCommunity(q, communityId);
        if (community?.status !== 'active') return 'inactive' as const;
      }

      const values: any[] = [communityId, userId];
      const assignments: string[] = [];
      if (plan.set.status) {
        values.push(plan.set.status);
        assignments.push(`status = $${values.length}`);
      }
      if (plan.set.role) {
        values.push(plan.set.role);
        assignments.push(`role = $${values.length}`);
      }
      // ADR-106: the sync trigger applies any active-delta of this status change.
      const updated = await q(
        `UPDATE communities.members SET ${assignments.join(', ')}
         WHERE community_id = $1 AND user_id = $2
         RETURNING *`,
        values
      );
      if (plan.admits) await assertWithinCapacity(q, communityId);
      return { member: updated.rows[0], callerRole };
    });

    if (outcome === 'inactive') return sendError(res, 'COMMUNITY_INACTIVE', 'Community is not active', 400);
    if ('kind' in outcome) return sendRefusal(res, outcome);

    // R2/R4 (Sprint 153): the updated row is cut to the caller's live audience, so a moderator who
    // approves a join never receives who invited the member.
    const [member] = outcome.member ? shapeMemberRows([outcome.member], caller, outcome.callerRole) : [undefined];
    res.json({
      success: true,
      data: member,
      message: 'Member updated successfully',
    });
  } catch (error: any) {
    if (error instanceof CommunityFullError) {
      return sendError(res, 'COMMUNITY_FULL', COMMUNITY_FULL_MESSAGE, 400);
    }
    if (isAdmissionRetry(error)) return sendError(res, 'ADMISSION_RETRY', ADMISSION_RETRY_MESSAGE, 503);
    (req as any).logger?.error('Error updating member', error instanceof Error ? error : new Error(String(error)), { service: 'community-service', endpoint: 'PUT /:communityId/members/:userId' });
    return sendInternalError(res, 'Failed to update member', error);
  }
});

function sendRefusal(res: Response, refusal: Refusal) {
  return sendError(res, refusal.code, refusal.message, refusal.http);
}

// DELETE /communities/:communityId/members/:userId - Remove member (leave or kick)
router.delete('/:communityId/members/:userId', async (req: Request, res: Response) => {
  try {
    // SECURITY (ADR-064): the caller's identity comes from the verified JWT, never the
    // request body. Reading admin_user_id from req.body let an attacker spoof an admin —
    // or set it equal to the target userId to fake a "self-remove" and skip the admin
    // check entirely. Mirror the PUT handler's JWT-caller pattern.
    const caller = (req as any).user?.userId;

    if (!caller) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required',
      });
    }

    // Sprint 144 (BUG-104): canonical path ids; the JWT id is compared as issued.
    const communityId = canonicalUuid(req.params.communityId);
    const userId = canonicalUuid(req.params.userId);
    if (!communityId || !userId) {
      return sendValidationError(res, 'communityId and userId must be valid UUIDs');
    }

    // Check if self-remove or admin remove
    const isSelfRemove = userId === caller;

    // Removing someone else needs a live admin: an early, lock-free refusal here, and the authoritative
    // re-read below on the transaction client after the row lock (ADR-102). Every demotion of an admin
    // locks the same admin rows, so a demotion that commits first is seen there.
    if (!isSelfRemove && (await getLiveRole(communityId, caller)) !== 'admin') {
      return sendForbidden(res, 'Only admins can remove other members');
    }

    const outcome = await withTransaction(async (q) => {
      const { target, isSoleActiveAdmin } = await lockTargetAndAdmins(q, communityId, userId);
      if (!isSelfRemove && (await getLiveRole(communityId, caller, q)) !== 'admin') return 'forbidden' as const;
      if (!target) return 'not_found' as const;
      if (isSelfRemove && !canSelfDepart(target.status)) return 'invalid_departure' as const;
      if (isSoleActiveAdmin) return 'last_admin' as const;
      // ADR-106: the sync trigger applies the active → left/inactive decrement.
      await q(`UPDATE communities.members SET status=$3 WHERE community_id=$1 AND user_id=$2`,
        [communityId, userId, departureStatus(isSelfRemove)]);
      return { wasActive: target.status === 'active' };
    });

    if (outcome === 'forbidden') {
      return sendForbidden(res, 'Only admins can remove other members');
    }
    if (outcome === 'not_found') {
      return res.status(404).json({ success: false, message: 'Member not found' });
    }
    if (outcome === 'invalid_departure') {
      return sendConflict(res, 'Only active or pending memberships can be left directly');
    }
    if (outcome === 'last_admin') {
      return res.status(400).json({ success: false, message: 'Cannot remove the last admin. Assign another admin first.' });
    }

    const newToken = isSelfRemove && outcome.wasActive
      ? await issueMembershipToken(req, caller, communityId)
      : undefined;
    await publishEvent('user_left_community', {
      community_id: communityId,
      user_id: userId,
      removed_by: caller,
      is_self_remove: isSelfRemove,
    });
    res.json({
      success: true,
      data: { ...(newToken ? { token: newToken } : {}) },
      message: isSelfRemove ? 'Left community successfully' : 'Member removed successfully',
    });
  } catch (error: any) {
    (req as any).logger?.error('Error removing member', error instanceof Error ? error : new Error(String(error)), { service: 'community-service', endpoint: 'DELETE /:communityId/members/:userId' });
    return sendInternalError(res, 'Failed to remove member', error);
  }
});

export default router;
