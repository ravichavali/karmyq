# Sprint 164 PR C: Blocking and the private note — Design Spec

**Date:** 2026-12-31
**Status:** Draft for planning review round 1
**Version:** derived from live master at merge time
**Planning branch:** `docs/sprint-164-basics-and-safety` → **Sprint branch:** `feature/sprint-164-blocking-and-notes`
**Base:** live master after PR A has merged and deployed

---

## Overview

Karmyq sends people to each other's homes, and a member who feels unsafe can do nothing in the app. ADR-020 has promised since the start that "members can block others (local decision, not platform-wide)". Nothing implements it. An admin can remove a member, but nothing tells an admin that they should look.

This PR lets a member block another member, quietly and in both directions, and lets a member send a private note to the people who look after their community.

### Core Principle: Your safety is yours to decide; the community's response is the community's

A block needs no reason and asks nobody's permission. A note asks people to pay attention. Neither one punishes anyone by itself, and neither ever changes karma, trust or standing.

## Sprint 164 arc

PR A (merged first) supplies the exchange notices, `actor_id`, the account page and the email sender. PR B can be built in parallel with this one.

## Decisions

Settled by the maintainer on 2026-12-31: a block works both ways, so neither sees the other's asks or can message; the blocked person isn't told; a member can tell the community's admins that something felt off; a note never goes to the person it is about, and it comes to the maintainer, as platform admin, if that person is the only admin.

ADR-020 says both "members can block others" and "no shadow banning". The new ADR settles how they fit: a block is between two people, not an action by the platform or a community; nothing about it is scored or counted; and the guide says openly that blocks exist, work both ways and aren't announced.

Planning defaults, open to the maintainer's change:

| # | Default | Why |
| --- | --- | --- |
| C1 | Only the person who blocked can lift the block. If both blocked, both must lift. | One person's safety shouldn't be the other's to undo. |
| C2 | A block closes what is open between the two: offers are declined, an exchange in progress is cancelled with PR A's ordinary words. | Someone who blocks shouldn't still have to meet that person tomorrow. |
| C3 | Both keep reading their own past exchanges and old messages with each other; nothing new can be sent. | It is their own record, and the person who blocked may need it for a note. |
| C4 | Both stay in the community. Member lists, votes, group activities and an admin's duties don't change. | A block is personal. Removing someone is the community's step. |
| C5 | A note carries the writer's name. | The people reading it have to be able to talk to the writer. The form says so before anything is written. |
| C6 | The people who can read a note are those the form showed. An admin appointed later can't. | Otherwise the person it is about, if they are an admin, could appoint a friend to read it. |
| C7 | A vouch or a new provider review between two blocked people is refused; a private rating of an exchange they finished is still possible, but Home stops asking for it. | A vouch and a review are public words about the other person. A private rating reaches nobody. |
| C8 | A note's words are forgotten 180 days after it is closed, never while it is open. | The same window as finished exchanges (ADR-069). |

---

## Data Model

One migration, `20261231-member-blocks-and-private-notes.sql` (renamed to the build date), under the same rules as A's.

| Object | Shape |
| --- | --- |
| `requests.member_blocks` | `blocker_id`, `blocked_id` (FKs to `auth.users`, cascade), `created_at`; primary key on the pair, `CHECK (blocker_id <> blocked_id)`, index on `blocked_id`. No reason column, on purpose. |
| `requests.blocked_pair(a uuid, b uuid)` | `STABLE` SQL function: true when either has blocked the other; false when either is NULL. **The one definition of "blocked"** for every service. |
| `governance.private_notes` | `id`, `client_id` (unique per writer, so a repeated send is harmless), `community_id`, `author_id`, `subject_id` (NULL when the note names nobody), `body` (10 to 4000 characters), `related_match_id` (NULL unless the writer was a party to it), `audience` (`community_admins` or `platform_admins`), `state` (`open`, `closed`), `reply`, `closed_by`, `created_at`, `closed_at`, `words_forgotten_at`. |
| `governance.private_note_readers` | `note_id`, `reader_id`, `read_at` (NULL until opened). One row for each admin the note was sent to. |

All tables are classified `reset` in `tablePolicy.ts`. The unused `governance.conflict_cases` and `conflict_mediators` stay untouched: their "accuser" and "accused" shape is the opposite of ADR-020's tone. Removing them is a follow-up.

---

## What a block changes

