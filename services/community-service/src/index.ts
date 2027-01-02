import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';
import { initDatabase } from './database/db';
import { initEventPublisher } from './events/publisher';
import pool from './database/db';
import communitiesRouter from './routes/communities';
import membersRouter from './routes/members';
import normsRouter from './routes/norms';
import settingsRouter from './routes/settings';
import exportRouter from './routes/export';
import statsRouter from './routes/stats';
import configRouter from './routes/config';
import linksRouter from './routes/links';
import activitiesRouter from './routes/activities';
import trustQuestionsRouter from './routes/trust-questions';
import governanceRouter from './routes/governance';
import splitsRouter from './routes/splits';
import fusionsRouter from './routes/fusions';
import emergencyRouter from './routes/emergency';
import { startVoteSweep } from './services/voteSweep';
import { announcementsSent } from './events/votes';
import { createLogger, requestLoggingMiddleware } from '@karmyq/shared/utils/logger';
import {
  authMiddleware,
  installLiveAccountCheck,
  optionalAuthMiddleware,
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
const PORT = process.env.PORT || 3002;
const logger = createLogger('community-service');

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
    service: 'community-service',
    status: 'healthy',
    timestamp: new Date().toISOString(),
  }, 200, { requestId: req.id });
});

// Routes with authentication and tenant context
// IMPORTANT: Register routes in order from most specific to least specific
// Routes with optionalAuth must come FIRST to avoid being blocked by authMiddleware

// Trust Questions routes — mount at full path so router.get('/') → GET /communities/trust-questions
// GET is public; every write passes the router's platform-admin gate (src/routes/trust-questions.ts, ADR-105)
app.use(
  '/communities/trust-questions',
  optionalAuthMiddleware,
  dbContextMiddleware(pool),
  trustQuestionsRouter  // Trust question routes: /communities/trust-questions[/:id[/choices[/:choiceId]]]
);

// Config routes (PUBLIC ACCESS - must come FIRST)
// Uses optionalAuthMiddleware to allow public access to templates and public configs
// Individual routes handle their own auth checks where needed
app.use(
  '/communities',
  optionalAuthMiddleware,  // Allow public access - routes handle their own auth
  optionalTenantMiddleware,
  dbContextMiddleware(pool),
  configRouter    // Config routes: /communities/:id/config, /config-templates, /configs/public
);

// Authenticated nested routes (must come before generic /:id routes)
app.use(
  '/communities',
  authMiddleware,
  optionalTenantMiddleware,        // Stats routes use communityId param
  dbContextMiddleware(pool),
  statsRouter     // Stats routes: /communities/:communityId/stats
);

app.use(
  '/communities',
  authMiddleware,
  optionalTenantMiddleware,        // Settings routes use communityId param
  dbContextMiddleware(pool),
  settingsRouter  // Settings routes nested under /communities/:communityId/settings
);

app.use(
  '/communities',
  authMiddleware,
  optionalTenantMiddleware,        // Export routes use communityId param
  dbContextMiddleware(pool),
  exportRouter    // Export routes: /communities/:communityId/export
);

app.use(
  '/communities',
  authMiddleware,
  optionalTenantMiddleware,        // Norms routes use communityId param
  dbContextMiddleware(pool),
  normsRouter    // Norms routes nested under /communities/:communityId/norms
);

app.use(
  '/communities',
  authMiddleware,
  optionalTenantMiddleware,
  dbContextMiddleware(pool),
  membersRouter  // Member routes nested under /communities/:communityId/members
);

app.use(
  '/communities',
  authMiddleware,
  optionalTenantMiddleware,
  dbContextMiddleware(pool),
  linksRouter  // Link routes nested under /communities/:communityId/links
);

app.use(
  '/communities',
  authMiddleware,
  optionalTenantMiddleware,
  dbContextMiddleware(pool),
  governanceRouter  // Governance routes: /communities/:communityId/governance[/nominate|/ratify/:id]
);

app.use(
  '/communities',
  authMiddleware,
  optionalTenantMiddleware,
  dbContextMiddleware(pool),
  splitsRouter  // Splits routes: /communities/:communityId/splits[/:splitId[/assignments|/start-vote|/vote|/execute]]
);

app.use(
  '/communities',
  authMiddleware,
  optionalTenantMiddleware,
  dbContextMiddleware(pool),
  fusionsRouter  // Fusions routes: /communities/:communityId/fusions[/:fusionId[/accept|/reject|/start-vote|/vote|/execute]]
);

app.use(
  '/communities',
  authMiddleware,
  optionalTenantMiddleware,
  dbContextMiddleware(pool),
  emergencyRouter  // Emergency radio routes (Sprint 158): /communities/:communityId/emergency[/...]
);

// Activities routes — mount BEFORE generic community router to avoid :id param conflict
app.use(
  '/communities/:communityId/activities',
  authMiddleware,
  optionalTenantMiddleware,
  dbContextMiddleware(pool),
  activitiesRouter
);

// Generic community routes (must come AFTER specific nested routes)
app.use(
  '/communities',
  rateLimiters.readHeavy,          // Rate limit (300/min for read-heavy endpoints)
  authMiddleware,                  // 1. Verify JWT token
  optionalTenantMiddleware,        // 2. Set community context (optional for listing communities)
  dbContextMiddleware(pool),       // 3. Set PostgreSQL session variables for RLS
  communitiesRouter
);

// 404 handler
app.use((req: any, res: Response) => {
  sendError(res, 'NOT_FOUND', 'Route not found', 404, { path: req.path }, { requestId: req.id });
});

// Error handling middleware
app.use((err: Error, req: any, res: Response, next: NextFunction) => {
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

    const server = app.listen(PORT, () => {
      logger.info('Service started', {
        port: PORT,
        environment: process.env.NODE_ENV || 'development',
        url: `http://localhost:${PORT}`
      });
    });

    // Split and merge votes close on their date even if nobody opens the page (Sprint 163).
    const stopVoteSweep = startVoteSweep();
    const shutDown = async (signal: string) => {
      logger.info('Shutting down', { signal });
      setTimeout(() => process.exit(0), 5000).unref(); // never hold a deploy for a request or a query that hangs
      await Promise.all([stopVoteSweep(), new Promise((resolve) => server.close(resolve))]);
      await announcementsSent();
      await pool.end();
      process.exit(0);
    };
    process.once('SIGTERM', () => void shutDown('SIGTERM'));
    process.once('SIGINT', () => void shutDown('SIGINT'));
  } catch (error) {
    logger.error('Failed to start server', error instanceof Error ? error : new Error(String(error)));
    process.exit(1);
  }
}

// Only start the server if this file is run directly (not imported for testing)
if (require.main === module) {
  start();
}

export default app;
