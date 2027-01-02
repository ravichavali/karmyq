# Notification Service Context

> **Quick Start**: `cd services/notification-service && npm run dev`
> **Port**: 3005 | **Health**: http://localhost:3005/health

## Purpose

**Sprint 164 PR A (ADR-115): the only service that sends email, and one gate for every notice, push and email.**
- **Sending.** `src/email/` holds it all. `settings.ts` reads the mail settings (only this file does), `connection.ts` speaks
  SMTP with `nodemailer` and turns failures into our own codes, `lease.ts` decides whether email works, `outbox.ts` claims and
  finishes rows, `messages.ts` writes the four emails, and `sender.ts` runs a pass every five seconds. `notifications.mail_ready()`
  is true only while the lease holds its advisory lock. `notifications.can_mail(kind)` also asks whether `MAIL_DAILY_LIMIT` has room
  behind everything that is sent or waiting, and `notifications.queue_email()` is the only way into the outbox, one caller at a time. `/health` answers `mail`: `off`, `incomplete`, `failing` or `ok`.
  What a refusal is about decides what it ends (`readFailure`, `endsThePromise`): one address, one text, or the service. The
  connection has one conversation at a time, so a lease check never lands in a message.
  Operator's page: `docs/PRODUCTION_DEPLOYMENT.md`, "Email".
- **Switches.** `src/services/preferences.ts` is the one reader. For email, a general switch that is off can't be turned on by a
  setting for one event. For in-app notices a setting for one event replaces the general one. **Nothing reads the push switch**
  (BUG-160). Email is TRUE by default. `POST /notifications/email-off` turns email off with the key from an email, no sign-in.
  An email that is leaving holds the member's switches (`holdSwitches`), so a press of "off" waits for it and none leaves after.
- **Delivery.** SSE, Expo push and email reach a person only through the shared `deliver()`. `src/lib/expoPush.ts` exports one
  function, `sendPush({ recipient, actor, title, body, data, stillTrue })`. Whatever decides under the gate is read `FOR SHARE`: the
  offer or match, the switches, the phone's token. A change to it waits for a message that is leaving, or stops it.
- **Notices.** `createNotification` stores the notice and queues its email in one transaction. A template says whether it
  `names` an actor and what it `quotes`; `assertTraceable` refuses a notice that leaves out the matching id (`actor_id`, and
  the id of what is quoted). `ONCE_PER` has three more types: `match_created`, `match_accepted`, `match_cancelled`.
- **Events.** Jobs hold ids, so every handler looks its words up when it runs. `match_accepted` and `match_cancelled` are
  consumed now (20 routed events). A cancelled notice has the same words whoever caused it. `request_created` leaves directed
  asks out.
- Tests: `tests/regression/sprint-164-*.test.ts`; root `tests/integration/sprint-164-*.integration.test.ts` and
  `tests/regression/sprint-164-*.test.ts`.

**Sprint 163 (BUG-153).** Two routed events more: `split_vote_closed` and `fusion_vote_closed`, sent once when a vote reaches
its closing date without passing. They notify the active members of the community, or of both, in the app only. The two
`*_vote_started` notices now name the closing time in UTC, and all four link to their own proposal
(`?tab=stewardship&section=split|fusion&proposal=<id>`), in the reader's own community for a fusion. A person gets each of these once per proposal and community, however often the
job runs: `createNotification` checks and inserts under one advisory lock for the types in `ONCE_PER` (`match_completed` is
one of them), and one member's failure doesn't keep the notice from the others. Tests:
`tests/regression/sprint-163-vote-notices.test.ts`, `sprint-163-vote-notice-retry.test.ts`.

Sprint 132 PR C (2026-10-04): `directed_request_created` consumes explicit
`{request_id,requester_id,recipient_user_ids,title,inventory_item_id}` from request-service.
At delivery it resolves the current request/content and personal target or active owning-community
admins, ignoring saved recipient IDs and titles. It inserts an in-app notification for each current
recipient, titled “{requester} asked to
borrow your {item}”, linked to `/requests/:id`. No `communities.members` fan-out; push/email
are disabled for this template. Borrow creation never emits `request_created`. Provider-on-duty
request discovery excludes directed asks. Existing notification caller ownership from PR S remains.

**Sprint 150 (ADR-101 amendment).** The dormant `karma_awarded` consumer and route are retired. No service published that event; the notification template and shared notification types remain available, but a template is not a subscription. The milestone-notification code that existed only inside that dormant handler is removed with it. No publisher or replacement milestone feature is added.

**Sprint 134 PR L (ADR-101 amendment).** The legacy `karmyq-events` queue is gone: the subscriber no longer opens it, and
`startConsumerQueue` no longer takes a drain queue. The maintainer's drain check (2026-10-20) found it empty. Routed events
arrive only on `karmyq-events-notification`, and `match_completed` only on `karmyq-completion-notification`. The unused
`export default eventQueue` is removed. Notification is now the only `EVENT_CONSUMERS` entry.

**Sprint 133 PR Q (ADR-101, BUG-060, BUG-066).** Every routed handler (now the 20 events `eventsFor('notification')`
returns after Sprint 164) is registered on **`karmyq-events-notification`**, a queue no other service attaches to, via
`startConsumerQueue`. The service refuses to start if that set differs from the routing table. The same handlers stayed
on `karmyq-events` for one release to drain jobs published before the deploy; Sprint 134 PR L removed them (above). The
`offer_submitted`, `offer_accepted`, `offer_declined` and `provider_went_on_duty` push handlers now read
`job.data.payload` (they read `job.data` and never sent a push) and skip when the recipient is missing.

