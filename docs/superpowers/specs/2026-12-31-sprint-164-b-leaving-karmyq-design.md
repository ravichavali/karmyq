# Sprint 164 PR B: Leaving Karmyq — Design Spec

**Date:** 2026-12-31
**Status:** Draft for planning review round 4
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
| B4 | The last platform admin cannot delete their account. Simulated accounts with the role don't count as another one. | PR C sends some private notes to platform admins. Grants are operator SQL only (ADR-105). |
| B5 | An account at `@test.karmyq.com` can't be deleted. | Their shared password is public, and `/demo` depends on them. |
| B6 | A private note they wrote (PR C) is erased with their other messages. The people it was sent to keep their access, and see only: "The person who wrote this has left Karmyq, and their words are gone." The leaving page lists notes that are still open, so the member can wait for an answer first. | "Messages are erased at once" was the choice, and a note is a message. |
| B7 | The page says "Your account is deleted" only when everything in the table below is done. If something fails on the way, it says that the account is closed and that the erasing isn't finished yet. | "At once" has to be true when we say it. |
| B8 | A provider group they started goes on if it has other members: its longest-standing admin, or else member, takes it over. Its name stays; its description and location are cleared. With nobody else in it, it is deleted with its links. | The others shouldn't lose their group, but those words were typed by the person leaving and may hold their contact details. |

---

## Data Model

One migration, `20261231-account-deletion.sql` (renamed to the build date), under the same rules as A's.

| Object | Shape |
| --- | --- |
| `auth.users` | Add `deleted_at timestamptz`. |
| `auth.account_deletions` | `user_id` (primary key, FK), `requested_at`, `steps_done text[]`, `erased_at` (every step done and checked), `finish_key_hash` (sha256), `final_pass_after`, `finished_at`, `last_error` (a code). Classified `reset` in `tablePolicy.ts`, and as a kept fact in the inventory. |
| `auth.require_live_account()` | Trigger function on inserts **and updates**. It reads the accounts of the people in the row `FOR KEY SHARE`, in id order. When one has `deleted_at` set, it follows the table below. |

**Why a trigger:** a request can pass the sign-in check just before the account closes and write just after. Any insert that points at a person already waits for the deletion's lock on the user row, because the foreign key takes `FOR KEY SHARE`, and then goes through, because the row still exists. An update doesn't even wait. The trigger makes both wait and then settles them, in one place, for writers we know and writers added later.

**What it does depends on the person's part in the row.** The inventory gives every person column one part, and the trigger is generated from it. An update that puts a deleted person **into** a row (`updated_by`, `closed_by`, `accepted_by`) counts as an insert.

