# Karmyq Test Suite

Comprehensive integration and unit tests for the multi-tenant Karmyq platform.

## Test Organization

```
tests/
├── integration/          # Integration tests across services
│   ├── auth.test.ts                      # Authentication & JWT
│   ├── tenant-isolation.test.ts          # Multi-tenant isolation
│   ├── rls-policies.test.ts              # Row-Level Security policies
│   └── multi-community-flows.test.ts     # Complete user journeys
├── fixtures/             # Test data factories
│   ├── index.ts                          # Main exports
│   ├── config.ts                         # Service URLs & test scenario
│   ├── users.ts                          # UserFactory
│   ├── communities.ts                    # CommunityFactory
│   ├── requests.ts                       # RequestFactory
│   └── offers.ts                         # OfferFactory
├── e2e/                  # End-to-end tests (Playwright)
│   ├── tests/                            # E2E test specs
│   └── playwright.config.ts              # Playwright config
├── load/                 # Performance/load tests
│   ├── load-test.ts                      # Load test runner
│   └── README.md                         # Load test docs
├── unit/                 # Unit tests (future)
├── destructive/          # Curated-reset suite; only `npm run test:destructive` runs it (see claude.md)
├── jest.config.js        # Jest configuration
├── setup.ts              # Test setup and globals
├── package.json          # Test dependencies
└── tsconfig.json         # TypeScript config for tests (excludes e2e/ and load/)
```

Type-check this project with `npm run type-check --workspace=tests` from the repo root. `e2e/` and `load/` have their own
`tsconfig.json`, checked locally only. The reset suite in `destructive/` truncates every managed schema: run it only
through `npm run test:destructive`, which uses the disposable Compose database. Never run it by hand against another
database. Full rules: [`claude.md`](claude.md).

## Prerequisites

### 1. Running Services
All services must be running before executing tests:

```bash
# From project root
cd infrastructure/docker
docker-compose up

# Or use the convenience script
bash scripts/dev/start.sh
```

Wait until all services are healthy (check `docker-compose ps`).

### 2. Install Test Dependencies

```bash
cd tests
npm install
```

## Running Tests

### All Tests
```bash
npm test
```

### Specific Test Suites
```bash
# Authentication & JWT tests
npm run test:auth

# Multi-tenant isolation tests
npm run test:tenant

# RLS policy tests
npm run test:rls

# Multi-community user flow tests
npm run test:flows
```

### Watch Mode
```bash
npm run test:watch
```

### Coverage Report
```bash
npm run test:coverage
```

## Test Suites Overview

### 1. Authentication Tests (`auth.test.ts`)
Tests the enhanced JWT system with multi-community support:
- User registration with empty communities array
- Login returns JWT with communities
- JWT verification
- Multi-community creation and admin role assignment
- JWT refresh after joining communities
- JWT payload structure validation
- JWT refresh strategy and token extension

**Key Validations:**
- JWT contains `userId`, `email`, `communities[]`, `currentCommunityId`
- Communities array includes `id`, `role`, `name`
- `/auth/refresh` updates communities array
- Token expiration extends on refresh

### 2. Tenant Isolation Tests (`tenant-isolation.test.ts`)
> Corrected in Sprint 152. These tests are not proof of isolation: several accept the response a leak would give
> (BUG-116; stronger tests are a tracked follow-up in `docs/IDEAS.md`).

What the suite checks today:
- When the community list answers 200, it includes the user's own community (a 403 also passes, and the test does not
  check that other communities are absent)
- Updating another community, and updating or deleting another community's request, returns 403 or 404 (no test
  deletes a community)
- When the request list or member list answers 200, it holds the user's own items and not the other community's (a
  403 also passes)
- The database test filters by community in its own SQL (the `requests.request_communities` join), so it passes
  whether or not RLS works

What it does not check:
- Reading another community's details accepts 200 as well as 403 or 404
  (`should prevent user from accessing other community details`)
- A wrong `X-Community-ID` header accepts 200 as well as 403 (`should reject requests with wrong X-Community-ID header`)
- The karma tests accept 200, 403 or 404, and assert nothing about the records
- That RLS hides any row: services connect as a role that bypasses RLS
- Anything when setup fails: each test returns early, and passes, if its users, communities or requests were not
  created; viewing another community's request is skipped (`it.skip`)

### 3. RLS Policy Tests (`rls-policies.test.ts`)
> Corrected in Sprint 152. This suite inspects tables and runs queries; it does not show that RLS is enabled or that
> it hides rows.

What the suite checks today:
- The expected community-scoped tables exist
- A `pg_class` row exists for each table (the `relrowsecurity` value is read but not asserted)
- Queries still run with and without the `app.current_*` session settings (the row-count checks accept zero or more
  rows, so they hold whether RLS filters or not)

Under the superuser connection the tests use, RLS does not apply
(`docs/gotchas/database-roles-bypass-rls-so-rls-is-not-an-isolation-proof.md`).

**Tables Tested:**
- `communities.*` (3 tables)
- `requests.*` (3 tables)
- `reputation.*` (4 tables)
- `notifications.*` (2 tables)
- `messaging.*` (3 tables)
- `feed.*` (4 tables)

### 4. Multi-Community User Flows (`multi-community-flows.test.ts`)
Complete user journey tests across multiple communities:

**Alice's Journey (Multi-Community User):**
1. Creates Portland community (becomes admin)
2. Refreshes JWT, sees Portland in token
3. Creates help request in Portland
4. Creates Seattle community (becomes admin)
5. Refreshes JWT, sees both communities
6. Creates help request in Seattle
7. Views requests separately by community
8. Has separate reputation in each community

