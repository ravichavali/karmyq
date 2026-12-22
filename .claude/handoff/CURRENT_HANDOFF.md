# Sprint 160 — Deadline fixes and the public story

**State:** Draft planning, not cleared for implementation. Cached master is a4a10d47 (Sprint 159). Live check failed from this worktree; verify before cutting implementation branches. Sprint 159 closeout is preserved at origin/docs/sprint-159-post-merge, 8d530969.

The round-1 draft (5b1e21f0) has parent a4a10d47, not 8d530969. PR A carries the Sprint 159 closeout by preserving the 8d530969 handoff as an archive and installing the current reviewed handoff; PR B must not overwrite it with an older copy. Verify the live review ref before pushing; cached 903a905 is an ancestor, so no force push is needed if that ref is unchanged.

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

- Dec 26: if PR A is not merge-ready, take the measured alternatives to the maintainer before the Dec 28 UTC audit failure; no exemption renewal is authorized.
- Windows Sprint 159 gateway/schema checks pending. Native artifact, screen and physical radio acceptance pending; no activation.
- Planning graph impact not run successfully: KG_LOADER_ERROR (missing module). Consult ADR-059, landing authoring rules and scoped gotchas directly. Live GitHub ref check could not connect in this sandbox.
- Round 1: Claude Duet FAIL (1 P1, 6 notes); fixes in spec, plan and handoff. Round 2 full review pending under Step 5c; no implementation authorized.

## Dated waiting items

- **2026-12-28:** the 7-day ADR-059 exemptions for `plist` and `parse5` expire. The real dependency fix is due before then. Dependabot's security update run for `plist` on `a4a10d4` failed (2026-12-22), so it won't arrive on its own.
- Ravi's open calls from PR #364: make the Review packet a required pr-contract header? Do narrow checks count toward Step 5d's cap? Builder/reviewer role swap?
- Follow-ups from PR #365: `LinkChannel.open` doesn't reject its handshake when the socket closes (15 s wait, pre-existing); one shared enrollment-digest helper for phone, gateway and server; the /simplify items recorded in the Task 8 row; optional `*.sql text eol=lf` in `.gitattributes`.

- Demo stories were expected to reach deletion around 2026-12-25 (measured 2026-12-17; not rechecked). Rotation needs the maintainer’s authorization.
- Dependabot #195/#196: fix shipped, closure unverified; SLA 2026-12-30.
- ADR-112 remains Accepted; verify deployment before marking Implemented.
- Sprint 157 and 158 remote branches were carried as not deleted: `feature/sprint-157-android-emergency-drill` is no longer advertised in the 2026-12-21 remote check; `feature/sprint-158-emergency-radio-drill` still exists. No deletion performed here.
- The /simplify findings at `8cdd6c6` await the maintainer’s pick. The outstanding queue-fill-by-enrolled-member issue remains a separate follow-up; neither is part of gateway approval acceptance.

## Sprint 158 persistent context (historical)

- Open bugs including BUG-137, BUG-138, BUG-142 and BUG-144 to BUG-148 remain in `docs/BUGS.md`; Sprint 158 does not silently claim them fixed. BUG-145 and BUG-147 concern reset/database safety outside this radio scope.
- The four Sprint 156 self-check notes remain in the [Sprint 156 merge record](archive/2026-12-17-sprint-156-verification-reliability-merge-record.md). Sprint 157's `apps/mobile/utils/storage.ts` write-error swallowing (also used by sign-in storage) remains a follow-up unless the implementation changes it with separate evidence.
- `apps/mobile` release exclusion depends on `index.js` and `apps/mobile/tests/regression/emergency-drill-release.test.ts`. Mobile Jest discovers `tests/tdd/` in routine runs; shared Jest selects only source `__tests__` files; `.npmrc` disables lifecycle promotion. Community-service routine Jest cannot reach a DB; root CI integration selects only `tests/integration/*.integration.test.ts`. The gateway must join the pinned CI type-check, Jest/ts-jest and license/manifest-count rosters. The service DB role bypasses RLS, so emergency queries need explicit community predicates. Emergency people-bearing GETs must enter the person-field allowlist/inventory gate.
- The original handoff's waiting items and Sprint 157 merge record remain the historical source for deployment and hardware facts; no demo operation, alert closure or native acceptance was checked in this planning turn.
