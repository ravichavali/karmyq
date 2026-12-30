# Sprint 162: Community reliability — implementation plan

**Execution skill:** superpowers:executing-plans or superpowers:subagent-driven-development. Use the session model for delegated work.

**Goal:** Make community administration and Split reliable; verify the demo and integrate selected captures.

**Architecture:** URL-owned section, scoped client data, existing config API and isolated screenshots. No dependency or schema changes.

**Tech stack:** Next.js frontend and landing, Express/PostgreSQL community service, Jest and Playwright.

## File map

See the exact Files lines below; new test paths are proposed.

One PR. Claude executes in a fresh session after Duet planning PASS; Codex reviews the exact pushed implementation head.

## Critical implementation notes

Preserve access checks and graph disclosure. Config copy requires an active target founder and either a public source or active source membership. No migration, dependency, retention-policy, or production data changes. Use fictional captures only; no merge or deploy.

The URL owns the current section; scope async reads and writes to the current account/community/proposal and discard stale completions. A target with no config row gets 404, not a false success and not a new row.

## State and Concurrency

The URL owns tab and section. Main tab and subsection clicks push history entries; legacy canonicalization replaces the current entry. Drop section outside Stewardship. Canonical form: ?tab=stewardship&section=split (or another supported section). Preserve other query values, forward section through the legacy admin redirect, resolve all section-bearing aliases, and make Propose Split open Split. Resolve permissions after membership loads; do not render protected sections during that wait. Refetch and remount must not reset the current section.

Scope all community-scoped state in useCommunityData to community plus account: community, config, settings, norms, stats, trust, network metrics, requests, collectives, errors and loading flags. Never render prior-scope data, even before effects run or if the new fetch fails. Guard every fetch and key tab-fetch effects on community and account scope so the new community loads even if tab and role are unchanged. Scope Split detail and graph to community, account and proposal. Capture scope and request generation at dispatch and recheck before committing successful or failed results, including loading flags and post-save refreshes. Reject configuration, provider and settings saves when loaded values do not belong to the active scope. A stale result must not overwrite newer state. Refresh graph assignments after a successful table move; refresh Settings data after saving before reopening it.

Browser evidence: Codex dispatches the existing capture mode on the exact pushed implementation head using the GitHub-hosted ubuntu-24.04 capture job, verifies/downloads fictional artifacts, and commits the matching manifest and selected images under docs/design/sprint-162/captures/ on the implementation branch. Claude owns any suite fixes and requests a Codex rerun after capture-affecting changes. Codex uses a locally served static landing build and browser at about 1700, 1440 and 390 px for layout, images and BUG-134; neither check uses production or the demo host.

## Tasks

1. **Deep links:** Fix community page tab normalization. Test old Settings/Split URLs, canonical reload, back/forward, invalid values, community switches and existing access fallbacks. Red: legacy link falls back to Decisions after rewrite.
   **Files:** apps/frontend/src/pages/communities/[id].tsx, apps/frontend/src/components/community/tabs/StewardshipTab.tsx, apps/frontend/src/hooks/useCommunityData.ts, apps/frontend/tests/regression/sprint-162-community-navigation.test.tsx; sweep apps/frontend/src/lib/communityTabs.ts and the legacy admin redirect. Red: Settings → Split → vote/refetch jumps back, or delayed A data renders/saves under B. Test an administrator of A and B switching while on Stewardship: no A stats, trust, network figures, requests or collectives appear under B, even when a fetch fails; B fetches still run. Test all aliases and role-loading order.
2. **Split graph:** Fix both organizer and vote projections in FissionTab. Tests exercise tied and isolated members, person nodes carrying user_id without id, edges and assignment colors/actions. Red: a tied assigned member appears twice. Keep existing graph scope.
   **Files:** apps/frontend/src/components/community/tabs/FissionTab.tsx, apps/frontend/src/components/graphs/normalizeGraphData.ts, apps/frontend/tests/regression/sprint-162-split-identity.test.tsx; sweep apps/frontend/src/components/FissionAssignmentView.tsx. Test actual nodes with user_id but no id, and refresh after table moves. Carry viewer-only ties/legend as graph finding 6, not a full-graph promise.
