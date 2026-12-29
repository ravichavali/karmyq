# Sprint 162 — Community reliability

One PR. Codex plans → Duet reviews plan → Claude implements → Codex reviews implementation. Scope approved, plan review pending, no implementation started. Branch docs/sprint-162-community-reliability; local baseline 7a4aa4ab. Feature branch: feature/sprint-162-community-reliability. Live master was checked at 7a4aa4ab before round 1; recheck before implementation.

## Quick Start

1. Read the [design](../../docs/superpowers/specs/2026-12-28-sprint-162-community-reliability-design.md) and [plan](../../docs/superpowers/plans/2026-12-28-sprint-162-community-reliability.md). Duet reviews the exact planning SHA under Steps 5c/5e: full rounds 1–2, P1-only thereafter, escalate remaining P1s after round 4.
2. After PASS, Claude starts fresh with superpowers:executing-plans or superpowers:subagent-driven-development. Verify checkout, base freshness, review SHA and diff scope under Step 5f; branch the single implementation PR with approved planning docs.
3. Checkpoint every three tasks at most and before long suites/review. Codex reviews exact pushed head and CI under Steps 5d–5f.

## Critical implementation notes

Preserve access checks and graph disclosure. Config copy requires an active target founder and either a public source or active source membership. No migration, dependency, retention-policy, or production data changes. Use fictional captures only; no merge or deploy.

The URL owns the current section; scope async reads and writes to the current account/community/proposal and discard stale completions. A target with no config row gets 404, not a false success and not a new row.

## State and Concurrency

The URL owns tab and section. Main tab and subsection clicks push history entries; legacy canonicalization replaces the current entry. Drop section outside Stewardship. Canonical form: ?tab=stewardship&section=split (or another supported section). Preserve other query values, forward section through the legacy admin redirect, resolve all section-bearing aliases, and make Propose Split open Split. Resolve permissions after membership loads; do not render protected sections during that wait. Refetch and remount must not reset the current section.

Scope all community-scoped state in useCommunityData to community plus account: community, config, settings, norms, stats, trust, network metrics, requests, collectives, errors and loading flags. Never render prior-scope data, even before effects run or if the new fetch fails. Guard every fetch and key tab-fetch effects on community and account scope so the new community loads even if tab and role are unchanged. Scope Split detail and graph to community, account and proposal. Capture scope and request generation at dispatch and recheck before committing successful or failed results, including loading flags and post-save refreshes. Reject configuration, provider and settings saves when loaded values do not belong to the active scope. A stale result must not overwrite newer state. Refresh graph assignments after a successful table move; refresh Settings data after saving before reopening it.

Browser evidence: Codex dispatches the existing capture mode on the exact pushed implementation head using the GitHub-hosted ubuntu-24.04 capture job, verifies/downloads fictional artifacts, and commits the matching manifest and selected images under docs/design/sprint-162/captures/ on the implementation branch. Claude owns any suite fixes and requests a Codex rerun after capture-affecting changes. Codex uses a locally served static landing build and browser at about 1700, 1440 and 390 px for layout, images and BUG-134; neither check uses production or the demo host.

## Evidence and carry-forward

Graph impact not run successfully: KG loader MODULE_NOT_FOUND. Run after documented setup on concrete implementation paths. [Final Sprint 161 record from bf0df145 (carried to master by this PR)](archive/2026-12-28-sprint-161-planning-baseline.md) preserves pending items; cached master includes #370 and #371, Sprint 161 CI/deploy details are in its final record, not independently re-run here.

Round 1: FAIL (6 P1, 7 P2, 3 P3) at 28544a88. Step 5b re-audit: branch scope, state ownership, test placement, failure cases and operator handoff rechecked; Round 2 failed at deb00b4f with 1 P1, 4 P2 and 2 P3. Self-audit against deb00b4f: 1 blocking finding fixed and 6 notes dispositioned; round 3 pending. Prior waiting items below are carry-forward, not Sprint 162 scope.

