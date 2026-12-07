# ADR-015: Observability Stack (Grafana/Loki/Prometheus)

**Date**: 2025-12-29
**Status**: Implemented
**Deciders**: Development Team
**Related**: infrastructure/docker/docker-compose.yml

## In plain words

We decided how the people who run Karmyq's servers, its operators, see what those servers are doing. Karmyq runs as many server programs. The record says we needed four things. They are one place for every program's logs (the notes each program writes), measurements of performance, dashboards (screens of charts) and alerts.

We chose four tools:

- Promtail collects each program's logs, labels them and sends them to Loki.
- Loki stores the logs so operators can search them.
- Prometheus collects each program's measurements, such as how long requests take, and keeps them over time.
- Grafana shows the logs and measurements on dashboards and sends alerts.

Why it matters: a request ID in the logs, a code for one request, lets an operator follow that request across programs. Operators can spot slow responses. The costs include three more programs to run, disk space, and two query languages to learn.

What it means for you: the record names no change for members.

Does it still hold? Yes: the record is marked Implemented, and no later record replaces any of the four tools.

- An amendment dated 2026-11-09 records that five services logged every successful database query, whatever the log setting. On the demo site, this crowded out useful log lines. It decided that such a query is logged only at the debug level, for detailed notes, which is silent by default. It also decided that values sent with a query are never logged.
- [ADR-049](ADR-049-error-visibility.md), Implemented, builds on it. It labels each logged error reply as the user's or the system's, and returns a request ID on every reply. It adds an error dashboard with five panels, and a reference number shown when a system error reaches a web app page. It changes none of the four tools.

## For builders

> Trimmed in Sprint 149 for readability. Full earlier text: [ADR-015 at f32086f3](https://github.com/ravichavali/karmyq/blob/f32086f356330aef0b47aa94174efcb13e92f227/docs/adr/ADR-015-observability-stack.md)

### Context

With 9 distributed microservices, we needed:
- Centralized logging (debug across services)
- Metrics collection (performance monitoring)
- Visualization (dashboards)
- Alerting (production issues)

### Decision

**Full observability stack: Grafana + Loki + Prometheus + Promtail.**

#### Architecture

```
┌─────────────────────────────────────────────┐
│            Grafana (Port 3011)              │
│         (Visualization + Dashboards)        │
└─────────────┬───────────────────────────────┘
              │
    ┌─────────┴─────────┐
    │                   │
┌───▼─────┐      ┌──────▼──────┐
│  Loki   │      │ Prometheus  │
│ (Logs)  │      │  (Metrics)  │
│  3100   │      │    9090     │
└───▲─────┘      └──────▲──────┘
    │                   │
┌───┴─────┐      ┌──────┴──────┐
│Promtail │      │Service /    │
│(Shipper)│      │metrics      │
└─────────┘      └─────────────┘
```

#### Components

**1. Loki (Port 3100)** - Log Aggregation
- Collects logs from all services
- Indexed by labels (service, level, request_id)
- Query with LogQL

**2. Promtail** - Log Shipper
- Scrapes Docker container logs
- Adds labels and metadata
- Ships to Loki

**3. Prometheus (Port 9090)** - Metrics
- Scrapes /metrics endpoints
- Time-series database
- Query with PromQL

**4. Grafana (Port 3011)** - Visualization
- Dashboards for logs + metrics
- Alerts and notifications
- Explore mode for ad-hoc queries

#### Service Instrumentation

**Logging:**
```typescript
import { logger } from '@karmyq/shared/utils/logger';

logger.info('Request processed', {
  requestId: req.id,
  userId: req.user.id,
  duration: Date.now() - startTime
});
```

**Metrics:**
```typescript
// Prometheus client
import prometheus from 'prom-client';

const requestDuration = new prometheus.Histogram({
  name: 'http_request_duration_ms',
  help: 'Duration of HTTP requests in ms',
  labelNames: ['method', 'route', 'status_code']
});
```

#### Access

- **Grafana UI**: http://localhost:3011
- **Prometheus UI**: http://localhost:9090
- **Loki API**: http://localhost:3100

### Consequences

#### Positive

- **Centralized Logs**: See all services in one place
- **Correlation**: Trace requests across services via requestId
- **Performance Monitoring**: Identify slow endpoints
- **Production Ready**: Alert on errors, high latency
- **Historical Analysis**: Query past metrics and logs

#### Negative

- **Resource Overhead**: 3 additional containers
- **Storage**: Logs and metrics consume disk
- **Learning Curve**: PromQL, LogQL syntax
- **Configuration**: Initial dashboard setup takes time

### Alternatives Considered

#### Alternative 1: Cloud Services (Datadog, New Relic)

- **Why rejected**: Cost prohibitive, vendor lock-in

#### Alternative 2: ELK Stack (Elasticsearch, Logstash, Kibana)

- **Why rejected**: Heavy resource usage, complex setup

#### Alternative 3: No Observability

- **Why rejected**: Debugging distributed systems impossible

### References

- Docker compose: `infrastructure/docker/docker-compose.yml`
- Grafana: http://localhost:3011
- Prometheus: http://localhost:9090
- Loki docs: https://grafana.com/docs/loki/
- Prometheus docs: https://prometheus.io/docs/

### Amendment — Sprint 139 BUG-082: routine query success logs at debug (2026-11-09)

Five services' database wrappers (auth, community, request, reputation, notification — `src/database/db.ts`) printed
`console.log('Executed query', { text, duration, rows })` for every successful query, whatever the configured level.
On the demo host that volume pushed useful lines out of the shipped logs.

**Decision:** a successful query is routine, so it is logged through the shared structured logger
(`createLogger('<service>')` from `@karmyq/shared/utils/logger`) at **debug**: silent at the default `info`, one JSON
record with the SQL text, duration and row count under `LOG_LEVEL=debug`. Parameter values are never logged. The
shared helper `logger.query()` is not used: it truncates SQL at 100 characters, emits two records when given a
duration and omits the row count. A failing query still rejects with its original error, which the route handler
logs; the wrappers' connection-failure and rollback-failure logs are unchanged, as is transaction behaviour. cleanup-service already followed this policy. No new environment variable, transport or
dependency. Gate: each service's `tests/regression/sprint-139-query-logging.test.ts` (real logger, faked pg).
