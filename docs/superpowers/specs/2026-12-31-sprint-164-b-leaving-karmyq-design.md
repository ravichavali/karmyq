# Sprint 164 PR B: Leaving Karmyq — Design Spec

**Date:** 2026-12-31
**Status:** Draft for planning review round 1
**Version:** derived from live master at merge time
**Planning branch:** `docs/sprint-164-basics-and-safety` → **Sprint branch:** `feature/sprint-164-leaving-karmyq`
**Base:** live master after PR A has merged and deployed

---

## Overview

A member can leave a community but cannot leave Karmyq. There is no way to delete an account, and the account cannot simply be removed: 31 foreign keys to `auth.users` would refuse it, and many more would cascade and take other people's records with it, such as the endorsements someone gave.

This PR lets a member delete their own account. Their name, contact details, words and settings are erased, every device is signed out, and what they had open is closed. Help they completed stays under "A former member", so nobody else's karma or history changes.

### Core Principle: What was yours goes; what happened between people stays

The person is erased. The fact that a neighbor was helped is not, because it belongs to the neighbor too. This extends ADR-069, which already forgets words and keeps the fact of the exchange.

## Sprint 164 arc

PR A (merged first) supplies `sessions_valid_from`, `actor_id`, the cancellation notice and the account page. PR C can be built in parallel with this one.

## Decisions

Settled by the maintainer on 2026-12-31: name, contact details and messages are erased at once; completed help stays under "a former member", so other people's karma holds.

Planning defaults, open to the maintainer's change:

| # | Default | Why |
| --- | --- | --- |
| B1 | No waiting period and no undo. The page says so and asks for the password. | "At once" was the choice, and a hidden copy kept for undo would make it untrue. |
| B2 | The only admin of a community with other active members must hand over first. A community whose only active member is leaving is archived. | A community must never be left without an admin (`staffTransitions.ts`, `LAST_ADMIN`), and a person alone must not be trapped by that rule. |
| B3 | Exchanges in progress are cancelled, and the other person is told that the exchange was cancelled. | Refusing to let someone leave until every exchange is finished could trap a person who needs to go. |
| B4 | The last platform admin cannot delete their account. | PR C sends some private notes to platform admins. Grants are operator SQL only (ADR-105). |
| B5 | A private note already sent to a community's admins stays until its own end date, without the writer's name (PR C). | A concern about someone else's safety shouldn't vanish because the person who raised it left. |

---

## Data Model

One migration, `20261231-account-deletion.sql` (renamed to the build date), under the same rules as A's.

| Object | Shape |
| --- | --- |
| `auth.users` | Add `deleted_at timestamptz`. |
| `auth.account_deletions` | `user_id` (primary key, FK), `requested_at`, `steps_done text[]`, `finish_after`, `finished_at`, `last_error` (a code). Classified `reset` in `tablePolicy.ts`. |

**The user row stays** and becomes: `name = 'A former member'`, `email = '<id>@deleted.invalid'`, a `password_hash` no password can match, `deleted_at = now()`, `sessions_valid_from = 'infinity'`, and NULL for `bio`, `avatar_url`, `invited_by`, `federated_id` and `email_confirmed_at`, with every sharing flag off. Because every reader joins `auth.users` for a name, "A former member" appears everywhere with no reader changed. The address is free at once: signing up with it again makes a new, unconnected account.

### What happens to each kind of record

The build turns this table into one typed inventory in `auth-service` that the erasure reads, so the list and the behavior cannot drift.

