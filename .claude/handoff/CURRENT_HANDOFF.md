# Workflow portability — PR open, awaiting review

**Date:** 2026-12-14
**Branch:** `agent/codex/workflow-portability` from `origin/master` `d1e9ad6f`.
**Editor:** Codex wrote the docs. On 2026-12-14 Codex transferred edit ownership to Claude, at the
maintainer's direction, for the test fix, the commits, the push and the PR.
**Reviewers:** Claude Duet reviews the docs; Codex reviews the test fix (each reviews the other's work).
**Owned paths:** this handoff, AGENTS.md, claude.md, the sprint-planning skill, and
`tests/regression/sprint-152-inputs.test.ts` (scope expansion, below).
No shared resource allocations needed; merge and deploy remain with the maintainer.

## Scope

Make the root bootstrap a thin entry point, route missing capabilities through Setup, and
make review packets usable without private memory. Keep existing gates and Graphify optional.
No product, service, dependency, or CI changes.

**Scope expansion (maintainer-approved 2026-12-14):** one test fix, committed first. The Sprint 152
test "a deleted declaring file reads as ADR_SYMBOL_MISSING; a symlink out of the repository is
skipped with a note" created a file symlink with no capability guard. On a Windows host without
the symlink privilege it fails with `EPERM`, which blocks the root regression tier and the pre-push
hook on any branch. Linux CI was unaffected. It is now two tests, and the symlink half runs under
`itWhen(FILE_SYMLINKS)` as [tests/claude.md](../../tests/claude.md) requires. A sweep of every
`symlinkSync` call found no other unguarded file symlink.

[Sprint 153 PR #355](https://github.com/ravichavali/karmyq/pull/355) merged at the base SHA.
Its [previous handoff](https://github.com/ravichavali/karmyq/blob/d1e9ad6f9eb426514f6155728012d3ed96c1ecbd/.claude/handoff/CURRENT_HANDOFF.md)
is preserved in Git; this task makes no deploy or sprint completion claim.

## Status

The PR is open with three commits: the test fix `2d94f389`, Codex's docs exactly as staged
`0d0b68ba`, and this handoff update. The full required gate (`scripts/pre-commit-check.sh`)
passed (exit 0, 392 s) on exactly `0d0b68ba`'s tree. The pre-push hook then ran unit and
regression on the head. The PR's Validation ledger has the commands, SHAs and limitations.

Codex's runs on 2026-12-13: the first failed on three frontend regression timeouts. A
lower-concurrency retry passed the frontend but stalled in the root `test:unit`. That stall did
not reproduce in Claude's Git Bash: 12/12 suites, 177 tests, 43 s. Two earlier gate runs in
Claude's shell were red:
- Run 1 was before the fix, and the unguarded symlink test fails every time on this host.
- Run 2 was on the fixed tree. Its root regression tier took about 67 minutes instead of about 5,
  and the failing test is unknown. It did not recur in three later runs: the root workspace under
  Turbo, a full `npm test`, and the gate.

Follow-up, not in this PR: when `npm test` fails, `pre-commit-check.sh` prints only the first 25
output lines containing "FAIL", "✕", "failed" or "ERR!". Passing tests in other workspaces whose names
contain "failed" fill that quota, so in both red runs the real failure never appeared.

Owed before merge: `/simplify`, `/code-review` and `/security-review` on the branch diff. They
were not run in the session that opened the PR.

## Quick Start

1. Run `gh pr view agent/codex/workflow-portability --json url,state,headRefOid` to identify
   the PR and pin the exact head; check its Validation ledger for verification evidence.
2. Review that head against the agreed scope under
   [Step 5d](../skills/sprint-planning/SKILL.md#step-5d-cross-agent-pr-review-loop), read-only,
   using only the repo and PR. In a fresh session, Claude Duet reviews the docs commit. Codex
   reviews the test-fix commit. Report the SHA, verdict, checks run, Setup outcomes, missing
   evidence and any duplicate guidance or lookups observed.
3. Each author addresses verified findings under Step 5e: Codex for the docs, Claude for the test
   fix. Run the owed SDLC gates. A review PASS is not merge authorization.
