# Sprint 163 PR B: Nothing offered that nothing applies — Design Spec

**Date:** 2026-12-30
**Status:** Step 5c round 2 revised; round 3 pending; refresh UI details after A merges
**Base:** A merged to master
**Goal:** Founders and members see only community settings that a service actually applies.

## Decision

Maintainer decisions D3 and D5 are settled. The six ineffective controls are request approval, new-member karma lockout, responses from outside, joining counts as an interaction, karma pool per request, and trust path max hops. A's migration removes them from template and questionnaire suggestions, deactivates no-op `request_curation`, rewrites misleading question/choice text, and A suppresses them on screens and the public-config projection during the interim. B deletes their dormant UI code, configuration summaries and stale public-guide claims and installs the lasting guard. Keep database columns and old history; B has **no migration**. Backend retains legacy fields for old records and compatibility, but screens never offer them as functioning controls. `min_interactions_for_trust` stays because a service applies it. `visibility_mode` labels only whether a configuration appears in Thriving Communities and who may copy it; neither label promises request or activity visibility (current false wording at `CommunityConfigEditor.tsx:293-300`). On karmyq.org, say “no public star ratings” because private exchange feedback does use stars (BUG-150).

## Screens and docs

Remove the six controls from `apps/frontend/src/components/CommunityConfigEditor.tsx`, `apps/frontend/src/pages/communities/configs/public.tsx`, the create preview, Settings read view, `apps/frontend/src/lib/trust-model.ts`, `apps/frontend/src/lib/config-validation.ts`, `apps/frontend/src/lib/answersToConfig.ts` (including its Q6 override comment) and `apps/frontend/src/types/community-config.ts`, rather than merely hiding them in CSS. Verify `apps/frontend/src/pages/communities/config-templates.tsx` shows the template cap but no join-approval label or withdrawn field; verify the cap remains a truthful template suggestion. Keep those canonical values on every B screen; the inter-PR state is safe because A already projects those from canonical data. Update `docs/guides/admin-community-guide.md`, `community-admin-guide.md`, `community-trust-model-guide.md`, docs/concepts/trust-questions.md, ADR-030 and ADR-044 to distinguish applied settings from historical unimplemented fields. Correct the public site's copy in `apps/landing/src/lib/landingContent.ts`, then regenerate its derived pages. Avoid a guide saying “invite only” when approval is the behavior.

## Applied-control gate

Create an allowlist that names each offered control, its API field and the **live service reader** that gives the field effect. The gate enumerates controls from the real editor/create/Settings source or a central typed control registry imported by them, and compares those offerings with the allowlist; it fails if a visible setting has no enumerated service reader, if a named reader/field disappears, or if a control is offered but has no positive runtime assertion. It inspects active trust-question rows, choice labels/descriptions and deltas; every active question has at least one answer that changes an applied field. It sweeps each withdrawn key with `git grep`, naming every remaining surface and its reason. It includes a known-bad fixture with one dead field and a positive known-good applied field, so an empty roster cannot pass. This is a maintenance contract, not a shadow list of all schema columns. `visibility_mode` names only its discovery/copy readers. Name the exact service reader paths from code in the gate and review them after A merges.

## Acceptance and red evidence

UI tests render each location with old stored values and prove none of the six labels or inputs appears, while applied controls and `min_interactions_for_trust` remain. Payload tests prove a founder cannot send a withdrawn control from the UI, while edits of supported controls still work. The gate fails when a dead control is reintroduced. A public-site test proves the qualifier “public” appears without denying private feedback. Guide and ADR format/link gates prove generated pages match their sources. Human visual check before merge: Ravi checks out the B PR branch on his Windows machine, runs the local frontend and opens create, Settings and the community concept page in installed Chrome at desktop and mobile widths; record each result in the PR Validation ledger. jsdom tests cover behavior, not layout. There is no PR preview environment. No new browser or capture machinery.

## PR boundary

PR B starts only after A merges, because it edits the same creation and Settings screens. It is the planned **low-risk one-round GitHub review**: no access, data, migration or concurrency change. If a builder discovers one is needed, use the full Step 5d loop and ask the maintainer before scope expansion. PR B takes the next version from live master at merge time; no dependency or lockfile work.

## Critical implementation notes

1. PR A owns all admission behavior and the single migration. PR B changes only offerings, wording and documentation.
2. Do not remove stored columns or history. Keep `min_interactions_for_trust` because it has a reader.
3. A setting offered on a screen must name a live service reader, with a gate that fails when the reader or control contract breaks.
4. Visibility describes configuration discovery and copying only; the public site says “no public star ratings.”

## Planning review

| Round | Result | Rule, sweep and disposition |
| --- | --- | --- |
| Self-audit | Eleven findings addressed before first push | B's task order now separates quality gates, final verification and PR opening; the cross-PR finding disposition is in C's planning-review row. |
| Round 1 | FAIL, revised for round 2 | See [all 18 individual findings in A's review ledger](2026-12-30-sprint-163-a-who-can-read-and-join-design.md#round-1-claude-at-f6cc16f0-fail-5-p1-8-p2-5-p3), especially P1-3/P1-5 and P2-8. B's source and active-question/choice sweep is in its gate and plan; the actual visual-check environment is Ravi's Windows Chrome on the PR branch. |
| Round 2 | FAIL, revised for round 3 | See [all 14 individual findings in A's review ledger](2026-12-30-sprint-163-a-who-can-read-and-join-design.md#round-2-claude-at-18996192-fail-1-p1-7-p2-6-p3), especially P2-1 and P3-1/P3-5. Ravi checks the B PR branch in local Chrome; tests and B lane creation are named in the plan. |
