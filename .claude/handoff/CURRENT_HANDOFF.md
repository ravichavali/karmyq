# Sprint 160 — Deadline fixes and the public story

**State:** PR A merged: [PR #366](https://github.com/ravichavali/karmyq/pull/366), squash `27be8d3` (v11.133.2); see *PR A status*. PR B merged: [PR #367](https://github.com/ravichavali/karmyq/pull/367), squash `06e8451` (v11.133.3); see *PR B status*. Master CI on `06e8451` went red on a new high axios advisory and the demo was not deployed; the fix merged as [PR #369](https://github.com/ravichavali/karmyq/pull/369), squash `9ec8865` (v11.133.4), 2026-12-23, on the maintainer's word "Merge" after Codex round 2 PASS at `7079666`. Master CI green on `9ec8865` and Deploy to Demo succeeded, so the v11.133.3 visitor copy is deployed too; see *Axios fix status*. Dependabot closed its PR #368 itself.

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

- Dec 26 / Dec 28: resolved; PR A merged 2026-12-22 and the exemption registry is empty.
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
| 7–8 | Done | Gate results and validation are on PR #366's Review packet and Validation sections |
| 9 | Merged `27be8d3` | Codex round 1 PASS at `e2b9f93`; CI green on the PR head and on master; Deploy to Demo succeeded |

Not checked here: the Node version on the maintainer's Mac (and EAS, if used) for native builds; `plist` 6 needs Node 20.19 or 22.12+ for `require(esm)`, and the repository requires Node 24.

## PR B status (public-site review): merged

Merged as [PR #367](https://github.com/ravichavali/karmyq/pull/367), squash `06e8451` (v11.133.3), 2026-12-22, from head `15fb3a1b`. Branch `feature/sprint-160-public-story` from master `27be8d3` plus the PR A post-merge records. The review packet is [the Sprint 160 site review](../../docs/superpowers/research/2026-12-22-sprint-160-site-review.md): 42 visitor-copy changes with before and after, a claims ledger (every product claim on the visitor pages against the code), every published page with a disposition (195 routes plus one shared navigation and metadata row, 196 review rows), and the Sprint 161 demo journey.

Codex round 1 at `675736f`: FAIL, 7 P1 (demo is read-only; ratification is by the other active members; carried trust is a conditional floor; a merger can pass 150; forgetting keeps the match and karma; provider star reviews; route count). All fixed in the round 1 fix commit with a sweep of every visitor page and the join form; round 2 is a full review (Step 5c rounds 1–2).

Codex round 2 at `b3230c2`: FAIL, 8 P1 (demo example, merger keeps active members, nomination eligibility, "no one sees a number", split proposer and carry, provider floor gates discovery not creation, "karma never deleted", pre-commit evidence on the final head). Second failure on the same rule, so per Step 5f rule 3 the line-by-line patching stopped: every claim on the visitor pages went into the site review's *Claims ledger* and was checked against the code in one pass, which also found that admins can assign roles by hand. Rows 29–41 added; `sprint-160-copy-claims` extended. Round 3 at `9e9ba53`: FAIL, 4 P1 (named recent helpers, approval vs. execution, active electorate/eligibility, and karma decay vs. retention). Maintainer requested local fixes and a Claude review. The copy table and claims ledger record the corrections.

| Task | State | Evidence |
|---|---|---|
| 4 | Done | Pages listed from `apps/landing/src/data/docs` and `src/app`. ADR dispositions from the Dec 11 audit; concepts, guides and services scanned for the four overstated claims and run through `scripts/readability-check.js` (long-sentence tightening listed as follow-up) |
| 5 | Done; the maintainer's voice sign-off "Copy approved" on 2026-12-22 at `15fb3a1b` | Copy edits in `apps/landing/src/lib/landingContent.ts` (and the how-it-works meta description in `landingRoutes.ts`, with its pinned copy in `sprint-95-routes`). Founder's note, research attributions, entry paths and pinned star lines unchanged |
| 6–8 | Done at `15fb3a1b` | On PR #367: landing Jest 326, `tsc` and `next build` passed; pre-commit check exit 0; every CI run green; Claude Duet's review of `15fb3a1b` found no copy P1. The PR's Review packet and Validation ledger were refreshed for `15fb3a1b` before the merge |

Claude Duet follow-up at `da1b1b4`: FAIL, 2 P1. Corrected the first-exchange story disclosure in both visitor passages and Claims ledger C7, and restored the full master Before paragraphs in copy rows 11–12. Verified rows 11, 12 and 42 against master and the revised source.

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

## Axios fix status (v11.133.4): merged

- **Change:** `axios` `^1.20.0` to `^1.23.0` in `package.json`, `apps/frontend`, `apps/mobile`, `services/request-service`, `services/simulation-service` and `tests`; the lock resolves 1.23.0 (MIT, integrity `sha512-S/cGPf+…`). 1.23.0 drops its `proxy-from-env` dependency and keeps `https-proxy-agent` 5.0.1 (already in the lock); `follow-redirects` 1.16.2 already satisfies the new `^1.16.2`. No other lock entry changes.
- **Why:** GHSA-6746-99mh-37fc (high, axios >=1.7.6 <1.21.0) was published after PR #367's CI ran and turned master red at `06e8451`; the demo was not deployed, so v11.133.3's copy did not deploy until this fix merged. It blocked the ADR-059 gate in the Security Audit job and in `sprint-75-security-gate` / `sprint-123-audit-exemption-gate`. Not caused by PR B (copy only). No exemption added; the gate passes with 0 high/critical.
- **Route:** Dependabot opened PR #368 (axios 1.20.0 to 1.23.0), but its lock drops npm's `libc` fields. On 2026-12-23 the maintainer chose "My fix PR": this branch, from `06e8451`, with the lock regenerated by npm 11.21.3 so the `libc` fields stay.
- **Not changed:** `tests/performance/package.json` (`^1.18.1`) is outside the workspaces and has no lockfile, so a fresh install there already gets 1.23.0. No ADR amendment: ADR-059's gate worked as designed and a patched direct bump needs no exemption.
- **Reviews:** Claude Duet self-review at `0a4aadb` FAIL 1 P1 (stale CI row, fixed in the PR description); Codex round 1 at `0a4aadb` FAIL 2 P1 (no `/simplify` record; *PR B status* showed PR #367's finished work as pending), fixed at `eb3ba1f` and `7079666`; Codex round 2 at `7079666` PASS, 0 P1.
- **Merged:** squash `9ec8865`, 2026-12-23. Master CI/CD (every job, all seven Docker builds), Tests and Deploy to Demo succeeded on `9ec8865`. Dependabot closed PR #368 on 2026-12-23.
- **Follow-ups from `/simplify` (not done):** `tests/regression/sprint-75-security-gate.test.ts` pins the root axios floor at 1.16.0 (below this fix, root manifest only); CI runs the audit gate only on push and pull request, so a scheduled master audit that opens an issue would catch the next advisory before a merge; an ADR-059 log entry for this bump is the maintainer's call.
