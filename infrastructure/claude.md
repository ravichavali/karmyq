# Infrastructure Directory

Docker orchestration, the PostgreSQL schema, nginx routing, and the observability stack.

```
docker/         compose files (dev, test, qa, staging, prod, observability) + registry
postgres/       init.sql (GENERATED), migrations/, seed data, seed/
nginx/          nginx.conf + karmyq.com vhosts + ssl.conf
observability/  grafana/, prometheus/, loki/
scripts/        server-side ops: backup-db, rollback, setup-server, renew_certs, setup_nginx
```

---

## ⚠️ `init.sql` is GENERATED — never hand-edit it

Its own header says so. The source of truth is the **migration chain**:

```
infrastructure/postgres/migrations/*.sql  ->  scripts/regenerate-init-sql.sh  ->  init.sql
```

83 migrations currently (the `schema_migrations` ledger in `init.sql` has 83 rows, re-counted 2027-01-02). Curated demo data lives separately in `postgres/seed-data.sql` and is
spliced into the artifact during regeneration. The generated schema deliberately carries **no
object ownership and no ACLs** — Postgres's docker-entrypoint runs it as `POSTGRES_USER`, which
therefore owns everything.

**To change the schema:** add a migration, run `scripts/regenerate-init-sql.sh`, commit both.
`tests/regression/sprint-120-init-sql-drift-gate.test.ts` asserts the two stay in sync, so editing
`init.sql` directly fails CI *and* gets overwritten on the next regeneration.

New migrations: guard with `IF NOT EXISTS`, respect schema ownership, and dry-run any data repair
before it touches real rows. The `migration-validator` agent reviews these before commit.

---

## Database schemas — 13 live + 1 reserved

Table counts are `CREATE TABLE` statements per schema in the generated `init.sql` (re-counted 2026-11-12).

| Schema | Tables | Owner service |
|---|---|---|
| `auth` | 16 | Auth (3001); `auth.platform_admins` holds the platform admin grants (ADR-105) |
| `communities` | 20 | Community (3002) |
| `requests` | 17 | Request (3003) |
| `reputation` | 13 | Reputation (3004) |
| `notifications` | 3 | Notification (3005) |
| `messaging` | 3 | Messaging (3006) |
| `social_graph` | 5 | Social-Graph (3010) |
| `feed` | 3 | Request (feed folded in — ADR-071) |
| `federation` | 12 | **RESERVED — no service reads it** ([ADR-093](../docs/adr/ADR-093-federation-schema-reserved.md)) |
| `governance` | 4 | community governance |
| `feedback` | 2 | interaction feedback |
| `provider` | 1 | provider profiles |
| `events` | 1 | event log |
| `inventory` | 3 | Request (3003): items, community shares and the borrow notification outbox |

**The schema is `communities`, plural — not `community`.** There is not one `community.` reference
in `init.sql`. Same trap family as the JWT `communities` field: the singular guess parses fine and
then finds nothing.

Two more renames that bite, because the obvious name is the wrong one:

| You'll guess | It's actually |
|---|---|
| `communities.memberships` | **`communities.members`** |
| `requests.offers` | **`requests.help_offers`** |

Core tables: `auth.users`, `auth.sessions`, `auth.refresh_tokens`, `auth.account_tokens` · `communities.communities`,
`communities.members`, `communities.settings`, `communities.norms` · `requests.help_requests`,
`requests.help_offers`, `requests.matches`, `requests.dibs`, `requests.feed_events` ·
`reputation.karma_records`, `reputation.trust_scores`, `reputation.badges` ·
`social_graph.trust_edges`, `social_graph.connections`, `social_graph.interaction_weights` ·
`messaging.conversations`, `messaging.messages` · `notifications.notifications`, `notifications.email_outbox`.

**RLS policies exist (26) but are not an isolation layer.** Services connect as a role that bypasses RLS, there is no
`FORCE ROW LEVEL SECURITY`, and `dbContextMiddleware` sets its context outside a transaction. A query without a
`community_id` filter sees every community's rows, so isolation is the SQL `WHERE` clause (BUG-116 in
`docs/BUGS.md`; gotcha `docs/gotchas/database-roles-bypass-rls-so-rls-is-not-an-isolation-proof.md`).

---

## Docker

```bash
cd infrastructure/docker

docker-compose up -d                      # full stack
docker-compose up -d postgres redis       # just the deps — what tests need
docker-compose up -d --build auth-service # rebuild one service
docker-compose logs -f auth-service
docker-compose down -v                    # ⚠️ destroys volumes; next up re-runs init.sql
```

**Healthchecks and `--wait`.** `auth-service` and `frontend` define compose healthchecks (BUG-036), so CI
waits with `docker compose up -d --wait --wait-timeout 300 <named services>` instead of sleeping. Name
the services: a bare `--wait` also waits on containers with no healthcheck and fails on one-shot
containers that exit (the test compose's `test-runner`). The frontend probe targets `$(hostname):3000`,
**not** loopback: Next.js standalone binds to `$HOSTNAME`, which Docker sets to the container id. Nothing
in the demo deploy waits on these healthchecks; they only report.

**Postgres readiness probes must pass `-h 127.0.0.1` (BUG-050).** On a fresh data directory the image's
entrypoint runs `init.sql` under a temporary server started with `listen_addresses=''`, so a bare
`pg_isready` (Unix socket) passes during init while TCP clients still get `ECONNREFUSED`. Probing TCP
makes the check wait for the real server, so a check that gates on a fresh init also needs a
`start_period` (60s here), or the failures during init count against `retries`.

Compose files are environment-specific: `docker-compose.yml` (dev), `.test.yml` (isolated test DB),
`.qa.yml`, `.staging.yml`, `.prod.yml`, `.observability.yml`. Images are `node:24-alpine`, gate-locked
to one major by [ADR-090](../docs/adr/ADR-090-container-runtime-floor.md) — a new service copied from
an old template with `node:18-alpine` fails that gate.

## nginx routing

A new service needs a `location ~ ^/api/{prefix}(/.*)?$` block in `nginx.conf`, and `proxy_pass`
**must strip `/api`**:

```nginx
proxy_pass http://your_service/{prefix}$1$is_args$args;
```

Changes take effect on the **next deploy** — or manually on the server: `sudo cp` + `nginx -t` +
reload. Note `/health` is not exposed through nginx; probe an `/api/...` route instead.

## Observability

`grafana/provisioning/` — `datasources/datasources.yml` plus four provisioned dashboards
(`service-overview`, `infrastructure`, `error-visibility`, `simulation-overview`) ·
`prometheus/prometheus.yml` (scrape config) · `loki/` (`loki-config.yml`, `promtail-config.yml`).
Brought up by `docker-compose.observability.yml`.

## Server ops (`infrastructure/scripts/`)

`backup-db.sh`, `rollback.sh`, `setup-server.sh`, `setup_nginx.sh`, `setup_prod.sh`,
`setup_env.sh`, `renew_certs.sh`. **Demo-server data operations use the DB user `karmyq_prod`.**
