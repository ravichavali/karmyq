# Social Graph Service

**Port**: 3010
**Status**: ✅ Production
**Version**: 9.1.0

## Quick Start

```bash
# Development
cd services/social-graph-service
npm install
npm run dev

# Docker
docker-compose up social-graph-service
```

## Purpose

Manages invitation tracking, social graph computation, and trust path visualization. Shows users how they're connected through invitation chains.

## Key Features

- **Invitation Code Generation**: `KARMYQ-{NAME}-{YEAR}-{RANDOM}` format
- **Path Computation**: Bidirectional BFS, max 4 degrees
- **Path Caching**: 7-day TTL, ~95% hit rate
- **Batch Processing**: Up to 50 paths per request (for feed ranking)
- **Privacy Controls**: User-configurable visibility

## API Endpoints

### Invitations

```bash
POST   /invitations/generate     # Generate invitation code
POST   /invitations/accept       # Accept invitation code
GET    /invitations              # Get invitation history
GET    /invitations/stats        # Get inviter statistics (gamification)
```

### Paths and trust cards (internal only, Sprint 153, ADR-111)

```bash
GET    /internal/paths/:targetUserId        # Path from the named viewer to one user
POST   /internal/paths/batch                # Degrees to many users (feed ranking)
GET    /internal/trust-card/:targetUserId   # Trust card from the named viewer
```

These routes take `x-internal-secret`, `x-viewer-id` and optionally `x-community-id`. No member token reaches
them. Members ask request-service's context routes (`/requests/:id/path`, `/requests/:id/matches/:matchId/path`,
`/requests/:id/provider-offers/:offerId/path`, `/providers/:id/path`, each with a `/trust-card` twin), which place
the viewer in a context first. Responses go through the shared trust-path and trust-card allowlists.

## Example Usage

### Generate Invitation Code

The caller must be an active member of the community right now (Sprint 147). Name the community with
`X-Community-ID`, or the token's `currentCommunityId` is used. Anyone else gets 403.

```bash
curl -X POST http://localhost:3010/invitations/generate \
  -H "Authorization: Bearer $TOKEN" \
  -H "X-Community-ID: $COMMUNITY_ID"
```

**Response**:
```json
{
  "success": true,
  "data": {
    "code": "KARMYQ-MIKE-2024-A7B3",
    "url": "http://localhost:3000/invite/KARMYQ-MIKE-2024-A7B3"
  }
}
```

### Get Path Between Users (service to service)

```bash
curl http://localhost:3010/internal/paths/{targetUserId} \
  -H "x-internal-secret: $INTERNAL_SECRET" \
  -H "x-viewer-id: $VIEWER_ID"
```

**Response**:
```json
{
  "success": true,
  "data": {
    "degrees_of_separation": 2,
    "path": [
      { "id": "user-123", "name": "You" },
      { "id": "user-456", "name": "Mike Chen" },
      { "id": "user-789", "name": "Sarah Rodriguez" }
    ],
    "connection_type": "exchange",
    "scope": "platform"
  }
}
```

## Database Tables

- `auth.user_invitations` - Invitation graph
- `auth.social_distances` - Precomputed paths (cache)
- `auth.inviter_stats` - Gamification metrics

## Performance

| Operation | Target | Typical |
|-----------|--------|---------|
| Path (cached) | <100ms | ~50ms |
| Path (uncached) | <1s | ~500ms |
| Batch (50 users) | <5s | ~2s |
| Code generation | <200ms | ~100ms |

## Integration

### Request Service
The feed ranker calls `/internal/paths/batch` for degrees, naming the viewer and sending no user token. The context
routes call `/internal/paths/:targetUserId` and `/internal/trust-card/:targetUserId` after placing the viewer in a
match, offer, readable request or provider context.

### Auth Service
Calls `/invitations/accept` during user signup.

## Documentation

- **Full Documentation**: [CONTEXT.md](CONTEXT.md)
- **Design Document**: [../../docs/features/SOCIAL_GRAPH_TRUST_PATHS.md](../../docs/features/SOCIAL_GRAPH_TRUST_PATHS.md)
- **Migration**: [../../infrastructure/postgres/migrations/009_social_graph.sql](../../infrastructure/postgres/migrations/009_social_graph.sql)

---

**Service Owner**: Platform Team
**Last Updated**: 2025-12-27

## License

AGPL-3.0-or-later - See [LICENSE](../../LICENSE) for details.
