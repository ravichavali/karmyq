# Sprint 149 ADR rewrite ledger

Per-ADR rewrite evidence for Sprint 149 PR A (twelve records) and PR B (the other 92). Each row is filled by the
implementer of the rewrite; the reviewer verdict comes from the fidelity review (procedure R10) afterwards.

`PRETRIM = d800110ce4f173b8eab0a150eed00ec63717fbe5`

Columns:

- **ADR**: the record's id.
- **words before → after**: `wc -w` of the whole file at PRETRIM, then after the rewrite.
- **plain words**: word count of the `## In plain words` section.
- **audit missing → disposition**: identifiers `node scripts/adr-trim-audit.js --before PRETRIM <file>` reports missing, and why each is safe or restored.
- **reviewer verdict**: result of the fidelity review (`R10: 2 Important + 5 Minor fixed in round 1` until it has run).
- **SHA**: the commit that rewrote the record.

| ADR | words before → after | plain words | audit missing → disposition | reviewer verdict | SHA |
|---|---|---|---|---|---|
| ADR-054 | 684 → 889 | 190 | none missing | R10: 2 Important + 5 Minor fixed in round 1 | 417a859b |
| ADR-063 | 624 → 836 | 192 | none missing | R10: 2 Important + 5 Minor fixed in round 1 | 417a859b |
| ADR-081 | 1853 → 2038 | 184 | none missing | R10: 2 Important + 5 Minor fixed in round 1 | 417a859b |
| ADR-083 | 823 → 1048 | 205 | none missing | R10: 2 Important + 5 Minor fixed in round 1 | 417a859b |

Notes:

- The word count grows because the plain section and the pre-trim note were added. The trim itself was light on
  these four: ADR-054 lost only separator lines, ADR-063 and ADR-083 lost nothing, and ADR-081 lost only part of the Sprint 110 reference-study
  paragraph (the references.md pointer was restored in round 1). Every decision,
  constraint, amendment blockquote, metadata line and rejected alternative is kept.
- Readability check (`npm run docs:readability`): no findings on all four.
- ADR-083 is `Accepted`; its plain words say "accepted" and "has not yet been marked as in place".
- ADR-063 and ADR-081 name the ADR that changed them (ADR-083; ADR-082 and ADR-083) and link each.
