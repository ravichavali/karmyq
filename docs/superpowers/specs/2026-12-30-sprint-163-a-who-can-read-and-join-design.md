# Sprint 163 PR A: Who can read and who can join — Design Spec

**Date:** 2026-12-30
**Status:** Ready for Step 5c planning review
**Base:** `origin/docs/sprint-162-post-merge` at `5ce38100`; master `7bfc0ca8`, v11.133.5
**Branch:** `docs/sprint-163-community-rules` → implementation branch A
**Goal:** A founder's join approval and member cap choices govern every admission, while only current members read the full configuration.

## Decisions and ownership

Maintainer decisions D1, D2 and D4 are settled. `communities.communities.access_type` (`public` = immediate active join, `private` = pending approval) and `max_members` are the **single authority** for joining and size. `community_configs.join_approval_required` and `member_cap` remain stored compatibility mirrors, never inputs to admission or a screen response. The server projects their API values from the community row. Synchronize the mirrors in every create and founder save transaction for old clients and rollback compatibility; copying a config never writes these four values. No background trust or template operation may write them. This deliberately preserves the already enforced rule on every existing community. The config route currently exposes its row unsigned (`routes/config.ts:25`), while join reads the community row (`routes/members.ts:125-151`), and the page displays the mirror (`ProfileTab.tsx:483,491`).

`GET /communities/:id/config` requires authentication and a live active role, including member, admin or founder while active. A signed-out caller gets 401; a signed-in non-member, pending, left or founder who left gets 403, following the member-only split and fusion detail reads (`routes/splits.ts:67-68`, `routes/fusions.ts:121`). A missing config row also gets 404. The public/hybrid Thriving Communities listing remains public and uses its existing curated projection, never this full endpoint. Sweep every unsigned/non-member community detail read: remove `active_split_proposal` from the public response (currently `routes/communities.ts:493-498`); show it only after a live active-role check, and check siblings against the ADR-111 disclosure inventory. A non-member's page treats the config 403 as expected non-member denial (and 404 as missing-row absence), logs no error and shows no settings. A successful `changeMembership` triggers `useCommunityData` config reload in the same visit without page refresh.

## Migration and compatibility

One PR A migration, also supplying PR B's template/questionnaire cleanup. For **every existing config row**, set `community_configs.join_approval_required = (access_type = 'private')` and `member_cap = max_members`. A community with **no config row keeps no row**: its join/cap still come from the community row, and its detailed config/copy target still gets 404. The page shows those two canonical facts from the community response without inventing a full config. Preserve every other existing config value. Exact source is the community row even when the two copies disagree; no access, membership or cap changes. Values 1–9 and above 150 (also zero, negative or NULL if legacy data contains them) are mirrored exactly; remove the old config `member_cap BETWEEN 10 AND 150` constraint rather than clamp or skip them. An unchanged legacy value is accepted on another settings save; a **changed** founder cap must be an integer 1–150. The UI displays out-of-range legacy values accurately and asks for a supported value only on an edit. Existing current size may already exceed the cap; migration removes nobody. Make the migration idempotent and safe under deploy's outer transaction and CI's autocommit replay: no top-level `BEGIN`/`COMMIT`; put related lock, backfill and constraint work in one atomic `DO $migration$` statement (gotcha `migration-appliers-disagree-on-transaction-wrapping`). Regenerate `init.sql` from migrations and prove both appliers and fresh seeds yield the same defaults. The `config_templates` JSON and `trust_question_choices.config_delta` lose the six withdrawn controls in this migration; preserve the columns and other choices. Do not edit earlier migrations or generated `init.sql` by hand.

## Create and live changes

The create page asks **one** join question: “Can people join right away, or ask to join?” with Open and Approval required; do not say “invite only.” Size is a separate numeric setting. An untouched founder gets Open, 150. The page currently sends public with a contradictory true config default (`new.tsx:50-78`); its new payload derives both config mirrors from the selected authority values. Server creation validates the top-level values and derives the stored mirrors from them even if an older client sends contradictory config copies.

| Source combination | Winning join rule and cap | Red case |
| --- | --- | --- |
| No choice, no template | Open, 150 | Old true config default must not make it pending. |
| Template selected | Template's join suggestion and size populate the one join control and size control | A template cannot leave the two stored copies different. |
| Questionnaire answer selected later | Its applicable suggestion replaces the displayed join/size values | “Just us” must make a pending join, not merely change visibility. |
| Founder edits join or size after any suggestion | Last explicit values on the controls win | An earlier template or question must not override the edit at submit. |
| Custom config disagrees with top-level join/size | Top-level controls win; server derives mirrors | Legacy client conflict must not create a deceptive setting. |
| Copy another community's config | Target's join and cap stay unchanged | A copied private source must not close an open target. |

Founder save of either rule locks the community row **before** the config row, validates the live founder role on the transaction client, and updates canonical and mirror values atomically. Config-only saves and copy use the same lock order for any read-modify-write; no half-saved rule or crossing save. Opening a community leaves pending requests pending for staff action. Closing affects new direct joins; existing active members remain. Lowering the cap below current size is allowed and removes nobody; every admitting path refuses further active admission until size falls below cap. Invitations bypass approval but respect the cap. A pending join request is not an active seat; staff approval is checked against the live cap. Duplicate-create joining an existing public community and social-graph invitation acceptance read the live community rule under the row lock through commit. `current_members` remains database-owned under ADR-106.

