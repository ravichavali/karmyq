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

- Write a step of a split through `inPhase` (`services/community-service/src/database/splitsDb.ts`). It locks the proposal,
  checks the phase and commits the step in one transaction. Inside, use only the `q` it gives you.
- A write that puts back columns it did not change reads them `FOR UPDATE` in the same `withTransaction`. A single
  statement that sets only its own columns needs no more.
- Publish events after the commit.
- Prove it with a real crossing: `tests/integration/crossingWrite.ts` holds a transaction open, waits until the request is
  blocked on it and then commits. It rolls back when the test fails, so a red test can't block the ones after it.
