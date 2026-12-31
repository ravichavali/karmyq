# Sprint 163 PR A: design review after two failed review rounds (Step 5f rule 3)

Codex failed PR 379 twice: 7 P1 at `6d2368ef` (2 on GitHub, 5 in a pasted review) and 3 P1 at `109f3db1`. All three of the
second round break a rule that the first round had named. Step 5f rule 3 asks for a pause and a look at the design before
another patch. This is that review, written on 2026-12-31 before the fixes. Two rules failed twice. Neither needs a
rewrite of the feature or more scope.

## 1. Who may act is settled, and stays settled, until the act commits

Round 1: a split or a merge checked the admin before its transaction. Round 2: it checked again after the community lock,
but an admin could still be demoted before the commit.

**Why the patch missed.** It trusted the community lock to hold a role. That lock holds what touches the community row:
the join rule, the cap, the status, and anyone's coming or going, because the member-count trigger updates the row. A
change of role alone touches only the member row. The crossing test hid this: its demotion took the community lock, which
the staff route does not.

**What the design says now.** A decision is held by a lock on the row that it was read from.

| The act needs | It holds | Until the commit |
|---|---|---|
| The join rule, the cap or the status | The community row (`lockCommunity`) | A founder's save waits |
| That someone is an active member | The community row | A departure waits there for the trigger's update |
| That someone is an admin | Their member row (`holdAdminRole`, `FOR SHARE`), taken before the community | A demotion and a departure both wait |

**Every act of this PR, checked against the table:**

- Split, merge and `PATCH /communities/:id/settings` need an admin. All three now use `holdAdminRole`. The settings route
  had the same gap, and the sweep found it.
- The founder's save and the copy route need the founder, whom nobody can change, as an active member. The community lock
  holds that. The copy also reads the source, as its member at that moment if the source isn't public. That is a read, so
  nothing has to hold afterwards.
- Staff approval and removal lock the target and every active admin, as before. A demotion locks the same admin rows.
- An invitation holds the inviter's member row `FOR SHARE`, as before.
- The earlier steps of a split or merge (propose, open the vote) check once, before they write. They move nobody, they are
  the same on master, and PR C works on them. *After PR C:* they check under their own locks, without holding the role.

The order stays: member rows, communities, config row. No path takes them the other way round. A split takes its proposal
first. *After PR C:* a merge takes its proposal last, because every step of a merge locks the two communities before it
(`inFusionPhase`). A split and a merge have different proposal tables, so the two orders can't meet.

**Proof.** For a split, a merge and a settings change, in both orders: a demotion or departure that came first is waited
for and then refuses the act; the staff route's own demotion, sent while the act is under way, waits until the act is
done. Without `FOR SHARE`, all nine cases fail.

## 2. A gate can't be passed by the fault that it names

Round 1: the gate exempted whole files. Round 2: the version that read the syntax tree credited a lock inside a function
that nothing calls, and counted one text of a read once, whatever its value was by then.

**Why the patch missed.** It got better at judging code. A judge has a list of what counts as a lock or a source, and the
next way round is not on the list. The gotcha `a-list-of-ways-to-hide-something-is-never-complete` says the same of
browser checks.

**What the design says now.** Two kinds of check, each doing what it can do completely:

- **The gate counts and does not judge** (`tests/regression/sprint-163-admission-authority.test.ts`). It lists every line
  that names a copy, and every statement that writes a member row, by function. A new one, a moved one or a repeated one
  fails, whatever stands around it, until someone writes down why it is right. Each admission names the crossing test that
  proves it.
- **The behavior is proven where it runs.** The real-database tests give every community wrong copies on purpose, so code
  that reads one answers wrongly. They cross every way in with a founder's change, so an admission without the lock fails.

**What it can't see.** Code that hands a whole configuration row on without naming a field, and SQL put together from
pieces. The first is what the wrong copies in the tests are for. Nothing in the services does the second for member rows.

## 3. Found while doing this

The public-listing test, itself a round 1 fix, raised its fixtures' stored member count to stay inside the listing's
limit. A trigger ignores such a write (ADR-106), so the step did nothing. The fixtures now get real members, and the test
checks the stored count.

## 4. With PR C on master

PR C put every step of a merge on one path (`takeStep` in `src/database/voting.ts`), which locks the communities itself and
then reads the caller's role without holding it. Left alone, that would have undone section 1 for a merge. A step can now
name what it holds first (`Step.hold`), and the merge holds its admin there, before the communities. Three faults put back
by hand each fail a test: not holding, holding after the communities, and a `FOR UPDATE` lock on the community, which
deadlocks a founder's real save with a real evolution step
(`tests/integration/sprint-163-community-admission.integration.test.ts`).
