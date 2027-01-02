import { Request, Response, NextFunction } from 'express';
import { sendUnauthorized } from '@karmyq/shared/utils/response';
import { sendTokenRefusal, verifyLiveToken, type JWTPayload } from '@karmyq/shared/middleware';

export interface SSEAuthenticatedRequest extends Request {
  user?: JWTPayload;
}

export async function sseAuthMiddleware(
  req: SSEAuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const meta = { requestId: (req as any).id };
  const authHeader = req.headers.authorization;
  const queryToken = typeof req.query.access_token === 'string' ? req.query.access_token : undefined;
  const token = authHeader?.startsWith('Bearer ') ? authHeader.substring(7) : queryToken;

  if (!token) return sendUnauthorized(res, 'No authentication token provided', meta);

  try {
    req.user = await verifyLiveToken(token);
  } catch (error) {
    return sendTokenRefusal(res, error, meta);
  }
  next();
}