`request-service` owns blocks, because almost everything a block must close lives there. The rule is one predicate, `NOT requests.blocked_pair(viewer, other)`, added to the shared builders rather than route by route.

| Place | Change |
| --- | --- |
| **Asks, shared rule** (`src/db/eligibility.ts`) | `requestReachableSql`, `requestReadableSql` and `getRequestReachability` leave out an ask whose requester is blocked. In `requestReadableSql`, the arm for someone who already had a match on the ask stays as it is, whatever that match's status: it is their own record (C3), and after an ordinary cancel the page opens too, so closing it here would give the block away. This covers browse, ask detail, the basic feed, path context, relationship context and the check before any offer. |
| **Asks, own queries** (`src/routes/requests.ts`) | The curated feed, the sister-community feed and `/community/:id/open-asks` don't use the shared rule today and need the predicate themselves. The community pulse counts and names people without knowing the viewer: it takes the viewer, so its open-asks number equals the list, and a blocked helper leaves both the names and the count, because the headline may never outrun the names (`requests.ts`, `fetchCommunityPulse`). The first-exchange stories do the same. |
| **Directed asks and borrowing** (`directedAudience.ts`, `inventoryDb.ts`) | Neither sees or can borrow the other's own items; an open borrow ask between them is closed. For an item the community owns, a blocked admin isn't a recipient; with no other admin the answer keeps the code `NO_RECIPIENT`, and its words change **for every cause** to "Nobody can take this ask right now", because today's "No other active admin" would be visibly untrue. |
| **Offers of help** (`matches.ts`, `offers.ts`, `providerOffersDb.ts`, `offersDb.ts`, `dibs.ts`, `dibsDb.ts`) | No creating, accepting or nominating between them; standing offers, provider listings and rate cards of one are not shown to the other. |
| **Admin suggestions** (`adminActions.ts`) | A match between them can't be proposed. Today's refusal, "Proposed user is not a member of this request's community", would be visibly untrue, so its words change **for every cause** to "This person can't be suggested for this ask". |
| **Reviews and vouches** (`reputation-service/src/routes/providerReviews.ts`, `auth-service/src/routes/skills.ts`) | C7. Refused with the words each route already uses for someone who isn't eligible, reworded where they would be untrue. Reading public reviews doesn't change. |
| **Messages** (`messageService.ts`) | `sendMessage`, joining a room and creating a conversation are refused. Reading old ones stays (C3). |
| **Notices** (`createNotification`) | A notice whose `actor_id` is blocked with the recipient is not created, in the app or by email. The one exception is `match_cancelled`, which names nobody. `new_request`, provider matching and the on-duty count filter their audience before they create anything. |
| **Hints** (`trustGraph.ts`) | `/relationships/fading` stops suggesting "reconnect" with a blocked person. The graph and `/me/memory` don't change. |

**What a refusal looks like:** an ask that can't be seen answers exactly like one that doesn't exist (404), a refused offer like one outside its audience (`REQUEST_NOT_REACHABLE`), and a closed conversation shows both people "This conversation is closed" with no box to type in. Nothing else closes a conversation today, so someone who knows Karmyq well can tell; the maintainer chose that neither can message, and the guide is honest about it. No answer, code, count or log line shown to a member or an admin contains the word "block" unless the caller made that block.

**The gate that keeps this true:** a regression test enumerates every query in the services that returns or acts on another person's ask, offer, item, provider profile or message. Each must contain the predicate, go through a shared builder that does, or be listed with a reason (own records, community counts, exports, admin duties, scheduled jobs). It includes a known-bad query, so an empty list cannot pass.

**What a block can't hide:** the other person may guess, for example because an exchange was cancelled or a conversation closed. The guide and the confirmation say "They won't be told. They may still notice."

## What a private note is

1. **Where:** "Something felt off" on a member's row, on an exchange page beside "Cancel", and in the community page's menu. It offers the block and the note together; either can be used alone.
2. **Before writing**, the form says who will read it by name, that they will see the writer's name, that the person it is about won't be shown it, and that for danger right now the writer should call the local emergency number first.
3. **Who can read it**, decided by the server at every read, never from a stored list:
   - `community_admins`: the admins the note was sent to who are still active admins of that community, never the person it is about.
   - `platform_admins`: chosen when, at the moment of writing, no active admin remains after leaving out the person it is about and the writer. Platform admins are read live, and the choice stays.
   - If none of the admins a note was sent to is an active admin any more, live platform admins can read it.
   - The person it is about can never read it, whatever role they gain, **including platform admin**.
   - Moderators don't read notes.
   - If nobody at all is eligible, the form says so before the writer starts and the server answers 409 `NO_READER`. Nothing is stored.
