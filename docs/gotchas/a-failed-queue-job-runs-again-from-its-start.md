# A failed queue job runs again from its start

Routed events are tried up to three times (`packages/shared/events/publisher.ts`). The second run doesn't know how far the
first one came.

## What happened

A vote's notice goes to every member in a loop. When it failed for one member, the queue ran the job again, and everyone
before that member got the notice twice. Everyone after them waited for the second run, and got nothing if the same member
failed each time. Codex found it in Sprint 163, PR C. `match_completed` had the same fault in Sprint 132.

## What to do

- Give the type a line in `ONCE_PER` (`notificationService.ts`) with the fields that make two notices the same one. The check
  and the insert then share one lock.
- Loop with `tryEach` (`subscriber.ts`): it tries everyone, then throws, so the retry reaches only who was missed.
- Test it with a failure for one person, a second run, and a count per person
  (`tests/regression/sprint-163-vote-notice-retry.test.ts`).

A type can have a line only if the same person must never get it twice for the same fields. Someone who asks to join, leaves
and asks again should be announced twice, so `join_request` needs an id of the request itself first (BUG-157).
