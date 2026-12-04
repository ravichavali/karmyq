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
| ADR-082 | 1705 → 1946 | 221 | none missing | R10: 2 Important + 6 Minor fixed in round 1 | 62b6ad7c |
| ADR-105 | 1048 → 1298 | 236 | none missing | R10: 2 Important + 6 Minor fixed in round 1 | 62b6ad7c |
| ADR-065 | 363 → 595 | 212 | none missing | R10: 2 Important + 6 Minor fixed in round 1 | 62b6ad7c |
| ADR-075 | 625 → 883 | 238 | none missing | R10: 2 Important + 6 Minor fixed in round 1 | 62b6ad7c |

Notes:

- The word count grows because the plain section and the pre-trim note were added. The trim itself was light on
  these four: ADR-054 lost only separator lines, ADR-063 and ADR-083 lost nothing, and ADR-081 lost only part of the Sprint 110 reference-study
  paragraph (the references.md pointer was restored in round 1). Every decision,
  constraint, amendment blockquote, metadata line and rejected alternative is kept.
- Readability check (`npm run docs:readability`): no findings on all four.
- ADR-083 is `Accepted`; its plain words say "accepted" and "has not yet been marked as in place".
- ADR-063 and ADR-081 name the ADR that changed them (ADR-083; ADR-082 and ADR-083) and link each.
- Task 11a (ADR-082, 105, 065, 075): the only trim is ADR-105's SQL block, replaced by the column list plus a pointer
  to `infrastructure/postgres/migrations/20261112-auth-platform-admins.sql`. The other three are restructured only.
  Readability: one over-length sentence each in ADR-105 (26 words) and ADR-075 (35 words) fixed; none left. No licensing words, so the license gate does not apply.
- Status in plain words: ADR-082 own Status line says Implemented (docs/adr/README.md lists it as Accepted; the record's
  line was used). ADR-105 Implemented. ADR-065 Implemented. ADR-075 Accepted, so its plain words do not say in place.
- ADR-065 and ADR-075 name ADR-076 (Accepted), which adds backend intake to the email-only join step; ADR-082 names
  ADR-083 (preserves it) and its Sprint 129 amendment. No known-dead-link fixture entry touched these four.
