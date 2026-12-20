import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { query } from '../database/db';
import { publishEvent } from '../events/publisher';
import { JWTPayload } from '@karmyq/shared/middleware/auth';
import {
  sendSuccess,
  sendValidationError,
  sendUnauthorized,
  sendConflict,
  sendInternalError,
  sendError,
  HTTP_STATUS
} from '@karmyq/shared/utils/response';
import {
  generateRawToken,
  storeRefreshToken,
  validateAndRotateRefreshToken,
  revokeRefreshToken,
  getUserIdFromRefreshToken,
} from '../utils/refreshToken';
import { createDemoSession, DemoSessionUnavailableError } from '../services/demoSessionService';

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET;
const SALT_ROUNDS = 10;

if (!JWT_SECRET) {
  throw new Error('JWT_SECRET environment variable is required');
}

/**
 * Fetch user's community memberships
 */
async function getUserCommunities(userId: string) {
  const result = await query(
    `SELECT
      cm.community_id as id,
      cm.role,
      c.name
     FROM communities.members cm
     JOIN communities.communities c ON cm.community_id = c.id
     WHERE cm.user_id = $1 AND cm.status = 'active'
     ORDER BY cm.joined_at DESC`,
    [userId]
  );

  return result.rows.map(row => ({
    id: row.id,
    role: row.role,
    name: row.name,
  }));
}

/**
 * Generate JWT token with community memberships
 */
// Max communities to embed in JWT — keeps token under PostgreSQL btree index limit (2704 bytes).
// Most-recently-joined communities take priority. Full membership is always checked via DB.
const JWT_COMMUNITIES_LIMIT = 15;

async function generateJWT(userId: string, email: string): Promise<string> {
  const allCommunities = await getUserCommunities(userId);
  const communities = allCommunities.slice(0, JWT_COMMUNITIES_LIMIT);

  const payload: JWTPayload = {
    userId,
    email,
    communities,
    currentCommunityId: communities.length > 0 ? communities[0].id : undefined,
  };

  return jwt.sign(payload, JWT_SECRET, { expiresIn: '1h' });
}

// POST /auth/register - Register new user
router.post('/register', async (req: any, res) => {
  try {
    const { email, name, password } = req.body;

    // Validation
    if (!email || !name || !password) {
      req.logger?.warn('Registration attempt with missing fields', { hasName: !!name });
      return sendValidationError(res, 'Email, name, and password are required', undefined, { requestId: req.id });
    }

    if (password.length < 8) {
      req.logger?.warn('Registration attempt with weak password');
      return sendValidationError(res, 'Password must be at least 8 characters', undefined, { requestId: req.id });
    }

    // Check if user already exists
    const existingUser = await query(
      'SELECT id FROM auth.users WHERE email = $1',
      [email]
    );

    if (existingUser.rows.length > 0) {
      req.logger?.warn('Registration attempt with existing email');
      return sendConflict(res, 'User with this email already exists', { email }, { requestId: req.id });
    }

    // Hash password
    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

    // Create user
    const timer = req.logger?.timer('user_registration');
    const result = await query(
      `INSERT INTO auth.users (email, name, password_hash)
       VALUES ($1, $2, $3)
       RETURNING id, email, name, created_at`,
      [email, name, passwordHash]
    );

    const user = result.rows[0];

    // Publish user_created event
    await publishEvent('user_created', {
      userId: user.id,
      email: user.email,
      name: user.name,
      createdAt: user.created_at
    });
    req.logger?.event('user_created', { userId: user.id, email: user.email });

    // Generate JWT token with communities (new user has no communities yet)
    const token = await generateJWT(user.id, user.email);

    // Create session (same as login) - use UPSERT to handle duplicate tokens
    const sessionExpiresAt = new Date();
    sessionExpiresAt.setHours(sessionExpiresAt.getHours() + 1);

    await query(
      `INSERT INTO auth.sessions (user_id, token, expires_at)
       VALUES ($1, $2, $3)
       ON CONFLICT (token) DO UPDATE
       SET expires_at = EXCLUDED.expires_at`,
      [user.id, token, sessionExpiresAt]
    );

    // Issue refresh token
    const rawRefreshToken = generateRawToken();
    await storeRefreshToken(user.id, rawRefreshToken);

    timer?.();
    req.logger?.info('User registered successfully', { userId: user.id });

    sendSuccess(res, {
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        createdAt: user.created_at,
        communities: []
      },
      token,
      refreshToken: rawRefreshToken,
    }, HTTP_STATUS.CREATED, { requestId: req.id });
  } catch (error: any) {
    req.logger?.error('Registration failed', error instanceof Error ? error : new Error(String(error)));
    sendInternalError(res, 'Failed to register user', error, { requestId: req.id });
  }
});

