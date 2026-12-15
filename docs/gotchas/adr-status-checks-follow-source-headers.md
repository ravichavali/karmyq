# ADR status checks follow source headers, not deduplicated graph nodes

The graph scanner drops duplicate-number ADRs when creating unique nodes. At the Sprint 154 planning baseline, header-missing diagnostics ran on that filtered list, and unknown-status diagnostics ran on the nodes. A check at either of those points cannot cover every source header. Check raw file records before deduplication and keep duplicate-number reporting intact.

Before changing a status parser or publishing new metadata, trace the ADR report, status leads, generator, docs home, concepts index and detail pages. The generator runs from the landing workspace; do not import a YAML package that only another workspace declares. Check the module fixture closure and Turbo inputs. Compare full generated ADR payloads before refreshing snapshot hashes so unrelated changes do not slip through.

The user-facing lifecycle definitions are in the ADR index. Status is not deployment evidence. Color or grouping alone cannot communicate lifecycle status or its qualifiers.

A test of the published statuses must not name which ADRs currently hold a status that can still change. A partial ADR is meant to be completed and an Implemented one can be superseded. A test that pins today's six partial ADRs, or their count, fails an unrelated PR that completes one (PR #357 review round 1). Pin the rules on synthetic statuses. Take live expectations from `concepts.json` or the headers. Name an ADR by number only as an example of a final status, Superseded or Deprecated. A page check must compare the cards it finds with the cards it expects, in order. Checking only the cards it finds passes a page that dropped one.

Implementation evidence (Sprint 154): `adrHeaderDiagnostic` in `tests/knowledge-graph/documents.js` now runs on the raw per-file records before deduplication, and the blocking regression `tests/regression/sprint-154-kg-check.test.ts` guards it, including duplicate-number and unnumbered files. The generator requires `tests/knowledge-graph/adr-status.js` and reads `docs/ontology.yaml`. Both are Turbo inputs of `karmyq-landing#build` and are named in `tests/regression/sprint-122-turbo-test-inputs.test.ts`; the pre-push hook failed once when they were missing.

This entry keeps `expires` instead of a `verify` check on purpose: the declarative check types only prove that a string or path exists, and "runs before deduplication" is behaviour, so a text match would stay green after the behaviour broke. The regression test above is the real guard.
