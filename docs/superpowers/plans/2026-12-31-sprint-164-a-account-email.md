# Sprint 164 PR A: Email that gets you back in — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development
> (recommended) or superpowers:executing-plans to implement this plan task-by-task.
> **Subagent models:** apply the repository's current model routing rules at execution time.
> Plan is `no-deploy`: PR only. Every merge and deploy waits for the maintainer's explicit word.

**Goal:** A member can confirm an address, reset a password and hear about an offer or an acceptance, and signing out everywhere takes effect at once.
**Architecture:** `notification-service` sends from a database outbox that holds ids only; `auth-service` queues and consumes one-time links, and asks the database, not its own settings, whether email works. A live account check in the shared sign-in middleware refuses tokens older than the member's valid-from time.
**Tech Stack:** the canonical stack in `claude.md` → *System Architecture*.
**Spec:** [PR A design](../specs/2026-12-31-sprint-164-a-account-email-design.md)

---

## File Map

### New files to create

| File | Responsibility |
| --- | --- |
| `infrastructure/postgres/migrations/<build date>-account-email.sql` | Schema in the spec |
| `packages/shared/middleware/liveAccount.ts` | The live account check and its installer |
| `services/auth-service/src/routes/accountEmail.ts`, `src/db/accountTokens.ts` | Reset, confirm, correct; consuming links |
| `services/notification-service/src/email/` (sender, transport, templates, never-write-to list) | The only code that sends |
| `services/notification-service/src/routes/emailOff.ts` | The off link |
| `packages/shared/events/payloads.ts` | What each queued job may carry |
| `packages/shared/src/delivery/deliver.ts` | The delivery gate |
| `apps/frontend/src/pages/{forgot-password,reset-password,confirm-email,email-off}.tsx`, `pages/settings/account.tsx` | Screens |
| `tests/integration/sprint-164-account-email.integration.test.ts` | Crossing and end-to-end checks against a real database |

### Existing files to modify

`services/auth-service/src/routes/auth.ts`, `src/utils/refreshToken.ts`, `src/index.ts`; `services/community-service/src/routes/{members,communities}.ts` (tokens copied, not renewed); `packages/shared/{package.json,events/publisher.ts}` (a new subpath needs `exports` and `typesVersions`, held equal by `exportsTypesVersionsParity.test.ts`); `packages/shared/middleware/auth.ts`, `packages/shared/events/routes.ts`; every service's `src/index.ts` (install the check); the five token readers named in the spec; `services/request-service/src/{routes/matches.ts,routes/providerOffers.ts,routes/requesterOffers.ts,routes/requests.ts,db/inventoryDb.ts,events/directedNotifications.ts,events/completionEvents.ts}`; the other producers in the spec's table (`services/community-service/src/events/votes.ts`, `services/reputation-service/src/routes/providerReviews.ts`, `services/cleanup-service/src/jobs/matchReminderJob.ts`) and the three unconsumed ones; `services/messaging-service/src/socket/messageHandler.ts`; every subscriber's log lines; `services/notification-service/src/{index.ts,events/subscriber.ts,services/notificationService.ts,routes/notifications.ts,lib/expoPush.ts,templates/notificationTemplates.ts}`; `tablePolicy.ts`; the `.env*.example` files and two compose files; `apps/frontend/src/{pages/login.tsx,pages/profile.tsx,components/Layout.tsx,lib/api.ts}`; `apps/mobile/app/(auth)/login.tsx`; docs named in the spec.

### Blocking tests whose expectation changes

| Test | New expectation |
| --- | --- |
| `services/auth-service/tests/unit/authMiddleware.test.ts`, `services/notification-service/tests/regression/sprint-81-sse-auth.test.ts` | The middleware is awaited |
| `services/request-service/tests/regression/sprint-134-bug-074-match-status-guards.test.ts:81` | `match_cancelled` also carries the two people and who cancelled |
| `tests/regression/sprint-150-kg-graph.test.ts:381` | `match_accepted` is no longer a dropped event |
| `services/notification-service/tests/regression/notificationTemplates.test.ts:262,624` | `community_invite` no longer claims email |
| `tests/regression/sprint-133-pr-q-event-routes.test.ts` | Two events move to the routed list |
| `tests/regression/preferredProviderNotification.test.ts`, `services/request-service/tests/regression/sprint-132-directed-borrow.test.ts:48` | The job holds ids; the title and name come from a lookup |
| `tests/integration/sprint-163-votes-that-end.integration.test.ts` | The vote event holds ids; the notice's words don't change |

