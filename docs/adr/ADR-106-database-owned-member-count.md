# ADR-106: Database-Owned Community Member Count
**Nav group**: community-scale
**Nav order**: 70

**Date**: 2026-11-19
**Status**: Implemented (Sprint 144, v11.117.0; deployed 2026-11-23); Sprint 147 amendment Implemented (#344 `d00212f8`, v11.120.0, deployed 2026-12-02)
**Amended**: 2026-12-31 (Sprint 163): every admission holds the community row lock from before its member write, so the cap and the join rule it follows are the ones in force; see the amendment at the end
**Amended**: 2026-12-11 (Sprint 152): status reconciled with the code; evidence in the status line and in `docs/superpowers/research/2026-12-11-adr-accuracy-audit.md`
**Sprint**: 144 (BUG-103, with BUG-104 and BUG-105 on the same staff-write surface)
**Deciders**: Maintainer (trigger ownership, the column guard, the recount write and this ADR number, allocated
2026-11-19); Claude (implementation)
**Related**: [ADR-102](ADR-102-live-membership-authorization.md) (authorization reads live membership),
[ADR-062](ADR-062-community-identity-idempotent-creation.md) (the duplicate-create join),
[ADR-018](ADR-018-community-splitting-mechanics.md) (fission/fusion), [ADR-087](ADR-087-one-seed-path-init-sql-regeneration.md)
(init.sql is generated), BUG-103, BUG-106

**Deployment evidence**: [PR #341](https://github.com/ravichavali/karmyq/pull/341), squash
`71773476`; [CI/CD 45066293676, attempt 2](https://github.com/ravichavali/karmyq/actions/runs/45066293676/attempts/2)
passed 14/14 jobs. The deploy log records `20261119-community-member-count-trigger.sql` applied with
`COMMIT` (one migration) and all nine service health checks passing on 2026-11-23. This record uses
the existing deploy log; no new demo database read or write was performed.

## In plain words

We decided that the database owns the number of members a community shows. A trigger, a database rule that runs by itself when members join, leave or change status, is the only writer of that number. A second rule ignores every other write to it. Why: the record says five code paths in two services adjusted the count by hand, and staff approval never counted at all. Two earlier recounts did not stop the drift. People see this count. The community page shows how many neighbours there are and how much room is left, and Join is disabled when the community is full.

The record also decided that capacity is re-checked after each admission is written. If the community is full, the member write and the count roll back together. Operators repair counts only through one recount function.

What it means for you: the count follows the real number of active members, and a full community refuses a new member.

Does it still hold? The record is marked Implemented (Sprint 144, deployed 2026-11-23). It kept one consent exception that it calls decision 10: an admin could add any user directly, with no action from that person. Its Sprint 147 amendment is marked Implemented. It retired that exception, so the admin add answers with an error. People now enter only through their own action. That means a join, an approved join request, an accepted invitation, or creating a public community that already exists, which joins it ([ADR-062](ADR-062-community-identity-idempotent-creation.md)). [ADR-102](ADR-102-live-membership-authorization.md), dated earlier, says access decisions read current membership. This record leaves that unchanged. A Sprint 163 amendment makes each admission hold the community's row while it decides, so a founder's change at the same moment counts fully or not at all. [ADR-030](ADR-030-community-configuration-system.md) says where the rule is kept.

## For builders

> Trimmed in Sprint 149 for readability. Full earlier text: [ADR-106 at f32086f3](https://github.com/ravichavali/karmyq/blob/f32086f356330aef0b47aa94174efcb13e92f227/docs/adr/ADR-106-database-owned-member-count.md)

### Context

`communities.communities.current_members` is a cache of the number of active `communities.members` rows. People see
it: the community hero shows "N neighbours · room for M more" and disables Join when the community is full. Join
also reads it as the capacity check.

Five code paths in two services adjusted it by hand:

- join (`+1`);
- staff direct-add (`+1`);
- DELETE (`−1`);
- the duplicate-create join (`+1`);
- social-graph's invitation accept (`+1`, even when its `ON CONFLICT DO NOTHING` insert was a no-op).

Staff approval (`PUT … {status:'active'}`) never counted at all (BUG-103). Two migrations had already recounted
the column (Sprint 86, Sprint 97), and the drift kept coming back because every writer had to remember the
arithmetic.

Capacity was not atomic either. Join read the count outside the transaction that wrote the member row, so two
concurrent joins could both pass, and approval ignored capacity entirely. Community-service's CONTEXT claimed that
capacity "cannot be bypassed in code (database constraint)". No such constraint existed.

### Decision

**The database owns the column. Application code never writes it.**

#### 1. A sync trigger is the only writer

`communities.sync_current_members()` runs on `communities.members`:

- `AFTER INSERT OR DELETE`;
- `AFTER UPDATE OF status, community_id`, with a `WHEN` clause that skips a row whose status and community did not
  change. A role-only update (a governance grant, a staff role change) does not fire it.

It applies the row's active-delta, `(NEW is active ? +1 : 0) − (OLD is active ? 1 : 0)`, to that row's one
community. A `NULL` status is not active. It never clamps: a negative count would expose a bug instead of hiding it.

**Membership rows never move between communities.** The function raises `check_violation` on a `community_id`
change. No writer does that today (fission and fusion insert new rows), so every row firing touches at most one
community row. One statement that changes member rows in several communities still locks those community rows in
the order it scans them: for example a user deletion cascading through `members_user_id_fkey`. Two such statements
running concurrently can deadlock, and PostgreSQL then aborts one of them. No product path issues such a statement.
The only multi-community member deletion is the simulation's curated reset, and it runs as one transaction.

#### 2. A column guard ignores every other write

`communities.guard_current_members()` is a `BEFORE INSERT OR UPDATE OF current_members` trigger on
`communities.communities`:

- on INSERT, it forces `NEW.current_members := 0`, which is always true for a community with no member rows yet;
- on UPDATE, it keeps `OLD.current_members` unless the transaction-local setting `karmyq.member_count_sync` is `'on'`.

The guard exists because of the deploy window. `scripts/deploy.sh` applies migrations (`:154`) before it restarts
the services (`:225`), and a failed image build (`:208-219`) or a rollback leaves old binaries serving with the
trigger installed. Without the guard, an old join would do the trigger's `+1` and its own `+1`. With it, every old
`±1` is a no-op and the count stays exact whichever binaries are running.

#### 3. Flag discipline

The sync function and the recount function set `karmyq.member_count_sync` to `'on'` only around their own
`UPDATE`, and restore the prior value before returning. Leaving it on would let a later application write in the
same transaction (old join code's `+1` after its member INSERT) through the guard.

#### 4. Recount, and the only repair path

`communities.recount_current_members(p_community_id uuid DEFAULT NULL)` takes `SHARE ROW EXCLUSIVE` on
`communities.members`, which fences member writers for the rest of the caller's transaction. It then sets every
drifted count, or the named community's count, to its active-row count, and returns the number of rows it changed.
The migration runs it once. This is the third repair and the one authorized demo write; a rerun changes no row.
Operators repair only through this function. A direct `UPDATE` of the column is ignored by the guard.

#### 5. Capacity is re-checked after the write

`services/community-service/src/database/memberCapacity.ts` exports `assertWithinCapacity(q, communityId)`. Every
admitting path runs it **after** its member write, on the same `withTransaction` client:

- join to `active` (including a `left` rejoin);
- staff add (retired in Sprint 147; see the amendment below);
- staff PUT approve;
- the duplicate-create join.

It throws `CommunityFullError` when `current_members > max_members`, so `withTransaction` rolls the member write
and the trigger's increment back together, and the route answers 400 `COMMUNITY_FULL`. No new lock is needed. The
trigger's `UPDATE` holds the community row lock until commit, so concurrent admitters serialize on it, and under
READ COMMITTED the second one re-reads the first one's committed count. Lock order stays member row(s) → that one
community row everywhere. The pre-write "is it full?" read stays as a friendly early refusal; the post-check is
authoritative.

#### The migration

`infrastructure/postgres/migrations/20261119-community-member-count-trigger.sql` has no top-level
`BEGIN`/`COMMIT`/`LOCK`, because the two appliers disagree on transaction wrapping. The functions are top-level
`CREATE OR REPLACE`. Trigger installation and the recount are one `DO` block that sets `lock_timeout` to 10 s and
takes `ACCESS EXCLUSIVE` on members, then communities, up front. Taking the weaker lock first and upgrading for
`DROP TRIGGER` would deadlock against an old-binary DELETE or PUT that holds `FOR UPDATE` row locks and then asks
for `ROW EXCLUSIVE` (found by the migration-validator review). A busy table fails the migration, and the deploy
rolls back, instead of stalling it.

### Alternatives rejected

- **Fix each writer in the application.** That was tried twice (Sprints 86 and 97). Five writers in two services,
  plus every future one and every old binary, would each have to stay correct.
- **Capacity inside the trigger.** It would make fusion fail where it succeeds today (`fusionService.ts` has no
  capacity check, so a merged community can exceed `max_members`). That is a behavior change nobody decided.
- **Reorder `deploy.sh`** to restart before migrating. It only shrinks the window. A failed build and a rollback
  still leave old code with new schema.
- **Accept the window.** The count is user-visible and gates Join. A week of double counting after a failed build
  is a real bug.
- **A CHECK constraint** (`current_members <= max_members`). It does not keep the count true, it fails fusion, and
  a drifted count would turn into errors on unrelated writes.

### Consequences

- **Fixtures cannot set counts.** A test that needs a count, or a full community, creates the active rows or lowers
  `max_members`. The one deliberate corruption (the Sprint 134 L2 health test, which proves that health metrics read
  live rows rather than the cache) writes through the flag on one client in one transaction.
- **Operators repair only through `communities.recount_current_members()`.** Measuring demo drift
  (`scripts/audit-demo-data.sql` query 1) is a separate, authorized read.
- **Fission and fusion keep their recompute statements** (D7). They do not set the flag, so the guard turns them
  into no-ops; the trigger has already produced the same value. Removing them, and their two regression tests, is
  deferred.
- **The flag is a correctness fence, not a privilege boundary.** Any session that can run SQL can set it, and that
  session could already write any column.
- **The triggers run as the invoking role** (no `SECURITY DEFINER`). That is the same exposure as the application
  `UPDATE` they replace, and every service shares one database role. If a future role is subject to RLS on
  `communities.communities`, the `community_isolation` policy could silently filter the trigger's `UPDATE` and leave a
  count stale; such a role needs a policy that admits the sync, or the function needs a reviewed `SECURITY DEFINER`.
- **Staff direct-add stays a documented consent exception** (decision 10). It still activates a user directly and is
  admin-only and API-only. The consent gap is BUG-107. (Retired in Sprint 147: the route answers 410; see the
  amendment below.)
- **BUG-106 is out of scope.** Invitation accept loses only its manual increment. It still ignores capacity and
  silently no-ops on an existing row. (Sprint 145 fixed BUG-106, deployed in v11.118.0 on 2026-11-24. It
  uses this ADR's trigger and the same post-write capacity check, on social-graph's own transaction client; see the
  social-graph `CONTEXT.md`.)
- **A static gate** (`tests/regression/sprint-144-no-member-count-deltas.test.ts`) keeps self-referential
  arithmetic on the column out of `services/*/src`, `apps/*/src` and `packages/*/src`. With the guard such arithmetic
  would already be a no-op, so the gate is hygiene: it stops dead code from misleading the next reader.

### The rule

**Never write `communities.communities.current_members`.** Insert, update or delete `communities.members` rows; the
database counts them. Read the count for display and for the early refusal, and run `assertWithinCapacity` after any
write that admits someone.

### Amendment (Sprint 147, 2026-12-01): decision 10 retired — staff direct-add is gone (BUG-107)

**Status**: Implemented (#344 `d00212f8`, v11.120.0, deployed 2026-12-02) · **Decision**: maintainer, 2026-12-01: "retire direct-add with 410; migrate fixtures and
race coverage to supported admission paths"

Decision 10 kept staff direct-add (`POST /communities/:communityId/members`) as a documented consent exception:
an admin could activate any user with no action from that person. That exception is withdrawn. The route stays
mounted behind authentication as a tombstone. Every authenticated UUID caller, admin or not, with any body or
community path, gets 410 `MEMBER_DIRECT_ADD_RETIRED`. The handler runs no SQL, opens no transaction and
publishes no event. A missing or non-UUID caller is 401. People now enter only through their own action:

- a join (public), or a join request that staff approve (private);
- accepting a member's invitation;
- a duplicate-create join of an existing public community.

**Capacity paths.** Decision 5's list of admitting paths loses "staff add". The paths that run
`assertWithinCapacity` (or, for acceptance, the same post-write check on social-graph's client) after their member
write are: join to `active` (including a `left` rejoin), staff PUT approve, the duplicate-create join and
invitation acceptance. The trigger, the column guard, the recount function and the lock order are unchanged.

The test fixtures now enroll people by real invitation acceptance (`tests/fixtures/index.ts`
`CommunityFactory.addMember`), and the Sprint 145 last-slot races drop the staff-add pair. The original decision text
above stays as the historical record.

### Amendment: the admission lock (Sprint 163, 2026-12-31)

Decision 5 said that no new lock is needed, because the trigger's `UPDATE` locks the community. That holds the count
together, but not the rule: a join read `access_type` and `status` before its write, so a founder who closed the
community or lowered the cap in between could still get an active member. Every admitting path now takes the lock itself:

1. Lock the member rows it changes, then the community `FOR NO KEY UPDATE`, then its config row if it writes one. Read
   `status`, `access_type` and `max_members` from the locked row, write the member, and run the same post-write check.
   This covers joins and rejoins, staff approval, the duplicate-create join and social-graph's invitation acceptance.
2. A new person has no member row to lock, so the join starts at the community. If someone else inserts the row first,
   it can't be locked behind the community without reversing the order. The transaction rolls back and starts again from
   the member row, three times at most, then answers 503 `ADMISSION_RETRY`. A deadlock gives the same answer.
3. The founder's save locks the community, reads the founder's live role with a plain read on the same client, then
   locks the config row. It never locks a member row there: a departure holds its member row and waits for the community,
   so that would deadlock.
4. A split, a merge and a change of settings need an admin. They lock that admin's member row `FOR SHARE` before the
   community (`holdAdminRole`), so a demotion or a departure waits for them. The community lock doesn't hold a role: a
   change of role alone never touches the community row.
5. `FOR NO KEY UPDATE`, not `FOR UPDATE`: it blocks every writer of the row, the count trigger included, and still lets
   foreign-key checks through. A trust-evolution step holds a config row while its log insert checks the community.

Split children take the parent's cap and join rule, and a merged community takes community A's. A split locks the parent
and a merge locks both communities in id order, each after the caller's member row, so a founder's save or a join that
crosses one is wholly before it or after it. A split takes its proposal row before these; a merge takes it after them. Neither checks the cap: one that starts over it keeps everyone
and admits nobody until there is room.