// POST /auth/login - Login user
router.post('/login', async (req: any, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      req.logger?.warn('Login attempt with missing credentials');
      return sendValidationError(res, 'Email and password are required', undefined, { requestId: req.id });
    }

    const timer = req.logger?.timer('user_login');

    // Find user
    const result = await query(
      'SELECT id, email, name, password_hash, created_at FROM auth.users WHERE email = $1',
      [email]
    );

    if (result.rows.length === 0) {
      req.logger?.warn('Login attempt with unknown email');
      return sendUnauthorized(res, 'Invalid email or password', { requestId: req.id });
    }

    const user = result.rows[0];

    // Verify password
    const isValidPassword = await bcrypt.compare(password, user.password_hash);

    if (!isValidPassword) {
      req.logger?.warn('Login attempt with incorrect password', { userId: user.id });
      return sendUnauthorized(res, 'Invalid email or password', { requestId: req.id });
    }

    // Fetch user's communities
    const communities = await getUserCommunities(user.id);

    // Generate JWT token with communities
    const token = await generateJWT(user.id, user.email);

    // Create session - use UPSERT to handle duplicate tokens
    const sessionExpiresAt = new Date();
    sessionExpiresAt.setHours(sessionExpiresAt.getHours() + 1);

    await query(
      `INSERT INTO auth.sessions (user_id, token, expires_at)
       VALUES ($1, $2, $3)
       ON CONFLICT (token) DO UPDATE
       SET expires_at = EXCLUDED.expires_at`,
      [user.id, token, sessionExpiresAt]
    );

    // Issue refresh token
    const rawRefreshToken = generateRawToken();
    await storeRefreshToken(user.id, rawRefreshToken);

    timer?.();
    req.logger?.info('User logged in successfully', {
      userId: user.id,
      communitiesCount: communities.length
    });

    sendSuccess(res, {
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        createdAt: user.created_at,
        communities
      },
      token,
      refreshToken: rawRefreshToken,
    }, HTTP_STATUS.OK, { requestId: req.id });
  } catch (error: any) {
    req.logger?.error('Login failed', error instanceof Error ? error : new Error(String(error)));
    sendInternalError(res, 'Failed to login', error, { requestId: req.id });
  }
});

// POST /auth/demo-session - Issue a short-lived read-only Maria demo session (Sprint 116, ADR-084)
router.post('/demo-session', async (req: any, res) => {
  try {
    const session = await createDemoSession();
    return sendSuccess(res, session, HTTP_STATUS.OK, { requestId: req.id });
  } catch (error) {
    // Every failure collapses to one opaque 503 so resource existence is never leaked FROM THE
    // RESPONSE. That opacity binds the client, not the operator (Sprint 129, ADR-084 amendment):
    // the reason is logged server-side, where it is not observable by the caller.
    //
    // Sprint 129 / BUG-039: this branch used to log ONLY unexpected failures, so every expected
    // cause — disabled flag, missing config, persona absent, story rows no longer owned — was
    // silent by construction. The demo stayed dead for days while the reason was constructed and
    // then discarded. The messages in demoSessionService are already written as operator-facing
    // diagnoses; they just had nowhere to go.
    if (error instanceof DemoSessionUnavailableError) {
      req.logger?.warn('Demo session unavailable', { reason: error.message });
    } else {
      req.logger?.error(
        'Demo session issuance failed unexpectedly',
        error instanceof Error ? error : new Error(String(error))
      );
    }
    return sendError(
      res,
      'DEMO_UNAVAILABLE',
      'Demo session is unavailable',
      HTTP_STATUS.SERVICE_UNAVAILABLE,
      undefined,
      { requestId: req.id }
    );
  }
});

