# ADR-032: Server-Driven UI - Database-Driven Request Type Schemas
**Nav group**: requests-matching
**Nav order**: 40

**Status**: Implemented (partial: Phases 1 and 2, `483ae889` and `e15ef5fc`; Phases 3 and 4 not built)
**Amended**: 2026-12-11 (Sprint 152): status reconciled with the code; evidence in the status line and in `docs/superpowers/research/2026-12-11-adr-accuracy-audit.md`
**Date**: 2026-02-15
**Context**: Roadmap Phase 2 - Server-Driven UI / Dynamic Forms
**Implementer**: Claude Code (Claude 4.5)
**Deciders**: Engineering Team

## In plain words

The record decided that the forms for kinds of request would be stored in the database, not written in code. It says adding a kind, such as dog walking, took weeks: code changes to the server, the web app and the mobile app. Under the decision, an admin would build a form on an admin page, and both apps would draw it from the server. The record also plans A/B tests: different members see different versions of one form.

The five built-in kinds (ride, service, event, borrow and generic) would keep their checking rules in the application. New custom kinds would have theirs stored in the database. The record weighed three other designs.

Why it matters: the record says an admin could add a kind in under five minutes, with no release.

What it means for you: a member would meet new request forms without updating the app.

Does it still hold? Partly. The record is marked Implemented for phases 1 and 2 (database, admin pages). Phases 3 and 4 were not built. Parts of this record no longer match the code; they are listed for review in [IDEAS.md](../IDEAS.md). Later records:

- [ADR-105](ADR-105-platform-admin-role.md), marked Implemented, changed who may edit the list of kinds. This record let a role on the sign-in token, or any community admin, manage it. ADR-105 limits the nine admin routes to a separately granted platform admin. It removes community admins' two links to the Schema Manager, the page where kinds are edited. The list stays shared by every community.
- [ADR-102](ADR-102-live-membership-authorization.md), marked Implemented, made admin checks read current membership, not the token. It left the list open to an admin of any community until ADR-105.
- [ADR-033](ADR-033-offer-fulfillment-workflow.md), marked Proposed, would add workflow steps to a form's definition and change nothing else here.

## For builders

