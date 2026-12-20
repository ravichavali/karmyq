# Radio outbox writes must throw on failure

The shared mobile `apps/mobile/utils/storage.ts` logs and swallows `setItem` errors. A radio message that treats that write as durable could ACK, leave the screen, or claim peer receipt while the packet was never stored. Sprint 157's drill has a write-throwing store, but it is release-excluded by ADR-113 and must not be imported into the Sprint 158 member route.

Create a production store under `apps/mobile/features/emergency-radio/` with a native adapter that rejects failed writes. Persist outbox and inbox records before advancing the evidence state; inject a write failure in a blocking regression test. Keep the drill module graph isolated and rerun the release-exclusion test's positive controls after any storage sharing change.

The store is read-modify-write over one key-value record per list, so two sends, or a send and an incoming receipt, can overwrite each other. Serialise every store operation behind one lock (Sprint 158 review). Each record also carries its community and key epoch: what is retried or shown is filtered to the community and epoch on screen and to messages younger than the store's age limit, so a switch of community never sends an old community's queued frame on the new channel. `sprint-158-emergency-exchange.test.ts` fails if the lock is removed.
