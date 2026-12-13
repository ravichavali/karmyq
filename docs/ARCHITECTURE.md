# Karmyq Architecture

**Version**: see [`package.json`](../package.json) (source of truth)
**Last Updated**: 2026-07-29 (Sprint 122 — Express 5 baseline)
**Status**: Demo/Development

---

## Table of Contents

1. [Overview](#overview)
2. [System Architecture](#system-architecture)
3. [Microservices](#microservices)
4. [Multi-Tenancy](#multi-tenancy)
5. [Event-Driven Communication](#event-driven-communication)
6. [Database Schema](#database-schema)
7. [Authentication & Authorization](#authentication--authorization)
8. [API Patterns](#api-patterns)
9. [Monorepo Structure](#monorepo-structure)
10. [Technology Stack](#technology-stack)
11. [Infrastructure](#infrastructure)
12. [Observability](#observability)

---

## Overview

Karmyq is a **multi-tenant SaaS mutual aid platform** where community members help each other through a karma-based reputation system.

### Key Characteristics

- **Microservices Architecture** - 9 independent backend services (feed folded into request-service, Sprint 91 / ADR-071)
- **Multi-Tenant SaaS** - one shared database; community data is kept apart by `community_id` filters in application code (RLS policies exist but do not isolate today, BUG-116)
- **Event-Driven** - Asynchronous communication via Redis/Bull queues
- **Ephemeral Data** - Configurable TTL for requests and reputation decay
- **Monorepo** - Turborepo for unified development experience

### Design Principles

1. **Service Independence** - Each service can be developed, tested, and deployed independently
2. **Data Isolation** - Community data kept apart by application code; the RLS policies meant to isolate it at the database level are bypassed today (ADR-003, BUG-116)
3. **Loose Coupling** - Services communicate via REST APIs and events
4. **Eventual Consistency** - Accept temporary inconsistency for better scalability
5. **Fail Gracefully** - Services degrade gracefully when dependencies unavailable

---

## System Architecture

### High-Level View

```
┌─────────────────────────────────────────────────────────────┐
│                    Client Applications                       │
│                                                              │
│  ┌──────────────┐              ┌──────────────┐            │
│  │   Web App    │              │  Mobile App  │            │
│  │  (Next.js)   │              │ (React Native)│            │
│  │   Port 3000  │              │   (Expo)     │            │
│  └──────────────┘              └──────────────┘            │
└───────────────────┬──────────────────┬──────────────────────┘
                    │                  │
                    │  REST APIs       │
                    ▼                  ▼
┌─────────────────────────────────────────────────────────────┐
│                    Backend Services                          │
│                                                              │
│  ┌─────────┐  ┌──────────┐  ┌─────────┐  ┌──────────┐     │
│  │  Auth   │  │Community │  │ Request │  │Reputation│     │
│  │  :3001  │  │  :3002   │  │ :3003   │  │  :3004   │     │
│  └─────────┘  └──────────┘  └─────────┘  └──────────┘     │
│                                                              │
│  ┌──────────┐  ┌──────────┐  ┌─────────┐  ┌──────────┐    │
│  │Notifica- │  │Messaging │  │Soc-Graph│  │ Cleanup  │    │
│  │ tion     │  │  :3006   │  │ :3010   │  │  :3008   │    │
│  │  :3005   │  └──────────┘  └─────────┘  └──────────┘    │
│  └──────────┘                                               │
│  (the personalized feed is served by Request at /requests/feed) │
└───────────────┬──────────────────┬──────────────────────────┘
                │                  │
     ┌──────────▼──────────┐      │
     │  Event Queues       │◄─────┘
     │  (Redis + Bull)     │
     │  one per consumer   │
     └─────────────────────┘
                │
     ┌──────────▼──────────┐
     │   PostgreSQL 15     │
     │   (7 schemas)       │
     │   RLS (bypassed)    │
     └─────────────────────┘
```

### Service Communication Patterns

#### Synchronous (REST)
- **Frontend → Services**: API calls with JWT authentication
- **Service → Service**: Rare, only when immediate response needed
- Example: Frontend calls Auth service for login

#### Asynchronous (Events)
- **Service → Event Queue**: Publish events to Redis/Bull
- **Event Queue → Services**: Subscribers consume events
- Example: Request service publishes `match_completed` event, Reputation service consumes it

---

## Microservices

### Service Catalog

| Service | Port | Purpose | Database Schema | Status |
|---------|------|---------|----------------|--------|
| **auth-service** | 3001 | User authentication, JWT tokens | `auth` | ✅ Production |
| **community-service** | 3002 | Community management, memberships | `community` | ✅ Production |
| **request-service** | 3003 | Help requests, offers, matching, **unified feed source-of-truth** (ADR-066) | `requests` | ✅ Production |
| **reputation-service** | 3004 | Karma tracking, trust scores | `reputation` | ✅ Production |
| **notification-service** | 3005 | Real-time notifications (SSE) | `notifications` | ✅ Production |
| **messaging-service** | 3006 | Direct messaging, conversations | `messaging` | ✅ Production |
| **cleanup-service** | 3008 | Data expiration, reputation decay | - (writes all) | ✅ Production |

### Service Responsibilities

#### Auth Service (3001)
- User registration with email/password
- Login and JWT token generation
- Token verification (used by all services)
- User profile management
- **No dependencies** on other services

#### Community Service (3002)
- Create/update/delete communities
- Public vs private communities
- Membership management (roles: admin, moderator, member)
- Join requests for private communities
- Community norms/guidelines
- **Dependencies**: Auth (for user info)

#### Request Service (3003)
- Create help requests (with urgency, category)
- Create offers to help
- Match requests with offers
- Mark matches as completed
- **Publishes**: `match_completed`, `request_created`
- **Dependencies**: Community (for community validation)

#### Reputation Service (3004)
- Track karma points (helping, receiving help)
- Calculate trust scores (0-100)
- Award badges and bonuses
- **Consumes**: `match_completed` (to award karma)
- **Does not publish**: the dormant `karma_awarded` event route was retired in Sprint 150; no publisher is added

#### Notification Service (3005)
- Store notifications in database
- Real-time delivery via Server-Sent Events (SSE)
- User notification preferences
- Mark read/unread
- **Consumes**: routed events with notification handlers, plus dedicated completion and directed-request jobs
- **SSE is authenticated** via a short-lived JWT passed as a query param (EventSource can't set headers); nginx scrubs the token from access logs (Sprint 83). Token TTL 1h. SSE auth tests are in the regression tier.

#### Messaging Service (3006)
- Direct conversations between users
- Message threading
- Read receipts
- **Dependencies**: Auth, Community

#### Feed (served by Request Service at `/requests/feed`, Sprint 91 / ADR-071)
- Aggregate activity across schemas; personalized feed per user
- Folded into request-service as a `/requests/feed/*` view layer (no standalone feed-service)
- Owns the `feed.preferences` + `feed.dismissed_items` tables

#### Cleanup Service (3008)
- Expire old requests (configurable TTL)
- Reputation decay (6-month half-life)
- Delete old notifications
- Archive completed requests
- **Runs scheduled jobs** (cron)
- **Writes to all schemas**

---

## Multi-Tenancy

> Corrected in Sprint 152 (ADR-003 amended; BUG-116 in `docs/BUGS.md`). Earlier versions of this section said RLS
> filters every query automatically. It does not: community isolation is the job of application code today.

### Design

All communities share one PostgreSQL database. [ADR-003](adr/ADR-003-multi-tenant-rls.md) chose Row-Level Security
(RLS) as the guard that keeps communities apart, but that guard is not in force. Services connect as a role that
bypasses RLS, and no table has `FORCE ROW LEVEL SECURITY`. **A query meant to touch one community's data must filter
by community in its own SQL, and a route that serves private or member-only data must check the caller's membership
itself.** A missing filter or check leaks data; nothing in the database stops it. Some community reads are open to any
signed-in user, member or not: the community's details (`GET /communities/:id`) and its norms, mounted behind
`optionalTenantMiddleware`. Since Sprint 153 ([ADR-111](adr/ADR-111-member-data-disclosure.md)) they keep only community
fields, counts and norm text open. Member rows, creator fields and a norm's proposer and approvers go to live active
members, and a member's inviter only to the member, live admins and the invitation's two parties, all through the
shared person-field allowlists. The member list answers a non-member 403 (BUG-117 fixed). Deliberate cross-community reads are listed under *Cross-Community Work* below. The
[RLS gotcha](gotchas/database-roles-bypass-rls-so-rls-is-not-an-isolation-proof.md) explains why tests run under the
same role cannot prove isolation.

### Key Concept: community scoping

Most community-scoped tables carry a `community_id` column (for example `reputation.karma_records`,
`communities.members`). A help request does not: `requests.help_requests` has no `community_id`, and a request is
linked to its communities through the junction table `requests.request_communities (request_id, community_id)`, with
`directed_to_community_id` for a request aimed at one community (`infrastructure/postgres/init.sql`). Queries scope
requests by joining that table.

### Row-Level Security (RLS)

`init.sql` enables RLS on 24 tables and defines 26 policies, keyed to the session settings
`app.current_user_id` and `app.current_community_id`. A real policy:

```sql
CREATE POLICY community_isolation ON reputation.karma_records
USING (community_id = current_setting('app.current_community_id', true)::uuid);
```

None of these policies filter application traffic today, for two reasons:

1. **The role bypasses RLS.** Services connect as the database's bootstrap superuser, and superusers bypass RLS.
2. **The session setting does not reach the queries.** `dbContextMiddleware` calls `set_config(..., true)` through
   its own `pool.query`, outside any transaction (`packages/shared/middleware/dbContext.ts`). The setting ends with
   that statement, and the route's later queries run on other pooled connections without it.

Making RLS a real guard (a role subject to RLS, `FORCE ROW LEVEL SECURITY`, context set on the checked-out client
inside a transaction) is a separate decision for the maintainer (BUG-116).

### How a Route Is Scoped

A community-scoped route is mounted like this (`services/*/src/index.ts`):

```typescript
app.use('/communities',
  authMiddleware,            // 1. Verify the JWT; sets req.user (userId, email, communities claim)
  optionalTenantMiddleware,  // 2. Or tenantMiddleware: find the community id and check it against the claim
  dbContextMiddleware(pool), // 3. Calls set_config for RLS; has no effect on later queries (see above)
  membersRouter
);
```

- `tenantMiddleware` (`packages/shared/middleware/tenant.ts`) reads the community id from the `X-Community-ID`
  header, the `community_id` query or body field, or a `:communityId`/`:id` route parameter. It answers 400 when
  there is none and 403 when the JWT's `communities` claim lacks it.
- `optionalTenantMiddleware` sets the same context when it can, and otherwise lets the request through, members and
  non-members alike. A route behind it that serves private or member-only data needs its own membership check; the
  open reads above (details, norms) cut people fields to the caller's live standing, and the member list refuses
  non-members.
- The claim is a login-time snapshot. Any role or membership decision reads `communities.members` live
  (`getLiveRole`; [ADR-102](adr/ADR-102-live-membership-authorization.md)).

Nothing in this chain filters a query. A route that needs isolation does it in its own SQL, for example
`WHERE community_id = $1` together with a live membership check.

### Multi-Community Users

Users can belong to multiple communities. The JWT contains a `communities` array (field name is
**`communities`**, NOT `communityMemberships` — auth middleware reads `user.communities`; the wrong field
always 403s):
```json
{
  "userId": "uuid",
  "email": "user@example.com",
  "communities": [
    { "id": "uuid1", "name": "Community A", "role": "admin" },
    { "id": "uuid2", "name": "Community B", "role": "member" }
  ]
}
```

A route that uses `tenantMiddleware` takes the community from the `X-Community-ID` header (or the query, body or
route parameter above):
```
X-Community-ID: uuid1
```

### Cross-Community Work

Some code reads or writes across communities on purpose, under the same bypassing role:
- **Feed** (request-service `/requests/feed`): cross-community reads through the trust network
  ([ADR-022](adr/ADR-022-multi-tier-feed-architecture.md)).
- **Cleanup service**: scheduled expiry and decay jobs over every community.
- **Auth**: sign-in loads the user's memberships in every community to build the `communities` claim
  (`services/auth-service/src/routes/auth.ts`, `getUserCommunities`).
- **Community stats** (`services/community-service/src/routes/stats.ts`) issues `SET LOCAL row_security = off`
  through `query()`; like `dbContextMiddleware`, it has no effect on its later queries, and none is needed today.

See [TR-002: Multi-Tenancy](../requirements/technical/TR-002-multi-tenancy.md) for details.

---

## Event-Driven Communication

### Event Queue

- **Technology**: Bull (Node.js job queue)
- **Backend**: Redis
- **Queues**: one per consumer, `karmyq-events-<consumer>` (today only `karmyq-events-notification`; reputation
  left in Sprint 134 PR L), plus the dedicated transports below (ADR-101)

**Routing (Sprint 133 PR Q, ADR-101).** `packages/shared/events/routes.ts` sorts every event name into one of three
classes:
- **Routed** to exactly one consumer: `createPublisher().publishEvent` enqueues it on that consumer's queue.
- **Dedicated** (its own transport, below).
- **Unconsumed** (handled by no service): not enqueued at all.

An unclassified name throws. A consumer attaches with `startConsumerQueue`, which refuses to start unless its handlers
equal its routes. Two services' workers never share one queue: Bull fails a job whose name the taking worker never
registered, which lost 25% of `request_created` jobs on the old shared `karmyq-events` queue (BUG-060). Its legacy
handlers drained old jobs for one release and were removed in Sprint 134 PR L; nothing publishes to or consumes it.

Sprint 132 PR C (ADR-099) isolates two deliveries from that legacy queue. Directed borrow
notifications use `karmyq-directed-notifications` with transactional borrow intent and live
recipient resolution. New `match_completed` events use `karmyq-completion-dispatch`, whose
request-service processor publishes independent jobs to `karmyq-completion-reputation`,
`karmyq-completion-notification` and `karmyq-completion-social-graph`. Bull distributes one
queue's jobs among workers; named handlers do not broadcast to every service. Stable match
job IDs allow partial fanout retries; completed identities remain for 24 hours without count
eviction. Delivery remains at least once. Legacy shared handlers stay for older jobs, whose
competition is not repaired. The existing gap before the first completion enqueue and graph
counter retry effects remain documented in ADR-099.

### Event Flow

```
┌──────────────┐         ┌─────────────┐        ┌──────────────┐
│  Publisher   │────────>│ Redis Queue │───────>│  Subscriber  │
│  (Service)   │ publish │  (Bull)     │ consume│  (Service)   │
└──────────────┘         └─────────────┘        └──────────────┘
```

### Core Events

#### 1. match_completed
**Published by**: request-service
**Consumed by**: reputation-service, notification-service, social-graph-service

```typescript
{
  eventType: 'match_completed',
  payload: {
    match_id: 'uuid',
    request_id: 'uuid',
    requester_id: 'uuid',
    responder_id: 'uuid'
  }
}
```

#### 2. Completion delivery after karma_awarded retirement
**Published by**: request-service's completion dispatcher
**Consumed by**: reputation-service, notification-service and social-graph-service on their dedicated completion queues

`match_completed` is the completion transport. Reputation awards karma while handling it; it does not publish
`karma_awarded`. Notification's old routed `karma_awarded` handler and shared route were retired in Sprint 150
because no publisher existed. Notification templates and type support with that name remain available outside
this retired transport. The separate `directed_request_created` queue still resolves a delayed job's live audience.

See [ADR-101](adr/ADR-101-per-consumer-event-queues.md) for per-consumer queues and the retirement amendment.

#### 3. request_created
**Published by**: request-service
**Consumed by**: notification-service

```typescript
{
  type: 'request_created',
  payload: {
    request_id: 'uuid',
    requester_id: 'uuid',
    community_id: 'uuid',
    title: 'Need help with...'
  }
}
```

#### 4. user_joined_community
**Published by**: community-service
**Consumed by**: notification-service

```typescript
{
  type: 'user_joined_community',
  payload: {
    user_id: 'uuid',
    community_id: 'uuid',
    role: 'member'
  }
}
```

### Publishing Events

```typescript
// services/request-service/src/routes/matches.ts
import { publishEvent } from '../events/publisher';

await publishEvent('match_completed', {
  match_id,
  request_id,
  requester_id,
  responder_id
});
```

### Consuming Events

```typescript
// services/reputation-service/src/events/subscriber.ts
import Queue from 'bull';
import { awardKarmaForCompletedMatch } from '../services/standingProjector';
const completionQueue = new Queue('karmyq-completion-reputation', process.env.REDIS_URL);

completionQueue.process('match_completed', async (job) => {
  const { payload } = job.data;
  await awardKarmaForCompletedMatch(payload);
});
```

See [TR-003: Event-Driven Architecture](../requirements/technical/TR-003-events.md) for details.

---

## Database Schema

### PostgreSQL Schemas (7)

#### 1. auth
```sql
-- Users
auth.users (id, name, email, password_hash, bio, skills, ...)
```

#### 2. community
```sql
-- Communities and membership
community.communities (id, name, description, type, created_by, ...)
community.memberships (id, user_id, community_id, role, joined_at, ...)
community.join_requests (id, user_id, community_id, status, message, ...)
community.norms (id, community_id, title, description, category, ...)
```

#### 3. requests
```sql
-- Help requests, offers, matches
requests.help_requests (id, requester_id, title, description, status, urgency, ...)
requests.request_communities (request_id, community_id) -- junction table
requests.offers (id, request_id, responder_id, message, status, ...)
requests.matches (id, request_id, requester_id, responder_id, status, ...)
```

#### 4. reputation
```sql
-- Karma and trust
reputation.karma_records (id, user_id, community_id, points, reason, ...)
reputation.trust_scores (id, user_id, community_id, score, ...)
reputation.badges (id, user_id, badge_type, name, earned_at, ...)
```

#### 5. notifications
```sql
-- Notifications and preferences
notifications.notifications (id, user_id, type, title, message, read, ...)
notifications.preferences (id, user_id, channel, type, enabled, ...)
notifications.global_preferences (id, user_id, email_digest, ...)
```

#### 6. messaging
```sql
-- Conversations and messages
messaging.conversations (id, created_at, ...)
messaging.participants (conversation_id, user_id, joined_at, ...)
messaging.messages (id, conversation_id, sender_id, content, ...)
```

#### 7. feed
```sql
-- Activity feed
feed.activities (id, user_id, community_id, type, data, created_at, ...)
```

### Database Conventions

1. **Primary Keys**: UUIDs (`uuid_generate_v4()`)
2. **Timestamps**: `created_at`, `updated_at` (auto-managed)
3. **Foreign Keys**: `requester_id`, `responder_id` (not `user_id`, `helper_id`)
4. **Schema Prefixes**: Always use `requests.help_requests`, not just `help_requests`
5. **Filter by community in SQL**: RLS policies exist on 24 tables but are bypassed today (BUG-116), so a query
   meant to touch one community's data needs its own `community_id` filter or join, and a private or member-only
   route a membership check (open reads and cross-community work: see *Multi-Tenancy*; BUG-117 was such a leak, fixed in Sprint 153)

### Indexes

Strategic indexes on:
- Foreign keys (`user_id`, `community_id`)
- Status fields (`status`)
- Timestamps (`created_at` for sorting)
- Lookup fields (`email` for login)

See [DATA_MODEL.md](DATA_MODEL.md) for complete schema documentation with ERD diagram.

---

## Authentication & Authorization

### JWT Structure

```json
{
  "userId": "uuid",
  "email": "user@example.com",
  "communities": [
    { "id": "uuid", "name": "Community A", "role": "admin" }
  ],
  "iat": 1234567890,
  "exp": 1234567890
}
```

> ⚠️ The membership array field is **`communities`**, not `communityMemberships`, and each entry's id key
> is **`id`**, not `communityId`. Auth middleware MUST read `user.communities`; the wrong field 403s.

### Middleware Chain

A shortened view of the shared middleware in `packages/shared/middleware/` (Sprint 152: earlier versions of this
example used an `X-Community-Context` header and a `requireRole` middleware that do not exist):

```typescript
// 1. authMiddleware (auth.ts): verify the Bearer JWT, set req.user; 401 without a valid token

// 2. tenantMiddleware (tenant.ts): find the community id and check it against the JWT claim
const communityId =
  req.headers['x-community-id'] ||    // X-Community-ID header
  req.query.community_id ||
  req.body?.community_id ||
  req.params?.communityId ||
  req.params?.id;
if (!communityId) return sendError(res, 'BAD_REQUEST', '...', 400);
const userCommunity = req.user.communities.find(c => c.id === communityId);
if (!userCommunity) return sendForbidden(res, 'You do not have access to this community');
req.communityId = communityId;
req.communityRole = userCommunity.role;   // the claim's copy: never use it to authorize
// optionalTenantMiddleware sets the same fields when it can, and otherwise calls next() for anyone signed in

// 3. dbContextMiddleware(pool) (dbContext.ts): sets RLS settings that no later query sees
await pool.query(
  `SELECT set_config('app.current_user_id', $1, true), set_config('app.current_community_id', $2, true)`,
  [req.user.userId, req.communityId]
);  // runs outside a transaction on one pooled connection, so the setting ends with this statement (BUG-116)
```

There is no role middleware. A route that needs a role reads it live inside the handler:

```typescript
const role = await getLiveRole(communityId, req.user.userId); // the service's liveRole module (ADR-102)
if (role !== 'admin') return res.status(403).json({ success: false, error: 'Forbidden' });
```

> ⚠️ **The `communities` claim is a hint, not an authorization input** ([ADR-102](adr/ADR-102-live-membership-authorization.md)).
> It is a login-time snapshot (a demoted or removed admin keeps it until the token expires) and holds at most 15
> communities. Every role or membership decision reads `communities.members` through the service's `liveRole` module
> (`getLiveRole`, `isLiveAdmin`; arguments `(communityId, userId)`), with `await`.
> `tests/regression/sprint-134-pr-k-claim-gate.test.ts` fails on any other claim read. `tenantMiddleware`'s
> `req.role`/`req.communityRole` is the claim's copy and must not gate anything.
>
> **Platform admin is a separate, granted role** ([ADR-105](adr/ADR-105-platform-admin-role.md)): a row in
> `auth.platform_admins`, read live by `isLivePlatformAdmin(userId)`. It gates the global request-type catalog, the
> trust questionnaire's writes and the provider-trust backfill, and gives no community role. A community admin gets no
> platform power. The JWT carries no platform claim.

### Usage in Services

```typescript
// Public endpoint (no auth)
app.post('/register', registerHandler);

// Authenticated endpoint
app.get('/profile',
  authMiddleware,
  getProfileHandler
);

// Community-scoped endpoint: the handler's SQL still filters by community
app.get('/requests',
  authMiddleware,
  tenantMiddleware,
  dbContextMiddleware(pool),
  getRequestsHandler
);

// Admin-only endpoint: the handler checks getLiveRole itself (no role middleware)
app.post('/community/settings',
  authMiddleware,
  tenantMiddleware,
  dbContextMiddleware(pool),
  updateSettingsHandler
);
```

See [FR-001: Authentication](../requirements/functional/FR-001-authentication.md) for details.

---

## API Patterns

### Standard Response Format

```json
{
  "success": true,
  "data": { ... } | [ ... ],
  "message": "Optional success message"
}
```

### Error Response Format

```json
{
  "success": false,
  "message": "Email is required",
  "error": "VALIDATION_ERROR",
  "details": { ... }
}
```

### Pagination

```json
{
  "success": true,
  "data": [ ... ],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 100,
    "pages": 5
  }
}
```

### Common HTTP Status Codes

- `200` - Success
- `201` - Created
- `400` - Bad Request (validation error)
- `401` - Unauthorized (no/invalid token)
- `403` - Forbidden (insufficient permissions)
- `404` - Not Found
- `409` - Conflict (duplicate resource)
- `500` - Internal Server Error

### Health Check Endpoints

Every service exposes:
```
GET /health
Response: { "status": "healthy", "service": "auth-service" }
```

---

## Monorepo Structure

### Directory Layout

```
karmyq/
├── apps/
│   ├── frontend/          # Next.js web app (Port 3000)
│   └── mobile/            # React Native + Expo
├── services/
│   ├── _template/         # Service template
│   ├── auth-service/      # Port 3001
│   ├── community-service/ # Port 3002
│   ├── request-service/   # Port 3003
│   ├── reputation-service/# Port 3004
│   ├── notification-service/ # Port 3005
│   ├── messaging-service/ # Port 3006
│   └── cleanup-service/   # Port 3008
├── packages/
│   └── shared/            # Shared middleware, types, utils
├── infrastructure/
│   ├── docker/            # Docker Compose files
│   ├── postgres/          # Database init scripts
│   └── observability/     # Grafana, Loki, Prometheus configs
├── tests/                 # Integration and E2E tests
├── docs/                  # Documentation
└── scripts/               # Automation scripts
```

### Turborepo

The monorepo uses Turborepo for:
- **Parallel builds** - Build multiple services simultaneously
- **Dependency tracking** - Only rebuild what changed
- **Caching** - Speed up builds with intelligent caching

```json
// turbo.json
{
  "pipeline": {
    "build": {
      "dependsOn": ["^build"],
      "outputs": ["dist/**"]
    },
    "test": {
      "dependsOn": ["build"]
    },
    "dev": {
      "cache": false
    }
  }
}
```

### Shared Packages

#### packages/shared/
- **middleware/** - Auth, tenant, rate limiting, validation
- **types/** - TypeScript interfaces
- **utils/** - Logger, helpers
- **api/** - API client for frontend
- **constants/** - Shared constants

Services import shared code:
```typescript
import { authMiddleware, tenantMiddleware } from '@shared/middleware';
import { logger } from '@shared/utils';
```

---

## Technology Stack

### Backend
- **Runtime**: Node.js 24 (`node:24-alpine`, Active LTS; Sprint 122 / ADR-090 — every image, root
  `engines.node` and CI's `NODE_VERSION` are held to the same major by a blocking gate. This line
  previously read "Node.js 20" while the services actually ran EOL `node:18-alpine`.)
- **Framework**: Express 5 (Sprint 122; `path-to-regexp` 8 + `body-parser` 2 — async handler
  rejections auto-forward to the error middleware, and `req.query` is a getter)
- **Language**: TypeScript
- **Database**: PostgreSQL 15
- **Cache/Queue**: Redis 7 + Bull
- **Event Queue**: Bull (Redis-backed)

### Frontend
- **Framework**: Next.js 16
- **UI**: React 19
- **Styling**: Tailwind CSS v4 (CSS-first — the theme lives in `@theme` in `globals.css`; there is no `tailwind.config`)
- **State**: React Context + Hooks
- **API Client**: Fetch API with shared client

### Mobile
- **Framework**: React Native
- **Platform**: Expo SDK 57 (see `apps/mobile/package.json` for the pinned set)
- **Navigation**: Expo Router
- **Storage**: Async Storage

### Infrastructure
- **Containerization**: Docker + Docker Compose
- **Orchestration**: Docker Compose (dev), Kubernetes (future)
- **Reverse Proxy**: Nginx (production)

### Observability
- **Logging**: Winston → Loki
- **Dashboards**: Grafana
- **Metrics**: Prometheus (planned)
- **Tracing**: OpenTelemetry (planned)

### Testing
- **Unit Tests**: Jest + TypeScript (163 tests, 98%+ coverage on business logic)
- **Integration Tests**: Jest + Supertest (126 passing)
- **E2E Tests**: Playwright (full user journeys)
- **Load Tests**: K6 (performance benchmarks)
- **TDD Workflow**: Red → Green → Refactor methodology

### CI/CD
- **Platform**: GitHub Actions
- **Workflows**: Lint, test, build, deploy

---

## Infrastructure

### Docker Compose

#### Development Stack (docker-compose.yml)
```yaml
services:
  postgres:
    image: postgres:15
    environment:
      POSTGRES_DB: karmyq_db
      POSTGRES_USER: karmyq_user
      POSTGRES_PASSWORD: dev_password
    ports:
      - "5432:5432"
    volumes:
      - ./infrastructure/postgres/init.sql:/docker-entrypoint-initdb.d/init.sql

  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"

  # All 8 services
  auth-service:
    build: ./services/auth-service
    ports:
      - "3001:3001"
    environment:
      DATABASE_URL: postgresql://...
      REDIS_URL: redis://redis:6379
      JWT_SECRET: ${JWT_SECRET}

  # ... (7 more services)

  frontend:
    build: ./apps/frontend
    ports:
      - "3000:3000"
```

#### Observability Stack (docker-compose.observability.yml)
```yaml
services:
  loki:
    image: grafana/loki:latest
    ports:
      - "3100:3100"

  promtail:
    image: grafana/promtail:latest
    volumes:
      - /var/log:/var/log

  grafana:
    image: grafana/grafana:latest
    ports:
      - "3011:3000"
    environment:
      - GF_AUTH_ANONYMOUS_ENABLED=true
```

### Environment Variables

Each service requires:
```bash
# Server
PORT=3001
NODE_ENV=development

# Database
DATABASE_URL=postgresql://user:pass@localhost:5432/karmyq_db

# Redis
REDIS_URL=redis://localhost:6379

# JWT
JWT_SECRET=your-secret-here
JWT_EXPIRATION=7d

# Logging
LOG_LEVEL=info
```

See [ENVIRONMENT_VARIABLES.md](../ENVIRONMENT_VARIABLES.md) for complete reference.

---

## Observability

### Structured Logging

All services use Winston for structured logging:

```typescript
import { logger } from '@shared/utils/logger';

logger.info('Request received', {
  method: req.method,
  path: req.path,
  userId: req.user?.userId,
  communityId: req.communityId
});

logger.error('Database error', {
  error: err.message,
  stack: err.stack,
  query: 'SELECT ...'
});
```

### Log Levels
- **debug**: Detailed troubleshooting info
- **info**: General operational events
- **warn**: Warning messages
- **error**: Error messages with stack traces

### Grafana Dashboards

Access at: http://localhost:3011

**Dashboards**:
- Service logs (query by service, level, user, community)
- Error rates
- Request latency (planned)
- Queue metrics (planned)

### Monitoring (Planned)

- **Prometheus**: Metrics collection
- **Alerting**: Grafana alerts for errors, high latency
- **Tracing**: OpenTelemetry for distributed tracing

See [operations/logging-and-monitoring.md](../operations/logging-and-monitoring.md) for details.

---

## Design Decisions

### Why Microservices?

**Pros**:
- Independent development and deployment
- Technology flexibility per service
- Scalability (scale what needs scaling)
- Clear boundaries and ownership

**Cons** (accepted trade-offs):
- Complexity in orchestration
- Distributed debugging harder
- Eventual consistency challenges

### Why Row-Level Security?

> This was ADR-003's reasoning. It does not describe the system today: services bypass RLS, so isolation depends on
> each query and route that needs it filtering by community in application code (BUG-116).

**Pros** (as designed):
- Database-level enforcement
- A missing application filter would not leak data
- Audit trail

**Cons** (accepted trade-offs):
- Complex queries harder to debug
- Stats queries may need RLS disabled
- Testing requires proper setup, under a role that RLS applies to

### Why Events over REST?

**Pros**:
- Loose coupling between services
- Asynchronous processing
- Retry on failure
- Multiple subscribers per event
- Foundation for event sourcing

**Cons** (accepted trade-offs):
- Eventual consistency
- Monitoring distributed events
- Event versioning strategy needed

### Why Server-Sent Events (SSE) over WebSocket?

**Pros**:
- Simpler (unidirectional)
- Auto-reconnect built-in
- HTTP/2 multiplexing
- Firewall-friendly

**Cons** (accepted trade-offs):
- No client → server messaging (use REST)
- Browser connection limits (6 per domain)

---

## Scaling Considerations

### Current Limitations (Single-Server)

- PostgreSQL on single instance
- Redis on single instance
- No horizontal scaling of services
- No load balancing

### Future Scaling Strategy

#### Database
- **Read Replicas**: For feed service, read-heavy queries
- **Connection Pooling**: PgBouncer for connection management
- **Partitioning**: Partition large tables by community_id

#### Services
- **Horizontal Scaling**: Run multiple instances behind load balancer
- **Sticky Sessions**: For SSE connections (or use Redis pub/sub)
- **Service Mesh**: Istio/Linkerd for advanced routing

#### Queue
- **Redis Cluster**: For high availability
- **Multiple Workers**: Scale Bull workers independently

#### Caching
- **Application Cache**: Redis for user/community lookups
- **CDN**: CloudFront/Cloudflare for frontend assets

---

## Security

### Current Security Measures

- ✅ JWT authentication on all services
- ✅ Password hashing (bcrypt, 10 rounds)
- ✅ SQL injection prevention (parameterized queries)
- ⚠️ Row-Level Security policies are defined but bypassed; isolation relies on application SQL (BUG-116)
- ✅ Rate limiting (all endpoints)
- ✅ CORS configuration
- ✅ Environment variables for secrets

### Security Gaps (Planned)

- ⚠️ No refresh tokens (JWT expires but no rotation)
- ⚠️ No email verification flow
- ⚠️ No password reset flow
- ⚠️ No 2FA/MFA support
- ⚠️ SSE endpoint has no authentication (userId in URL only)

---

## Performance

### Current Optimizations

- ✅ Database connection pooling (max 20 connections per service)
- ✅ Redis caching for event queue
- ✅ Indexes on all foreign keys and lookup fields

### Performance Considerations

- **Password Hashing**: bcrypt is CPU-intensive (consider worker threads)
- **RLS Overhead**: none today, since services bypass RLS; ADR-003 expected about 5-10ms per query if enforced
- **No Application Caching**: All queries hit database (consider Redis cache)

---

## Related Documentation

- **Requirements**:
  - [FR-001: Authentication](../requirements/functional/FR-001-authentication.md)
  - [FR-002: Communities](../requirements/functional/FR-002-communities.md)
  - [TR-001: Microservices](../requirements/technical/TR-001-microservices.md)
  - [TR-002: Multi-Tenancy](../requirements/technical/TR-002-multi-tenancy.md)
  - [TR-003: Event-Driven Architecture](../requirements/technical/TR-003-events.md)
  - [TR-004: Row-Level Security](../requirements/technical/TR-004-rls.md)
  - [TR-005: Real-Time Features (SSE)](../requirements/technical/TR-005-realtime.md)

- **Guides**:
  - [Multi-Tenant Guide](../MULTI_TENANT_GUIDE.md)
  - [Ephemeral Data Guide](../guides/EPHEMERAL_DATA_GUIDE.md)
  - [Development Workflow](../development/workflow.md)
  - [Creating a Service](../development/creating-a-service.md)

- **Operations**:
  - [Logging & Monitoring](../operations/logging-and-monitoring.md)
  - [Deployment](../operations/ci-cd.md)

---

**Version**: 10.11.0
**Last Updated**: 2026-06-05
**Maintained by**: Karmyq Development Team
