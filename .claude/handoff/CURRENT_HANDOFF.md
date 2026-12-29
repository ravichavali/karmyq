# Sprint 162 — Community reliability

One PR. Codex plans → Duet reviews plan → Claude implements → Codex reviews implementation. Planning review: 3 rounds, PASS at `8c5cfa8c`, 6 build notes (listed in the spec's planning-review section). Implementation started 2026-12-29 on `feature/sprint-162-community-reliability`, cut from `8c5cfa8c`; live master was still the base, `7a4aa4ab`.

## Quick Start

1. The build is finished on the feature branch and goes to Codex as one pull request. The Validation ledger and Review packet are in its description. Read the [design](../../docs/superpowers/specs/2026-12-28-sprint-162-community-reliability-design.md) and [plan](../../docs/superpowers/plans/2026-12-28-sprint-162-community-reliability.md); both passed review.
2. **Codex, first:** run the capture job on the pull request's head and commit the full set, following the [runbook](../../docs/design/sprint-162/README.md). Then check the landing build in a browser at about 1700, 1440 and 390 px (header, pictures). Then review, Step 5d round 1.
3. **Maintainer, before merge:** sign off the three pictures, their crops and captions in the same README; decide BUG-149 (who may read a configuration) and BUG-150 (the site's "no star ratings" sentence). Neither blocks the merge.
4. No merge or deploy without the maintainer's word. A merge to master deploys the demo by itself.

## What was built

| Item | Result |
| --- | --- |
| Old Settings and Split links | The URL owns tab and section; old links are rewritten in place and keep their section (`communityTabs.ts`, `pages/communities/[id].tsx`). |
| Page data | Everything `useCommunityData` loads is kept with its community and account; late answers and saves from another scope are dropped. |
| Split graph | Each person once, joined on `user_id` (`buildSplitGraph`); state belongs to one proposal; a failed step can be retried. |
| BUG-135 | Match and session expiry fields removed. |
| BUG-136 | Copy reads visibility from the source's configuration row; same people as before; a target with no row gets 404. |
| BUG-134 | Reproduced by measurement (1166 px needed, 1056 px given at any width); fixed, menu below 1280 px. |
| Pictures | Three verified captures on How it works. |
| Capture suite | Opens the old links with no click; requires every assigned member drawn once. |

Build notes from planning round 3: 1 and 2 done and tested; 3 the full capture set is committed (runbook); 4 the suite counts inside the graph; 5 local evidence went into the ledger when the pull request opened; 6 done in the first commit.

Self-review found and fixed before the first round: a finished split offered a new one after the reload; saving one Settings form dropped the other's unsaved edits; a failed reload after a move hid the whole split; the dashed ring kept its old color; a vote or split error hid its buttons; a failed move on the graph said nothing; a failed graph loaded forever; a second join freed the first one's button. Left for later: BUG-151 (Fusion has the same hidden-buttons fault).

New trap recorded: [page state outlives the community it was loaded for](../../docs/gotchas/page-state-outlives-the-community-it-was-loaded-for.md).

## Critical implementation notes

Preserve access checks and graph disclosure. Config copy requires an active target founder and either a public source or active source membership. No migration, dependency, retention-policy, or production data changes. Use fictional captures only; no merge or deploy.

The URL owns the current section; scope async reads and writes to the current account/community/proposal and discard stale completions. A target with no config row gets 404, not a false success and not a new row.

## State and Concurrency

The URL owns tab and section. Main tab and subsection clicks push history entries; legacy canonicalization replaces the current entry. Drop section outside Stewardship. Canonical form: ?tab=stewardship&section=split (or another supported section). Preserve other query values, forward section through the legacy admin redirect, resolve all section-bearing aliases, and make Propose Split open Split. Resolve permissions after membership loads; do not render protected sections during that wait. Refetch and remount must not reset the current section.

Scope all community-scoped state in useCommunityData to community plus account: community, config, settings, norms, stats, trust, network metrics, requests, collectives, errors and loading flags. Never render prior-scope data, even before effects run or if the new fetch fails. Guard every fetch and key tab-fetch effects on community and account scope so the new community loads even if tab and role are unchanged. Scope Split detail and graph to community, account and proposal. Capture scope and request generation at dispatch and recheck before committing successful or failed results, including loading flags and post-save refreshes. Reject configuration, provider and settings saves when loaded values do not belong to the active scope. A stale result must not overwrite newer state. Refresh graph assignments after a successful table move; refresh Settings data after saving before reopening it.

Browser evidence: Codex dispatches the existing capture mode on the exact pushed implementation head using the GitHub-hosted ubuntu-24.04 capture job, verifies/downloads fictional artifacts, and commits the matching manifest and selected images under docs/design/sprint-162/captures/ on the implementation branch. Claude owns any suite fixes and requests a Codex rerun after capture-affecting changes. Codex uses a locally served static landing build and browser at about 1700, 1440 and 390 px for layout, images and BUG-134; neither check uses production or the demo host.

## Evidence and carry-forward

Graph impact ran on 2026-12-29, first on the planned paths and again on the finished branch; the ADRs it reaches (006, 030, 050, 065, 068, 075, 081, 083, 085, 097) still hold, and ADR-009 is amended. [Final Sprint 161 record from bf0df145 (carried to master by this PR)](archive/2026-12-28-sprint-161-planning-baseline.md) preserves pending items; cached master includes #370 and #371, Sprint 161 CI/deploy details are in its final record, not independently re-run here.

Round 1: FAIL (6 P1, 7 P2, 3 P3) at 28544a88. Step 5b re-audit: branch scope, state ownership, test placement, failure cases and operator handoff rechecked; Round 2 failed at deb00b4f with 1 P1, 4 P2 and 2 P3. Self-audit against deb00b4f: 1 blocking finding fixed and 6 notes dispositioned. Round 3: PASS at 8c5cfa8c, 0 P1, 6 build notes. Prior waiting items below are carry-forward, not Sprint 162 scope.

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