PR C review correction: directed jobs use **`karmyq-directed-notifications`**, consumed only here.
Recipient inserts use the partial unique index
`uq_directed_notification_recipient` on user_id and data.request_id for this event type, with
`ON CONFLICT DO NOTHING`; redelivery emits no duplicate SSE notification. After all
current recipients are handled (including preferences that disable delivery), the subscriber stamps
`inventory.borrow_notification_outbox.delivered_at`. Request-service retries pending/unconfirmed
delivery and exhausted failed jobs. The live recipient lookup requires status=open and expired=false;
closed or expired asks are acknowledged without a new invitation. Deleted requests/targets/recipients produce no delivery,
including jobs left queued by reset. No community fan-out or public push/email was introduced.
ADR-099 explicitly accepts the narrow cross-service write: request-service owns the outbox rows
and publication state; notification-service updates only delivered_at after processing the job,
including a terminal job with no eligible recipients. It never changes request or intent payloads.

Completion delivery correction (2026-10-05, ADR-099): new `match_completed` jobs arrive on
`karmyq-completion-notification`; the legacy shared-queue copy was removed in Sprint 134 PR L.
Per-recipient completion inserts take a transaction advisory lock keyed by user/match, then
check the stored notification before inserting. A failure sending to the second participant
can retry without duplicating the first participant's stored notification or SSE emission.
The identity check and insert use one database connection; SSE emits only after commit.
Delivery is at least once; a crash after commit but before SSE can omit the live emission,
while the notification remains available in the persisted inbox.

Manages user notifications across the platform with template-based messaging, user preferences, and real-time delivery via Server-Sent Events (SSE). Listens to events from other services and creates appropriate notifications for users.

## Database Schema

### Tables Owned by This Service

```sql
-- notifications.notifications
CREATE TABLE notifications.notifications (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type VARCHAR(50) NOT NULL,               -- 'match_created', 'match_completed', etc.
  title VARCHAR(255) NOT NULL,
  body TEXT NOT NULL,
  data JSONB DEFAULT '{}',                 -- Additional notification data
  read BOOLEAN DEFAULT FALSE,
  action_url VARCHAR(500),                 -- Deep link or URL to open
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  read_at TIMESTAMP
);

-- notifications.preferences (event-specific)
CREATE TABLE notifications.preferences (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  community_id UUID REFERENCES communities.communities(id) ON DELETE CASCADE,
  event_type VARCHAR(50) NOT NULL,        -- Which event this preference applies to
  in_app_enabled BOOLEAN DEFAULT TRUE,
  push_enabled BOOLEAN DEFAULT TRUE,
  email_enabled BOOLEAN DEFAULT TRUE,         -- Sprint 164
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(user_id, event_type, community_id)
);

-- notifications.global_preferences
CREATE TABLE notifications.global_preferences (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  in_app_enabled BOOLEAN DEFAULT TRUE,
  push_enabled BOOLEAN DEFAULT TRUE,
  email_enabled BOOLEAN DEFAULT TRUE,        -- Sprint 164
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  email_off_key UUID NOT NULL UNIQUE DEFAULT gen_random_uuid()  -- the key in an email's off link
);

-- notifications.email_outbox (Sprint 164): what to send, by id. No address, subject line or link is ever stored.
--   kind 'confirm_email' | 'reset_password' | 'offer_received' | 'offer_accepted'; subject_id for the last two
--   state 'queued' | 'sending' | 'sent' | 'failed' | 'dropped'; last_error is a code of our own
--   auth-service queues the account kinds, this service the other two, all through notifications.queue_email(); only this
--   service updates rows
-- notifications.mail_state (Sprint 164): one row, written by the sender, with its day's limit. Read it through
--   notifications.can_mail(kind).

-- Indexes
CREATE INDEX idx_notifications_user_id ON notifications.notifications(user_id);
CREATE INDEX idx_notifications_read ON notifications.notifications(read);
CREATE INDEX idx_notifications_created_at ON notifications.notifications(created_at DESC);
```

### Tables Read by This Service
- `auth.users` - User names for notification messages
- `auth.device_push_tokens` - Expo push tokens, read by `src/lib/expoPush.ts` (auth-service writes them)
- `requests.help_requests` - Request details for notifications
- `communities.communities` - Community names for notifications

## Notification Types

The service uses template-based notifications for consistency:

| Type | Description | Recipients |
|------|-------------|-----------|
| `match_created` | Someone offered to help with your request | Requester |
| `match_accepted` | An offer was accepted, or a suggested helper agreed | Whoever did not press accept |
| `match_cancelled` | An exchange in progress was cancelled | The other person, or both when neither did it |
| `match_completed` | Help exchange was completed | Both requester and helper |
| `karma_awarded` | Template retained without an event subscription; no service publishes this event | User who earned karma |
| `new_request` | New help request in your community | Community members |
| `request_cancelled` | A request you matched with was cancelled | Matched helper |
| `community_activity` | Activity in your community | Community members |
| `norm_proposed` | New norm proposed in your community | Community members |
| `norm_established` | Norm was approved by majority | Community members |
| `join_request` | Someone wants to join your community | Community admins |
| `member_joined` | New member joined the community | Community admins |
| `badge_earned` | You earned a new badge | User who earned badge |
| `welcome` | Welcome to KarmyQ | New users |
| `preferred_provider_selected` | A requestor pre-selected you as their provider | Selected provider |
| `provider_request_matched` | New request matching your service type was posted | Matching providers |
| `provider_review_received` | A client left a review on your provider profile | Provider |
| `match_reminder` | Upcoming commitment departure reminder | Responder |