Search for further ones before Task 3; each changed expectation is listed in the PR with its reason.

---

## ⚠️ Critical Implementation Notes (read before Task 2)

1. Nothing raw is stored: no token, address or link in the outbox, Redis, a log or an event payload. Jobs and logs carry ids only, and `payloads.ts` enforces it for every event, dedicated queues included.
2. Opening a link never changes anything. Tokens travel in the URL fragment and are used by a button press.
3. The reset request answers the same for every address, and the row it may write is one `INSERT … SELECT`, so the work is the same too.
4. Without an installed live check, production refuses authenticated requests. A database error is a 500, not a 401.
5. `FOR SHARE` on the user row comes first in every path that issues a token; reset takes `FOR UPDATE` on it.
6. Only registration, sign-in, refresh and the demo session start a new `iat`. A token built from another copies its `iat` and `exp`.
7. The never-write-to list lives in the sender. A new producer cannot bypass it.
8. A cancelled exchange always reads the same, whoever or whatever cancelled it. B and C depend on that.
9. The email default becomes `TRUE` in `global_preferences`, in `preferences`, in `updateGlobalPreferences` and in `shouldSendNotification`, all together. A member's global off then beats every event row, when queueing and when sending.
10. Email off is a supported state, not an error. The PR must deploy cleanly with none of the new settings present. `notifications.mail_ready()` is the only test of whether email works; it rests on a live lease, never on how recent a row is, and no service reads a mail setting to decide it.
11. New tables must be classified in `tablePolicy.ts`, or the demo reset fails.
12. The new routes never share the limiter of sign-in and refresh.
13. Simulated accounts can sign in with a public password, so they can't change their address, reset, leave or block.
14. Nothing reaches a person except through `deliver()`, which holds its locks until the hand-over is done.

---

## Tasks

New tests start in the changed workspace's `tests/tdd/` and are promoted after their red case is shown; only root `tests/integration/*.integration.test.ts` runs against a database in CI. Read `tests/claude.md` first.

