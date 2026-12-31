# Sprint 162 — Community reliability

One PR. Codex plans → Duet reviews plan → Claude implements → Codex reviews implementation. Planning review: 3 rounds, PASS at `8c5cfa8c`, 6 build notes (listed in the spec's planning-review section). Implementation started 2026-12-29 on `feature/sprint-162-community-reliability`, cut from `8c5cfa8c`; live master was still the base, `7a4aa4ab`.

## Quick Start

1. **Merged and deployed.** [PR #373](https://github.com/ravichavali/karmyq/pull/373) went to master as squash `7bfc0ca8` on 2026-12-30 (v11.133.5), an admin merge on the maintainer's explicit word. Master's CI is green on that commit, Deploy to Demo succeeded and its health check passed for every service. The Validation ledger and Review packet are in the pull request's description. [Design](../../../docs/superpowers/specs/2026-12-28-sprint-162-community-reliability-design.md), [plan](../../../docs/superpowers/plans/2026-12-28-sprint-162-community-reliability.md).
2. Codex's rounds 1, 2 and 3 failed with 11, 10 and 3 P1 and the narrow check with 2; all were real and are fixed (below). Codex has not looked at the last two fixes, both in the public site's browser test, by the maintainer's choice.
3. **Maintainer, to decide:** BUG-149 (who may read a configuration), BUG-150 (the site's "no star ratings" sentence), BUG-152 (community rules that nothing applies) and BUG-153 (a vote's closing date that nothing applies).
4. **Follow-ups:** BUG-151 (Fusion hides its buttons after a failed step), BUG-154 (the trust evolution cycle can write over a save), graph-review finding 6 (Split draws the viewer's own ties), Sprint 161's manifest wording for a missing view. Moderate advisories, not from this sprint: `ua-parser-js` (Dependabot PR #374 is open), `minimatch` (Dependabot could not update it) and `cron-parser` (no patched path yet). The branch `feature/sprint-162-community-reliability` is not deleted.
5. No merge or deploy without the maintainer's word. A merge to master deploys the demo by itself, so this record rides with the next sprint's branch.

## What was built

| Item | Result |
| --- | --- |
| Old Settings and Split links | The URL owns tab and section; old links are rewritten in place and keep their section (`communityTabs.ts`, `pages/communities/[id].tsx`). |
| Page data | Everything `useCommunityData` loads belongs to one visit (one stay on one community as one account); late answers and saves from another visit, an earlier one to the same community included, are dropped. Writes of one kind run one at a time (`lib/exclusiveWrites.ts`). |
| Split graph | Each person once, joined on `user_id` (`buildSplitGraph`); state belongs to one proposal; a failed step can be retried. The server refuses a move once the vote has opened and a vote once the split is approved (422). |
| BUG-135 | Match and session expiry fields removed. |
| BUG-136 | Copy reads visibility from the source's configuration row; same people as before; a target with no row gets 404. |
| BUG-134 | Reproduced by measurement (1166 px needed, 1056 px given at any width); fixed, menu below 1280 px. |
| Pictures | Three verified captures on How it works. |
| Capture suite | Opens the old links with no click; requires exactly the ten assigned members, each drawn once, counted from the dots. |

Build notes from planning round 3: 1 and 2 done and tested; 3 the first full set, run 52587829514 at `c9aa2c4e`, was committed by Codex as `5b17912e` after the pull request opened, and round 1's fixes need a new one; 4 the suite counts inside the graph; 5 local evidence went into the ledger when the pull request opened; 6 done in the first commit.

Self-review found and fixed before the first round: a finished split offered a new one after the reload; saving one Settings form dropped the other's unsaved edits; a failed reload after a move hid the whole split; the dashed ring kept its old color; a vote or split error hid its buttons; a failed move on the graph said nothing; a failed graph loaded forever; a second join freed the first one's button. Left for later: BUG-151 (Fusion has the same hidden-buttons fault).

Review round 1 (Codex, at `c9aa2c4e`): FAIL, 11 P1 and 2 notes. All confirmed and fixed:

| # | Finding | Fix |
| --- | --- | --- |
| 1 | A → B → A made an old request current again | A new visit object per stay, required for stored data, callbacks and completions |
| 2 | An older membership token could overwrite a newer one | `changeMembership` sends them one at a time and keeps none in another sign-in; also used by the index and create pages; a session refresh no longer puts an older list back |
| 3 | Two Settings saves could undo each other | One lock through the reload; only changed fields are sent |
| 4 | Some Settings controls had no loaded value | Trust evolution and provider settings have no control until their value is read |
| 5 | Split accepted late completions | Newest graph read wins; a closed panel asks for no refresh, and the page reads the community again itself |
| 6 | Moves and opening the vote could cross | One lock for every step on the split; the assignment write checks the phase under a row lock |
| 7 | The capture could miss a duplicate | It counts every visible dot in the one drawn graph against the fixture's ten members |
| 8, 9 | Header and picture checks could pass on a broken page | CI's landing job opens the built site in a browser (`tests/regression/sprint-162-landing-rendered.test.ts`) |
| 10 | Copy instructions promised access changes | They name what is replaced and say that finding, joining and size stay; BUG-152 logged for the rules nothing applies |
| 11 | This file and the ledger were behind the pull request | Reconciled; the ledger carries the checks at each head |

Both notes are fixed too: a graph's legend now takes its own room, and the trailing space is gone. Found by the sweep: a panel opened while an earlier one's write was on its way kept the old values. The first push of these fixes (`f2cb3671`) opened a CodeQL alert by editing the session refresh request; the next one puts that line back ([gotcha](../../../docs/gotchas/editing-a-frontend-api-call-re-raises-a-code-scanning-alert.md)).

Review round 2 (Codex, at `ca090137`): FAIL, 10 P1. All confirmed and fixed. Three rules had now failed twice, so the fixes follow a [design review](../../../docs/design/sprint-162/design-review.md) (Step 5f rule 3) that moves each check into the shared code:

| # | Finding | Fix |
| --- | --- | --- |
| 1 | The token guard needed `grep` and missed double quotes | It reads the sources in Node, on any platform, and is tested on examples |
| 2 | A join or a new community went on in another sign-in | `changeMembership` answers `current: false` then, and all three pages stop |
| 3 | A closed Settings section still reloaded and reported | `useExclusiveWrite` calls what follows a write only if panel and visit are still there |
| 4 | Controls stayed usable after a failed reread | Drafts are kept, every control is disabled, Try again is offered; trust evolution uses `useLatestRead` |
| 5 | A configuration save put back what others had saved meanwhile | The row is locked from the read to the write |
| 6 | Split unlocked before its new detail arrived | Every step waits for a read sent after the last one ended |
| 7 | A late vote changed a decided tally | Phase, vote, count and approval in one transaction (`inPhase`) |
| 8 | A failed crossing test left its transaction open | `tests/integration/crossingWrite.ts` rolls back and waits for the request |
| 9 | The capture ignored graphs under 200 px | A graph is what holds a person, whatever its size; hidden ones don't count |
| 10 | The site's browser test passed with invisible content | Links, pictures and captions must be visible, solid and on top |

Found by the sweep and fixed: a new split could be seen without its members; a page whose reread failed still offered Join; on the communities list a second join freed the first one's button. Logged: BUG-153 (merge votes can still cross; no vote's closing date is applied).

Review round 3 (Codex, at `a118b675`): FAIL, 3 P1. All confirmed. Two belong to rule 3 of the design review, which now replaces the list of styles by a look at the picture itself:

| # | Finding | Fix |
| --- | --- | --- |
| 1 | Join and Leave still reported success in a sign-in that began during the reload | The page asks about the sign-in again after the wait (`isCurrent` from `changeMembership`) |
| 2 | The site's browser test missed covers that let clicks through, and text in no color | `painted` (`tests/e2e/capture/painted.ts`) compares the page's picture with and without each word and picture |
| 3 | The capture counted dots that paint nothing | The same check, for the people in the picture about to be saved |

Found while checking: the menu test measured links that were still fading in, so it failed now and then (2 of 12 runs under load). It waits for the panel to be solid.

Narrow check (Codex, at `3750f67c`): Join and Leave and the capture passed; 2 P1 in the site's browser test, both confirmed and fixed. A picture hidden by a filter was brought back by the check's own filter: it is now compared with its file (`showsPicture`). And the figures were looked at in a window as tall as the page: they are now looked at through a visitor's window. No member sees either; they were ways for a later style change to pass unseen.

New traps recorded: [page state outlives the community it was loaded for](../../../docs/gotchas/page-state-outlives-the-community-it-was-loaded-for.md), [a check outside the row lock lets writes cross](../../../docs/gotchas/a-check-outside-the-row-lock-lets-writes-cross.md), [a list of ways to hide something is never complete](../../../docs/gotchas/a-list-of-ways-to-hide-something-is-never-complete.md).

## Critical implementation notes

Preserve access checks and graph disclosure. Config copy requires an active target founder and either a public source or active source membership. No migration, dependency, retention-policy, or production data changes. Use fictional captures only; no merge or deploy.

The URL owns the current section; scope async reads and writes to the current account/community/proposal and discard stale completions. A target with no config row gets 404, not a false success and not a new row.

## State and Concurrency

The URL owns tab and section. Main tab and subsection clicks push history entries; legacy canonicalization replaces the current entry. Drop section outside Stewardship. Canonical form: ?tab=stewardship&section=split (or another supported section). Preserve other query values, forward section through the legacy admin redirect, resolve all section-bearing aliases, and make Propose Split open Split. Resolve permissions after membership loads; do not render protected sections during that wait. Refetch and remount must not reset the current section.

Scope all community-scoped state in useCommunityData to community plus account: community, config, settings, norms, stats, trust, network metrics, requests, collectives, errors and loading flags. Never render prior-scope data, even before effects run or if the new fetch fails. Guard every fetch and key tab-fetch effects on community and account scope so the new community loads even if tab and role are unchanged. Scope Split detail and graph to community, account and proposal. Capture scope and request generation at dispatch and recheck before committing successful or failed results, including loading flags and post-save refreshes. Reject configuration, provider and settings saves when loaded values do not belong to the active scope. A stale result must not overwrite newer state. Refresh graph assignments after a successful table move; refresh Settings data after saving before reopening it.

Browser evidence: Codex dispatches the existing capture mode on the exact pushed implementation head using the GitHub-hosted ubuntu-24.04 capture job, verifies/downloads fictional artifacts, and commits the matching manifest and selected images under docs/design/sprint-162/captures/ on the implementation branch. Claude owns any suite fixes and requests a Codex rerun after capture-affecting changes. Codex uses a locally served static landing build and browser at about 1700, 1440 and 390 px for layout, images and BUG-134; neither check uses production or the demo host.

## Evidence and carry-forward

Graph impact ran on 2026-12-29, first on the planned paths and again on the finished branch; the ADRs it reaches (006, 030, 050, 065, 068, 075, 081, 083, 085, 097) still hold, and ADR-009 is amended. [Final Sprint 161 record from bf0df145 (carried to master by this PR)](2026-12-28-sprint-161-planning-baseline.md) preserves pending items; cached master includes #370 and #371, Sprint 161 CI/deploy details are in its final record, not independently re-run here.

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
- The four Sprint 156 self-check notes remain in the [Sprint 156 merge record](2026-12-17-sprint-156-verification-reliability-merge-record.md). Sprint 157's `apps/mobile/utils/storage.ts` write-error swallowing (also used by sign-in storage) remains a follow-up unless the implementation changes it with separate evidence.
- `apps/mobile` release exclusion depends on `index.js` and `apps/mobile/tests/regression/emergency-drill-release.test.ts`. Mobile Jest discovers `tests/tdd/` in routine runs; shared Jest selects only source `__tests__` files; `.npmrc` disables lifecycle promotion. Community-service routine Jest cannot reach a DB; root CI integration selects only `tests/integration/*.integration.test.ts`. The gateway must join the pinned CI type-check, Jest/ts-jest and license/manifest-count rosters. The service DB role bypasses RLS, so emergency queries need explicit community predicates. Emergency people-bearing GETs must enter the person-field allowlist/inventory gate.
- The original handoff's waiting items and Sprint 157 merge record remain the historical source for deployment and hardware facts; no demo operation, alert closure or native acceptance was checked in this planning turn.

## Axios follow-ups

- **Follow-ups from `/simplify` (not done):** `tests/regression/sprint-75-security-gate.test.ts` pins the root axios floor at 1.16.0 (below this fix, root manifest only); CI runs the audit gate only on push and pull request, so a scheduled master audit that opens an issue would catch the next advisory before a merge; an ADR-059 log entry for this bump is the maintainer's call.