// POST /auth/logout - Logout user
router.post('/logout', async (req: any, res) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    const { refreshToken } = req.body;

    if (token) {
      await query('DELETE FROM auth.sessions WHERE token = $1', [token]);
    }

    if (refreshToken) {
      await revokeRefreshToken(refreshToken);
    }

    sendSuccess(res, { message: 'Logged out successfully' }, HTTP_STATUS.OK, { requestId: req.id });
  } catch (error) {
    (req as any).logger?.error('Logout error', error instanceof Error ? error : new Error(String(error)), { service: 'auth-service', endpoint: 'POST /logout' });
    sendInternalError(res, 'Failed to logout', error instanceof Error ? error : undefined, { requestId: req.id });
  }
});

// GET /auth/verify - Verify token
router.get('/verify', async (req: any, res) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];

    if (!token) {
      return sendUnauthorized(res, 'No token provided', { requestId: req.id });
    }

    const decoded = jwt.verify(token, JWT_SECRET) as JWTPayload;

    // Check if session exists
    const session = await query(
      'SELECT * FROM auth.sessions WHERE token = $1 AND expires_at > NOW()',
      [token]
    );

    if (session.rows.length === 0) {
      return sendUnauthorized(res, 'Invalid or expired token', { requestId: req.id });
    }

    // Return full JWT payload including communities
    sendSuccess(res, {
      valid: true,
      userId: decoded.userId,
      email: decoded.email,
      communities: decoded.communities || [],
      currentCommunityId: decoded.currentCommunityId
    }, HTTP_STATUS.OK, { requestId: req.id });
  } catch (error) {
    // Only a token that fails its own check is refused. A failure on our side (the session lookup)
    // is a server error, so a phone does not take it as being signed out (Sprint 158: emergency
    // radio mode keeps a signed-in member's offline access unless the token itself is refused).
    if (error instanceof jwt.JsonWebTokenError) {
      sendUnauthorized(res, 'Invalid token', { requestId: req.id });
    } else {
      sendInternalError(res, 'Failed to verify token', error instanceof Error ? error : undefined, { requestId: req.id });
    }
  }
});

// POST /auth/refresh - Issue new access token using refresh token (ADR-052)
router.post('/refresh', async (req: any, res) => {
  try {
    const { refreshToken } = req.body;
    if (!refreshToken) return sendValidationError(res, 'refreshToken required', undefined, { requestId: req.id });

    const userId = await getUserIdFromRefreshToken(refreshToken);
    if (!userId) return sendUnauthorized(res, 'Invalid or expired refresh token', { requestId: req.id });

    const userResult = await query('SELECT id, email FROM auth.users WHERE id = $1', [userId]);
    if (!userResult.rows.length) return sendUnauthorized(res, 'User not found', { requestId: req.id });

    const { id, email } = userResult.rows[0];
    const newAccessToken = await generateJWT(id, email);

    const newRawRefreshToken = await validateAndRotateRefreshToken(refreshToken);
    if (!newRawRefreshToken) return sendUnauthorized(res, 'Refresh token rotation failed', { requestId: req.id });

    // Replace all sessions for this user — old rows accumulate per login and
    // the shared token column makes a bulk UPDATE hit a unique constraint.
    const sessionExpiresAt = new Date();
    sessionExpiresAt.setHours(sessionExpiresAt.getHours() + 1);
    await query('DELETE FROM auth.sessions WHERE user_id = $1', [id]);
    await query(
      'INSERT INTO auth.sessions (user_id, token, expires_at) VALUES ($1, $2, $3)',
      [id, newAccessToken, sessionExpiresAt]
    );

    req.logger?.info('Token refreshed', { userId: id });

    return sendSuccess(res, {
      token: newAccessToken,
      refreshToken: newRawRefreshToken,
    }, HTTP_STATUS.OK, { requestId: req.id });
  } catch (error: any) {
    req.logger?.error('Token refresh failed', error instanceof Error ? error : new Error(String(error)));
    return sendUnauthorized(res, 'Failed to refresh token', { requestId: req.id });
  }
});

export default router;
