# ADR-063: Canonical Decayed Trust Metric & Unified Graph Visualization

## Decision

**1. The canonical trust metric is decayed (`current_weight`), everywhere.**
The node `trust_score` aggregate in the three ego functions now reads
`SUM(current_weight)` from `social_graph.trust_edges_live`, matching the edges
and the full-community graph. `trust_edges_live` is the single source of truth
for "how much trust exists right now"; `raw_weight` on `trust_edges` is retained
only as the pre-decay accumulator behind the view.

**2. One visual language: clustered HEB with uniform node sizing.**
All relationship views — Community, Split/Fission, "My Network", and the
dashboard "Your Network" — render through the existing D3 HEB component, now with
an `ego` mode. Node area no longer encodes trust: every node is the same size,
and only the current user is enlarged and white-ringed so "you" stays findable.
Trust is read from **edges and clusters** (within-cluster vs cross-cluster,
amber for the user's own edges), not dot size. The Cytoscape radial and
`react-force-graph` implementations (and their dependencies) were retired, and
the dashboard view lost its progressive expansion in favor of a static
first-degree aggregate.

**3. A new inter-community depth view.**
`GET /trust/communities` returns communities-as-nodes for the calling user: their
active communities plus any community reachable by an inter-community edge.
Edges are tagged by type — **organic** (undirected, from
`social_graph.community_trust_edges`, drawn solid with width ∝ weight) and
**fission** (directed parent→child, from executed `communities.split_proposals`,
drawn dashed in violet). This makes community lineage and cross-community trust
legible for the first time. No schema changes were required — every input table
already existed.

