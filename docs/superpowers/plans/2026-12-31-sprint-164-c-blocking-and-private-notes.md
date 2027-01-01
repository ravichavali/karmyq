# Sprint 164 PR C: Blocking and the private note — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development
> (recommended) or superpowers:executing-plans to implement this plan task-by-task.
> **Subagent models:** apply the repository's current model routing rules at execution time.
> Plan is `no-deploy`: PR only. Every merge and deploy waits for the maintainer's explicit word.

**Goal:** A member can block someone quietly and tell the right people privately that something felt off.
**Architecture:** One database function defines a block, shared query builders apply it, and a per-pair lock settles every race. A helper's past exchange is read from the match row, never from the live ask. Notes live in `community-service`; their readers are stored when the note is sent and checked live at each read.
**Tech Stack:** the canonical stack in `claude.md` → *System Architecture*.
**Spec:** [PR C design](../specs/2026-12-31-sprint-164-c-blocking-and-private-notes-design.md)

---

## File Map

### New files to create

| File | Responsibility |
| --- | --- |
| `infrastructure/postgres/migrations/<build date>-member-blocks-and-private-notes.sql` | Schema and `requests.blocked_pair` |
| `services/request-service/src/{routes/blocks.ts,db/blocksDb.ts}` | Blocking and closing what is open |
| `services/request-service/src/db/closeOpen.ts` | Closing what is open between two people. Shared with B: whichever is built first creates it, to the contract in B's spec |
| `packages/shared/src/safety/pairLock.ts` | The per-pair lock key and the predicate text, used by every service that writes between two people |
| `services/community-service/src/{routes/privateNotes.ts,database/privateNotesDb.ts}` | Notes and who may read them |
| `apps/frontend/src/components/safety/`, `apps/frontend/src/pages/admin/private-notes.tsx` | Screens |
| `docs/guides/feeling-safe-guide.md` | The guide |
| `tests/integration/sprint-164-member-blocks.integration.test.ts`, `tests/integration/sprint-164-private-notes.integration.test.ts`, `tests/regression/sprint-164-block-coverage-gate.test.ts` | Crossing tests, reader matrix, coverage gate |

### Existing files to modify

`services/request-service/src/`: `index.ts`, `db/{eligibility,directedAudience,inventoryDb,offersDb,providerOffersDb,dibsDb}.ts`, `routes/{requests,matches,offers,dibs,providers,providerOffers,requesterOffers,adminActions,collectives}.ts`, `services/providerReachService.ts`; `services/messaging-service/src/{services/messageService.ts,socket/messageHandler.ts}`; `packages/shared/src/delivery/deliver.ts` (the pair lock); `services/notification-service/src/{events/subscriber.ts,services/notificationService.ts,lib/expoPush.ts,email/}`; `services/social-graph-service/src/routes/trustGraph.ts`; `services/reputation-service/src/routes/providerReviews.ts`; `services/auth-service/src/routes/skills.ts`; `services/community-service/src/index.ts`; `services/cleanup-service/src/jobs/memoryRetentionJob.ts`; `packages/shared/src/privacy/personFields.ts`; `packages/shared/package.json` (`exports` and `typesVersions` together); `tablePolicy.ts`; `scripts/demo/probe-story-rows.js` and `scripts/check-demo-health.js` (a live platform admin exists); the reset steps in `docs/guides/demo-data.md`; the allowlist in `services/request-service/tests/regression/sprint-132-directed-audience-gate.test.ts`, which pins a hash of each unguarded statement that names `help_requests`; frontend and mobile files in the spec; docs named in the spec.

---

## ⚠️ Critical Implementation Notes (read before Task 2)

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

---

## Tasks

Same test placement rules as PR A.

