# Sprint 164 PR B: Leaving Karmyq — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development
> (recommended) or superpowers:executing-plans to implement this plan task-by-task.
> **Subagent models:** apply the repository's current model routing rules at execution time.
> Plan is `no-deploy`: PR only. Every merge and deploy waits for the maintainer's explicit word.

**Goal:** A member can delete their account at once, and nobody else loses karma or history.
**Architecture:** `auth-service` rewrites the user row to "A former member" and ends every membership and sign-in in one transaction, then runs a typed inventory of erasure steps that are safe to repeat, once at once and once an hour later.
**Tech Stack:** the canonical stack in `claude.md` → *System Architecture*.
**Spec:** [PR B design](../specs/2026-12-31-sprint-164-b-leaving-karmyq-design.md)

---

## File Map

### New files to create

| File | Responsibility |
| --- | --- |
| `infrastructure/postgres/migrations/<build date>-account-deletion.sql` | Schema in the spec |
| `services/auth-service/src/services/accountErasure/` (inventory, steps, sweep) | What happens to each kind of record, and running it |
| `services/auth-service/src/routes/accountDeletion.ts` | The two endpoints |
| `services/request-service/src/db/closeOpen.ts`, `src/routes/internalClose.ts`, `src/middleware/internalAuth.ts` | Closing and clearing asks, offers, exchanges and items for a person, or between two people. Shared with C: whichever is built first creates `closeOpen.ts` |
| `apps/frontend/src/components/account/LeaveKarmyq.tsx` | The screen |
| `docs/guides/leaving-karmyq.md` | The guide |
| `tests/integration/sprint-164-account-deletion.integration.test.ts`, `tests/integration/sprint-164-person-columns.integration.test.ts` | Crossing and full-search checks; the catalog gate |

### Existing files to modify

`services/auth-service/src/{index.ts,routes/users.ts}`; `services/request-service/src/index.ts`; both tie writers in `services/social-graph-service` (completion and `reconcileEndorsementPair`) skip a deleted account; compose files (internal secret and address for the two services); `tablePolicy.ts`; `scripts/check-demo-health.js` and the probe that feeds it, `scripts/demo/probe-story-rows.js`; `apps/frontend/src/pages/{settings/account.tsx,about/memory.tsx}` and the components that link a person's name; `apps/mobile/app/(tabs)/profile.tsx`; docs named in the spec.

### Gates that must learn about this change

| Gate | Entry |
| --- | --- |
| `services/request-service/tests/regression/sprint-135-request-status-gate.test.ts` and `sprint-137-offer-status-gate.test.ts` | `closeOpen.ts` calls the existing status helpers; it writes no status of its own |
| `services/request-service/tests/regression/sprint-132-directed-audience-gate.test.ts` | Each new statement that names `help_requests`, with its reason |
| `tests/regression/sprint-163-admission-authority.test.ts` | The one membership write in `auth-service`, with its reason |

---

## ⚠️ Critical Implementation Notes (read before Task 2)

1. The user row is never deleted. A `DELETE` would cascade into other people's records.
2. Step 1 alone must make the promise true for name, address and access. Nothing in it may wait for a queue.
3. Every step is safe to run twice, and all of them do run twice.
4. The inventory is the behavior: a new table that points at a person fails the gate until someone decides.
5. Erase karma never. `reputation.karma_records` is off limits (ADR-069).
6. Lock order: user row, then member rows by community id, then community rows. Match and request locks follow the order of the route that handles that status today.
7. Cancelling here publishes the same `match_cancelled` event with the same words as any other cancel. It never says that an account was deleted.
8. Whichever of B and C merges second must classify the other's tables; the gate fails until it does.
9. Never write the member's address or name to a log while erasing them. Log the user id.
10. Only `request-service` closes or clears asks, offers, exchanges and items. `auth-service` asks it to, over the internal route.
11. Every `UPDATE auth.users` in the repository carries `deleted_at IS NULL`, or a waiting save brings the name back.

---

## Tasks

Same test placement rules as PR A.

| Task | Files | Acceptance and red case |
| --- | --- | --- |
| 1 Branch and migration | Branch from live master after A has deployed; migration, `init.sql`, `tablePolicy.ts` | Both appliers and a fresh install agree. **Red:** an unclassified table. |
| 2 Inventory and its gate | `accountErasure/inventory.ts`, the catalog test | Every foreign key to a person and every named person column is delete, clear or keep with a reason. **Red:** add a table that points at `auth.users` and the gate names it. |
| 3 Tests first | The two integration files | Planted words are found everywhere before deletion and nowhere after; every crossing in the spec fails on a naive version. **Red:** the search passes on an empty database. |
| 4 Closing the account | Step 1, both endpoints | Password, hand-over, archive and last-platform-admin rules; name, address and access gone when it commits. **Red:** two leaving admins leave a community with none. |
| 5 Erasing the rest | `closeOpen.ts` and its internal route, steps 2 and 3, sweep, health check | Every step twice gives the same result; a stop after any step is finished by the sweep. **Red:** kill between two steps and the full search still finds a word; the internal route answers without the secret; an ask with a cancelled exchange keeps its text. |
| 6 Other people's records | Notices by `actor_id`, reviews, comments, ties, completion projection | Karma totals and other members' histories are identical before and after, by a stored comparison. **Red:** one karma row or match changes. |
| 7 Web and phone screens | Leave section, former-member display, `/about/memory` | What the page promises comes from the endpoint. No link, vouch or message is offered for a former member. **Red:** an old browser tab still shows the member's name after deletion. |
| 8 Guides and ADR | As listed in the spec, landing pages regenerated | The guide, the page and the behavior say the same, including what can't be reached. **Red:** the guide promises more than the inventory does. |
| 9 Contracts | `CONTEXT.md`, `registry.json`, ADR page hashes, promoted tests | Endpoints and tables match. **Red:** the registry lacks an endpoint. |
| 10 SDLC quality gates | Full diff | Run `/simplify`, `/code-review` and `/security-review`, then process-reviewer once, each with a line of evidence and every finding resolved or answered. **Red:** a finding with no disposition. |
| 11 Final verification | Pushed candidate head | Type checks for every touched workspace, `npm test -- --force`, root database integration, both migration appliers, `init.sql` drift check, `npm run feedback:check`, generated-page, AGENTS and skill gates, and `/pre-commit-check` once, here only. Record command, SHA, exit status and limits. **Red:** an unrun check is called green. |
| 12 Open the PR and review | `.github/pull_request_template.md`, the lane file | Fill every heading of the template, Review packet and Validation ledger included. Push, read every required CI job, then ask Codex for round 1 under Step 5d at that exact SHA. **Red:** the ledger names another SHA, or a missing job is read as green. |
| 13 Merge and deploy | `/deploy` skill | Only on the maintainer's word for this PR. One merge at a time, version from live master, then health and the maintainer's screen checks on the demo. **Red:** merged on an earlier yes, or while another deploy runs. |

## Ordering and merge

Starts after A is merged and deployed. Shares `tablePolicy.ts`, `pages/settings/account.tsx`, `docs/concepts/designed-to-forget.md`, `registry.json`, `docs/BUGS.md` and the version with C. The second to merge takes live master, adds the other's tables to the inventory (blocks: delete in both directions; notes and readers: keep under C8) and reruns everything. The migration is harmless to old binaries.