**Templates:** `src/templates/notificationTemplates.ts`

## API Endpoints

### GET /notifications/stream
Authenticated Server-Sent Events (SSE) endpoint for real-time notifications.

**Usage:**
```javascript
const token = localStorage.getItem('token');
const eventSource = new EventSource(
  `http://localhost:3005/notifications/stream?access_token=${encodeURIComponent(token)}`
);

eventSource.onmessage = (event) => {
  const notification = JSON.parse(event.data);
  console.log('New notification:', notification);
};
```

**Response (SSE stream):**
```
data: {"type":"connected"}

data: {"id":"uuid","type":"match_created","title":"Someone wants to help!","body":"Bob Johnson offered to help with your request","read":false,"created_at":"2025-01-10T12:00:00Z"}
```

**Implementation:** `src/routes/notifications.ts:16`

**Features:**
- Keep-alive heartbeat every 30 seconds
- Automatic cleanup on client disconnect
- User identity is derived from JWT (not URL path)
- Real-time push as soon as notification is created

**Security — JWT-in-URL log scrub (ADR-064, Sprint 83):** Browser `EventSource`
cannot set headers, so the JWT rides in the URL as `access_token`. To keep it out
of nginx access logs, the `/api/notifications` location logs through a custom
`log_format` whose request line is rewritten by an http-scope `map` that masks the
`access_token` value to `***` ([nginx.conf](../../infrastructure/nginx/nginx.conf)).
Takes effect on deploy (`deploy.sh` reloads nginx).

**Token TTL decision (ADR-064):** access tokens are retained at **1 hour** with
rotation — the balance of long-lived stream UX vs. blast radius. Not shortened:
a shorter TTL degrades SSE streams without a refresh-on-SSE story (out of scope).
The Sprint-81 SSE auth contract is locked in `tests/regression/sprint-81-sse-auth.test.ts`
(promoted from `tdd/` in Sprint 83; the regression tier is now wired into
`jest.config.js` `testMatch`).

### GET /notifications/stream/:userId (legacy compatibility)
Compatibility route for older clients. Requires JWT auth and rejects streams where
`:userId` does not match `token.userId`.

> **Caller scoping (BUG-055, Sprint 132 PR S).** Every user route below acts on the JWT caller only.
> A `:userId` that isn't `token.userId` gets **403** `{ success:false, message:'Forbidden: user does not match token user', error:'FORBIDDEN' }`,
> and the helper is never called. `PUT /:notificationId/read` and `DELETE /:notificationId` take the owner
> from the JWT; a body `user_id` is **ignored** (no longer required), and a notification that isn't the
> caller's gets 404. RLS on `notifications.notifications` does not enforce this, because services connect as the
> table owner. Locked by `tests/regression/sprint-132-notification-caller-scope.test.ts` and
> `tests/integration/sprint-132-security-authz.integration.test.ts` (root).

### GET /notifications/:userId
Get the caller's notifications (paginated). `:userId` must equal the JWT caller (403 otherwise).

**Query Parameters:**
- `limit` - Max results (default: 50)
- `offset` - Pagination offset (default: 0)

**Response:**
```json
{
  "success": true,
  "data": {
    "notifications": [
      {
        "id": "uuid",
        "user_id": "uuid",
        "type": "match_created",
        "title": "Someone wants to help!",
        "body": "Bob Johnson offered to help with your request",
        "data": {
          "match_id": "uuid",
          "request_id": "uuid",
          "request_title": "Need help moving",
          "responder_name": "Bob Johnson"
        },
        "read": false,
        "action_url": "/requests/uuid",
        "created_at": "2025-01-10T12:00:00Z"
      }
    ],
    "unread_count": 5,
    "total": 1
  }
}
```

**Implementation:** `src/routes/notifications.ts:53`

### GET /notifications/:userId/unread-count
Get count of unread notifications.

**Response:**
```json
{
  "success": true,
  "data": {
    "count": 5
  }
}
```

**Implementation:** `src/routes/notifications.ts:85`

### PUT /notifications/:notificationId/read
Mark one of the caller's notifications as read. The owner comes from the JWT. A body `user_id` is
accepted from older clients but ignored (BUG-055). Not the caller's → 404.

**Response:**
```json
{
  "success": true,
  "data": {
    "id": "uuid",
    "read": true,
    "read_at": "2025-01-10T13:00:00Z"
  },
  "message": "Notification marked as read"
}
```

**Implementation:** `src/routes/notifications.ts:104`

### PUT /notifications/:userId/read-all
Mark all notifications as read for a user.

**Response:**
```json
{
  "success": true,
  "data": {
    "count": 5
  },
  "message": "5 notifications marked as read"
}
```

**Implementation:** `src/routes/notifications.ts:140`

### DELETE /notifications/:notificationId
Delete a notification.

**Request:**
```json
{
  "user_id": "uuid"
}
```

**Response:**
```json
{
  "success": true,
  "message": "Notification deleted"
}
```

**Implementation:** `src/routes/notifications.ts:161`

### GET /notifications/:userId/preferences
Get user's notification preferences.

**Response:**
```json
{
  "success": true,
  "data": {
    "global": {
      "in_app_enabled": true,
      "push_enabled": true,
      "email_enabled": true
    },
    "event_specific": [
      {
        "event_type": "match_created",
        "in_app_enabled": true,
        "push_enabled": true,
        "email_enabled": true
      }
    ]
  }
}
```

**Implementation:** `src/routes/notifications.ts:196`

### PUT /notifications/:userId/preferences
Update user's global notification preferences.

**Request:**
```json
{
  "in_app_enabled": true,
  "push_enabled": false,
  "email_enabled": true
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "in_app_enabled": true,
    "push_enabled": false,
    "email_enabled": true
  },
  "message": "Preferences updated successfully"
}
```

### POST /notifications/push/send (internal)
Send Expo push notifications to a list of users. Internal use only, authenticated by the
`x-internal-secret` header — **not** by JWT, because the router is mounted ahead of
`authMiddleware` in `src/index.ts`.

⚠️ **This path IS reachable from the internet.** nginx proxies `^/api/notifications(/.*)?$` to this
service (`infrastructure/nginx/nginx.conf`), so the internal-secret header is the only credential
standing in front of it. The guard therefore **fails closed**: when `INTERNAL_SECRET` is unset the
route answers `503 SERVICE_UNAVAILABLE` rather than admitting the caller (BUG-051 — the previous
guard skipped the comparison entirely when the secret was unconfigured, and no Compose file set it
for this service). A wrong secret gets `403 FORBIDDEN`; secrets are compared as SHA-256 digests via
`timingSafeEqual` and neither is ever logged.

No in-repo caller uses this HTTP route today. Event handlers call `sendPush()` in process
(`src/events/subscriber.ts` imports it directly), so failing closed breaks no existing flow.

**Request:**
```json
{
  "user_ids": ["uuid1", "uuid2"],
  "title": "New offer on your request",
  "body": "A provider has submitted an offer."
}
```

**Response:**
```json
{
  "success": true,
  "data": {}
}
```

**Notes:**
- Looks up Expo push tokens from `auth.device_push_tokens`
- Uses `expo-server-sdk` to deliver push messages
- Silently skips users with no registered push token
- Delivery counts are not reported; the response `data` is an empty object
- `400 MISSING_FIELDS` when `user_ids`, `title` or `body` is absent or empty

**Implementation:** `src/routes/push.ts` (route + guard), `src/lib/expoPush.ts` (delivery),
`src/middleware/internalAuth.ts` (fail-closed guard)

### GET /health
Service health check.

**Response:**
```json
{
  "status": "ok",
  "service": "notification-service"
}
```

## Event-Driven Architecture

The notification service listens to events from other services and creates appropriate notifications.

### Events Consumed

**preferred_provider_selected** - Requestor pre-selected a provider
- Triggered when a requestor files a typed request with a `preferred_provider_id`
- Creates an in-app notification for the provider with deep-link to `/requests/:id`
- Lets the provider know a requestor has specifically chosen them before reaching out

**match_created** - Someone offered to help
- Notifies requester
- Includes helper name and request details

**match_completed** - Help exchange completed
- Notifies both requester and helper
- Copy (Sprint 134 PR B): title "Exchange completed", body `Your exchange for "<title>" is complete. Rate it
  and vouch for skills you saw.`, CTA "Rate & vouch" (also `NotificationItem.tsx`), linking to `/requests/:id`,
  whose completed-exchange panel offers the private rating and the vouch. Already-stored notifications keep
  their old text. No transport, channel or priority change.

**request_created** - New request in community
- Notifies all active community members (except requester) via `new_request`
- Additively routes `provider_request_matched` to providers whose `service_type` matches the request's `service_type` field (Sprint 37)
- Provider routing uses direct DB query (`requests.provider_profiles` JOIN `communities.members`) — no HTTP call
- `is_available` is NOT a filter: it controls browse visibility, not notification routing

**provider_review_received** - New review left on a provider profile (Sprint 37)
- Published by reputation-service after a review is saved and trust score recalculated
- Creates an in-app notification for the provider with deep-link to `/providers/:id`

**norm_proposed** - New norm proposed
- Notifies community members

**Event Handler:** `src/events/subscriber.ts:12-100`

**Example Event Processing:**
```typescript
eventQueue.process('match_created', async (job) => {
  const { payload } = job.data;
  const { match_id, request_id, requester_id, responder_id } = payload;

  // Get request details
  const request = await query('SELECT title FROM requests.help_requests WHERE id = $1', [request_id]);

  // Create notification for requester
  await createNotification({
    user_id: requester_id,
    type: 'match_created',
    data: {
      match_id,
      request_id,
      request_title: request.title,
      responder_name: responder.name,
    },
  });
});
```

## Notification Templates

Templates ensure consistent messaging across the platform:

```typescript
// src/templates/notificationTemplates.ts
export function generateNotification(type: NotificationType, data: any) {
  switch (type) {
    case 'match_created':
      return {
        type: 'match_created',
        title: 'Someone wants to help!',
        body: `${data.responder_name} offered to help with "${data.request_title}"`,
        data,
        action_url: `/requests/${data.request_id}`,
      };

    case 'match_completed':
      return {
        type: 'match_completed',
        title: 'Exchange completed',
        body: `Your exchange for "${data.request_title}" is complete. Rate it and vouch for skills you saw.`,
        data,
        action_url: `/requests/${data.request_id}`,
      };

    // ... other templates
  }
}
```

## Dependencies

### Calls (Outbound)
- Auth Service (via database) - Get user names
- Request Service (via database) - Get request details
- Community Service (via database) - Get community details

### Called By (Inbound)
- Frontend (to fetch notifications, update preferences)
- Mobile App (SSE for real-time notifications)

### Events Published
- None (notification service only consumes events)

### Events Consumed
- `match_created` - Create notification for requester
- `match_completed` - Create notifications for both parties
- `norm_proposed` - Notify community members (future)
- `norm_established` - Notify community members (future)
- `preferred_provider_selected` - Notify provider of pre-selection (Sprint 29)
- `request_created` - Notify community members + matching providers (Sprint 37: now includes `provider_request_matched` routing)
- `provider_review_received` - Notify provider of new review (Sprint 37)
- `match_reminder` - Notify responder of upcoming departure time (cleanup-service cron)
- `provider_went_on_duty` - Notify matching community members that a provider is now available (Sprint 41)
- `offer_submitted` - Notify the requester that a provider has submitted an offer (Sprint 41; triggers Expo push via `auth.device_push_tokens`)
- `offer_accepted` - Notify the provider that their offer was accepted (Sprint 41)
- `offer_declined` - Notify the provider that their offer was declined (Sprint 41)

### External Dependencies
- PostgreSQL (notifications schema)
- Redis (event subscription via Bull queue)

## Environment Variables

```bash
# Server
PORT=3005
NODE_ENV=development

