# ADR-014: Testing Strategy (Integration + E2E + Unit)
**Nav group**: infrastructure
**Nav order**: 230

**Date**: 2025-12-29
**Status**: Accepted
**Deciders**: Development Team
**Related**: docs/testing/, CLAUDE.md, DEVELOPMENT_PROCESS.md

## In plain words

This record is for contributors who write, run or review Karmyq's automated tests.

The record chose three levels of tests. By its account:
- Integration tests send web requests to each service, one of the programs on our servers. All take about one to two minutes.
- End-to-end tests run whole tasks, such as signing up, in the web and mobile apps. They take about three to five minutes.
- Unit tests check small pieces of logic, such as validation rules, from folders beside the code. They run in seconds and cover 98% or more of business logic.

Why it matters: the record says many services, two apps and complex data flows need bugs caught at the right level, without duplicated effort.

What it means for you: the record requires the full test suite before you commit (save a change). It names scripts for Windows, Mac and Linux, and a quick mode of about 30 seconds. The record says the full suite takes five to ten minutes.

Does it still hold? The record is marked Accepted: decided, not marked as in place.
- [ADR-029](ADR-029-tdd-test-framework.md) (Implemented) puts tests in three tiers, unit, regression (locked-in behavior) and work-in-progress, plus integration tests. In every service and app, each has its own folder, not beside the code. A hook, a script git runs for you, blocks a push, an upload of your changes, if unit or regression tests fail. It blocks on integration tests only when a database is available. ADR-029 does not mention end-to-end tests.
- [ADR-104](ADR-104-agent-process-economy.md) (Implemented) has contributors run one routine check script once, before the final commit of a task or pull request, a proposed change. It does not mention this record's scripts or rule.

We found no later record besides ADR-029 that changes it.

## For builders

> Trimmed in Sprint 149 for readability. Full earlier text: [ADR-014 at f32086f3](https://github.com/ravichavali/karmyq/blob/f32086f356330aef0b47aa94174efcb13e92f227/docs/adr/ADR-014-testing-strategy.md)

### Context

With 9 microservices, 2 frontends, and complex data flows, we needed a comprehensive testing strategy that catches bugs at the right level without duplicating effort.

### Decision

**Three-tier testing pyramid: Integration tests (API), E2E tests (UI workflows), Unit tests (business logic).**

#### 1. Integration Tests (API Level)

**Location**: `tests/integration/`
**Tool**: Custom test scripts + curl
**Scope**: Test each service's REST API

```bash
# Run all integration tests
npm run test:integration

# Test specific service
cd tests/integration && node test-auth-service.js
```

**Coverage**:
- ✅ Auth flows (login, signup, sessions)
- ✅ CRUD operations (communities, requests, matches)
- ✅ Authorization (RLS, multi-tenancy)
- ✅ Event publishing (Redis queue)

**Benefits**:
- Fast (~1-2 minutes for all services)
- No UI brittleness
- Tests actual HTTP endpoints
- Catches API contract breaks

#### 2. E2E Tests (Full Workflows)

**Web**: Playwright (`tests/e2e/`)
**Mobile**: Maestro (`apps/mobile/.maestro/`)

```bash
# Web E2E
npm run test:e2e

# Mobile E2E
maestro test apps/mobile/.maestro/
```

**Coverage**:
- ✅ Login/Registration flows
- ✅ Community browsing
- ✅ Request creation
- ✅ Match flows
- ✅ Profile management

**Benefits**:
- Tests actual user flows
- Catches integration issues
- Validates frontend-backend connection
- Slower (~3-5 minutes) but high confidence

#### 3. Unit Tests (Business Logic)

**Tool**: Jest + TypeScript
**Location**: `__tests__/` next to source files

```bash
# Run all unit tests
npm run test:unit

# Watch mode
npm run test:watch
```

**Coverage**:
- ✅ Validation schemas (Zod)
- ✅ Utility functions
- ✅ React components (Jest + RTL)
- ✅ Parser logic

**Benefits**:
- Fastest (seconds)
- Isolated testing
- Easy debugging
- High coverage (98%+ on business logic)

### Testing Before Commits

**Required**: Run full test suite before committing

```bash
# Windows
scripts\test-all.bat

# Mac/Linux
./scripts/test-all.sh
```

**Quick mode** for rapid iteration:
```bash
./scripts/test-local.sh quick  # ~30 seconds
```

### Consequences

#### Positive

- **Comprehensive**: Catches bugs at all levels
- **Fast Feedback**: Unit tests run in seconds
- **Confidence**: E2E tests validate real workflows
- **Regression Prevention**: Integration tests catch API breaks

#### Negative

- **Maintenance**: Three test suites to maintain
- **Time**: Full suite takes 5-10 minutes
- **Flakiness**: E2E tests can be brittle
- **Learning Curve**: Developers must know all tools

### Alternatives Considered

#### Alternative 1: E2E Only

- **Why rejected**: Too slow, brittle, hard to debug

#### Alternative 2: Unit Tests Only

- **Why rejected**: Misses integration issues, false confidence

#### Alternative 3: Manual Testing Only

- **Why rejected**: Doesn't scale, regressions inevitable

### References

- Testing guide: `docs/testing/LOCAL_TESTING.md`
- Mobile testing: `docs/testing/MOBILE_TESTING_GUIDE.md`
- Test scripts: `scripts/test-all.bat`, `scripts/test-local.sh`
- Integration tests: `tests/integration/`
- E2E tests: `tests/e2e/`
