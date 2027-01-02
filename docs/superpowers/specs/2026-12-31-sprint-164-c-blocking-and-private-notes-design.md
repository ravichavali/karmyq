# Sprint 164 PR C: Blocking and the private note — Design Spec

**Date:** 2026-12-31
**Status:** Draft for planning review round 4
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
| C3 | Both keep the record of their own past exchanges and old messages with each other; nothing new can be sent. For the helper that record is a **past view**: the ask's title as it was when the block was made, and the exchange itself. The ask's page as it is now is hidden. | It is their own record, and the person who blocked may need it for a note. What the other person writes afterwards is not. |
| C4 | Both stay in the community. Member lists, votes, group activities and an admin's duties don't change. | A block is personal. Removing someone is the community's step. |
| C5 | A note carries the writer's name. | The people reading it have to be able to talk to the writer. The form says so before anything is written. |
| C6 | The people who can read a note are those the form showed, community admins and platform admins alike. Nobody is added later unless the writer says so. If all of them stop being admins, the writer is told and can send it on to whoever is eligible then. | Otherwise the person it is about, if they are an admin, could appoint a friend to read it. |
| C7 | A vouch or a new provider review between two blocked people is refused; a private rating of an exchange they finished is still possible, but Home stops asking for it. | A vouch and a review are public words about the other person. A private rating reaches nobody. |
| C8 | A note's words are forgotten 180 days after it is closed, never while it is open. The one exception is the writer deleting their account, which erases them at once (B6). | The same window as finished exchanges (ADR-069); and someone who leaves takes their messages with them. |
| C9 | You can block someone whose name Karmyq already shows you: a member of a community you are both in, the other side of a match, provider offer or conversation, the person behind an ask you can read, or someone with a provider page. Anyone else answers like an unknown person. | Otherwise blocking an id would be a way to learn a stranger's name. |

---

## Data Model

One migration, `20261231-member-blocks-and-private-notes.sql` (renamed to the build date), under the same rules as A's.

| Object | Shape |
| --- | --- |
| `requests.member_blocks` | `blocker_id`, `blocked_id` (FKs to `auth.users`, cascade), `created_at`; primary key on the pair, `CHECK (blocker_id <> blocked_id)`, index on `blocked_id`. No reason column, on purpose. |
| `requests.blocked_pair(a uuid, b uuid)` | `STABLE` SQL function: true when either has blocked the other; false when either is NULL. **The one definition of "blocked"** for every service. |
| `requests.matches` | Add `past_title text`. The block's transaction copies the ask's title into it for every match between the two; lifting the last block between them sets it back to NULL. Retention and account deletion clear it together with the ask's title. |
| `governance.private_notes` | `id`, `client_id` (unique per writer, so a repeated send is harmless), `community_id`, `author_id`, `subject_id` (NULL when the note names nobody), `body` (10 to 4000 characters), `related_match_id` (NULL unless the writer was a party to it), `audience` (`community_admins` or `platform_admins`), `state` (`open`, `closed`), `reply`, `closed_by`, `created_at`, `closed_at`, `words_forgotten_at`, `writer_told_at` (when the writer was told that nobody is left to read it). |
| `governance.private_note_readers` | `note_id`, `reader_id`, `added_at`, `read_at` (NULL until opened). One row for each person the note was sent to, community admin or platform admin. |

All tables are classified `reset` in `tablePolicy.ts`. The unused `governance.conflict_cases` and `conflict_mediators` stay untouched: their "accuser" and "accused" shape is the opposite of ADR-020's tone. Removing them is a follow-up.

---

## What a block changes

`request-service` owns blocks, because almost everything a block must close lives there. The rule is one predicate, `NOT requests.blocked_pair(viewer, other)`, added to the shared builders rather than route by route.

