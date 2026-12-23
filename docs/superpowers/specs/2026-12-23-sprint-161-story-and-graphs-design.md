# Sprint 161 — A neighbor helps, and the network tells a story

**Date:** 2026-12-23 · **Status:** Planning review pending · **Baseline:** v11.133.4, 9ec88651
**Planning branch:** docs/sprint-161-story-and-graphs · **Release:** no-deploy; no product version bump for review artifacts or an internal read-only tool.

## Outcome

A first-time visitor can follow one actual exchange without narration. Separately, the maintainer can judge how the network graphs look, what they communicate, and which visual direction to take into the redesign. Beauty is an acceptance criterion, not a tie-breaker.

Sprint 160 supplied the [12-scene journey](../research/2026-12-22-sprint-160-site-review.md#sprint-161-deck-one-demo-journey); Sprint 162 verifies and polishes the deck and selects website assets. This review does not reorder the site redesign, skins, and graph redesign in [IDEAS](../../IDEAS.md).

## Deliverables

- Remote-readable Markdown screenshot deck: invitation, request, offer, private coordination, completion, and what is kept or forgotten. Keep organizer controls in an appendix. Start from the twelve scenes; omit or recaption anything that cannot be demonstrated honestly. No publishing.
- Graph gallery: Ego Orbit, Community Ring, Community Hub and Trust Graph HEB (BelongingGraph.tsx); Arrival (welcome.tsx); Relationship Lens (RelationshipContextPanel.tsx). Capture each on desktop and narrow phone in light and dark where supported; document unsupported states. Compare sparse/newcomer, connected/bridge and dense or fading cases where supported. Record actual accessibility and layout findings, including contrast, keyboard focus and readability.
- Two visually polished treatments of the same fixture and question: a restrained map-like composition and a warmer organic composition. Review visual hierarchy, curves and crossing clutter, spacing, typography, palette, and mobile legibility alongside story fidelity. Label mockups explicitly; never pass them off as shipped UI. Maintainer chooses a direction or requests revisions. Include an actual graph in the deck only if it passes both story and visual review.
- Independent framework pilot: read-only sprint orientation and handoff facts. The wider audit measures recurring manual effort and ranks migration lint, lifecycle checks and docs-drift automation for a dedicated follow-up after the deck work; no commitment to automate all candidates.

## User Guide & Doc Updates

No schema, API, frontend behavior, disclosure, dependency, or gate changes. No public user-guide edits; the deck, gallery, caption evidence and capture instructions are reviewer documentation. No radio activation. Carry forward Sprint 159 Windows/native/hardware acceptance and every dated, historical, and axios follow-up listed in the [active handoff](../../../.claude/handoff/CURRENT_HANDOFF.md). PR A carries the final Sprint 160 merge record to master. CONTEXT.md and registry.json changes are N/A: no service contract changes. PR B updates scripts/claude.md and adds blocking tests under tests/regression, not tests/tdd.

## Capture and validation environments

Claude Duet prepares the Playwright capture suite and Markdown on the remote branch. Capture operator: Claude Duet dispatches the capture job on a GitHub-hosted Ubuntu runner (ubuntu-latest), using a disposable Docker Compose stack and Playwright Chromium, not Duet's browserless runner. Verify runner availability, Docker, browser launch and local reachability before capture work starts. GitHub Actions is enabled, but the repository listed zero registered self-hosted runners at planning time. Add an isolated manual capture job based on e2e-tests.yml, with read-only repository permission, no deployment secrets, and sanitized artifacts. Preserve the existing self-hosted job and default behavior. Codex also runs PR B's Windows validation at the pushed head; Claude Duet records Linux results. Claude Duet creates the two concepts as self-contained committed SVGs, checks the rendered images in GitHub, and uses the same invented node/edge facts in both. No browser or production access is required to produce the concept files.

## Critical implementation notes

1. Use disposable seeded accounts only. Never capture real member data, credentials or usable invite tokens.
2. Record revision, route, role, fixture, viewport, theme and caption evidence for each capture; distinguish actual screens from concepts.
3. Do not imply rankings, inferred relationships or private scores; compare the same allowed facts in both visual treatments. Reset the capture context on persona/community switches.
4. Keep the framework pilot independent and read-only. Missing or stale remote evidence is unknown, not a green or current state.
5. Codex pushes planning rounds; Claude Duet reviews the exact SHA, implements after planning PASS, and pushes each PR for Codex implementation review. No merge or deployment in this plan.

## State and concurrency

Capture operator owns each isolated browser context and its fixture. Use a new context for another role and verify the visible account and community before saving; no shared seeded mutations across capture runs. Report Git and remote PR observations separately with timestamps and provenance; concurrent changes do not imply an atomic snapshot. The pilot writes no repository or remote state.

## Planning review

| Finding | Verdict | Fix and Step 5e sweep |
|---|---|---|
| P1-1: lost closeout context | Confirmed | Compared Dated waiting items, persistent context and axios status against 7b5e3156. Archived that record, preserved both sections in the handoff, carried axios follow-ups, and aligned the spec and PR A. |
| P1-2: unnamed capture/validation environment | Confirmed | Searched capture/operator/Windows across spec, plan and handoff. Split browserless preparation from GitHub-hosted Ubuntu capture, named the operator and prerequisite checks, and specified remote SVG rendering and PR B validation. |
| P1-3: missing Step 4 and 5 structure | Confirmed | Compared template headings, documentation, scope and gates across the three documents. Added per-PR tasks and file map, gates, docs, exact branches and checkpoint rules. |
| N1: existing graph audit | Confirmed | Checked December 3 audit and decisions. PR A retests known issues against the current capture, preserves unresolved decisions, and follows the sprint-87 design directory precedent. |
| N2: fixture states | Confirmed | Checked E2E and curated fixture paths. PR A separates the journey accounts and graph fixture, including a local-only fading variant. |
| N3: pilot red cases | Confirmed | Spec/plan distinguish observable contradictions from unavailable evidence; plan adds regression placement and axios inventory. |
| N4: graph and self-audit evidence | Confirmed | Reran impact successfully after install with Git access; recorded result and Step 5b audit in handoff. |
| N5: inconsistent provenance | Confirmed | Aligned all planning documents on Sprint 159 Windows/native/hardware acceptance. |
| N6: missing review ledger | Confirmed | Recorded round 1 FAIL (3 P1, 6 notes) here; round 2 is full review. |
