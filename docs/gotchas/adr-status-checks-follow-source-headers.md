# ADR status checks follow source headers, not deduplicated graph nodes

The graph scanner drops duplicate-number ADRs when creating unique nodes. At the Sprint 154 planning baseline, header-missing diagnostics ran on that filtered list, and unknown-status diagnostics ran on the nodes. A check at either of those points cannot cover every source header. Check raw file records before deduplication and keep duplicate-number reporting intact.

Before changing a status parser or publishing new metadata, trace the ADR report, status leads, generator, docs home, concepts index and detail pages. The generator runs from the landing workspace; do not import a YAML package that only another workspace declares. Check the module fixture closure and Turbo inputs. Compare full generated ADR payloads before refreshing snapshot hashes so unrelated changes do not slip through.

The user-facing lifecycle definitions are in the ADR index. Status is not deployment evidence. Color or grouping alone cannot communicate lifecycle status or its qualifiers.
