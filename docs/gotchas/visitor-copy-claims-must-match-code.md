Sprint 160 PR B checked the four claims the Dec 11 ADR audit had flagged and missed six more on the same pages,
several of them in sentences the PR itself rewrote: the demo is read-only, ratification is an equal vote of the
other active members, carried trust is a conditional floor, a merger can pass 150, forgetting keeps the match and
karma, and provider profiles show star reviews. Codex round 1 found all six.

Before a visitor-copy PR goes to review, list every factual claim on the pages you touched, new sentences included,
and point each one at the code that makes it true (route, service, job or setting). An ADR or the audit is a lead,
not the proof. A claim about something designed but not built says so in the same sentence.

`apps/landing/tests/regression/sprint-160-copy-claims.test.ts` fails if a known overstatement comes back. It is a
floor, not the check: a new claim needs its own reading of the code.
