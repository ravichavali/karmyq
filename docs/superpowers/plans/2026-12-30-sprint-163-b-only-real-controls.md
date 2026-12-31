# Sprint 163 PR B: Nothing offered that nothing applies — Implementation Plan

> **For agentic workers:** use `superpowers:subagent-driven-development` or `superpowers:executing-plans`. `no-deploy`; maintainer owns merge. Apply current repository model routing at execution.

**Goal:** Remove six ineffective controls and correct public wording while retaining applied settings.
**Architecture:** PR A has already repaired stored templates and admission. B changes UI and docs only, with an allowlist gate tying visible controls to live readers.
**Tech stack:** `claude.md` → System Architecture.
**Spec:** [PR B design](../specs/2026-12-30-sprint-163-b-only-real-controls-design.md).

## File map and tasks

| Task | Files | Acceptance / red case |
| --- | --- | --- |
| 1 Base and inventory | `origin/master`, A's merged UI, templates and code reader search | Confirm A deployed and refresh exact paths. Red: starting B on stale pre-A screens. |
| 2 TDD controls | Frontend `tests/tdd/` and repo-wide gate under `tests/regression/` | Tests inspect active trust-question rows, choice text/deltas and sweep each withdrawn key with `git grep`; tests fail on offered dead controls; positive applied field and known-bad fixture prove gate is live. |
| 3 Editor and create | `apps/frontend/src/components/CommunityConfigEditor.tsx`, `new.tsx`, `src/lib/trust-model.ts`, `src/lib/config-validation.ts`, `src/lib/answersToConfig.ts`, `src/types/community-config.ts`, `apps/frontend/tests/regression/trust-model.test.ts`, `tests/unit/frontend/answersToConfig.test.ts` | Six dead controls and stale Q6 override claim absent from rendering and outgoing UI payload; applied controls remain. Red: one hidden control still sends a dead field. |
| 4 Read screens | `ProfileTab.tsx`, `apps/frontend/src/pages/communities/configs/public.tsx`, `apps/frontend/src/pages/communities/config-templates.tsx` (verify template cap; no join-approval label today), relevant summaries | No dead rule appears, truthful join/cap from A remain. Red: stored legacy true still reads as a functioning rule. |
| 5 Public copy | `apps/landing/src/lib/landingContent.ts` | “No public star ratings” appears; private feedback is not denied. Red: original absolute claim returns. |
| 6 Guides and ADRs | `docs/guides/admin-community-guide.md`, `community-admin-guide.md`, `community-trust-model-guide.md`, `docs/concepts/trust-questions.md`, ADR-030/044 and generated pages | One account of the applied rules; generated docs and links pass. Red: public guide still promises request moderation. |
| 7 Contracts | Relevant `CONTEXT.md`, `services/registry.json` if descriptions change, root gate and promoted frontend tests | No false service claim and no missing generated page. Red: gate accepts a visible control with no reader. |
| 8 SDLC quality gates | Full B diff | Run `/simplify`, `/code-review`, `/security-review` and process-reviewer once; resolve or justify each finding. Red: a named fault survives a gate. |
| 9 Final verification | Candidate head | Frontend tests, `npm test -- --force`, type check, `npm run feedback:check`, generated-page/AGENTS/skill gates and one `/pre-commit-check` here only. Record SHA, command, exit and limits. Red: an unrun test is called green. |
| 10 Open PR and review | `.github/pull_request_template.md` PR body and B lane handoff created at B branch cut after A merges and deploys, then linked from the router | Fill every template heading with Validation ledger and Review packet, push, inspect required CI jobs and request the planned one full GitHub round. Red: PR head differs from the ledger. |

## Critical implementation notes

1. PR A owns all admission behavior and the single migration. PR B changes only offerings, wording and documentation.
2. Do not remove stored columns or history. Keep `min_interactions_for_trust` because it has a reader.
3. A setting offered on a screen must name a live service reader, with a gate that fails when the reader or control contract breaks.
4. Visibility describes configuration discovery and copying only; the public site says “no public star ratings.”

## Review and merge

Before merge Ravi checks the B PR branch on his Windows local frontend in installed Chrome at desktop and mobile widths and records create, Settings and community concept screens. B starts **after A merges** and its migration deploys. This is the planned low-risk PR for one full GitHub review round, with test-proven fixes and builder reread. If it acquires an access, data, migration or concurrency change, use the full review loop and seek maintainer scope decision. Fill `.github/pull_request_template.md`, including Review packet and Validation ledger. Dependency repair `d3ce6495` is in the planning base; derive the patch version from live master at merge time; never self-merge or deploy.
