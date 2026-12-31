# A check outside the row lock lets two writes cross

A route that reads a row, decides, and then writes in another statement decides on a row that may have changed by the
time it writes. In community-service this has bitten twice in one sprint.

## What happened

- A split's vote read the phase, stored the vote and counted in separate statements. A vote that crossed the approval was
  stored after it and changed a tally already decided. Moving a member had the same gap with the opening of the vote.
- `PUT /communities/:id/config` read the whole row, merged the change and wrote every column back. A provider, decay or
  copy write in between was put back to its old value, although the page had sent only the field it changed.

A conditional `UPDATE ... WHERE status = $1` protects the row it updates and nothing else. It does not stop the vote
that was already stored.

## What to do

- Write a step of a split through `inPhase` (`services/community-service/src/database/splitsDb.ts`) and a step of a fusion
  through `inFusionPhase` (`fusionsDb.ts`). Both use `takeStep` (`voting.ts`): it locks the proposal, closes it if its date
  has passed, checks the phase and the role, and commits the step in one transaction. Inside, use only the `q` it gives you.
- A write that puts back columns it did not change reads them `FOR UPDATE` in the same `withTransaction`. A single
  statement that sets only its own columns needs no more.
- Publish events after the commit.
- Prove it with a real crossing: `tests/integration/crossingWrite.ts` holds a transaction open, waits until the request is
  blocked on it and then commits. It rolls back when the test fails, so a red test can't block the ones after it.

## A community lock doesn't hold a role

Sprint 163 made a split check its admin again under the community lock, and an admin could still be demoted before the
commit. Someone's coming or going updates the community row, through the member-count trigger. A change of role alone
touches only the member row. To act as an admin until the commit, use `holdAdminRole`
(`services/community-service/src/database/admission.ts`) before `lockCommunity`. A step of a fusion passes it as `hold` to
`inFusionPhase`, which locks the communities by itself. In a test, let the demotion do what the
staff route does: one that takes the community lock itself hides the gap.

## The clock waits for nobody

A deadline checked in the statement that takes the lock is checked too early. In
`SELECT *, clock_timestamp() >= voting_ends_at FROM ... WHERE id = $1 FOR UPDATE`, Postgres works out the expression before
it waits for the row, so a vote that waited past the deadline still reads as on time (seen on Postgres 16, Sprint 163).
`NOW()` is worse: it is the transaction's start. Take the lock first, then read `clock_timestamp()` in a statement of its own.

A step that finds the deadline passed must refuse and still commit the closing. Return the refusal; an exception would roll
the closing back.

## Foreign keys join the lock order

Sprint 163 planning found a cycle between a founder save (community, then config) and an evolution nudge (config,
then an evolution-log insert whose `community_id` foreign key checks the community). A community `FOR UPDATE` lock
conflicts with the log insert's `FOR KEY SHARE`, so both transactions can wait on each other. For a
`communities.communities` row whose key is not being changed, use `SELECT ... FOR NO KEY UPDATE` for founder saves,
admission and fusion steps. It still serializes those writers and the member-count trigger, while allowing the
foreign-key check. Do not change config/proposal/member-row lock modes by analogy.
`tests/integration/sprint-163-community-admission.integration.test.ts` runs the founder's real save against a real nudge in
both orders.
