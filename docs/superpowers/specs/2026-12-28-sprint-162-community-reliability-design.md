# Sprint 162: Community reliability — design

Scope approved; planning review passed (3 rounds, PASS at 8c5cfa8c, 6 build notes). One PR. Feature branch: feature/sprint-162-community-reliability. Version: v11.133.4 → proposed v11.133.5; recheck live master.

Members should reach the community section they linked to and see one node per person in Split. Founders should be able to copy an eligible community configuration. Settings should only show options that save. Verify the Sprint 161 deck and reuse selected genuine screens on the public site.

## Data Model and API Endpoints

No new schema or endpoint. Fix the existing copy-from route: services/community-service/src/routes/config.ts:384 selects a missing community column; use the config visibility field (see the public listing at line 543) without treating hybrid as public for copying. Preserve payload and successful response; return 404 on a zero-row target UPDATE rather than creating a config row. Remove the unsupported match/session retention controls, rather than adding new retention semantics.

## Frontend Changes

The normalization at apps/frontend/src/pages/communities/[id].tsx:63 replaces the legacy tab and then loses its subsection; the canonical URL must carry a validated subsection through reload and browser navigation. The two projections at apps/frontend/src/components/community/tabs/FissionTab.tsx:197 and :279 use node.id although person nodes contain user_id and no id; links already use user IDs. Normalize nodes, edges and assignment lookup together against the real payload contract. Reset section/graph state across community or proposal changes; late results must not be shown under another community.

## User Guide and Doc Updates

Update docs/guides/admin-community-guide.md and docs/guides/community-fission.md, affected onboarding/concepts, ADR-009 retention wording, and service context and bug records. Carry Sprint 161 closeout records; their open items are not implementation scope. No founder succession, custom request support, or redesign.

## State and Concurrency

The URL owns tab and section. Main tab and subsection clicks push history entries; legacy canonicalization replaces the current entry. Drop section outside Stewardship. Canonical form: ?tab=stewardship&section=split (or another supported section). Preserve other query values, forward section through the legacy admin redirect, resolve all section-bearing aliases, and make Propose Split open Split. Resolve permissions after membership loads; do not render protected sections during that wait. Refetch and remount must not reset the current section.

Scope all community-scoped state in useCommunityData to community plus account: community, config, settings, norms, stats, trust, network metrics, requests, collectives, errors and loading flags. Never render prior-scope data, even before effects run or if the new fetch fails. Guard every fetch and key tab-fetch effects on community and account scope so the new community loads even if tab and role are unchanged. Scope Split detail and graph to community, account and proposal. Capture scope and request generation at dispatch and recheck before committing successful or failed results, including loading flags and post-save refreshes. Reject configuration, provider and settings saves when loaded values do not belong to the active scope. A stale result must not overwrite newer state. Refresh graph assignments after a successful table move; refresh Settings data after saving before reopening it.

Browser evidence: Codex dispatches the existing capture mode on the exact pushed implementation head using the GitHub-hosted ubuntu-24.04 capture job, verifies/downloads fictional artifacts, and commits the matching manifest and selected images under docs/design/sprint-162/captures/ on the implementation branch. Claude owns any suite fixes and requests a Codex rerun after capture-affecting changes. Codex uses a locally served static landing build and browser at about 1700, 1440 and 390 px for layout, images and BUG-134; neither check uses production or the demo host.

## Critical implementation notes

Preserve access checks and graph disclosure. Config copy requires an active target founder and either a public source or active source membership. No migration, dependency, retention-policy, or production data changes. Use fictional captures only; no merge or deploy.

The URL owns the current section; scope async reads and writes to the current account/community/proposal and discard stale completions. A target with no config row gets 404, not a false success and not a new row.

## Planning review

| Round | Verdict | Rule and sweep |
| --- | --- | --- |
| 1 | FAIL: 6 P1, 7 P2, 3 P3 | P1-1: tab ownership and state scope across page, StewardshipTab, hook and Split; add refetch and stale-result regressions. P1-2: verify UPDATE row count and pin zero-row behavior. P1-3: exercise actual legacy links and exact node counts; sweep capture manifest and guard. P1-4: name both environments, operator and rerun owner. P1-5: restore task/file map, gate evidence and handoff. P1-6: preserve final Sprint 161 record and carry-forward. |
| 2 | FAIL: 1 P1, 4 P2, 2 P3 | P1: sweep all hook state/fetches and all save paths, with unchanged-role Stewardship switch regression. Notes: tab history, capture and landing file map/provenance, type checks and post-PR CI ordering, dated demo status and audit record. |
| 3 | PASS at 8c5cfa8c: 0 P1, 2 P2, 4 P3 | Six build notes, below; no further planning round. |

Round 1 notes: explain hybrid copy eligibility without adding a membership disclosure; test real user_id payload and reuse normalization; carry finding 6 separately; refresh table assignment and Settings saves; cover all section aliases and redirect; require sign-off on image selections and copy. Pin visibility/join approval replacement. Track unauthenticated config-read policy as a separate triage item, not a claim that this fix makes config private. Sweep ADR-009 and the existing settings fixture.

Round 3 build notes (Duet, 2026-12-29), handled in the implementation PR:

1. (P2) Keep the community tabs unmounted, or key them on community and account, while the scope changes, and read as loading during the switch, not "Community not found".
2. (P2) In Split, reset `myVote` and `childIds` with the detail and graph when the proposal changes.
3. (P3) The capture manifest links every image: commit the full set with it, or a manifest limited to the images kept.
4. (P3) Count people by name or id inside the Split svg; the names also appear in the assignments table.
5. (P3) Task 7 keeps local evidence; the PR ledger exists from Task 8.
6. (P3) Record this result here and in the handoff in the build's first commit.
