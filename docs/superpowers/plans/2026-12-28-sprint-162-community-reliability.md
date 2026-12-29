# Sprint 162: Community reliability — implementation plan

One PR. Claude executes in a fresh session after Duet planning PASS; Codex reviews the exact pushed implementation head.

## Critical implementation notes

Preserve access checks and graph disclosure. Config copy requires an active target founder and either a public source or active source membership. No migration, dependency, retention-policy, or production data changes. Use fictional captures only; no merge or deploy.

1. **Deep links:** Fix community page tab normalization. Test old Settings/Split URLs, canonical reload, back/forward, invalid values, community switches and existing access fallbacks. Red: legacy link falls back to Decisions after rewrite.
2. **Split graph:** Fix both organizer and vote projections in FissionTab. Tests exercise tied and isolated members, graph IDs that differ from user IDs, edges and assignment colors/actions. Red: a tied assigned member appears twice. Keep existing graph scope.
3. **BUG-135:** Remove unsupported match/session controls from ProfileTab and their form-only state/default/payload wiring in useCommunityData and lib/api. Red: hidden/unsupported fields are shown or submitted; positive: supported settings still persist across reload.
4. **BUG-136:** Repair copy-from visibility SQL in community-service config route. Root DB integration: active founder copies public source; active source members can copy nonpublic source; nonmember source and unauthorized/inactive target founder are denied without writes. Verify existing request-type exclusion option. Red: SQL missing-column error or forbidden copy succeeds.
5. **Deck and landing:** Reuse Sprint 161 disposable capture workflow, retake affected views, check the deck captions, and add selected verified screenshots to existing public story/how-it-works surfaces. Verify provenance, alt text, responsive loading/layout and no real member data. Fix BUG-134 only if reproducible. Red: bad asset/caption or incorrect section in a capture.
6. **Docs and release:** Update community admin and fission guide sources, relevant onboarding/concepts, BUGS entries and affected context/registry; regenerate landing docs. Recheck live master for one patch bump and keep the lock version in sync.
7. **Verification:** Checkpoint at most every three tasks and before long verification. Run targeted regressions, npm test -- --force, pre-commit-check, feedback check and repo SDLC review gates. Record exact-head CI, required jobs, and findings in Validation ledger and Review packet. Follow Steps 5d–5f.