> Trimmed in Sprint 149 for readability. Full earlier text: [ADR-032 at f32086f3](https://github.com/ravichavali/karmyq/blob/f32086f356330aef0b47aa94174efcb13e92f227/docs/adr/ADR-032-server-driven-ui-dynamic-schemas.md)

### Context

#### Problem Statement

Currently, adding a new request type (e.g., "dog walking", "tutoring") requires:
1. Backend Zod schema changes (code)
2. UI schema changes (code)
3. Frontend form changes (Next.js)
4. Mobile app updates + App Store approval
5. Full deployment cycle

This process takes weeks and blocks rapid iteration.

#### Solution Overview

Implement database-driven UI schemas with:
- Admin UI for schema management (no code changes)
- Server-driven forms in both web and mobile (no app updates needed)
- A/B testing capability
- Hybrid validation strategy (Zod for built-in, JSON Schema for custom types)

---

### Decision: Database-Driven Schema System

We decided to store UI schemas in PostgreSQL as JSONB documents, enabling server-driven forms without code deployments.

#### Alternatives Considered

##### Alternative 1: Continue Code-Based Schemas (Status Quo)
- **Approach**: Keep schemas in TypeScript code (`packages/shared/src/schemas/ui/`)
- **Pros**:
  - Type safety (compile-time checking)
  - Version control (Git)
  - Simpler architecture
  - No database overhead
- **Cons**:
  - Requires deployment for any schema change
  - Frontend code must be updated to match
  - Mobile app updates required for new types
  - Cannot A/B test form layouts

##### Alternative 2: JSON Schema Validation (Fully Dynamic)
- **Approach**: Store BOTH UI schemas AND validation rules as JSON Schema in database
- **Pros**:
  - Complete flexibility - no code changes ever
  - True "zero-code" request type creation
  - Admin can change validation rules in production
- **Cons**:
  - Lose TypeScript type safety
  - No compile-time validation
  - More complex (JSON Schema learning curve)
  - Performance overhead (runtime parsing)

##### Alternative 3: Hybrid Approach (SELECTED) ✅
- **Approach**:
  - **UI schemas**: JSONB in PostgreSQL (database-driven)
  - **Validation**: Hybrid strategy
    - Built-in types (ride, service, event, borrow, generic): Zod in code
    - Custom types (dogwalking, tutoring): JSON Schema in database
  - **Promotion path**: Custom types can be "promoted" to built-in status
- **Pros**:
  - Admin UI without deployment for UI changes
  - Mobile forms without app updates
  - Type safety for core types (Zod)
  - Flexibility for custom types (JSON Schema)
  - Gradual migration path
  - Backward compatible (code fallback)
  - Zero downtime migration
- **Cons**:
  - More complex (two validation systems)
  - Need custom types to use JSON Schema (less familiar)
  - Promotion workflow adds operational overhead

##### Alternative 4: Microservice for Schema Management
- **Approach**: Separate schema-service to manage all schemas
- **Pros**:
  - Clear separation of concerns
  - Schema service could be scaled independently
  - Could support schema marketplace
- **Cons**:
  - Added service dependency (network latency)
  - More complex deployment
  - Increased operational overhead

#### Decision Rationale

**Selected**: Alternative 3 (Hybrid Approach)

**Why this choice?**

1. **Balances safety and flexibility**:
   - Core request types keep Zod's type safety and performance
   - Custom types enable rapid experimentation
   - Migration path from custom → built-in provides long-term optimization

2. **Pragmatic migration strategy**:
   - Database-first with code fallback enables zero-downtime migration
   - Can gradually migrate schemas to database
   - Fall back to code if DB fails (resilient)

3. **Matches existing patterns**:
   - JSONB storage matches `requests.help_requests.payload` pattern
   - PostgreSQL JSONB is fast and queryable
   - Consistent with current data modeling

4. **Solves core business problem**:
   - Admin can create new types in <5 minutes
   - No deployment cycle needed for UI changes
   - Mobile app shows new types immediately (cached)
   - A/B testing supported via variant system

5. **Promotion path aligns with engineering workflow**:
   - Start fast (custom type, JSON Schema validation)
   - Monitor metrics (usage, conversion rates)
   - Promote when proven (add Zod schema, better type safety)
   - Creates natural feedback loop

---

### Architecture

#### Database Schema

Three tables, defined in `infrastructure/postgres/migrations/015_ui_schemas_dynamic.sql`:

- `requests.ui_schemas`: one row per schema, holding its type, version, label, icon, color, description, sections and summary as JSONB, a status (draft, published or archived), a variant name for A/B testing, and a rollout percentage (0-100).
- `requests.ui_schema_versions`: version history for rollback, one snapshot per (schema, version).
- `requests.validation_rules`: the JSON Schema for a custom type, with its version, status, and an example valid and invalid payload.

#### API Endpoints

##### Public Schema API (No Auth)
```
GET /schemas
  → List all published schemas (summary info)

GET /schemas/:type
  → Get full schema for a type
  → Query: ?user_id=uuid (for A/B variant selection)
  → Headers: ETag, Cache-Control (1 hour)
  → Returns 304 If-None-Match matches
```

##### Admin Schema API (Admin Role Required)
```
POST /admin/schemas
  → Create new schema (status='draft')

GET /admin/schemas
  → List all schemas (including drafts, published, archived)
  → Query: ?status=draft|published|archived
  → Query: ?type=ride|service|...

GET /admin/schemas/:id
  → Get schema by ID

PUT /admin/schemas/:id
  → Update schema
  → Increments version
  → Type is immutable (cannot change after creation)

POST /admin/schemas/:id/publish
  → Publish draft schema
  → Changes status='published', sets published_at
  → Creates version history entry (via trigger)

POST /admin/schemas/:id/archive
  → Archive published schema
  → Changes status='archived'

GET /admin/schemas/:id/versions
  → Get version history

POST /admin/schemas/:id/rollback/:version
  → Rollback to specific version

POST /admin/schemas/:id/variants
  → Create A/B test variant
  → Query: variant, label, sections, rollout_percentage
```

#### Validation Strategy

##### Built-in Types (Zod in Code)
```
packages/shared/src/schemas/requests/
  ├── ride.ts (Zod schema)
  ├── service.ts (Zod schema)
  ├── event.ts (Zod schema)
  ├── borrow.ts (Zod schema)
  └── generic.ts (Zod schema)

Validation flow:
  Request → Type check → Zod schema → Pass/Fail
```

##### Custom Types (JSON Schema in Database)
```
requests.validation_rules table
  type: 'dogwalking'
  validation_schema: {
    "type": "object",
    "required": ["dog_breed", "duration_hours"],
    "properties": {
      "dog_breed": { "type": "string" },
      "duration_hours": { "type": "number", "minimum": 0.5, "maximum": 8 }
    }
  }

Validation flow:
  Request → Type check → Get validation_rule → Ajv compile → Validate
```

#### Caching Strategy

**Three-layer cache (performance target: <50ms for cached requests)**

1. **In-Memory Cache** (fastest)
   - Map<string, {schema, timestamp}>
   - TTL: 1 hour
   - Checked first, updated on write, invalidated on schema update

2. **Redis Cache** (cross-instance)
   - Key: `schema:{type}:{variant}` or `schemas:all`
   - TTL: 1 hour
   - Checked if in-memory miss, populated on DB read
   - Used when multiple instances running

3. **Database** (source of truth)
   - Indexed on (type, status) for fast queries
   - JSONB GIN index for field-level queries
   - ETag based on version number for cache invalidation

Cache hierarchy:
```
Request → Memory Cache? → Hit: return (1ms)
           → Miss: Redis Cache? → Hit: return (5-10ms)
                                      → Miss: Query DB → Populate all caches → return (50-200ms)
```

#### A/B Testing

**Deterministic variant selection** (same user always sees same variant):
```javascript
// Hash user_id to get consistent bucket (0-99)
const hash = md5(`${type}:${user_id}`);
const bucket = parseInt(hash.substring(0, 8), 16) % 100;

// Select variant based on rollout percentages
let cumulative = 0;
for (const variant of variants) {
  cumulative += variant.rollout_percentage;
  if (bucket < cumulative) {
    return variant;
  }
}
```

---

### Migration Strategy

#### Phase 1: Database & Backend (Weeks 1-2) ✅ COMPLETED

**What Phase 1 built**: the migration (three tables with triggers and constraints); SchemaService (database-first loading with code fallback, in-memory caching with a 1-hour TTL, A/B variant selection); the admin CRUD routes with version history, rollback and variants; an admin-auth middleware (JWT verification plus an admin role check); the public schema routes reading from the database with ETag and 304 support; and a seed script that migrates the existing 5 schemas into the database. The record's test results: the public API and code fallback tests passed (8 of 8 each); the admin API tests needed a database.

**Deployment Steps**:
1. Run migration `015_ui_schemas_dynamic.sql`
2. Seed schemas with `scripts/seed-ui-schemas.ts`
3. Integration test (verify database-driven behavior)
4. Deploy with `./scripts/deploy.sh` (includes the migration in the build)

#### Phase 2: Admin UI (Weeks 3-4) - COMPLETE ✅

**Frontend pages**:
- `/admin/schemas` - List all schemas with filters
- `/admin/schemas/new` - Create new schema wizard
- `/admin/schemas/[id]/edit` - Schema editor with drag-and-drop
- `/admin/schemas/[id]/versions` - Version history viewer
- `/admin/schemas/[id]/preview` - Live preview of form

The record also lists editor components (schema, section and field editors, a live preview using the existing `DynamicForm`, a version timeline, a before/after diff, and a JSON Schema editor for custom types) and three dependencies: `dnd-kit` for reordering, `monaco-editor` for a JSON editor and `diff-viewer` for version comparison.

#### Phase 3: Mobile Dynamic Forms (Weeks 5-6) - TODO

**Mobile components planned**: a `DynamicForm` renderer (reusing the web logic), a `FieldRenderer` mapping UIField types to React Native components (text, select, date-time and other field components), a `LocationField` with geocoding, and `schemaCache` (AsyncStorage caching for offline support).

**Implementation Priority**:
1. Core field types (text, select, datetime, checkbox, number)
2. Complex types (button_group, chip_select, range)
3. Location field with geocoding
4. Offline caching

#### Phase 4: Validation & A/B Testing (Weeks 7-8) - TODO

**Validation Implementation**:
- Install `ajv` package
- Create JSON Schema validator service
- Validation endpoint: `POST /schemas/:type/validate`
- Test payload validation before form submission

**A/B Testing Analytics**:
- Track impressions by schema type and variant
- Track conversions (form submissions)
- Conversion rate dashboard
- Statistical significance calculator

---

### Security Considerations

#### Admin Access Control

1. **JWT Verification**:
   - Decode JWT token to verify user identity
   - Check token expiration

2. **Role-Based Authorization**:
   - Direct role field in JWT payload (`role: 'admin'`)
   - OR derived from community memberships (`communityMemberships: [{role: 'admin'}]`)
   - Middleware: `adminAuth = [verifyToken, requireAdmin]`

3. **Input Validation**:
   - Schema structure validation (sections must be array)
   - Field validation (required fields, valid types)
   - SQL injection prevention (parameterized queries)

4. **Audit Trail**:
   - Track `created_by` and `updated_by` for all schema changes
   - Version history tracks who made each change
   - Admin action logging (for compliance)

#### Database Security

1. **Row-Level Security (RLS)**:
   - Not implemented for `requests.ui_schemas` (admin-only table)
   - RLS enforced for user data tables (e.g., `requests.help_requests`)

2. **Constraints**:
   - `type` + `variant` unique constraint (no duplicates)
   - Status check constraint (valid: draft|published|archived)
   - Rollout percentage check (0-100)
   - NOT NULL constraints on required fields

3. **JSONB Validation**:
   - Database constraint: `sections` must be JSON array
   - Application-level validation before DB insert
   - Schema structure validation (valid field types, etc.)

---

### Performance Requirements

#### Targets

- **API Response Time**:
  - Cached requests: <50ms (P95)
  - Database queries: <100ms (P95)
  - Cache hit rate: >95%

- **Database Performance**:
  - Schema fetch: <50ms with index on (type, status)
  - Schema list: <200ms for all schemas
  - JSONB GIN queries: <100ms

- **Mobile Performance**:
  - Form render: <200ms
  - Offline cache: <10ms lookup
  - Schema download: <500ms

#### Monitoring

**Metrics to Track**:
- Schema API latency (P50, P95, P99)
- Cache hit/miss ratio
- Database query duration
- Admin operation performance
- Error rates (4xx, 5xx)

---

### Compliance & Privacy

#### Data Privacy

1. **User Data**:
   - No personal information stored in schemas
   - Form submissions still go to `requests.help_requests` (user data table)
   - RLS applies to user data, not schemas

2. **Admin Actions**:
   - Audit trail of all schema changes
   - Version history (immutable, cannot delete)
   - IP logging (optional, for security audit)

#### GDPR Considerations

1. **Right to Deletion**:
   - Archived schemas can be deleted after retention period
   - User data (requests) remains unaffected
   - Schema definitions themselves don't contain PII

2. **Data Minimization**:
   - Store only necessary form structure
   - No user data in schemas table
   - Analytics anonymized (hashed user IDs)

---

### Rollout Plan

#### Immediate (This Deployment)

1. Deploy database migration
2. Deploy schema service changes
3. Deploy admin API routes and middleware
4. Seed existing schemas to database
5. Integration testing against demo database
6. Monitor for 24-48 hours

#### Post-Deployment (Next 1-2 weeks)

1. Create admin UI (Phase 2)
2. Mobile dynamic forms (Phase 3)
3. JSON Schema validation for custom types (Phase 4)
4. A/B testing dashboard (Phase 4)
5. Performance optimization based on production metrics

#### Success Criteria

Phase 1 is a **SUCCESS** when the migration runs without errors on the demo server, the schema API returns database-driven schemas, the admin API works with auth, integration tests pass, and there is zero downtime (the code fallback works). The record marks all five met.

---

### References

#### Related ADRs
- [ADR-001](ADR-001-postgresql-schemas.md) - PostgreSQL Schema Architecture
- [ADR-004](ADR-004-microservices-event-driven.md) - Microservices + Event-Driven
- [ADR-028](ADR-028-npm-workspace-docker-build.md) - NPM Workspace & Docker Build
- [ADR-029](ADR-029-tdd-test-framework.md) - TDD Test Framework

#### Related Documentation
- [CLAUDE.md](../CLAUDE.md) - Project guidelines
- [services/request-service/CONTEXT.md](../../services/request-service/CONTEXT.md) - Request service docs (to be updated)
- [services/registry.json](../../services/registry.json) - Service registry (updated)
- [Architecture](../ARCHITECTURE.md) - System architecture

#### Implementation Files
- Migration: `infrastructure/postgres/migrations/015_ui_schemas_dynamic.sql`
- Service: `services/request-service/src/services/SchemaService.ts`
- Admin Routes: `services/request-service/src/routes/admin-schemas.ts`
- Admin Auth: `services/request-service/src/middleware/adminAuth.ts`
- Seed Script: `scripts/seed-ui-schemas.ts`
- Tests: `services/request-service/tests/tdd/*.test.ts`

---

### Consequences

#### Positive Impacts

- ✅ **Time-to-Market**: Reduced from weeks to hours for new request types
- ✅ **Deployment Velocity**: UI schema changes no longer require deployment
- ✅ **Mobile Agnostic**: App updates decoupled from new request types
- ✅ **Experimentation**: A/B testing enables rapid iteration
- ✅ **Admin Empowerment**: Non-technical users can manage schemas

#### Risks & Mitigations

| Risk | Probability | Impact | Mitigation |
|-------|------------|--------|------------|
| Database performance degrades | Medium | High | Multi-layer caching, query optimization, monitoring |
| Invalid schema published | Low | High | Validation rules, draft status requirement, version history rollback |
| Admin accidentally deletes schema | Low | Medium | Soft delete (archive), audit trail, version history |
| Cache invalidation issues | Low | Medium | TTL-based expiration, manual invalidate API, monitoring |
| Mobile app shows old schema | Low | Medium | Schema caching with version check, TTL, background refresh |
| JSON Schema complexity errors | Medium | Medium | Admin UI validation, examples, templates, documentation |

#### Costs

**Development Cost**:
- Phase 1: 2 weeks (already complete)
- Phase 2: 2 weeks (Admin UI)
- Phase 3: 2 weeks (Mobile forms)
- Phase 4: 2 weeks (Validation & A/B)
- **Total**: ~8 weeks

**Operational Cost**:
- Database storage: Minimal (schemas are small JSONB documents)
- Redis cache: Minimal (1-hour TTL, few MB total)
- Additional queries: Negligible (schema reads are infrequent)
- Monitoring: Standard (existing infrastructure)

---

### Future Considerations

#### Potential Enhancements

1. **Schema Marketplace**: community-contributed schemas, rating and reviews, a template library, import/export.
2. **AI-Powered Schema Generation**: natural language to schema ("Create a schema for tutoring requests"), auto-optimization based on usage data.
3. **Visual Schema Builder**: a drag-and-drop canvas with real-time preview, a component library and a template gallery.
4. **Advanced A/B Testing**: multi-variate testing, sequential testing (winner stays in control), Bayesian bandit algorithms, personalization based on user behavior.
5. **Custom Field Types**: an extensible field type system with admin-defined components, a plugin architecture, and mobile and web renderers.

#### Deprecation Timeline

- Code-based schemas: **Immediate** after Phase 1 deployment
  - Kept for backward compatibility (fallback)
  - Removed after Phase 3 (mobile dynamic forms complete)
  - Migration guide for custom schema admins

- JSON Schema for built-in types: **Phase 4**
  - Optional enhancement (not required)
  - Allows full flexibility without code deployments
  - Performance impact to be measured

---

### Conclusion

The hybrid database-driven schema system enables Karmyq to rapidly iterate on request types without deployment overhead, while maintaining type safety for core functionality through the built-in Zod validation path. The promotion workflow from custom to built-in provides a natural growth path for successful experiments, ensuring that the system can balance flexibility with long-term stability.

**Status**: Phase 1 and Phase 2 deployed
**Completed**: Phase 1 (Database & Backend API), Phase 2 (Admin UI with auth protection)
**Next Step**: Phase 3 (Mobile Dynamic Forms) or Phase 4 (Validation & A/B Testing)