# Database
DATABASE_URL=postgresql://user:password@localhost:5432/karmyq_db

# Redis
REDIS_URL=redis://localhost:6379

# Internal service auth (BUG-051). Required: POST /notifications/push/send answers 503 without it.
# Wired in docker-compose.yml and docker-compose.prod.yml; the demo host sets it in .env.demo.
INTERNAL_SECRET=dev_internal_secret_change_in_production

# Email (Sprint 164). Off by default; what each one means: docs/PRODUCTION_DEPLOYMENT.md, "Email"
MAIL_ENABLED=false
SMTP_HOST=
SMTP_PORT=
SMTP_USER=
SMTP_PASSWORD=
MAIL_FROM=
MAIL_DAILY_LIMIT=200
FRONTEND_URL=http://localhost:3000   # the start of every link in an email

# Logging
LOG_LEVEL=info                   # debug, info, warn, error
```

## Key Files

### Entry Point
- `src/index.ts` - Express app initialization, event subscriber setup, SSE support

### Routes
- `src/routes/notifications.ts` - Notification CRUD, preferences, SSE endpoint
- `src/routes/emailOff.ts` - `POST /notifications/email-off?key=`: the off link of an email, no sign-in

### Services
- `src/services/notificationService.ts` - Notification creation, and the email that goes with it
- `src/services/preferences.ts` - The one reader of the switches
- `src/email/` - Everything about email (Sprint 164)
- `src/templates/notificationTemplates.ts` - Notification templates

### Events
- `src/events/subscriber.ts` - Listens to match_created, match_completed events

### Database
- `src/database/db.ts` - PostgreSQL connection pool

## Common Development Tasks

### Add New Notification Type

1. **Add to notification templates:**
```typescript
// src/templates/notificationTemplates.ts
export type NotificationType =
  | 'match_created'
  | 'match_completed'
  | 'new_notification_type'; // Add here

