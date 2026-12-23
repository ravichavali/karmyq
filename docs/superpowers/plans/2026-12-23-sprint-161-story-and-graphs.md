# Sprint 161 implementation plan — story, graphs, framework pilot

**Goal:** Draft an honest exchange deck, establish a graph art direction, and pilot read-only sprint orientation.
**Architecture:** Separate screenshot artifacts (PR A) and a read-only CLI (PR B) from product code.
**Tech Stack:** Markdown, Playwright, Docker Compose, SVG, Node.js and Jest.
**Subagent models:** Claude Duet reviews and builds; Codex plans and reviews PRs. Use the session model for delegated judgment.
**Release:** No-deploy. Follow the [design](../specs/2026-12-23-sprint-161-story-and-graphs-design.md) and [handoff](../../../.claude/handoff/CURRENT_HANDOFF.md). Start only after planning PASS and Step 5f checkout verification.

## File Map

- PR A: docs/design/sprint-161/README.md, deck.md, graph-review.md, captures/manifest.md and referenced images, concepts/map.svg and concepts/organic.svg under that directory; tests/e2e/tests/13-sprint-161-capture.spec.ts and, if needed, tests/e2e/playwright.config.ts to keep capture opt-in; .github/workflows/e2e-tests.yml for an explicit manual GitHub-hosted capture job with artifact output, preserving its default behavior. Carries .claude/handoff/CURRENT_HANDOFF.md and .claude/handoff/archive/2026-12-23-sprint-160-closeout.md.
- PR B: scripts/sprint-facts.js, scripts/claude.md, package.json (npm command only), tests/regression/sprint-161-sprint-facts.test.ts.
- Both: CONTEXT.md and registry.json N/A; no service contract change. Blocking tests belong in regression, not tests/tdd. Use .github/pull_request_template.md when opening PRs.

## PR A — feature/sprint-161-story-and-graphs

1. **Prepare capture.** Claude Duet writes the manually selected capture suite and runbook using the Docker Compose, seed-e2e.sql and Playwright precedent in .github/workflows/e2e-tests.yml. Verify normal E2E discovery doesn't run capture routines and explicit selection does. Target the GitHub-hosted Ubuntu runner named in the spec, not the Duet shell; verify runner availability, Chromium launch and local reachability before capture implementation. Use separate disposable journey accounts.
2. **Capture and assemble.** The named operator runs the capture suite and hands the sanitized images back for the remote branch. Duet assembles the deck and evidence manifest, checks remote image rendering, and omits or recaptions unsupported claims. No demo data or credentials.
3. **Review graphs and create concepts.** Recheck each Dec 3 IDEAS audit item as fixed, present or not observable; add only newly discovered defects. Use fictional curatedDemo on a disposable local stack for newcomer/sparse, bridge and dense views. For fading, backdate the relevant timestamps in the local fixture and verify the displayed state. Cover the spec's view/theme/viewport matrix, separating beauty, story, and accessibility findings. Compare two committed SVG concepts on identical facts; verify GitHub renders both. Leave connectivity ordering and caption versus score open under ADR-081, ADR-083 and the trust-graph guide. Recommend an actual deck graph only if both story and appearance pass.
4. **Document and finish.** Verify fixture/capture reproducibility, report prioritized redesign follow-ups, and carry the final Sprint 160 record. Follow the shared finish sequence below.

## PR B — feature/sprint-161-framework-pilot

1. **Measure before automating.** Reconcile the Dec 9 and Dec 14 IDEAS entries against Sprint 156 tools, Sprint 159 anti-churn and existing CI. Include the axios floor, scheduled audit and maintainer ADR-059 decision. Record observed repeated effort or unknown, rank options at Sprint 161 closeout and defer broader changes until after Sprint 162.
2. **Pilot the tool.** Emit Git and optional GitHub facts, handoff references, provenance and freshness without fetching or writing state. A pending PR contradicted by observed merge evidence is a mismatch; a missing gh/GraphQL/API/network or otherwise unavailable fact is unknown. REST evidence is sufficient. Never claim an atomic snapshot. Test contradictions, unavailable inputs and clean versus dirty worktree in the root regression suite. Leave interpretation and sprint assignment to the agent.
3. **Document and finish.** Update scripts/claude.md with invocation, output and offline behavior. Codex runs Windows validation on Ravi’s workstation at the pushed implementation head; Duet records Linux validation. Follow the shared finish sequence below.

## Shared finish sequence — both PRs

1. **SDLC gates.** Run npm test and process-reviewer once against the full branch diff. Record the outcome, findings and dispositions.
   - /simplify: verify and log reviewed SHA and outcome.
   - /code-review: verify and log reviewed SHA and outcome.
   - /security-review: verify and log reviewed SHA and outcome, including redaction or read-only scope.
2. **Final verification.** Run final type check and bash scripts/pre-commit-check.sh. Retain hooks; log SHA, commands, exits and unavailable checks. Checkpoint at most every three tasks and before long suites or review.
3. **Open PR and hand off.** Use .github/pull_request_template.md; fill Review packet and Validation ledger, push and give Codex the exact PR head under Steps 5d–5f. No merge or deploy requested.
