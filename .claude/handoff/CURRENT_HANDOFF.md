# Sprint 164: basics and safety (PR A in review), with Sprint 163 PR B still to build

**Goal of Sprint 164:** A member can get back into their account, leave Karmyq completely, and keep away from someone who doesn't feel safe.

**Roles for this sprint (maintainer, 2026-12-31):** Claude plans and builds; Codex reviews both.

| Branch | State | Read |
| --- | --- | --- |
| `docs/sprint-164-basics-and-safety` | Planning, done. Four Codex rounds (11, 6, 4, then 1 P1), all findings fixed. The maintainer accepted the plan at the hard cap on 2027-01-02. It rides with PR A. | The specs and plans below |
| `feature/sprint-164-account-email` | PR A, built. Its state is in the lane file. Not merged. | [lane-sprint-164-account-email.md](lane-sprint-164-account-email.md) |
| Sprint 163 PR B, only real controls | Not started. It gets its row and lane file when its branch is cut. | Sprint 163 section below |

## Sprint 164

| PR | Spec | Plan | Starts |
| --- | --- | --- | --- |
| A: email that gets you back in | [design](../../docs/superpowers/specs/2026-12-31-sprint-164-a-account-email-design.md) | [plan](../../docs/superpowers/plans/2026-12-31-sprint-164-a-account-email.md) | Built; see its lane file |
| B: leaving Karmyq | [design](../../docs/superpowers/specs/2026-12-31-sprint-164-b-leaving-karmyq-design.md) | [plan](../../docs/superpowers/plans/2026-12-31-sprint-164-b-leaving-karmyq.md) | After A has deployed |
| C: blocking and the private note | [design](../../docs/superpowers/specs/2026-12-31-sprint-164-c-blocking-and-private-notes-design.md) | [plan](../../docs/superpowers/plans/2026-12-31-sprint-164-c-blocking-and-private-notes.md) | After A has deployed; may run beside B |

**Arc:** Sprint 163 made community rules hold. Sprint 164 covers what a first real community needs. The network graph redesign was approved for 164 and is parked for a later sprint.

### Quick Start

1. Read this handoff. Before implementing, confirm the checkout (sprint-planning Step 5f rule 1).
2. PR A is built on `feature/sprint-164-account-email`: start from its lane file. Do not start B or C before A has deployed.
3. Reuse the PR's task branch if one exists; otherwise `git fetch origin`, then `git switch -c feature/sprint-164-<slug>` from this planning branch's reviewed head with live `origin/master` merged in. Never branch from a stale local master.
4. Open that PR's plan and invoke `superpowers:subagent-driven-development` (or `superpowers:executing-plans`).
5. After every group of at most 3 tasks, and before any long suite or review, commit and update the PR's lane file (task, state, SHA, evidence, what you are waiting for).
6. Versions come from live master at merge time. One merge at a time, each on the maintainer's explicit word, after the last deploy is healthy.

### Waiting for the maintainer

- Two ADR numbers, one each for PR B and PR C, before their guides tasks. (PR A has ADR-115 and the dependency lane for `nodemailer`, both given on 2027-01-02.)
- Before PR C merges: which real account of theirs becomes the demo's platform admin, and their word on that one SQL grant (ADR-105). It is needed again after every demo reset.
- An email sending service and its domain records, before email is switched on. Merging doesn't wait for it.
- Any planning default they want changed: A1 to A5, B1 to B8 and C1 to C9 in the specs.

### Critical notes, copied from the specs

**PR A**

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

**PR B**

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

**PR C**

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

### Planning review

- Self-audit at `06c7d205`, with one fresh-context reviewer: 25 findings (7 P1), all fixed before the first push. Dispositions are in the first row of each spec's planning-review table.
- Checks not run in the planning session: the planning-document suites (`node scripts/prepush-planning.js check`) and the git hooks, because dependencies aren't installed there. The PR's CI or a machine with the hooks runs them.
- Codex round 1 at `6b418636`: FAIL, 11 P1 and 1 P2, all confirmed and fixed. Each finding's rule, sweep and fix is in the planning-review table of the spec it belongs to.
- Codex round 2 at `888b399a`: FAIL, 6 P1 and 1 P2, all confirmed and fixed, recorded in the same tables.
- Codex round 3 at `595bc5e0`: FAIL, 4 P1, all confirmed and fixed, recorded in the same tables.
- Codex round 4 at `8287740b`: FAIL, 1 P1 (the deletion-progress table had no inventory outcome), confirmed and fixed. This is the hard cap (Step 5c), so the last fix has not been reviewed by Codex; PR B's review covers it. The maintainer decides whether the build starts.

## Sprint 163, what is left

Merged and deployed: PR C, votes that end ([merge record](archive/2026-12-30-sprint-163-pr-c-votes-that-end-merge-record.md)), then PR A, who can read and join ([merge record](archive/2026-12-30-sprint-163-pr-a-who-can-read-and-join-merge-record.md)). **PR B**, only real controls, is not started.

1. Its settled design and critical notes are in the [planning record](archive/2026-12-30-sprint-163-community-rules-planning.md); planning passed at `41ba001a` after 3 rounds. Read "Settled design and critical notes" before you build.
2. Each changed ADR page needs its hash updated in `tests/fixtures/sprint-151/adr-json-baseline.json`.
3. The maintainer has no local environment, so the screen check runs on the demo after the deploy. The PR lists steps that work there, with no direct database change.
