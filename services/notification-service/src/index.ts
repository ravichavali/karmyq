import express, { NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';
import pool from './database/db';
import { initEventSubscriber } from './events/subscriber';
import notificationRoutes from './routes/notifications';
import pushRouter from './routes/push';
import emailOffRouter from './routes/emailOff';
import { startMailSender, type MailSender } from './email/sender';
import { sseAuthMiddleware } from './middleware/sseAuth';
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
import { requestIdMiddleware, sendSuccess, sendInternalError } from '@karmyq/shared/utils/response';

dotenv.config({ quiet: true });

const app = express();
// ADR-098 (BUG-049): exactly one proxy hop. Must stay 1 — `true` lets a client spoof req.ip.
app.set('trust proxy', 1);
const PORT = process.env.PORT || 3005;
const logger = createLogger('notification-service');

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

let sender: MailSender | undefined;

// Health check (no auth required)
app.get('/health', (req: any, res) => {
  sendSuccess(res, { status: 'healthy', service: 'notification-service', mail: sender?.state() ?? 'off' }, 200, { requestId: req.id });
});

// Import the SSE route handler
import { sseHandler } from './routes/notifications';

// Authenticated SSE endpoints.
// Preferred endpoint: token-authenticated /notifications/stream (identity from JWT).
// Compatibility endpoint: /notifications/stream/:userId validates route user matches JWT user.
app.get('/notifications/stream', rateLimiters.relaxed, sseAuthMiddleware, sseHandler);
app.get('/notifications/stream/:userId', rateLimiters.relaxed, sseAuthMiddleware, sseHandler);

// Internal push delivery route. No JWT — it authenticates with the internal secret instead, and
// fails closed when that secret is unconfigured (BUG-051). Mounted ahead of authMiddleware.
app.use('/notifications', pushRouter);

// The off link of an email: its key is the only credential, so it too comes ahead of authMiddleware.
app.use('/notifications', emailOffRouter);

// Other notification routes with authentication
app.use(
  '/notifications',
  rateLimiters.relaxed,  // Higher limit for notifications (polling/SSE)
  authMiddleware,
  optionalTenantMiddleware,  // Notifications can span multiple communities
  dbContextMiddleware(pool),
  notificationRoutes
);

// Error handling middleware
app.use((err: any, req: any, res: express.Response, _next: NextFunction) => {
  req.logger?.error('Unhandled error', err instanceof Error ? err : new Error(String(err)), {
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

// Initialize database and event subscriber
async function initialize() {
  try {
    const dbTimer = logger.timer('database_connection');
    await pool.query('SELECT NOW()');
    // Sprint 164: every request asks whether the token's account still stands behind it. Without this, production refuses.
    installLiveAccountCheck((sql, params) => pool.query(sql, params));
    dbTimer();
    logger.info('Database connected successfully');

    const eventTimer = logger.timer('event_subscriber_init');
    await initEventSubscriber();
    eventTimer();
    logger.info('Event subscriber initialized successfully');

    sender = startMailSender();
    const server = app.listen(PORT, () => {
      logger.info('Service started', {
        port: PORT,
        environment: process.env.NODE_ENV || 'development',
        url: `http://localhost:${PORT}`,
        sse_endpoint: '/notifications/stream'
      });
    });

    // Finish the email under way before leaving, and give up the promise that more can be sent (Sprint 164).
    const shutDown = async (signal: string) => {
      logger.info('Shutting down', { signal });
      // A container gets ten seconds. An email that is cut off here is taken up again by the next sender.
      setTimeout(() => process.exit(0), 9000).unref();
      server.close();
      await sender?.stop();
      process.exit(0);
    };
    process.once('SIGTERM', () => void shutDown('SIGTERM'));
    process.once('SIGINT', () => void shutDown('SIGINT'));
  } catch (error) {
    logger.error('Failed to start server', error instanceof Error ? error : new Error(String(error)));
    process.exit(1);
  }
}

// Start the service only when run directly, so tests can import the app without binding a port
// or opening a database/queue connection.
if (require.main === module) {
  initialize();
}

export default app;