| Records | What happens |
| --- | --- |
| Sessions, refresh tokens, account tokens, push tokens, email outbox, notification settings, feed settings and dismissals, interests, skills listed, privacy settings, request preferences, their trust settings and their history, social-distance cache, inviter statistics, platform-admin grant, federation mapping | Deleted |
| Founding-circle notes sent from the same address | Deleted, matched on `lower(email)`, **only if the address was confirmed**; otherwise the page explains how to ask |
| Memberships | `left`, role `member`, the join message cleared; the row stays for counts and history |
| Asks never matched | Deleted, as retention does |
| Asks with a completed exchange | Title, description and details become `[forgotten]`, exactly as `memoryRetentionJob.ts` writes them |
| Exchanges proposed or in progress | Closed or cancelled through the same rules as today's routes |
| Standing offers, provider offers, pending dibs | Withdrawn or expired; free text cleared |
| Provider profile, rate cards, ride details, collective membership | Profile inactive with its name and text cleared; the rest deleted. Reviews **of** the profile keep their stars and lose their text |
| Messages they sent | Content becomes `[forgotten]`. Messages sent **to** them stay the other person's and follow normal retention |
| Ratings and provider reviews they gave | The number stays, the comment is cleared. Comments **about** them are cleared too |
| Skill endorsements | Those they received go with their skills. Those they gave stay, given by "A former member" |
| Karma records, completed matches, votes already cast, norm approvals, accepted norms | Kept. None holds personal words; norms belong to the community |
| Connections and trust ties | Deleted, so no graph, path or hint runs through a former member |
| Group activities they organized | Open ones are cancelled; title, description and place cleared. Their sign-ups are removed through the counted path |
| Shared items | Deleted when nobody ever asked to borrow them; otherwise unavailable, with name and description cleared. The borrow outbox payload is cleared |
| Open nominations, unvoted proposals | Nominations of or by them are withdrawn. A split or merge proposal stays with its community |
| Invitations | Unused codes stop working and are deleted; the inviter's note is cleared on used ones |
| Other people's notices that name them | Deleted by `data.actor_id`. Older notices without it are matched by the exchanges and asks they were part of |
| Emergency radio enrollment | Already revoked by the `members_emergency_revoke` trigger when a membership ends |

**The gate that keeps this true:** an integration test reads the catalog for every foreign key to `auth.users` and a named list of person columns without one (for example `founding_circle_submissions.email`, `notifications.data`, `federated_users.local_id`), and fails on any the inventory doesn't classify as delete, clear or keep with a reason. A second test creates a member with a row in every classified table, deletes the account, and searches every text and JSON column of every managed schema for the member's name, address and the unique words planted in each. The positive half finds them all before the deletion, so an empty search cannot pass.

---

## API Endpoints

| Method and path | Auth | Body | Answer |
| --- | --- | --- | --- |
| `GET /auth/account/leaving` | member | | What leaving will do for this member now: communities to hand over, communities that will be archived, exchanges to be cancelled, open asks and offers to be closed |
| `DELETE /auth/account` | member | `password` | 200 when the account is closed; 401 `WRONG_PASSWORD`; 409 `HAND_OVER_FIRST` with the communities; 409 `LAST_PLATFORM_ADMIN` |

`GET /users/:userId` answers 404 for a deleted account. Demo sessions are refused. `DELETE` uses the `strict` rate limit.

## How the erasure runs

**Step 1, one transaction, before the answer:** lock the user row `FOR UPDATE`; check the password and the last platform admin; then for each community in id order lock the member and admin rows as `lockTargetAndAdmins` does; refuse or archive under B2; set memberships to `left`; rewrite the user row; delete tokens, sessions and address-bearing rows; write the `account_deletions` row. When this commits, the person's name and address are gone, no device works, and nobody can reach them.

**Step 2, at once after the answer:** each remaining group in the table runs in its own transaction, is safe to run twice, and is recorded in `steps_done`. Matches and asks use the lock order the existing routes use, one ask at a time in id order.

**Step 3, ten minutes later:** every step runs once more. A request already past the sign-in check when step 1 committed can still write a row; this pass catches it. Then `finished_at` is set.

`auth-service` owns all three, with a five-minute sweep built like `voteSweep.ts` that picks up unfinished deletions after a crash or restart. An unfinished deletion older than an hour is logged as an error and reported by the demo health check.

The three-step shape is deliberate. One transaction over every table would hold locks in every service's tables; and a failure late in it would leave a person who asked to be erased still there.

---

## Frontend Changes

