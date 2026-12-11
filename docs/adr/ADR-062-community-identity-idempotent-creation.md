# ADR-062: Community Identity & Idempotent Creation
**Nav group**: community-scale
**Nav order**: 60

**Status**: Implemented
**Date**: 2026-05-30
**Sprint**: 77

---

## In plain words

We decided that a community is identified by its name and its location, ignoring capital letters and spaces at either end. Two active communities cannot share both. Why: the record says the demo database held 707 communities under about 23 names, so every community looked nearly empty.

Creating a community that already exists now works as a join. For a public community, you are added and shown the existing one. For a private one, you are not added and you are told approval is required. A one-time repair merged the duplicates into the oldest copy, moving members and requests before deleting the duplicate communities. Some links among the duplicates were dropped. A database rule now blocks new duplicates among active communities.

What it means for you: if you create a community that exists, you may land in it instead. You cannot make a second active one with the same name in the same place.

Does it still hold? Yes, with changes. The record is marked Implemented. Its Sprint 145 amendment, dated 2026-11-23, changed the public join, and the record says it was deployed on 2026-11-24. A new or former member is admitted as an ordinary member. Someone already active changes nothing. A pending member gets a conflict error. Someone inactive needs community staff to restore them. [ADR-106](ADR-106-database-owned-member-count.md), dated later, took over the member count, which the join-if-exists rule (decision 2) bumped by hand. It also decided that a full community refuses a join. Its Accepted Sprint 147 amendment still lists this join as a way in. [ADR-102](ADR-102-live-membership-authorization.md), also later, says access checks use current membership. It does not mention these joins and leaves their rules unchanged.

## For builders

