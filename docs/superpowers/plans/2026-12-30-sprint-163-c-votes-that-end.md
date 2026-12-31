# Sprint 163 PR C: A vote ends on its date — Implementation Plan

> **For agentic workers:** use `superpowers:subagent-driven-development` or `superpowers:executing-plans`. `no-deploy`; maintainer owns merge. Apply current repository model routing at execution.

**Goal:** Split and fusion votes end on the stated instant with one final outcome; evolution cannot overwrite a save.
**Architecture:** Locked proposal transactions own phase, date, vote and tally; DB time owns the deadline. The evolution writer rereads under its config lock.
**Tech stack:** `claude.md` → System Architecture.
**Spec:** [PR C design](../specs/2026-12-30-sprint-163-c-votes-that-end-design.md).

## File map and tasks

| Task | Files | Acceptance / red case |
| --- | --- | --- |
| 1 TDD crossing contracts | Community and reputation `tests/tdd/`, root `tests/integration/` | Vote/deadline, vote/approval, two fusion votes, close/create and evolution/save crossing red cases fail on current code. |
| 2 Split phase and deadline | `services/community-service/src/database/splitsDb.ts`, `routes/splits.ts` | DB timestamp, plain-read expiry precheck before locked close on community/detail reads, 422 late vote, idempotent reject, new proposal allowed; failed close logs and returns only committed state. Red: late vote changes tally without worker. |
| 3 Fusion single path | `database/fusionsDb.ts`, `routes/fusions.ts`, `services/fusionService.ts` | `inFusionPhase` covers accept/reject/start/vote/execute/close; both tallies and approval inside lock; community IDs `FOR NO KEY UPDATE` in sorted order before proposal lock for create and every step; normal detail reads use a plain expiry precheck. Red: two simultaneous votes approve twice, count after approval, or create/execute deadlock. |
| 4 Catch-up and notification | `services/community-service/src/index.ts` startup/shutdown five-minute sweep (100 IDs/tick), `services/notification-service/tests/regression/sprint-150-event-retirement.test.ts`, `packages/shared/events/routes.ts`, `packages/shared/src/events/__tests__/routes.test.ts`, notification templates/subscriber, `services/registry.json` | Expired votes close without a page visit; duplicate instance scans are idempotent and interval stops on shutdown/unrefs in tests; only the winning transition emits a truthful close notice after commit. Open/close notices carry IDs and UTC time. Red: scheduled close rejects an approved vote or duplicates notice. |
| 5 Evolution | Reputation `communityEvolutionDb.ts`, `communityEvolutionService.ts` | Locked reread and enabled check, applied values and truthful old/new log in one transaction; the second A/C merger tests founder save against logging nudge in both orders; no new hop-limit nudges; historical rows still readable. Red: founder save overwritten or an evolution log claims a value that was never committed. |
| 6 Fusion panel | `apps/frontend/src/components/community/tabs/{FissionTab,FusionTab,StewardshipTab}.tsx`, `apps/frontend/src/pages/communities/[id].tsx`, `apps/frontend/src/lib/communityTabs.ts`, `apps/frontend/tests/regression/sprint-162-community-navigation.test.tsx`, `useCommunityData.ts`, `routes/communities.ts` | Member-only recent rejection and proposal-ID notice URL open detail after closure; new active replaces default but old ID still works; partner-declined fusion is not shown as a closed vote; changing section/tab or creating a proposal drops the ID; forged ID is denied; both tabs show local date/time. Retry/actions survive error; writes serialize; old account/panel response cannot land. Red: failed vote replaces controls. |
| 7 Guides and ADR | ADR-047/057/058, `docs/concepts/community-evolution.md`, fission/fusion guides, generated landing pages, BUG-151/153/154 status after implementation | Date and history described accurately. Red: guide promises a date code does not enforce. |
| 8 Contracts and integration | Community/reputation/notification `CONTEXT.md`, `services/registry.json`, root DB integration and promoted TDD tests | Events and endpoint inventory match, crossing tests run. Red: a late vote passes because the suite was skipped. |
| 9 SDLC quality gates | Full C diff | Run `/simplify`, `/code-review` (high), `/security-review` and process-reviewer once; resolve or justify each finding. Red: a named fault survives a gate. |
| 10 Final verification | Candidate head | Type checks, `npm test -- --force`, DB integration, `npm run feedback:check`, generated-page/AGENTS/skill gates and one `/pre-commit-check` here only. Record SHA, command, exit and limits. Red: a missing required job is called green. |
| 11 Open PR and review | `.github/pull_request_template.md` PR body and C lane handoff | Fill every template heading with Validation ledger and Review packet, push, inspect required CI jobs and request Step 5d GitHub review. Red: PR head differs from ledger. |

## Critical implementation notes

1. Community rows lock `FOR NO KEY UPDATE` in sorted UUID order before the fusion proposal row; role recheck is a plain read. Compare the deadline with the database clock **inside** the proposal-row transaction; a late vote writes nothing.
2. Expiry rejects only a still-voting proposal. Approval is immediate and final; closing is idempotent and frees proposal creation.
3. Every fusion step uses `inFusionPhase`; both communities' tallies and approval are in its one locked transaction.
4. A nudge reads the current config while holding its row lock; stop new hop-limit nudges but keep their history.
5. Error UI retains actions and Retry; async completions belong only to the requesting account, community and panel.

## Ordering and merge

Start C from the reviewed planning SHA in parallel with A, on `feature/sprint-163-votes-that-end`. No migration; date enforcement is application behavior and handles already-expired rows. Write TDD tests before code, prove each red case, then promote to blocking tier; DB crossing tests belong in root integration and use `crossingWrite.ts`. Use the same exact DB clock for start and close. Before merge Ravi checks the C PR branch on his Windows local frontend in installed Chrome at desktop and mobile widths and records Fusion and Split screens.

A and C overlap in `services/community-service/src/routes/communities.ts`, `services/community-service/src/services/fusionService.ts`, `services/community-service/CONTEXT.md`, `services/registry.json`, `docs/BUGS.md` and root `package.json`/`package-lock.json` version fields by design: A writes inherited access/cap; C routes execution through the locked fusion step. C edits `routes/communities.ts` for the expired/recent projection; whichever PR merges second reconciles A's role gate; `fissionService.ts` stays with A. The second PR to merge takes live master with a merge commit, combines both edits, reruns its tests and required CI, and bumps from live master's version (dependency repair `d3ce6495` is already in the planning base). A's migration stays in A and lands before B; C has none. The handoff has separate A/C lane files so both PRs can stay open, and each builder edits only its lane. Fill `.github/pull_request_template.md`. Use GitHub Step 5d review; no review approves or merges, and a round-3 P1 returns to the maintainer.
