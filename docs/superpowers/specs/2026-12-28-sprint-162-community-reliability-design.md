# Sprint 162: Community reliability — design

Scope approved; Duet review pending. One PR. Cached baseline 7a4aa4ab, v11.133.4; recheck live master before choosing the patch version.

Members should reach the community section they linked to and see one node per person in Split. Founders should be able to copy an eligible community configuration. Settings should only show options that save. Verify the Sprint 161 deck and reuse selected genuine screens on the public site.

No new schema or API. Fix the existing copy-from route: services/community-service/src/routes/config.ts:384 selects a missing community column; use the config visibility field (see the public listing at line 543) without treating hybrid as public for copying. Preserve payload, write behavior, and response. Remove the unsupported match/session retention controls, rather than adding new retention semantics.

The normalization at apps/frontend/src/pages/communities/[id].tsx:63 replaces the legacy tab and then loses its subsection; the canonical URL must carry a validated subsection through reload and browser navigation. The two projections at apps/frontend/src/components/community/tabs/FissionTab.tsx:197 and :279 compare graph IDs to assignment user IDs. Normalize nodes, edges and assignment lookup together against the real payload contract. Reset section/graph state across community or proposal changes; late results must not be shown under another community.

Update community admin and fission guide sources and affected onboarding/concepts. No founder succession, custom request support, or redesign.

## Critical implementation notes

Preserve access checks and graph disclosure. Config copy requires an active target founder and either a public source or active source membership. No migration, dependency, retention-policy, or production data changes. Use fictional captures only; no merge or deploy.

## Planning review

Round 1 pending (Duet).
