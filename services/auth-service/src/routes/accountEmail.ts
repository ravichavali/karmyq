import express, { NextFunction, Response } from 'express';
import bcrypt from 'bcryptjs';
import { isSimulatedAddress } from '@karmyq/shared';
import {
  authMiddleware, AuthenticatedRequest, createRateLimiter, RateLimitPresets,
} from '@karmyq/shared/middleware';
import { HTTP_STATUS, sendError, sendInternalError, sendSuccess, sendValidationError } from '@karmyq/shared/utils/response';
import { query, withTransaction } from '../database/db';
import { COMPARED, mailReady, queueAccountEmail, queueReset, withAddressLock } from '../db/accountEmail';
import { useAccountToken } from '../db/accountTokens';
import { hashPassword, MIN_PASSWORD_LENGTH } from '../utils/password';
import type { TxQuery } from '../utils/session';

/**
 * Getting back in, and confirming an address (Sprint 164). index.ts mounts this router ahead of the sign-in routes: their
 * limiter gives sign-in, sign-up and refresh ten requests together, and these pages must not spend them. Each group here
 * has a limiter of its own. Opening a link only shows a page; every route that changes something is a POST or a PUT.
 */
const router = express.Router();

const readLimit = createRateLimiter(RateLimitPresets.standard);
const linkLimit = createRateLimiter(RateLimitPresets.auth);
const changeLimit = createRateLimiter(RateLimitPresets.strict);

