import type { Query } from '@karmyq/shared';
import { query } from '../database/db';
import { audiencesFor, projectPersonRow, projectPersonRows } from '@karmyq/shared/privacy/person-fields';

export interface Message {
  id: string;
  sender_id: string;
  conversation_id: string;
  content: string;
  status: string;
  created_at: string;
}

export interface Conversation {
  id: string;
  request_match_id: string | null;
  last_message_at: string | null;
  created_at: string;
  participants?: any[];
  lastMessage?: Message;
}

/**
 * Sprint 153 (ADR-111, D7): a conversation belongs to the two parties of its match, read from the match
 * itself: the requester of the match's request and the responder. A participant row alone is not enough,
 * because nothing upstream ever checked who was put on one; every read and write therefore requires the
 * caller to be a participant AND a party of the conversation's match. A conversation without a resolvable
 * match has no parties and is closed to everyone (fail closed).
 */
const PARTY_OF_CONVERSATION_SQL = `
  SELECT 1
  FROM messaging.conversation_participants cp
  JOIN messaging.conversations c ON c.id = cp.conversation_id
  JOIN requests.matches mt ON mt.id = c.request_match_id
  JOIN requests.help_requests hr ON hr.id = mt.request_id
  WHERE cp.conversation_id = $1 AND cp.participant_id = $2
    AND $2 IN (mt.responder_id, hr.requester_id)`;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NOT_PARTICIPANT_MESSAGE = 'User is not a participant in this conversation';

export async function isConversationParty(conversationId: unknown, userId: string | undefined): Promise<boolean> {
  if (!userId || typeof conversationId !== 'string' || !UUID_RE.test(conversationId)) return false;
  const result = await query(PARTY_OF_CONVERSATION_SQL, [conversationId, userId]);
  return result.rows.length > 0;
}

async function assertConversationParty(conversationId: string, userId: string) {
  if (!(await isConversationParty(conversationId, userId))) throw new Error(NOT_PARTICIPANT_MESSAGE);
}

/** The match's two parties (requester, responder), or null when the match does not exist. */
export async function getMatchParties(matchId: unknown): Promise<[string, string] | null> {
  if (typeof matchId !== 'string' || !UUID_RE.test(matchId)) return null;
  const result = await query(
    `SELECT m.responder_id, r.requester_id
     FROM requests.matches m
     JOIN requests.help_requests r ON m.request_id = r.id
     WHERE m.id = $1`,
    [matchId]
  );
  const row = result.rows[0];
  return row ? [row.requester_id, row.responder_id] : null;
}

/**
 * The conversation's people as the caller may see them (R4): only the match's parties, each with id and
 * name; an email only on the caller's own entry.
 */
const PARTICIPANTS_JSON = (callerParam: string) => `
  COALESCE((
    SELECT json_agg(json_build_object(
      'id', u.id,
      'name', u.name,
      'email', CASE WHEN u.id = ${callerParam} THEN u.email END
    ))
    FROM messaging.conversation_participants pp
    JOIN auth.users u ON u.id = pp.participant_id
    JOIN requests.matches pm ON pm.id = c.request_match_id
    JOIN requests.help_requests pr ON pr.id = pm.request_id
    WHERE pp.conversation_id = c.id AND u.id IN (pm.responder_id, pr.requester_id)
  ), '[]'::json)`;

/**
 * Get or create the conversation for a match, with both match parties on it (Sprint 153, D7; Codex PR round 1).
 * `participantIds` are the match's parties from `getMatchParties`. A new conversation and its participant rows are
 * written in one statement, so a failure cannot leave a conversation without its parties; an existing one gets any
 * missing party added, so a row written before the party rule (or by a partial write) can never shut a party out.
 * Two first calls at the same moment can still each create a conversation: the table has no unique key on the
 * match, a schema change this sprint does not make (recorded as a follow-up).
 */
export async function getOrCreateConversation(matchId: string, participantIds: string[]) {
  try {
    const existingConv = await query(
      `SELECT c.*,
              (SELECT COUNT(*)::int FROM messaging.conversation_participants p
                WHERE p.conversation_id = c.id AND p.participant_id = ANY($2::uuid[])) AS party_count
         FROM messaging.conversations c
        WHERE c.request_match_id = $1
        ORDER BY c.created_at, c.id LIMIT 1`,
      [matchId, participantIds]
    );

    if (existingConv.rows.length > 0) {
      const { party_count: partyCount, ...conversation } = existingConv.rows[0];
      // Write only when a party is missing, so the match chat's polled reads stay read-only.
      if (Number(partyCount) >= new Set(participantIds).size) return conversation;
      await query(
        `INSERT INTO messaging.conversation_participants (conversation_id, participant_id)
         SELECT $1, party FROM unnest($2::uuid[]) AS party
         ON CONFLICT (conversation_id, participant_id) DO NOTHING`,
        [conversation.id, participantIds]
      );
      return conversation;
    }

    const newConv = await query(
      `WITH conv AS (
         INSERT INTO messaging.conversations (request_match_id) VALUES ($1) RETURNING *
       ), parts AS (
         INSERT INTO messaging.conversation_participants (conversation_id, participant_id)
         SELECT conv.id, party FROM conv CROSS JOIN unnest($2::uuid[]) AS party
         ON CONFLICT (conversation_id, participant_id) DO NOTHING
       )
       SELECT * FROM conv`,
      [matchId, participantIds]
    );

    return newConv.rows[0];
  } catch (error) {
    console.error('Error in getOrCreateConversation:', error);
    throw error;
  }
}

