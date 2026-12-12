# ADR-006: Standardized API Response Format
**Nav group**: foundation
**Nav order**: 120

**Date**: 2025-12-29
**Status**: Implemented (partial: shared helpers since `fa155827`, v6.1.0-alpha, and the web app unwraps the envelope; most service routes still answer without the helpers)
**Amended**: 2026-12-12 (Sprint 153): status re-checked against the code at `a36684b1`; evidence in the status line and in *Status re-check (Sprint 153)* below
**Deciders**: Development Team
**Related**: ADR-074 (canonical error response contract)

## In plain words

The record decided that every backend service would answer in one shared shape, called an envelope, built with shared helper functions. A successful answer has a success flag, the data and a small block of tracking information. That block holds a timestamp and a request ID. Lists come wrapped in an object with a count, and a single item comes back as it is. The record says the web app would unwrap this shape automatically. It says this means no service-specific code in the web app, predictable errors and easier tracing. It rejected four options. They were no standard at all, GraphQL (where the client picks the data), JSend (an existing standard) and no envelope. It accepted extra bytes, a migration effort and a rigid structure.

What it means for you: the record asks contributors to use the shared helpers. Members see no change from this record.

Does it still hold? Partly. The record is marked Implemented in part. The shared helpers exist, the web app unwraps the envelope, and most services use the helpers somewhere. Most service routes still build their answer by hand, so the shape is not yet universal. A later record changed one part of it. [ADR-074](ADR-074-canonical-error-response-contract.md), marked Implemented and dated 2026-06-11, replaced the error shape. ADR-006 used an error object holding a code and a message. ADR-074 puts the message at the top level and makes the error a plain code. The success shape stays as ADR-006 set it. We found no other later record that changes it.

## For builders