Split children inherit the parent's `access_type` and `max_members` **as of execution** and receive matching config mirrors. A merged community inherits community A's `access_type` and `max_members`, matching the existing service's source for its other attributes (`fusionService.ts:50-63`). A child or merge already over its inherited cap keeps every member and admits no new active member until size falls below cap. Execution expels nobody. This is a rule about admission after execution, independent of visibility mode.

## State and concurrency

`PUT /communities/:id` currently accepts `max_members` from any active admin (`routes/communities.ts:876-935`). Remove cap writes from that general-details path and return a clear 403/validation error if a cap is supplied there; the founder changes cap only through `PUT /communities/:id/config`, under the same community→config locks as join approval. Update any admin form that calls the general endpoint so it does not offer a second cap edit. Test a nonfounder admin's attempted cap write and the founder's supported save. This closes every alternate writer before claiming the config route is the sole authority for edits.

After locking the community row, a founder save checks creator identity and active membership with a **plain live SELECT on the same transaction client**, then locks the config row; it does not wait on a membership-row `FOR UPDATE`. An active→left membership transition fires the ADR-106 count trigger, which must update that community row (`20261119-community-member-count-trigger.sql:14-36,90-95`). Thus a leave committed before the community lock is seen and refused, while a leave waiting on the row follows the save. Locking the membership row after the community row would reverse leave's member→community order and deadlock. Add a real founder save/leave crossing test in both orders, including the failed save path.

Use the same community-row lock from rule check through membership write for direct join, duplicate-create join, staff approval and invitation acceptance; then ADR-106's post-write capacity check on that client. A join crossing a close or cap reduction observes one complete before/after rule. Two founder/config saves use the community→config lock order, reread after waiting and write only intended fields; a failed validation rolls back both. The page uses `useCommunityData`, `useExclusiveWrite` and `changeMembership`; loaded values belong to account, community and panel, and a join, leave, switch or sign-in change invalidates older completions. Failed reload leaves controls disabled with Retry, as in Sprint 162.

## Acceptance and red evidence

One API access matrix covers signed out (401), signed-in non-member (403), pending (403), left (403), active member (200), admin (200), active founder (200), founder who left (403), plus absent row (404). Each denied row asserts config bytes and split status are absent; allowed rows assert the projected values. One admission matrix crosses Open/Approval × room/full × new/rejoin × direct/invitation, and includes duplicate-create and staff approval: the red case is an active write against the rule or cap that won the lock. Root DB integration crossing tests use `tests/integration/crossingWrite.ts`; frontend tests cover 403/404 silence and post-join reload. Add sign-in to the four full-config GETs at `apps/frontend/tests/integration/community-config-api.test.ts:119,127,234,256`; the `tests/integration/sprint-155-community-decay.integration.test.ts` full-config GETs already carry tokens. Sweep any other unauthenticated config reads before promoting new TDD tests. Include a positive access example in any static gate so an empty route inventory cannot pass.

## Files and docs

**Releasable interval before B:** A also suppresses editing and display of the six withdrawn fields on the create, Settings and config-editor surfaces it touches. The server ignores those fields in new founder save payloads and leaves old stored columns readable for history. A does not describe an unapplied control as a live rule. B removes the dormant UI code, fixes every guide/concept/ADR claim and installs the permanent offered-control gate. This makes A truthful if it deploys before B.

Likely files: `routes/config.ts`, `routes/members.ts`, `routes/communities.ts`, `services/fissionService.ts`, `services/fusionService.ts`, social-graph invitation acceptance, `config-validator.ts`, create page, Settings/Profile tab, `useCommunityData.ts`, API client, one new migration, tests, `community-service/CONTEXT.md`, `social-graph-service/CONTEXT.md`, `services/registry.json`, ADR-030 and ADR-106 amendments where the authority changes. PR A's user-facing settings copy must already show the true server-owned rule, so the interval before B never misleads a founder. PR B later removes unrelated dead controls.

## Critical implementation notes

1. The community row owns admission. Mirror config values within the same transaction; never authorize from a JWT claim or a config mirror.
2. Preserve existing admission and capacity exactly during migration, including missing configs and legacy out-of-range caps. Do not clamp.
3. Lock the community row from check to commit on every admitting path, then run the database-owned count capacity check.
4. Public/hybrid discovery stays public; full configuration and active split proposal need the caller's live role.
5. Copy changes no join rule or cap. Opening a community leaves pending requests pending; lowering a cap removes nobody.
6. Recheck account, community and panel before applying async results; reload config after membership changes in the current visit.

## Planning review

| Round | Result | Rule, sweep and disposition |
| --- | --- | --- |
| Self-audit | Eleven findings addressed before first push | The cross-PR sweep and disposition are in C's planning-review row; A's changes cover the questionnaire column, alternate cap writer, 403 precedent, task order and save/leave crossing. Tests are named above; existing row-lock and migration-applier gotchas record the traps. |
