import { getClient, query } from '../database/db';
import { generateNotification, NotificationType, notificationTemplates } from '../templates/notificationTemplates';
import { EventEmitter } from 'events';
import type { Query } from '@karmyq/shared';
import type { ActivityKind } from '../email/messages';
import { queueActivityEmail } from '../email/outbox';
import { Channels, channelsFor, DEFAULT_CHANNELS } from './preferences';

/** Says that a notice was stored. Each open stream then reads it again and writes it through the delivery gate. */
export const notificationEmitter = new EventEmitter();
// One listener for each open stream, so there is no number that means a leak.
notificationEmitter.setMaxListeners(0);

interface CreateNotificationParams {
  user_id: string;
  type: NotificationType;
  /** The person its words name, or null when they name nobody. Stored as `data.actor_id`. */
  actor_id: string | null;
  data: Record<string, any>;
  /** Also tell them by email. In-app and email are separate choices: switching one off leaves the other. */
  email?: { kind: ActivityKind; subject_id: string };
}

/**
 * Types that a person gets once for the thing they are about, whatever is delivered twice: the event queue runs a failed
 * job again from its start. The fields are what makes two notices the same one. A vote's notice names the community,
 * because a member of both sides of a merge gets one in each.
 */
const ONCE_PER: Partial<Record<NotificationType, readonly string[]>> = {
  match_created: ['match_id'],
  match_accepted: ['match_id'],
  match_cancelled: ['match_id'],
  match_completed: ['match_id'],
  split_vote_started: ['proposal_id', 'community_id'],
  split_vote_closed: ['proposal_id', 'community_id'],
  fusion_vote_started: ['proposal_id', 'community_id'],
  fusion_vote_closed: ['proposal_id', 'community_id'],
};

/** Has this person had this notice already? Takes a lock until the transaction ends, so the answer still holds then. */
async function alreadyTold(q: Query, user_id: string, type: NotificationType, data: Record<string, any>): Promise<boolean> {
  const fields = ONCE_PER[type];
  if (!fields?.every((field) => typeof data[field] === 'string')) return false;
  const identity = Object.fromEntries(fields.map((field) => [field, data[field]]));
  await q('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
    [['notification', type, user_id, ...Object.values(identity)].join(':')]);
  const existing = await q(
    'SELECT id FROM notifications.notifications WHERE user_id=$1 AND type=$2 AND data @> $3::jsonb LIMIT 1',
    [user_id, type, JSON.stringify(identity)]
  );
  return existing.rows.length > 0;
}

/** A notice that names someone or quotes something must say who and what, or nobody can find it again to take it back. */
function assertTraceable(type: NotificationType, actor_id: string | null, data: Record<string, any>): void {
  const { names, quotes } = notificationTemplates[type];
  if ((names === 'actor') !== (actor_id !== null)) {
    throw new Error(`Notice ${type} names ${names}, but actor_id is ${actor_id === null ? 'null' : 'set'}`);
  }
  const missing = quotes.filter((field) => typeof data[field] !== 'string');
  if (missing.length) throw new Error(`Notice ${type} quotes something but doesn't store ${missing.join(', ')}`);
}

/**
 * Store a notice, and queue its email, in one transaction on one connection (Sprint 164): the member's choices, the
 * once-only check, the notice and the email all stand or fall together. Nobody is told here. The live stream and the
 * email sender follow after the commit, each through the delivery gate.
 */