> Trimmed in Sprint 149 for readability. Full earlier text: [ADR-006 at f32086f3](https://github.com/ravichavali/karmyq/blob/f32086f356330aef0b47aa94174efcb13e92f227/docs/adr/ADR-006-standardized-api-response.md)

### Context

With 9 microservices, we needed a consistent API response format so that:
- Frontend knows what to expect from every endpoint
- Error handling is predictable
- Debugging is easier with consistent structure
- Automatic unwrapping can work reliably

#### Problem

Early implementations had inconsistent responses:
- Some services returned `{ data: {...} }`, others returned objects directly
- Error formats varied between services
- No standard metadata (timestamps, request IDs)
- Frontend needed service-specific code for each API

### Decision

**We will use standardized response helpers** (`packages/shared/utils/response.ts`) across ALL backend services with a consistent envelope format.

#### Response Format

**Success Response:**
```json
{
  "success": true,
  "data": { ... },
  "meta": {
    "timestamp": "2025-12-29T00:00:00.000Z",
    "requestId": "uuid-v4"
  }
}
```

**Error Response:**
```json
{
  "success": false,
  "message": "Human-readable message",
  "error": "ERROR_CODE",
  "meta": {
    "timestamp": "2025-12-29T00:00:00.000Z",
    "requestId": "uuid-v4"
  }
}
```

> **Sprint 94 / ADR-074 update:** ADR-006 originally documented an object-shaped
> `error: { code, message }` envelope. ADR-074 supersedes the error portion of this ADR: `message`
> is top-level and `error` is always a string code for shared helpers and middleware. Success
> envelopes remain unchanged.

#### Data Wrapping Convention

**List Endpoints:** Wrap arrays in objects with metadata
```typescript
sendSuccess(res, {
  communities: [...],  // or items, requests, matches, etc.
  count: 50,
  total: 50
}, HTTP_STATUS.OK, { requestId: req.id });
```

**Single Item Endpoints:** Return object directly (not wrapped)
```typescript
sendSuccess(res, communityObject, HTTP_STATUS.OK, { requestId: req.id });
```

#### Helper Functions

```typescript
// Success
sendSuccess(res, data, status, meta)

// Errors (typed)
sendValidationError(res, message, meta)      // 400
sendUnauthorized(res, message, meta)         // 401
sendForbidden(res, message, meta)            // 403
sendNotFound(res, message, meta)             // 404
sendConflict(res, message, meta)             // 409
sendInternalError(res, message, error, meta) // 500
```

#### Frontend Automatic Unwrapping

Axios interceptor in `apps/frontend/src/lib/api.ts` automatically unwraps:
```typescript
// Backend sends:
{ success: true, data: { communities: [...] }, meta: {...} }

// Frontend receives:
response.data = { communities: [...] }
response.meta = {...}
response.success = true
```

### Consequences

#### Positive Consequences

- **Consistency**: Every service follows same pattern
- **Type Safety**: Frontend knows exact shape of responses
- **Better DX**: Easy to understand and debug
- **Request Tracing**: Every response has `requestId` for debugging
- **Error Handling**: Centralized error format simplifies frontend logic
- **Automatic Unwrapping**: Frontend code cleaner (no `response.data.data`)

#### Negative Consequences

- **Verbosity**: Extra wrapping adds bytes to responses
- **Migration Effort**: Required updating all existing endpoints
- **Learning Curve**: New developers need to learn helpers
- **Rigid Structure**: Hard to deviate for special cases

#### Neutral Consequences

- **Meta Always Present**: Even when not strictly needed
- **Standard Library**: Shared package dependency for all services

### Alternatives Considered

#### Alternative 1: No Standard (Service-Specific Formats)

- **Description**: Each service returns whatever format it wants
- **Pros**: Maximum flexibility; no migration needed; simpler to start
- **Cons**: Frontend needs service-specific code; inconsistent error handling; debugging nightmare; no automatic unwrapping
- **Why rejected**: Doesn't scale with multiple services

#### Alternative 2: GraphQL

- **Description**: Use GraphQL instead of REST
- **Pros**: Client specifies exact data needed; single endpoint; strong typing; built-in error handling
- **Cons**: Steep learning curve; more complex infrastructure; harder to cache; overkill for our use case
- **Why rejected**: Too much complexity for current needs

#### Alternative 3: JSend Standard

- **Description**: Use existing JSend specification
- **Pros**: Industry standard; well-documented; simple and clear
- **Cons**: Doesn't match our needs exactly; no request ID support; limited error details
- **Why rejected**: Close, but our custom format better fits our needs

#### Alternative 4: No Envelope (Direct Data)

- **Description**: Return data directly, use HTTP status codes only
- **Pros**: Simpler responses; less bandwidth; more RESTful
- **Cons**: Can't include metadata; error details go in headers (awkward); no request tracing; frontend can't distinguish success/error easily
- **Why rejected**: Need metadata for debugging and tracing

### Implementation Notes

#### Files Affected

Helpers: `packages/shared/src/utils/response.ts`. Interceptor: `apps/frontend/src/lib/api.ts`. Service routes: `services/*/src/routes/*.ts` (example: `services/community-service/src/routes/communities.ts`).

#### Migration Status

When written: auth-service (all routes), community-service (communities.ts) and all health checks were done. request-service was partial, and community-service members, norms and settings were in progress. reputation, notification, messaging and feed services were not started.

#### Testing Requirements

All endpoints must have tests verifying:
1. Success responses have `{ success: true, data, meta }`
2. Error responses have `{ success: false, error, meta }`
3. List endpoints wrap in objects: `{ items, count, total }`
4. Single endpoints return objects directly
5. All responses include `requestId`

### References

- Standard documentation: `docs/API_RESPONSE_STANDARD.md`
- Helper implementation: `packages/shared/src/utils/response.ts`
- Axios interceptor: `apps/frontend/src/lib/api.ts`
- Example service: `services/community-service/src/routes/communities.ts`

### Status re-check (Sprint 153)

Re-read at `a36684b1` (2026-12-12). The shared helpers are in `packages/shared/utils/response.ts`, added in `fa155827`
(v6.1.0-alpha) and last changed by ADR-074's Sprint 94 cleanup (`4d3e7f20`). The web app's response interceptor
unwraps `data` (`apps/frontend/src/lib/api.ts:138-143`). Service sources make 159 helper calls and 734 direct
`res.json` calls, so the status is Implemented in part. The two commits `kg check` named (`5a9f3648`, `81cfe271`)
belong to an earlier record that also used the number 006, for the simulation service; they are not evidence for this
record.
