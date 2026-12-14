# Workflow portability — PR #356: gates run, merge authorized by the maintainer once CI is green

**Date:** 2026-12-14
**Branch:** `agent/codex/workflow-portability` from `origin/master` `d1e9ad6f`, [PR #356](https://github.com/ravichavali/karmyq/pull/356).
**Editor:** Codex wrote the docs. At the maintainer's direction Codex transferred edit ownership to Claude for the test
fix, the commits, the push and the PR; Claude commits Codex's staged docs exactly as staged.
**Owned paths:** this handoff and the Sprint 153 archive; AGENTS.md, claude.md, CONTRIBUTING.md, the sprint-planning
skill; and, as maintainer-approved scope expansions, `tests/regression/sprint-152-inputs.test.ts`, `tests/claude.md`,
`.github/pull_request_template.md`, ADR-091 with its generated landing page and
`tests/fixtures/sprint-151/adr-json-baseline.json`. No version bump: docs and tests only.
**Authorization:** on 2026-12-14 the maintainer approved an admin merge of #356 "if all is good". Deploy follows the
merge. Demo data operations are not authorized.

## Scope

Make the root bootstrap a thin entry point, route missing capabilities through Setup, and make review packets usable
without private memory. Keep existing gates and Graphify optional. No product, service, dependency or CI changes.

Scope expansions, each maintainer-approved on 2026-12-14:
- The Sprint 152 link test failed with `EPERM` on a Windows host without the symlink privilege, blocking the pre-push
  hook there. `2d94f389` guarded it; `a3149cde` replaced the guard with a directory junction so it runs on every host;
  `fab6ce8f` pins it to the containment check.
- `8f164f78`: the PR template's Quality gates list names process-reviewer; ADR-091 drops "mirrored in AGENTS.md".

## Status

Commits since the PR opened at `02d7a4b7`: `d1c9fbb8` (docs round 1 P1-1), `a3149cde` (junction test),
`8f164f78` (template and ADR-091), `8f4a3127` (Codex's Step 5e sweep with Claude's review of it), `fab6ce8f`
(`/code-review` fixes), and the handoff commit that adds this file and the Sprint 153 archive.

**Reviews**
- Docs round 1 (Claude Duet, at `02d7a4b7`): FAIL, 2 P1 + 1 note; fixed in `d1c9fbb8` and `8f164f78`.
- Docs round 2 (Claude, on Codex's first staging of the Step 5e sweep): 2 P1 + 1 nit. The staging re-dropped the
  "1% chance" skill rule and five shared-checkout rules with no other live home. Codex restaged with all three fixed;
  committed as `8f4a3127`.
- Test fix: Codex's PASS at `02d7a4b7` covered `2d94f389` only. `a3149cde` and `fab6ce8f` have had no non-author
  review; the maintainer decides at merge whether one is required.

**SDLC gates on the branch diff (2026-12-14)**
- `/simplify` (reuse, simplification, efficiency, altitude): nothing applied; the skips are in the PR body.
- `/code-review` medium: 6 findings. `fab6ce8f` fixes three (two shared-checkout rules, CONTRIBUTING's merge wording,
  the test's containment assertion). The handoff commit fixes two (this stale record; Sprint 153's handoff was never
  archived). One is dismissed in the PR body.
- `/security-review`: no findings.
- process-reviewer (at `8f4a3127`): its two P2s and its test note are fixed in `fab6ce8f`. Its P1, no full test run on
  the head, is answered by the pre-push run on the pushed head.

Test evidence is in the PR's [Validation ledger](https://github.com/ravichavali/karmyq/pull/356), each row with its
commit.

## Quick Start

1. `gh pr view 356 --json state,mergedAt,mergeCommit,headRefOid`.
2. **If MERGED:** follow the deploy skill from Step 6. Find the CI/CD run for the full merge SHA, check its conclusion
   and job count, read the open CodeQL alerts on master, and probe `POST /api/auth/login`. Then archive this handoff
   as shipped on the next task branch.
3. **If OPEN:** confirm the head's CI run is `success` with all jobs, and that the maintainer's merge authorization still
   stands for that head. The open item is the non-author review of the test fix (`a3149cde`, `fab6ce8f`).

## Follow-ups

- **Sprint 153 closeout records** (owed by the next PR): ADR-111 `Accepted` → `Implemented` in the ADR and
  `docs/adr/README.md`, which regenerates its landing page; BUG-113 and BUG-117 in `docs/BUGS.md` → deployed.
- **Demo health**, [issue #353](https://github.com/ravichavali/karmyq/issues/353): the guided demo stories are 13.8 days
  from deletion, under the 14-day threshold. Rotating them is a demo data operation, which needs the maintainer's
  per-operation authorization. The command is in the issue.
- **Uppercase `CLAUDE.md` links 404 on GitHub.** The tracked file is `claude.md`. 20 relative links in 19 files use the
  uppercase name, including `CONTRIBUTING.md:16,28,65` and every `services/*/.claude/README.md`. This predates #356.
- **Nothing keeps AGENTS.md thin** (`/simplify` altitude). Add a check that can fail, for example that every
  non-heading line is a pointer.
- **`tests/fixtures/sprint-151/adr-json-baseline.json` grows an `amendedBy<X>` array per ADR-editing PR**
  (`/simplify` altitude). Replace it with a regenerated hash map or invariant checks.
- **Codex works in a Git worktree** (`karmyq.worktrees/pr-356-*`, branch `agents/pr-356-*`), against claude.md's
  "feature branches, not Git worktrees". The maintainer decides whether the Codex setting or the rule changes.
- `scripts/pre-commit-check.sh` prints only the first 25 lines matching "FAIL", "✕", "failed" or "ERR!". Passing tests
  whose names contain "failed" fill that quota, so twice the real failure never appeared.
- One gate run on `2d94f389` was red after a 67-minute root regression tier, failing test unknown. It did not recur in
  three later runs (PR ledger).
- Sprint 153's *Carry-forward* list
  ([archive](archive/2026-12-13-sprint-153-member-privacy-SHIPPED-v11.127.0.md)) still stands, except its Demo health
  line, now issue #353.
