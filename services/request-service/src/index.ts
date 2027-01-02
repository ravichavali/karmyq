import express, { Response, NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';
import { initDatabase } from './database/db';
import { initEventPublisher } from './events/publisher';
import pool from './database/db';
import feedRouter from './routes/feed';
import inventoryRouter from './routes/inventory';
import requestsRouter from './routes/requests';
import offersRouter from './routes/offers';
import providerOffersRouter from './routes/providerOffers';
import requesterOffersRouter from './routes/requesterOffers';
import matchesRouter from './routes/matches';
import schemasRouter from './routes/schemas';
import providersRouter from './routes/providers';
import collectivesRouter from './routes/collectives';
import adminSchemasRouter from './routes/admin-schemas';
import adminActionsRouter from './routes/adminActions';
import dibsRouter from './routes/dibs';
import relationshipContextRouter from './routes/relationshipContext';
import pathContextRouter, { PATH_CONTEXT_ROUTES } from './routes/pathContext';
import { communityAdminAuth, platformAdminAuth, adminChainPaths } from './middleware/adminAuth';
import { createLogger, requestLoggingMiddleware } from '@karmyq/shared/utils/logger';
import {
  authMiddleware,
  installLiveAccountCheck,
  optionalTenantMiddleware,
  dbContextMiddleware,
  globalRateLimiter,
  rateLimiters,
  normalizeRequestBody,
} from '@karmyq/shared/middleware';
import { requestIdMiddleware, sendSuccess, sendError, sendInternalError } from '@karmyq/shared/utils/response';

// Load environment variables
dotenv.config({ quiet: true });

const app = express();
// ADR-098 (BUG-049): exactly one proxy hop. Must stay 1 — `true` lets a client spoof req.ip.
app.set('trust proxy', 1);
const PORT = process.env.PORT || 3003;
const logger = createLogger('request-service');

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
app.use(requestIdMiddleware);
app.use(requestLoggingMiddleware(logger));
app.use(globalRateLimiter);

// Health check (no auth required)
app.get('/health', (req: any, res: Response) => {
  sendSuccess(res, {
    service: 'request-service',
    status: 'healthy',
    timestamp: new Date().toISOString(),
  }, 200, { requestId: req.id });
});

// Sprint 153 (ADR-111, R3): connection paths and trust cards, keyed by the context that allows them (a match
// or offer party, a readable request, a provider). Member auth runs on exactly these routes, which must precede
// the public /providers router and the /requests chains.
app.get(
  PATH_CONTEXT_ROUTES,
  rateLimiters.readLight,
  authMiddleware,
  optionalTenantMiddleware,
  dbContextMiddleware(pool),
);
app.use(pathContextRouter);

// Schema endpoint (public — no auth required)
// Serves UI schemas for the DynamicForm component
app.use('/schemas', rateLimiters.standard, schemasRouter);

// Provider directory (GET is public; POST/PUT/DELETE handle auth internally)
app.use('/providers', rateLimiters.standard, providersRouter);

// Provider offer CRUD (POST /providers/offers, GET /providers/offers, PUT /providers/offers/:id/withdraw)
app.use('/providers', rateLimiters.standard, providerOffersRouter);

// Provider collectives (all endpoints require auth)
app.use('/collectives', rateLimiters.standard, collectivesRouter);

// Admin schema management: the request-type catalog is global, so it needs a live PLATFORM admin
// (auth.platform_admins, ADR-105). A community admin, including any community's creator, is refused (BUG-073).
app.use(
  '/admin/schemas',
  rateLimiters.standard,
  ...platformAdminAuth,
  dbContextMiddleware(pool),
  adminSchemasRouter
);

// Routes with authentication and optional tenant context
// Tenant context is optional because requests themselves contain community_id
app.use(
  '/requests/feed',
  rateLimiters.relaxed,
  authMiddleware,
  optionalTenantMiddleware,
  dbContextMiddleware(pool),
  feedRouter
);

// Inventory must precede /requests/:id and the broader /requests middleware chains.
app.use('/requests/inventory', rateLimiters.standard, authMiddleware,
  optionalTenantMiddleware, dbContextMiddleware(pool), inventoryRouter);

// Apply the context-specific rate/auth/tenant/DB chain only to the three relationship reads. The
// router remains mounted at /requests for its relative paths, but unrelated request traffic no
// longer pays this chain before entering requestsRouter's standard chain.
app.get(
  [
    '/requests/:requestId/relationship-context',
    '/requests/:requestId/matches/:matchId/relationship-context',
    '/requests/:requestId/provider-offers/:offerId/relationship-context',
  ],
  rateLimiters.readLight,
  authMiddleware,
  optionalTenantMiddleware,
  dbContextMiddleware(pool),
);
app.use('/requests', relationshipContextRouter);

app.use(
  '/requests',
  rateLimiters.standard,
  authMiddleware,
  optionalTenantMiddleware,
  dbContextMiddleware(pool),
  requestsRouter
);

// Dibs flow: candidate lookup, submit, accept, decline, provider pending list
// Routes: GET /requests/:id/dibs-candidate, POST /requests/:id/dibs,
//         GET /requests/dibs/pending-for-provider, PUT /requests/dibs/:id/accept,
//         PUT /requests/dibs/:id/decline, POST /requests/dibs/:id/expire (test-only)
// Each route applies authMiddleware individually
app.use('/requests', rateLimiters.standard, dibsRouter);

// Admin actions on requests (boost, propose-match, urgent toggle). The admin chain runs on exactly the
// router's own routes (adminChainPaths reads them from the router and refuses any layer it could not
// cover): mounted on the whole /requests prefix it gated every path that fell through to it, which
// refused the requester-offer routes below to every requester who is not an admin somewhere (BUG-071).
// requireAnyCommunityAdmin admits a live admin of any community; the handlers further scope to the request's
// community. (optionalTenantMiddleware also reads the request id in :id as a candidate community id; no
// community has that id, so it sets no context.)
app.all(
  adminChainPaths(adminActionsRouter, '/requests'),
  rateLimiters.standard,
  ...communityAdminAuth,
  optionalTenantMiddleware,
  dbContextMiddleware(pool),
);
app.use('/requests', adminActionsRouter);

// Requester-side offer management: view, accept, decline provider offers
// Routes: GET /requests/:id/offers, PUT /requests/offers/:id/accept, PUT /requests/offers/:id/decline
// Each route applies authMiddleware individually
app.use('/requests', rateLimiters.standard, requesterOffersRouter);

app.use(
  '/offers',
  rateLimiters.standard,
  authMiddleware,
  optionalTenantMiddleware,
  dbContextMiddleware(pool),
  offersRouter
);

app.use(
  '/matches',
  rateLimiters.standard,
  authMiddleware,
  optionalTenantMiddleware,
  dbContextMiddleware(pool),
  matchesRouter
);

// 404 handler
app.use((req: any, res: Response) => {
  sendError(res, 'NOT_FOUND', 'Route not found', 404, { path: req.path }, { requestId: req.id });
});

// Error handling middleware
app.use((err: Error, req: any, res: Response, _next: NextFunction) => {
  req.logger?.error('Unhandled error', err, {
    method: req.method,
    path: req.path
  });
  sendInternalError(
    res,
    process.env.NODE_ENV === 'development' ? err.message : 'Internal server error',
    err,
    { requestId: req.id }
  );
});

// Start server
async function start() {
  try {
    const dbTimer = logger.timer('database_connection');
    await initDatabase();
    // Sprint 164: every request asks whether the token's account still stands behind it. Without this, production refuses.
    installLiveAccountCheck((sql, params) => pool.query(sql, params));
    dbTimer();
    logger.info('Database connected successfully');

    const eventTimer = logger.timer('event_publisher_init');
    await initEventPublisher();
    eventTimer();
    logger.info('Event publisher initialized successfully');

    app.listen(PORT, () => {
      logger.info('Service started', {
        port: PORT,
        environment: process.env.NODE_ENV || 'development',
        url: `http://localhost:${PORT}`
      });
    });
  } catch (error) {
    logger.error('Failed to start server', error instanceof Error ? error : new Error(String(error)));
    process.exit(1);
  }
}

// Importing the app for contract tests must not connect Redis or open a listening port.
if (require.main === module) start();

export default app;