**Bob's Journey (Joins Existing Community):**
1. Creates Oakland community
2. Cannot access Portland initially
3. Receives invite code from Alice
4. Joins Portland as member
5. Now has access to Portland data
6. Different roles in different communities (admin in Oakland, member in Portland)

**Complete Help Exchange Flow (Updated Workflow):**
1. Alice posts request in Portland (can post to all communities or specific one)
2. Bob (now in Portland) offers to help (creates match with status='proposed')
3. Alice reviews Bob's offer on her dashboard
4. Alice accepts Bob's offer (match status changes to 'matched', other offers auto-rejected)
5. Alice and Bob exchange messages within the request
6. Either party marks match as complete
7. Karma awarded to both parties
8. Bob's karma increases in Portland only (not Oakland)

## Environment Variables

Tests use these environment variables (from `.env` or defaults):

```bash
# Database
DATABASE_URL=postgresql://karmyq_user:karmyq_password_dev@localhost:5432/karmyq_db

# JWT
JWT_SECRET=dev_jwt_secret_change_in_production

# Service URLs
AUTH_SERVICE_URL=http://localhost:3001
COMMUNITY_SERVICE_URL=http://localhost:3002
REQUEST_SERVICE_URL=http://localhost:3003
REPUTATION_SERVICE_URL=http://localhost:3004
NOTIFICATION_SERVICE_URL=http://localhost:3005
MESSAGING_SERVICE_URL=http://localhost:3006
```

## Test Data Cleanup

All tests clean up after themselves:
- Test users are deleted in `afterAll()` hooks
- Uses cascading deletes for related data
- Direct database cleanup via PostgreSQL pool

## Debugging Tests

### View Test Output
```bash
# Verbose output
npm test -- --verbose

# Single test file with full output
npm test integration/auth.test.ts
```

### Enable Console Logs
Edit `setup.ts` and comment out the console mock lines:

```typescript
// log: jest.fn(),  // Uncomment to see logs
```

### Check Service Health
```bash
# From project root
docker-compose ps

# Check specific service logs
docker-compose logs auth-service
docker-compose logs community-service
```

### Database Inspection
```bash
# Connect to database
docker exec -it karmyq-postgres psql -U karmyq_user -d karmyq_db

# Check RLS policies
\d+ communities.communities

# View session variables
SELECT current_setting('app.current_user_id', true);
SELECT current_setting('app.current_community_id', true);
```

## CI/CD Integration

These tests run in GitHub Actions:

```yaml
# .github/workflows/test.yml
- name: Run Integration Tests
  run: |
    cd tests
    npm install
    npm test
```

## Writing New Tests

### Structure
```typescript
import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import request from 'supertest';
import { Pool } from 'pg';

const SERVICE_URL = process.env.SERVICE_URL || 'http://localhost:300X';
let pool: Pool;

beforeAll(async () => {
  pool = new Pool({ connectionString: process.env.DATABASE_URL });
  // Setup test data
});

afterAll(async () => {
  // Cleanup test data
  await pool.end();
});

describe('Feature Name', () => {
  it('should do something', async () => {
    const response = await request(SERVICE_URL)
      .post('/endpoint')
      .set('Authorization', `Bearer ${token}`)
      .set('X-Community-ID', communityId)
      .send({ data: 'value' });

    expect(response.status).toBe(200);
  });
});
```

### Best Practices
1. **Isolate test data** - Use unique emails/names with timestamps
2. **Clean up** - Always delete test data in `afterAll()`
3. **Use descriptive names** - Test names should explain what they verify
4. **Test positive and negative cases** - Success and failure paths
5. **Assert the denial** - A cross-community test must fail on a 200; accepting `[403, 200]` proves nothing
6. **Don't use RLS as proof** - Under the superuser connection RLS does not apply; check the API response or a role
   that RLS applies to (BUG-116)

## Troubleshooting

### Tests Timing Out
- Increase timeout in `jest.config.js`: `testTimeout: 60000`
- Check if all services are running: `docker-compose ps`
- Check service health endpoints: `curl http://localhost:3001/health`

### Connection Refused
- Ensure Docker containers are running
- Check port mappings: `docker-compose ps`
- Verify service URLs in `.env`

### RLS Tests Failing
- Check if RLS policies are created: `psql -U karmyq_user -d karmyq_db`
- Verify init.sql ran successfully: `docker-compose logs postgres`
- Check session variables are set correctly

### JWT Verification Errors
- Verify JWT_SECRET matches across services and tests
- Check token expiration hasn't passed
- Ensure `/auth/refresh` is called after community changes

## Test Fixtures (Factory Pattern)

The project uses comprehensive test factories for data management:

```typescript
import {
  TestScenario,
  UserFactory,
  CommunityFactory,
  RequestFactory,
  OfferFactory
} from '../fixtures';

// Create test scenario and pool
const scenario = new TestScenario();

// Create test user via API
const user = await UserFactory.create({
  prefix: 'my-test',
  name: 'Test User',
});

// Create community
const community = await CommunityFactory.create({
  creatorToken: user.token,
  creatorId: user.id,
  name: 'Test Community',
});

// Cleanup in correct order (respect foreign keys)
await CommunityFactory.delete(scenario.pool, community.id);
await UserFactory.delete(scenario.pool, user.id);
```

## Related Documentation

- **[Testing Guide](../docs/development/testing-guide.md)** - Complete testing strategy
- **[E2E Tests](e2e/README.md)** - Playwright end-to-end tests
- **[Load Tests](load/README.md)** - Performance and stress testing
- **[Environment Variables](../docs/ENVIRONMENT_VARIABLES.md)** - All config variables
