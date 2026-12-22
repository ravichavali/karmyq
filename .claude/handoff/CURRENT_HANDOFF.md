# Sprint 160 — Deadline fixes and the public story

**State:** Draft planning, not cleared for implementation. Cached master is a4a10d47 (Sprint 159). Live check failed from this worktree; verify before cutting implementation branches. Sprint 159 closeout is preserved at origin/docs/sprint-159-post-merge, 8d530969.

## Quick Start

1. Read this handoff, the [design](../../docs/superpowers/specs/2026-12-21-sprint-160-deadlines-and-public-story-design.md) and [plan](../../docs/superpowers/plans/2026-12-21-sprint-160-deadlines-and-public-story.md).
2. Codex authors; Claude Duet reviews the planning packet read-only at the recorded review SHA. Use sprint-planning Steps 5c–5f. No implementation before PASS.
3. Claude Duet implements after confirming the checkout under Step 5f. Reuse a matching sprint branch if present; otherwise fetch origin and branch from fresh origin/master, not local master. Use superpowers:executing-plans. Checkpoint at most every three tasks, before long suites or reviews, with task/state/SHA/evidence/next blocker.
4. Codex reviews implementation at the pushed PR head; maintainer decides merge/deploy.

**Goal:** Ship dependency fixes before expiry; independently review and improve the public site. Sprint 161 drafts the screenshot deck; Sprint 162 verifies and polishes it and reuses selected assets on the site.

## Critical Implementation Notes

1. Ship the dependency fix independently of the editorial PR. Do not extend exemptions or change audit policy without a separate maintainer decision.
2. Resolve the actual parent/dependency chains; do not force incompatible major versions into existing consumers. Exact versions, provenance, license, compatibility and lock delta go to the maintainer before manifest/lock edits.
3. Review every published route; rewrite where it improves clarity. Preserve the founder's account, distinguish current behavior from aspirations, and edit source prose rather than generated landing data.
4. Keep production radio gates closed. No demo data mutation, publication, merge or deployment without the applicable maintainer authorization.

## Carry-forward and evidence

- Dec 25 demo story deletion is an estimate; recheck read-only. Dec 28 plist/parse5 exemptions expire. Dec 30 verify Dependabot #195/#196 closure.
- Windows Sprint 159 gateway/schema checks pending. Native artifact, screen and physical radio acceptance pending; no activation.
- Planning graph impact not run successfully: KG_LOADER_ERROR (missing module). Consult ADR-059, landing authoring rules and scoped gotchas directly. Live GitHub ref check could not connect in this sandbox.
- Plan review: pending; no validation or delivery claimed.

## Sprint 158 persistent context (historical)

- Open bugs including BUG-137, BUG-138, BUG-142 and BUG-144 to BUG-148 remain in `docs/BUGS.md`; Sprint 158 does not silently claim them fixed. BUG-145 and BUG-147 concern reset/database safety outside this radio scope.
- The four Sprint 156 self-check notes remain in the [Sprint 156 merge record](archive/2026-12-17-sprint-156-verification-reliability-merge-record.md). Sprint 157's `apps/mobile/utils/storage.ts` write-error swallowing (also used by sign-in storage) remains a follow-up unless the implementation changes it with separate evidence.
- `apps/mobile` release exclusion depends on `index.js` and `apps/mobile/tests/regression/emergency-drill-release.test.ts`. Mobile Jest discovers `tests/tdd/` in routine runs; shared Jest selects only source `__tests__` files; `.npmrc` disables lifecycle promotion. Community-service routine Jest cannot reach a DB; root CI integration selects only `tests/integration/*.integration.test.ts`. The gateway must join the pinned CI type-check, Jest/ts-jest and license/manifest-count rosters. The service DB role bypasses RLS, so emergency queries need explicit community predicates. Emergency people-bearing GETs must enter the person-field allowlist/inventory gate.
- The original handoff's waiting items and Sprint 157 merge record remain the historical source for deployment and hardware facts; no demo operation, alert closure or native acceptance was checked in this planning turn.
