# ADR-024: Synthetic User Simulation for Demo Environment
**Nav group**: infrastructure
**Nav order**: 250

**Status**: Implemented (amended Sprint 117 — hybrid deterministic baseline + ambient simulation)
**Date**: 2026-01-02 (amended 2026-07-02)
**Deciders**: Product Team
**Tags**: #demo #testing #automation

> **Sprint 117 amendment (2026-07-02).** The purely-continuous, purely-additive model below is
> superseded by a **hybrid**: a deterministic, age-aware *curated baseline* established by a single
> **guarded full reset**, on top of which ambient synthetic activity continues to evolve a mutable
> population. See "Sprint 117: Hybrid Baseline + Guarded Reset" at the end of this document. The
> original continuous-only vision is retained for historical context.

## In plain words

When the record was written, in January 2026, it decided to bring the demo site to life. Made-up accounts, run by a program called the simulation, would keep browsing, posting requests, offering help and messaging.

Why it matters: the record says seeded demo data goes stale and shows visitors no ongoing activity.

Its Sprint 117 amendment, dated 2026-07-02, replaced how the demo is refreshed. The record says activity alone left demo data that could not be reproduced. A guarded full reset now rebuilds a repeatable starting point of 36 people in six communities. Simulated activity continues on top.

What it means for you: demo visitors see that starting point plus newer simulated activity. For people running our servers, resets only preview by default. Applying one requires an explicit marker confirming the target is the demo, paused data-changing jobs, a completed verified backup, a lock and one all-or-nothing transaction. The reset clears all data except a short list the record names. It stops if a table is missing from its rules.

Does it still hold? The record is marked Implemented, amendment included. Its older status section still says Proposed. The record does not mark its four planned phases as built.
- [ADR-062](ADR-062-community-identity-idempotent-creation.md) (Implemented) made the simulation skip creating a community once it finds 50, fixing a limit that never worked. It also explicitly bars the simulation from acting as the accounts automated tests use.
- [ADR-099](ADR-099-inventories-and-directed-requests.md) (Implemented) says the reset also keeps the list of recognized skills, which this record's short list does not name.
- [ADR-103](ADR-103-authenticated-listings-and-simulation-containment.md) (Proposed) would switch off two simulated actions: nominations for community roles and the votes that confirm them.
- [ADR-055](ADR-055-trust-governance-architecture.md)'s later Sprint 142 amendment, marked deployed, records that both remain disabled.

We found no other later record that changes it.

## For builders

