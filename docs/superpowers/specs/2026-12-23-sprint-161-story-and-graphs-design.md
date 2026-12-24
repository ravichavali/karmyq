# Sprint 161 — A neighbor helps, and the network tells a story

**Date:** 2026-12-23 · **Status:** Planning PASS at a91f0b25 after 3 rounds (round 3: 0 P1, 3 build notes); PR A in build · **Baseline:** v11.133.4, 9ec88651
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

Maintainer decision (2026-12-23): use GitHub-hosted Ubuntu (ubuntu-latest), replacing the earlier Windows capture choice. Build note (2026-12-24): the job pins `ubuntu-24.04`, because `ubuntu-latest` moved to Ubuntu 26.04, where Playwright 1.57 (tests/e2e) cannot install Chromium; the first capture run failed there. Still GitHub-hosted Ubuntu. Claude Duet writes and pushes the Playwright suite, workflow and runbook on PR A. Codex is the capture operator: dispatch the existing e2e-tests.yml with gh workflow run at the PR A branch and explicit capture mode, verify Docker Compose, Chromium and local app reachability, download the sanitized artifacts, and commit and push the images and manifest to PR A. Duet prepares the deck, gallery review and concepts and verifies the committed images render on GitHub. Codex handles Actions access because Duet's proxy blocks Actions paths; if Codex cannot dispatch or download, report the exact blocker to the maintainer without staging substitutes or using production.

The isolated capture job uses docker compose, read-only repository permissions, no deployment secrets, and only disposable fictional fixtures; signed-in GitHub users can download these public-repo artifacts. Gate both jobs on the dispatch input: default runs only the existing self-hosted job, capture mode runs only the hosted job. The two committed SVG concepts use the same fictional curatedDemo node and edge facts as the matching actual captures. Codex runs PR B's Windows validation at the pushed head; Duet records Linux results.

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
| P1-2: unnamed capture/validation environment | Confirmed | Searched capture/operator/Windows across spec, plan and handoff. Separated browserless preparation from hosted Ubuntu capture. Round 2 found the operator assignment wrong; Codex now dispatches and commits the captures under the maintainer decision. |
| P1-3: missing Step 4 and 5 structure | Confirmed | Compared template headings, documentation, scope and gates across the three documents. Added per-PR tasks and file map, gates, docs, exact branches and checkpoint rules. |
| N1: existing graph audit | Confirmed | Checked December 3 audit and decisions. PR A retests known issues against the current capture, preserves unresolved decisions, and follows the sprint-87 design directory precedent. |
| N2: fixture states | Confirmed | Checked E2E and curated fixture paths. PR A separates the journey accounts and graph fixture, including a local-only fading variant. |
| N3: pilot red cases | Confirmed | Spec/plan distinguish observable contradictions from unavailable evidence; plan adds regression placement and axios inventory. |
| N4: graph and self-audit evidence | Confirmed | Reran impact successfully after install with Git access; recorded result and Step 5b audit in handoff. |
| N5: inconsistent provenance | Confirmed | Aligned all planning documents on Sprint 159 Windows/native/hardware acceptance. |
| N6: missing review ledger | Confirmed | Recorded round 1 FAIL (3 P1, 6 notes) here; round 2 is full review. |

### Round 2 — FAIL (1 P1, 5 notes), reviewed at 78365604

| Finding | Verdict | Fix and Step 5e sweep |
|---|---|---|
| P1-1: capture operator and access | Confirmed | Searched capture, dispatch and operator across spec, plan Tasks 1–2, handoff and round 1 ledger; recorded the maintainer decision, Codex dispatch/download/commit ownership, Duet preparation and GitHub render check, and the failure path. |
| N1: runner and dispatch details | Confirmed | Checked workflow_dispatch, runs-on and docker-compose in e2e-tests.yml; aligned spec, plan and handoff on hosted Compose v2, exclusive dispatch conditions, read-only access and fictional public artifacts. |
| N2: route to master | Confirmed | Checked File Map, branch and handoff references; PR A starts at the approved planning SHA and carries all four records, PR B uses its own PR description. |
| N3: concept fixture | Confirmed | Searched fixture and node/edge references; spec, handoff and PR A use the same fictional curatedDemo facts as the matching captures. |
| N4: shared manifest | Confirmed | Searched package.json, npm and invocation references and checked the parallel-development rule; removed the npm entry and documented direct Node invocation in PR B. |
| N5: stale status and spacing | Confirmed | Checked spec and handoff status/heading boundaries; recorded round 2 and fixed the missing blank line. |

### Round 3 — PASS (0 P1, 3 notes), reviewed at a91f0b25

Round 3 was P1-only. Planning review: 3 rounds, PASS at a91f0b25. Claude Duet handles the notes in PR A, with no further planning round.

| Finding | Verdict | Handling in PR A |
|---|---|---|
| N1: the hosted job must also produce the graph gallery | Confirmed | The capture job loads the fictional curatedDemo fixture through the guarded curated reset (scripts/lib/disposable-db-marker.sh, tests/e2e/capture/load-curated-demo.ts) and again 60 days older for the fading variant, and captures the gallery matrix in the same run. |
| N2: Codex commits images to the PR it reviews | Confirmed | PR A's Review packet lists each capture commit as data the review covers, not as code. |
| N3: missing blank line before Round 2 | Confirmed | Added. |