export function generateNotification(type: NotificationType, data: any) {
  switch (type) {
    // ... existing cases

    case 'new_notification_type':
      return {
        type: 'new_notification_type',
        title: 'Notification Title',
        body: `Notification body with ${data.field}`,
        data,
        action_url: `/path/${data.id}`,
      };
  }
}
```

2. **Add event subscriber (if event-driven):**
```typescript
// src/events/subscriber.ts
eventQueue.process('new_event_name', async (job) => {
  const { payload } = job.data;

  await createNotification({
    user_id: payload.user_id,
    type: 'new_notification_type',
    data: payload,
  });
});
```

### Push Notifications (Mobile) — already implemented

Push delivery exists; extend it rather than following an older recipe.

- **Token registration** is in auth-service: `POST /auth/push-tokens` and `DELETE /auth/push-tokens`
  (`services/auth-service/src/routes/pushTokens.ts`) write `auth.device_push_tokens`.
- **Delivery** is `sendPush()` in `src/lib/expoPush.ts`, for one recipient at a time and through the shared delivery gate:
  under the gate's locks it reads that person's tokens (not their push switch, BUG-160), drops any that `Expo.isExpoPushToken` rejects, sends in
  chunks of at most 100, and logs error tickets. `actor` is the person named, or `null` when nobody is.
- **Callers** are the `provider_went_on_duty`, `offer_submitted`, `offer_accepted` and `offer_declined`
  handlers in `src/events/subscriber.ts`, plus the internal `POST /notifications/push/send` route.
- The SDK is pure ESM and reaches this CommonJS build through `require()` — see *Sprint 131 D4* below.

### Add a kind of email

Sending exists (see *Sprint 164* at the top); a new kind takes five places, and none of them sends by itself.

1. A migration that widens `email_outbox_kind_check`. The list of kinds is closed on purpose: each one is the maintainer's decision.
2. `EmailKind` and the words in `src/email/messages.ts`. `loadMessage` reads, under the gate's locks, what the message needs,
   and throws `Dropped` when it no longer holds.
3. `personNamed` in the same file, when the email names someone.
4. How long it is worth sending: `WORTH_SENDING` in `src/email/outbox.ts`.
5. The writer: pass `email` to `createNotification`, so the notice and the email are stored together. Account emails are queued
   by auth-service.

### Add Event-Specific Preferences

```typescript
// src/routes/notifications.ts
router.put('/:userId/preferences/:eventType', async (req, res) => {
  const { userId, eventType } = req.params;
  const { in_app_enabled, push_enabled, email_enabled, community_id } = req.body;

  await query(
    `INSERT INTO notifications.preferences
     (user_id, event_type, community_id, in_app_enabled, push_enabled, email_enabled)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (user_id, event_type, community_id)
     DO UPDATE SET
       in_app_enabled = $4,
       push_enabled = $5,
       email_enabled = $6,
       updated_at = CURRENT_TIMESTAMP`,
    [userId, eventType, community_id || null, in_app_enabled, push_enabled, email_enabled]
  );

  res.json({ success: true, message: 'Preferences updated' });
});
```

## Security Considerations

### User-Only Access
- Notifications can only be read by their owner
- user_id verified on all read/update/delete operations

```typescript
// src/routes/notifications.ts
const notification = await markAsRead(notificationId, user_id);