> Trimmed in Sprint 149 for readability. Full earlier text: [ADR-024 at f32086f3](https://github.com/ravichavali/karmyq/blob/f32086f356330aef0b47aa94174efcb13e92f227/docs/adr/ADR-024-synthetic-user-simulation.md)

### Context

Currently, production seeding creates static demo data (2000 users, 200 communities, historical requests/matches). While this provides initial data, it lacks the dynamic, living quality of a real platform:

- Demo data becomes stale over time
- No ongoing activity for potential users/investors to observe
- Missing realistic usage patterns and data maturation
- Manual effort required to refresh demo environment

#### Vision

Transform the production environment into a **living demo** with synthetic users that continuously perform realistic actions:
- 10-100 users "active" during business hours
- Realistic workflows: browse, create requests, offer help, message, complete matches
- Organic data growth: karma accumulation, message threads, community engagement
- Platform maturation: stress testing, bug detection, feature validation

### Decision

We will create a **Synthetic User Simulation System** that:

1. **Runs continuously** as a background service or scheduled task
2. **Simulates realistic user behavior** with configurable profiles
3. **Respects rate limits** by design (no special bypass needed)
4. **Grows organically** with new features (extensible architecture)
5. **Provides observability** through logs and metrics

### Architecture Options

#### Option 1: Dedicated Simulation Service (Recommended)

```
services/
  simulation-service/
    src/
      profiles/          # User behavior profiles
        active-helper.ts
        requester.ts
        browser.ts
        community-builder.ts
        social-user.ts
      workflows/         # Action sequences
        help-workflow.ts
        request-workflow.ts
        message-workflow.ts
      scheduler/         # Activity timing
        business-hours.ts
        session-manager.ts
      index.ts           # Main service loop
```

**Pros**:
- Containerized, runs alongside other services
- Easy to deploy and monitor
- Configurable via environment variables
- Can scale independently

**Cons**:
- Additional service to maintain
- Requires container orchestration

#### Option 2: Scheduled Scripts via Cron

```
scripts/
  simulate-user-activity.ts
  config/
    behavior-profiles.json
    workflow-weights.json
```

Run via cron: `0 * * * * /usr/local/bin/node simulate-user-activity.ts`

**Pros**:
- Simple deployment
- No new service required
- Easy to debug

**Cons**:
- Less control over timing
- Harder to maintain state across runs
- Limited observability

#### Option 3: Hybrid Approach

Scheduled scripts for major activities, lightweight service for real-time simulation.

### Implementation Strategy

#### Phase 1: Foundation (v1.0)
- **Goal**: Basic user simulation with 3 core workflows
- **Scope**:
  - 5 user behavior profiles
  - 3 workflows: browse, create request, offer help
  - Simple scheduling (hourly cron)
  - Basic logging
- **Duration**: ~2 weeks
- **Dependencies**: Completed production seeding

#### Phase 2: Realistic Behavior (v2.0)
- **Goal**: Lifelike user patterns
- **Scope**:
  - Business hours weighting (9am-9pm peak activity)
  - Session-based activity (5-30 minute sessions)
  - Message conversations with delays
  - Match completion workflows
- **Duration**: ~1 week
- **Dependencies**: Phase 1

#### Phase 3: Advanced Features (v3.0)
- **Goal**: Full ecosystem simulation
- **Scope**:
  - Community creation and management
  - Invitation workflows
  - Karma/reputation growth
  - A/B testing scenarios
  - Metrics dashboard
- **Duration**: ~2 weeks
- **Dependencies**: Phase 2

#### Phase 4: Self-Healing & Intelligence (v4.0)
- **Goal**: Autonomous, adaptive simulation
- **Scope**:
  - ML-based behavior adjustment
  - Automatic workflow creation for new features
  - Self-healing (restart on errors)
  - Performance optimization
- **Duration**: ~3 weeks
- **Dependencies**: Phase 3

### User Behavior Profiles

#### 1. Active Helper (30% of simulated users)
```typescript
{
  name: "Active Helper",
  frequency: "high",
  actions: {
    offerHelp: { weight: 0.6, avgPerSession: 3 },
    browseRequests: { weight: 0.8, avgPerSession: 5 },
    sendMessages: { weight: 0.7, avgPerSession: 4 },
    completeMatches: { weight: 0.5, avgPerSession: 2 },
    createRequests: { weight: 0.1, avgPerSession: 0.3 }
  },
  sessionDuration: { min: 15, max: 45, unit: "minutes" },
  responseTime: { min: 5, max: 30, unit: "minutes" }
}
```

#### 2. Requester (25% of simulated users)
```typescript
{
  name: "Requester",
  frequency: "medium",
  actions: {
    createRequests: { weight: 0.8, avgPerSession: 2 },
    acceptOffers: { weight: 0.6, avgPerSession: 1.5 },
    sendMessages: { weight: 0.5, avgPerSession: 3 },
    browseRequests: { weight: 0.3, avgPerSession: 2 },
    offerHelp: { weight: 0.1, avgPerSession: 0.2 }
  },
  sessionDuration: { min: 10, max: 30, unit: "minutes" },
  responseTime: { min: 30, max: 120, unit: "minutes" }
}
```

#### 3. Browser (25% of simulated users)
```typescript
{
  name: "Browser",
  frequency: "low",
  actions: {
    browseRequests: { weight: 0.9, avgPerSession: 10 },
    viewProfiles: { weight: 0.4, avgPerSession: 3 },
    offerHelp: { weight: 0.1, avgPerSession: 0.5 },
    createRequests: { weight: 0.05, avgPerSession: 0.1 }
  },
  sessionDuration: { min: 5, max: 15, unit: "minutes" },
  responseTime: { min: 60, max: 240, unit: "minutes" }
}
```

#### 4. Community Builder (10% of simulated users)
```typescript
{
  name: "Community Builder",
  frequency: "medium",
  actions: {
    createCommunities: { weight: 0.3, avgPerSession: 0.2 },
    inviteMembers: { weight: 0.6, avgPerSession: 5 },
    moderateContent: { weight: 0.4, avgPerSession: 2 },
    createRequests: { weight: 0.5, avgPerSession: 1 },
    offerHelp: { weight: 0.4, avgPerSession: 2 }
  },
  sessionDuration: { min: 20, max: 60, unit: "minutes" },
  responseTime: { min: 10, max: 60, unit: "minutes" }
}
```

#### 5. Social User (10% of simulated users)
```typescript
{
  name: "Social User",
  frequency: "high",
  actions: {
    sendMessages: { weight: 0.9, avgPerSession: 8 },
    browseRequests: { weight: 0.6, avgPerSession: 4 },
    viewProfiles: { weight: 0.7, avgPerSession: 6 },
    offerHelp: { weight: 0.3, avgPerSession: 1 },
    createRequests: { weight: 0.2, avgPerSession: 0.5 }
  },
  sessionDuration: { min: 15, max: 45, unit: "minutes" },
  responseTime: { min: 2, max: 15, unit: "minutes" }
}
```

### Example Workflow: Help Exchange

```typescript
async function simulateHelpWorkflow(user: SimulatedUser) {
  const session = new UserSession(user);

  // 1. Login
  await session.login();

  // 2. Browse dashboard
  await session.viewDashboard();
  await delay(random(5, 15, "seconds"));

  // 3. Browse requests
  const requests = await session.browseRequests({ limit: 5 });
  await delay(random(10, 30, "seconds"));

  // 4. Offer help (40% chance)
  if (Math.random() < 0.4 && requests.length > 0) {
    const request = pickRandom(requests);
    await session.offerHelp(request.id);
    await delay(random(5, 10, "seconds"));
  }

  // 5. Check messages
  const messages = await session.getMessages();
  await delay(random(5, 15, "seconds"));

  // 6. Reply to messages (30% chance per message)
  for (const msg of messages) {
    if (Math.random() < 0.3) {
      await session.sendMessage(msg.conversationId, generateReply(msg));
      await delay(random(10, 30, "seconds"));
    }
  }

  // 7. Complete a match (20% chance)
  const activeMatches = await session.getActiveMatches();
  if (Math.random() < 0.2 && activeMatches.length > 0) {
    const match = pickRandom(activeMatches);
    await session.completeMatch(match.id);
  }

  // 8. Logout
  await session.logout();
}
```

### Rate Limiting Strategy

**Design Principle**: Respect production rate limits by default

1. **Exponential Backoff**: On 429 errors, wait progressively longer
2. **Configurable Delays**: Minimum time between actions per user
3. **Session Throttling**: Limit concurrent active sessions
4. **Smart Scheduling**: Distribute activity throughout the day

```typescript
const rateLimitConfig = {
  minDelayBetweenActions: 2000, // ms
  maxConcurrentSessions: 20,
  backoffStrategy: "exponential",
  maxRetries: 3
};

async function executeAction(action: Action) {
  let retries = 0;
  while (retries < rateLimitConfig.maxRetries) {
    try {
      await action.execute();
      await delay(rateLimitConfig.minDelayBetweenActions);
      return;
    } catch (err) {
      if (err.status === 429) {
        const waitTime = Math.pow(2, retries) * 1000;
        await delay(waitTime);
        retries++;
      } else {
        throw err;
      }
    }
  }
}
```

### Extensibility

**Auto-Discovery of New Features**:
```typescript
// When new API endpoints are added, simulation automatically learns them
interface FeatureDetector {
  scanRoutes(): Promise<Route[]>;
  generateWorkflow(route: Route): Workflow;
  addToSimulation(workflow: Workflow): void;
}
```

**Plugin Architecture**:
```typescript
// Add custom behaviors without modifying core
interface SimulationPlugin {
  name: string;
  initialize(): Promise<void>;
  getUserActions(): Action[];
  onSessionStart(session: UserSession): void;
  onSessionEnd(session: UserSession): void;
}
```

### Monitoring & Observability

1. **Metrics**:
   - Active simulated users per hour
   - Actions performed per type
   - Error rates by action
   - Average session duration
   - Rate limit hits

2. **Logs**:
   - Structured JSON logs
   - Action traces with timing
   - Error details for debugging

3. **Dashboard** (Future):
   - Real-time activity visualization
   - Behavior profile distribution
   - System health metrics

### Configuration

```typescript
// config/simulation.json
{
  "enabled": true,
  "environment": "production",
  "schedule": {
    "type": "continuous", // or "cron"
    "businessHours": {
      "start": "09:00",
      "end": "21:00",
      "timezone": "America/Los_Angeles"
    }
  },
  "users": {
    "total": 100,
    "concurrentSessions": { "min": 10, "max": 50 },
    "profiles": {
      "activeHelper": 0.30,
      "requester": 0.25,
      "browser": 0.25,
      "communityBuilder": 0.10,
      "socialUser": 0.10
    }
  },
  "rateLimit": {
    "respectLimits": true,
    "minDelayMs": 2000,
    "maxRetries": 3
  }
}
```

### Consequences

#### Positive

- **Living Demo**: Platform always shows realistic, recent activity
- **Continuous Testing**: Catches bugs and performance issues early
- **Data Maturation**: Organic growth of karma, relationships, patterns
- **Feature Validation**: New features immediately tested with synthetic users
- **Investor Appeal**: Demonstrates active platform with real usage patterns
- **Load Testing**: Continuous stress testing in production-like conditions

#### Negative

- **Maintenance Overhead**: Simulation code must evolve with platform
- **Data Pollution**: Synthetic data mixed with potential real user data
- **Resource Usage**: Additional load on production infrastructure
- **Complexity**: Another system to monitor and debug

#### Mitigation

1. **Data Separation**: Tag all synthetic users clearly in database
2. **Resource Limits**: Cap concurrent sessions, respect rate limits
3. **Kill Switch**: Easy way to disable simulation if needed
4. **Gradual Rollout**: Start small (10 users), scale up over time

### Alternatives Considered

#### Alternative 1: Manual Demo Refresh
Periodically wipe and reseed production database.

**Rejected because**: High manual effort, loses historical data, disrupts demos

#### Alternative 2: Separate Demo Environment
Dedicated demo.karmyq.com with simulation.

**Rejected because**: Infrastructure cost, duplicated effort, data divergence

#### Alternative 3: Recorded Replay
Record real user sessions, replay them.

**Rejected because**: Privacy concerns, not adaptive to new features

### Related Decisions

- ADR-004: Microservices Event-Driven Architecture (provides foundation for simulation service)
- ADR-003: Multi-Tenant RLS Database Design (enables data isolation for synthetic users)

### Future Enhancements

1. **Machine Learning**: Learn from real user patterns to improve simulation
2. **Adversarial Testing**: Simulate edge cases and abuse scenarios
3. **A/B Testing**: Test feature variants with synthetic users
4. **Performance Benchmarking**: Track performance metrics over time
5. **Community Growth Simulation**: Model network effects and viral growth

### References

- [Synthetic Data Generation Best Practices](https://martinfowler.com/articles/synthetic-data.html)
- [Chaos Engineering Principles](https://principlesofchaos.org/)
- [Load Testing Strategies](https://www.thoughtworks.com/insights/blog/load-testing-strategies)

### Status

**Proposed** - Awaiting completion of:
1. Production seeding (in progress)
2. Database trigger fixes (in progress)
3. Initial production deployment validation

**Target Start**: After production environment is stable (estimated: Q1 2026)

**Last Updated**: 2026-01-02
**Next Review**: After production seeding completion

### Sprint 117: Hybrid Baseline + Guarded Reset (2026-07-02)

The continuous-only model produced fragile, non-reproducible demo state: topology drifted, the
narrative persona's story could not be reliably reproduced, and refreshing meant additive rehearsal
that layered new rows onto old ones. Sprint 117 replaces the refresh path with a **guarded full
reset to a deterministic curated baseline**, then lets ambient simulation continue.

**Decision:**

- A typed **manifest** is the authoritative source for a compact 36-person, six-community historical
  baseline. Historical UUIDs derive from semantic keys; every timestamp derives from one UTC reset
  anchor (relative ages `P3D`/`P12D`/`P45D`/`P120D`/`P179D`, never fixed calendar dates or a frozen
  clock).
- Completed trust/karma history is **not** hand-authored. The manifest declares completed exchanges;
  fixture-only pure functions rebuild trust edges and karma using the same math as production
  (`computeRawWeight`, `allocateKarma`), pinned by a cross-workspace equivalence test. Live event
  handlers are unchanged.
- The reset is **dry-run by default**. A destructive apply requires an explicit demo fingerprint
  (`DEMO_RESET_MARKER`), paused mutation jobs, a completed verified backup, an advisory lock, and one
  PostgreSQL transaction. Table coverage is derived from the catalog and fails closed on schema drift;
  only migration/schema/UI-catalog rows and `federation.local_instance` are preserved.
- The narrative persona (Maria Reyes) is synthetic, active, member-only (never admin), and — with her
  helper, the provider, and every story dependency — excluded from the ambient simulator actor pool.
- Live Maria stories are created through ordinary APIs, verified by authoritative privacy-scoped
  readback, and rotated explicitly before their request TTL becomes unsafe. Health is read-only;
  rotation replaces only finite live stories and never triggers a reset.

**Alternatives rejected:**

- *Opaque manual SQL reset* — cannot guarantee fingerprint/backup/lock/transaction/coverage, and the
  legacy `truncate-database.sql` disabled constraints and used a stale table list.
- *API-only replay of all history* — ordinary APIs cannot express historical time, so trust aging and
  designed-to-forget lanes could not be reproduced. Historical source rows are loaded directly; only
  the live finite stories go through ordinary APIs, which remain the completion authority.
- *Purely continuous simulation* (the original vision) — non-reproducible and unable to guarantee the
  narrative persona's rich relationship floor.