| Screen | Change |
| --- | --- |
| `pages/settings/account.tsx` | "Leave Karmyq": what goes, what stays, what will be cancelled (from the endpoint, not guessed), and any community to hand over with a link to its members. Then the password and one button, "Delete my account". |
| After success | `clearAuthSession`, drop every `karmyq_*` key and open drafts, and show a plain page: "Your account is deleted." No survey. |
| Wherever a former member appears | Name only: no link to a profile, no vouch, no message box. The server already refuses; the screen must not offer. |
| `pages/about/memory.tsx` | A section on leaving, in the same words as the guide. |
| `apps/mobile/app/(tabs)/profile.tsx` | "Delete my account" opens the web account page. |

---

## State and Concurrency

| Work | What can go stale | Where it is checked again | Failure-path test |
| --- | --- | --- | --- |
| Two admins of one community leaving at the same time | Each sees the other as the remaining admin | The admin rows are locked in the same order; the second waits, then rereads | Crossing test in both orders: one leaves, the other gets 409 |
| Another admin demoted while this one leaves | Same | Same locks as every demotion (ADR-102) | Crossing test |
| A join approval, invitation or rejoin in flight | A membership becomes active after step 1 | Step 1 waits on the member row; a brand-new row is caught by step 3 | Crossing test, then step 3 leaves no active membership |
| An offer accepted while the account closes | An exchange in progress with someone who is gone | Step 2 takes the same request and match locks as accept; step 3 repeats | Both orders end with the exchange cancelled and one notice |
| A completion event still queued | Karma or a trust tie is written for a former member | Karma is right to keep. The tie projection skips a deleted account; step 3 removes one that slipped in | Queue a completion, delete, process it |
| A stored refresh token on another device | Silent sign-in | Deleted under the user row lock that PR A's refresh takes | Refresh after deletion: 401 |
| The page open in a second tab | A form saves for a deleted account | Live account check | 401, then the signed-out page |
| Deadlock with an admission already holding a member row | Postgres cancels one | One bounded retry of step 1, then 503 with nothing changed | Forced deadlock |
| Server stops between steps | Half erased | The sweep resumes from `steps_done` | Kill after each step; the full search finds nothing at the end |

**Screen checks:** component tests before merge; the look on the demo after deploy, with a throwaway account the maintainer makes there. No direct database change on the demo.

---

## What deletion cannot reach

The page and the guide say this plainly: emails already delivered; words other people wrote that mention the person; screenshots; and database backups, which the backup script keeps for seven days (`infrastructure/scripts/backup-db.sh`). The restore note says to run unfinished and newer deletions again after a restore, from the user ids in the service log.

## User Guide & Doc Updates

- New guide `docs/guides/leaving-karmyq.md`: before you go, what goes, what stays, what we can't reach.
- `docs/guides/profile-guide.md`, `docs/guides/your-memory-and-relationships-guide.md`, `docs/guides/community-admin-guide.md` (handing over).
- `docs/concepts/designed-to-forget.md` and the `/about/memory` page.
- New ADR, "Deleting an account" (number allocated by the maintainer). Amend ADR-069 (member-asked forgetting now exists) and ADR-106 (leaving by deletion).
- `services/auth-service/CONTEXT.md`, `services/registry.json`, generated landing pages, a restore note in `docs/PRODUCTION_DEPLOYMENT.md`.

---

## Critical Implementation Notes

1. The user row is never deleted. A `DELETE` would cascade into other people's records.
2. Step 1 alone must make the promise true for name, address and access. Nothing in it may wait for a queue.
3. Every step is safe to run twice, and all of them do run twice.
4. The inventory is the behavior: a new table that points at a person fails the gate until someone decides.
5. Erase karma never. `reputation.karma_records` is off limits (ADR-069).
6. Lock order: user row, then member rows by community id, then community rows. Match and request locks follow the order of the route that handles that status today.
7. Cancelling here publishes the same `match_cancelled` event with the same words as any other cancel. It never says that an account was deleted.
8. Whichever of B and C merges second must classify the other's tables; the gate fails until it does.
9. Never write the member's address or name to a log while erasing them. Log the user id.

## Out of scope, recorded as follow-ups

Downloading your own data; an operator deleting someone else's account; erasing copies held by linked servers (federation is not running).

## Planning review

| Round | Result | Rule, sweep and disposition |
| --- | --- | --- |
