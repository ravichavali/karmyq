import jwt from 'jsonwebtoken';

/**
 * Enhanced JWT Payload with multi-community support
 */
export interface JWTPayload {
  userId: string;
  email: string;
  communities: Array<{
    id: string;
    role: 'admin' | 'member';
    name: string;
  }>;
  currentCommunityId?: string; // Last active community
  /**
   * Session mode (Sprint 116, ADR-084). When `demo_read_only`, the shared auth
   * middleware rejects any non-read HTTP method server-side, so a short-lived Maria
   * demo session physically cannot mutate data even if the client attempts it.
   * Absent on all ordinary sessions.
   */
  sessionMode?: 'demo_read_only';
  iat?: number;
  exp?: number;
}

/**
 * Verify JWT token with dual-key support for zero-downtime rotation
 *
 * During rotation, tokens signed with either the current or previous secret are valid.
 * This allows a grace period where old tokens continue working while new ones are issued.
 *
 * @param token - JWT token to verify
 * @returns Decoded JWT payload
 * @throws JsonWebTokenError if token is invalid with both keys
 */
export function verifyTokenWithRotation(token: string): JWTPayload {
  const JWT_SECRET = process.env.JWT_SECRET;
  const JWT_SECRET_PREVIOUS = process.env.JWT_SECRET_PREVIOUS;

  if (!JWT_SECRET) {
    throw new Error('JWT_SECRET not configured');
  }

  // Try current secret first
  try {
    return jwt.verify(token, JWT_SECRET) as JWTPayload;
  } catch (error: any) {
    // If we have a previous secret, try that (rotation grace period)
    if (JWT_SECRET_PREVIOUS && error.name === 'JsonWebTokenError') {
      try {
        const decoded = jwt.verify(token, JWT_SECRET_PREVIOUS) as JWTPayload;
        // Log that we're using the old secret (for monitoring)
        console.warn('Token verified with previous JWT secret (rotation grace period)');
        return decoded;
      } catch (previousError) {
        // Token invalid with both keys, throw original error
        throw error;
      }
    }
    // No previous secret or different error type, throw original error
    throw error;
  }
}
