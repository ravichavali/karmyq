# The Sprint 152 record gate pins 36 ADR status lines and four audit bugs' states

`tests/regression/sprint-152-adr-record.test.ts` is a blocking regression. It reads the live knowledge graph and
the ADR index. It fails any PR that changes one of these records but not the gate:

- **36 ADR status lines.** The `STATUS` table (`:26-63`) holds each ADR's full status line, qualifiers included,
  and its base status. The test compares that text with the ADR's header (`:97-98`) and with its row in
  `docs/adr/README.md` (`:104`).
- **Four audit bugs.** BUG-116 to BUG-119 (`:66-71`) must each read "open" (`:128`) unless `FIXED_LATER` (`:118`)
  names the sprint that fixed it. Each bug's `docs/BUGS.md` section must also name its ADRs and "Sprint 152"
  (`:129-131`).

## What happened

Sprint 155 rewrote ADR-011's status line and marked BUG-118 and BUG-119 fixed. The plan listed neither this gate nor
ADR-011's README index row. The full suite failed at the sprint's final verification (Sprint 155 spec,
implementation correction C4).

The README index row is the record that is easy to miss, because nothing else notices a stale one:

- The knowledge graph's `ADR_STATUS_INDEX_MISMATCH` compares only the base status
  (`tests/knowledge-graph/documents.js:419`). An index row that keeps an old qualifier passes it.
- The landing docs never read index rows: `scripts/generate-docs.ts` reads only the README's Status Lifecycle legend.

## What to do

When you change the status line of an ADR in the `STATUS` table, change three things in one commit: the ADR's
header, its README index row (exactly the same text), and its `STATUS` row.

When a sprint fixes one of BUG-116 to BUG-119, add the bug to `FIXED_LATER` with that sprint's pattern. Write the
bug's status in `docs/BUGS.md` to match it.

Then run the gate directly:

```
npm exec --workspace=@karmyq/tests -- jest --runInBand --runTestsByPath regression/sprint-152-adr-record.test.ts
```

Prove the new rows can fail. Sprint 155's red proof for correction C4 failed on the index assertion.
