import express from 'express';
import bcrypt from 'bcryptjs';
import { query, withTransaction } from '../database/db';
import { publishEvent } from '../events/publisher';
import { tokenRefusal } from '@karmyq/shared/middleware/auth';
import { verifyLiveToken } from '@karmyq/shared/middleware';
import {
  sendSuccess,
  sendValidationError,
  sendUnauthorized,
  sendConflict,
  sendInternalError,
  sendError,
  HTTP_STATUS
} from '@karmyq/shared/utils/response';
import { claimRefreshToken, refreshTokenOwner, revokeRefreshToken } from '../utils/refreshToken';
import { issueSession, lockAccountForSession, signOutEverywhere, TxQuery } from '../utils/session';
import { hashPassword, MIN_PASSWORD_LENGTH } from '../utils/password';
import { COMPARED, findAccountByAddress, queueAccountEmail, withAddressLock } from '../db/accountEmail';
import { createDemoSession, DemoSessionUnavailableError } from '../services/demoSessionService';

const router = express.Router();

if (!process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET environment variable is required');
}

/** The same address whatever its case: a second account that differs only by case could never be told apart by a reader. */
async function addressTaken(q: TxQuery, address: string): Promise<boolean> {
  return (await q(`SELECT 1 FROM auth.users WHERE ${COMPARED} = lower($1) LIMIT 1`, [address])).rows.length > 0;
}

// POST /auth/register - Register new user
router.post('/register', async (req: any, res) => {
  try {
    const { email, name, password } = req.body;

    // Validation
    if (![email, name, password].every((value) => typeof value === 'string' && value.trim())) {
      req.logger?.warn('Registration attempt with missing fields', { hasName: !!name });
      return sendValidationError(res, 'Email, name, and password are required', undefined, { requestId: req.id });
    }

    if (password.length < MIN_PASSWORD_LENGTH) {
      req.logger?.warn('Registration attempt with weak password');
      return sendValidationError(res, 'Password must be at least 8 characters', undefined, { requestId: req.id });
    }
    const refuseTaken = () => {
      req.logger?.warn('Registration attempt with existing email');
      return sendConflict(res, 'User with this email already exists', { email }, { requestId: req.id });
    };

    const address = email.trim();
    if (await addressTaken(query, address)) return refuseTaken();

    // Hash password
    const passwordHash = await hashPassword(password);

    // One transaction: the account, its first session and its confirmation email exist together or not at all, so nobody
    // can sign in to it, reset it or correct its address while it is half made (Sprint 164). Two sign-ups for one address
    // take turns on the address lock.
    const timer = req.logger?.timer('user_registration');
    const created = await withTransaction(async (q) => {
      await withAddressLock(q, address);
      if (await addressTaken(q, address)) return null;
      const { rows: [account] } = await q(
        `INSERT INTO auth.users (email, name, password_hash)
         VALUES ($1, $2, $3)
         RETURNING id, email, name, created_at`,
        [address, name, passwordHash]
      );
      const session = await issueSession(q, account);
      await queueAccountEmail(q, 'confirm_email', account.id);
      return { account, session };
    });
    if (!created) return refuseTaken();
    const { account: user, session } = created;

    // Nothing consumes this event, and the account exists by now: a failure here must not say that it doesn't.
    await publishEvent('user_created', { userId: user.id, createdAt: user.created_at })
      .catch((error) => req.logger?.error('user_created was not published', error));
    req.logger?.event('user_created', { userId: user.id });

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
      token: session.token,
      refreshToken: session.refreshToken,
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

    if (![email, password].every((value) => typeof value === 'string' && value)) {
      req.logger?.warn('Login attempt with missing credentials');
      return sendValidationError(res, 'Email and password are required', undefined, { requestId: req.id });
    }

    const timer = req.logger?.timer('user_login');

    const refuse = (why: string, context?: object) => {
      req.logger?.warn(why, context);
      return sendUnauthorized(res, 'Invalid email or password', { requestId: req.id });
    };

    const found = await findAccountByAddress(email);
    if (!found) return refuse('Login attempt with unknown email');

    // Verify password
    const isValidPassword = await bcrypt.compare(password, found.password_hash);
    if (!isValidPassword) return refuse('Login attempt with incorrect password', { userId: found.id });

    // The comparison is slow, so it is made before the account row is held. If a reset changed the password meanwhile,
    // the one that was compared no longer counts.
    const signedIn = await withTransaction(async (q) => {
      const account = await lockAccountForSession(q, found.id);
      if (!account || account.password_hash !== found.password_hash) return null;
      return { user: account, session: await issueSession(q, account) };
    });
    if (!signedIn) return refuse('Login attempt with a password that was just changed', { userId: found.id });
    const { user, session } = signedIn;

    timer?.();
    req.logger?.info('User logged in successfully', {
      userId: user.id,
      communitiesCount: session.communities.length
    });

    sendSuccess(res, {
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        createdAt: user.created_at,
        communities: session.communities
      },
      token: session.token,
      refreshToken: session.refreshToken,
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

    const decoded = await verifyLiveToken(token);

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
    if (tokenRefusal(error as Error)) {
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
    if (!refreshToken || typeof refreshToken !== 'string') return sendValidationError(res, 'refreshToken required', undefined, { requestId: req.id });

    // The account row first, then the token's state: a reset that revokes every token either waits for this refresh and
    // then revokes what it stored, or has finished, and the token is found revoked (Sprint 164).
    const session = await withTransaction(async (q) => {
      const userId = await refreshTokenOwner(q, refreshToken);
      const account = userId && await lockAccountForSession(q, userId);
      if (!account) return null;
      const claim = await claimRefreshToken(q, account.id, refreshToken);
      if (claim === 'replayed') await signOutEverywhere(q, account.id);
      if (claim !== 'claimed') return null;
      return { userId: account.id, ...await issueSession(q, account, { replaceOthers: true }) };
    });
    if (!session) return sendUnauthorized(res, 'Invalid or expired refresh token', { requestId: req.id });

    req.logger?.info('Token refreshed', { userId: session.userId });

    return sendSuccess(res, {
      token: session.token,
      refreshToken: session.refreshToken,
    }, HTTP_STATUS.OK, { requestId: req.id });
  } catch (error: any) {
    req.logger?.error('Token refresh failed', error instanceof Error ? error : new Error(String(error)));
    // Ours, not the token's: a phone must not take an outage for being signed out.
    return sendInternalError(res, 'Failed to refresh token', error, { requestId: req.id });
  }
});

export default router;
