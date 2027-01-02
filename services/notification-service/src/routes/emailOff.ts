import { Router, Request, Response } from 'express';
import { rateLimiters } from '@karmyq/shared/middleware';
import { sendInternalError, sendSuccess } from '@karmyq/shared/utils/response';
import { switchEmailOff } from '../services/notificationService';

const router = Router();
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * POST /notifications/email-off?key= : the off link of an email (Sprint 164). No sign-in: the person may be on another
 * device, and a mail program presses it for them (RFC 8058) with a body of its own. The answer never tells whether the
 * key was known. It is a POST only, because programs open links to look at them and opening one must change nothing.
 */
router.post('/email-off', rateLimiters.standard, async (req: Request, res: Response) => {
  const key = typeof req.query.key === 'string' ? req.query.key : '';
  try {
    if (UUID.test(key)) await switchEmailOff(key);
    sendSuccess(res, { email: 'off' }, 200, { requestId: (req as any).id });
  } catch (error) {
    sendInternalError(res, 'Something went wrong. Please try again.', error instanceof Error ? error : undefined, { requestId: (req as any).id });
  }
});

export default router;
