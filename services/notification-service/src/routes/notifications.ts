import { Router, Request, Response } from 'express';
import { deliver } from '@karmyq/shared';
import pool from '../database/db';
import {
  getUserNotifications,
  getUnreadCount,
  markAsRead,
  markAllAsRead,
  deleteNotification,
  getUserPreferences,
  updateGlobalPreferences,
  notificationEmitter,
} from '../services/notificationService';
import type { SSEAuthenticatedRequest } from '../middleware/sseAuth';
import { RouteParams, AuthenticatedRequest } from '@karmyq/shared/middleware/auth';
import { watchLiveAccount } from '@karmyq/shared/middleware';
import { sendForbidden } from '@karmyq/shared/utils/response';

const router = Router();

// BUG-055: every `:userId` route acts on the JWT caller only. One guard for the whole router, so a
// future `:userId` route cannot forget it. authMiddleware runs before this router (src/index.ts), and
// services connect as the table owner, so RLS on notifications.notifications does not enforce this.
router.param('userId', (req, res, next, userId) => {
  if (userId !== (req as AuthenticatedRequest).user!.userId) {
    return sendForbidden(res, 'Forbidden: user does not match token user');
  }
  next();
});

// Server-Sent Events (SSE) endpoint for real-time notifications
export const sseHandler = (req: SSEAuthenticatedRequest, res: Response) => {
  const tokenUserId = req.user?.userId;
  if (!tokenUserId) {
    return res.status(401).json({
      success: false,
      message: 'Authentication required',
      error: 'UNAUTHORIZED',
    });
  }

  const requestedUserId = req.params.userId
    ? String(req.params.userId).replace(/[\r\n]/g, '').slice(0, 100)
    : undefined;

  if (requestedUserId && requestedUserId !== tokenUserId) {
    return res.status(403).json({
      success: false,
      message: 'Forbidden: stream user does not match token user',
      error: 'FORBIDDEN',
    });
  }

  const userId = tokenUserId;

  // Set headers for SSE
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  // Send initial connection message
  res.write('data: {"type":"connected"}\n\n');

  // A notice for this user was stored. It is read again and written under the delivery gate's locks, so one that has been
  // taken back since, or may no longer reach them, is not shown (Sprint 164).
  const notificationHandler = (data: { user_id: string; notification: { id: string; data?: { actor_id?: string } } }) => {
    if (data.user_id !== userId) return;
    deliver(pool, {
      channel: 'live',
      recipient: userId,
      actor: data.notification.data?.actor_id ?? null,
      load: async (q) => (await q(
        'SELECT * FROM notifications.notifications WHERE id = $1 AND user_id = $2 FOR SHARE', [data.notification.id, userId]
      )).rows[0],
    }, (notification) => { if (!res.writableEnded) res.write(`data: ${JSON.stringify(notification)}\n\n`); })
      .catch((error) => console.error(`Live notice ${data.notification.id} was not shown:`, error));
  };

  notificationEmitter.on('notification', notificationHandler);

  // Send heartbeat every 30 seconds to keep connection alive
  const heartbeat = setInterval(() => {
    if (!res.writableEnded) res.write(': heartbeat\n\n');
  }, 30000);

  // Signed out everywhere, or the account is gone: an open stream ends too, within a minute (Sprint 164).
  const stopWatching = watchLiveAccount(req.user!, () => res.end());

  // Clean up on client disconnect
  req.on('close', () => {
    stopWatching();
    notificationEmitter.removeListener('notification', notificationHandler);
    clearInterval(heartbeat);
    console.log(`SSE connection closed for user ${userId}`);
  });

  console.log(`SSE connection established for user ${userId}`);
};

