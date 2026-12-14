# Sprint 154: ADR status taxonomy — Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans or superpowers:subagent-driven-development. If dispatching subagents, use sonnet for task implementation/review (haiku for mechanical one-file tasks) and opus for final whole-branch review; follow the skill's escalation rules.

**Goal:** Make ADR lifecycle status browseable by humans, queryable by agents, and enforceable locally and in CI.
**Architecture:** Extend the existing graph CLI and landing generator from one lifecycle vocabulary. Keep raw metadata and advisory ship leads intact.
**Tech stack:** See root claude.md, System Architecture.

## Maintainer decisions (2026-12-14)

D1. Validate the whole tracked ADR corpus on every `kg check`. Missing or unknown header status blocks; index disagreement remains advisory.
D2. Partial is a structured qualifier on Implemented, not a sixth lifecycle label. Retain the five labels in `docs/ontology.yaml:62` and preserve raw status/detail.
D3. Amend ADR-108 decisions 5 and 8 and its rejected-alternative discussion to record this narrow exception to advisory drift. Do not create a new ADR.

## File map

| Paths | Work |
| --- | --- |
| docs/ontology.yaml; tests/knowledge-graph/documents.js, build.js, cli.js | Reuse the vocabulary and diagnostics; extend `npm run kg -- adrs --json` and the validation entry point |
| scripts/generate-docs.ts; apps/landing/src/app/docs/concepts/{page.tsx,[slug]/page.tsx} | Share the graph interpretation; render with apps/landing/src/components/docs/adrStatus.ts and existing navigation |
| .github/workflows/ci.yml; tests/ and apps/landing/tests/ | Wire whole-corpus header validation and exercise it in the appropriate suites |
| docs/adr/{README.md,template.md}; docs/guides/testing-guide.md | Contributor legend and run instructions; update relevant checked-in generated docs via the generator |

## Critical Implementation Notes

1. Preserve raw metadata and existing CLI consumers; never infer a deployment or promote an ADR based on a commit mention.
2. Use ontology.yaml and one status normalizer across graph, generator and CI; author source documents and regenerate derived output.
3. On kg check only ADR_STATUS_UNKNOWN and ADR_STATUS_HEADER_MISSING block as semantic findings; ADR index disagreement and all other graph warnings remain advisory. Existing operational failures still block.
4. Codex owns planning and read-only PR review; Claude reviews the plan and owns implementation. Maintainer alone authorizes merge/deploy.

## Task 1: Verify branch, ownership and baseline
- [ ] Reuse the sprint branch. Read local context, gotchas and baseline verification evidence. Use the verified #356 deploy run in the handoff; keep live health evidence separate. Verify Sprint 153 closeout records and bundle the owed changes already named in the handoff, without unrelated amendments.
- [ ] Check git status, base/head and version. Checkpoint after at most three tasks and before long runs.

## Task 2: Inventory and write red tests
- [ ] Identify all current status forms and consumers, including graph ADR reporting, ship leads, index and generator. Use the three settled decisions above; rerun kg check and confirm zero ADR status diagnostics before enabling the gate.
- [ ] Read tests/claude.md. Start focused tests in the changed workspace's TDD tier; promote through the documented workflow. Red cases: unknown changed status accepted, qualified status lost, or missing header treated as advisory.

## Task 3: Implement the shared vocabulary and CLI projection

**Files:** docs/ontology.yaml; tests/knowledge-graph/{documents,build,adrs,cli,status-merge}.js; tests/regression/{sprint-150-kg-graph,sprint-152-status-merge}.test.ts.

**Red case:** a partial qualifier is lost, a duplicate-number file disappears, or a second named successor is dropped.
- [ ] Use the ontology and shared normalizer for header and index parsing. Accept the observed leading checkmark explicitly, preserve existing fields, expose structured partial, and resolve all explicit successors (ADR-021 → ADR-022 and ADR-030). Keep the per-file adrs inventory; preserve status-merge behavior.
- [ ] Run focused graph and status-merge regression tests. Check valid qualified output and that ship leads remain advisory.

## Task 4: Enforce in CI

**Files:** tests/knowledge-graph/{build,cli}.js; .github/workflows/ci.yml; tests/regression/sprint-150-kg-cli.test.ts; inspect scripts/pre-commit-check.sh.

**Red case:** a missing or unknown header exits zero, or index mismatch or another warning alone exits nonzero.
- [ ] Enforce both header diagnostics in the existing kg check invocation, covering the whole corpus independently of Git history. Preserve the CLI exit-zero warning and index-drift tests (sprint-150-kg-cli.test.ts:21–25, :179–186). Do not make build fail on these semantic warnings.
- [ ] Exercise the real validation command with valid and invalid fixtures plus missing-header and advisory-only fixtures. Record exit status and diagnostics; do not gate against a duplicate label list.

## Task 5: Make it browseable

**Files:** scripts/generate-docs.ts; apps/landing/src/components/docs/adrStatus.ts; apps/landing/src/app/docs/concepts/{page.tsx,[slug]/page.tsx}; tests/regression/sprint-149-adr-plain-display.test.ts.

**Red case:** the production page loses structured partial or either successor, or collapses lifecycle meaning into the other group’s presentation.
- [ ] Replace generator-only extraction and route badge/grouping through shared status metadata. The existing index puts Superseded and Deprecated in other; keep their actual meanings visible there. Extend sprint-149-adr-plain-display in the build-landing job; update build inputs if the generator reads a new root input.
- [ ] Run the landing production build and verify a qualified ADR and legend in the browser. Check that explicit successor navigation works and unsupported historical content still renders.

## Task 6: Update guides and records
- [ ] Update the ADR index/template and testing guide. Amend ADR-108 decisions 5 and 8 and the rejected blocking alternative to document the two-diagnostic exception. Update the index if needed and regenerate.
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
