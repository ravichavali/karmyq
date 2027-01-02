import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';
import pool from './database/db';
import messageRoutes from './routes/messages';
import { initializeMessageSocket } from './socket/messageHandler';
import { createLogger, requestLoggingMiddleware } from '@karmyq/shared/utils/logger';
import { authMiddleware, installLiveAccountCheck, verifyLiveToken, tokenRefusal, globalRateLimiter, rateLimiters, isDemoReadOnlySession, AuthenticatedRequest, normalizeRequestBody } from '@karmyq/shared/middleware';
import { requestIdMiddleware, sendSuccess, sendInternalError, sendForbidden } from '@karmyq/shared/utils/response';

dotenv.config({ quiet: true });

const app = express();
// ADR-098 (BUG-049): exactly one proxy hop. Must stay 1 — `true` lets a client spoof req.ip.
app.set('trust proxy', 1);
const PORT = process.env.PORT || 3006;
const logger = createLogger('messaging-service');
const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
  logger.error('JWT_SECRET not configured - Socket.IO authentication will fail');
  process.exit(1);
}

// Create HTTP server
const httpServer = createServer(app);

// Allowed origins for CORS
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || 'http://localhost:3000')
  .split(',')
  .map(o => o.trim());

// Initialize Socket.IO with proper CORS and JWT authentication
const io = new Server(httpServer, {
  cors: {
    origin: ALLOWED_ORIGINS,
    methods: ['GET', 'POST'],
    credentials: true,
  },
});

// Socket.IO authentication middleware - verify JWT before connection
io.use(async (socket, next) => {
  const token = socket.handshake.auth.token || socket.handshake.query.token;

  if (!token) {
    logger.warn('Socket connection rejected - no token provided', { socketId: socket.id });
    return next(new Error('Authentication required'));
  }

  try {
    const decoded = await verifyLiveToken(token as string);
    // Read-only demo sessions must never open a realtime socket — send_message writes
    // (Sprint 116, ADR-084). Reject before attaching any user data.
    if (isDemoReadOnlySession(decoded)) {
      logger.warn('Socket connection rejected - read-only demo session', { socketId: socket.id });
      return next(new Error('Demo sessions cannot use realtime messaging'));
    }
    // Attach verified user data to socket
    socket.data.userId = decoded.userId;
    socket.data.email = decoded.email;
    socket.data.session = { userId: decoded.userId, iat: decoded.iat };
    logger.info('Socket authenticated', { socketId: socket.id, userId: decoded.userId });
    next();
  } catch (error) {
    if (tokenRefusal(error as Error)) {
      logger.warn('Socket connection rejected - invalid token', { socketId: socket.id });
      return next(new Error('Invalid token'));
    }
    logger.error('Socket authentication failed', error instanceof Error ? error : new Error(String(error)));
    return next(new Error('Authentication failed'));
  }
});

// Middleware
app.use(helmet());
app.use(cors({
  origin: (origin, callback) => {
    if (!origin || ALLOWED_ORIGINS.includes(origin)) {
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
app.get('/health', (req: any, res) => {
  sendSuccess(res, { status: 'healthy', service: 'messaging-service' }, 200, { requestId: req.id });
});

// Read-only demo sessions have no messaging use case, and some GET routes here have
// write side effects (GET /match/:matchId creates a conversation), so the method-based
// shared guard is not enough. Reject demo tokens from every messaging route (Sprint 116).
function rejectDemoSession(req: AuthenticatedRequest, res: express.Response, next: express.NextFunction) {
  if (isDemoReadOnlySession(req.user)) {
    return sendForbidden(res, 'Demo sessions cannot access messaging', { requestId: (req as any).id });
  }
  next();
}

// Routes with authentication (no tenant context required for messaging)
// Messaging is user-scoped, not community-scoped
app.use(
  '/',
  rateLimiters.standard,
  authMiddleware,
  rejectDemoSession,
  messageRoutes
);

// Error handling middleware
app.use((err: any, req: any, res: express.Response, next: express.NextFunction) => {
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

// Initialize Socket.IO handlers
initializeMessageSocket(io);

// Initialize database and start server
async function initialize() {
  try {
    const dbTimer = logger.timer('database_connection');
    await pool.query('SELECT NOW()');
    // Sprint 164: every request asks whether the token's account still stands behind it. Without this, production refuses.
    installLiveAccountCheck((sql, params) => pool.query(sql, params));
    dbTimer();
    logger.info('Database connected successfully');

    httpServer.listen(PORT, () => {
      logger.info('Service started', {
        port: PORT,
        environment: process.env.NODE_ENV || 'development',
        http_url: `http://localhost:${PORT}`,
        websocket_url: `ws://localhost:${PORT}`
      });
    });
  } catch (error) {
    logger.error('Failed to start server', error instanceof Error ? error : new Error(String(error)));
    process.exit(1);
  }
}

initialize();