Sprint 161 carry-forward: missing-view manifest wording, graph finding 6, PR #371 simplify notes and remote branch cleanup; no scope expansion.

## Dated waiting items

- **2026-12-28:** resolved by PR #366 (`27be8d3`): `plist` 6.0.1 and `parse5` 8.1.1, exemptions removed. Dependabot's security update runs still fail, now for the moderate `cron-parser` advisory (no patched release; also failing on `a4a10d4`); `bull`/`cron-parser` moderates fall under ADR-059's 2-week clause.
- Follow-up from Sprint 160 PR A /code-review: `plist` (3.1.1 before, 6.0.1 now) declares `@xmldom/xmldom ^0.9.10` but the root override holds 0.8.15, so malformed plists parse leniently. Pre-existing; moving it needs an advisory check of xmldom 0.9.
- Ravi's open calls from PR #364: make the Review packet a required pr-contract header? Do narrow checks count toward Step 5d's cap? Builder/reviewer role swap?
- Follow-ups from PR #365: `LinkChannel.open` doesn't reject its handshake when the socket closes (15 s wait, pre-existing); one shared enrollment-digest helper for phone, gateway and server; the /simplify items recorded in the Task 8 row; optional `*.sql text eol=lf` in `.gitattributes`.

- Demo stories: Duet cites issue #353 at 2026-12-28 16:56 UTC: the demo session returned 503 and both stories were gone. Rotation remains maintainer-owned and out of scope.
- Dependabot #195/#196: fix shipped, closure unverified; SLA 2026-12-30.
- ADR-112 remains Accepted; verify deployment before marking Implemented.
- Sprint 157 and 158 remote branches were carried as not deleted: `feature/sprint-157-android-emergency-drill` is no longer advertised in the 2026-12-21 remote check; `feature/sprint-158-emergency-radio-drill` still exists. No deletion performed here.
- The /simplify findings at `8cdd6c6` await the maintainer’s pick. The outstanding queue-fill-by-enrolled-member issue remains a separate follow-up; neither is part of gateway approval acceptance.

## Sprint 158 persistent context (historical)

- Open bugs including BUG-137, BUG-138, BUG-142 and BUG-144 to BUG-148 remain in `docs/BUGS.md`; Sprint 158 does not silently claim them fixed. BUG-145 and BUG-147 concern reset/database safety outside this radio scope.
- The four Sprint 156 self-check notes remain in the [Sprint 156 merge record](archive/2026-12-17-sprint-156-verification-reliability-merge-record.md). Sprint 157's `apps/mobile/utils/storage.ts` write-error swallowing (also used by sign-in storage) remains a follow-up unless the implementation changes it with separate evidence.
- `apps/mobile` release exclusion depends on `index.js` and `apps/mobile/tests/regression/emergency-drill-release.test.ts`. Mobile Jest discovers `tests/tdd/` in routine runs; shared Jest selects only source `__tests__` files; `.npmrc` disables lifecycle promotion. Community-service routine Jest cannot reach a DB; root CI integration selects only `tests/integration/*.integration.test.ts`. The gateway must join the pinned CI type-check, Jest/ts-jest and license/manifest-count rosters. The service DB role bypasses RLS, so emergency queries need explicit community predicates. Emergency people-bearing GETs must enter the person-field allowlist/inventory gate.
- The original handoff's waiting items and Sprint 157 merge record remain the historical source for deployment and hardware facts; no demo operation, alert closure or native acceptance was checked in this planning turn.

## Axios follow-ups

- **Follow-ups from `/simplify` (not done):** `tests/regression/sprint-75-security-gate.test.ts` pins the root axios floor at 1.16.0 (below this fix, root manifest only); CI runs the audit gate only on push and pull request, so a scheduled master audit that opens an issue would catch the next advisory before a merge; an ADR-059 log entry for this bump is the maintainer's call.
