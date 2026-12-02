/**
 * Invitation generation as one transaction on one checked-out client (Sprint 147, BUG-109).
 *
 * Authority is the caller's own ACTIVE membership row in the selected community, share-locked on this client,
 * followed by a live-role read on the same client (ADR-102). An absent lock result is always a refusal: a
 * membership committed after the lock would be visible to the role read without being locked, and a removal
 * could then finish before this invitation commits. JWT claims and memberships in other communities never
 * authorize generation. Any active member (any role, NULL included) may generate, in a public or private
 * community, and a full community still generates: generation reserves no place (acceptance checks capacity).
 *
 * Lock order: the caller's member row (FOR SHARE) → the new invitation row → the caller's stats row. The
 * community row is never locked here.
 *
 * Codes come from the existing auth.generate_invitation_code. A colliding code is never reused: the INSERT is
 * ON CONFLICT DO NOTHING, and a lost race generates and inserts again on this client, at most three attempts in
 * all, then 503 ADMISSION_RETRY. Only a newly inserted code increments total_invitations_sent, exactly once.
 * Success is returned, and logged without the bearer code, only after COMMIT.
 */
import type { PoolClient } from 'pg';
import { pool } from '../config/database';
import { logger } from '../config/logger';
import { getLiveRole } from '../database/liveRole';
import { resolveCommunityContext } from './communityContext';

export interface GeneratedInvitation {
  code: string;
  created_at: Date;
}

/** A refusal with its HTTP status and ADR-074 code. Anything else escaping generateInvitation is unexpected. */
export class InvitationGenerationError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'InvitationGenerationError';
    this.status = status;
    this.code = code;
  }
}

const MAX_ATTEMPTS = 3;
const RETRYABLE_CODES = new Set(['40P01', '40001']);

const refuse = (status: number, code: string, message: string) => new InvitationGenerationError(status, code, message);
const retry = () => refuse(503, 'ADMISSION_RETRY', 'The invitation could not be created because of a concurrent change; please try again');

/**
 * The community to generate for, by the same precedence as trust paths (communityContext.ts): the explicit
 * X-Community-ID header when present and non-empty, otherwise the JWT currentCommunityId hint. A non-empty header
 * that is not exactly a UUID (an array, whitespace, padding, a comma-joined duplicate) is 400 even when the hint is
 * valid. Unlike trust paths there is no platform fallback: no usable community is 400. Returns the canonical
 * lower-case UUID.
 */
export function resolveGenerationCommunity(header: unknown, hint: unknown): string {
  // Non-string input (an array header, a non-string claim) is rejected by isUuid inside the resolver.
  const resolved = resolveCommunityContext(header as string | undefined, hint as string | undefined);
  if (!resolved.ok) throw refuse(400, 'VALIDATION_ERROR', resolved.reason!);
  if (resolved.context!.scope === 'platform') throw refuse(400, 'VALIDATION_ERROR', 'Choose a community to invite people to');
  return resolved.context!.communityId.toLowerCase();
}

async function mint(client: PoolClient, userId: string, communityId: string): Promise<GeneratedInvitation> {
  const locked = (await client.query(
    `SELECT user_id FROM communities.members
     WHERE community_id = $1 AND user_id = $2 AND status = 'active'
     FOR SHARE`,
    [communityId, userId]
  )).rows.length > 0;
  if (!locked || !(await getLiveRole(communityId, userId, client))) {
    throw refuse(403, 'FORBIDDEN', 'Only active members of this community can create invitations');
  }

  const user = (await client.query(`SELECT name FROM auth.users WHERE id = $1`, [userId])).rows[0];
  // communities.members.user_id cascades on user deletion, so a locked active membership implies the user row.
  if (!user) throw new Error(`Invariant: locked member ${userId} of community ${communityId} has no auth.users row`);

  const year = new Date().getFullYear();
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const code: string = (await client.query(
      `SELECT auth.generate_invitation_code($1, $2) AS code`,
      [user.name, year]
    )).rows[0].code;
    const inserted = (await client.query(
      `INSERT INTO auth.user_invitations
       (inviter_id, invitee_id, community_id, invitation_code, invitation_method)
       VALUES ($1, NULL, $2, $3, 'link')
       ON CONFLICT (invitation_code) DO NOTHING
       RETURNING invitation_code, invited_at`,
      [userId, communityId, code]
    )).rows[0];
    if (!inserted) continue;

    await client.query(
      `INSERT INTO auth.inviter_stats (user_id, community_id, total_invitations_sent)
       VALUES ($1, $2, 1)
       ON CONFLICT (user_id, community_id) DO UPDATE
       SET total_invitations_sent = auth.inviter_stats.total_invitations_sent + 1,
           last_computed = NOW()`,
      [userId, communityId]
    );
    return { code: inserted.invitation_code, created_at: inserted.invited_at };
  }
  throw retry();
}

function toGenerationError(error: unknown): unknown {
  if (error instanceof InvitationGenerationError) return error;
  const { code } = (error ?? {}) as { code?: string };
  return code && RETRYABLE_CODES.has(code) ? retry() : error;
}

/**
 * Generate an invitation code for the verified caller `userId` in `communityId` (both UUIDs). Resolves only
 * after COMMIT; logs only after the client is released. Throws InvitationGenerationError for a refusal
 * (everything rolled back) and rethrows anything else unchanged. A client whose ROLLBACK fails is destroyed
 * rather than returned to the pool. No automatic retry beyond the three code attempts: a retryable failure
 * surfaces as 503 ADMISSION_RETRY for the caller to resend.
 */
export async function generateInvitation(input: { userId: string; communityId: string }): Promise<GeneratedInvitation> {
  const userId = input.userId.toLowerCase();
  const communityId = input.communityId.toLowerCase();
  const client = await pool.connect();
  let outcome: GeneratedInvitation;
  try {
    await client.query('BEGIN');
    outcome = await mint(client, userId, communityId);
    await client.query('COMMIT');
  } catch (error) {
    const rollbackError = await client.query('ROLLBACK').then(() => undefined, (failure: Error) => failure);
    client.release(rollbackError);
    throw toGenerationError(error);
  }
  client.release();

  logger.info('Invitation code generated', { userId, communityId });
  return outcome;
}
