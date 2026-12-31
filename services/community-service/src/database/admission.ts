/**
 * Who gets in, decided in one place (Sprint 163, ADR-106).
 *
 * `communities.communities` alone says how joining works (`access_type`) and how many fit (`max_members`). An admitting
 * write locks the member rows it changes, then the community row, then the config row, reads the rule under that lock
 * and holds it to the commit. So a join that crosses a founder's save follows the rule from before it or the one after
 * it, never a mix. A new join has no member row to lock and starts at the community.
 *
 * The lock is FOR NO KEY UPDATE, never FOR UPDATE: it stops every writer of the row, the member-count trigger included,
 * and still lets foreign-key checks through. An evolution nudge holds the config row while its log insert checks the
 * community, so FOR UPDATE here would deadlock with it (gotcha a-check-outside-the-row-lock-lets-writes-cross).
 */
import { withTransaction, type TxQuery } from './db';

export interface AdmissionRule {
  creator_id: string;
  status: string | null;
  access_type: string | null;
  max_members: number | null;
  current_members: number;
}

/** Lock the community row until commit and read its rule from the locked row. Undefined when there is no such community. */
export async function lockCommunity(q: TxQuery, communityId: string): Promise<AdmissionRule | undefined> {
  const { rows } = await q(
    `SELECT creator_id, status, access_type, max_members, current_members
     FROM communities.communities WHERE id = $1 FOR NO KEY UPDATE`,
    [communityId]
  );
  return rows[0];
}

/**
 * Is this person an active admin of any of these communities? If so, they stay one until commit: their member rows are
 * locked, so a demotion or a departure waits. Take this before the community lock (member rows come first), and don't
 * rely on that lock for a role: a change of role alone never touches the community row.
 */
export async function holdAdminRole(q: TxQuery, communityIds: string[], userId: string): Promise<boolean> {
  const { rows } = await q(
    `SELECT id FROM communities.members
     WHERE community_id = ANY($1) AND user_id = $2 AND role = 'admin' AND status = 'active'
     ORDER BY id FOR SHARE`,
    [communityIds, userId]
  );
  return rows.length > 0;
}

/** Anything but 'public' asks first, as the join route has always read it (a NULL from old data included). */
export const requiresJoinApproval = (accessType: unknown): boolean => accessType !== 'public';

/**
 * Someone else inserted this person's member row after we looked for it and found none. The row can't be locked now,
 * behind the community lock, without reversing the lock order, so the whole admission starts again from the member row.
 */
export class LostMemberInsert extends Error {
  constructor() {
    super('member row inserted concurrently');
    this.name = 'LostMemberInsert';
  }
}

const RETRYABLE_TX_CODES = new Set(['40P01', '40001']);
export const ADMISSION_RETRY_MESSAGE = 'The change could not complete because of a concurrent change; please try again';

/** A crossing the database or the restart limit gave up on: nothing was written, and sending it again is safe (503). */
export const isAdmissionRetry = (error: any): boolean =>
  error instanceof LostMemberInsert || RETRYABLE_TX_CODES.has(error?.code);

const ATTEMPTS = 3;

/** One admission in one transaction, started again when it loses the race for a person's first member row. */
export async function withAdmission<T>(admit: (q: TxQuery) => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await withTransaction(admit);
    } catch (error) {
      if (!(error instanceof LostMemberInsert) || attempt === ATTEMPTS) throw error;
    }
  }
}