| Task | Files | Acceptance and red case |
| --- | --- | --- |
| 1 Branch and migration | Branch from live master after A has deployed; migration, `init.sql`, `tablePolicy.ts` | Both appliers and a fresh install agree; `blocked_pair` is true in both directions and false for NULL; `past_title` is covered by retention and, if B is in, by the inventory. **Red:** an unclassified table or a one-way answer. |
| 2 Coverage gate and tests first | The gate and the two integration files | The gate lists every query in the spec's table and fails on today's code. **Red:** its known-bad query passes. |
| 3 Blocking | `blocks.ts`, `blocksDb.ts`, `pairLock.ts` | One transaction closes everything open between two people; repeating is harmless; only the blocker can lift it; C9 decides who can be blocked and named. **Red:** a stranger's id gives a name, or a different answer from an unknown id; a block commits and an exchange in progress survives. |
| 4 Asks, offers, items | Request-service files | The shared rule, the three queries outside it, pulse, directed asks, borrowing, dibs, providers and admin suggestions; the past view for a former helper, for a match in each status. **Red:** the requester edits the ask after the block and the former helper sees it by any route; an ask hidden in one list appears in another, or the pulse number differs from the list. |
| 5 Messages, notices, hints, reviews, vouches | Messaging, notification, social-graph, reputation and auth files | Nothing new passes between two blocked people by any route; old records stay readable. **Red:** a socket already in the room still delivers; a phone push goes out for a notice that wasn't stored. |
| 6 Races | Every writer in the spec's table | Both orders for each, `createNotification` and the four hand-overs of the delivery gate included. **Red:** a push or a live message leaves after the block committed; the notice check and its insert run on two connections; remove the pair lock from one writer and its crossing test fails. |
| 7 Private notes | `privateNotes.ts`, `privateNotesDb.ts`, `personFields.ts`, retention | One matrix: writer, subject, eligible admin, moderator, member, outsider, former admin, platform admin, subject as platform admin; before and after promotions and departures; an admin or platform admin appointed after sending sees nothing; with no reader left the writer is told and can send it on. The preview and the POST refuse the same subjects with the same 404. Once B is in, the matrix also covers a writer, a subject and a reader who have left: the emptied note opens for its readers, and a note about a leaver can be answered. **Red:** two subjects give answers that show which one is a platform admin; a later platform admin can read a note without the writer's yes; the subject can read, count or infer a note in any role. |
| 8 Web and phone screens | Safety components, account page, stewardship tab, platform page, chat | Readers are named before writing; words survive a failed send and never outlive the account. **Red:** a refusal shown to anyone but the blocker says "blocked". |
| 9 Platform admin on the demo | Health probe, reset runbook | The check is red with no live, real platform admin and green with one; it prints no name or id. Ask the maintainer for the account and for their word on the one SQL grant; never do it on an earlier yes. **Red:** a simulated or deleted account turns it green. |
| 10 Guides and ADR | As listed in the spec, landing pages regenerated | ADR-020 and the new ADR agree; the guide says plainly what a block can't hide. **Red:** a guide promises that the other person can't find out. |
| 11 Contracts | Four `CONTEXT.md` files, `registry.json`, disclosure inventory, ADR page hashes, promoted tests | Routes, tables and audiences match. **Red:** a note field leaves through a route the disclosure gate doesn't know. |
| 12 SDLC quality gates | Full diff | Run `/simplify`, `/code-review` and `/security-review`, then process-reviewer once, each with a line of evidence and every finding resolved or answered. **Red:** a finding with no disposition. |
| 13 Final verification | Pushed candidate head | Type checks for every touched workspace, `npm test -- --force`, root database integration, both migration appliers, `init.sql` drift check, `npm run feedback:check`, generated-page, AGENTS and skill gates, and `/pre-commit-check` once, here only. Record command, SHA, exit status and limits. **Red:** an unrun check is called green. |
| 14 Open the PR and review | `.github/pull_request_template.md`, the lane file | Fill every heading of the template, Review packet and Validation ledger included. Push, read every required CI job, then ask Codex for round 1 under Step 5d at that exact SHA. **Red:** the ledger names another SHA, or a missing job is read as green. |
| 15 Merge and deploy | `/deploy` skill | Only on the maintainer's word for this PR, and only when a real platform admin exists on the demo. One merge at a time, version from live master, then health and the maintainer's screen checks on the demo. **Red:** merged on an earlier yes, or while another deploy runs. |

## Ordering and merge

Starts after A is merged and deployed. Shared files with B are listed in B's plan; the same rule applies. Old binaries ignore the new tables, but a block only holds once every service runs the new code, so the deploy counts as done when all of them are healthy. Provider pages and admin suggestions overlap no open PR today; check again when the branch is cut.