4. **What a reader can do:** read it, mark it closed, and write one reply that the writer sees. Removing a member stays the separate step it is today.
5. **What the writer sees:** their own notes, "Sent", "Read" once anyone eligible has opened it, "Closed", and the reply. Not who read it.
6. **No trace for the subject:** admins see only notes they may read, with no count or gap that shows others exist. An admin who is the subject sees nothing. Notes are not in the community export (`routes/export.ts`), activity, statistics, trust, the event payloads or the logs.
7. **Notice to readers:** in the app and by email, "A member sent the admins of {community} a private note". No name, no words, no hint of the subject. The writer isn't named either, because the notice may be read over a shoulder.

---

## API Endpoints

| Method and path | Auth | Body | Answer |
| --- | --- | --- | --- |
| `GET /requests/blocks` | member | | The caller's own blocks: id, name, since when. Never who blocked the caller. |
| `PUT /requests/blocks/:userId` | member | | 200, also when already blocked. 404 for an unknown or deleted person. Refuses oneself. 403 for a simulated account: their password is public, and a block between two of them would break the demo's stories. |
| `DELETE /requests/blocks/:userId` | member | | 200, also when there was none |
| `GET /communities/:id/private-notes/readers` | active member | `?subject=` | Ids and names of who would read a note now, or `platform` |
| `POST /communities/:id/private-notes` | active member | `subject_id?`, `body`, `related_match_id?`, `client_id`, `reader_ids` (what the form showed; empty for platform) | 201, also for a repeated `client_id`; 409 `READERS_CHANGED` when the readers are no longer those; 409 `NO_READER` |
| `GET /communities/:id/private-notes` | active admin | | Notes this admin may read |
| `GET /communities/private-notes/platform` | live platform admin | | Notes the platform admins may read |
| `GET /communities/private-notes/mine` | member | | The caller's own notes and their state |
| `GET /communities/private-notes/:noteId` | eligible reader or the writer | | One note; anyone else gets 404. A reader's first open records a read. |
| `POST /communities/private-notes/:noteId/close` | eligible reader | `reply?` | 200; 409 when already closed |

All paths sit under web routes that are already proxied. `/requests/blocks` and `/communities/private-notes` are mounted before the `/:id` routes, or Express would read them as ids. Someone who has left the community can still read their own notes. Demo sessions can't write; the demo persona has no notes. A member can send at most 5 notes a day.

Every people field goes through `packages/shared/src/privacy/personFields.ts`: new row types `member_block` and `private_note`, with a `note_reader` and a `note_writer` audience, added to the disclosure gate (ADR-111).

---

## Frontend Changes

| Screen | Change |
| --- | --- |
| `components/safety/SomethingFeltOff.tsx` (new) | The one dialog for block, note or both. Three short steps at most. |
| `components/safety/BlockButton.tsx` (new) | Confirmation in plain words: what changes, what doesn't, "They won't be told. They may still notice." |
| Member rows (`BrowseTab.tsx`, `ActiveTab.tsx`), exchange page, chat header | A quiet "Something felt off" in the existing menu, never beside the main button |
| `pages/settings/account.tsx` | Blocked people, with "Unblock"; and "Notes you've sent" |
| `components/community/tabs/StewardshipTab.tsx` | "Private notes" for admins, showing only what they may read |
| `pages/admin/private-notes.tsx` (new) | The same list for platform admins |
| `ChatWindow.tsx`, `FloatingChat.tsx`, `InlineChat.tsx`, `useMessaging.ts` | "This conversation is closed", no box, no retry loop |
| Mobile | The server's refusals are shown in words in chat and offers. Blocking and notes open the web page. |

---

## State and Concurrency

