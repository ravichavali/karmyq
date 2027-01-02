import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { authMiddleware, installLiveAccountCheck, globalRateLimiter, rateLimiters, normalizeRequestBody } from '@karmyq/shared/middleware';
import { createLogger, requestLoggingMiddleware } from '@karmyq/shared/utils/logger';
import { logger } from './config/logger';
import { pool } from './config/database';
import invitationRoutes from './routes/invitations';
import pathRoutes from './routes/paths';
import trustCardRoutes from './routes/trustCard';
import trustGraphRoutes from './routes/trustGraph';
import trustDecayConfigRoutes from './routes/trustDecayConfig';
import internalRelationshipContextRoutes from './routes/internalRelationshipContext';
import { projectPersonRow } from '@karmyq/shared/privacy/person-fields';
import { internalAuth } from './middleware/internalAuth';
import { internalViewer } from './middleware/internalViewer';
import { initEventSubscriber } from './events/subscriber';
import { sendError, sendSuccess } from '@karmyq/shared';
import { normalizeInvitationCode, INVITATION_INPUT_MESSAGE } from './services/invitationCode';
import { INVITATION_UNAVAILABLE_MESSAGE } from './services/invitationErrors';
import { invitationAcceptanceIpLimiter } from './middleware/invitationRateLimits';

const app = express();
// ADR-098 (BUG-049): exactly one proxy hop. Must stay 1 — `true` lets a client spoof req.ip.
app.set('trust proxy', 1);
const PORT = process.env.PORT || 3010;
const sharedLogger = createLogger('social-graph-service');

const allowedOrigins = (process.env.ALLOWED_ORIGINS || 'http://localhost:3000')
  .split(',')
  .map(o => o.trim());

// Middleware
app.use(helmet());
app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error(`CORS blocked: ${origin}`));
    }
  },
  credentials: true,
}));
app.use(express.json());
// Express 5 leaves req.body undefined when no body was sent; restore the Express 4
// `{}` default before any route destructures it. Must follow express.json().
app.use(normalizeRequestBody);
app.use(requestLoggingMiddleware(sharedLogger));

// Service-to-service routes (nginx never proxies /internal/ from the public edge). They are mounted before
// the IP-keyed global limiter and check the secret before any limiter: every call comes from request-service,
// so an IP key would put the whole platform in one bucket (Sprint 153 code review). request-service has
// already rate-limited each member before calling.
// Relationship context: request-service derives both IDs after public request/offer authorization; fails
// closed when INTERNAL_SECRET is unavailable.
app.use('/internal/relationship-context', internalAuth, rateLimiters.readLight, internalRelationshipContextRoutes);
// Sprint 153 (ADR-111, R3): paths, the feed's batch degrees and trust cards. request-service names the viewer
// after placing them in a context; a member token reaches none of these. The limiter keys on that viewer.
app.use('/internal/paths', internalAuth, internalViewer, rateLimiters.readLight, pathRoutes);
app.use('/internal/trust-card', internalAuth, internalViewer, rateLimiters.readLight, trustCardRoutes);

app.use(globalRateLimiter);

// Health check (unauthenticated)
app.get('/health', (req: Request, res: Response) => {
  res.json({
    status: 'healthy',
    service: 'social-graph-service',
    port: PORT,
  });
});

// Public invitation validation endpoint (must be before authMiddleware)
// Strict rate limiting to prevent brute-force enumeration of invitation codes
app.get('/invitations/validate/:code', rateLimiters.auth, async (req: Request, res: Response) => {
  try {
    const code = normalizeInvitationCode(req.params.code);

    if (!code) {
      return sendError(res, 'VALIDATION_ERROR', INVITATION_INPUT_MESSAGE, 400);
    }

    // Find the invitation
    const invitationResult = await pool.query(
      `SELECT
         ui.id,
         ui.inviter_id,
         ui.community_id,
         ui.invitation_accepted_at,
         u.name as inviter_name,
         c.name as community_name
       FROM auth.user_invitations ui
       JOIN auth.users u ON ui.inviter_id = u.id
       LEFT JOIN communities.communities c ON ui.community_id = c.id
       WHERE ui.invitation_code = $1
         AND c.status = 'active'
         AND EXISTS (
           SELECT 1 FROM communities.members m
           WHERE m.community_id = ui.community_id AND m.user_id = ui.inviter_id AND m.status = 'active'
         )`,
      [code]
    );

    if (invitationResult.rows.length === 0) {
      return sendError(res, 'INVITATION_UNAVAILABLE', INVITATION_UNAVAILABLE_MESSAGE, 400);
    }

    const invitation = invitationResult.rows[0];

    // Check if already accepted
    if (invitation.invitation_accepted_at) {
      return sendError(res, 'INVITATION_UNAVAILABLE', INVITATION_UNAVAILABLE_MESSAGE, 400);
    }

    logger.info('Invitation validated', {
      inviterId: invitation.inviter_id,
      communityId: invitation.community_id,
    });

    // Sprint 153 (R2, P5, R4): a valid code holder counts as the invitee, a party to the invitation, so the
    // preview names the inviter; the row passes the shared allowlist.
    return sendSuccess(res, projectPersonRow('invitation_preview', ['member'], {
        inviter_name: invitation.inviter_name,
        community_id: invitation.community_id,
        community_name: invitation.community_name || 'Karmyq Community',
    }));
  } catch (error) {
    logger.error('Error validating invitation', error instanceof Error ? error : undefined);
    return sendError(res, 'INTERNAL_ERROR', 'Failed to validate invitation code', 500);
  }
});

// All routes require authentication (except public endpoints above)
// This POST-only quota must see IP identity before auth attaches req.user.
app.post('/invitations/accept', invitationAcceptanceIpLimiter);
app.use(authMiddleware);

// Routes
app.use('/invitations', rateLimiters.standard, invitationRoutes);
app.use('/trust', rateLimiters.readLight, trustGraphRoutes);
app.use('/trust', rateLimiters.readLight, trustDecayConfigRoutes);

// Error handling
app.use((err: Error, req: Request, res: Response, next: NextFunction) => {
  logger.error('Unhandled error', err, { path: req.path });

  res.status(500).json({
    success: false,
    message: 'Internal server error',
  });
});

// Start server only when run directly (not when imported by tests)
if (require.main === module) {
  // Sprint 164: every request asks whether the token's account still stands behind it. Without this, production refuses.
  installLiveAccountCheck((sql, params) => pool.query(sql, params));
  app.listen(PORT, async () => {
    logger.info(`Social Graph Service running on port ${PORT}`);
    await initEventSubscriber();
  });
}

export default app;
