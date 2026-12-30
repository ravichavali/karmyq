# ADR-009: Ephemeral Data Design
**Nav group**: infrastructure
**Nav order**: 170

**Date**: 2025-12-29
**Status**: Implemented (partial: expiry and deletion since `62424be7`, v5.1.0; match and session limits not built; amended by ADR-069)
**Amended**: 2026-12-11 (Sprint 152): status reconciled with the code; evidence in the status line and in `docs/superpowers/research/2026-12-11-adr-accuracy-audit.md`
**Deciders**: Development Team
**Related**: docs/MULTI_TENANT_GUIDE.md, services/cleanup-service

## In plain words

The record decided that Karmyq would delete old data on a schedule. The cleanup service, the program that removes old data, would run at 2 every morning and delete data past its time limit. Each community could set its own limits.

The record's default limits:
- 60 days for help requests and offers of help.
- 90 days for completed matches (a helper paired with a request) and chat messages.
- 30 days for notifications and user sessions (records of sign-ins).

A request would be marked expired 60 days after it was posted, a step that can be undone. At 90 days it would be deleted for good.

Why it matters: the record says this keeps storage from growing without end, protects privacy and keeps the database fast.

What it means for you: as a member, your old requests, offers and messages would be deleted automatically. The record says a community must export anything it wants to keep before deletion.

Does it still hold? Partly. The record is marked Implemented in part: data expires and is deleted on a schedule, but the limits on matches and sessions were never built, and since Sprint 162 the Settings page no longer shows fields for them. Parts of this record no longer match the code; they are listed for review in [IDEAS.md](../IDEAS.md). One later record changed part of it:
- [ADR-069](ADR-069-data-retention-and-forgetting.md), Implemented, says that before it, the words of past requests and their messages were kept forever. By default, it erases the words of a completed request and its messages 180 days after completion. A community can set its own limit. A request that expired and was never matched is deleted after 30 days. The match and karma, points for giving and getting help, stay. It says nothing about offers, notifications or sessions.

## For builders

> Trimmed in Sprint 149 for readability. Full earlier text: [ADR-009 at f32086f3](https://github.com/ravichavali/karmyq/blob/f32086f356330aef0b47aa94174efcb13e92f227/docs/adr/ADR-009-ephemeral-data.md)

### Context

Mutual aid data has a natural lifecycle. Old requests, expired offers, and ancient messages lose relevance over time. We needed to decide how to handle data retention.

### Decision

**Data fades like memory** - Configurable TTL with automatic cleanup.

#### Implementation

**Cleanup Service (Port 3008):**
- Runs daily at 2 AM
- Deletes data past TTL
- Configurable per-community

**Default TTLs:**
```javascript
{
  request_ttl_days: 60,        // Help requests
  offer_ttl_days: 60,          // Help offers
  match_ttl_days: 90,          // Completed matches
  notification_ttl_days: 30,   // Notifications
  message_ttl_days: 90,        // Chat messages
  session_ttl_days: 30         // User sessions
}
```

`match_ttl_days` and `session_ttl_days` were never stored or applied. Sprint 162 removed their fields from the Settings
page (BUG-135), because a value entered there was never saved.

**Database Flags:** `requests.help_requests` gets `expired BOOLEAN DEFAULT FALSE` and `expires_at TIMESTAMP`
(added by `infrastructure/postgres/migrations/001_ephemeral_data_and_decay.sql`).

#### Cleanup Logic

```sql
-- Mark as expired (reversible)
UPDATE requests.help_requests
SET expired = TRUE
WHERE created_at < NOW() - INTERVAL '60 days'
  AND expired = FALSE;

-- Hard delete after grace period
DELETE FROM requests.help_requests
WHERE expired = TRUE
  AND created_at < NOW() - INTERVAL '90 days';
```

### Consequences

#### Positive

- **Storage Savings**: Database doesn't grow unbounded
- **Privacy-Friendly**: Old data automatically removed
- **Performance**: Smaller tables = faster queries
- **Realistic**: Matches how human memory works
- **Configurable**: Communities control their own retention

#### Negative

- **Data Loss**: No long-term history
- **Analytics Limited**: Can't analyze old patterns
- **Accidental Deletion**: No easy undo after hard delete
- **Export Required**: Communities must export before deletion

### Alternatives Considered

#### Alternative 1: Keep Everything Forever

- **Why rejected**: Storage costs, privacy concerns, GDPR compliance

#### Alternative 2: Archive to S3

- **Why rejected**: Adds complexity, most communities don't need archives

#### Alternative 3: Manual Deletion Only

- **Why rejected**: Requires active community management, defaults to hoarding

### References

- Cleanup service: `services/cleanup-service/`
- Multi-tenant guide: `docs/MULTI_TENANT_GUIDE.md`
- Community settings: `services/community-service/src/routes/settings.ts`
