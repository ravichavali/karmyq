# ADR-107: Plain-Language Decision Records
**Nav group**: foundation
**Nav order**: 10

**Status**: Implemented (Sprint 149 PR B: all 104 earlier records converted; the format gate covers every ADR)
**Date**: 2026-12-03
**Sprint**: 149 (PR A built the mechanism and converted twelve records; PR B converted the other 92)
**Deciders**: Maintainer (all scope and policy decisions D1-D12, 2026-12-03; ADR number allocated by the
single-stream rule); Claude (drafting)
**Related**: [ADR-029](ADR-029-tdd-test-framework.md) (test tiers the format gate sits in),
[ADR-097](ADR-097-ecosystem-knowledge-registry.md) (gotchas, the other durable-fact record),
[ADR-102](ADR-102-live-membership-authorization.md) and [ADR-106](ADR-106-database-owned-member-count.md)
(recent records written in the old shape)

## In plain words

From now on, every decision record we write opens with a short section in plain words. It says what we decided, why it matters to people, what it means for you, and whether the decision still holds. The technical details follow in a second section for builders.

Why do this? Our decision records are also how Karmyq explains itself in public. A community steward should not have to read database code to learn why we made a choice.

What it means for you: when you read a record on karmyq.org, you will see the plain words first. The technical record sits one click away. When you write a record, you start from the template. You keep the plain section under 300 words and use short sentences and everyday words.

Does it still hold? Yes, and it is in place. Every decision record now opens in plain words, including the 104 written before this one. An automatic check blocks any record that lacks them. No later record has changed this one.

## For builders

### Context

Karmyq has 104 decision records before this one, about 115,000 words, all written for engineers. The generator
(`scripts/generate-docs.ts`) publishes each record's whole markdown to karmyq.org under "Concepts", so the
records are also the public explanation of why Karmyq works as it does. Readers meet SQL, CI run numbers and
deploy logs before the reason. The index is no better: every description on `/docs/concepts` is the raw
`**Status**:` or `**Date**:` metadata line, because the description is the first line after the title.

### Decision

1. **Record shape.** Plain first, builders second, technical sections nested. A record is one `# ADR-NNN: Title`
   heading, the metadata lines, then exactly two `##` sections in this order: `## In plain words` and
   `## For builders`. Every technical section (Context, Decision, Consequences, Alternatives considered,
   References, amendments) nests under *For builders* at `###` or deeper. No other `##` heading exists.
2. **Plain-section content and limits.** The plain section answers four questions: what we decided, why it
   matters to people, what it means for the reader, and whether the decision still holds (current, partly changed
   by another ADR, or replaced). It is prose or simple lists. It holds no headings, code or tables. The target is
   100-250 words; the hard cap is 300. It never says a change is in place unless the Status is Implemented.
3. **Writing rule for all published content.** ADRs, concept pages, guides, karmyq.org copy and in-app text use
   short sentences (flag anything over 25 words), everyday words, a definition at first use, no unexplained
   acronym, and speak to the reader. Text and background colours meet WCAG 2.x AA, a contrast ratio of at least
   4.5:1. Acronyms that need no explanation are `OK`, `US`, `UK`, `PDF`, `FAQ`, `ASAP`, `ID`, `TBD`, `RSVP` and
   `ADR`.
4. **Trimming existing records.** Converting an older record keeps every decision and its number, every
   constraint, amendment, rejected alternative and the status. It cuts repetition, logs, CI-run lists and SQL that
   lives in migrations. A converted record links the full earlier text by commit. A trim never changes a decision;
   changing one takes an amendment or a new ADR.
5. **Website display.** karmyq.org shows the plain section first and the builders section folded inside a native
   `<details>` disclosure, closed by default. The concepts index uses the first paragraph of the plain section as
   each record's description.
6. **Enforcement.** A blocking format gate covers every record. During the migration it covered record 107 and up
   plus a `CONVERTED` list, the migration ratchet. Sprint 149 PR B, the final conversion batch, replaced that list
   with every ADR. It judges structure by the renderer that publishes the page. A readability check (sentence length, unexplained
   acronyms) is warn-only. Contrast gates for the app and the docs pages block.
7. **Titles and filenames are identifiers.** A record's title, filename and decision numbers never change in a
   conversion. Other documents cite them.

### Consequences

- A reader gets the point of a record without decoding it, and the technical record stays one click away.
- Every new record costs a short plain section, and the format gate blocks a record without one.
- During the migration, unconverted records kept the old shape. The generator and the page handle both shapes;
  since Sprint 149 PR B, every record uses the new one.
- Trimming risks losing a decision. Decision 4 and the review aids in Sprint 149 exist to catch that.

### Alternatives considered

The reasons below come from the 2026-12-03 decisions in the Sprint 149 design spec. The planning notes record no
further reasons than these.

- **Body preserved verbatim.** Rejected at D2: the maintainer chose a plain opening plus a trimmed technical body,
  so that the record stops opening with evidence dumps and repetition.
- **A summary card above the full ADR.** Not chosen. D2 and D3 chose a plain section followed by a trimmed record,
  folded; a card above an untrimmed record would leave the repetition and logs in place.
- **Two pages per ADR (a plain page and a technical page).** Not chosen. D3 chose one page with the plain words
  first and the technical record folded one click away. The notes record no other reason.

### References

- Sprint 149 design spec: `docs/superpowers/specs/2026-12-03-sprint-149-plain-language-adrs-design.md`
  (decisions D1-D12, gates table).
- `docs/adr/template.md`: the template that carries these rules.
- Implementation status: PR A built the mechanism (template, format gate, generator split, page display) and
  converted twelve records (v11.122.0). PR B converted the other 92, made the format gate cover every ADR and moved
  this record to Implemented.
