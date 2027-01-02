# ADR-010: JWT-Based Multi-Community Authentication
**Nav group**: foundation
**Nav order**: 30

**Date**: 2025-12-29
**Status**: Implemented (amended by ADR-102)
**Amended**: 2026-12-11 (Sprint 152): status reconciled with the code; evidence in the status line and in `docs/superpowers/research/2026-12-11-adr-accuracy-audit.md`
**Amended by**: [ADR-102](ADR-102-live-membership-authorization.md) (2026-10-22): authorization re-derives the role from
live membership (`communities.members`); the `communities` claim is a hint only. The *Authorization Pattern* below and
the "no database lookup per request" consequence no longer hold for authorization decisions.
**Amended**: 2027-01-02 (Sprint 164): every request also checks the token against its account, so "stateless" no longer holds for signing in either ([ADR-115](ADR-115-account-email-and-signing-out-everywhere.md))
**Deciders**: Development Team
**Related**: docs/MULTI_TENANT_GUIDE.md, ADR-003 (Multi-Tenant RLS)

## In plain words

When you sign in, the app gives you a token, a signed digital pass that proves who you are. The record decided to put every community you belong to, and your role in each, inside that one token. One login then works across all your communities, and, the record said, a service could read your role from the pass without a database lookup. The record rejected a session stored on the server, a separate token for each community, and a heavier outside sign-in standard.

Why it matters: one account can belong to many communities, with a different role in each. You might be an admin in one and a member in another.

What it means for you: when the record was written, a role change needed a new token, so you had to sign out and in. It also names a risk. A stolen token would open all your communities.

Does it still hold? The record is marked Implemented. Parts of this record no longer match the code; they are listed for review in [IDEAS.md](../IDEAS.md). [ADR-102](ADR-102-live-membership-authorization.md), dated later and Implemented, changed how it is used. Access decisions now re-check your current membership live, and the token's list is only a hint. So a role change takes effect on your next request. ADR-102 also says the token keeps only your 15 most recently joined communities. [ADR-105](ADR-105-platform-admin-role.md), also Implemented, leaves the token's list unchanged. It makes platform admin a separate granted role, so an admin role in your token never makes you a platform admin. [ADR-115](ADR-115-account-email-and-signing-out-everywhere.md), Accepted, also checks each token against its account, so a password reset ends every token you had.

## For builders

> Trimmed in Sprint 149 for readability. Full earlier text: [ADR-010 at f32086f3](https://github.com/ravichavali/karmyq/blob/f32086f356330aef0b47aa94174efcb13e92f227/docs/adr/ADR-010-jwt-multi-community-auth.md)

### Context

Users need to belong to multiple communities with a single account. We needed an authentication system that supports:
- Single sign-on across all communities
- Different roles per community (admin in one, member in another)
- Efficient authorization checks
- Stateless authentication

### Decision

**Single JWT token with `communityMemberships` array containing all communities and roles.**

#### JWT Structure

```json
{
  "userId": "uuid",
  "email": "alice@example.com",
  "communityMemberships": [
    {
      "communityId": "portland-uuid",
      "role": "admin",
      "name": "Portland Tools"
    },
    {
      "communityId": "oakland-uuid",
      "role": "member",
      "name": "Oakland Gardeners"
    }
  ],
  "iat": 1703980800,
  "exp": 1704067200
}
```

#### Middleware Chain

```typescript
app.use(authenticateToken)          // Verify JWT, extract user
app.use(extractCommunityContext)    // Set req.communityId from header/query
app.use(requireRole('member'))      // Check user has role in community
```

#### Authorization Pattern

```typescript
// Extract community from X-Community-ID header or query param
const communityId = req.headers['x-community-id'] || req.query.community_id;

// Verify user is member
const membership = req.user.communityMemberships.find(m => m.communityId === communityId);
if (!membership) {
  return sendForbidden(res, 'Not a member of this community');
}

// Check role
if (membership.role !== 'admin') {
  return sendForbidden(res, 'Admin access required');
}
```

### Consequences

#### Positive

- **Single Login**: User logs in once, access all communities
- **Stateless**: No session storage needed (JWT is self-contained)
- **Fast Authorization**: No database lookup per request
- **Role Flexibility**: Different roles in different communities
- **Scalable**: Works with any number of communities

#### Negative

- **Token Size**: Large for users in many communities (100+ bytes per community)
- **Role Changes**: Require new token (logout/login)
- **Token Refresh**: Must handle expiration gracefully
- **Security**: Compromised token = access to all communities

### Alternatives Considered

#### Alternative 1: Session-Based Auth

- **Why rejected**: Requires database lookup per request, doesn't scale

#### Alternative 2: Separate Token Per Community

- **Why rejected**: Users must switch tokens, poor UX

#### Alternative 3: OAuth with Scopes

- **Why rejected**: Overcomplicated for our use case

### References

- Auth service: `services/auth-service/src/routes/auth.ts`
- Middleware: `packages/shared/src/middleware/auth.ts`
- Multi-tenant guide: `docs/MULTI_TENANT_GUIDE.md`