// Implementation checks user_id matches
UPDATE notifications.notifications
SET read = TRUE
WHERE id = $1 AND user_id = $2  -- Ensures ownership
```

### SSE Connection Security
- SSE endpoint requires JWT authentication
- Supports browser `EventSource` by accepting `access_token` query param
- Stream user identity is derived from JWT
- Automatic cleanup on disconnect
- Legacy `/:userId` route enforces path-user and token-user equality

```typescript
// src/routes/notifications.ts
const tokenUserId = req.user?.userId;
if (requestedUserId && requestedUserId !== tokenUserId) {
  return res.status(403).json({ success: false, error: 'FORBIDDEN' });
}
const notificationHandler = (data: any) => {
  if (data.user_id === tokenUserId) {
    res.write(`data: ${JSON.stringify(data.notification)}\n\n`);
  }
};
```

### Preference Enforcement
- Notifications only sent if user preferences allow
- Falls back to global preferences if no event-specific preference
- Cannot be bypassed

### Input Validation
- Validate notification types against defined NotificationType
- Sanitize user-provided data in notifications
- Validate user_id exists before creating notification

## Debugging Common Issues

### SSE connection not working
1. Check browser console for connection errors
2. Verify port 3005 is accessible
3. Check CORS headers are set correctly
4. Test with curl:
   `curl -N "http://localhost:3005/notifications/stream?access_token=<jwt>"`
5. Check service logs for "SSE connection established"

### Notifications not appearing
1. Check event was published: Look at request-service logs
2. Check event subscriber is running: Look for "Event subscriber initialized"
3. Check notifications table: `SELECT * FROM notifications.notifications WHERE user_id = '...' ORDER BY created_at DESC LIMIT 5`
4. Check user preferences: May be disabled
5. Verify notification template exists for event type

### Real-time notifications delayed
1. Check Redis connection
2. Verify the consumer queue is draining (ADR-101): `redis-cli LLEN bull:karmyq-events-notification:wait` (and `ZCARD bull:karmyq-events-notification:failed`)
3. Check for errors in event subscriber logs
4. Test SSE connection is active
5. Check network connectivity (SSE can be blocked by proxies)

### Unread count incorrect
1. Query database directly: `SELECT COUNT(*) FROM notifications.notifications WHERE user_id = '...' AND read = FALSE`
2. Check if mark-as-read is working correctly
3. Verify read_at timestamp is being set
4. Check for concurrent updates

### Preferences not saving
1. Check user_id exists in auth.users
2. Verify unique constraint on (user_id, event_type, community_id)
3. Check ON CONFLICT clause is working
4. Look for database errors in logs

## Testing

### Manual Testing with curl

**Get Notifications:**
```bash
curl "http://localhost:3005/notifications/user-uuid?limit=10"
```

**SSE Stream:**
```bash
curl -N "http://localhost:3005/notifications/stream/user-uuid"
curl -N "http://localhost:3005/notifications/stream?access_token=<jwt>"
```

**Mark as Read:**
```bash
curl -X PUT http://localhost:3005/notifications/notification-uuid/read \
  -H "Content-Type: application/json" \
  -d '{"user_id":"user-uuid"}'
```

**Update Preferences:**
```bash
curl -X PUT http://localhost:3005/notifications/user-uuid/preferences \
  -H "Content-Type: application/json" \
  -d '{
    "in_app_enabled": true,
    "push_enabled": false,
    "email_enabled": true
  }'
