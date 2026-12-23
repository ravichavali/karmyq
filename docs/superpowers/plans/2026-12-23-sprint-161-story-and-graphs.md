# Sprint 161 implementation plan — story, graphs, framework pilot

Claude Duet implements after a pushed planning PASS. Codex reviews implementation. **No-deploy.** Verify Git checkout, origin, approved SHA, contained delta and current base before changes. See [design](../specs/2026-12-23-sprint-161-story-and-graphs-design.md) and [handoff](../../../.claude/handoff/CURRENT_HANDOFF.md).

## PR A — Capture pack and visual review

1. **Inventory and reproduce.** Check scoped frontend instructions and locate the supported local seed/run path. Walk the Sprint 160 journey end to end, using disposable fixture accounts. Record fixture, revision and roles. If a scene is blocked, cite evidence and omit or recaption it; never alter the demo.
2. **Create the deck.** Put the draft, screenshot provenance and repeatable capture instructions under a dedicated Sprint 161 directory in docs/superpowers/research; store sanitized captures alongside the Markdown. Check every image renders remotely and every caption matches the depicted behavior. Keep product UX issues in the findings, not unplanned fixes.
3. **Review the graphs.** In the same capture pack, add a view-by-view gallery with the dimensions and scenarios from the spec. For each renderer, name its question, report what can actually be read, and identify concrete aesthetic or accessibility issues. Compare two polished concepts side by side on one fixture. Record which graph is deck-ready, or why none is. Carry prioritized changes and maintainer art direction into the redesign handoff, not production code.

## PR B — Framework, independent of PR A

4. **Measure before automating.** Inventory the Dec 9 and Dec 14 IDEAS entries against current skills, scripts and CI. Credit the existing Sprint 156 work and Sprint 159 anti-churn loop. Record repeated actions and observed effort (or unknown), overlap, and a ranked follow-up. Review framework candidates at Sprint 161 closeout; prioritize a separate follow-up after Sprint 162 rather than adding gates to this sprint.
5. **Pilot one repo-native read-only command.** In scripts and the corresponding scripts guide, reuse existing Git/PR plumbing where suitable. Emit observed HEAD/base, candidate sprint evidence, handoff state, and remote PR facts when available, plus provenance and freshness. Leave sprint selection and interpretation to the agent. No implicit fetch, file writes, GitHub mutation, hosted adapter or CI gate. Add targeted regression coverage: a stale handoff is not presented as current; offline/unavailable remote data is marked unknown; clean and dirty trees are not conflated. Validate on Windows and CI/Linux or record the missing surface.

## Before review, for each PR

Run scoped checks, then /simplify, /code-review and /security-review; record each outcome or unavailable capability. Verify caption/image coverage or pilot behavior as applicable, run type check and bash scripts/pre-commit-check.sh, retain hooks and report unavailable checks. Run the required repo gates in the build environment; do not infer success from partial output. Checkpoint at most every three tasks and before long suites or review. Push, then provide the exact PR head, Review packet and Validation ledger to Codex per Steps 5d–5f. No merge or deployment is requested.
