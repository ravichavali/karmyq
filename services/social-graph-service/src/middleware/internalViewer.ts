import type { NextFunction, Request, Response } from 'express';
import { isUuid } from '../services/communityContext';

/**
 * Sprint 153 (ADR-111, R3): the viewer of an internal path, batch or trust-card call. request-service sends
 * it after placing the viewer in a context (a match or offer party, a readable request, a provider), so it
 * runs only after `internalAuth`. It sets no current community: the scope comes only from `x-community-id`,
 * which the caller chose for the pair.
 */
export function internalViewer(req: Request, res: Response, next: NextFunction) {
  const viewerId = req.header('x-viewer-id');
  if (!isUuid(viewerId)) {
    return res.status(400).json({
      success: false,
      message: 'A valid viewer ID is required',
      error: 'VALIDATION_ERROR',
    });
  }
  (req as Request & { user?: { userId: string } }).user = { userId: viewerId };
  next();
}
