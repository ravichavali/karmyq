# Sprint 163 — Community rules that hold

**Date:** 2026-12-30
**Outcome:** planning draft pushed; Step 5c review next. The normal pre-push hook was blocked by live dependency advisories; Ravi authorized one docs-only push with `SKIP_PREPUSH=1`.
**Branch:** `docs/sprint-163-community-rules`, from `origin/docs/sprint-162-post-merge` at `5ce3810088bb443d53680227c8be57176df6a1e5`. Fetched master `7bfc0ca8af19ca7258f0d6a01b1d87ce0b539440`, v11.133.5. The previous handoff is archived at [Sprint 162 merge record](archive/2026-12-30-sprint-162-community-reliability-merge-record.md).
**Goal:** A founder's join choice works, members alone read full settings, and split/fusion votes stop at their stated time.

## Quick Start

1. Review this pushed planning branch at its exact head SHA. Read [A spec](../../docs/superpowers/specs/2026-12-30-sprint-163-a-who-can-read-and-join-design.md), [B spec](../../docs/superpowers/specs/2026-12-30-sprint-163-b-only-real-controls-design.md), [C spec](../../docs/superpowers/specs/2026-12-30-sprint-163-c-votes-that-end-design.md) and their matching files under `docs/superpowers/plans/`.
2. **Next: Claude performs Step 5c planning review, round 1, read-only.** No build starts until that review passes. The maintainer's D1–D7 decisions in the specs are settled.
3. After planning PASS, cut A and C independently from this exact planning head (not stale local master). The queued A and C lane files are already tracked in this branch. Before either builder starts, make `CURRENT_HANDOFF.md` a router with A and C rows pointing to their own lane files, as [the framework](README.md#parallel-lanes-two-checkouts-on-two-machines) requires. Keep the same router on both branches; each builder edits only its own lane file. B starts only after A merges.
4. Each builder opens its PR plan and invokes `superpowers:subagent-driven-development` (or `superpowers:executing-plans`). There is no `/execute-plan`. Checkpoint after at most three tasks and before a long suite or review; commit the lane's task state and evidence.
5. Use GitHub Step 5d reviews for A, B and C; PR A's round 1 also gets the local paste review at the same SHA. No review approves or merges. Every merge waits for Ravi's explicit word, deploy and health before the next.

## Ownership and scope

| PR | Base and owner | Goal | Shared resource |
| --- | --- | --- | --- |
| A, who can read and join | Claude builds on `docs/sprint-163-a-who-can-read-and-join` from reviewed planning head; Codex reviews | D1, D2, D4, split-proposal sibling; one migration (including B's template/question rows) | `fusionService.ts` also needed by C |
| C, vote ends on date | Claude builds on `docs/sprint-163-c-votes-that-end` from same head; Codex reviews in parallel | D6, BUG-151, BUG-154 and stop hop-limit nudges | `fusionService.ts` also needed by A |
| B, only real controls | Claude starts after A merges, on `docs/sprint-163-b-only-real-controls`; Codex reviews | D3, D5, visibility wording, guides, concept and ADRs | Same creation/Settings screens as A; no migration |

A and C intentionally share `services/community-service/src/services/fusionService.ts`, `services/community-service/CONTEXT.md`, `services/registry.json`, `docs/BUGS.md` and the root version fields in `package.json`/`package-lock.json`; A edits inheritance and C threads the proposal lock through execution. C does not edit `routes/communities.ts` or `fissionService.ts`. The second merger takes live master with a merge commit, resolves that overlap, reruns tests and CI and derives its version from live master. If master does not move otherwise, first is v11.133.6, second v11.133.7, B v11.133.8. The maintainer controls the merge slot and live version; no reservation exists here. A's migration lands before B and C has no migration.

## Settled design and critical notes

**A:** The community row owns admission. Mirror config values within the same transaction; never authorize from a JWT claim or a config mirror. Preserve existing admission and capacity exactly during migration, including missing configs and legacy out-of-range caps. Do not clamp. Lock the community row from check to commit on every admitting path, then run the database-owned count capacity check. Public/hybrid discovery stays public; full configuration and active split proposal need the caller's live role. Copy changes no join rule or cap. A suppresses the six withdrawn controls on its interim screens so the first merge stays truthful; B removes their dormant code and stale docs. Opening a community leaves pending requests pending; lowering a cap removes nobody. Recheck account, community and panel before applying async results; reload config after membership changes in the current visit.

**B:** PR A owns admission and the only migration. Do not remove stored columns or history. Keep `min_interactions_for_trust`. A setting offered on a screen must name a live service reader and fail the gate if that link breaks. Visibility means configuration discovery and copying; the public site says “no public star ratings.”

**C:** Compare the deadline with DB time inside the proposal lock; a late vote writes nothing. Expiry rejects only a still-voting proposal; approval is immediate and final. Every fusion step uses `inFusionPhase`; both tallies and approval are in one transaction. A nudge rereads under its config-row lock; stop new hop-limit nudges while retaining history. Fusion errors retain Retry and controls; async completions stay scoped.

## Evidence and blockers

- `git fetch origin` completed; live heads match the requested SHAs. `npm run kg -- impact` ran on the selected service, UI and migration paths (5 targets; graph reports 49 nodes and known graph gaps). `node scripts/gotcha-check.js --for ...` found the row-lock, migration-applier, page-scope and config-row gotchas.
- A pre-existing modified `apps/landing/src/data/docs/architecture.json` and `build.json` came with the checkout. Leave them untouched and unstaged. No product code is changed by planning.
- The pre-push hook ran unit/regression and builds; the two audit-dependent root regression suites failed when audit evidence was unavailable. A direct `node scripts/audit-exemptions.js` retry then reached the audit endpoint and reported four blocking high advisories in unchanged dependencies: `engine.io-client`/`ws`, `js-yaml`, `socket.io-adapter`/`ws`, and `ws`. Ravi authorized a one-time docs-only `SKIP_PREPUSH=1` push, and `origin/docs/sprint-163-community-rules` reached `1db8ffb4`. No dependency change is in this sprint. The focused doc-context gate passed 41/41 and landing link gate passed 32/32; full pre-push result is red. Claude's Step 5c review must not call the audit gate green.
- Step 5b self-audit with one fresh reviewer pass: eleven planning findings verified against source and addressed in spec/plan/handoff before first review push; the three spec planning-review tables record the class sweep. Planning review: pending. Any finding gets Step 5e rule/sweep/check/gotcha record in the specs before the next round.
- No implementation, merge, deployment, demo data operation or dependency update is authorized in this planning chat.

## Carry-forward outside this sprint

Sprint 164 owns the graph redesign from `docs/IDEAS.md`'s three 2026-12-03 UX entries and `docs/design/sprint-161/graph-review.md` finding 6 (Split draws only the viewer's ties), in the maintainer's agreed order. Also out of scope: request moderation, karma lockout, outside responses, request visibility, BUG-137/116, Dependabot #375/minimatch, Sprint 158 radio work and demo rotation. BUG-155 records missing pre-vote split withdrawal without building it. The archived Sprint 162 record retains earlier waiting items and deployment evidence.
