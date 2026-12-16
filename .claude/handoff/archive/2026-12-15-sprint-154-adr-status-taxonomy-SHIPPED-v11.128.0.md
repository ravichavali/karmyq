# Sprint 154 — ADR status taxonomy — SHIPPED v11.128.0

**Archived**: 2026-12-15 by Claude, in the post-merge closeout chat, on branch `chore/sprint-154-closeout` from
`ca81a827`. This archive rides with the next PR; it is not a master push. **Outcome**: **Sprint 154 is merged and
deployed.** The maintainer squash-merged [PR #357](https://github.com/ravichavali/karmyq/pull/357) from head `9af29aaa`
as `ca81a827` (v11.128.0) at 2026-12-15 19:24 UTC. Master CI/CD run
[49626868427](https://github.com/ravichavali/karmyq/actions/runs/49626868427) on `ca81a827` completed with `success`,
14 of 14 jobs. They include *Code Scanning Gate (ADR-060)* and *Deploy to Demo*, whose *Health check all services* step
passed (observed 2026-12-15). The CodeQL run on `ca81a827` also succeeded. The published docs at karmyq.org serve build
`ca81a827`: `/docs/concepts/` shows the status legend and the `(6 partial)` chip (read-only fetch, 2026-12-15).

**Master CodeQL after the merge** (read 2026-12-15): no open critical or high alert. The one open alert is the medium
#680 (`tests/regression/sprint-149-deploy-rollback-point.test.ts:63`), open since 2026-12-04 and not from this PR. The
four alerts the maintainer dismissed on the PR as "used in tests" (#703, #704, #705, #707, all in
`tests/regression/sprint-149-adr-plain-display.test.ts`) are still dismissed and were not raised again under new
numbers; no alert was created after the merge.

This header supersedes the pending text in the snapshot below ("PR #357 is open", "Next: maintainer decision after
verification", "Merge and deploy are not authorized").

**Corrections made at archive.** Each one is marked *(corrected at archive)* where it appears below.
1. **The verified head is `9af29aaa`, not `d54e12be`.** The PR Validation ledger's final rows name `9af29aaa`. Its
   `d54e12be` rows are kept there as dated evidence of the round 3 head.
2. **Codex wrote the P1-5 fix (`9af29aaa`) at the maintainer's direction.** The snapshot read as though Claude made
   every fix.
3. **The Code Scanning Gate failed on every PR head until the dismissals.** CI/CD runs failed on that one job at
   `3a07eb2a` (run 49485836293), `091b1014` (49487340242), `96d3f27f` (49559455776), `d54e12be` (49571000951) and the
   first attempt at `9af29aaa` (49615976677). The maintainer dismissed #703, #704, #705 and #707 at 18:59 UTC. The
   rerun of 49615976677 (attempt 2) passed at 19:01 UTC. No review round read the CI result until the last head.

**Closeout records:** none owed by Sprint 154 itself. It added no ADR: ADR-108 was amended and already reads
Implemented in the ADR and the index. It fixed no logged bug. Open items carry into the next handoff.

The snapshot's original title was:
Sprint 154 — ADR status taxonomy

**Branch:** feature/sprint-154-adr-status-taxonomy from bcf71b0c. **Goal:** Make ADR lifecycle status browseable for people and queryable/checkable for agents using one vocabulary.
**Ownership:** Codex plans and reviews the PR; Claude reviews the plan then owns implementation. *(Corrected at archive:* the exception is the round 3 P1-5 fix, which Codex wrote at the maintainer's direction in `9af29aaa`.*)* Maintainer approved scope, not merge or deploy.
**Arc:** Sprint 152 graph C → Sprint 153 member privacy → Sprint 154 ADR status taxonomy. ADR-003 tenant isolation is deferred without renumbering it.
**State:** Implementation complete. [PR #357](https://github.com/ravichavali/karmyq/pull/357) is open: v11.128.0. Codex PR review round 1 (at 091b1014) returned FAIL: 3 P1, and round 2 (at 96d3f27f) FAIL: 1 P1. All four were verified and fixed (see *PR review*). *(Corrected at archive:* the PR's Validation ledger verifies `9af29aaa`, the pushed head; this line read d54e12be, the round 3 head.*)* Round 3 (at d54e12be, the last) returned FAIL: 1 P1. The maintainer selected option (a): fix P1-5 on this branch. This commit contains the fix *(corrected at archive:* Codex wrote it at the maintainer's direction, in `9af29aaa`*)*; final verification for the pushed head belongs in the PR Validation ledger. *(Corrected at archive:* the Code Scanning Gate (ADR-060) failed on every PR head, `3a07eb2a` through `9af29aaa`'s first attempt, until the maintainer dismissed #703, #704, #705 and #707; see the header.*)* **Next: maintainer decision after verification** (Quick Start item 1). There is no round 4. Merge and deploy are not authorized. See *Execution checkpoints*. Planning round 3 PASS at 3d499b97 (0 P1). PR #356 merged at bcf71b0c; [run 49406034338](https://github.com/ravichavali/karmyq/actions/runs/49406034338) succeeded (14/14, including Deploy to Demo). Separate live smoke check not run. Previous #356 handoff is retained in the base commit.

- [Design spec](../../../docs/superpowers/specs/2026-12-14-sprint-154-adr-status-taxonomy-design.md)
- [Implementation plan](../../../docs/superpowers/plans/2026-12-14-sprint-154-adr-status-taxonomy.md)

## Maintainer decisions (2026-12-14)

D1. Validate the whole tracked ADR corpus on every `kg check`. Missing or unknown header status blocks; index disagreement remains advisory. Clarification: this includes files with duplicate ADR numbers.
D2. Partial is a structured qualifier on Implemented, not a sixth lifecycle label. Retain the five labels in `docs/ontology.yaml:62` and preserve raw status/detail.
D3. Amend ADR-108 decisions 5 and 8 and its rejected-alternative discussion to record this narrow exception to advisory drift. Do not create a new ADR. Clarification: amend In plain words to reflect the same exception.

## Quick Start

1. **Maintainer: option (a) selected.** P1-5 is fixed in this commit *(corrected at archive:* by Codex, at the maintainer's direction; the commit is `9af29aaa`*)*. Read the PR Validation ledger for evidence at the pushed SHA, then decide separately whether to merge or deploy. No round 4.
2. **Claude: one fix chat per round, on the same branch.** Verify each finding with `review-response` and sweep its whole class (Step 5e). Then work in this order, so that the verified commit is the pushed commit: (a) commit the fixes and this handoff; (b) run final verification on that commit: `npm test -- --force`, `bash scripts/pre-commit-check.sh`, and the landing build with `REQUIRE_LANDING_BUILD=1` when display tests change; (c) push that same commit; (d) only then edit the PR Validation ledger, which changes no SHA. Record the round under *PR review* below.
3. **A PASS is not a merge.** The maintainer authorizes the merge and the deploy separately. After merge, the `deploy` skill starts at Step 6 for closeout: archive this handoff and verify the demo deploy. No demo data operations.

## Critical Implementation Notes

1. Preserve raw metadata and existing CLI consumers. The graph never infers deployment from status or a commit mention; read lifecycle meanings from the ADR index and keep proof separate.
2. Use ontology.yaml and one status normalizer across graph, generator and CI. Cover the docs home, concepts index and ADR detail; author sources and regenerate outputs with snapshot verification.
3. On kg check only ADR_STATUS_UNKNOWN and ADR_STATUS_HEADER_MISSING block as semantic findings. Validate every tracked ADR record before deduplication. Index disagreement and all other graph warnings remain advisory; existing operational failures still block.
4. Codex owns planning and read-only PR review; Claude reviews the plan and owns implementation. Maintainer alone authorizes merge/deploy.

## Carry-forward and evidence

- Preserve #356 open items (source: bcf71b0c handoff): uppercase links to claude.md in 19 files; a thin-AGENTS check; ADR JSON baseline growth (Task 5 handles only this sprint’s safe migration); maintainer decision on Codex worktree use; pre-commit failure-summary truncation; and the earlier unexplained red regression run that did not recur. No unrelated cleanup is authorized.

- Sprint 153 closeout: done in this PR (Task 1, 74d08a16 + 32f00568; ADR-111 plain words 95b84a26). The ADR-111 page was regenerated and the Sprint 153 archive preserved. Still open for the maintainer: BUG-120–133 still read "not yet deployed" (R9), and ADR-110's header still says Accepted.
- Demo story rotation is a separate per-operation authorization; see issue #353. Workflow tooling and the remaining taxonomy work are captured in IDEAS.
- Graph impact on planning paths ran successfully; it reported the scoped license gotcha and no substantive graph edges. Self-audit: planning review: 3 rounds, PASS at 3d499b97, 5 notes carried into the build. The leftover PR #356 worktree is unrelated and was not changed.

## Execution checkpoints

Ledger (git-ignored, this machine): `.superpowers/sdd/2026-12-14-sprint-154-adr-status-taxonomy/progress.md`. It holds the baseline inventory, the pre-flight table and rulings R0–R10.

**Checkpoint 1, after Tasks 1–3, at 32f00568:**
- **Baseline at fd01428b:** `node scripts/kg-build.js check` exit 0, 266 warnings, zero ADR_STATUS_* findings. The 109 tracked headers are Implemented 96, Accepted 6, Superseded 5, Proposed 1, Deprecated 1. Six carry `(partial:`, ADR-007 has the leading ✅, and ADR-021 names ADR-022 and ADR-030.
- **Task 1, 74d08a16 + 32f00568:** ADR-111 and its index entry now read Implemented. BUG-113/117 read "fixed in Sprint 153 (ADR-111), deployed 2026-12-13 (#355, v11.127.0)". The phrase "fixed in Sprint 153" is kept because the sprint-152-adr-record gate pins it. Evidence: #355 merged as d1e9ad6f, and master run 49074191058 passed 14/14, including Deploy to Demo. BUG-120–133 still read "not yet deployed": they were not named in the closeout, so the maintainer decides (R9).
- **Task 2:** inventory done. Red tests are folded into Tasks 3–5 (R1).
- **Task 3, 6373cead:** adds `tests/knowledge-graph/adr-status.js` (ADR_LIFECYCLE, readAdrHeaderStatus, normalizeAdrStatus, adrStatusVocabulary) behind the graph, `kg adrs --json` per-file `records` and the generator. Results: root suites 347 passed, 4 skipped; landing suites 216 passed; generator output byte-identical; kg check exit 0. Task review was clean after rulings. The self-successor edge moved to Task 4, and the cli.js duplication to /simplify. The Turbo inputs finding was first deferred to Task 5, but that was wrong: the pre-push hook failed `sprint-122-turbo-test-inputs` on it. It was fixed in 2b1d6792, which adds `docs/ontology.yaml` and `tests/knowledge-graph/adr-status.js` to the `karmyq-landing#build` inputs and names the YAML in the gate. Push #2 (fd01428b..2b1d6792): root suites 2026 passed, 4 skipped. The report-only TDD tiers were red in social-graph, tests, community and request; those failures were already there before this sprint.

**Checkpoint 2, after Tasks 4–5, at 6f82dec3:**
- **Task 4, b3b28b02 + e5ff102f:** `kg check` validates every tracked ADR header before deduplication. That covers duplicate-number files and also tracked ADR files with no number (R10). The helper `adrHeaderDiagnostic` in `documents.js` emits two codes:
  - `ADR_STATUS_HEADER_MISSING` at the title line.
  - `ADR_STATUS_UNKNOWN` at the status line.

  On `check` only, each blocking finding prints `Knowledge graph check failed: <CODE> <path>:<line>` to stderr. Under `GITHUB_ACTIONS` it also prints `::error file=<path>,line=<n>::<CODE> <message>`. The exit code is 1. Index disagreement and every other warning still exit 0. Evidence: 18 suites, 621 passed, 4 skipped. A real-repository red demo (ADR-023 set to "Retired") exited 1 with `ADR_STATUS_UNKNOWN docs/adr/ADR-023-infrastructure-standardization.md:6`; after the restore, the check exited 0. The review found the unnumbered-file path untested; it was fixed in e5ff102f (red shown first) and re-review marked it ADDRESSED.
- **Task 5, c8d77e94 + 6f82dec3:**
  - The docs home and the concepts index show lifecycle labels.
  - Status chips follow the legend order.
  - A `#status-legend` section takes its meanings from the ADR index Status Lifecycle table.
  - ADR detail pages show the badge, the meaning, a partial note and links to successors.
  - `concepts.json` gains index-only `statusDetail`, `statusPartial` and `statusSuccessors` fields plus a top-level `statusLegend`.
  - Per-ADR JSON is byte-identical apart from the ADR-111 source edit.
  - The fix round (6f82dec3) moved successor resolution into one shared `resolveSuccessors` and normalizes each ADR once; re-review marked both findings ADDRESSED.
  - Evidence: root suites 511 passed, 4 skipped; landing suites 291 passed; `tsc` exit 0; the production build passed; with `REQUIRE_LANDING_BUILD=1`, display tests passed 17/17 (5 were red against the old pages).
  - A browser check on the static build showed the chips as 1 Proposed, 5 Accepted, 97 Implemented (6 partial), 5 Superseded and 1 Deprecated. ADR-021 links to ADR-022 and ADR-030, with no nested anchors.
- **Controller fix 95b84a26:** ADR-111's plain-words line now matches its Implemented status. The generated adr-111 page is regenerated in Task 6.
- **Deferred minors** (ledger; Task 8's final review triages them):
  - There is no CRLF or odd-path escaping test.
  - One `sprint-150-kg-graph` assertion checks only that a finding is absent.
  - The display test's `beforeAll` has no timeout.
  - One chip-count assertion matches a substring.
  - `statusDetail` is not rendered.
  - An unresolvable successor gets no fallback.
- **For the maintainer:** ADR-110's header still says Accepted although #354 was deployed. Out of scope; noted only.

**Checkpoint 3, after Tasks 6–7 and /simplify, at 832f9f9c:**
- **Task 6, 7b084601 + 814f160c:** these files now state the one narrow blocking exception:
  - ADR-108: In plain words, decisions 5 and 8, the rejected alternative, and an Amended line.
  - The ADR index and template.
  - The testing guide: command, statuses, examples, remediation and the exit table.
  - `tests/claude.md`, `scripts/claude.md` and `how-karmyq-learns.md`.
  - The gotcha, which keeps its review date (R11: a declarative verify check would be a false-green).

  ADR-065, ADR-075 and ADR-107 still hold. The regenerated pages are adr-108, adr-111 and how-karmyq-learns. The review found the testing guide saying header findings print no summary; the fix round corrected it, and re-review marked it ADDRESSED.
- **Task 7 (verification only), at 814f160c:**
  - The landing build passed.
  - The CI display gate (`REQUIRE_LANDING_BUILD=1`, `landing-production-css` and `sprint-149-adr-plain-display`) passed 33 tests.
  - Root regression: 22 suites, 811 passed, 4 skipped. Landing regression: 11 suites, 284 passed.
  - `kg check` exited 0 with 266 warnings; under `GITHUB_ACTIONS` it exited 0 with no `::error` lines.
  - The branch diff touches no services, packages, infrastructure, workflows or package files, so no CONTEXT, registry, migration or dependency change is due.
  - A branch-wide `feedback:check`, run in a scratch clone soft-reset to bcf71b0c, printed advisories only.
- **/simplify, 4b266eeb + 832f9f9c:** four review angles were deduplicated into 11 behaviour-preserving fixes:
  - one ADR read path for `kg adrs`
  - one header-validation loop
  - a `countOf` successor lookup
  - shared fixture helpers, and `it.each` for the blocking cases
  - a cached status regex
  - removal of the unreachable fallback and of the dead `successorNumbers` export

  Generator output, `kg check`, `kg adrs` (text and JSON), the `GITHUB_ACTIONS` check and `graph.json` are byte-identical before and after. A typed index module was reverted (R16) because a test could not load it.
- **Deferred to the final review:**
  - `testing-guide.md:79` still describes every exit 1 as a single line; it should say operational failures only.
  - ADR-108 decision 5 makes two "one exception" claims.
  - The concept page's sidecar `checked` date is still 2026-12-11.
  - The index-parser vocabulary regex in `documents.js` (R15).

  The final review fixed all four.

**Checkpoint 4, the quality gates and release (Tasks 8–9), at 3a07eb2a:**
- **/code-review (high):** two Important findings were accepted and fixed:
  - CR-1: a successor written with leading zeros (`ADR-0071`) crashed the graph's edge lookup. Numbers now have one canonical key, `adrNumberKey`.
  - CR-2: the partial rule. Partial now means the whole word `partial` or `partially`, after a separator or one `(`, and not followed by amended, superseded, replaced or revised. `Partially implemented` stays partial as the one documented legacy form.

  Five nits were dismissed with reasons, which are in the PR body.
- **/security-review:** no vulnerabilities. It checked workflow-command escaping, path containment, YAML parsing, XSS and dynamic regexes.
- **Final whole-branch review (opus), verdict "with fixes":** it verified that graph nodes and `kg adrs` records agree on all 109 ADRs. One fix wave (b62596dd, 66c5b382) closed all 14 items, and re-review marked every one ADDRESSED:
  - R15 was reversed: the index parser now uses the shared `leadingStatusLabel`.
  - The parity test now also builds the graph.
  - Unnumbered ADR files get `kg adrs` records with `number: null`.
  - The graph numbers files with the shared `adrFileNumber`.
  - Exit-1 wording in the docs is scoped to operational failures.
  - ADR-108 wording, the concept page and its sidecar dates (2026-12-14 / 2027-06-14) were updated.
- **process-reviewer:** code, tests and docs passed. Its two blockers were planned steps: the final full run at the head, and this handoff update. Notes N1 and N2 are fixed in 3a07eb2a. N4 (mentioning the amendment on ADR-108's index line) was skipped, because index text feeds `parseAdrIndex`.
- **Release:** v11.128.0 (e6b74652). origin/master was re-fetched and is still bcf71b0c.
- **Final verification at 3a07eb2a:**
  - `npm test -- --force` exited 0: Turbo 27/27 tasks; root 75 suites, 2068 passed, 4 skipped; landing 291 passed.
  - `bash scripts/pre-commit-check.sh` exited 0 and left the tree clean.
  - The landing type check passed (`tsc` exit 0). The tests workspace `tsc` reports 66 errors, all in `e2e/` and `tdd/` files this branch does not touch.
  - Push #5 (b5ad8901..3a07eb2a) ran the pre-push hook: root 2068 passed, 4 skipped. The TDD tiers are still red in the same four workspaces as before this sprint, and that tier reports only.
- The PR body's Validation ledger lists every row with its SHA, cache state and limitation.

## PR review

- **Round 1 (Codex, at 091b1014): FAIL, 3 P1, 0 notes.** Claude verified all three against the code and fixed them in the round-1 fix commits (2ca9c166 and the commit after it). Each entry gives the rule and its Step 5e sweep.
  1. **P1-1: the tests pinned the current partial ADRs.** Verified. `apps/landing/tests/regression/sprint-154-adr-status-display.test.ts` listed the six partial ADRs (006, 009, 016, 017, 032, 074). It also pinned ADR-006's qualifier and the statuses of ADR-104 and ADR-007. Separately, `tests/regression/sprint-149-adr-plain-display.test.ts` pinned the partial count to 6. Plan Task 5 names only ADR-021 and ADR-023 as examples.
     - **Rule:** a test of the published statuses never names which ADRs hold a status that can still change.
     - **Fix in the landing test:** it now checks two facts that hold for any corpus: only Implemented records are partial, and every successor resolves to an entry in the index. It keeps the plan's ADR-021 and ADR-023 examples, whose statuses are final.
     - **Fix in the built-site gate:** it no longer pins the count. It checks each summary chip against counts taken from `concepts.json`. It checks the page of every partial ADR, not just ADR-006: the marker, the meaning, the legend link and the qualifier text.
     - **Still covered elsewhere:** the partial rule stays pinned on made-up statuses in `sprint-154-adr-status`, and `sprint-154-adr-parity` checks every published entry against its own header.
     - **Sweep:** `git grep` across `tests/regression`, `apps/landing/tests` and `services/*/tests` for status pins and `byNumber` or `entry` calls. The only live pins were the ones cited; every other ADR in a test is made up.
     - **Check added:** none beyond the tests themselves. A check that detects live pins is not feasible.
     - **Gotcha:** extended `docs/gotchas/adr-status-checks-follow-source-headers` and added both test files to its scope.
  2. **P1-2: a missing card passed the page check.** Verified. `badgeProblems` in the sprint-149 test checked only the cards it found.
     - **Rule:** a page check compares the cards it finds with the cards it expects.
     - **Fix:** `badgeProblems` now takes the expected slugs. It reports a missing card, an unexpected card, and a card that is repeated or out of order. The docs home expects the first eight Accepted or Implemented records in index order; the concepts index expects every record. New fixture cases show each report firing.
     - **Sweep:** every predicate in this PR's tests. `legendProblems` walks the legend rows it expects. The ADR-021 and ADR-023 row checks require exactly one card. The successor-link check walks the expected successors. `parityProblems` and `graphParityProblems` compare in both directions. One sibling turned up: the page-text helper `visibleText` kept `<script>` bodies, and Next.js repeats each page's source markdown in an inline script. A qualifier missing from the rendered page could therefore still pass. The helper now drops script and style bodies, and a fixture case shows the difference.
     - **Shown failing on the real build:** each of these injected into `apps/landing/out` turned the gate red, and the clean build passed: a missing card on the docs home, a missing card on the concepts index, a wrong partial count on a chip, and a qualifier removed from the rendered page but left in the script payload.
     - **Gotcha:** the same entry.
  3. **P1-3: the final evidence was not at the pushed head.** Verified. Every final ledger row named 3a07eb2a, and the ledger said the handoff commit needed no re-run. That contradicts Step 5d rule 3 and `review-response`, where a docs-only commit also needs its own evidence.
     - **Rule:** the final ledger rows name the pushed head.
     - **Fix:** this round committed the fixes and this handoff first, ran final verification on the last commit and pushed that same commit. Only then did it edit the PR body, which changes no SHA. Quick Start item 2 now states this order.
     - **Sweep:** Step 5d rule 3 and `review-response` already state the rule. The PR template's *Changes after the tested commit* field invites skipping the re-run; changing its wording is left to the maintainer as out of scope.
     - **Check added:** none. A check is not feasible in the repository, because the ledger lives in the PR body.
- **Round 2 (Codex, at 96d3f27f, P1-only): FAIL, 1 P1, 0 notes.** Claude verified it and fixed it in 5537ff7c; this handoff is in the commit after it.
  1. **P1-4: the partial-page check rejected valid partial ADRs.** Verified. The round 1 check compared each partial ADR page with the normalizer's `statusDetail`. That function's `cleanMarkdown` strips `` ` ``, `_`, `*` and `~`, while the page keeps them. For example, `Implemented (partial: `feature_flag` still pending)` has the detail `featureflag`, but the page shows `feature_flag`. Reproduced on the real pipeline: with `` `feature_flag` `` added to ADR-009's status, the landing build and the 96d3f27f check failed, and the new check passed. ADR-009 was then restored.
     - **Rule:** a rendered-page check takes its expected text from the source markdown rendered by the page's own renderer, never from a normalized projection.
     - **Fix:** the check reads the status line from the markdown the page renders (the generated `meta`), renders it with `apps/landing/scripts/render-markdown.mjs` (through the landing test helper `renderAll`), and requires that text in the page's metadata block, the first markdown block after the title.
     - **Fixture:** it runs the real renderer on an inline-code status that contains an underscore. It shows that the normalizer's detail would not match. It shows that a status line found only in the plain section, only in a script payload, or on a page with no title is reported.
     - **Sweep:** every other built-page check compares with the same field the page renders through React (labels, meanings, successor titles, counts), not with markdown. `statusDetail` is not compared with a rendered page anywhere else (`git grep statusDetail` over `tests/` and `apps/landing/tests`). That grep also turned up two literals left from P1-1's class in the landing test: ADR-023's qualifier wording and the ADR-022 and ADR-030 titles. Those statuses are final, but the text can still be edited, so the test now names only the final facts (021 → 022 and 030; 023 Deprecated) and takes slugs and titles from the index entries.
     - **Gotcha:** the ADR status gotcha now says that `statusDetail` is a cleaned projection.
- **Round 3 (Codex, at d54e12be, P1-only, the last): FAIL, 1 P1, 0 notes.** This hits the hard cap, so there is no round 4. Claude verified the finding; the decision is the maintainer's (Quick Start item 1). Codex did not rerun the suites, type checks, `kg check`, the landing build or integration.
  1. **P1-5: the partial-page check still rejects valid partial ADRs.** Verified with a throwaway probe that ran `readAdrHeaderStatus` and the landing renderer (`apps/landing/scripts/render-markdown.mjs`) on each form below.
     - **Header lookup:** the check finds the status line with its own pattern, `/^\*\*Status(\*\*:|:\*\*)/` (`tests/regression/sprint-149-adr-plain-display.test.ts:205`). The shared parser `readAdrHeaderStatus` (`STATUS_LABEL`, `tests/knowledge-graph/adr-status.js:9`) ignores case and accepts leading spaces and a missing colon. `**status**:`, `**STATUS:**`, an indented `**Status**:` and `**Status** Implemented` all parse and publish as partial. For each of them, the check finds no status line and throws.
     - **Rendering context:** the check renders the status line on its own (`:389`), while the page renders the whole metadata block. A reference link whose definition sits in the same block is allowed (`apps/claude.md` → Links). On the page, `[the work][work]` renders as "the work"; in the check it stays literal, so the check fails.
     - **Reach:** no live ADR uses either form, so the gate is green today. A valid future ADR would turn it red: a false red, not a false green.
     - **Rule broken:** a check takes its expected value from the same parser and the same rendering context as the thing it checks. Round 2 applied the renderer half; the header lookup and the context were missed siblings.
     - **Sweep:** the test's pattern is the only status-header pattern in this PR outside `adr-status.js`. The generator (`scripts/generate-docs.ts:403`), `kg adrs` (`tests/knowledge-graph/adrs.js:41`) and the graph (`tests/knowledge-graph/documents.js:342`) all call `readAdrHeaderStatus`. The only fragment renders are the two in this test: the fixture at `:295` and the live check at `:389`. The other `renderAll` callers (the format gate, split and doc-links tests) render whole sections and predate this PR.
     - **Fix (maintainer option a), written by Codex at the maintainer's direction in `9af29aaa`** *(corrected at archive)*: the display test uses readAdrHeaderStatus for header discovery and compares the metadata text from a whole-block render with the built page. Fixtures cover the four accepted header forms, a same-block reference link, and a changed rendered qualifier. No production parser or renderer changed.
- **Round 3 prompt, for Codex, as sent at d54e12be** (Step 5d, P1-only, the last round). Round 2 was sent from the same template at 96d3f27f:

  ```text
  Review round 3 (the last) of ravichavali/karmyq PR #357 (Sprint 154), branch feature/sprint-154-adr-status-taxonomy at <head>.
  Read-only: make no changes and post no PR comments. Base: bcf71b0c. Diff: git diff bcf71b0c...<head>.
  Confirm the PR head matches <head>. Read the PR Validation ledger: https://github.com/ravichavali/karmyq/pull/357.
  Follow claude.md#setup-when-a-prerequisite-is-missing for missing capabilities and report checks not run
  separately from findings. A read-only review does not certify an unrun gate.
  What this PR may change: the ADR status taxonomy in docs/superpowers/plans/2026-12-14-sprint-154-adr-status-taxonomy.md
  (Tasks 1–9), the Sprint 153 closeout records (ADR-111, BUG-113, BUG-117) and the version bump to v11.128.0.
  Settled maintainer decisions: D1–D3 in docs/superpowers/specs/2026-12-14-sprint-154-adr-status-taxonomy-design.md.
  Round 1 and round 2 findings and their fixes are in the handoff's PR review section and the PR description; do not
  re-raise them unless the fix is wrong. Each fix lists its rule and sweep (Step 5e): check that the sweep covers the
  whole class, and report a missed sibling as a P1. The round 2 fix diff is git diff 96d3f27f...<head>.
  Read the whole diff once and report every P1 this round. Check claims against the code, not other prose. Before
  reporting a P1, search the PR for the same problem and list every instance in it.
  P1 (blocks the merge): a record that states something false about the code; a code change that behaves wrongly;
  a broken test, gate or CI check, or one that passes for the wrong reason; a missing or wrong process step
  (handoff, Validation ledger, version, regenerated pages, docs); a change outside the PR's scope; a secret or
  private detail.
  Note, not a FAIL: accurate wording you would phrase differently; a citation a few lines off; a problem also on
  master in a file the PR does not touch; more-test or restructure ideas; disagreement with a settled decision or
  a proposed severity; historical text dated before a later fix.
  Return PASS unless you find a P1; list notes under the PASS. For a FAIL, list only the P1s, each with file:line
  at the head, the contradicting code or output, and the smallest fix.
  End with one line: PASS or FAIL: <n> P1, then Notes: <n>.
  ```

- **Round 1 prompt, as sent** (kept for the record):

  ```text
  Review round 1 of ravichavali/karmyq PR #357 (Sprint 154), branch feature/sprint-154-adr-status-taxonomy at <head>.
  Read-only: make no changes and post no PR comments. Base: bcf71b0c. Diff: git diff bcf71b0c...<head>.
  Confirm the PR head matches <head>. Read the PR Validation ledger: https://github.com/ravichavali/karmyq/pull/357.
  Follow claude.md#setup-when-a-prerequisite-is-missing for missing capabilities and report checks not run
  separately from findings. A read-only review does not certify an unrun gate.
  What this PR may change: the ADR status taxonomy in docs/superpowers/plans/2026-12-14-sprint-154-adr-status-taxonomy.md
  (Tasks 1–9), the Sprint 153 closeout records (ADR-111, BUG-113, BUG-117) and the version bump to v11.128.0.
  Settled maintainer decisions: D1–D3 in docs/superpowers/specs/2026-12-14-sprint-154-adr-status-taxonomy-design.md.
  Read the whole diff once and report every P1 this round. Check claims against the code, not other prose. Before
  reporting a P1, search the PR for the same problem and list every instance in it.
  P1 (blocks the merge): a record that states something false about the code; a code change that behaves wrongly;
  a broken test, gate or CI check, or one that passes for the wrong reason; a missing or wrong process step
  (handoff, Validation ledger, version, regenerated pages, docs); a change outside the PR's scope; a secret or
  private detail.
  Note, not a FAIL: accurate wording you would phrase differently; a citation a few lines off; a problem also on
  master in a file the PR does not touch; more-test or restructure ideas; disagreement with a settled decision or
  a proposed severity; historical text dated before a later fix.
  Report every finding with its severity, file:line evidence and the smallest fix.
  End with one line: PASS or FAIL: <n> P1, then Notes: <n>.
  ```

## Build notes from planning round 3

1. Keep D1 and D3 synchronized. D1 includes duplicate-number files and D3 includes the ADR-108 plain-words amendment; these are clarifications, not scope changes.
2. Load ontology vocabulary inside the generator function, not at module load. Verify pure-helper imports under landing Jest in docs-generation, sprint-149-adr-format-gate, sprint-149-adr-split and sprint-149-doc-links.
3. Follow the execution-first Quick Start above; planning review is complete.
4. After Task 4, consider replacing the new gotcha's review date with a declarative verify block if a supported check reliably catches the trap.
5. Leave the spec's round-1 Step 5e record (line 61 at 3d499b97) as historical.