| Place | Change |
| --- | --- |
| **Asks, shared rule** (`src/db/eligibility.ts`) | `requestReachableSql`, `requestReadableSql` and `getRequestReachability` leave out an ask whose requester is blocked. The predicate applies to **every** arm except "it is my own ask". That includes the arm for someone who already had a match on it, which today opens the live ask for a match in any status (`eligibility.ts:79-87`), and the arms for a directed ask and a chosen provider. This covers browse, ask detail, the basic feed, path context, relationship context and the check before any offer. |
| **The past view** (`GET /requests/:id`, `GET /matches`, `GET /matches/:id`, and the other own-history readers of `help_requests`: `/me/memory`, the rating prompt, `GET` of one's own provider offers and dibs) | For a viewer who had a match on the ask of someone they are now blocked with, `GET /requests/:id` answers from the **match row**, in the ordinary shape of a closed ask: `past_title`, the match's status and dates, and the other person's name. Description, details, place, time, communities, urgency and today's status are left out, and nothing in it can be pressed except the private rating of a finished exchange (C7). Lists take the title from `past_title` too, and leave out a description or an offer's own text. An offer or dibs that never became a match is listed as "An earlier ask". So the link in an ordinary "cancelled" notice still opens a page, and nothing the other person writes after the block can be read through it. The requester reads their own ask as before. |
| **Notices already stored** (`notifications.notifications`) | The block's transaction deletes both people's stored notices that announce something of the other's that is now hidden: a new ask, a private ask, an offer, a suggestion. Notices about an exchange that happened stay. |
| **Asks, own queries** (`src/routes/requests.ts`) | The curated feed, the sister-community feed and `/community/:id/open-asks` don't use the shared rule today and need the predicate themselves. The community pulse counts and names people without knowing the viewer: it takes the viewer, so its open-asks number equals the list, and a blocked helper leaves both the names and the count, because the headline may never outrun the names (`requests.ts`, `fetchCommunityPulse`). The first-exchange stories do the same. |
| **Directed asks and borrowing** (`directedAudience.ts`, `inventoryDb.ts`) | Neither sees or can borrow the other's own items; an open borrow ask between them is closed. For an item the community owns, a blocked admin isn't a recipient; with no other admin the answer keeps the code `NO_RECIPIENT`, and its words change **for every cause** to "Nobody can take this ask right now", because today's "No other active admin" would be visibly untrue. |
| **Offers of help** (`matches.ts`, `offers.ts`, `providerOffersDb.ts`, `offersDb.ts`, `dibs.ts`, `dibsDb.ts`) | No creating, accepting or nominating between them; standing offers, provider listings and rate cards of one are not shown to the other. |
| **Admin suggestions** (`adminActions.ts`) | A match between them can't be proposed. Today's refusal, "Proposed user is not a member of this request's community", would be visibly untrue, so its words change **for every cause** to "This person can't be suggested for this ask". |
| **Reviews and vouches** (`reputation-service/src/routes/providerReviews.ts`, `auth-service/src/routes/skills.ts`) | C7. Refused with the words each route already uses for someone who isn't eligible, reworded where they would be untrue. Reading public reviews doesn't change. |
| **Messages** (`messageService.ts`, `messageHandler.ts`) | `sendMessage`, joining a room and creating a conversation are refused. A message stored just before the block isn't pushed to a socket after it. Reading old ones stays (C3). |
| **Notices** (`createNotification`, `expoPush.ts`) | A notice whose `actor_id` is blocked with the recipient is not created, in the app, by phone push or by email. One guarded function decides whether the notice is stored, and PR A's delivery gate decides again at each hand-over. Two exceptions: `match_cancelled`, which names nobody, and notices someone gets **as an admin** (a request to join, for example), because an admin's duties don't change (C4). `new_request`, provider matching and the on-duty count filter their audience before they create anything. |
| **Hints** (`trustGraph.ts`) | `/relationships/fading` stops suggesting "reconnect" with a blocked person. The graph doesn't change. `/me/memory` keeps its entries and takes their titles from the past view. |

**What a refusal looks like:** an ask that can't be seen answers exactly like one that doesn't exist (404), unless the viewer had a match on it, when it opens as the past view, a refused offer like one outside its audience (`REQUEST_NOT_REACHABLE`), and a closed conversation shows both people "This conversation is closed" with no box to type in. Nothing else closes a conversation today, so someone who knows Karmyq well can tell; the maintainer chose that neither can message, and the guide is honest about it. No answer, code, count or log line shown to a member or an admin contains the word "block" unless the caller made that block.

**The gate that keeps this true:** a regression test enumerates every query in the services that returns or acts on another person's ask, offer, item, provider profile or message. Each must contain the predicate, go through a shared builder that does, or be listed with a reason (own records, community counts, exports, admin duties, scheduled jobs). It includes a known-bad query, so an empty list cannot pass.

**What a block can't hide:** the other person may guess, for example because an exchange was cancelled, a conversation closed, or an ask they once helped with no longer changes. The guide and the confirmation say "They won't be told. They may still notice."

## What a private note is

1. **Where:** "Something felt off" on a member's row, on an exchange page beside "Cancel", and in the community page's menu. It offers the block and the note together; either can be used alone.
2. **Before writing**, the form says who will read it (community admins by name, platform admins by role), that they will see the writer's name, that the person it is about won't be shown it, and that for danger right now the writer should call the local emergency number first.
3. **Who can read it.** Two things must both hold at every read: the person has a row in `private_note_readers`, written when the writer sent the note to them, **and** they still hold that role live.
   - `community_admins`: the active admins of that community at the moment of sending, without the person it is about and the writer.
   - `platform_admins`: used only when that leaves nobody. Their ids are stored at the moment of sending, in the same way. Someone made a platform admin later can't read it.
   - Platform admins with a simulated account are never readers: their password is public.
   - The person it is about can never read it, whatever role they gain, **including platform admin**.
   - Moderators don't read notes.
   - One thing this can show: if the person is the only admin of your community **and** the only platform admin, "nobody can read this" says so. That is limited to people in your own community, and it is accepted.
   - If nobody at all is eligible, the form says so before the writer starts and the server answers 409 `NO_READER`. Nothing is stored.
   - **When nobody is left.** If every reader has lost the role while the note is open, no one is added. The daily pass tells the writer once, in the app and by email ("Nobody who got your note is an admin any more"), and their own notes page shows who could read it now and asks "Send it to them too?". Only the writer's yes adds readers.
4. **What a reader can do:** read it, mark it closed, and write one reply that the writer sees. That also holds for a note about someone who has since left Karmyq. If the **writer** has left, the same readers still find it in their list and can open it, closed and empty: "The person who wrote this has left Karmyq, and their words are gone." It no longer says who it was about, and can't be answered. Removing a member stays the separate step it is today.
5. **What the writer sees:** their own notes, "Sent", "Read" once anyone eligible has opened it, "Closed", and the reply. Not who read it.
6. **No trace for the subject:** admins see only notes they may read, with no count or gap that shows others exist. An admin who is the subject sees nothing. Notes are not in the community export (`routes/export.ts`), activity, statistics, trust, the event payloads or the logs.
7. **Notice to readers:** in the app and by email, "A member sent the admins of {community} a private note", or "A member sent Karmyq's platform admins a private note". No name, no words, no hint of the subject. The writer isn't named either, because the notice may be read over a shoulder.

---

## API Endpoints

| Method and path | Auth | Body | Answer |
| --- | --- | --- | --- |
| `GET /requests/blocks` | member | | The caller's own blocks: id, since when, and the name **only while C9 would still show it**, worked out as if the block weren't there; otherwise `name: null`, shown as "Someone you blocked". Never who blocked the caller. |
| `PUT /requests/blocks/:userId` | member | | 200, also when already blocked. The answer carries no name. 404, word for word the same, for an unknown person, a deleted one, and someone C9 doesn't cover. At most 20 new blocks a day. Refuses oneself. 403 for a simulated account: their password is public, and a block between two of them would break the demo's stories. |
| `DELETE /requests/blocks/:userId` | member | | 200, also when there was none. Works by id whether or not the name is shown. |
| `GET /communities/:id/private-notes/readers` | active member | `?subject=` | `{ audience, names, readers_key }`. **The subject is checked first, by the same function as the POST below**: 404 for anyone this writer couldn't name in a note, before any audience is worked out. For community admins, their names, which a member can already see. For platform admins only "the people who run Karmyq", with no names and **no number**, because the writer may share no community with them (ADR-111), and a number that changes with the subject would say who is one. `readers_key` is a keyed hash (HMAC) over the writer, the community, the subject and the reader ids, so two keys can't be compared with each other. |
| `POST /communities/:id/private-notes` | active member | `subject_id?`, `body`, `related_match_id?`, `client_id`, `readers_key` (what the form showed) | 201, also for a repeated `client_id`; 409 `READERS_CHANGED` when the readers are no longer those; 409 `NO_READER`; 404 for a `subject_id` who has never been a member of this community and isn't the other person of `related_match_id`, or who has deleted their account, the same as for an unknown person |
| `POST /communities/private-notes/:noteId/send-on` | the writer | `readers_key` | Only for an open note that nobody can read any more. Adds the people eligible now, after the writer has seen who they are. 200; 409 `READERS_CHANGED`, `NO_READER` or `STILL_READABLE` |
| `GET /communities/:id/private-notes` | active admin | | Notes this admin may read |
| `GET /communities/private-notes/platform` | live platform admin | | Notes sent to this platform admin |
| `GET /communities/private-notes/mine` | member | | The caller's own notes and their state, with "nobody left to read it" where that is so |
| `GET /communities/private-notes/:noteId` | eligible reader or the writer | | One note, or the empty one its writer left behind (B6), to the same readers; anyone else gets 404. A reader's first open records a read. |
| `POST /communities/private-notes/:noteId/close` | eligible reader | `reply?` | 200; 409 when already closed, a note whose writer has left included |

**Platform admins must exist.** ADR-105 starts every environment with none, and a demo reset clears them. So before PR C is merged, the maintainer names a real account of theirs (not a simulated one) and approves one SQL grant on the demo, done the way ADR-105 describes and checked with `GET /users/me/platform-role`. PR C adds to the demo health check that at least one live platform admin exists who is neither simulated nor, once PR B is in, deleted; the public report says only yes or no. The demo reset's steps (`docs/guides/demo-data.md`) gain the grant as the last one, and the reset isn't finished until that check passes. If there is none all the same, `NO_READER` is the honest answer, and the form offers the block and the emergency advice without promising a reader.

All paths sit under web routes that are already proxied. `/requests/blocks` and `/communities/private-notes` are mounted before the `/:id` routes, or Express would read them as ids. Someone who has left the community can still read their own notes. Demo sessions can't write; the demo persona has no notes. A member can send at most 5 notes a day.

Every people field goes through `packages/shared/src/privacy/personFields.ts`: new row types `member_block` and `private_note`, with a `note_reader` and a `note_writer` audience, added to the disclosure gate (ADR-111).

---

## Frontend Changes

| Screen | Change |
| --- | --- |
| `components/safety/SomethingFeltOff.tsx` (new) | The one dialog for block, note or both. Three short steps at most. |
| `components/safety/BlockButton.tsx` (new) | Confirmation in plain words: what changes, what doesn't, "They won't be told. They may still notice." |
| Member rows (`BrowseTab.tsx`, `ActiveTab.tsx`), exchange page, chat header | A quiet "Something felt off" in the existing menu, never beside the main button |
| `pages/settings/account.tsx` | Blocked people, with "Unblock"; and "Notes you've sent", with "Send it to them too?" when nobody is left to read one |
| `pages/requests/[id].tsx`, `pages/matches` | The past view: title, dates, what became of it, and the old messages. No button but the private rating (C7). |
| `components/community/tabs/StewardshipTab.tsx` | "Private notes" for admins, showing only what they may read |
| `pages/admin/private-notes.tsx` (new) | The same list for platform admins |
| `ChatWindow.tsx`, `FloatingChat.tsx`, `InlineChat.tsx`, `useMessaging.ts` | "This conversation is closed", no box, no retry loop |
| Mobile | The past view needs nothing new, because it has the shape of a closed ask. The server's refusals are shown in words in chat and offers. Blocking and notes open the web page. |

---

## State and Concurrency

| Work | What can go stale | Where it is checked again | Failure-path test |
| --- | --- | --- | --- |
| An offer, acceptance, suggestion, borrow ask, dibs, provider offer, message, conversation, review, vouch or notice crosses a block | The other writer checked before the block committed and writes after it | One advisory transaction lock per unordered pair, taken **first**, before any request, match or item row. The block takes it; every writer above takes it and then reads `blocked_pair` inside the same transaction | Crossing tests in both orders for each writer: never a live exchange, offer, new message, review, vouch or notice between two blocked people |
| The block closes several open things at once | Deadlock with accept or cancel | After the pair lock, `closeOpen.ts` with both people, in the lock order PR B's spec gives (dibs, then by status; provider offers and borrow asks with their ask). Bounded retry, then 503 with nothing changed. The block and its closings are one transaction | Block against accept, cancel and complete at the same moment |
| A completion commits just before the block | The exchange would be cancelled after it was finished | The guarded update finds nothing `matched`, and the completed exchange stays | Crossing test |
| A socket already in the room | Messages keep flowing | `sendMessage` checks in its transaction for the socket and REST alike. The block also removes both people's sockets from their shared rooms at PR A's next minute check | An open socket pair, block, send: refused both ways |
| A notice about someone being blocked at that moment | The notice is stored after the block committed | `createNotification` takes the pair lock **first** in its own transaction, then reads `blocked_pair`, then does the once-only check, the insert and the outbox row (PR A put them on one client). A fan-out does this for each recipient, one short transaction each | Both orders: notice first, then the block deletes it or keeps it under the rule above; block first, then nothing in the app or in the outbox. **Red:** check and insert on two connections |
| A notice, push, email or chat message already stored when the block commits | It reaches the other person after the block | PR A's delivery gate, to which this PR adds the pair lock, taken **first** and held until the hand-over is done, and `blocked_pair`. The same two exceptions apply as for storing a notice | For each of the four ways out: a hand-over in progress makes the block wait, ten seconds at most; block first, and nothing leaves, and the email ends `dropped` |
| The ask is edited while the block is being made | The past view shows words written after the block | The title is copied once, in the block's transaction, and never read from the ask again. An edit that commits after the copy stays in the live ask only | An edit crossing the block in both orders, then one a day later: the past view never changes |
| Admins change while a note is being written | The form showed two readers, and now the subject is one of the admins, or the only one | The POST carries what the form showed; the server recomputes under a lock on the community's admin rows, and on the platform-admin rows when they are the audience, stores the reader rows in the same transaction, and answers `READERS_CHANGED`; the words are kept and the form shows the new readers | Subject promoted while the form is open; the only other admin leaves |
| The last reader loses the role while the note is being sent on, or a new admin appears | The writer agrees to one person and another is added | `send-on` recomputes under the same lock on the admin rows and compares `readers_key` | `READERS_CHANGED`, and nobody is added |
| Someone loses the admin role with a note open on screen | They close or read on | Live role in the transaction (ADR-102) | 404 after the demotion |
| Two admins close at once | Two replies | Row lock on the note | One 200, one 409 with the first reply kept |
| The note form or the block list belongs to the previous account | A note is sent as someone else | `getAuthSessionGeneration` captured when the form opens; a mismatch refuses to send and clears the words | Switch account in another tab, then send |
| Offline or failed send | The words are lost, or a second press sends twice | The form keeps the words until a 201, with a client-made id that makes a repeat harmless | Failure, retry: one note |
| The words of a half-written note | Left on a shared device | Never stored in the browser; closing asks first | No trace in storage |

**Screen checks:** component tests at desktop and phone widths before merge. On the demo after deploy, the maintainer checks with two throwaway accounts they make there. No direct database change on the demo.

---

## User Guide & Doc Updates

- New guide `docs/guides/feeling-safe-guide.md`: blocking, the private note, what each does and doesn't do, when to call for help instead.
- `docs/guides/demo-data.md`: the platform-admin grant after a reset.
- `docs/guides/community-admin-guide.md`: receiving a note, and what a fair response looks like in ADR-020's order: talk, mediate, then the community, then removal.
- `docs/guides/profile-guide.md`, `docs/guides/managing-commitments-guide.md`, `docs/concepts/designed-to-forget.md` (a note's words).
- New ADR, "Blocking and private notes" (number allocated by the maintainer). Amend ADR-020 (what now exists), ADR-111 (two new audiences) and ADR-105 (platform admins may read the notes sent to them, and what that needs from an operator).
- `services/request-service/CONTEXT.md`, `services/community-service/CONTEXT.md`, `services/messaging-service/CONTEXT.md`, `services/notification-service/CONTEXT.md`, `services/registry.json`, generated landing pages.

---

## Critical Implementation Notes

1. `requests.blocked_pair` is the only definition of a block. No service writes its own version.
2. The pair lock comes before every other lock, in the block and in every writer it races, `createNotification` and the delivery gate included. The check and the write are one transaction, and the gate holds the lock until the hand-over is done.
3. A refusal never says why. The admin's view of a refused suggestion counts as a disclosure too.
4. A cancellation caused by a block is word for word an ordinary one.
5. A note's readers, platform admins included, are stored when it is sent and checked live at every read: both must hold. Only the writer can add anyone later, after seeing who.
6. The person a note is about is excluded by id in every audience, platform admin included.
7. Notices, emails, logs and event payloads about a note carry ids only, and never the subject's.
8. A block or a note never touches karma, trust, standing or feed ranking for anyone else.
9. Whichever of B and C merges second classifies the other's tables. On deletion, blocks in both directions go, and so do the words of notes and replies the person wrote, before the answer. A note **about** them keeps its words until C8 and shows "A former member". The note's reader rows stay, so its readers can open the empty note; rows in which the leaver was the reader go. In B's trigger the writer's part is "owner", and the subject's and the closer's part is "kept": no new note about someone who has left, but an admin can still answer one.
10. Retention (C8) is a new branch in `memoryRetentionJob.ts`, with the same `[forgotten]` word and the same safe-to-run-twice rule.
11. After a block, the helper never reads the live ask again by any route. The past view comes from the match row and its `past_title`.
12. Blocking never teaches a name: C9 decides who can be blocked and when a name is listed, and every refusal is the same 404. Every route that takes a person's id, previews included, checks the id before it works anything out.
13. Don't merge before a real platform admin exists on the demo and the health check can see one.

## Out of scope, recorded as follow-ups

Anonymous reports, mediation and community circles (later phases of ADR-020); blocking someone Karmyq doesn't show you (C9); hiding people from group activities; removing the unused conflict tables; patterns across notes.

## Planning review

| Round | Result | Rule, sweep and disposition |
| --- | --- | --- |
| Self-audit, with one fresh-context reviewer at `06c7d205` | See A's row for the whole pass | For C: two borrowed refusals would have been visibly untrue, so their words change for every cause; an ordinary cancel and a block leave the same page open; reviews, vouches and rating prompts decided (C7); readers fixed at sending (C6); `client_id` and reader ids in the POST; dibs in the lock order; pulse count and names together. |
| Codex round 1 at `6b418636` | See A's row for the whole round. Five P1 here, all confirmed in the code. | **7. A former helper could still read a blocked person's live ask.** Rule: a past record is a copy, not a window. Swept: every arm of `requestReadableSql` and every own-history reader that takes a title, description or offer text from the live row. This replaces the self-audit's answer, which kept the arm to avoid giving the block away; the past view does both. Found besides: stored notices that still announced a live ask. |
| | | **8. Blocking an id could teach a name.** Rule: no new route may show a person ADR-111 wouldn't. Swept: every route in this spec that takes a person's id or returns a name. Found besides: a note's `subject_id`, and naming platform admins to someone who shares no community with them. Fix: C9, the same 404, names only in context. |
| | | **9. Platform admins could be added after sending.** Rule: a promise about who reads holds for every audience. Swept: C6, B6, the reader rules, the endpoints, the notes. Fix: platform readers are stored at sending; only the writer can send a note on; a note that can reach nobody is not kept for ever. |
| | | **10. The fallback assumed a platform admin.** Rule: what a promise needs from an operator is a step with a check. Swept: every operator step in the three plans (mail settings fail closed through `mail_ready()`; the internal secret is checked by its route). Fix: the grant before the merge, a health check, the reset runbook. |
| | | **11. A notice could cross the block.** Rule: check and write in one transaction, under the lock the other side takes. Swept: every writer between two people. Found besides: suggestions, conversations, reviews, vouches, phone pushes and the email claim. Fix: all are in the pair-lock rule and the crossing tests. |
| Codex round 2 at `888b399a` | See A's row for the whole round. C's half of 4 and 6, and the P2 here; all confirmed. | **4. A push, email or live notice could follow the block.** Fix: the pair lock joins PR A's delivery gate. Swept: the four ways out, and the chat socket, which round 1's fix had left out. |
| | | **6. A leaver's note was kept.** Fix: C8, critical note 9 and the merge rule with B. |
| | | **7 (P2). The readers preview didn't check its subject.** Rule: every route that takes a person's id checks it first. Swept: every route here. Found besides: the number of platform admins, and a `readers_key` that could be compared between two subjects, each gave away who is one. Fix: one shared check, no number, a keyed hash. |
| Codex round 3 at `595bc5e0` | See B's row for the whole round. C's half of 2 and 3. | The readers' access to an emptied note, what it shows, and the reply to a note about someone who has left are now stated in the reader rules, the endpoints and critical note 9. |