```

**Trigger Notification (via event):**
```bash
# Bull jobs are hashes, not raw list entries: publish through the routed publisher (ADR-101)
node -e "const {createPublisher}=require('@karmyq/shared');const p=createPublisher('manual');p.initEventPublisher().then(()=>p.publishEvent('match_created',{match_id:'uuid',request_id:'uuid',requester_id:'uuid',responder_id:'uuid'})).then(()=>process.exit(0))"
```

### Unit Tests

Run tests:
```bash
npm test
```

Test structure:
```
src/
├── __tests__/
│   ├── notifications.test.ts  # Notification CRUD tests
│   ├── preferences.test.ts    # Preference management tests
│   ├── sse.test.ts           # SSE connection tests
│   └── events.test.ts        # Event subscription tests
```

## Performance Considerations

- SSE connections kept alive with 30-second heartbeats
- Notifications paginated (default 50 limit)
- Indexes on user_id, read status, created_at for fast queries
- EventEmitter used for in-memory SSE distribution (no database polling)
- Connection pooling for PostgreSQL (max 20 connections)
- Event queue processes one event at a time per type

## Future Enhancements (TODO)

- [ ] Push notifications for mobile (Expo/FCM integration)
- [ ] Email notifications (transactional emails)
- [ ] Daily digest emails (batched notifications)
- [ ] Notification batching (group similar notifications)
- [ ] Rich media notifications (images, actions)
- [ ] Notification sound customization
- [ ] Per-community notification preferences
- [ ] Notification scheduling (send later)
- [ ] Read receipts for critical notifications
- [ ] Federation support (cross-instance notifications)

## Related Documentation

- Main architecture: `/docs/ARCHITECTURE.md`
- Database schema: `/infrastructure/postgres/init.sql` (lines 209-272)
- SSE implementation: `src/routes/notifications.ts:16-50`
- Templates: `src/templates/notificationTemplates.ts`

---

## Sprint 122 — Express 5 (2026-07-29)

`@types/express` **4.17.21 → 5.0.6**. Express 5's `path-to-regexp` 8 widened route params to
`string | string[]` (a repeatable `:ids+` or wildcard `*splat` segment captures an array), which
surfaced as `TS2345` at every `req.params` read. Karmyq declares no such segment, so params are
narrowed back to `string` via **`RouteParams`** (exported from `@karmyq/shared/middleware/auth`)
rather than widened with `as any`. The invariant is enforced by
`tests/regression/sprint-122-express5-route-params.test.ts`, which fails if any route literal
introduces wildcard or repeatable syntax.

Changed: `src/routes/notifications.ts` — 7 handlers annotated `Request<RouteParams>`, importing the
shared alias.

**Also fixed here: `@karmyq/shared` was imported but never declared.** `src/index.ts` and
`src/middleware/sseAuth.ts` import the logger, middleware, `JWTPayload` and response helpers from
it, yet the manifest listed neither — a live "declare what you import" violation (CLAUDE.md), and
the reason Turbo had no build-order edge from `@karmyq/shared` to this service. Now declared as
`"*"`, matching every other consuming service.

Express **4.18.2 → 5.2.1**, supplied by the root `package.json` **production** dependency
(the Dockerfiles copy the root manifest and `npm install --omit=dev`). **No endpoint, payload,
status code or event contract changed** — `feedback:check` flags this service's `src/routes/`
diff as a "route change", but the diff is type annotations only, so the API Endpoints section
above is still accurate.

Express 5 semantics now in force: async handler rejections auto-forward to the error middleware,
`res.status()` throws `RangeError` on an out-of-range code, and `req.query` is a getter rather
than a writable own property.

**⚠️ `req.body` default restored (the bug this PR actually shipped to CI).** body-parser 1
initialised `req.body` to `{}` on every request; body-parser 2 leaves it **undefined** unless a
body was parsed, so `const { x } = req.body` throws a `TypeError` on a bodyless request and the
route's catch turns it into a **500**. `app.use(normalizeRequestBody)` is now mounted immediately
after `express.json()` in `src/index.ts` to restore the Express 4 behaviour. It fills in only a
*missing* body, so a parsed array or explicit `null` is untouched.

## Sprint 131 PR B2 — declared imports (2026-09-17)

Now declares `bull`, `cors`, `dotenv`, `express`, `pg` in `dependencies`, and `jsonwebtoken` in `devDependencies` at root's exact
ranges (BUG-046). They were imported but undeclared, resolving only through root hoisting. Resolved versions are
unchanged. `tests/regression/sprint-131-workspace-declarations.test.ts` fails on any undeclared import, and fails
when root's hoisted version stops satisfying a range declared here — so a root-only major bump (e.g. D1 dotenv 17)
must bump this manifest in the same PR. Range satisfaction alone could not enforce that: npm answers a stranded
range by nesting a satisfying older copy under the workspace, which keeps a plain satisfaction check green.

No endpoint, payload, event or schema change.

## Sprint 131 D1 — dotenv 17 (2026-09-19)

`dotenv` **16.6.1 → 17.4.2** (root plus all 9 npm workspaces that declare it; the ranges moved together in
one PR, which the declarations gate requires. The two non-workspace test manifests, `tests/e2e/package.json` and
`tests/load/package.json`, deliberately stay on `^16.3.1` with their own nested installs — dotenv 16 accepts
`quiet` too, so their call sites are fixed either way). `src/index.ts` now calls **`dotenv.config({ quiet: true })`**.

`quiet` is not cosmetic here. dotenv 16 defaulted it to `true`; 17 defaults it to falsy, so a bare
`config()` prints `◇ injected env (N) from .env // tip: …` on every call — and the tip is drawn at random
from an 8-entry list that includes third-party promo URLs. Without the flag this service would log a
non-deterministic marketing line on every container start.
`tests/regression/sprint-131-dotenv-quiet.test.ts` discovers the call sites from tracked source and fails
on any `config()` that omits `quiet`.

No endpoint, payload, event or schema change. `parse()` output is byte-identical between 16 and 17, and
nothing here reads `config()`’s return value.

## Sprint 131 BUG-051 — the internal push route now fails closed (2026-09-22)

`POST /notifications/push/send` was **unauthenticated in every deployed environment**. Four
independent facts combined into one hole:

1. The guard in `src/routes/push.ts` read `if (secret && supplied !== secret)`. With
   `INTERNAL_SECRET` unset the condition is falsy, so every request passed through — it **failed
   open** rather than refusing.
2. `INTERNAL_SECRET` was wired to request-service and social-graph-service only. **This service
   received it in neither Compose file**, so the guard was never armed anywhere.
3. The push router is mounted at `src/index.ts` *before* the `authMiddleware`-protected
   `/notifications` router. Express matches in order, so the path never reaches JWT auth.
4. nginx proxies `^/api/notifications(/.*)?$` publicly.

Net effect: `POST https://karmyq.com/api/notifications/push/send` would send an arbitrary push
notification to arbitrary users with no credential at all — a phishing surface arriving on users'
devices under the platform's own name.

**The fix is two halves that only work together.** `src/middleware/internalAuth.ts` (new) mirrors
social-graph-service's guard: 503 when unconfigured, `timingSafeEqual` over SHA-256 digests, and
neither secret logged. `INTERNAL_SECRET` is now wired to this service in **both**
`docker-compose.yml` and `docker-compose.prod.yml`. Failing closed without the secret would have
turned the route into a permanent 503; wiring the secret without failing closed would have changed
nothing.

