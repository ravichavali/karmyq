# Sprint 162: design review after two failed review rounds (Step 5f rule 3)

Codex failed PR 373 twice: 11 P1 at `c9aa2c4e`, 10 P1 at `ca090137`. Eight of the second ten break a rule that the
first round had already named. Step 5f rule 3 asks for a pause and a look at the design before another patch. This is
that review, written on 2026-12-29 before the round 2 fixes were finished; they follow it.

Three rules failed twice. For each: where the design enforces it, why the patches missed, and what changed. None needs
a rewrite or more scope.

## 1. A change acts only for the view that asked, and a control writes only from what the server last said

Round 1: findings 1 to 5. Round 2: findings 2, 3, 4 and 6.

**Why the patches missed.** Three things can end while a request is on its way: the sign-in, the stay on the community
(a visit) and the panel. Round 1 gave each caller the means to ask, and each caller asked about the one that its finding
had named: Settings about the visit, Split about the panel, the token about the sign-in. "Loaded" was also taken to mean
"current". A value read before the last write, or whose reread failed, still had a working control.

**Where it is enforced now.** In the shared code, so a caller can't leave it out:

| Question | Owner | How |
| --- | --- | --- |
| Is this sign-in still the one that asked? | `changeMembership` (`apps/frontend/src/lib/session.ts`) | Its answer is `current: true` with the response, or `current: false` without it. The type makes a caller check before it can read anything |
| Are the panel and the visit still there? | `run` in `useExclusiveWrite` (`lib/exclusiveWrites.ts`) | It calls `done` only if both are. Otherwise the page reads again what changed, and the lock opens after that |
| Is the value newer than the last write? | `useLatestRead` (`hooks/useLatestRead.ts`) for what a panel reads itself | `fresh` is true only for a read sent after the last write ended. Trust evolution and every Split step are disabled without it |
| Did the page's own last read succeed? | `useCommunityData` | A failed read leaves no configuration and no settings of this community, and `outdated` after an unseen change. The forms keep the draft, disable every control and offer Try again |

A visit is one account on one community. The same person signing out and in again is the same visit on purpose: their
rights and data are the same. Only the token belongs to the sign-in.

## 2. A write that depends on a row holds that row from the check to the commit

Round 1: finding 6. Round 2: findings 5 and 7.

**Why the patches missed.** Round 1 locked the one write its finding named, the move. The vote next to it still checked
the phase, wrote and counted in separate statements, and the configuration save still read the row before the statement
that writes every column back.

**Where it is enforced now.** Every step of a split goes through `inPhase`
(`services/community-service/src/database/splitsDb.ts`), which locks the proposal, checks the phase and commits the step;
`executeSplit` already locked the same row. The configuration save reads the row `FOR UPDATE` in the transaction that
writes it. The other writers of that row (copy, decay, the trust evolution switches) are single statements that set only
their own columns from what they were sent, so they wait for the lock and then apply on top. The integration tests cross each of them with a real
open transaction (`tests/integration/crossingWrite.ts`), and that helper rolls back if a test fails.

**Checked and left:** a merge vote has the same gap (`routes/fusions.ts`). Fusion is outside this sprint: BUG-153. The
reputation service's community evolution cycle reads three of these columns, works out a nudge and writes it later, so it
can still put its value over one saved in between. It is on master, in another service, and the copy and the save do not
touch it: BUG-154.

## 3. A gate sees what a person would see

Round 1: findings 7, 8 and 9. Round 2: findings 1, 9 and 10.

**Why the patches missed.** Each gate moved closer to the page, from ids to dots and from label widths to boxes, but
still started from a stand-in: an svg's width for "is this a graph", a box for "can this be seen", one shell's `grep`
for "does any page write this".

**Where it is enforced now.** `peopleDrawn` decides by what an svg holds, whatever its size, and leaves out what is hidden
or see-through; the check that any graph is drawn uses it too, where it used to accept a hidden one. The site's browser
test asks of each link, picture and caption whether it is visible, solid and on top at its own place. The token guard
reads the sources in Node, on any platform, with any quotes, and is itself tested on examples.

## How to tell that it holds

Each fix was taken out on its own and a test failed for each: 21 in the app, the server's by running the tests against
the old code, 8 ways to hide the site's header and pictures. The results are in the pull request's Validation ledger.
