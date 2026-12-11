# ADR-003: Multi-Tenant Row-Level Security (RLS) Database Design
**Nav group**: foundation
**Nav order**: 110

**Date**: 2025-12-29
**Status**: Accepted
**Amended**: 2026-12-11 (Sprint 152): the database policies do not isolate communities today; text corrected, see BUG-116 in `docs/BUGS.md`
**Deciders**: Development Team
**Related**: docs/architecture/ARCHITECTURE.md, V6_ARCHITECTURAL_REVIEW.md

## In plain words

The record decided to keep every community's data in one shared database. Each row that belongs to a community carries that community's ID. The record wanted the database itself to hide the rows of communities you are not in. This is called row-level security. The record rejected a separate database for each community, a separate section for each community, a single-community system, and filtering only in app code. It called app-only filtering too risky, because one bug would leak data.

Why it matters: a member of one community should not see another community's data. The record wanted a guard inside the database, so a mistake in the app cannot expose it.

What it means for you: the record says you see only data from the communities you belong to. It names a small cost, about 5 to 10 milliseconds per check.

Does it still hold? Partly. The record is marked Accepted: decided, not marked as in place. The database has the policies, but they do not keep communities apart today. Services connect as a database user the policies do not apply to. So a query for one community's data must filter by community in the app code, which this record rejected. Our bug list records this as BUG-116 in [BUGS.md](../BUGS.md), next to the fixed BUG-055, and a [builders' note](../gotchas/database-roles-bypass-rls-so-rls-is-not-an-isolation-proof.md) explains it.

The record is partly changed by [ADR-022](ADR-022-multi-tier-feed-architecture.md), marked Implemented in the backend. ADR-022 decided to relax the rule for feed reads across communities through the trust network, for trust paths, and for platform requests. It says the rule stays true for writes, sensitive data and community management. [ADR-102](ADR-102-live-membership-authorization.md), Implemented, changed the app's membership check. It now reads your current membership, not the signed pass you get at sign-in. It does not change the database policies.

## For builders