| Part | Insert | Update |
| --- | --- | --- |
| **Owner:** the row is theirs and is cleared or closed (profile, ask, offer, dibs, item, message, activity, a note they wrote) | Refused | Words may only take the erased value (`[forgotten]`, NULL or empty). **Once the row is closed, it stays closed:** `is_active`, `is_available` and `status` can't leave their closed values, and nothing else changes except the system's own marks (read, expired and forgotten marks, counters, time stamps, and the other party's own flags on a match). Until step 2 has closed it, other people's ordinary actions on it still work, and step 2 then closes it under the row lock |
| **About them, words cleared** (a review of their profile, a rating, an admin's note on their ask) | Refused | Words may only take the erased value; the rest is free |
| **Kept** (who made a norm, voted, proposed, approved; the person a private note is about) | Refused | Free. So an admin can still edit a norm that a former member wrote, and answer a private note about one |
| **Listed by the system** (ties, connections, distances, activity log, badges, inviter statistics, feed events; the voters of a nomination, the assignments of a split) | That one row is quietly not written, with no error, so nobody else's action fails | Free; on leaving, most of these rows are deleted |
| **Kept facts** (karma, trust scores, the progress of the erasure itself in `auth.account_deletions`, the version history of request types, which copies `updated_by`) | Allowed | Allowed |

Closed values: a profile is inactive and unavailable; an ask is `cancelled` or `completed`; a match is `rejected`, `cancelled` or `completed`; a standing offer is withdrawn or expired; a provider offer and dibs are anything but `pending`; an item is unavailable; an activity is cancelled; a membership is `left`. A child table with no person column (rate cards, ride details, group membership, item shares, an ask's communities) is checked through its parent. Erasure, retention and the expiry jobs only move rows towards these values, so they always pass and there is no switch to turn the trigger off.

**Two routes need the same lock themselves**, because the row doesn't say who is writing and the erasure clears words in it: `PUT /requests/collectives/:id` and `PUT /communities/:id`. Each becomes one transaction that takes the caller's account lock first and then checks the role. Someone still here whose write is refused gets the route's ordinary "not found" answer for that person; the person who has just left gets an ordinary error.

**The user row stays** and becomes: `name = 'A former member'`, `email = '<id>@deleted.invalid'`, a `password_hash` no password can match, `deleted_at = now()`, `sessions_valid_from = 'infinity'`, and NULL for `bio`, `avatar_url`, `invited_by`, `federated_id` and `email_confirmed_at`, with every sharing flag off. Because every reader joins `auth.users` for a name, "A former member" appears everywhere with no reader changed. The address is free at once: signing up with it again makes a new, unconnected account.

### What happens to each kind of record

The build turns this table into one typed inventory in `auth-service` that the erasure reads, so the list and the behavior cannot drift.

| Records | What happens |
| --- | --- |
| Sessions, refresh tokens, account tokens, push tokens, email outbox, their own notices, notification settings, feed settings and dismissals, interests, skills listed, privacy settings, request preferences, their trust settings and their history, social-distance cache, inviter statistics, platform-admin grant, federation mapping | Deleted |
| Activity log, badges | Deleted. They hold no words of the member's and count toward nobody else; `karma_records` is what others' history rests on, and it stays |
| Feed events, featured stories of their exchanges (`feed.featured_stories` stores both names) | Deleted |
| An admin's private note on one of their asks (`requests.request_admin_notes.note`) | Deleted with the ask's words, because it is about them. Notes they wrote as an admin about **other** people's asks stay, by "A former member" |
| Conflict cases (`governance.conflict_cases`, `conflict_mediators`; no code writes them today) | `description` and `resolution` become `[forgotten]` where they are either person; the row keeps its ids and status. Their mediator rows are deleted |
| Federation moves (`federation.user_migrations`, its `migration_package`, `notes` and both federated ids) and `federation.federated_users` rows for their `local_id` | Deleted |
| Event log (`events.event_log`; no code writes it today) | Rows whose payload holds their id are deleted |
| Founding-circle notes sent from the same address | Deleted, matched on `lower(email)`, **only if the address was confirmed**; otherwise the page explains how to ask |
| Memberships | `left`, role `member`, the join message cleared; the row stays for counts and history |
| Asks no match row points at | Deleted, as retention does |
| Every other ask of theirs, whatever became of its matches (completed, cancelled, rejected or proposed), **with its conversations** | One Exchange Unit, as ADR-069 requires: title, description, details and **every message in the conversations of its matches, both people's**, become `[forgotten]` in one statement, as `memoryRetentionJob.ts` does it, with `content_forgotten_at` and `forgotten_at` set. The other person's replies in those chats go too, because they are half of the same exchange and usually speak to the person who left |
| Exchanges proposed or in progress | Closed or cancelled through the same rules as today's routes |
| Private asks someone else sent to them | Closed as an ordinary cancel; the words stay the asker's |
| Standing offers, provider offers, pending dibs | Withdrawn or expired; free text cleared |
| Provider groups they started (`requests.provider_collectives`) | B8. In one transaction per group: lock the group and its member rows; count only members with an active profile and a live account; hand over `created_by` and the admin role and clear `description` and `location_notes`, or delete the group, which takes its community links with it. If they were the only admin of a group someone else started, the same hand-over of the role applies and its words stay |
| Communities archived because they were the last one in them (B2) | Description, location, coordinates and tags cleared; the name stays for the history of earlier members |
| Provider profile, rate cards, ride details, group membership, the profile's trust score | Profile inactive with its name and text cleared; the rest deleted. Reviews **of** the profile keep their stars and lose their text |
| Messages they sent about **other people's** asks | Content becomes `[forgotten]`. That ask and the other person's own messages stay theirs and follow normal retention. Each conversation is one statement |
| Private notes (PR C) | The words of notes they wrote and of replies they gave become `[forgotten]`, and an open note of theirs is closed. **The note's own reader rows stay**, so its readers can open the empty note (B6). Rows in which the leaver is the reader are deleted. A note **about** them is another member's words and keeps its own end date (C8), naming only "A former member" |
| Ratings and provider reviews they gave | The number stays, the comment is cleared. Comments **about** them are cleared too |
| Skill endorsements | Those they received go with their skills. Those they gave stay, given by "A former member" |
| Karma records, trust scores, completed matches, votes already cast, norm approvals, accepted norms | Kept. None holds personal words; norms belong to the community |
| Connections and trust ties | Deleted, so no graph, path or hint runs through a former member |
| Group activities they organized | Open ones are cancelled; title, description and place cleared. Their sign-ups are removed through the counted path |
| Shared items they own (not those a community owns) | Deleted when nobody ever asked to borrow them; otherwise unavailable, with name and description cleared. The borrow outbox payload is cleared |
| Open nominations, unvoted proposals | Nominations of or by them are withdrawn. A split or merge proposal stays with its community |
| Community records that only carry who did it: norms, links between communities, governance proposals, items a community owns, merge and split proposals and votes, emergency policy and gateway approvals, federation links and blocked servers, request-type and rule editors | Kept, by "A former member". The words belong to the community |
| Draft split assignments of an undecided split | Deleted |
| Invitations | Unused codes stop working and are deleted; the inviter's note is cleared on used ones |
| Other people's notices that name or quote them | Deleted by `data.actor_id`, and by the ask, message or review they quote when that is theirs. The cancelled notice names and quotes nobody, and stays. Older notices without it are found by the exchange or ask they are about, `join_request` (which stores name, address and message) by `data.user_id`, and `provider_review_received` by the reviews this member wrote |
| Jobs in Redis and service logs | They hold ids only, old jobs included (PR A's `payloads.ts` and its start-up clean-up), so nothing there needs erasing. Service logs written before PR A age out on their own schedule, and the guide says so |
| Emergency radio enrollment, enrollment requests and admin keys | Revoked by the `members_emergency_revoke` trigger when a membership ends, then deleted: they hold device ids, keys and signatures. An admin key that approved someone else's enrollment or a gateway stays, revoked, because deleting it would delete their enrollment with it (`ON DELETE CASCADE`) |

#### Every table, once

All 111 tables of `init.sql` at `432bfd06`, so that none is left to be found later. The rows above say how.

| Outcome | Tables |
| --- | --- |
| Rows deleted | `auth`: sessions, refresh_tokens, device_push_tokens, user_feed_preferences, user_interests, user_tags, user_privacy_settings, user_request_preferences, social_distances, inviter_stats, platform_admins, founding_circle_submissions; `communities`: activity_participants, split_member_assignments, emergency_admin_keys, emergency_enrollment_requests, emergency_enrollments; `events`: event_log; `federation`: federated_user_mappings, federated_users, user_migrations, federated_requests, inbox, outbox, reputation_attestations; `feed`: dismissed_items, featured_stories, preferences; `governance`: conflict_mediators; `notifications`: global_preferences, preferences; `reputation`: activity_log, badges, provider_trust_scores, user_trust_configs, user_trust_evolution_log, user_trust_preferences; `requests`: feed_events, provider_collective_members, provider_rate_cards, provider_ride_details; `social_graph`: connections, trust_edges |
| Words cleared or work closed, row kept | `auth`: users, user_invitations; `communities`: members, activities, governance_nominations; `feedback`: feedback; `governance`: conflict_cases; `inventory`: items, item_shares, borrow_notification_outbox; `messaging`: messages; `notifications`: notifications; `provider`: offers; `reputation`: provider_reviews; `requests`: help_requests, request_communities, help_offers, dibs, matches, provider_profiles, provider_collectives, collective_community_links, request_admin_notes |
| Kept as they are | `auth`: skill_endorsements; `communities`: communities, norms, norm_approvals, community_links, emergency_gateways, emergency_policies, fusion_proposals, fusion_votes, split_proposals, split_votes, governance_nomination_voters, governance_ratifications; `federation`: blocked_instances, federation_links; `feedback`: feedback_categories; `governance`: proposals, votes; `messaging`: conversations, conversation_participants; `reputation`: karma_records, trust_scores; `requests`: ui_schemas, ui_schema_versions, validation_rules |
| Nothing about a person | `auth`: skill_vocabulary; `communities`: community_configs, config_templates, health_summary, settings, trust_questions, trust_question_choices; `federation`: federated_communities, instances, local_instance; `public`: geocoding_cache, schema_migrations; `reputation`: community_evolution_log, community_health_metrics, community_trust_scores, milestone_events; `requests`: retention_config; `social_graph`: community_trust_edges, interaction_weights, trust_decay_config |

New tables of this sprint, each with its outcome and its part in the trigger. The catalog gate runs on the migrated schema, so they are in it from the first migration on.

| Table | Outcome | Part |
| --- | --- | --- |
| `auth.account_deletions` (B) | Kept: it is the record that the erasure ran. It holds an id, times, step names and codes, no words of the member's. `finish_key_hash` is set to NULL when `finished_at` is set | **Kept fact.** Its row is written after `deleted_at` is set, in the same transaction, and updated until the erasure is finished, so it must always be allowed |
| `auth.account_tokens` (A) | Deleted | Owner |
| `notifications.email_outbox` (A) | Deleted | Listed by the system |
| `notifications.mail_state` (A) | Nothing about a person | None |
| `requests.member_blocks` (C) | Deleted in both directions | Owner, for both people |
| `governance.private_notes` (C) | Cleared, see the private-notes row above | Writer: owner. Subject and closer: kept |
| `governance.private_note_readers` (C) | The leaver's own rows are deleted, a note's other reader rows stay | Kept |

No code writes the federation tables and the event log today; their rows are deleted by the person's federated or user id all the same.

**The gate that keeps this true:** an integration test reads the catalog for every foreign key to `auth.users` and a named list of person columns without one (for example `founding_circle_submissions.email`, `notifications.data`, `federated_users.local_id`), and fails on any the inventory doesn't classify as delete, clear or keep with a reason. It also fails on a table that the two lists above don't name, on a word column (text or JSON) of any classified table that has no decision, on a table in a managed schema with neither a person column nor a line saying it holds nothing about a person, and and on a person column, direct or through a parent, with no part or whose trigger doesn't do what the part says. For every owned table it tries **each column** on a closed row of a deleted person: an update that isn't on the table's short list must fail, and each update the jobs, the retention and the other party need must pass. A second test creates a member with a row in every classified table **and in every status each table allows**, deletes the account, and searches every text and JSON column of every managed schema for the member's name, address and the unique words planted in each, a provider group's description and location included. The positive half finds them all before the deletion, so an empty search cannot pass.

---

## API Endpoints

| Method and path | Auth | Body | Answer |
| --- | --- | --- | --- |
| `GET /auth/account/leaving` | member | | What leaving will do for this member now: communities to hand over, communities that will be archived, exchanges to be cancelled, open asks and offers to be closed, private notes they sent that are still open, and provider groups they started, with who would take each over or that it will be deleted |
| `DELETE /auth/account` | member | `password` | 200 `{ state: 'deleted' }` only when every step is done and checked; 503 `ERASURE_UNFINISHED` with `{ closed: true, finish_key }` when the account is closed and something is still to be erased; 503 `TRY_AGAIN` when nothing was changed; 403 `WRONG_PASSWORD`; 403 `SIMULATED_ACCOUNT`; 409 `HAND_OVER_FIRST` with the communities; 409 `LAST_PLATFORM_ADMIN` |
| `POST /auth/account/finish` | none | `finish_key` | Runs the steps that are left. 200 `{ state: 'deleted' }`, or 503 `ERASURE_UNFINISHED` again. 400 `LINK_INVALID` for an unknown key. |

The finish key is made once, sent only in that answer, stored as a hash, and can do nothing but finish this erasure; the member has no sign-in left to ask with. It lives in the open page only. Losing it loses nothing, because the sweep finishes by itself.

`GET /users/:userId` answers 404 for a deleted account. Demo sessions are refused. A wrong password is 403, because the web client answers any 401 by refreshing the sign-in and sending the request again (`apps/frontend/src/lib/api.ts:182`). Both routes are mounted before `/auth`'s shared limiter and after `authMiddleware`: the read with `standard`, `DELETE` with its own instance of `strict` (5 an hour), so both count per member. `finish` has its own instance of `standard`.

## How the erasure runs

Everything below up to "Checked" happens **before** the member is told that the account is deleted.

**Step 1, close, one transaction:** lock the user row `FOR UPDATE`, waiting at most 15 seconds (a hand-over in progress holds it for ten at most), then 503 `TRY_AGAIN`; check the password; **only then** read the memberships; lock every `auth.platform_admins` row in id order and refuse the last one; for each community in id order lock the member and admin rows as `lockTargetAndAdmins` does; refuse or archive under B2; set memberships to `left`; rewrite the user row; delete tokens, sessions and address-bearing rows, `join_request` notices included; write the `account_deletions` row. When this commits, the person's name and address are gone, no device works, and nobody can reach them. It touches no invitation row, because accepting an invitation locks that row before the user row.

**Step 2, erase, straight after:** first each ask of theirs, one transaction per ask: close what is open on it, then forget the ask and its conversations as one Exchange Unit. Nobody can read a half-forgotten exchange. Then each remaining group in the table runs in its own transaction. Everything is safe to run twice, and each group is recorded in `steps_done` when its last row is done. A group that fails doesn't stop the others.

**Checked:** one read confirms that no membership is `active` or `pending`, nothing of theirs is open, and every step is in `steps_done`. Then `erased_at` is set and the answer is 200. If a step failed, `request-service` didn't answer, the check finds something, or 20 seconds have passed since step 1 committed, the answer is 503 `ERASURE_UNFINISHED`. The account stays closed: reopening it would bring back what is already gone.

**Who writes what.** `services/request-service/src/db/requestStatus.ts` is the only module allowed to write a request's status, and two gates enforce that for requests and standing offers. So everything in the `requests`, `provider` and `inventory` schemas, **and the messages that belong to those exchanges**, is closed and cleared by `request-service`, through one module, `src/db/closeOpen.ts`, reached at `POST /internal/people/:userId/close`. The route needs the internal secret (as `social-graph-service`'s internal routes do), fails closed without it, and sits under no path the web server proxies. The module takes a person and optionally a second person: PR C uses it with both to close what is open between two people. Whichever of B and C is built first creates it to this contract. That one statement crosses into `messaging`, as the retention job's does today. `auth-service` writes the other groups itself. Its membership write in step 1 has to share the user row's transaction, so it is added, with its reason, to the list in `tests/regression/sprint-163-admission-authority.test.ts`.

**Lock order in `closeOpen.ts`:** one ask at a time in id order; for each, its pending dibs first, then follow the order the route for that status uses (`requestStatus.ts`: request first for proposals, match first for exchanges in progress, never a request and then a dibs).

**Step 3, a safety net, one hour later:** every step and the check run once more, then `finished_at` is set. Nothing we promise depends on it. It exists for a queued completion or endorsement job, which can retry for about 34 minutes (10 attempts, doubling from 2 seconds), and for a writer nobody thought of; anything it finds is logged as an error, because the trigger should have refused it.

`auth-service` owns all three, with a five-minute sweep built like `voteSweep.ts` that picks up unfinished deletions after a crash or restart. A deletion with no `erased_at` after ten minutes, or not finished after two hours, is logged as an error and reported by the demo health check.

The three-step shape is deliberate. One transaction over every table would hold locks in every service's tables; and a failure late in it would leave a person who asked to be erased still there.

### Nobody can be let in while they are leaving

Everything that makes a person an active or waiting member takes the same lock as the deletion, **first**, before any member, community or config row: `SELECT 1 FROM auth.users WHERE id = $1 AND deleted_at IS NULL FOR KEY SHARE`. No row means no admission. `FOR KEY SHARE` conflicts with the deletion's `FOR UPDATE` and with nothing else these paths do, so two joins, or a join and a profile save, still run side by side. So either the admission commits first and step 1 then sees that membership, or the deletion commits first and the admission is refused.

| Writer (the list in `sprint-163-admission-authority.test.ts`) | Whose row |
| --- | --- |
| `members.ts`: `admitJoin`, and the staff approval in `PUT /:communityId/members/:userId` | The person joining; for an approval, the person being approved |
| `communities.ts`: `joinExistingPublic`, and creating a community | The caller |
| `invitationAcceptance.ts`: `admit` | The person accepting, right after the invitation row |
| `fissionService.ts` `executeSplit`, `fusionService.ts` `executeFusion` | Everyone who will be moved, in id order, right after the proposal row. They then move only people who are still active in the community being split or merged, read again under its lock. Someone who joined in between isn't held yet, so the phase starts again, at most three times, like `withAdmission` |

The helper lives in `packages/shared` and `withAdmission`'s lock order becomes user, member, community, config. The test's list gains a column, "holds the account", and fails for a writer that makes someone active without it. `addRatification` only changes the role of someone already active, whose member row it locks. The trigger on `communities.members` is the backstop.

---

## Frontend Changes

| Screen | Change |
| --- | --- |
| `pages/settings/account.tsx` | "Leave Karmyq": what goes, what stays, what will be cancelled (from the endpoint, not guessed), and any community to hand over with a link to its members. Then the password and one button, "Delete my account". |
| While it runs | "Deleting your account…", with the button off. |
| After 200 | `clearAuthSession`, drop every `karmyq_*` key and open drafts, and show a plain page: "Your account is deleted." No survey. |
| After 503 `ERASURE_UNFINISHED` | The same clearing, then: "Your account is closed and your name is gone. Some of your messages or asks are still being erased. This finishes by itself, or you can try again now." The button calls `finish`. It never says "deleted". |
| No answer at all | "We couldn't tell whether that went through. If signing in no longer works, your account is closed and the rest finishes by itself." |
| Wherever a former member appears | Name only: no link to a profile, no vouch, no message box. The server already refuses; the screen must not offer. |
| `pages/about/memory.tsx` | A section on leaving, in the same words as the guide. |
| `apps/mobile/app/(tabs)/profile.tsx` | "Delete my account" opens the web account page. |

---

## State and Concurrency

| Work | What can go stale | Where it is checked again | Failure-path test |
| --- | --- | --- | --- |
| Two admins of one community leaving at the same time | Each sees the other as the remaining admin | The admin rows are locked in the same order; the second waits, then rereads | Crossing test in both orders: one leaves, the other gets 409 |
| Another admin demoted while this one leaves | Same | Same locks as every demotion (ADR-102) | Crossing test |
| A join, approval, invitation, new community, split or merge in flight | A membership becomes active after the account closed | The account lock above, taken first by both sides | Each of the twelve writes crossed with the deletion in both orders: at the moment of the 200 there is no active or waiting membership |
| An ask, offer, message, edit or other write in flight | New words or open work appear after the answer | The trigger reads the account under the lock the deletion holds | Each kind the inventory lists, writer's side and subject's side, inserts and updates, held open past the sign-in check, delete, release: refused, and the full search finds nothing at the moment of the 200 |
| An offer accepted while the account closes | An exchange in progress with someone who is gone | Step 2 takes the same request and match locks as accept, before the answer | Both orders end with the exchange cancelled and one notice |
| A completion or endorsement event still queued | Karma or a trust tie is written for a former member | Karma is right to keep. Both writers of ties in `social-graph-service` (completion and `reconcileEndorsementPair`) read both accounts `FOR KEY SHARE` in id order and skip if one is deleted | Queue each, delete, process it: no tie |
| A notice about or to them still queued | A notice with their name, or one nobody will read, appears after the answer | `createNotification` reads the recipient's and the actor's account in the transaction that inserts, and skips if either is deleted. Only the cancelled-exchange notice ignores a deleted actor, because it names nobody | Queue, delete, process: nothing |
| A notice, push, email or chat message about or to them that is already stored | It reaches someone after the answer | PR A's delivery gate reads both accounts `FOR KEY SHARE` and holds them until the hand-over is done; step 1's `FOR UPDATE` waits for it | For each of the four ways out: a hand-over in progress delays step 1; step 1 first, and nothing leaves |
| A review, rating, endorsement, offer or message **about or to** them is in flight | Words about them appear after the answer | The trigger reads the subject's account too. The review route checks that the profile is active and inserts in one transaction, under the owner's account lock | The reviewer passes the check, the owner leaves, the insert is released: refused. The same for each subject-side write |
| A state-only change in flight: a profile switched on or made available, an ask made urgent, a status worked out again | The erased profile or ask comes back after the answer | The trigger's update half: closed stays closed | `providers.ts:473` and `:558`, `requests.ts:2316`, `adminActions.ts:213` and `:221` and `reconcileRequestStatus`, each held open across the deletion: the row is still closed and not listed |
| A neighbor cancels or withdraws while the account is closed but step 2 hasn't reached that ask | Their ordinary action fails | Rows that aren't closed yet still accept it; step 2 closes them under the same row lock | Hold step 2, cancel as the neighbor: it works; then step 2 closes the ask |
| Two members of one provider group leave at once | The group goes to someone who has left | The group row is locked first; the second reads the members again | Both orders: a live member has it, or it is deleted |
| A reader answers a private note as its writer or its subject leaves | The answer fails, or words survive | Note row lock. About a leaver: the answer is stored. From a leaver: the note is already empty and closed, 409 | Both orders for both |
| `request-service` is down or slow | The answer claims what hasn't happened | 503 `ERASURE_UNFINISHED`; `finish` and the sweep carry on from `steps_done` | Stop it mid-deletion: never a 200; start it: `finish` gives 200 |
| The answer is lost on the way | The member doesn't know | The page's own words above; the sweep | Cut the connection after step 1: erased within one sweep |
| `finish` and the sweep at once | Steps run twice together | The `account_deletions` row is locked for each step | Both at once: one result |
| A profile save already waiting on the user row | The real name comes back after step 1 | Every `UPDATE auth.users` gains `deleted_at IS NULL` | Crossing test: `PUT /users/:id` against deletion |
| Two platform admins leaving at the same time | Each sees the other | All grant rows locked in one order | Crossing test: one leaves, the other gets 409 |
| A stored refresh token on another device | Silent sign-in | Deleted under the user row lock that PR A's refresh takes | Refresh after deletion: 401 |
| The page open in a second tab | A form saves for a deleted account | Live account check | 401, then the signed-out page |
| Deadlock with a writer that holds a member row and then inserts something by the person, such as a nomination | Postgres cancels one | One bounded retry of step 1, then 503 `TRY_AGAIN` with nothing changed | Forced deadlock |
| Server stops between steps | Half erased | The sweep resumes from `steps_done` | Kill after each step; the full search finds nothing at the end |

**Screen checks:** component tests before merge; the look on the demo after deploy, with a throwaway account the maintainer makes there. No direct database change on the demo.

---

## What deletion cannot reach

The page and the guide say this plainly: emails already delivered or already handed to the mail server; words other people wrote that mention the person; a page someone already has open, until it reloads; screenshots; and database backups, which the backup script keeps for seven days (`infrastructure/scripts/backup-db.sh`). The restore note says to run unfinished and newer deletions again after a restore, from the user ids in the service log.

## User Guide & Doc Updates

- New guide `docs/guides/leaving-karmyq.md`: before you go, what goes, what stays, what we can't reach.
- `docs/guides/profile-guide.md`, `docs/guides/your-memory-and-relationships-guide.md`, `docs/guides/community-admin-guide.md` (handing over).
- `docs/concepts/designed-to-forget.md` and the `/about/memory` page.
- New ADR, "Deleting an account" (number allocated by the maintainer). Amend ADR-069 (member-asked forgetting now exists, by the same Exchange Unit; the one exception is an ask that belongs to someone else, where only the leaver's messages go) and ADR-106 (leaving by deletion, and the account row first in the lock order).
- `services/auth-service/CONTEXT.md`, `services/registry.json`, generated landing pages, a restore note in `docs/PRODUCTION_DEPLOYMENT.md`.

---

## Critical Implementation Notes

1. The user row is never deleted. A `DELETE` would cascade into other people's records.
2. Never answer 200 before everything promised is done and checked. Step 1 closes the account; step 2 erases and closes the rest; then the check; then the answer. Anything short of that is 503 `ERASURE_UNFINISHED`, with the account closed. The pass an hour later is a safety net and carries no promise.
3. Every step is safe to run twice, and all of them do run twice.
4. The inventory is the behavior: a new table that points at a person fails the gate until someone decides.
5. Erase karma never. `reputation.karma_records` is off limits (ADR-069).
6. Lock order: user row, then member rows by community id, then community rows. Every writer that makes someone an active or waiting member takes that person's user row `FOR KEY SHARE` first and refuses a deleted account. Match and request locks follow the order of the route that handles that status today.
7. Cancelling here publishes the same `match_cancelled` event with the same words as any other cancel. It never says that an account was deleted.
8. Whichever of B and C merges second must classify the other's tables; the gate fails until it does.
9. Never write the member's address or name to a log while erasing them. Log the user id.
10. Only `request-service` closes or clears asks, offers, exchanges and items. `auth-service` asks it to, over the internal route.
11. Every `UPDATE auth.users` in the repository carries `deleted_at IS NULL`, or a waiting save brings the name back.
12. Every person column has one part (owner, about, kept, derived, kept fact), and the `auth.require_live_account()` trigger follows it on inserts and updates. A closed row of a deleted person never opens again. There is no switch to turn it off.
13. An ask and its conversations are forgotten in one statement (ADR-069's Exchange Unit), in `request-service`, never in two steps.

## Out of scope, recorded as follow-ups

Downloading your own data; an operator deleting someone else's account; erasing copies held by linked servers (federation is not running).

## Planning review

| Round | Result | Rule, sweep and disposition |
| --- | --- | --- |
| Self-audit, with one fresh-context reviewer at `06c7d205` | See A's row for the whole pass | For B: `request-service` owns every status write; asks with any match row are cleared; simulated accounts refused; 403 for a wrong password; older notices found by person; profile-save and platform-admin crossings; final pass after the longest retry; ids only in jobs. |
| Codex round 1 at `6b418636` | See A's row for the whole round. Two P1 and the P2 here, all confirmed in the code. | **5. The answer came before the messages and open work were gone.** Rule: success is reported after the promise is kept, never before. Swept: every promise in the decisions, the table, the screens and the guide, and the block in PR C (already one transaction). Fix: steps 1 and 2 and a check run before the 200; anything less is `ERASURE_UNFINISHED` with a way to finish. |
| | | **6. Someone could be let into a community after step 1.** Rule: both sides of a race take one lock, and the later one sees the earlier. Swept: all twelve admitting writes, then every other write a person can have in flight (asks, edits, offers, messages, votes, settings, notices, ties), which had the same gap. Fix: the account row first in every admission, and one trigger for everything a person writes. |
| | | **12 (P2). Tables with words and no decision.** Rule: the inventory is the behavior, so it names every table. Swept: every table in `init.sql` with a person column, a name or free text. Found besides the five: featured stories (which store names), federated user rows, the event log, emergency keys and draft split assignments. Fix: each has a line, and the gate now also fails on an undecided word column or table. |
| Codex round 2 at `888b399a` | See A's row for the whole round. Three P1 here, and B's half of 4; all confirmed in the code. | **3. An exchange could be half forgotten.** Rule: ADR-069, an ask and its conversations are forgotten together or not at all. Swept: every step that clears an ask, a message or a past title, and the retention job. Fix: one statement per ask, in one service. This also settles whose messages go: on the leaver's ask, both sides'; on someone else's, only the leaver's. |
| | | **5. Words about a person could arrive after the answer.** Rule: a row has every person in it checked, not only its writer. Swept: every table with a second person in it: reviews, ratings, endorsements, nominations, offers, borrow asks, admin notes, conversations, private notes. Fix: the trigger reads both sides; the review route checks and inserts in one transaction. |
| | | **6. Private notes a member wrote were kept.** Rule: a settled choice beats a default of mine. Swept: every line that keeps something the leaver wrote. Fix: B6 reversed, C8 and C's notes changed, and the trigger no longer stands in retention's way. |
| Codex round 3 at `595bc5e0` | FAIL: 4 P1, all in B and C, all confirmed in the code. | **1. A state-only update could bring an erased profile back.** Rule: for a row of a deleted person, everything is refused that isn't allowed by name, updates included. Swept: every `UPDATE` and `DO UPDATE` in the services against the inventory. Found besides: an update that writes a deleted person into `updated_by` or `closed_by`; two routes whose row doesn't say who writes; caches rebuilt after the erasure. And the other way round: a rule too strict would have made a neighbor's cancel fail between steps 1 and 2. Fix: parts, and "closed stays closed". |
| | | **2. The emptied note had no reader.** Rule: whatever the page promises to show needs its access kept. The line meant the leaver's own reader rows and said it badly. Fix: the note's reader rows stay, in both specs. |
| | | **3. An admin couldn't answer a note about someone who had left.** Rule: what the trigger does depends on the person's part in the row, not only on being named in it. Swept: every table with two people in it. Fix: the "kept" part. |
| | | **4. Provider groups had no decision.** Rule: a list is complete only when it is checked against the whole catalog. Swept: **all tables of `init.sql`, each named once above**. Found besides: archived communities' descriptions, trust scores, items a community owns, governance proposals, admin keys that others' rows point at. Fix: B8, and the gate fails on an unnamed table. |
| Codex round 4 at `8287740b` | FAIL: 1 P1, confirmed. Hard cap reached (Step 5c), so there is no round 5; the fix and a recommendation went to the maintainer. | **This PR's own progress table had no outcome.** As an ordinary owner row it would have been refused, and the erasure could never have finished. Rule: the list covers the schema after the migration, not before it. Swept: every new table, column and person column of A, B and C. Fix: the second table above, with a part for each. |
