# Workflow portability — local verification blocked

**Date:** 2026-12-13
**Branch:** `agent/codex/workflow-portability` from `origin/master` `d1e9ad6f`.
**Editor:** Codex. **Reviewer:** Claude Duet, read-only.
**Owned paths:** this handoff, AGENTS.md, claude.md and the sprint-planning skill.
No shared resource allocations needed; merge and deploy remain with the maintainer.

## Scope

Make the root bootstrap a thin entry point, route missing capabilities through Setup, and
make review packets usable without private memory. Keep existing gates and Graphify optional.
No product, service, dependency, or CI changes.

[Sprint 153 PR #355](https://github.com/ravichavali/karmyq/pull/355) merged at the base SHA.
Its [previous handoff](https://github.com/ravichavali/karmyq/blob/d1e9ad6f9eb426514f6155728012d3ed96c1ecbd/.claude/handoff/CURRENT_HANDOFF.md)
is preserved in Git; this task makes no deploy or sprint completion claim.

## Status

The four docs are staged locally. No commit or remote PR exists. The first required
pre-commit run failed on three frontend regression timeouts. The lower-concurrency retry
passed all 74 frontend regression suites, but the root tests workspace stalled in
`test:unit` and the stalled Jest process was stopped. No full green result; do not push
or claim the gates passed.

## Quick Start

Resolve the root unit-test stall and obtain a passing required verification result before
committing and opening the PR. Then:

1. Run `gh pr view agent/codex/workflow-portability --json url,state,headRefOid` to identify
   the PR and pin the exact head; check its Validation ledger for verification evidence.
2. In a fresh Claude Duet session, review that head against the agreed scope under
   [Step 5d](../skills/sprint-planning/SKILL.md#step-5d-cross-agent-pr-review-loop). Use only
   the repo and PR. Report the SHA, verdict, checks run, Setup outcomes, missing evidence and
   any duplicate guidance or lookups observed.
3. Codex addresses verified findings under Step 5e. A review PASS is not merge authorization.
