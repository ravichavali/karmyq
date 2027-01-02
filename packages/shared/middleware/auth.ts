import { Request, Response, NextFunction } from 'express';
import { sendUnauthorized, sendForbidden, sendInternalError } from '../utils/response';
import { verifyRequestToken } from './liveAccount';
import { JWTPayload } from './tokens';

export { verifyTokenWithRotation } from './tokens';
export type { JWTPayload } from './tokens';

// HTTP methods a read-only demo session may use. Everything else is rejected 403.
const DEMO_READONLY_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * True when the decoded token is a read-only demo session (Sprint 116, ADR-084).
 *
 * The method-based write guard below only covers HTTP consumers that go through this
 * shared middleware. Non-shared JWT consumers (Socket.IO handshakes, custom `jwt.verify`
 * middlewares) and side-effecting GET routes must call this directly to reject demo tokens,
 * since a demo session must never mutate data through ANY path.
 */
export function isDemoReadOnlySession(
  user?: { sessionMode?: string } | null
): boolean {
  return user?.sessionMode === 'demo_read_only';
}

/**
 * Server-side write guard for read-only demo sessions.
 * Returns true (and sends a 403) when the decoded token is a demo session attempting
 * a mutating method; returns false otherwise. Ordinary sessions are never affected.
 */
function blocksDemoWrite(
  decoded: JWTPayload,
  req: AuthenticatedRequest,
  res: Response
): boolean {
  if (!isDemoReadOnlySession(decoded)) return false;
  if (DEMO_READONLY_METHODS.has(req.method)) return false;
  sendForbidden(res, 'This demo session is read-only', { requestId: (req as any).id });
  return true;
}

/**
 * Route params as this repo actually declares them: every value is a single string.
 *
 * Express 5 (`path-to-regexp` 8) widened the default `ParamsDictionary` to
 * `string | string[]`, because a repeatable param (`:ids+`) or a wildcard (`*splat`)
 * captures an array. Karmyq declares neither — every route path is built from plain
 * single segments — so `string` is the accurate type, not a convenience narrowing.
 *
 * That invariant is enforced, not assumed:
 * `tests/regression/sprint-122-express5-route-params.test.ts` fails if any route literal
 * introduces repeatable or wildcard syntax. If you need such a route, widen that handler's
 * own generic rather than loosening this type.
 */
export type RouteParams = Record<string, string>;

/**
 * Extended Express Request with user context
 */
export interface AuthenticatedRequest extends Request<RouteParams> {
  user?: JWTPayload;
}

/** The words for a token that is refused, or undefined when the failure is ours and not the token's. */
export function tokenRefusal(error: { name?: string } | undefined): string | undefined {
  switch (error?.name) {
    case 'TokenExpiredError': return 'Your session has expired. Please log in again.';
    case 'SessionEndedError': return 'Your session has ended. Please log in again.';
    case 'JsonWebTokenError':
    case 'NotBeforeError': return 'Authentication token is invalid';
    default: return undefined;
  }
}

/** 401 for a refused token, 500 for a failure of ours: a phone must not take an outage for being signed out. */
export function sendTokenRefusal(res: Response, error: any, meta: { requestId?: string }): void {
  const refusal = tokenRefusal(error);
  if (refusal) return sendUnauthorized(res, refusal, meta);
  console.error('Authentication error:', error);
  return sendInternalError(res, 'An error occurred during authentication', error instanceof Error ? error : undefined, meta);
}

/**
 * Authentication Middleware
 *
 * Verifies JWT token, asks the database whether the account still stands behind it (liveAccount.ts), and attaches
 * user information to request. Supports dual-key rotation for zero-downtime secret updates.
 * Does NOT verify community access - that's done by tenant middleware.
 *
 * Usage:
 *   app.use(authMiddleware);
 *
 * Token Format:
 *   Authorization: Bearer <jwt-token>
 *
 * Rotation Support:
 *   During rotation, both JWT_SECRET and JWT_SECRET_PREVIOUS are accepted.
 *   This allows a grace period where old tokens remain valid.
 */
export async function authMiddleware(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const meta = { requestId: (req as any).id };
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return sendUnauthorized(res, 'No authentication token provided', meta);
  }

  let decoded: JWTPayload;
  try {
    decoded = await verifyRequestToken(req, authHeader.substring(7));
  } catch (error: any) {
    return sendTokenRefusal(res, error, meta);
  }

  // Read-only demo sessions cannot mutate — enforce before attaching req.user.
  if (blocksDemoWrite(decoded, req, res)) return;

  req.user = decoded;
  next();
}

/**
 * Optional Authentication Middleware
 *
 * Same as authMiddleware but allows requests without tokens.
 * Supports dual-key rotation for zero-downtime secret updates.
 * Useful for endpoints that work differently for authenticated vs anonymous users.
 *
 * Usage:
 *   app.use(optionalAuthMiddleware);
 */
export async function optionalAuthMiddleware(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;

  // No token? That's okay, continue without user context
  if (!authHeader || !authHeader.startsWith('Bearer ')) return next();

  let decoded: JWTPayload;
  try {
    decoded = await verifyRequestToken(req, authHeader.substring(7));
  } catch (error: any) {
    // A token that no longer holds is the same as none here. A failure on our side is not: answering as if the caller
    // were signed out would hide it.
    if (tokenRefusal(error)) return next();
    return sendTokenRefusal(res, error, { requestId: (req as any).id });
  }

  // Read-only demo sessions cannot mutate, even on optional-auth routes.
  if (blocksDemoWrite(decoded, req, res)) return;

  req.user = decoded;
  next();
}
