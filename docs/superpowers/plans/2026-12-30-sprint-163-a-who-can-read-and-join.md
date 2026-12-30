# Sprint 163 PR A: Who can read and who can join — Implementation Plan

> **For agentic workers:** use `superpowers:subagent-driven-development` or `superpowers:executing-plans`. Plan is `no-deploy`: PR only; each merge waits for the maintainer. Apply the repository's current model routing rules at execution time.

**Goal:** Founder choices for approval and cap control admission, and full settings reach live members only.
**Architecture:** Community rows own admission; config mirrors and screen projections follow them. Every admission and save uses one row lock through commit.
**Tech stack:** `claude.md` → System Architecture.
**Spec:** [PR A design](../specs/2026-12-30-sprint-163-a-who-can-read-and-join-design.md).

## File map

| Task | Primary files | Acceptance / red case |
| --- | --- | --- |
| 1 Migration and fixtures | New `infrastructure/postgres/migrations/20261230-community-admission-truth.sql`, generated `init.sql`, seed sources, template/question rows | Every existing config row mirrors its community's **actual** admission values; missing configs stay missing; cap 1–9/>150 and all canonical rules stay unchanged. Red: either applier fails or an old community changes join/copy result. |
| 2 TDD contracts first | New community-service `tests/tdd/` access/admission tests; root `tests/integration/` crossing test | Matrix and crossing red cases fail on current code; positive authorized/read and allowed join cases pass after code. |
| 3 Server reads and saves | `services/community-service/src/routes/config.ts`, `routes/communities.ts`, `services/config-validator.ts` | Live-role-only config, split proposal absent for visitors, atomic founder save; generic community PUT cannot write the cap. Red: an active nonfounder admin bypasses the founder save with `max_members`, or crossing saves leave half a rule. |
| 4 All admission paths | `routes/members.ts`, `routes/communities.ts`, `services/social-graph-service/src/services/invitationAcceptance.ts`, `database/memberCapacity.ts` | Open/approval, room/full, new/rejoin, direct/invitation/approval/duplicate-create matrix and founder save/leave crossing. Red: a join uses access read before its row lock or a save succeeds after its founder already left. |
| 5 Creation and Settings | `apps/frontend/src/pages/communities/new.tsx`, `src/components/community/tabs/ProfileTab.tsx`, `src/components/CommunityConfigEditor.tsx`, `src/hooks/useCommunityData.ts`, `src/lib/api.ts` | One join question, 150/open default, truthful cap and approval, six withdrawn fields temporarily unavailable on A's screens, silent non-member 403 and config after join. Red: default public page says approval, an unapplied setting is offered, or a late load belongs to another account. |
| 6 Inheritance and copy | `services/community-service/src/services/fissionService.ts`, `fusionService.ts`, `routes/config.ts` | Children inherit parent and merge inherits A at execution; copy retains target join/cap. Red: copied config changes who can join. |
| 7 Guides and ADR | A's admin/create guides, ADR-030/106 amendments, generated landing pages and `docs/BUGS.md` | Every behavior claim and generated page matches the code. Red: a guide promises a different join rule. |
| 8 Contracts and integration | Community and social-graph `CONTEXT.md`, `services/registry.json`, root DB integration and promoted TDD tests | Endpoint/schema inventory and access/crossing evidence agree. Red: a 403 path is documented as public or an integration suite never runs. |
| 9 SDLC quality gates | Full A diff | Run `/simplify`, `/code-review` (high), `/security-review` and process-reviewer once, each with recorded finding disposition and verification. Red: a named gate's fault is still present. |
| 10 Final verification | Pushed candidate head and all affected workspaces | Type checks, `npm test -- --force`, DB integration where available, `npm run feedback:check`, one `/pre-commit-check` in this task only, and generated-page/AGENTS/skill gates. Record command, SHA, exit and limits. Red: an unrun gate is called green. |
| 11 Open PR and review | `.github/pull_request_template.md` PR body and A lane handoff | Fill every template heading including Review packet and Validation ledger, push, read required CI jobs, then request Step 5d GitHub and local pilot reviews at the same SHA. Red: PR head differs from ledger or an absent job appears green. |

## Critical implementation notes

1. The community row owns admission. Mirror config values within the same transaction; never authorize from a JWT claim or a config mirror.
2. Preserve existing admission and capacity exactly during migration, including missing configs and legacy out-of-range caps. Do not clamp.
3. Lock the community row from check to commit on every admitting path, then run the database-owned count capacity check.
4. Public/hybrid discovery stays public; full configuration and active split proposal need the caller's live role.
5. Copy changes no join rule or cap. Opening a community leaves pending requests pending; lowering a cap removes nobody.
6. Recheck account, community and panel before applying async results; reload config after membership changes in the current visit.

## Ordering, tests and merge boundary

Start from the reviewed planning SHA on `docs/sprint-163-a-who-can-read-and-join`. Task 1 supplies B's template/question cleanup, and DB migration runs **before** new service binaries. Under old binaries, canonical community values still govern admission; the mirror repair makes old config views truthful. New binaries tolerate old rows before migration, but deployment must run migration first. Write TDD tests before implementation and promote them to `regression/` after proving the named red case; root integration files are the only DB tier CI runs. For every crossing use `tests/integration/crossingWrite.ts` and both commit orders. Add sign-in to `apps/frontend/tests/integration/community-config-api.test.ts`; search all other unsigned config callers and list repairs in the PR. Verify with both migration appliers and init.sql drift check on disposable databases.

This PR shares `fusionService.ts`, community `CONTEXT.md`, `services/registry.json`, `docs/BUGS.md` and root version fields with C. Keep edits to separate sections where possible. Merge whichever of A/C is ready first only on the maintainer's word and after deploy/health. The second merges live `origin/master` into its branch, resolves every shared-file overlap with both rule sets, reruns tests and CI, and derives its version from the new master. If master stays v11.133.5, first merger gets v11.133.6, second v11.133.7; B follows at v11.133.8. If another lane moves master, increment from its live version instead. A's migration is the only sprint migration and reaches master before B; C has no schema migration. A and C use separate lane handoffs and Review packets. PR A round 1 uses GitHub `@codex review` plus one local Codex paste review at the same SHA; record unique findings from each. Never self-merge or deploy.
