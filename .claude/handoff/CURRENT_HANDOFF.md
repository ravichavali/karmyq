# Sprint 160 — Deadline fixes and the public story

**State:** Planning PASS (Claude Duet round 2 at `f0ce8e85`, 0 P1, 2 notes, both fixed in PR A). PR A, the dependency fix (v11.133.2), is on `feature/sprint-160-dependency-fix` and waits on Codex review; see *PR A status*. PR B (public-site review) has not started. Master is `a4a10d47` (Sprint 159, v11.133.1).

PR A carries the Sprint 159 closeout: the `8d530969` handoff is archived as [the Sprint 159 merge record](archive/2026-12-22-sprint-159-gateway-readiness-merge-record.md), and this handoff replaces it. PR B must not overwrite either with an older copy. The planning draft `5b1e21f0` has parent `a4a10d47`, not `8d530969`.

## Quick Start

1. Read this handoff, the [design](../../docs/superpowers/specs/2026-12-21-sprint-160-deadlines-and-public-story-design.md) and [plan](../../docs/superpowers/plans/2026-12-21-sprint-160-deadlines-and-public-story.md).
2. Planning is done: Codex authored, Claude Duet reviewed (round 1 FAIL, round 2 PASS at `f0ce8e85`). Use sprint-planning Steps 5c–5f for the PR reviews.
3. Claude Duet implements after confirming the checkout under Step 5f. Reuse a matching sprint branch if present; otherwise fetch origin and branch from fresh origin/master, not local master. Use superpowers:executing-plans. Checkpoint at most every three tasks, before long suites or reviews, with task/state/SHA/evidence/next blocker.
4. Codex reviews implementation at the pushed PR head; maintainer decides merge/deploy.

**Goal:** Ship dependency fixes before expiry; independently review and improve the public site. Sprint 161 drafts the screenshot deck; Sprint 162 verifies and polishes it and reuses selected assets on the site.

## Critical Implementation Notes

1. Ship the dependency fix independently of the editorial PR. Do not extend exemptions or change audit policy without a separate maintainer decision.
2. Resolve the actual parent/dependency chains; do not force incompatible major versions into existing consumers. Exact versions, provenance, license, compatibility and lock delta go to the maintainer before manifest/lock edits.
3. Review every published route; rewrite where it improves clarity. Preserve the founder's account, distinguish current behavior from aspirations, and edit source prose rather than generated landing data.
4. Keep production radio gates closed. No demo data mutation, publication, merge or deployment without the applicable maintainer authorization.

## Carry-forward and evidence

- Dec 26: if PR A is not merge-ready, take the measured alternatives to the maintainer. `expires` is the first invalid UTC day, so the gate fails on every branch still carrying the exemptions from 00:00 UTC Dec 28, which is **Sunday Dec 27 at 4 PM Pacific**. No exemption renewal is authorized.
- Windows Sprint 159 gateway/schema checks pending. Native artifact, screen and physical radio acceptance pending; no activation.
- Planning graph impact not run successfully: KG_LOADER_ERROR (missing module). Consult ADR-059, landing authoring rules and scoped gotchas directly. Live GitHub ref check could not connect in this sandbox.
- Planning review: round 1 Claude Duet FAIL (1 P1, 6 notes), fixed at `f0ce8e85`; round 2 PASS at `f0ce8e85`, 0 P1. Notes: N1 state the expiry in Pacific time (done above); N2 the spec's planning-review section still opened with "Pending" (fixed in PR A).

## PR A status (dependency fix, v11.133.2)

Branch `feature/sprint-160-dependency-fix`, from `f0ce8e85`. Maintainer approved the exact manifest and lockfile changes on 2026-12-22 ("Apply").

| Task | State | Evidence |
|---|---|---|
| 1 | Done | Checkout `/home/claude/karmyq` on the PR branch, Linux, Node 24.24.0, npm 11.21.3. Live master `a4a10d47` and `docs/sprint-159-post-merge` `8d530969` checked 2026-12-22 |
| 2 | Done | Baseline: 16 findings, all exempted (12 via `plist`, 4 via `parse5`). Upstream unchanged: `simple-plist` 1.3.1 requires `plist ^3.0.5`; `jest-environment-jsdom` 30.5.2 requires `jsdom ^26.1.0` |
| 3 | Done | `plist`: override `simple-plist → plist 6.0.1`, lock moved with `npm update plist` (3.1.1 → 6.0.1, no other version changes). `expo prebuild --no-install --platform all` writes the same 66 files, byte for byte, before and after. `parse5`: `apps/frontend` uses `@jest/environment-jsdom-abstract` 30.5.1 with `jsdom` 27.4.0 (`tests/jsdom-environment.js`), parse5 8.1.1; 33 dev-only lock entries out, 33 in. Frontend Jest 1,267 passed, 0 failed, 15 skipped before and after. Strict `npm ci` from scratch passes; `npm audit` 0 high (2 pre-existing moderates: `bull`, `cron-parser`); both exemptions removed; ADR-059 amendment; the regenerated ADR-059 page's hash in `tests/fixtures/sprint-151/adr-json-baseline.json` (`amendedBySprint160`) |
| 6 | Done | Landing ADR-059 page regenerated (`build.json` and `trust-questions.json` churn not committed). Windows checks: see waiting items |
| 7–8 | See PR | Gate results and validation are on the PR's Review packet and Validation sections |

Not checked here: the Node version on the maintainer's Mac (and EAS, if used) for native builds; `plist` 6 needs Node 20.19 or 22.12+ for `require(esm)`, and the repository requires Node 24.

## Dated waiting items

- **2026-12-28 (00:00 UTC, Sun Dec 27 4 PM Pacific):** the 7-day ADR-059 exemptions for `plist` and `parse5` expire. PR A removes them with the real fix; it must merge before then. Dependabot's security update run for `plist` on `a4a10d4` failed (2026-12-22), so it won't arrive on its own.
- Follow-up from Sprint 160 PR A /code-review: `plist` (3.1.1 before, 6.0.1 now) declares `@xmldom/xmldom ^0.9.10` but the root override holds 0.8.15, so malformed plists parse leniently. Pre-existing; moving it needs an advisory check of xmldom 0.9.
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
