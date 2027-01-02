import { Server, Socket } from 'socket.io';
import { deliver } from '@karmyq/shared';
import pool from '../database/db';
import { isConversationParty, readMessageFor, sendMessage, senderOf } from '../services/messageService';
import { redisClient, redisSubscriber } from '../config/redis';
import { assertLiveAccount, SessionEndedError, watchLiveAccount } from '@karmyq/shared/middleware';
import * as crypto from 'crypto';

// Unique ID for this service instance
const INSTANCE_ID = crypto.randomUUID();
console.log(`🚀 Messaging Service Instance ID: ${INSTANCE_ID}`);

/** Says to the other instances that a message was stored. It carries ids only: each one reads the message itself. */
const MESSAGING_CHANNEL = 'karmyq:messaging';

/**
 * Subscribe without blocking, and without letting a failed subscription take the
 * process down.
 *
 * `subscribe()` is fire-and-forget here, and it can reject — a connection lost or
 * destroyed while the SUBSCRIBE is queued rejects the pending command. Unhandled,
 * that terminates the process on Node 20+.
 *
 * Note it is NOT the 5s command timeout that reaches this path: pub/sub is
 * enqueued by `#addPubSubCommand`, which hardcodes `timeout: undefined`, rather
 * than by `addCommand`, which is where `commandOptions.timeout` becomes an
 * `AbortSignal.timeout`. That timeout governs `hSet`/`hDel`/`publish` below.
 */
function subscribeInBackground(channel: string, purpose: string, handler: (message: string) => void): void {
  redisSubscriber
    .subscribe(channel, handler)
    .catch((err) => console.error(`Failed to subscribe to ${channel} for ${purpose}:`, err));
}

/**
 * Show a stored message to everyone who has this conversation open on this instance, and to the sender's own socket.
 * Each person goes through the delivery gate on their own (Sprint 164): under its locks the message is read again and the
 * person must still be one of the two parties, so a message that may no longer reach them isn't shown.
 */
async function showMessage(io: Server, conversationId: string, messageId: string, senderId: string, own?: Socket): Promise<void> {
  const open = [...(io.sockets.adapter.rooms.get(conversationId) ?? [])]
    .flatMap((id) => io.sockets.sockets.get(id) ?? []);
  const sockets = new Set(own ? [...open, own] : open);
  const people = new Set([...sockets].map((socket) => socket.data.userId as string));
  for (const person of people) {
    await deliver(pool, {
      channel: 'chat',
      recipient: person,
      actor: senderId,
      load: (q) => readMessageFor(q, messageId, person),
    }, (message) => {
      for (const socket of sockets) if (socket.data.userId === person) socket.emit('new_message', message);
    }).catch((error) => console.error(`Message ${messageId} could not be shown:`, error));
  }
}

export function initializeMessageSocket(io: Server) {
  subscribeInBackground(MESSAGING_CHANNEL, 'messages stored by other instances', (text) => {
    void (async () => {
      const { type, conversationId, messageId, sourceInstanceId } = JSON.parse(text);
      if (type !== 'message_stored' || sourceInstanceId === INSTANCE_ID) return;
      const senderId = await senderOf(messageId);
      if (senderId) await showMessage(io, conversationId, messageId, senderId);
    })().catch((error) => console.error('A message from another instance could not be shown:', error));
  });

  io.on('connection', async (socket: Socket) => {
    const userId = socket.data.userId as string;

    if (!userId) {
      console.error('Socket connected without verified userId');
      socket.disconnect(true);
      return;
    }

    // A socket outlives its check at the door, and one that only listens never sends anything to check. It is asked
    // again every minute and before anything it does, and closed when its account is gone or signed out (Sprint 164).
    const session = socket.data.session as { userId: string; iat?: number };
    const stopWatching = watchLiveAccount(session, () => socket.disconnect(true));
    socket.on('disconnect', stopWatching);
    const stillSignedIn = async (): Promise<boolean> => {
      try {
        await assertLiveAccount(session);
        return true;
      } catch (error) {
        if (!(error instanceof SessionEndedError)) throw error;
        socket.disconnect(true);
        return false;
      }
    };

    // Register socket in Redis using Hashes for atomic field access
    // user:{userId} -> { socketId, instanceId }
    // socket:{socketId} -> userId (for cleanup)
    //
    // Wrapped because socket.io does not catch rejections from async listeners:
    // an unhandled rejection here terminates the process on Node 20+. node-redis 6
    // applies a 5s command timeout by default (v4 applied none), so a slow Redis
    // now rejects on a path that previously only queued.
    try {
      await redisClient.hSet('user_sockets', userId, JSON.stringify({
        socketId: socket.id,
        instanceId: INSTANCE_ID
      }));

      await redisClient.hSet('socket_users', socket.id, userId);
    } catch (error) {
      console.error(`Failed to register socket ${socket.id} for user ${userId} in Redis:`, error);
    }

    console.log(`User ${userId} connected on instance ${INSTANCE_ID}`);

    socket.on('authenticate', () => {
      socket.emit('authenticated', { userId, message: 'Already authenticated via token' });
    });

    // Sprint 153 (D7): a socket joins a conversation's room, and so receives its messages, only when the
    // caller is a party of the conversation's match. Async listener: errors are caught here.
    socket.on('join_conversation', async (conversationId: string) => {
      try {
        if (!(await stillSignedIn())) return;
        if (!(await isConversationParty(conversationId, userId))) {
          socket.emit('conversation_error', { conversationId, error: 'Not a participant in this conversation' });
          return;
        }
        socket.join(conversationId);
      } catch (error) {
        console.error(`Failed to check conversation access for socket ${socket.id}:`, error);
        socket.emit('conversation_error', { conversationId, error: 'Could not join the conversation' });
      }
    });

    socket.on('leave_conversation', (conversationId: string) => {
      socket.leave(conversationId);
    });

    socket.on('send_message', async (data: {
      conversationId: string;
      content: string;
    }) => {
      try {
        const { conversationId, content } = data;
        const senderId = userId;
        if (!(await stillSignedIn())) return;

        const message = await sendMessage(conversationId, senderId, content);
        await showMessage(io, conversationId, message.id as string, senderId, socket);
        await redisClient.publish(MESSAGING_CHANNEL, JSON.stringify({
          type: 'message_stored', conversationId, messageId: message.id, sourceInstanceId: INSTANCE_ID,
        }));
      } catch (error: any) {
        console.error('Error sending message:', error);
        socket.emit('message_error', { error: error.message });
      }
    });

    socket.on('disconnect', async () => {
      // Cleanup Redis. Same reason as the registration path above: an unhandled
      // rejection from this async listener would terminate the process.
      try {
        await redisClient.hDel('user_sockets', userId);
        await redisClient.hDel('socket_users', socket.id);
      } catch (error) {
        console.error(`Failed to clean up Redis state for socket ${socket.id}:`, error);
      }
      console.log('Client disconnected:', socket.id);
    });
  });
}