const text = (value: unknown): string => (typeof value === 'string' ? value : '');
// Each part of the domain stops at a dot, so there is one way to read an address and a long one can't keep us busy.
const ADDRESS = /^[^\s@<>,;:"]+@[^\s@<>,;:".]+(?:\.[^\s@<>,;:".]+)+$/;

type Handler = (req: any, res: Response, meta: { requestId?: string }) => Promise<unknown>;
const answer = (what: string, handler: Handler) => async (req: any, res: Response, _next: NextFunction) => {
  const meta = { requestId: req.id };
  try {
    await handler(req, res, meta);
  } catch (error) {
    const failure = error instanceof Error ? error : new Error(String(error));
    req.logger?.error(`${what} failed`, failure);
    sendInternalError(res, 'Something went wrong. Please try again.', failure, meta);
  }
};

const unavailable = (res: Response, meta: object) =>
  sendError(res, 'EMAIL_UNAVAILABLE', "Email isn't available right now", HTTP_STATUS.SERVICE_UNAVAILABLE, undefined, meta);
const invalidLink = (res: Response, meta: object) =>
  sendError(res, 'LINK_INVALID', 'This link has expired or was already used', HTTP_STATUS.BAD_REQUEST, undefined, meta);

// GET /auth/capabilities - what this installation can do, for pages shown before sign-in
router.get('/capabilities', readLimit, answer('Reading capabilities', async (_req, res, meta) => {
  sendSuccess(res, { email: await mailReady() }, HTTP_STATUS.OK, meta);
}));

// POST /auth/password-reset/request - the same answer for every address, whether or not it has an account
router.post('/password-reset/request', linkLimit, answer('Password reset request', async (req, res, meta) => {
  const address = text(req.body.email).trim();
  if (!address) return sendValidationError(res, 'Email is required', undefined, meta);
  if (!(await mailReady())) return unavailable(res, meta);
  await queueReset(address);
  return sendSuccess(res, { message: 'If that address has an account, a link is on its way.' }, 202, meta);
}));

// POST /auth/password-reset/complete - set a new password and sign the account out everywhere
router.post('/password-reset/complete', linkLimit, answer('Password reset', async (req, res, meta) => {
  const token = text(req.body.token);
  const password = text(req.body.password);
  if (password.length < MIN_PASSWORD_LENGTH) {
    return sendValidationError(res, 'Password must be at least 8 characters', undefined, meta);
  }
  if (!token) return invalidLink(res, meta);

  const passwordHash = await hashPassword(password);
  const userId = await withTransaction(async (q) => {
    const link = await useAccountToken(q, 'reset_password', token);
    if (!link) return undefined;
    // Issue times have whole seconds, so the new beginning is the start of the next one. The link reached the address it
    // was sent to, which confirms it, as long as it is still the account's.
    await q(
      `UPDATE auth.users SET password_hash = $2,
         sessions_valid_from = date_trunc('second', clock_timestamp()) + interval '1 second',
         email_confirmed_at = CASE WHEN $3 THEN COALESCE(email_confirmed_at, now()) ELSE email_confirmed_at END,
         updated_at = now()
       WHERE id = $1`,
      [link.userId, passwordHash, link.sentTo === link.currentEmail]
    );
    await q('UPDATE auth.refresh_tokens SET revoked = TRUE WHERE user_id = $1 AND NOT revoked', [link.userId]);
    await q('DELETE FROM auth.sessions WHERE user_id = $1', [link.userId]);
    return link.userId;
  });
  if (!userId) return invalidLink(res, meta);
  req.logger?.info('Password reset', { userId });
  return sendSuccess(res, { message: 'Your password is changed. Sign in with the new one.' }, HTTP_STATUS.OK, meta);
}));

// POST /auth/email/confirm - confirm the address that the link was sent to, if it is still the account's
router.post('/email/confirm', linkLimit, answer('Email confirmation', async (req, res, meta) => {
  const token = text(req.body.token);
  if (!token) return invalidLink(res, meta);
  const confirmed = await withTransaction(async (q) => {
    const link = await useAccountToken(q, 'confirm_email', token);
    if (!link || link.sentTo !== link.currentEmail) return false;
    await q('UPDATE auth.users SET email_confirmed_at = COALESCE(email_confirmed_at, now()) WHERE id = $1', [link.userId]);
    return true;
  });
  if (!confirmed) return invalidLink(res, meta);
  return sendSuccess(res, { message: 'Your email is confirmed.' }, HTTP_STATUS.OK, meta);
}));

const readOwnAddress = async (q: TxQuery, userId: string, lock = '') => (await q(
  `SELECT email, email_confirmed_at IS NOT NULL AS confirmed, password_hash FROM auth.users WHERE id = $1 ${lock}`,
  [userId]
)).rows[0];

// GET /auth/email - the caller's own address, and whether it is confirmed
router.get('/email', authMiddleware, readLimit, answer('Reading the address', async (req, res, meta) => {
  const { email, confirmed } = await readOwnAddress(query, req.user.userId);
  sendSuccess(res, { email, confirmed }, HTTP_STATUS.OK, meta);
}));

// POST /auth/email/resend - send the caller a new confirmation link
router.post('/email/resend', authMiddleware, changeLimit, answer('Resending the confirmation', async (req, res, meta) => {
  if (!(await mailReady())) return unavailable(res, meta);
  const { confirmed } = await readOwnAddress(query, req.user.userId);
  const queued = !confirmed && await queueAccountEmail(query, 'confirm_email', req.user.userId);
  return sendSuccess(res, { queued }, 202, meta);
}));

// PUT /auth/email - correct a mistyped address. Only an unconfirmed one, and only with the password.
router.put('/email', authMiddleware, changeLimit, answer('Correcting the address', async (req: AuthenticatedRequest, res, meta) => {
  const address = text(req.body.email).trim();
  const password = text(req.body.password);
  const { userId } = req.user!;
  if (address.length > 255 || !ADDRESS.test(address)) {
    return sendValidationError(res, 'Enter a full email address', undefined, meta);
  }

  const before = await readOwnAddress(query, userId);
  if (isSimulatedAddress(before.email) || isSimulatedAddress(address)) {
    return sendError(res, 'SIMULATED_ACCOUNT', 'This is a demo account, so its address stays as it is', HTTP_STATUS.FORBIDDEN, undefined, meta);
  }
  if (!(await bcrypt.compare(password, before.password_hash))) {
    return sendError(res, 'WRONG_PASSWORD', 'That password is not right', HTTP_STATUS.FORBIDDEN, undefined, meta);
  }

  let queued = false;
  const outcome = await withTransaction(async (q) => {
    await withAddressLock(q, address);
    const now = await readOwnAddress(q, userId, 'FOR UPDATE');
    if (now.password_hash !== before.password_hash) return 'WRONG_PASSWORD';
    if (now.confirmed) return 'ADDRESS_CONFIRMED';
    const taken = await q(`SELECT 1 FROM auth.users WHERE ${COMPARED} = lower($1) AND id <> $2 LIMIT 1`, [address, userId]);
    if (taken.rows.length) return 'ADDRESS_TAKEN';
    if (now.email === address) return 'UNCHANGED';
    await q('UPDATE auth.users SET email = $2, updated_at = now() WHERE id = $1', [userId, address]);
    // Every link went to the old address, which may be a stranger's: none may confirm this one or set a password.
    await q('DELETE FROM auth.account_tokens WHERE user_id = $1', [userId]);
    queued = await queueAccountEmail(q, 'confirm_email', userId);
    return 'CHANGED';
  });

  switch (outcome) {
    case 'WRONG_PASSWORD':
      return sendError(res, 'WRONG_PASSWORD', 'That password is not right', HTTP_STATUS.FORBIDDEN, undefined, meta);
    case 'ADDRESS_CONFIRMED':
      return sendError(res, 'ADDRESS_CONFIRMED', 'This address is already confirmed', HTTP_STATUS.CONFLICT, undefined, meta);
    case 'ADDRESS_TAKEN':
      return sendError(res, 'ADDRESS_TAKEN', 'Another account has this address', HTTP_STATUS.CONFLICT, undefined, meta);
    default:
      return sendSuccess(res, { email: address, confirmed: false, queued }, HTTP_STATUS.OK, meta);
  }
}));

export default router;