export async function createNotification(params: CreateNotificationParams) {
  const { user_id, type, actor_id, email } = params;
  const data = actor_id === null ? params.data : { ...params.data, actor_id };
  assertTraceable(type, actor_id, data);

  const client = await getClient();
  const q: Query = (sql, values) => client.query(sql, values as any[]);
  let created: any;
  try {
    await q('BEGIN');
    const wanted = notificationTemplates[type].channels.in_app && (await channelsFor(q, user_id, type)).in_app_enabled;
    if (!wanted) {
      console.log(`Notification ${type} skipped for user ${user_id} (switched off)`);
    } else if (!(await alreadyTold(q, user_id, type, data))) {
      const notification = generateNotification(type, data);
      const conflict = type === 'directed_request_created'
        ? "ON CONFLICT (user_id, (data->>'request_id')) WHERE type = 'directed_request_created' DO NOTHING"
        : '';
      created = (await q(
        `INSERT INTO notifications.notifications
         (user_id, type, title, body, data, action_url)
         VALUES ($1, $2, $3, $4, $5, $6)
         ${conflict}
         RETURNING *`,
        [user_id, notification.type, notification.title, notification.body, JSON.stringify(notification.data), notification.action_url]
      )).rows[0];
    }
    if (email) await queueActivityEmail(q, user_id, email.kind, email.subject_id);
    await q('COMMIT');
  } catch (error) {
    await q('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }

  if (!created) return null;
  notificationEmitter.emit('notification', { user_id, notification: created });
  console.log(`✅ Notification created: ${type} for user ${user_id}`);
  return created;
}

// Get user's notifications
export async function getUserNotifications(user_id: string, limit: number = 50, offset: number = 0) {
  const result = await query(
    `SELECT * FROM notifications.notifications
     WHERE user_id = $1
     ORDER BY created_at DESC
     LIMIT $2 OFFSET $3`,
    [user_id, limit, offset]
  );

  return result.rows;
}

// Get unread count
export async function getUnreadCount(user_id: string) {
  const result = await query(
    `SELECT COUNT(*) as count
     FROM notifications.notifications
     WHERE user_id = $1 AND read = FALSE`,
    [user_id]
  );

  return parseInt(result.rows[0].count);
}

// Mark notification as read
export async function markAsRead(notification_id: string, user_id: string) {
  const result = await query(
    `UPDATE notifications.notifications
     SET read = TRUE, read_at = CURRENT_TIMESTAMP
     WHERE id = $1 AND user_id = $2
     RETURNING *`,
    [notification_id, user_id]
  );

  return result.rows[0];
}

// Mark all as read
export async function markAllAsRead(user_id: string) {
  const result = await query(
    `UPDATE notifications.notifications
     SET read = TRUE, read_at = CURRENT_TIMESTAMP
     WHERE user_id = $1 AND read = FALSE`,
    [user_id]
  );

  return result.rowCount || 0;
}

// Delete notification
export async function deleteNotification(notification_id: string, user_id: string) {
  const result = await query(
    `DELETE FROM notifications.notifications
     WHERE id = $1 AND user_id = $2
     RETURNING *`,
    [notification_id, user_id]
  );

  return result.rows[0];
}

// Get user preferences
export async function getUserPreferences(user_id: string) {
  const globalPrefs = await query(
    `SELECT id, user_id, in_app_enabled, push_enabled, email_enabled, quiet_hours_start, quiet_hours_end, timezone,
            created_at, updated_at
     FROM notifications.global_preferences
     WHERE user_id = $1`,
    [user_id]
  );

  const eventPrefs = await query(
    `SELECT * FROM notifications.preferences
     WHERE user_id = $1`,
    [user_id]
  );

  return {
    global: globalPrefs.rows[0] || null,
    events: eventPrefs.rows,
  };
}

// Update global preferences. A switch that isn't sent keeps its value, or gets the default on a first save.
export async function updateGlobalPreferences(user_id: string, preferences: Partial<Channels>) {
  const names = Object.keys(DEFAULT_CHANNELS) as (keyof Channels)[];
  const sent = names.map((name) => preferences[name] ?? null);
  const result = await query(
    `INSERT INTO notifications.global_preferences AS mine (user_id, ${names.join(', ')})
     VALUES ($1, ${names.map((name, i) => `COALESCE($${i + 2}::boolean, ${DEFAULT_CHANNELS[name]})`).join(', ')})
     ON CONFLICT (user_id) DO UPDATE SET
       ${names.map((name, i) => `${name} = COALESCE($${i + 2}::boolean, mine.${name})`).join(', ')},
       updated_at = CURRENT_TIMESTAMP
     RETURNING id, user_id, ${names.join(', ')}, quiet_hours_start, quiet_hours_end, timezone, created_at, updated_at`,
    [user_id, ...sent]
  );

  return result.rows[0];
}

/** The off link of an email (Sprint 164). Whoever holds the key can do this one thing, and is told nothing either way. */
export async function switchEmailOff(key: string): Promise<void> {
  await query(
    `UPDATE notifications.global_preferences SET email_enabled = FALSE, updated_at = CURRENT_TIMESTAMP
     WHERE email_off_key = $1`,
    [key]
  );
}

// Update event-specific preferences
export async function updateEventPreferences(
  user_id: string,
  event_type: NotificationType,
  preferences: Partial<Channels>
) {
  const result = await query(
    `INSERT INTO notifications.preferences (user_id, event_type, in_app_enabled, push_enabled, email_enabled)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (user_id, community_id, event_type)
     WHERE community_id IS NULL
     DO UPDATE SET
       in_app_enabled = COALESCE($3, notifications.preferences.in_app_enabled),
       push_enabled = COALESCE($4, notifications.preferences.push_enabled),
       email_enabled = COALESCE($5, notifications.preferences.email_enabled)
     RETURNING *`,
    [
      user_id,
      event_type,
      preferences.in_app_enabled,
      preferences.push_enabled,
      preferences.email_enabled,
    ]
  );

  return result.rows[0];
}
