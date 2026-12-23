# Sprint 161 — Story, graphs, and framework pilot

**State:** Planning draft; Claude Duet round 1 pending. **Baseline:** origin/master 9ec88651, v11.133.4. Sprint 160 A/B and axios fix #369 are merged per fetched Git history; deploy and superseded PR #368 status not verified. See [Sprint 160 record](archive/2026-12-23-sprint-160-closeout.md).
**Branch:** docs/sprint-161-story-and-graphs. **No-deploy.**

## Quick Start

1. Verify checkout, remote, base, and reviewed SHA. Read the [design](../../docs/superpowers/specs/2026-12-23-sprint-161-story-and-graphs-design.md) and [plan](../../docs/superpowers/plans/2026-12-23-sprint-161-story-and-graphs.md).
2. Claude Duet reviews read-only under Step 5c. Rounds 1–2 full, rounds 3–4 P1-only. Codex verifies findings, sweeps sibling cases and pushes each revision. Stop for maintainer if round 4 still has a P1.
3. After PASS, Claude Duet implements in a fresh session, pushes PR A (capture/graph review) and independent PR B (framework pilot); Codex reviews exact pushed heads under Steps 5d–5f.

## Critical implementation notes

1. Use disposable seeded accounts only. Never capture real member data, credentials or usable invite tokens.
2. Record revision, route, role, fixture, viewport, theme and caption evidence for each capture; distinguish actual screens from concepts.
3. Do not imply rankings, inferred relationships or private scores; compare the same allowed facts in both visual treatments. Reset the capture context on persona/community switches.
4. Keep the framework pilot independent and read-only. Missing or stale remote evidence is unknown, not a green or current state.
5. Codex pushes planning rounds; Claude Duet reviews the exact SHA, implements after planning PASS, and pushes each PR for Codex implementation review. No merge or deployment in this plan.

## Carry-forward

Graph impact not run successfully: KG_LOADER_ERROR (missing module). Planning used the fetched handoff, site-review journey, IDEAS audit and located frontend renderers. Pending Sprint 159 Windows/native/hardware acceptance stays separate. Sprint 162 verifies and polishes the deck; broader framework work is a separately prioritized follow-up.
