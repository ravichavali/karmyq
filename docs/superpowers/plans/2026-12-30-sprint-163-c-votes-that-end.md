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
| 2 Split phase and deadline | `services/community-service/src/database/splitsDb.ts`, `routes/splits.ts` | DB timestamp, locked expiry, 422 late vote, idempotent reject, new proposal allowed. Red: late vote changes tally without worker. |
| 3 Fusion single path | `database/fusionsDb.ts`, `routes/fusions.ts`, `services/fusionService.ts` | `inFusionPhase` covers accept/reject/start/vote/execute/close; both tallies and approval inside lock; community IDs sorted before proposal lock for create and every step. Red: two simultaneous votes approve twice, count after approval, or create/execute deadlock. |
| 4 Catch-up and notification | New community-service scheduled sweep, notification job and event inventory, `services/registry.json` | Expired votes close without a page visit; only the winning transition emits a truthful close notice after commit. Red: scheduled close rejects an approved vote or duplicates notice. |
| 5 Evolution | Reputation `communityEvolutionDb.ts`, `communityEvolutionService.ts` | Locked reread and enabled check, applied values and truthful old/new log in one transaction; no new hop-limit nudges; historical rows still readable. Red: founder save overwritten or an evolution log claims a value that was never committed. |
| 6 Fusion panel | `apps/frontend/src/components/community/tabs/FusionTab.tsx`, `useCommunityData.ts` only if needed | Retry/actions survive error; writes serialize; old account/panel response cannot land. Red: failed vote replaces controls. |
| 7 Guides and ADR | ADR-057/058, fission/fusion guides, generated landing pages, BUG-151/153/154 status after implementation | Date and history described accurately. Red: guide promises a date code does not enforce. |
| 8 Contracts and integration | Community/reputation/notification `CONTEXT.md`, `services/registry.json`, root DB integration and promoted TDD tests | Events and endpoint inventory match, crossing tests run. Red: a late vote passes because the suite was skipped. |
| 9 SDLC quality gates | Full C diff | Run `/simplify`, `/code-review` (high), `/security-review` and process-reviewer once; resolve or justify each finding. Red: a named fault survives a gate. |
| 10 Final verification | Candidate head | Type checks, `npm test -- --force`, DB integration, `npm run feedback:check`, generated-page/AGENTS/skill gates and one `/pre-commit-check` here only. Record SHA, command, exit and limits. Red: a missing required job is called green. |
| 11 Open PR and review | `.github/pull_request_template.md` PR body and C lane handoff | Fill every template heading with Validation ledger and Review packet, push, inspect required CI jobs and request Step 5d GitHub review. Red: PR head differs from ledger. |

## Critical implementation notes

1. Compare the deadline with the database clock **inside** the proposal-row transaction; a late vote writes nothing.
2. Expiry rejects only a still-voting proposal. Approval is immediate and final; closing is idempotent and frees proposal creation.
3. Every fusion step uses `inFusionPhase`; both communities' tallies and approval are in its one locked transaction.
4. A nudge reads the current config while holding its row lock; stop new hop-limit nudges but keep their history.
5. Error UI retains actions and Retry; async completions belong only to the requesting account, community and panel.

## Ordering and merge

Start C from the reviewed planning SHA in parallel with A, on `docs/sprint-163-c-votes-that-end`. No migration; date enforcement is application behavior and handles already-expired rows. Write TDD tests before code, prove each red case, then promote to blocking tier; DB crossing tests belong in root integration and use `crossingWrite.ts`. Use the same exact DB clock for start and close. Check UI at desktop and mobile width without new capture machinery.

A and C overlap in `services/community-service/src/services/fusionService.ts`, `services/community-service/CONTEXT.md`, `services/registry.json`, `docs/BUGS.md` and root `package.json`/`package-lock.json` version fields by design: A writes inherited access/cap; C routes execution through the locked fusion step. Neither needs to edit `routes/communities.ts` or `fissionService.ts` in C. The second PR to merge takes live master with a merge commit, combines both edits, reruns its tests and required CI, and bumps from live master's version (v11.133.6 then v11.133.7 only if no other master move). A's migration stays in A and lands before B; C has none. The handoff has separate A/C lane files so both PRs can stay open, and each builder edits only its lane. Fill `.github/pull_request_template.md`. Use GitHub Step 5d review; no review approves or merges, and a round-3 P1 returns to the maintainer.