3. **BUG-135:** Remove unsupported match/session controls from ProfileTab and their form-only state/default/payload wiring in useCommunityData and lib/api. Red: hidden/unsupported fields are shown or submitted; positive: supported settings still persist across reload.
   **Files:** apps/frontend/src/components/community/tabs/ProfileTab.tsx, apps/frontend/src/components/community/tabs/StewardshipTab.tsx, apps/frontend/src/hooks/useCommunityData.ts, apps/frontend/src/lib/api.ts, apps/frontend/tests/regression/sprint-155-decay-settings.test.tsx, docs/adr/ADR-009-ephemeral-data.md. Connect Settings refresh callbacks; test save, leave, reopen and reload.
4. **BUG-136:** Repair copy-from visibility SQL in community-service config route. Root DB integration: active founder copies public source; active source members can copy nonpublic source; nonmember source and unauthorized/inactive target founder are denied without writes. Verify existing request-type exclusion option. Red: SQL missing-column error or forbidden copy succeeds.
   **Files:** services/community-service/src/routes/config.ts, apps/frontend/src/pages/communities/configs/public.tsx, tests/integration/sprint-162-config-copy.integration.test.ts. Test rowless target 404/no insertion, hybrid outsider denial, and replacement of visibility/join approval. Explain hybrid eligibility without broadening disclosure.
5. **Deck and landing:** Reuse Sprint 161 disposable capture workflow, retake affected views, check the deck captions, and add selected verified screenshots to existing public story/how-it-works surfaces. Verify provenance, alt text, responsive loading/layout and no real member data. Fix BUG-134 only if reproducible. Red: bad asset/caption or incorrect section in a capture.
   **Files:** tests/e2e/tests/13-sprint-161-capture.spec.ts, tests/regression/sprint-161-capture-guard.test.ts, .github/workflows/e2e-tests.yml, docs/design/sprint-161/deck.md, apps/landing/src/app/how-it-works/page.tsx. Sweep tests/e2e/capture/plan.ts, tests/e2e/capture/shoot.ts and tests/e2e/capture/write-manifest.ts; do not overwrite Sprint 161 evidence. Include apps/landing/src/lib/landingContent.ts, apps/landing/src/components/Header.tsx, apps/landing/public/, proposed apps/landing/tests/regression/sprint-162-story-assets.test.ts, and docs/superpowers/research/2026-12-22-sprint-160-site-review.md. j11 opens legacy settings and g09/g09b legacy fission with no click; assert each expected member node once in the rendered graph. Keep Sprint 161 evidence intact; use a Sprint 162 capture folder. Before merge present image choices, placement, crops (including email removal if j09 is chosen), alt text and captions for Ravi, and update Sprint 160 claims ledger. Record capture font limitations.
6. **Docs and release:** Update community admin and fission guide sources, relevant onboarding/concepts, BUGS entries and affected context/registry; regenerate landing docs. Recheck live master for one patch bump and keep the lock version in sync.
   **Files:** docs/guides/admin-community-guide.md, docs/guides/community-fission.md, docs/BUGS.md, services/community-service/CONTEXT.md, services/registry.json, package.json, package-lock.json; sweep onboarding and regenerate from sources.
7. **Verification:** Checkpoint at most every three tasks and before long verification. Run targeted regressions, npm test -- --force, pre-commit-check, feedback check and repo SDLC review gates. Run tsc --noEmit against apps/frontend, services/community-service, tests and tests/e2e projects; collect local evidence for Task 8. Follow Steps 5d–5f.
   **Files:** branch diff and PR Validation ledger. Run process-reviewer and record result; run /simplify and record findings/dispositions; run /code-review and record findings/dispositions; run /security-review and record findings/dispositions. Explicitly list any unavailable checks, not passed.

8. **Open the single implementation PR.** Files: .github/pull_request_template.md and the Review packet in the PR description. Use the template with scope, exact SHA, Validation ledger and Codex review instructions. After opening, inspect exact-head CI against the required roster and update the ledger and Review packet. This is Claude's implementation step after planning PASS, not part of publishing planning rounds. No merge or deploy. Carry the final Sprint 161 record, but defer its open work.
