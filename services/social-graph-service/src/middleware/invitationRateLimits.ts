import { createRateLimiter } from '@karmyq/shared/middleware';

const message = 'Too many invitation attempts. Please try again later.';

/** Separate process-local stores: IP quota is mounted before authentication, user quota after it. */
export const invitationAcceptanceIpLimiter = createRateLimiter({ windowMs: 900000, max: 30, message });
export const invitationAcceptanceUserLimiter = createRateLimiter({ windowMs: 900000, max: 10, message });
