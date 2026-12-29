# Sprint 161 — Story, graphs, and framework pilot

**State:** Sprint 161 merged. PR A (#371) merged by Ravi's word as squash `7a4aa4a` on 2026-12-29 after Codex rounds 1 to 3 (FAIL 8, 3 and 2 P1) and a narrow check (round 3's panel fix passed; its one P1, the manifest's missing-view wording, is a follow-up by Ravi's choice). Master CI green at `7a4aa4a`; the pipeline's Deploy to Demo ran and succeeded, as on every master push (PR A changed no service code; its one dependency change is node-forge 1.5.0, reached only through Expo in `apps/mobile`). Dependabot closed its own node-forge PR #372. PR B (#370, sprint facts tool) merged as aa41770 on 2026-12-25. **Baseline:** origin/master aa41770 (PR A branches from a91f0b25, whose parent chain holds 9ec88651, v11.133.4). Sprint 160 A/B and axios fix #369 merged. The final record at 7b5e3156 records green master CI, successful demo deploy and Dependabot closure of #368. PR A carries that record to master. See [Sprint 160 record](archive/2026-12-23-sprint-160-closeout.md).
**Branch:** feature/sprint-161-story-and-graphs (PR A; planning branch docs/sprint-161-story-and-graphs ends at a91f0b25). **No-deploy.**

## Quick Start

1. Verify checkout, remote, base, and reviewed SHA. Read the [design](../../docs/superpowers/specs/2026-12-23-sprint-161-story-and-graphs-design.md) and [plan](../../docs/superpowers/plans/2026-12-23-sprint-161-story-and-graphs.md).
2. Done: planning review under Step 5c, 3 rounds, PASS at a91f0b25 (round 1 FAIL 3 P1, round 2 FAIL 1 P1, round 3 PASS 0 P1 with 3 build notes, handled in PR A; ledger in the design spec).
3. After PASS, Claude Duet uses superpowers:executing-plans in a fresh session per PR. Apply Step 5f rule 1 before editing: confirm checkout, remote, approved review SHA, fresh origin/master base and contained diff. Start feature/sprint-161-story-and-graphs (A) at the approved planning SHA after checking it against fresh origin/master; PR A carries spec, plan, handoff and archive. Start feature/sprint-161-framework-pilot (B) from fresh origin/master and keep its checkpoints in its PR description, not this handoff. Checkpoint at most every three tasks and before long suites or reviews: task, state, SHA, evidence, blocker. Codex reviews exact pushed heads under Steps 5d–5f.
4. **PR A merged:** captures committed from run 52427633548 at `994e366` (74 captured, 0 missing, Codex commit `9b960b72`). Reviews, fixes and validation are in PR #371's Review packet and Validation ledger; plan PR A build notes 11 to 14; runbook "Capture correctness". **Follow-ups:** (a) `tests/e2e/capture/write-manifest.ts` `reached` should state only facts for a missing view ("no line was recorded; the <phase> step was <outcome>"), with the guard test and runbook updated (narrow check P1, recorded on 2026-12-29); (b) graph review findings 7 and 8 (Stewardship deep links lose their section; FissionTab matches people by `id` while the projection uses `user_id`, so the split graph draws everyone twice) and finding 6 (the split tool draws only the viewer's own ties); (c) the `/simplify` items listed on the PR; (d) remote branch `feature/sprint-161-story-and-graphs` not deleted (my token can't).

## Critical implementation notes

1. Use disposable seeded accounts only. Never capture real member data, credentials or usable invite tokens.
2. Record revision, route, role, fixture, viewport, theme and caption evidence for each capture; distinguish actual screens from concepts.
3. Do not imply rankings, inferred relationships or private scores; compare the same allowed facts in both visual treatments. Reset the capture context on persona/community switches.
4. Keep the framework pilot independent and read-only. Missing or stale remote evidence is unknown, not a green or current state.
5. Codex pushes planning rounds; Claude Duet reviews the exact SHA, implements after planning PASS, and pushes each PR for Codex implementation review. No merge or deployment in this plan.

## Capture and validation environments

Maintainer decision (2026-12-23): use GitHub-hosted Ubuntu (ubuntu-latest), replacing the earlier Windows capture choice. Build note (2026-12-24): the job pins `ubuntu-24.04`, because `ubuntu-latest` moved to Ubuntu 26.04, where Playwright 1.57 (tests/e2e) cannot install Chromium; the first capture run failed there. Still GitHub-hosted Ubuntu. Claude Duet writes and pushes the Playwright suite, workflow and runbook on PR A. Codex is the capture operator: dispatch the existing e2e-tests.yml with gh workflow run at the PR A branch and explicit capture mode, verify Docker Compose, Chromium and local app reachability, download the sanitized artifacts, and commit and push the images and manifest to PR A. Duet prepares the deck, gallery review and concepts and verifies the committed images render on GitHub. Codex handles Actions access because Duet's proxy blocks Actions paths; if Codex cannot dispatch or download, report the exact blocker to the maintainer without staging substitutes or using production.

The isolated capture job uses docker compose, read-only repository permissions, no deployment secrets, and only disposable fictional fixtures; signed-in GitHub users can download these public-repo artifacts. Gate both jobs on the dispatch input: default runs only the existing self-hosted job, capture mode runs only the hosted job. The two committed SVG concepts use the same fictional curatedDemo node and edge facts as the matching actual captures. Codex runs PR B's Windows validation at the pushed head; Duet records Linux results.

## Dated waiting items

- **2026-12-28:** resolved by PR #366 (`27be8d3`): `plist` 6.0.1 and `parse5` 8.1.1, exemptions removed. Dependabot's security update runs still fail, now for the moderate `cron-parser` advisory (no patched release; also failing on `a4a10d4`); `bull`/`cron-parser` moderates fall under ADR-059's 2-week clause.
- Follow-up from Sprint 160 PR A /code-review: `plist` (3.1.1 before, 6.0.1 now) declares `@xmldom/xmldom ^0.9.10` but the root override holds 0.8.15, so malformed plists parse leniently. Pre-existing; moving it needs an advisory check of xmldom 0.9.
- Ravi's open calls from PR #364: make the Review packet a required pr-contract header? Do narrow checks count toward Step 5d's cap? Builder/reviewer role swap?
- Follow-ups from PR #365: `LinkChannel.open` doesn't reject its handshake when the socket closes (15 s wait, pre-existing); one shared enrollment-digest helper for phone, gateway and server; the /simplify items recorded in the Task 8 row; optional `*.sql text eol=lf` in `.gitattributes`.

- Demo stories: Demo health issue #353 measured both guided stories 2.2 days from deletion on 2026-12-23 (about 2026-12-25). Rotation runs on the demo host and needs the maintainer’s authorization.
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

## Carry-forward and planning evidence

Sprint 159 Windows/native/hardware acceptance stays separate. Sprint 162 verifies and polishes the deck; rank wider framework improvements at Sprint 161 closeout for follow-up after Sprint 162.

Graph impact succeeded after dependency installation with Git access: three targets, one scoped gotcha, no service or event routes reported. The graph does not index these docs as sources. Step 5b self-audit against round-one baseline 7b755581: three process findings and six notes checked; synchronized the design, plan and handoff, with runner availability to be verified before capture work. No schema, migration, dependency or security-gate changes.