/**
 * A conversation as the caller may see it (R4, Codex PR round 1): its own fields and last message through the
 * conversation allowlist, then each participant through conversation_participant, with an email only on the
 * caller's own entry. The caller is a party, checked before this runs.
 */
export function projectConversation(row: Record<string, unknown> | undefined, callerId: string) {
  if (!row) return row;
  const conversation: Record<string, unknown> = projectPersonRow('conversation', ['member'], row);
  if (Array.isArray(row.participants)) {
    conversation.participants = projectPersonRows('conversation_participant', row.participants as Record<string, unknown>[],
      (person) => audiencesFor('member', person.id === callerId));
  }
  return conversation;
}

/** A message as either party sees it (R4): its sender by id and name only. */
export const projectMessage = (row: Record<string, unknown>) => projectPersonRow('conversation_message', ['member'], row);

// Get user's conversations
export async function getUserConversations(userId: string) {
  try {
    const result = await query(
      `SELECT
        c.*,
        ${PARTICIPANTS_JSON('$1')} as participants,
        (
          SELECT json_build_object(
            'id', m.id,
            'content', m.content,
            'sender_id', m.sender_id,
            'created_at', m.created_at
          )
          FROM messaging.messages m
          WHERE m.conversation_id = c.id
          ORDER BY m.created_at DESC
          LIMIT 1
        ) as last_message
       FROM messaging.conversations c
       JOIN messaging.conversation_participants cp ON c.id = cp.conversation_id AND cp.participant_id = $1
       JOIN requests.matches mt ON mt.id = c.request_match_id
       JOIN requests.help_requests hr ON hr.id = mt.request_id
       WHERE $1 IN (mt.responder_id, hr.requester_id)
       ORDER BY c.last_message_at DESC NULLS LAST, c.created_at DESC`,
      [userId]
    );

    return result.rows.map((row: Record<string, unknown>) => projectConversation(row, userId));
  } catch (error) {
    console.error('Error in getUserConversations:', error);
    throw error;
  }
}

// Get conversation by ID
export async function getConversation(conversationId: string, userId: string) {
  try {
    await assertConversationParty(conversationId, userId);

    const result = await query(
      `SELECT c.*, ${PARTICIPANTS_JSON('$2')} as participants
       FROM messaging.conversations c
       WHERE c.id = $1`,
      [conversationId, userId]
    );

    return projectConversation(result.rows[0], userId);
  } catch (error) {
    console.error('Error in getConversation:', error);
    throw error;
  }
}

// Get messages for a conversation
export async function getMessages(conversationId: string, userId: string, limit: number = 50, offset: number = 0) {
  try {
    await assertConversationParty(conversationId, userId);

    const result = await query(
      `SELECT
        m.*,
        json_build_object(
          'id', u.id,
          'name', u.name
        ) as sender
       FROM messaging.messages m
       JOIN auth.users u ON m.sender_id = u.id
       WHERE m.conversation_id = $1
       ORDER BY m.created_at DESC
       LIMIT $2 OFFSET $3`,
      [conversationId, limit, offset]
    );

    return result.rows.reverse().map(projectMessage); // chronological order
  } catch (error) {
    console.error('Error in getMessages:', error);
    throw error;
  }
}

// Send a message
export async function sendMessage(conversationId: string, senderId: string, content: string) {
  try {
    await assertConversationParty(conversationId, senderId);

    // Insert message
    const result = await query(
      `INSERT INTO messaging.messages (conversation_id, sender_id, content, status)
       VALUES ($1, $2, $3, 'sent')
       RETURNING *`,
      [conversationId, senderId, content]
    );

    // Update conversation last_message_at
    await query(
      `UPDATE messaging.conversations
       SET last_message_at = CURRENT_TIMESTAMP
       WHERE id = $1`,
      [conversationId]
    );

    // Get sender info. The message goes to the other party too, so it carries no email (R4).
    const senderInfo = await query(
      `SELECT id, name FROM auth.users WHERE id = $1`,
      [senderId]
    );

    return projectMessage({ ...result.rows[0], sender: senderInfo.rows[0] });
  } catch (error) {
    console.error('Error in sendMessage:', error);
    throw error;
  }
}

/** Who sent it, or undefined when it is gone. */
export async function senderOf(messageId: string): Promise<string | undefined> {
  return (await query('SELECT sender_id FROM messaging.messages WHERE id = $1', [messageId])).rows[0]?.sender_id;
}

/** One stored message as `userId` sees it, or undefined when it is gone or they are not a party of its conversation. */
export async function readMessageFor(q: Query, messageId: string, userId: string) {
  const row = (await q(
    `SELECT m.*, json_build_object('id', u.id, 'name', u.name) AS sender
     FROM messaging.messages m JOIN auth.users u ON u.id = m.sender_id
     WHERE m.id = $1 FOR SHARE OF m`,
    [messageId]
  )).rows[0];
  if (!row || !(await q(PARTY_OF_CONVERSATION_SQL, [row.conversation_id, userId])).rows.length) return undefined;
  return projectMessage(row);
}

// Mark messages as read
export async function markMessagesAsRead(conversationId: string, userId: string) {
  try {
    await query(
      `UPDATE messaging.messages
       SET status = 'read'
       WHERE conversation_id = $1
       AND sender_id != $2
       AND status = 'sent'`,
      [conversationId, userId]
    );
  } catch (error) {
    console.error('Error in markMessagesAsRead:', error);
    throw error;
  }
}
