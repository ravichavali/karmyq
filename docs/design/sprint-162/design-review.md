# Sprint 162: design review after failed review rounds (Step 5f rule 3)

Codex failed PR 373 twice: 11 P1 at `c9aa2c4e`, 10 P1 at `ca090137`. Eight of the second ten break a rule that the
first round had already named. Step 5f rule 3 asks for a pause and a look at the design before another patch. This is
that review, written on 2026-12-29 before the round 2 fixes were finished; they follow it.

Round 3 at `a118b675` failed with 3 P1. Each belongs to rule 1 or 3 below, whose section says what it showed and what
changed.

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
| Is this sign-in still the one that asked? | `changeMembership` (`apps/frontend/src/lib/session.ts`) | Its answer is `current: true` with the response, or `current: false` without it. The type makes a caller check before it can read anything. `isCurrent` asks again after a wait |
| Are the panel and the visit still there? | `run` in `useExclusiveWrite` (`lib/exclusiveWrites.ts`) | It calls `done` only if both are. Otherwise the page reads again what changed, and the lock opens after that |
| Is the value newer than the last write? | `useLatestRead` (`hooks/useLatestRead.ts`) for what a panel reads itself | `fresh` is true only for a read sent after the last write ended. Trust evolution and every Split step are disabled without it |
| Did the page's own last read succeed? | `useCommunityData` | A failed read leaves no configuration and no settings of this community, and `outdated` after an unseen change. The forms keep the draft, disable every control and offer Try again |

A visit is one account on one community. The same person signing out and in again is the same visit on purpose: their
rights and data are the same. Only the token, and what is said or opened after a membership change, belongs to the
sign-in.

**Round 3, finding 1.** The community page asked about the sign-in when the answer came, then waited for the page to read
the community again, and after that asked only about the panel and the visit. The question "is it still there?" that
`done` gets on that page now includes the sign-in, so Join and Leave say nothing to a sign-in that began during the
reload. They are the only two that wait and then speak; the list, Create, the invitation page and Cancel do not.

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

**What round 2 changed.** `peopleDrawn` decides by what an svg holds, whatever its size. The token guard reads the
sources in Node, on any platform, with any quotes, and is itself tested on examples. What can be seen was still decided
from styles: hidden, see-through, covered.

**Round 3, findings 2 and 3: the third miss.** A cover that lets clicks through, a word an inner element paints in no
color and a dot with no fill were still "seen". There is always one more style, so the list is gone.

**Where it is enforced now.** `painted` (`tests/e2e/capture/painted.ts`) asks the picture. It takes one screenshot as the
page is and one with only the asked thing not painted. Where the two are the same, nobody can see it, whatever the
reason; if the page moved in between, it tries again and then fails. The site's browser test asks it about every word of
each link and caption. The capture suite asks it about the people in a graph, in the picture it is
about to save: at least one for any graph screen, all ten for Split. The landing job tries both checks on 29 examples in
Chrome, so they are themselves checked.

**The narrow check, 2 P1: the check changed what it looked at.** For a picture, `painted` put an inverting filter on, which
replaced the page's own filter and so brought back a picture that a filter had hidden. And the test made the window as
tall as the page, where a rule for shorter windows no longer applied. Two rules follow. What the check does to a page may
only take paint away; a picture is now compared with its own file (`showsPicture`) and the page is left alone. And it
looks through the window that a visitor has, scrolling to each thing.

**Left as it is.** That a capture opened the right screen is still read from a heading or a name that Playwright calls
visible. That says which screen it is, not that it looks right, and somebody looks at every image before it is committed.

## How to tell that it holds

Each fix was taken out on its own and a test failed for each: 21 in the app, the server's by running the tests against
the old code, 8 ways to hide the site's header and pictures, and in round 3 the join and leave message, the capture's
new check and two more ways to hide the site. The results are in the pull request's Validation ledger.
