import type { Query } from '@karmyq/shared';
import type { NotificationType } from '../templates/notificationTemplates';
import type { ActivityKind } from '../email/messages';

export interface Channels {
  in_app_enabled: boolean;
  push_enabled: boolean;
  email_enabled: boolean;
}

/** What a member who never chose gets. The columns of both preference tables have the same defaults. */
export const DEFAULT_CHANNELS: Channels = { in_app_enabled: true, push_enabled: true, email_enabled: true };

/** In-app and push: the choice for this event, or the general one. Email has its own rule below. */
export async function channelsFor(q: Query, userId: string, type: NotificationType): Promise<Channels> {
  const general = (await q(
    'SELECT in_app_enabled, push_enabled, email_enabled FROM notifications.global_preferences WHERE user_id = $1',
    [userId]
  )).rows[0];
  if (!general) {
    await q('INSERT INTO notifications.global_preferences (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING', [userId]);
    return DEFAULT_CHANNELS;
  }
  const forEvent = (await q(
    `SELECT in_app_enabled, push_enabled, email_enabled FROM notifications.preferences
     WHERE user_id = $1 AND event_type = $2 AND community_id IS NULL`,
    [userId, type]
  )).rows[0];
  return forEvent ?? general;
}

/**
 * Hold the member's switches until the transaction ends, for a message that is about to leave. Someone who switches email
 * off then waits for the one that is leaving, so nothing leaves after they are told that it is off. No screen or
 * route writes a switch for a single event yet; one that does must write this row as well. Answers the key of the off link.
 */
export async function holdSwitches(q: Query, userId: string): Promise<string> {
  await q('INSERT INTO notifications.global_preferences (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING', [userId]);
  return (await q('SELECT email_off_key FROM notifications.global_preferences WHERE user_id = $1 FOR SHARE', [userId])).rows[0].email_off_key;
}

/** The notice that says the same thing as an email kind: a choice made for either one counts for the email. */
const NOTICE_OF: Record<ActivityKind, NotificationType> = {
  offer_received: 'match_created',
  offer_accepted: 'match_accepted',
};

/**
 * May this kind of activity email go to this member? The one rule, asked when a message is queued and again just before
 * it is sent (Sprint 164). The member's general switch is a veto: when it is off, no row for an event turns email on.
 * When it is on, or was never touched, a row for the event can still turn that kind off. NULL in such a row means that
 * the switch wasn't sent, so it follows the general one.
 */
export async function allowsActivityEmail(q: Query, userId: string, kind: ActivityKind): Promise<boolean> {
  const { rows } = await q(
    `SELECT 1 FROM notifications.global_preferences WHERE user_id = $1 AND email_enabled = FALSE
     UNION ALL
     SELECT 1 FROM notifications.preferences
     WHERE user_id = $1 AND event_type = ANY($2) AND community_id IS NULL AND email_enabled = FALSE
     LIMIT 1`,
    [userId, [kind, NOTICE_OF[kind]]]
  );
  return rows.length === 0;
}
