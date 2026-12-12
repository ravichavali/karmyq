Product source and event sources overlap. A `.js` or `.ts` file under `services/*/src/`, or in
`packages/shared/events/`, is an event source, which is a graph source and a required input, and the
symbol scan also reads it. `isScannerInput` leaves it out on purpose, so only the other product
files and the resolution config are scanner-only and may be skipped with a coverage note.

Observed in Sprint 152 (PR #354, Codex round 3): the round 2 records said "product files" may be
skipped, which read as covering service sources too, though a read or parse failure there still
exits 1.

**What to do instead**

- When a doc or comment states a rule for scanner inputs, say "read only by the symbol scan" and
  name the event-source exception beside it.
- Before widening `isScannerInput`, decide whether the file is also a graph source.

The `verify` check watches the premise: if `isScannerInput` stops excluding event sources, revisit
this entry. `sprint-152-inputs` checks that each exit-1 record keeps event sources required.