⚠️ **The guard is attached to the ROUTE, never with `router.use`.** This router is mounted at
`/notifications`, not `/notifications/push`, so a router-level guard gates every sibling route
under the prefix — the authenticated list, unread-count and preferences routes that fall through
to the next mount. That was inert only while `INTERNAL_SECRET` was unset; arming the secret turns
it into **403 for every notifications read on the platform** (measured: 403 configured, 503 unset,
before correction; 401 from `authMiddleware` after). If you ever add a second internal route here,
give each one its own `internalAuth` argument, or mount a separate router at `/notifications/push`. The demo host's `~/karmyq/.env.demo` was confirmed (read-only, 2026-09-22) to define
`INTERNAL_SECRET` exactly once and non-empty, so the deployed route authenticates rather than 503s.

`tests/regression/sprint-131-push-internal-auth.test.ts` drives the **real** Express app with the
**real** guard — only the push transport, database and Bull subscriber are mocked — and every
rejection asserts the transport was never invoked, because a status code alone cannot prove the
guard ran *before* the handler. The suite was shown to discriminate: the legacy predicate admits an
anonymous caller with 200 and reaches the handler, where the fixed guard answers 503 and does not.

No caller was broken: nothing in the repo invokes this HTTP route. `src/events/subscriber.ts`
imports `sendPush()` and calls it in process, which is what the old "called by event
handlers" note in this file actually described.

Not changed: `docker-compose.qa.yml`, `.staging.yml` and `.test.yml` still omit `INTERNAL_SECRET`
for this service. They are referenced only by archived scripts, not by the live deploy path, and
qa already omits social-graph-service's too.

No payload, event or schema change. The response shape of the route is unchanged — this file
previously documented a `{ sent, failed }` body that the code has never returned, and an
implementation path (`src/services/pushNotificationService.ts`) that does not exist; both are
corrected above.

## Sprint 131 D4 — expo-server-sdk 7 (2026-09-23)

`expo-server-sdk` **6.1.0 → 7.2.0** (#230). This service is its only declarer and `src/lib/expoPush.ts` its
only importer. The whole v7 code change, read from the two published packages rather than the changelog: the
SDK reads its own version through a JSON import (`with { type: 'json' }`) instead of `createRequire`; its
engines floor is Node `>=22.12.0` (was `>=20`; we run 24); and its types gain optional message fields.
Everything this service calls — the named `Expo` export, a no-argument constructor, `Expo.isExpoPushToken`,
`chunkPushNotifications`, `sendPushNotificationsAsync` — is unchanged.

**How the SDK actually loads.** `expoPush.ts` says `await import('expo-server-sdk')`, but this service compiles
with `"module": "commonjs"`, so tsc emits `require('expo-server-sdk')`. A pure-ESM package loads that way only
because Node can `require()` an ES module. The code now reads the SDK's named `Expo` export rather than
`default`: `.default` is the class only while Node marks a required ES module `__esModule`, and the named export
does not depend on that. Both are the same class today, so behavior is unchanged. The comment that described a
dynamic `import()` was wrong and is corrected.

`tests/regression/sprint-131-expo-push-real-sdk.test.ts` is the first test to exercise the SDK at all — the
BUG-051 suite mocks `sendPush` out. Jest's module loader is not the one production uses, so each case runs
in a plain `node` child (`tests/helpers/expo-push-child.cjs`). The child loads `expoPush.ts` through ts-node with
this service's tsconfig (the same emit as `npm run build`), resolves modules from the file's real location and
substitutes only the database; the real
SDK talks to a local stub of Expo's push API through `EXPO_BASE_URL`, and the child can dial nothing but
loopback (one case proves it). Only data crosses to the child, never code. Cases: invalid tokens filtered;
every error ticket logged with message and details, with later chunks still sent; chunks of at most 100;
nothing sent when no token is valid; an
Expo API error rejects, so the calling event handler logs it; and the SDK is reached through `require()`. The
same file passes on 6.1.0 and on 7.2.0.

The SDK loads lazily, on the first push, so a deploy's health checks never exercise it. This test covers the
source and the lockfile's install on CI's Node 24; the image builds its own tree (`npm install --omit=dev` on
`node:24-alpine`), so only loading the SDK inside the running container checks the deployed copy. Loading it at
boot instead would put it under the deploy's health checks — see `docs/IDEAS.md` [2026-09-23].

No endpoint, payload, event or schema change. Not covered: the SDK's own retry of a 429 with backoff.

## Recent Fixes

- **2026-11-09 (Sprint 139, BUG-082)**: `src/database/db.ts` logs a successful query with the shared
  `createLogger('notification-service')` at **debug** (`Executed query`, `{ text, duration, rows }`, never params)
  instead of an unconditional `console.log`. Silent at the default `info`; `LOG_LEVEL=debug` opts in. The idle-client
  error handler and `getClient()` are unchanged. Policy: ADR-015 (amended). Test:
  `tests/regression/sprint-139-query-logging.test.ts`.
- **2026-10-05 (Sprint 132 PR C review)**: delayed private-ask jobs recheck that the ask is open
  and unexpired before selecting recipients. Cancelled/completed/expired asks are acknowledged
  without sending a stale borrow invitation; real delayed-job integration covers all three cases.

- **2026-09-30 (Sprint 132 PR S, BUG-055 — HIGH)**: every user route trusted a client-supplied user id: the URL `:userId` for list, unread-count, read-all and preferences, and a body `user_id` for mark-read and delete. Any logged-in user could read or change another user's notifications. All of them now act on the JWT caller only (see *Caller scoping* above). The frontend already sent only the caller's own id, so no client change was needed.