| Work | What can go stale | Where it is checked again | Failure-path test |
| --- | --- | --- | --- |
| An offer, acceptance, borrow ask, dibs, provider offer or message crosses a block | The other writer checked before the block committed and writes after it | One advisory transaction lock per unordered pair, taken **first**, before any request, match or item row. The block takes it; every writer above takes it and then reads `blocked_pair` inside the same transaction | Crossing tests in both orders for each writer: never a live exchange, offer or new message between two blocked people |
| The block closes several open things at once | Deadlock with accept or cancel | After the pair lock, `closeOpen.ts` with both people, in the lock order PR B's spec gives (dibs, then by status; provider offers and borrow asks with their ask). Bounded retry, then 503 with nothing changed. The block and its closings are one transaction | Block against accept, cancel and complete at the same moment |
| A completion commits just before the block | The exchange would be cancelled after it was finished | The guarded update finds nothing `matched`, and the completed exchange stays | Crossing test |
| A socket already in the room | Messages keep flowing | `sendMessage` checks in its transaction for the socket and REST alike. The block also removes both people's sockets from their shared rooms at PR A's next minute check | An open socket pair, block, send: refused both ways |
| A queued notice about someone just blocked | The notice arrives after the block | `createNotification` checks when it runs; PR A's email sender checks again before sending | Queue, block, process: nothing |
| Admins change while a note is being written | The form showed two readers, and now the subject is one of the admins, or the only one | The POST carries what the form showed; the server recomputes under a lock on the community's admin rows and answers `READERS_CHANGED`; the words are kept and the form shows the new readers | Subject promoted while the form is open; the only other admin leaves |
| Someone loses the admin role with a note open on screen | They close or read on | Live role in the transaction (ADR-102) | 404 after the demotion |
| Two admins close at once | Two replies | Row lock on the note | One 200, one 409 with the first reply kept |
| The note form or the block list belongs to the previous account | A note is sent as someone else | `getAuthSessionGeneration` captured when the form opens; a mismatch refuses to send and clears the words | Switch account in another tab, then send |
| Offline or failed send | The words are lost, or a second press sends twice | The form keeps the words until a 201, with a client-made id that makes a repeat harmless | Failure, retry: one note |
| The words of a half-written note | Left on a shared device | Never stored in the browser; closing asks first | No trace in storage |

**Screen checks:** component tests at desktop and phone widths before merge. On the demo after deploy, the maintainer checks with two throwaway accounts they make there. No direct database change on the demo.

---

## User Guide & Doc Updates

- New guide `docs/guides/feeling-safe-guide.md`: blocking, the private note, what each does and doesn't do, when to call for help instead.
- `docs/guides/community-admin-guide.md`: receiving a note, and what a fair response looks like in ADR-020's order: talk, mediate, then the community, then removal.
- `docs/guides/profile-guide.md`, `docs/guides/managing-commitments-guide.md`, `docs/concepts/designed-to-forget.md` (a note's words).
- New ADR, "Blocking and private notes" (number allocated by the maintainer). Amend ADR-020 (what now exists), ADR-111 (two new audiences) and ADR-105 (platform admins may read some notes).
- `services/request-service/CONTEXT.md`, `services/community-service/CONTEXT.md`, `services/messaging-service/CONTEXT.md`, `services/notification-service/CONTEXT.md`, `services/registry.json`, generated landing pages.

---

## Critical Implementation Notes

1. `requests.blocked_pair` is the only definition of a block. No service writes its own version.
2. The pair lock comes before every other lock, in the block and in every writer it races.
3. A refusal never says why. The admin's view of a refused suggestion counts as a disclosure too.
4. A cancellation caused by a block is word for word an ordinary one.
5. A note's readers are fixed when it is sent and checked live at every read: both must hold. Nobody is added later.
6. The person a note is about is excluded by id in every audience, platform admin included.
7. Notices, emails, logs and event payloads about a note carry ids only, and never the subject's.
8. A block or a note never touches karma, trust, standing or feed ranking for anyone else.
9. Whichever of B and C merges second classifies the other's tables. On deletion, blocks in both directions go; a note keeps its words until C8 and loses the writer's or subject's name through the shared "A former member" row.
10. Retention (C8) is a new branch in `memoryRetentionJob.ts`, with the same `[forgotten]` word and the same safe-to-run-twice rule.

## Out of scope, recorded as follow-ups

Anonymous reports, mediation and community circles (later phases of ADR-020); blocking someone who shares no community or exchange with you; hiding people from group activities; removing the unused conflict tables; patterns across notes.

## Planning review

| Round | Result | Rule, sweep and disposition |
| --- | --- | --- |
| Self-audit, with one fresh-context reviewer at `06c7d205` | See A's row for the whole pass | For C: two borrowed refusals would have been visibly untrue, so their words change for every cause; an ordinary cancel and a block leave the same page open; reviews, vouches and rating prompts decided (C7); readers fixed at sending (C6); `client_id` and reader ids in the POST; dibs in the lock order; pulse count and names together. |
