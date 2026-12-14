# Sprint 154: ADR status taxonomy — Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans or superpowers:subagent-driven-development. If dispatching subagents, use sonnet for task implementation/review (haiku for mechanical one-file tasks) and opus for final whole-branch review; follow the skill's escalation rules.

**Goal:** Make ADR lifecycle status browseable by humans, queryable by agents, and enforceable locally and in CI.
**Architecture:** Extend the existing graph CLI and landing generator from one lifecycle vocabulary. Keep raw metadata and advisory ship leads intact.
**Tech stack:** See root claude.md, System Architecture.

## File map

| Paths | Work |
| --- | --- |
| docs/ontology.yaml; tests/knowledge-graph/documents.js, build.js, cli.js | Reuse the vocabulary and diagnostics; extend `npm run kg -- adrs --json` and the validation entry point |
| scripts/generate-docs.ts; apps/landing/src/app/docs/concepts/{page.tsx,[slug]/page.tsx} | Share the graph interpretation; render with apps/landing/src/components/docs/adrStatus.ts and existing navigation |
| .github/workflows/ci.yml; tests/ and apps/landing/tests/ | Wire changed-record validation and exercise it in the appropriate suites |
| docs/adr/{README.md,template.md}; docs/guides/testing-guide.md | Contributor legend and run instructions; update relevant checked-in generated docs via the generator |

## Critical Implementation Notes

1. Preserve raw metadata and existing CLI consumers; never infer a deployment or promote an ADR based on a commit mention.
2. Use one parser/vocabulary across graph, generator and CI; author source documents and regenerate derived output.
3. Keep advisory graph findings separate from blocking changed-record vocabulary failures.
4. Codex owns planning and read-only PR review; Claude reviews the plan and owns implementation. Maintainer alone authorizes merge/deploy.

## Task 1: Verify branch, ownership and baseline
- [ ] Reuse the sprint branch. Read local context, gotchas and baseline verification evidence. Use the verified #356 deploy run in the handoff; keep live health evidence separate. Verify Sprint 153 closeout records and bundle the owed changes already named in the handoff, without unrelated amendments.
- [ ] Check git status, base/head and version. Checkpoint after at most three tasks and before long runs.

## Task 2: Inventory and write red tests
- [ ] Identify all current status forms and consumers, including graph ADR reporting, ship leads, index and generator. Do not implement until all three maintainer decisions in the spec are resolved.
- [ ] Read tests/claude.md. Start focused tests in the changed workspace's TDD tier; promote through the documented workflow. Red cases: unknown changed status accepted, qualified status lost, or missing comparison mistaken for no changes.

## Task 3: Implement the shared vocabulary and CLI projection
- [ ] Preserve raw status, normalized label, qualifier and existing fields; expose a verified successor only when explicit.
- [ ] Run focused graph and status-merge regression tests. Check valid qualified output and that ship leads remain advisory.

## Task 4: Enforce in CI
- [ ] Implement the approved scope: whole corpus after legacy reconciliation, or changed ADRs including renames with an explicit comparison base and verified checkout history.
- [ ] Exercise the real validation command with valid and invalid fixtures plus the scope-specific cases in the spec. Record exit status and diagnostics; do not gate against a duplicate label list.

## Task 5: Make it browseable
- [ ] Wire the shared model into scripts/generate-docs.ts and existing public index/detail flow; update build inputs if the generator reads a new root input.
- [ ] Run the landing production build and verify a qualified ADR and legend in the browser. Check that explicit successor navigation works and unsupported historical content still renders.

## Task 6: Update guides and records
- [ ] Update the ADR index/template and testing guide. Apply the approved ADR-108 amendment, or create the new ADR only with a maintainer-allocated number; update the index and regenerate.
- [ ] Regenerate affected landing docs from source; run docs drift checks and inspect generated diffs for unrelated build-stamp changes.

## Task 7: Confirm contracts and integration coverage
- [ ] Run promoted regressions through the tiers CI actually invokes; include an end-to-end fixture that fails if CLI and public output disagree. No DB integration change is expected. No service CONTEXT or registry contract changes are expected; verify the diff.
- [ ] Run npm run feedback:check and address relevant warnings.

## Task 8: Quality gates
- [ ] /simplify: record applied findings or reasons for no change.
- [ ] /code-review: resolve correctness findings or document evidence for dismissal.
- [ ] /security-review: verify diff inputs and diagnostics; record findings and disposition.
- [ ] Run process-reviewer once on the full branch diff before opening the PR.

## Task 9: Version bump, final verification and PR
- [ ] Fetch current origin/master at release time, re-derive the sprint version, and update package.json and both root version entries in package-lock.json before final SHA verification.
- [ ] Run scoped type checks, npm test -- --force and /pre-commit-check once at final verification; retain normal hooks. Record SHA, commands, exit status, cache and limitations.
- [ ] Open one PR using .github/pull_request_template.md with the Validation ledger populated. Send Codex a Step 5d review packet at the pushed SHA. Round 1 full; rounds 2–3 P1-only. At a P1 in round 3 stop and escalate. Apply Step 5e between rounds; do not merge on PASS alone.

## Task 10: Authorized merge and deploy
- [ ] Wait for maintainer authorization, then follow /deploy and verify the merge SHA's CI/CD and live docs route. Reconcile and archive handoff with evidence; Claude marks completion.