// Get user's notifications
router.get('/:userId', async (req: Request<RouteParams>, res: Response) => {
  try {
    const { userId } = req.params;
    const limit = parseInt(req.query.limit as string) || 50;
    const offset = parseInt(req.query.offset as string) || 0;

    const notifications = await getUserNotifications(userId, limit, offset);
    const unreadCount = await getUnreadCount(userId);

    res.json({
      success: true,
      data: {
        notifications,
        unread_count: unreadCount,
        total: notifications.length,
      },
    });
  } catch (error: any) {
    (req as any).logger?.error('Error fetching notifications', error instanceof Error ? error : new Error(String(error)), { service: 'notification-service' });
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to fetch notifications',
    });
  }
});

// Get unread count
router.get('/:userId/unread-count', async (req: Request<RouteParams>, res: Response) => {
  try {
    const { userId } = req.params;
    const count = await getUnreadCount(userId);

    res.json({
      success: true,
      data: { count },
    });
  } catch (error: any) {
    (req as any).logger?.error('Error fetching unread count', error instanceof Error ? error : new Error(String(error)), { service: 'notification-service' });
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to fetch unread count',
    });
  }
});

// Mark notification as read
router.put('/:notificationId/read', async (req: Request<RouteParams>, res: Response) => {
  try {
    const { notificationId } = req.params;
    // BUG-055: the owner is the JWT caller; a body `user_id` from older clients is ignored.
    const userId = (req as AuthenticatedRequest).user!.userId;

    const notification = await markAsRead(notificationId, userId);

    if (!notification) {
      return res.status(404).json({
        success: false,
        message: 'Notification not found',
      });
    }

    res.json({
      success: true,
      data: notification,
      message: 'Notification marked as read',
    });
  } catch (error: any) {
    (req as any).logger?.error('Error marking notification as read', error instanceof Error ? error : new Error(String(error)), { service: 'notification-service' });
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to mark notification as read',
    });
  }
});

// Mark all notifications as read
router.put('/:userId/read-all', async (req: Request<RouteParams>, res: Response) => {
  try {
    const { userId } = req.params;

    const count = await markAllAsRead(userId);

    res.json({
      success: true,
      data: { count },
      message: `${count} notifications marked as read`,
    });
  } catch (error: any) {
    (req as any).logger?.error('Error marking all as read', error instanceof Error ? error : new Error(String(error)), { service: 'notification-service' });
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to mark all as read',
    });
  }
});

// Delete notification
router.delete('/:notificationId', async (req: Request<RouteParams>, res: Response) => {
  try {
    const { notificationId } = req.params;
    // BUG-055: the owner is the JWT caller; a body `user_id` from older clients is ignored.
    const userId = (req as AuthenticatedRequest).user!.userId;

    const notification = await deleteNotification(notificationId, userId);

    if (!notification) {
      return res.status(404).json({
        success: false,
        message: 'Notification not found',
      });
    }

    res.json({
      success: true,
      message: 'Notification deleted',
    });
  } catch (error: any) {
    (req as any).logger?.error('Error deleting notification', error instanceof Error ? error : new Error(String(error)), { service: 'notification-service' });
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to delete notification',
    });
  }
});

// Get user preferences
router.get('/:userId/preferences', async (req: Request<RouteParams>, res: Response) => {
  try {
    const { userId } = req.params;
    const preferences = await getUserPreferences(userId);

    res.json({
      success: true,
      data: preferences,
    });
  } catch (error: any) {
    (req as any).logger?.error('Error fetching preferences', error instanceof Error ? error : new Error(String(error)), { service: 'notification-service' });
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to fetch preferences',
    });
  }
});

// Update global preferences
router.put('/:userId/preferences', async (req: Request<RouteParams>, res: Response) => {
  try {
    const { userId } = req.params;
    const { in_app_enabled, push_enabled, email_enabled } = req.body;

    const preferences = await updateGlobalPreferences(userId, {
      in_app_enabled,
      push_enabled,
      email_enabled,
    });

    res.json({
      success: true,
      data: preferences,
      message: 'Preferences updated',
    });
  } catch (error: any) {
    (req as any).logger?.error('Error updating preferences', error instanceof Error ? error : new Error(String(error)), { service: 'notification-service' });
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to update preferences',
    });
  }
});

export default router;