> Trimmed in Sprint 149 for readability. Full earlier text: [ADR-062 at f32086f3](https://github.com/ravichavali/karmyq/blob/f32086f356330aef0b47aa94174efcb13e92f227/docs/adr/ADR-062-community-identity-idempotent-creation.md)

### Context

The demo database accumulated **707 communities across only ~23 distinct names** (697 duplicates; "PDX Service Providers Network" appeared 78 times). 3,047 memberships and 1,410 request-links were scattered across these duplicates, so every community looked nearly empty even though aggregate coverage was healthy (500 sim users, 0 without a community, 499/500 created requests). The demo *looked* dead purely because of fragmentation.

Two code-level root causes:

1. **`POST /communities` was non-idempotent.** The route blindly `INSERT`ed a new row on every call. The simulation draws community names from ~23 fixed templates, so every sim "create community" action minted another duplicate of a template.
2. **The simulation's create-community cap was dead code.** The workflow fetched `discoverCommunities({ limit: 11 })` and then checked `existing.length >= 15` — unreachable, so the cap never fired.

A third, smaller issue: the e2e/integration fixture accounts (`@karmyq.test`) could in principle be drawn into the sim actor pool and have workflows run against them, corrupting their state.

### Decision

#### 1. Community identity = case-insensitive (name, location)

A community's **identity** is the pair `(LOWER(TRIM(name)), LOWER(TRIM(COALESCE(location, ''))))`. Location is part of the key because two genuinely different communities may share a name in different cities; a null/absent location coalesces to `''`. The fixed sim templates have constant name+location, so their duplicates collapse to one identity.

#### 2. Idempotent `POST /communities` (join-if-exists)

Before inserting, the route looks up an **active** community by identity key (ordered `created_at ASC, id ASC` so it resolves to the canonical/oldest row):

- **Found (public):** upsert the caller into `communities.members` (`ON CONFLICT DO NOTHING`), bump `current_members` only if a row was inserted, refresh the JWT, and return the existing community with `existing: true`, HTTP `200`.
- **Found (private):** do not auto-join; return the existing community with `existing: true`, `joined: false`, and an approval-required message.
- **Not found:** fall through to the normal create path; return `existing: false`, HTTP `201`.

#### 3. Partial unique index enforces one active community per identity

A unique index on the same identity expression (decision 1), created by `infrastructure/postgres/migrations/20260530-community-dedup.sql` as `idx_communities_identity_active`.

The index is **partial on `status = 'active'`** so archived / split / fused communities keep their (now-inactive) names and identities remain re-creatable.

#### 4. One-time de-duplication repair (re-parent before delete)

A one-time migration (`infrastructure/postgres/migrations/20260530-community-dedup.sql`) collapses existing duplicates:

1. Build a `canonical_map(dup_id → canonical_id)` per identity group; the **oldest** row (lowest `created_at`, tie lowest `id`) survives.
2. **Re-parent before delete.** Nearly every `community_id` FK is `ON DELETE CASCADE`, so deleting a duplicate first would cascade away its members/requests/trust edges. Children are re-parented onto the canonical id first.
3. **FK discovery is catalog-driven** (`pg_constraint`), not a hard-coded table list. For single-FK child tables, rows are re-parented with collision-safe handling: where a UNIQUE index involves the FK column, colliding rows are deleted before the `UPDATE` (this also correctly handles the 1:1 tables `community_configs` / `community_trust_scores` — keep canonical, drop duplicates).
4. **Relationship tables with ≥2 FKs to communities** (`community_links`, `community_trust_edges`, `fusion_proposals`, `split_proposals`) couple their community columns with CHECK (`a <> b`), ordering, or composite-unique constraints. Re-parenting their columns independently would create self-references and violate those constraints, and the rows are themselves inter-duplicate sim artifacts — so any row referencing a duplicate in *any* community column is deleted (`community_trust_edges` is a recomputable aggregate).
5. Recompute `current_members` on survivors, delete the now-empty duplicates, create the partial unique index.

The script runs in one transaction with a `\if :dryrun` ROLLBACK/COMMIT guard so it can be dry-run (printing per-table re-parent/delete counts) before being committed for real.

#### 5. Exclude e2e fixtures from the sim actor pool

The actor-pool query selects only `@test.karmyq.com` sim users and **explicitly excludes `@karmyq.test`** fixtures (`SIM_ACTOR_POOL_FILTER` in `db-user-loader.ts`). The positive domain filter already excluded them; the explicit `NOT LIKE` is defense-in-depth.

#### 6. Fix the simulation cap

The unreachable `limit:11`/`>=15` check is replaced with a coherent `MAX_COMMUNITIES = 50` bound (fetch `limit: MAX_COMMUNITIES + 1`, skip when `>= MAX_COMMUNITIES`). With idempotent creation, runaway duplication is impossible regardless; the cap just bounds churn.

### Consequences

- **Positive:** Communities consolidate — membership and activity concentrate on one row per identity, so the demo reflects real coverage. Creation is safe to retry; the unique index prevents regression.
- **Behavioral change:** `POST /communities` may now return `200` + `existing: true` (joined an existing community) instead of always `201`. Clients should read the `existing` flag rather than assuming a new row was created.
- **Trade-off:** Two communities can no longer share a name in the same location while both active. This is intended (it is the identity definition); different locations remain distinct.
- **Data note:** Inter-duplicate relationship rows (sister links, community-trust aggregates, fusion/fission proposals among duplicates) are dropped rather than re-parented. `community_trust_edges` is recomputed by the trust pipeline; the others were sim artifacts.

### Amendment — Sprint 145 BUG-108: the join follows the caller's membership (2026-11-23)

Decision 2's public join-if-exists branch no longer upserts with `ON CONFLICT DO NOTHING` and reports every
outcome as `joined: true`. Inside the join transaction it locks the caller's membership row, re-reads the community's
status and access on the same client, and classifies the row:

- **No row**: insert an active ordinary member. **Left**: rejoin as an ordinary member (role, request message and
  join time reset). Both are admissions: the ADR-106 trigger moves the stored count, and capacity is re-checked on
  the same client after the write (400 `COMMUNITY_FULL` rolls the write back).
- **Active**: idempotent success with no write. The caller keeps their role and join time, and no capacity check
  runs, even when the community is full.
- **Pending**: 409 `CONFLICT`. **Inactive, NULL or any other stored status**: 409
  `MEMBERSHIP_RESTORE_REQUIRES_STAFF`. A lost insert race locks the winning row and re-reads the community before
  classifying it, so the two community rules below apply to it as well.
- **Community no longer active**: 400 `COMMUNITY_INACTIVE`. **Community now private**: any tentative write rolls back
  and the decision-2 private pointer is returned. Deadlock or serialization failure: 503 `ADMISSION_RETRY`.

After commit, the refreshed token must list the community. Otherwise the route answers 409 `MEMBERSHIP_CHANGED` with
no token, and the old fallback that invented role `member` is gone. Decision 2's "bump `current_members`" wording
predates [ADR-106](ADR-106-database-owned-member-count.md): the database trigger owns the count. The historical
migration and data evidence above is unchanged.

**Deployed** in v11.118.0 on 2026-11-24 ([PR #342](https://github.com/ravichavali/karmyq/pull/342)). The amendment
needed no migration.

### Related

- [ADR-001](ADR-001-postgresql-schemas.md): PostgreSQL Schemas
- [ADR-004](ADR-004-microservices-event-driven.md): Microservices + Event-Driven
