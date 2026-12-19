# Radio outbox writes must throw on failure

The shared mobile `apps/mobile/utils/storage.ts` logs and swallows `setItem` errors. A radio message that treats that write as durable could ACK, leave the screen, or claim peer receipt while the packet was never stored. Sprint 157's drill has a write-throwing store, but it is release-excluded by ADR-113 and must not be imported into the Sprint 158 member route.

Create a production store under `apps/mobile/features/emergency-radio/` with a native adapter that rejects failed writes. Persist outbox and inbox records before advancing the evidence state; inject a write failure in a blocking regression test. Keep the drill module graph isolated and rerun the release-exclusion test's positive controls after any storage sharing change.