| Task | Files | Acceptance and red case |
| --- | --- | --- |
| 1 Branch and migration | Branch from the reviewed planning head after merging live master; migration, generated `init.sql`, `tablePolicy.ts` | Both appliers and a fresh install agree; running it twice changes nothing; two addresses that differ only by case survive. **Red:** an unclassified table, or the migration fails on case-duplicate addresses. |
| 2 Tests first | `tests/tdd/` in auth, notification and shared; the root integration file | Reset, confirmation, crossing, outbox and live-check cases fail on today's code for the reason they name. **Red:** a case that already passes proves nothing and is rewritten. |
| 3 Live account check | `liveAccount.ts`, `auth.ts` middleware, every service index, the five token readers, socket and stream | A token older than the valid-from time is refused by every service at once; a database error is a 500. One read per request, counted. An idle socket and stream close within a minute. The enumeration test covers every token reader. **Red:** remove one service's installation and production mode refuses its requests; add an unlisted `jwt.verify` and the test fails. |
| 4 Issuing and revoking | `refreshToken.ts`, `auth.ts`, community-service `members.ts` and `communities.ts` | Locks, single-use rotation, copied membership tokens and case-insensitive sign-up and sign-in as specified; every `jwt.sign` and every caller of `generateJWT` is swept, with registration among the four that may start a new time. **Red:** an unlisted issuer passes the gate; a refresh or a join crossing a reset leaves a working token. |
| 5 Reset and confirmation | `accountEmail.ts`, `accountTokens.ts` | Every row of the endpoint table, one-time links, the address binding, limiters of their own, simulated accounts refused, sign-up's account and tokens in one transaction. **Red:** a sign-up whose token step fails leaves an account behind; eleven page loads leave a refresh refused; the request route's answer differs for a known and an unknown address; an old link confirms a corrected one. |
| 6 Sender and delivery gate | `src/email/`, `deliver.ts`, the stream, push and chat hand-overs, `package.json`, spliced lockfile, settings, compose files, health | With no settings: starts, reports `off`, queues nothing. With one setting missing, a refused password, or the sender killed: `mail_ready()` is false on the next request, `capabilities` says so, and no producer writes an outbox row. Every hand-over runs inside `deliver()` and holds its locks until it ends or is cut off at ten seconds. With a local test mail server: sends, retries, reclaims, drops, respects limits; the member's off switch beats an event row that says on. **Red:** kill the sender and the next request still promises email; a hand-over outside the gate; a hanging mail server holds a lock for longer than ten seconds; email is enabled without `SMTP_HOST` and the reset page still offers a link; an off switch is overridden by an event row; a `@test.karmyq.com` address is contacted; a raw link appears in the database or a log. |
| 7 Jobs with ids only, and exchange notices | `payloads.ts`, `events/routes.ts`, the eleven producers, `subscriber.ts`, templates, `notificationService.ts` | The right person is told once, ordinary and admin-proposed; cancelled wording is identical for every cause; `actor_id` gate. Every routed and dedicated job carries only listed fields; old jobs with words are gone after a start. **Red:** put a planted title, name, message and review through every producer and find one in Redis or a log; the accepter is told instead of the other person; a retried job tells someone twice. |
| 8 Web and phone screens | Pages and components in the spec | Keyboard and screen-reader labels, phone width, email-off state, links wait for a press. **Red:** loading the page uses the link; a late answer shows the previous account's address. |
| 9 Operator set-up | `docs/PRODUCTION_DEPLOYMENT.md`, example settings | Someone who has never seen the code can turn email on and off from the page alone. **Red:** a setting used in code is missing from an example file. |
| 10 Guides and ADR | As listed in the spec, landing pages regenerated | Every sentence matches the code. The ADR number comes from the maintainer first. **Red:** a guide promises an email that no kind sends. |
| 11 Contracts | `CONTEXT.md` files, `services/registry.json`, ADR page hashes in `tests/fixtures/sprint-151/adr-json-baseline.json`, promoted tests | Routes, events and tables match. **Red:** the event route gate or the registry disagrees with the code. |
| 12 SDLC quality gates | Full diff | Run `/simplify`, `/code-review` and `/security-review`, then process-reviewer once, each with a line of evidence and every finding resolved or answered. **Red:** a finding with no disposition. |
| 13 Final verification | Pushed candidate head | Type checks for every touched workspace, `npm test -- --force`, root database integration, both migration appliers, `init.sql` drift check, `npm run feedback:check`, generated-page, AGENTS and skill gates, and `/pre-commit-check` once, here only. Record command, SHA, exit status and limits. **Red:** an unrun check is called green. |
| 14 Open the PR and review | `.github/pull_request_template.md`, the lane file | Fill every heading of the template, Review packet and Validation ledger included. Push, read every required CI job, then ask Codex for round 1 under Step 5d at that exact SHA. **Red:** the ledger names another SHA, or a missing job is read as green. |
| 15 Merge and deploy | `/deploy` skill | Only on the maintainer's word for this PR. One merge at a time, version from live master, then health and the maintainer's screen checks on the demo. **Red:** merged on an earlier yes, or while another deploy runs. |

## Ordering and merge

The migration runs before the new binaries and is harmless to the old ones: new columns are nullable, and nothing old sends email by `email_enabled`. Task 6 needs the dependency lane: ask the maintainer who holds it before touching `package.json`. Sprint 163 PR B touches other screens; both edit `docs/BUGS.md`, landing pages and the version, so whichever merges second merges live master and reruns everything. Merging doesn't wait for an email service: the feature stays off until the maintainer adds the settings on the server, which is their step.