> Trimmed in Sprint 149 for readability. Full earlier text: [ADR-003 at f32086f3](https://github.com/ravichavali/karmyq/blob/f32086f356330aef0b47aa94174efcb13e92f227/docs/adr/ADR-003-multi-tenant-rls.md)

### Context

Karmyq is a mutual aid platform where communities help each other. We needed to decide how to isolate data between different communities while maintaining performance and simplicity.

#### Requirements

- **Data Isolation**: Users should only see data from communities they're members of
- **Multi-Community Users**: Users can belong to multiple communities
- **Security**: Prevent data leaks between communities
- **Performance**: Queries should be fast despite multi-tenancy
- **Simplicity**: Easy to understand and maintain
- **Scalability**: Support thousands of communities

### Decision

**We will use Row-Level Security (RLS) with `community_id` on every multi-tenant table** instead of separate databases per community or schema-based isolation.

#### Implementation

Every multi-tenant table includes:
```sql
community_id UUID NOT NULL REFERENCES communities.communities(id)
```

Row-Level Security policies were meant to enforce isolation:
```sql
CREATE POLICY community_isolation ON requests.help_requests
  USING (community_id IN (SELECT community_id FROM user_communities WHERE user_id = current_user_id()));
```

> Sprint 152 note: this is the original design. The policies do not isolate communities today: services connect as a
> role that bypasses RLS, so isolation comes only from application code, such as `WHERE community_id` clauses
> (BUG-116 in `docs/BUGS.md`).

Middleware sets `community_id` context:
```typescript
// extractCommunityContext middleware
req.communityId = extractFromToken(req.user.communityMemberships)
```

> Sprint 152 note: this snippet shows the original design, not current code. The JWT field is `communities` today
> (`claude.md`, *Authentication*), and `communityMemberships` is always `undefined`.

#### Scope

**Multi-Tenant Tables** (community-scoped):
- `requests.help_requests`
- `requests.help_offers`
- `requests.matches`
- `reputation.karma_records`
- `notifications.notifications`
- `messaging.conversations`
- All community-specific data

**Global Tables** (not community-scoped):
- `auth.users`
- `auth.sessions`
- `communities.communities`
- `communities.members`

### Consequences

> Sprint 152 note: these are the consequences the record expected. The ones that depend on RLS (a database-level
> guard, policy-check overhead, policies handling access patterns) do not apply today, because services bypass the
> policies (BUG-116 in `docs/BUGS.md`).

#### Positive Consequences

- **Simple queries**: Just add `WHERE community_id = $1`
- **Single database**: Easier to manage, backup, replicate
- **Fast joins**: All data in same database, no cross-database overhead
- **PostgreSQL RLS**: Battle-tested security mechanism
- **Flexible permissions**: RLS policies handle complex access patterns
- **Easy migration**: All data centralized
- **Cost effective**: No database sprawl

#### Negative Consequences

- **Table bloat**: All communities in same tables (mitigated by partitioning if needed)
- **RLS overhead**: Small performance cost (~5-10ms) for policy checks
- **Schema changes**: Affect all communities simultaneously
- **Single point of failure**: One database down = all communities down
- **Resource contention**: Large communities might affect small ones
- **Complexity in queries**: Must always remember `community_id` filter

#### Neutral Consequences

- **Index strategy**: Need indexes on `(community_id, ...)` for performance
- **Backup strategy**: Single backup covers all communities
- **Monitoring**: Single database to monitor

### Alternatives Considered

#### Alternative 1: Separate Database Per Community

- **Description**: Each community gets its own PostgreSQL database
- **Pros**:
  - Perfect isolation
  - No RLS overhead
  - Independent scaling
  - Easy to archive/delete community
- **Cons**:
  - Database sprawl (thousands of DBs)
  - Complex connection pooling
  - Cross-community queries impossible
  - Schema migrations nightmare
  - Expensive (connection overhead)
- **Why rejected**: Operational complexity too high

#### Alternative 2: Schema-Based Multi-Tenancy

- **Description**: One database, separate schema per community
- **Pros**:
  - Good isolation
  - Single database
  - PostgreSQL native feature
- **Cons**:
  - Search_path complexity
  - Cross-community queries hard
  - Schema migrations still complex
  - Limited to ~1000 schemas realistically
- **Why rejected**: Doesn't scale to thousands of communities

#### Alternative 3: No Isolation (Single Tenant)

- **Description**: Single community only, no multi-tenancy
- **Pros**:
  - Simplest possible
  - Best performance
  - No isolation overhead
- **Cons**:
  - Doesn't meet requirements
  - Can't scale business model
  - Major refactor needed later
- **Why rejected**: Business model requires multi-tenancy

#### Alternative 4: Application-Level Filtering Only

- **Description**: RLS disabled, rely on middleware to filter
- **Pros**:
  - Simpler than RLS
  - More flexible
  - Easier debugging
- **Cons**:
  - **Security risk**: One middleware bug = data leak
  - No defense in depth
  - Trust application layer completely
- **Why rejected**: Too risky; the RLS policies were meant to be the guarantee. *(Sprint 152: they do not provide one today. Services connect as a role that bypasses RLS, there is no `FORCE ROW LEVEL SECURITY`, and `dbContextMiddleware` sets its context outside a transaction, so isolation rests on application `WHERE` clauses; see BUG-116 in `docs/BUGS.md`.)*

### Implementation Notes

Table definitions live in `infrastructure/postgres/init.sql`.

#### Middleware Chain

```typescript
app.use(authenticateToken)      // Extract user from JWT
app.use(extractCommunityContext) // Set req.communityId
app.use(requireRole('member'))   // Check community membership
```

> Sprint 152 note: this chain is the original design. These three functions do not exist in the code; services use
> `authMiddleware`, `tenantMiddleware` or `optionalTenantMiddleware`, and `dbContextMiddleware` from
> `packages/shared/middleware`. A route that needs the caller's role reads it live from `communities.members` (ADR-102).

#### JWT Token Structure

```json
{
  "userId": "uuid",
  "communityMemberships": [
    {
      "communityId": "uuid",
      "role": "member|admin|owner"
    }
  ]
}
```

> Sprint 152 note: this is the original design, not the current token. Today the field is `communities`, an array of
> `{ id, name, role }` (`claude.md`, *Authentication*).

#### Request-to-Community Mapping

Some requests can be posted to multiple communities:
```sql
CREATE TABLE requests.request_communities (
  request_id UUID REFERENCES requests.help_requests(id),
  community_id UUID REFERENCES communities.communities(id),
  PRIMARY KEY (request_id, community_id)
);
```

### Future Considerations

#### Partitioning

If tables grow very large (millions of rows), consider partitioning by `community_id`:
```sql
CREATE TABLE help_requests (...) PARTITION BY HASH (community_id);
```

#### Read Replicas

Large communities could use dedicated read replicas with selective replication.

#### Caching Strategy

Community-scoped caching with Redis:
```
redis-key: community:{community_id}:requests:{request_id}
```

### References

- Architecture overview: `docs/architecture/ARCHITECTURE.md`
- V6 review: `docs/V6_ARCHITECTURAL_REVIEW.md`
- PostgreSQL RLS docs: https://www.postgresql.org/docs/current/ddl-rowsecurity.html
- Multi-tenancy patterns: https://aws.amazon.com/blogs/database/multi-tenant-data-isolation-with-postgresql-row-level-security/
