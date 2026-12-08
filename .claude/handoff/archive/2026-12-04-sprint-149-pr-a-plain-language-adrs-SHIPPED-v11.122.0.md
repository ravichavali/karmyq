# Sprint 149 — Plain-Language Decision Records — Handoff

**Date**: 2026-12-04
**Outcome**: **PR A Tasks 1–14 are done.** The final whole-branch review is clean after one fix wave, and the PR is
open as #347. **Codex's review round 1** (2026-12-04) found 4 P2 and 1 P3; all five were CONFIRMED and fixed. Codex's
**round-2 re-review** marked four ADDRESSED. It found P2-3 incomplete and raised two new P2s, all three CONFIRMED and fixed.
The **round-3 re-review** marked all three ADDRESSED and raised one new P2 (the gate compared only a destination
multiset), CONFIRMED and fixed. The **round-4 re-review** (at `e78dc861`) found it ADDRESSED with no new findings, and
the **maintainer authorized the merge** (2026-12-04). The pre-merge check then found GitHub's CI/CD Pipeline **red on
every head since the PR opened** (never checked before; local runs were green). Four failures, all in this PR's
tests, were fixed: see the *Task status* row 'CI fixes before merge'. **Task 15:** admin merge once CI is green on
the head after this handoff commit; the post-merge closeout is in *Next-chat prompt*. Every execution ruling is in
*Rulings (PR A execution)*.
PR A execution started 2026-12-03 (maintainer answered the pending decisions, D10–D12). Spec and two plans (PR A, PR B) are committed on this branch. Codex's round-1
review found 6 issues and its round-2 re-review confirmed all 6 resolved. Round 2 raised one new P2 (a fictional
ADR-055 trim-audit identifier); it was fixed in `2e5f9d0b`. **Codex signed off the plan at `2e5f9d0b`** (round 3,
2026-12-03: no remaining findings; a technical plan sign-off, not implementation validation). After sign-off,
the acronym allowlist and two noise rules were added at the maintainer's request (Task 8 tests; spec → *Pending*).
Sprint 148 shipped as v11.121.0.

> The handoff carries **state between sessions**. It is branch-local, so it can reserve nothing; see
> `.claude/handoff/README.md` → *Parallel development rules* for how contended resources are allocated.

**Sprint goal:** every Karmyq decision record opens in plain words anyone can read; the technical part is trimmed
and folded behind "For builders" on karmyq.org; new records can't ship without the plain part.

---

## Quick Start

1. Read this handoff and [claude.md](../../claude.md). Confirm live state: `git status -sb`, `git fetch origin`,
   `gh pr list`, `git log --oneline origin/master -3`.
2. **PR A is #347.** Codex's review is clean (round 4) and the maintainer authorized the merge. Check
   `gh pr view 347 --json state,mergedAt,mergeCommit` first: if it is MERGED, start the post-merge closeout in
   *Next-chat prompt* (deploy skill, Step 6). If it is still open, CI must be green on its head before the admin merge.
3. Reuse **`agent/claude/sprint-149-planning`** for PR A (it carries the Sprint 148 post-merge records and the
   planning docs). If `origin/master` moved, `git merge origin/master`; never rebase or force-push, never branch
   off local master.
4. Open plan: [`docs/superpowers/plans/2026-12-03-sprint-149-pr-a-plain-language-adrs.md`](../../docs/superpowers/plans/2026-12-03-sprint-149-pr-a-plain-language-adrs.md).
   PR B ([plan](../../docs/superpowers/plans/2026-12-03-sprint-149-pr-b-adr-rewrites.md)) starts only after PR A has
   merged and deployed, on `feature/sprint-149-adr-rewrites` from `origin/master`.
5. Invoke `superpowers:subagent-driven-development` directly (or `superpowers:executing-plans`). There is no
   `/execute-plan` slash command — superpowers removed it as a deprecated stub.
6. Checkpoint: after every group of at most 3 tasks, and before starting any long-running suite or subagent
   review, commit and update this handoff's task status (task, state, SHA, evidence) and say what you are waiting
   on. A mid-sprint pickup reads this handoff, never `git log`.

**Next unchecked task**: PR A Task 15, merge and deploy (authorized 2026-12-04; admin merge after CI is green), then
the post-merge closeout. PR B follows the deploy.

---

## Ownership and base

| Field | Value |
|---|---|
| **Branch** | `agent/claude/sprint-149-planning`, tracking `origin/agent/claude/sprint-149-planning`. PR A is pushed with hooks, and it is open as **[#347](https://github.com/ravichavali/karmyq/pull/347)** |
| **Base** | `origin/master` at `d800110ce4f173b8eab0a150eed00ec63717fbe5` (fetched 2026-12-03). This is also PR A's pre-trim SHA |
| **Active editor** | Claude: planning author and executor of PR A (execution ownership confirmed in Codex's round-1 review, 2026-12-03) |
| **Reviewer role** | The non-author agent reviews the plan, then the PR |
| **Owned paths** | `.claude/handoff/`, `docs/superpowers/{specs,plans}/2026-12-03-sprint-149-*`, plus every path in PR A's File Map once execution starts |
| **Shared resources** | **v11.122.0** allocated to PR A (maintainer). **ADR-107** taken by this sprint (single-stream rule). PR B's version is not allocated. No dependency, demo-data or master operation is authorized |

## Links

- **Spec**: [`docs/superpowers/specs/2026-12-03-sprint-149-plain-language-adrs-design.md`](../../docs/superpowers/specs/2026-12-03-sprint-149-plain-language-adrs-design.md)
- **PR A plan**: [`2026-12-03-sprint-149-pr-a-plain-language-adrs.md`](../../docs/superpowers/plans/2026-12-03-sprint-149-pr-a-plain-language-adrs.md) (15 tasks)
- **PR B plan**: [`2026-12-03-sprint-149-pr-b-adr-rewrites.md`](../../docs/superpowers/plans/2026-12-03-sprint-149-pr-b-adr-rewrites.md) (12 tasks, 4 batches)
- **Rewrite ledger** (created in PR A Task 10): `docs/superpowers/plans/2026-12-03-sprint-149-adr-rewrite-ledger.md`
- **Sprint 148 shipped record**: [archive](archive/2026-12-03-sprint-148-invitation-codes-SHIPPED-v11.121.0.md)
- **Initiatives and sequence**: `docs/IDEAS.md`, 2026-12-03 entries

## Multi-sprint arc

Approved order (`docs/IDEAS.md`, "Sequence for the 2026-12-03 initiatives"): **149 Plain-language ADRs** (this) →
Knowledge graph A → B → C → (proposed) site review + shared tokens → karmyq.org redesign → community skins →
belonging-graph redesign. This sprint changes two things in that entry (PR A Task 12 records them): Knowledge
graph B no longer adds plain summaries (149 does all 104), and the muted-text contrast fix ships now.

## Decisions (maintainer, 2026-12-03)

| # | Decision |
|---|---|
| D1 | All 104 ADRs get a plain-words opening |
| D2 | Plain opening **and** trimmed technical body |
| D3 | karmyq.org shows plain words first; "For builders" folded |
| D4 | Blocking shape gate for new ADRs (107+); warn-only readability check |
| D5 | Bundled in PR A: app muted-text contrast, landing docs-page contrast, BUG-114, BUG-054 |
| D6 | 2 PRs: PR A = mechanism + bundled fixes + 12 ADRs (054, 063, 081, 083, 082, 105, 065, 075, 076, 017, 018, 088); PR B = other 92 in 4 batches, one chat per batch, one merge |
| D7 | BUG-114 honest minimum: rollback point recorded before CI's reset; honest failure text; false claims removed |
| D8 | Trim keeps every decision, its numbering, constraints, amendments, rejected alternatives and status; cuts repetition, logs, CI-run lists and SQL that lives in migrations; links the full earlier text by commit |
| D9 | `--color-text-muted` → brown-800 `#714a38`; `--color-text-subtle` → brown-700 `#8b5b3f` |

| D10 | Readability check flags sentences over **25 words** (confirmed as the default) |
| D11 | Acronym allowlist `OK/US/UK/PDF/FAQ/ASAP/ID/TBD/RSVP` **plus `ADR`**, with the emphasis and filename rules (maintainer chose to add `ADR`; spec and Task 8 updated) |
| D12 | Plain-section length: 100–250 words target, **300** hard cap in the blocking gate (confirmed as the default) |

D10–D12 were the *Pending* items, answered by the maintainer at the start of the execution chat (2026-12-03). The
allowlist had been widened earlier that day at the maintainer's request, from a measured inventory of
`docs/concepts/`, `docs/guides/` and the ADRs. Codex signed off the defaults (round 3); it has not seen the `ADR`
addition or the allowlist widening (`2e5f9d0b..HEAD`); the maintainer started execution without that check.

## Critical implementation notes (verbatim from the spec)

1. **`ignore-scripts=true` kills every `pre*`/`post*` npm script** (`.npmrc`, ADR-061), locally and in CI. Never
   re-add a `prebuild`; the `build` script calls `generate-docs` itself (BUG-054).
2. **A red test in `apps/landing/tests/tdd/` fails `npm test` and the pre-push hook**: the landing jest
   `testMatch` is `**/tests/**/*.test.ts` (`apps/landing/jest.config.js`), so it runs the tdd tier. Write it red,
   implement, and go green before any push. The frontend runs `tests/unit` + `tests/regression` only.
3. **Root `tests/tdd/` never promotes or blocks** (`tests/claude.md:25-30`). Gates for root scripts go straight
   into `tests/regression/` or `tests/unit/`. Workspace tdd tests move to `regression/` with `git mv` once green.
   Never run the promoter, which sweeps unrelated files.
4. **`apps/landing/src/data/docs/` is gitignored but tracked.** Regenerate, then `git add -f` the changed concept
   JSON, and restore `build.json`'s SHA/date churn. After BUG-054 the deployed site no longer depends on the
   committed copy, but the copy stays truthful.
5. **ADR-107's slug must be added to `ADR_GROUPS`** or the doc-context drift gate fails (`apps/claude.md:61-65`).
6. **Decision numbers and `§N` markers never change.** Other docs cite them (at least 16: that is what a pattern search for `ADR-NNN decision|§|section…` found on 2026-12-03, e.g.
   "ADR-106 decision 10" ×6, "ADR-103 §1/§2"). A trim may shorten an item's text, never renumber or drop it.
7. **ADR filenames and titles never change.** They are the slug, the nav label, the README index text and the
   citation identifier.
8. **Demoting `##` to `###` under *For builders* is link-safe**: no tracked file links to an anchor inside an ADR
   (0 matches on 2026-12-03). Re-run that search before PR B's final batch.
9. **Verify the pre-trim SHA before editing**: `git diff --quiet <sha> HEAD -- <file>` must succeed. For PR A the
   SHA is `d800110ce4f173b8eab0a150eed00ec63717fbe5`.
10. **Record the rollback point inline in `ci.yml`, before the reset.** The host runs the old commit's files at that
    moment; a new helper script would not exist on the first deploy after merge.
11. **The rollback point must survive `deploy.sh`'s re-exec** (`:86-93`) as exported `DEPLOY_ROLLBACK_POINT`. The
    merge deploy *will* re-exec, because `deploy.sh` changes in this PR and `PREVIOUS_COMMIT` now differs from
    `COMMIT`.
12. **BUG-114 and BUG-054 are proven live only at merge**: the deploy log's rollback-point line shows the previous
    master SHA, and the docs BuildStamp on karmyq.org shows the merge commit's SHA.
13. **The display gate is false-green unless CI builds first**: extend `ci.yml`'s `build-landing` step that sets
    `REQUIRE_LANDING_BUILD=1` to run `sprint-149-adr-plain-display` too, with `--testPathPatterns` (plural).
14. **Contrast gates resolve colours through the app's own CSS** and fail closed on anything unresolvable. Replace
    unresolvable classes in scope; never allowlist them.
15. **Plain words must not overstate status.** Accepted is not "in place"; a partly superseded ADR says which part
    changed and links the successor.
16. **License gate**: plain words that mention licensing can trip
    `tests/regression/sprint-123-license-consistency-gate.test.ts`. Run it after any such ADR (ADR-092 in PR B).
17. **Windows Bash tool**: code containing backslashes, regexes, `$` or apostrophes goes into files written with
    the editor tool, never inline `node -e`, heredocs or `sed`.
18. **Readability check, trim audit and the display test are advisory or skip locally.** Only the format gate,
    the contrast gates, the split test, the build-script test and the rollback test block.
19. **No `npx` for a build step that runs on every deploy.** Call the installed `tsx` binary so a missing one fails
    closed. Prove the resolution in a scratch package; never execute a downloaded tarball.
20. **Changing the landing `build` script breaks an existing blocking pin** (`landing-production-css.test.ts:165`,
    `^next build\b`). Update the pin in the same task to check the `next build` segment for `--webpack`; don't
    weaken it to a substring match on the whole script.
21. **Markdown structure is judged by the renderer, not by regexes.** react-markdown + remark-gfm render tilde
    fences and indented code blocks as `<pre>`, a table without outer pipes as `<table>`, and a setext underline as
    `<h2>`; a line-regex gate misses all four (reproduced 2026-12-03). The format gate renders through
    `apps/landing/scripts/render-markdown.mjs` (same imports and plugins as `MarkdownContent.tsx`) in a child
    `node` process, because Jest's module loader cannot load these ESM packages.
22. **The rollback capture must abort the reset on failure.** The remote heredoc has no `set -e`; guard the capture
    explicitly and test the failure path.

## Task status

| Plan | Task | State | SHA / evidence |
|---|---|---|---|
| Planning | Spec + PR A plan + PR B plan + handoff | done; reviewed and signed off (rows below) | `59582a00` |
| Planning | Step 5b self-audit (inline; no schema, migration, dependency or security-gate task, so no reviewer subagent) | done | 5 findings fixed: 2 stale line ranges (`ci.yml` Pre-deploy, Notify), an unverified ADR-031/022 supersession claim marked UNVERIFIED, an incorrect status-drift claim (ADR-008 and 7 `**Status:**` variants parse fine) corrected; 1 design gap closed (stale rollback-point file ignored after 60 min). All cited `file:line`s re-read |
| Planning | Codex plan review, round 1 (of `59582a00`) | 6 findings, all CONFIRMED and fixed | P1: Task 4 updates the `landing-production-css.test.ts:162-168` bundler pin (segment check, fixtures). P2: contrast scan reads every string literal (maps, ternaries, `adrStatus.ts`), with discovery proved by injection into real-file copies. P2: trim audit keys identifiers by section path and covers the forms in use (inventory: `### <n>.` ×29, `1. **` ×50, amendment ×15, alternative ×64, `§N` ×12, `### D<n>` ×1), using real-source fixtures plus a live tripwire. P2: rollback capture guarded (`\|\| { …; exit 1; }`) with failure-path tests. P2: the format gate moves to `apps/landing` and is judged by the real renderer; the reproduction also found **setext headings** slip past regexes. P3: gotcha review-date step removed (sidecar uses `verify`) |
| Planning | Codex plan review, round 2 (of `8859c083`) | all 6 round-1 findings confirmed resolved; 1 new P2, CONFIRMED and fixed | P2: Task 8 expected `context › sprint 142 amendment … › 1`, but ADR-055's amendments hold no numbered items (`ADR-055:14-84`; its `### 1.`–`### 4.` start at `:85`). ADR-055 now covers amendment headings plus `decision › 1`–`4` only. A verified source, ADR-030 excerpt `:46-121` (`### 1.` at `:48`; a `1.` list inside `### 2. Starter Templates` at `:114,118`), plus a synthetic sibling fixture, shows two sections each numbering from 1. The live tripwire asserts only keys the real file contains. Self-found while fixing: section paths keyed on heading text would let a PR B rename of ADR-030's "Starter Templates" heading break the tripwire. A numbered or `D<n>` heading now enters the path as its identifier (`decision › 2 › 1`), with a rename case added. Spec text (New Concepts → Trim audit; Gates row) corrected to match. Codex's note that the renderer was proven only in a plain `node` child is now a Task 2 verification step (Jest on Windows, then CI's Linux run) |
| Planning | Codex focused check, round 3 (of `2e5f9d0b`, scope `8859c083..2e5f9d0b`) | **signed off**, no findings | Task 8 uses only identifiers present in ADR-055 and ADR-030 (both match `d800110c`); the numbered-heading path rule keeps keys distinct and survives heading-text changes; the spec agrees with Task 8; Task 2 requires the renderer-under-Jest proof, which stays implementation work. Codex supports the three pending defaults |
| Planning | Acronym allowlist check (maintainer request, after sign-off) | done | Inventory of the planned rule over `docs/concepts/` (34), `docs/guides/` (31) and the 104 ADRs. Added `ASAP`, `ID`, `TBD`, `RSVP` (on-screen labels or everyday words), plus an emphasis rule (`NOT`, `NEVER`) and a filename rule (`CLAUDE.md`) with paired positives (`API` beside `api.ts` still flagged). `ADR` is deliberately not allowed. What is still flagged is real acronyms or place names (PDX, NW6) |
| Execution | Maintainer answers *Pending* (D10–D12) | done | 25 words and 100–250/300 confirmed; `ADR` added to the allowlist → spec *Decisions* and plan Task 8 test list updated |
| PR A | 1 — live state + baseline + gotchas | done | Baseline at `04453a56`: `npm test` exit 0, Turbo 27/27 successful (**26 cached**, so a cache-backed baseline), 0 failed suites, tree clean afterwards (landing cached, no docs churn). Live state 2026-12-03: `origin/master` still `d800110c` (no merge needed); `gh pr list` empty; all 12 PR A ADRs match the pre-trim SHA (`git diff --quiet`); gotcha-check named 5 (ADR-059 audit evidence, demo-host scripts, landing docs generated, license gate phrases, Node 24 floor), all read. SDD pre-flight scan clean, 3 rulings (ledger under `.superpowers/sdd/`) |
| PR A | 2 — format gate, template, ADR-107 | done; task review **Approved** (0 Critical/Important) | `55c57464`. RED: in-scope set empty before ADR-107; GREEN 25/25, re-run by the controller (exit 0). **Renderer under Jest on Windows: proven** — `renderAll` throws on non-zero `spawnSync` status, empty stdout or a missing id, and the suite ran; tilde fence and indented code → `plain section renders a <pre> (code block)`, pipeless table → `plain section renders a <table>`, setext → `<h2> headings must be exactly [In plain words, For builders], found [In plain words, A setext title, For builders]`. CI Linux run is the second host (at PR). License gate 27/27, drift gate 41/41, `next16-typecheck-scope` green, `npm test` exit 0. ADR-107 plain section 178 words. `CONVERTED` takes ids (`'ADR-083'`); plan R7 corrected to match |
| PR A | 3 — generator split and descriptions | done; review clean after 1 fix round | `118694ef`, `cd0340ca`, `377cfb7e`. `splitAdr` exported; `main()` guarded by `require.main === module` (`npm run generate-docs` still runs it). Split test red → 10/10, including a real-file test over every ADR. **0 of 105** index descriptions are `---`, start with `>` or `**`, or run under 30 chars (was 32). Rulings: the `concepts.json` index carries `description` only, with no `plain`/`builders`, because nothing reads them there and they would double every PR B diff (41.7 KB vs 52.2 KB); 5 concept JSONs master was missing are now tracked (adr-091/095/096/097, how-karmyq-learns); descriptions skip rules, blockquote notes and wrapped metadata. Format gate 25/25, drift gate 41/41 |
| PR A | Checkpoint 1–3 | done | `npm test` at `6157c735`: exit 0, Turbo 27/27 (24 cached; landing ran fresh, 100 tests). Generator churn outside `concepts*` restored. Deploy-path read for Task 4: `deploy.sh` runs `npm ci` at `:101` **before** sourcing `.env.demo` (`NODE_ENV=production`) at `:118-119`, and runs jest integration tests on the host (`:353`), so the root devDependency `tsx` is very likely installed there. That stays UNVERIFIED until the merge deploy's step-7 log (spec) |
| PR A | 4 — landing build regenerates docs (BUG-054) | done; task review **Approved** | `e637551c`. **Scratch proof (Windows):** `npm run <s> --workspace=<ws>` finds the root `node_modules/.bin` shim; with the shim removed the run fails "not recognized", exit 1, and downloads nothing, so `generate-docs` is now `tsx ../../scripts/generate-docs.ts` (no fallback needed). `build` = `npm run generate-docs && next build --webpack`; `prebuild` deleted. Build-script test red (3) → 4/4. `landing-production-css` pin rewritten to `nextBuildSegment`: the old pin was red against the new script, now 16/16. Local `npm run build` exit 0, `build.json` `commitSha` = `9b550891` = HEAD. CI `build-landing` "Verify docs output" now fails unless `commitSha` = HEAD; **Linux resolution is proven only by that CI step (pending, at PR)**. `npm test` exit 0. Now-false prose for Task 12: `scripts/claude.md:54`, `scripts/generate-docs.ts:8-9`, `sprint-123-license-consistency-gate.test.ts:121` |
| PR A | 5 — ADR page display, index copy, display gate | done; review clean after 1 fix round | `216becc1`, `b7746838`. A converted ADR page renders plain words, then a closed `<details class="adr-builders">` with the summary "For builders: the full technical record". Display gate (`tests/regression/sprint-149-adr-plain-display.test.ts`) was red against the old build ("no `<details>`"), and with `REQUIRE_LANDING_BUILD=1` it passes 24/24 alongside `landing-production-css`. It skips locally without a build and fails when the variable is set but no build exists. CI's `build-landing` CSS step now runs both with `--testPathPatterns`. Shared `adrStatus.ts` badges replace both inline maps. **Ruling T5-b:** the index intro says the plain-words rewrite is *in progress* (45 words), because PR A deploys with 13 of 105 converted; PR B's Task 9 restores the "every record" wording (added to the PR B plan). The display test points at ADR-107, so **Task 10 repoints its slug and both sentences at ADR-083**. `npm test` exit 0 (5m11s) |
| PR A | 6 — landing docs contrast gate and fixes | done; task review **Approved** | `c4435236`. Gate `apps/landing/tests/tdd/sprint-149-docs-contrast.test.ts`: it parses the live landing `@theme`, reads every string literal through the TS parser (maps, ternaries, template parts) plus `.docs-prose` `@apply` lines, and fails closed on unresolvable classes. **RED: 154 violations** (37 unresolvable: default-palette badges, `/50` opacity); **GREEN 18/18**, re-run by the controller. Discovery proof: injections (a) map, (b) ternary, (c) className, (d) `@apply` are each reported at their copied real file. Fixture brown-500 on warmWhite = 3.21, computed from the real hex. All four `adrStatus` pairs pass. Pairing rule T6-a: a variant text class pairs with the same-variant background, else the base background, else each docs surface. **Human visual check for the PR:** DELETE and `critical` badges became solid dark orange because the palette has no red or blue; GET is teal |
| PR A | Checkpoint 4–6 | done | `npm test` at `c4435236`: exit 0, Turbo 27/27 (5m03s, implementer's run; nothing changed since). Churn restored |
| PR A | 7 — app muted-text tokens | done; task review **Approved** | `1d04d7b5`. D9 applied (`#714a38` / `#8b5b3f`). `apps/frontend/tests/regression/sprint-149-text-contrast.test.ts` was red (muted on cream 3.10), now green 30/30. Muted 7.22 and subtle 5.40 on cream; lowest pair subtle on border-light 4.80. Frontend unit 62 + regression 758. **Human visual check deferred to the demo site after deploy** (ruling T7-a, no local backend); muted text (7.22) now sits nearer body text (9.05) |
| PR A | 8 — readability check and trim audit | done; task review **Approved** | `21c18257`, `58d17f1f`, `43808ba4`. `scripts/readability-check.js` (D10 at 25 words; D11 allowlist plus `ADR`, whole-token, emphasis and filename rules; the CLI always exits 0) and `scripts/adr-trim-audit.js` (section-path keys; argv-only `git show`; exits 0). `npm run docs:readability`; `feedback-loop.js` gains an advisory readability block. Unit tests were red, now 79 green across 3 suites (with `feedback-loop-skip-detect`). Fixtures are frozen from `d800110c`; the controller verified every line against the source. Live tripwire (ADR-081/103/055/030) passes 5/5. ADR-107: no readability findings (178 words, longest sentence 21). `npm test` exit 0 |
| PR A | 9 — BUG-114 rollback point | done; task review **Approved** | `fd8150d0`, `bc1e809a`, `e5730ef9`, `05e12b84`. `ci.yml` Pre-deploy cleanup writes `~/.karmyq-deploy-rollback-point` **before** `git fetch`/`reset`, with its own `\|\| { …; exit 1; }`. `scripts/lib/deploy-rollback-point.sh` `read_rollback_point` (exported, called as a statement, stale after 60 min, validated as a commit). `deploy.sh` logs `Rollback point: <sha>`. All failure text is honest ("No automatic rollback ran…"). **Ruling T9-a:** the migration-failure path's `git checkout "$PREVIOUS_COMMIT"` was removed. It was a silent no-op while CI's reset made PREVIOUS = COMMIT, and fixing BUG-114 would have made it an undesigned automatic rollback; a static test now blocks it. Test `tests/regression/sprint-149-deploy-rollback-point.test.ts` was red 10 failed, now 13/13. It runs the **real** heredoc in an OS-temp sandbox behind safety rails (cwd and `HOME` in the sandbox, `GIT_CEILING_DIRECTORIES`, `uname` and GNU `find` asserted, real-repo HEAD/branch/status tripwire unchanged on every run). Side effects now live: the "Already at latest commit" log is accurate, and the `deploy.sh` re-exec fires on the merge deploy (critical note 11). **Task 12 owes** the `scripts/claude.md` manual re-exec edge note |
| PR A | Checkpoint 7–9 | done | `npm test` at `e028cb8a`: exit 0, Turbo 27/27 (26 cached, 3m14s); root regression 54 suites / 1140 tests. The sandbox rollback test left the real repo's HEAD, branch and status unchanged |
| PR A | 10 — rewrite ADR-054, 063, 081, 083 | done; R10 fidelity review clean after 1 fix round | `417a859b`, `786b9173`, `086af9f7`. Rewrite ledger `docs/superpowers/plans/2026-12-03-sprint-149-adr-rewrite-ledger.md` created. Plain words: 054 190, 063 192, 081 184, 083 205; audit none missing for all four; readability no findings. R10 caught 2 Important fidelity errors, both fixed: 054 now says it holds only **in part** (ADR-056 replaced the fixed half-life), and 063 retired **two** of three renderers. Five smaller accuracy fixes, including that ADR-083 is only Accepted, so it is not described as "now used". `CONVERTED` = 054/063/081/083. The display test now points at ADR-083 (24/24 after a build). **Task 12 owes:** `docs/adr/README.md:128` lists ADR-081 as Proposed, though it is Implemented (Ruling T10-c) |
| PR A | 10b — relative doc links resolve on the site (**BUG-115**, added by Ruling T10-b) | done; review clean after 1 fix round | `8d99dff5`, `272488d9`, `6e9e25a8`, `f7d17d40`. **Scope expansion, for the PR body:** about 227 relative `.md` links in ADRs, guides and service docs rendered as dead hrefs on the landing site. The bug predates this sprint, but PR A's plain words must link the ADRs that amended them. `scripts/generate-docs.ts` `rewriteDocLinks` maps ADR targets to `/docs/concepts/<slug>`, guides, services and architecture to their pages, bare site slugs (11 links) to their pages, and everything else to a GitHub blob on master. Code fences and code spans are skipped. Test `apps/landing/tests/tdd/sprint-149-doc-links.test.ts` (31) renders every real source through the real renderer. Every blob target must exist, or be in the exact-set fixture `apps/landing/tests/tdd/fixtures/sprint-149-known-dead-doc-links.json`: **25 pre-existing dead source links, not fixed in PR A**, recorded in BUG-115. The built ADR-063 page links `/docs/concepts/adr-083-…`. **Trap found:** landing jest compiles to ES5, so `[...set]` is silently `[]`; this is a gotcha for Task 12. **Task 13** must move the `fixtures/` directory with the tests |
| PR A | 11 — rewrite 8 ADRs (split by Ruling T11-a into 11a: 082, 105, 065, 075 and 11b: 076, 017, 018, 088) | done; each half's R10 fidelity review was clean after 1 fix round | **11a** `62b6ad7c`, `402cbf96`, `1e8eb8af`. R10 struck an invented "why" in ADR-082: the record never says people help more freely when nobody ranks them. It also hedged ADR-075/065, since ADR-076 is only Accepted and "decided to add" a join form rather than replacing the email step. Six smaller fixes. **11b** `46b4ac02`, `97b1429c`, `3950f2fb`. ADR-088 now says one of its two named gaps is fixed (BUG-034) and one is open (BUG-033). ADR-018's planned `split_proposals` SQL was restored **byte-identical**, because D8 cuts only SQL that lives in a migration. The new pointer is `20260527-fission.sql`. The 11b commit also carried two wording fixes for ADR-105/075. All 12 ADRs show audit none missing. ~~The whole-directory `docs:readability` reports 0 findings~~. **Corrected by
review P3-5:** a directory argument was skipped silently, so that run checked nothing. After the fix, the 13
converted ADRs show 0 findings in 13 files, and all of `docs/adr` 0 in 107. The audit's "none missing" was
re-run after review P2-2 widened it to `**1. label**`: still none missing for all 12. No license wording, so that gate is n/a. The known-dead-link fixture is unchanged |
| PR A | Checkpoint 10–11 | done | `npm test` at `3950f2fb`: exit 0, Turbo 27/27 (24 cached, 4m59s); landing 11 suites / 165, root regression 54 / 1140. HEAD unchanged; generator churn restored |
| PR A | 12 — docs, records, version 11.122.0 | done; task review **Approved** (0 Critical/Important, 6 Minor deferred to the final review) | `7175e8c6`, `3067b877`. Changes: `README` Format section; the README index now matches each record's own Status for all 13 converted ADRs (081 and 082 → Implemented); `claude.md` *Docs feedback loop* gains the ADR-template rule; *Deployment* now reads "rollback point recorded; no automatic rollback (BUG-114)". `apps/claude.md` and `scripts/claude.md` cover the ADR shape, the build running `generate-docs`, the doc-link rule, the two new scripts, and `lib/deploy-rollback-point.sh` with its manual re-exec edge. Stale "prebuild" prose is fixed everywhere it is live (`scripts/claude.md`, `generate-docs.ts`, `apps/claude.md`, `apps/frontend/CONTEXT.md`, `BUGS.md`, the gotcha); history is left alone. New gotcha `landing-jest-compiles-to-es5-so-set-spread-is-empty`. `GITHUB_ACTIONS_SETUP.md` is honest about rollback. `BUGS.md`: BUG-054/114/115 "fixed on this branch, pending deploy proof", with proofs to collect. IDEAS updated. **v11.122.0**: the `package-lock.json` diff is exactly 2 lines. `npm test` exit 0; gotcha-check clean (16) |
| PR A | 13 — SDLC gates | done (each gate's findings resolved or dismissed with a reason; all go in the PR body) | **Testing:** the 5 landing sprint-149 suites and their fixture moved tdd → regression (`0e3b2cff`, `git mv`); 10 suites / 158 pass. Red evidence is per task in this table, plus the review round (`41cfa469` red → `cfb2ae53`). **`/simplify`** (4 parallel reviewers; 38 findings): 13 applied in `6969f614`, behaviour-preserving, with generated docs byte-identical except 2 intended `/about/memory` → `https://karmyq.com/about/memory` lines (ADR-065: karmyq.com is the app). Shared `scripts/lib/markdown-fences.js`, one link rewrite per ADR, precomputed slug sets, shared landing render helper and `methodColors.ts`. 19 dismissed or follow-ups with reasons. **`/code-review high`** (8 findings): **CR-1 Important**: converted ADR pages dropped the metadata block *and amendment notices* (spec `:168` says they stay above the plain section). `splitAdr` now returns `meta` and the page renders it first. **CR-2 Important**: 7 index descriptions were metadata (`**Status:**` form); fixed. CR-4: one status colour map. CR-5: rollback-point wording is "the commit the host was on before this run; it may be a failed deploy". CR-6: remaining auto-rollback claims fixed (deploy skill, handoff README, an ADR-101 bracketed correction). CR-7: AGENTS.md ADR rule. CR-3 (fence-aware split) and CR-8 (anchors need `rehype-slug`, a new dependency) dismissed (Ruling T13-a). Commits `41cfa469`, `cfb2ae53`, `ad26b152`. **`/security-review`**: 0 findings at ≥ 0.8 confidence; all 5 plan focus areas checked safe. **process-reviewer**: no code defects. It found stale tracked generated copies, fixed in `2d235b90`; the same-HEAD validation and this handoff are Task 14 |
| PR A | 14 — final review, validation, PR | final review **clean after one fix wave**; validation, push and PR below | **Final whole-branch review (opus):** Critical 0, Important 1, Minor 6. **I-1:** the BUG-115 real-file test looped with `for…of` over Sets, which runs zero times under landing jest's ES5 target. So **0 of 34 concept pages and 0 of 10 service CONTEXT files were checked**, and the floors passed on ADRs and guides alone. **Fix wave** (Ruling T14-a): `f7d0d61f` red exact-source-count tests (0 vs 34, 0 vs 10) and a reverse-scope check in the format gate (an ADR with `## In plain words` must be in scope). `9bf4c145` changed the loops to `Array.from` and swept the generator and helpers. The corrected gate found **15 more pre-existing dead links** (14 in request-service CONTEXT, 1 in social-graph-service CONTEXT), so the known-dead fixture is now **39** entries. It also corrected BUG-115 and `apps/claude.md`, and fixed `sprint-95-routes.test.ts:148,155`. `ee67d629`: the ES5 gotcha's cause (`apps/landing/tsconfig.json` `target: es5`, merged by ts-jest) and its `verify` pin on that file; `GITHUB_ACTIONS_SETUP.md:123` now says a failed integration test leaves the deploy standing; doubled parentheses in `deploy.sh:65`; 9 dated IDEAS follow-ups (M-3 CI name-based test selection among them). M-5 (BUG-115 missing from *Fixed by PR A*) is fixed in this handoff. **Re-review:** all items addressed, no new breakage. **Merge-deploy risk: low**: the host has `tsx` (its `npm ci` installs 1,710 packages; Node v20.20.2). `generate-docs.ts` was unchanged by the fix wave. **Same-HEAD validation at `5543eb19` (the tested head):**
- `pre-commit-check`: run 1 hit the documented `build.json` churn; after restoring it, run 2 exited 0;
- root `npm test --workspace=tests`: unit 12 / 172, regression 54 / 1141;
- landing `npx jest tests --no-cache`: 11 / 172;
- frontend contrast `--no-cache`: 30 / 30;
- landing build: exit 0, with `build.json` `commitSha` = `5543eb19`;
- `REQUIRE_LANDING_BUILD=1` display + CSS gates: 25 / 25;
- `tsc` for landing and frontend: exit 0;
- `bash -n`: exit 0;
- `feedback:check` over the branch diff: advisory only.

**Pushed with hooks** (251 s): unit + regression passed, Turbo 27/27 (26 cached; the root regression ran fresh). The
TDD tier reported 4 workspaces red; that tier does not block, and this branch touches no `tdd/` file. **PR
[#347](https://github.com/ravichavali/karmyq/pull/347) is open**; its body carries the full validation ledger. The
only later commit is this docs-only handoff update |
| PR A | Codex review of #347, round 1 (2026-12-04) | 5 findings (4 P2, 1 P3), all CONFIRMED and fixed; scoped re-review pending | Codex found no fidelity loss or status overstatement in the 12 ADRs, no defect in the rollback failure path, D11 as approved, and all 39 dead links pre-existing. **P2-1** (Turbo replayed stale landing passes; reproduced: ADR-083 broken, Turbo said 11 passed, the gate failed): `karmyq-landing#test` is `cache: false`, and `karmyq-landing#build` hashes the generator's root sources via `$TURBO_ROOT$`. Proof: the same break now shows `cache bypass` and 1 failed. `sprint-122-turbo-test-inputs` checks both against Turbo's dry run (red with the old `turbo.json`: 2 failed) (`0cc173d3`). **Follow-up:** uncached, the `docs-generation` test rewrote the tracked `build.json` (wall-clock `generatedAt`) on every run, so `pre-commit-check` failed twice in a row. It now generates into a scratch directory (`KARMYQ_DOCS_OUT_DIR`) and asserts the tracked copy is untouched; red 22 failed, now 22/22 (`fd94c619`). **P2-2** (the trim audit missed `**1. label**`; 12 ADRs and 52 lines use it, 063 and 018 among PR A's): pattern widened; frozen ADR-063 fixture plus a decision-3 deletion test, red 2 then 30/30; all 12 ADRs still none missing (`adf269cf`, `257c25ee`). **P2-3** (reference links split across sections; latent, since no ADR uses them today): `splitAdr` copies one-line definitions into each section that lacks them; red 2 then 17/17, rendered per section through the real renderer; tracked docs byte-identical (`aae26ef3`, `89121d5a`). **Replaced in round 2** (next row): the copy missed multi-line definitions and invented links from paragraph text. **P2-4** (hover/focus background-only states unchecked): per-state pairing; red under the old logic 2 then 20/20, including a real-file injection (f) (`1f62a367`). **P3-5** (directory arguments checked nothing): directories expand, the summary names the file count, and a run that matched nothing says "nothing checked"; red 2 then 54/54 (`fdc73bbc`, `a7023b1d`). **Same-HEAD validation at `fd94c619`:** `pre-commit-check` failed once (expected: the landing build re-ran because `generate-docs.ts` changed), then passed after restoring `build.json`; landing `tsc` exit 0; landing build plus `REQUIRE_LANDING_BUILD=1` display and CSS gates 25/25 at `a7023b1d` |
| PR A | Codex re-review of #347, round 2 (2026-12-04, `e587604a..fa8fb03a`) | P2-1, P2-2, P2-4, P3-5 ADDRESSED; P2-3 NOT ADDRESSED plus 2 new P2s, all 3 CONFIRMED and fixed; round 3 marked all 3 ADDRESSED | Red tests `fe9888b4` (three landing suites: 11 failed, 77 passed), fix `a6e63210` (88/88). **P2-3** (multi-line definitions `[ref]:` + next-line destination were not carried) and **new P2-b** (a paragraph continuation line `[ref]: url` was copied as a real definition, turning literal `[text][ref]` into a link): the copy is removed (Ruling R2-a). `splitAdr` returns each section exactly as written. The blocking format gate renders each converted ADR whole and as the page's three sections, and fails when the link `href`/`src` multisets differ. Fixtures: one-line and multi-line definitions in another section fail ("lost [https://example.org/rec]"); a same-section definition passes; paragraph text passes and plain renders no `<a`. Real-record proof: a multi-line definition injected into ADR-107's builders, used in plain, fails the gate ("lost [https://example.org/injected-target]"), then restored. Regenerating the tracked docs changed only `build.json`, so no published page relied on the copy. **New P2-a** (`KARMYQ_DOCS_OUT_DIR=.` would be deleted recursively): `resolveOutDir` accepts only an existing directory strictly inside the real OS temp directory that neither holds nor sits inside the checkout, and throws before `main()` runs (Ruling R2-b). Tests refuse `.`, the repo root, the tracked copy, `os.tmpdir()` itself and a missing path. End to end, the generator run with a sentinel directory outside temp exits non-zero and leaves the sentinel intact; that test was red under the old code. **Validation at `a6e63210`:** `pre-commit-check` failed once (expected `build.json` churn: the generator changed), then exit 0 after restoring; landing `tsc` exit 0; `REQUIRE_LANDING_BUILD=1` display and CSS gates 25/25; `feedback:check` (branch diff) shows only the ADR-index reminder and pre-existing guide readability advisories |
| PR A | Codex re-review of #347, round 3 (2026-12-04, `fa8fb03a..10145e5c`) | P2-3 ADDRESSED by rejection, P2-b and P2-a ADDRESSED; R2-a reasonable, R2-b and amended R1-b sound. 1 new P2, CONFIRMED and fixed; round 4 (at `e78dc861`) marked it ADDRESSED, no new findings, R2-a correction sound; the maintainer then authorized the merge | **New P2-c** (the gate sorted destinations and compared a multiset, so links that swapped destinations passed: metadata defines `[a]`→/a and `[b]`→/b, plain redefines them in reverse; the whole record links one→/a, the page one→/b). Reproduced through the real renderer: two swap fixtures (metadata then plain; plain then builders) returned no violation (red `55d83c6f`: 4 failed, including the 2 reworded lost-link fixtures). Fix `7bb2d0e8`: the gate compares every rendered `<a>` and `<img>` tag (element, destination, title, text or alt) in document order and names the first link that differs; 61/61 in the format-gate and split suites, all 13 real records pass. Real-record proof: the swap injected into ADR-107 fails the gate ("link 5 is …/a in the whole record but …/b on the page"), then restored. **Validation at `7bb2d0e8`:** `pre-commit-check` failed once (expected `build.json` churn: a landing file changed), then exit 0 after restoring; landing `tsc` exit 0; `feedback:check` (branch diff) unchanged |
| PR A | CI fixes before merge (2026-12-04) | 4 CI failures fixed; CI on the new head to be confirmed before the merge | **Found at the merge check:** GitHub's CI/CD Pipeline failed on all 5 heads (`5543eb19` to `e78dc861`); nobody had checked it, and every local run was green. (1) **Landing doc links:** ADR-029 links `blob/master/CLAUDE.md`, but git tracks `claude.md` and GitHub is case-sensitive. Windows passed because `fs.existsSync` ignores case and this checkout holds `CLAUDE.md` on disk. The gate now checks `git ls-files` (tracked paths plus their parent directories); with it Windows reports the same single entry as CI, which is inventoried (40 entries, Ruling T10b-b) (`56f0cc09`). (2) **Rollback test:** the real-checkout tripwire read `git symbolic-ref HEAD`, which exits 128 on CI's detached checkout, so the suite failed in `beforeAll`. It now reads `git rev-parse --symbolic-full-name HEAD`. Proof on a local detached HEAD: 13/13 failed at `e78dc861`, 13/13 passed at the fix (`8ee6d504`). (3) **CodeQL #679** (`js/remote-property-injection`, high) on the frontend contrast test's token parser blocked the ADR-060 gate. The parser now fills a `Map`; 30/30, and an injected `#b48455` muted colour still fails 10 (`fff0e315`). (4) **Turbo inputs** (seen once (1)–(3) were fixed, on `cc9992b0`): the round-1 check required Turbo to hash `services/dependency-graph.md`, which is gitignored and absent from CI's checkout (the generator reads it only when present). It is now required only when the file exists: 6/6 with and without it, and dropping its `turbo.json` input with the file present fails (`029ee77d`). The Build Landing, Docker and REQUIRE_LANDING_BUILD steps were skipped on every red run, so the next green head is their first CI run |
| PR A | 15 — merge and deploy | not started (a later chat; needs the maintainer's merge authorization) | — |
| PR B | 1–12 | not started (after PR A deploys) | — |

## Rulings (PR A execution)

Decisions the executor made without the maintainer, under `superpowers:subagent-driven-development`. Each one is
recorded with what it costs if it was wrong. The SDD ledger is git-ignored, so this is their durable copy.

| Ruling | Decision | Cost if wrong |
|---|---|---|
| P1 | Task 1 ran in the controller with no implementer or reviewer. It changed no files, so a reviewer would have no diff | None; the evidence is re-derivable |
| P2 | Task 8's implementer also ran the readability check on ADR-107 (Task 2 deferred it) | One advisory run |
| P3 | Task 2 ran the license gate on ADR-107, because `docs/adr` is scanned | One extra test run |
| T2-a | Pre-existing drift in tracked generated copies stayed out of Tasks 2–11's commits; regenerated once in `2d235b90` | Stale copies until that commit |
| T2-b | `CONVERTED` holds ADR ids (`'ADR-083'`), not filenames; plan R7 corrected | A one-line plan edit |
| T3-a | Kept the 5 concept JSONs that master's committed copy lacked (adr-091/095/096/097, how-karmyq-learns) | 5 generated files to drop |
| T3-b | The `concepts.json` index carries `description` only; `plain`/`builders`/`meta` live in each concept JSON. Nothing reads them from the index, and they would double every PR B diff | Re-add the fields |
| T3-c | Index descriptions skip blockquotes, horizontal rules and metadata paragraphs | Amended ADRs lose the amendment hint in the index (it stays on the page) |
| T4-a | Landing's `generate-docs` runs the root devDependency `tsx` without declaring it in `apps/landing`. It runs a root script, not a landing import, and the plan forbids dependency changes | One devDependency line in `apps/landing` later |
| T5-a | Implementers run long suites in the foreground and leave no background waiters | None |
| T5-b | The concepts index intro says the rewrite is *in progress*, since PR A deploys with 13 of 105 converted. **PR B Task 9 restores the "every record" wording** (already in the PR B plan) | PR B forgets to restore it |
| T6-a | Contrast pairing: a variant text class pairs with the same-variant background, else the base background, else each docs surface. **Superseded by review P2-4:** pairing is now per state, so a state that changes only the background is checked against the text it inherits | A few re-pairings |
| T7-a | The app muted-text screenshot is a human check on the demo after deploy (no local backend) | Muted text could read too dark until someone looks |
| T9-a | Removed `deploy.sh`'s migration-failure `git checkout "$PREVIOUS_COMMIT"`. It was a silent no-op, and BUG-114's fix would have made it an undesigned automatic rollback. A static test blocks it | A failed migration leaves the new code checked out (today's real behaviour) |
| T9-b | The rollback test proves the helper library ran (`set -euo pipefail` + `declare -F`), red-proven | None |
| T9-c | The `scripts/claude.md` manual re-exec note belonged to Task 12 (done) | None |
| T10-a | R10 fidelity review = the controller's task review by a fresh reviewer | None |
| T10-b | **Scope expansion:** BUG-115 (relative doc links dead on the site) fixed in PR A as Task 10b. The plain sections must link the ADRs that amended them | About one task of extra scope (recorded in the PR body) |
| T10-c | `docs/adr/README.md` ADR-081 status fixed in Task 12 | None |
| T10-d | R10's minor findings were applied in round 1, not deferred (plan R10 says "apply verified findings") | A slightly larger round |
| T10b-a | A bare relative target (no `/`, no extension) that names a published slug links to that site page | A bare word that matches a slug links to that page |
| T10b-b | Dead source links are inventoried in an exact-set fixture (set equality both ways), not fixed in PR A | A 39-entry fixture |
| T11-a | Task 11 was split into 11a (082, 105, 065, 075) and 11b (076, 017, 018, 088), each with its own R10 review | One extra dispatch and review |
| T11a-a | Two 11a wording fixes rode with 11b's commit | None |
| T13-a | Dismissed CR-3 (fence-aware `splitAdr`): the split and the format gate share one line rule by design. Dismissed CR-8 (`#anchor` scrolling needs `rehype-slug`, a new dependency). Both are IDEAS follow-ups | A template quoted in a fence would mis-split (the gate flags it too); anchor links land at the top of the page |
| T14-a | One final fix wave, F1–F5. M-3 went to IDEAS; M-5 is fixed in this handoff | None |
| R1-a | Review P2-1: `karmyq-landing#test` uncached, not given an input list. The doc-links test checks that *any* repo path a link names exists, so no list is complete, and a `$TURBO_ROOT$/**` glob made Turbo's dry run run past 3 minutes. The build keeps caching with an explicit list | Landing tests (~10 s) run on every `npm test` |
| R1-b | Review P2-1 follow-up: the `docs-generation` test generates into a scratch directory via a new `KARMYQ_DOCS_OUT_DIR`, instead of making `pre-commit-check` tolerate churn. **Amended by R2-b:** the override is validated before anything is deleted | An operator who sets the variable on the host gets a refusal (outside temp) or a build from the committed copy; CI's `commitSha` check would catch the latter |
| R1-c | Review P2-3: only one-line link definitions are carried across sections; footnotes (`[^x]`) are not. **Superseded by R2-a** | — |
| R2-a | Round-2 P2-3/P2-b: copy no definitions; the blocking format gate compares the rendered links between the whole-record render and the page's per-section renders. **Corrected in round 3 (P2-c):** whole `<a>`/`<img>` tags in document order, not a destination multiset. A correct copy needs a CommonMark parse; the parsers are ESM-only (Jest cannot load them in the generator) and undeclared in landing, so it would be a dependency change. Footnotes are already blocked by the gate's h2 rule (remark-gfm renders a "Footnotes" h2) | Authors must inline a reference link used across sections, or define it in the section that uses it; the gate says so |
| R2-b | Round-2 P2-a: `KARMYQ_DOCS_OUT_DIR` must be an existing directory strictly inside `realpath(os.tmpdir())` and clear of the checkout, checked by real path at module load, before `main()` deletes anything | A developer who points it elsewhere gets an error, not output |

## Blockers and carry-forward

- **Decision (maintainer, 2026-12-03):** v11.121.0 was allocated before merge; BUG-113 is deferred, not fixed.
  The admin merge of #345 was authorized and Claude ran it.
- **Decision (maintainer, 2026-12-03):** Claude runs the post-merge actions, with the records on this branch.
  They ride with PR A; its body says so.
- **Decision (maintainer, 2026-12-03):** Claude may delete merged branches (done), triage BUG-112 (done) and
  allocate the next version and ADR number while there is a single stream.
- **Fixed by PR A (pending deploy proof): BUG-054, BUG-114, BUG-115.** Proofs for Task 15:
  - **BUG-114:** the merge deploy's log shows `Rollback point: <previous master SHA>`.
  - **BUG-054:** the karmyq.org docs BuildStamp shows the merge SHA.
  - **BUG-115:** the live ADR-063 page links `/docs/concepts/adr-083-contextual-belonging-graph-rendering`, and the
    link resolves.

  BUG-115 leaves 40 pre-existing dead source links (39, plus ADR-029's `CLAUDE.md` link that only Linux CI saw), inventoried in
  `apps/landing/tests/regression/fixtures/sprint-149-known-dead-doc-links.json` and not fixed (Ruling T10b-b). PR B's
  rewrites shrink that list.
- **Human visual checks after the merge deploy** (no test can prove these):
  - **Landing badges:** DELETE and `critical` badges are solid dark orange, and GET is teal (Task 6).
  - **App muted and subtle text** (`#714a38` / `#8b5b3f`) on the dashboard, community and profile pages
    (Ruling T7-a).
  - **A converted ADR page:** the metadata block comes first, then plain words, then a closed "For builders"
    `<details>`.
- **Open, low: BUG-112.** Exactly the three migration-009 tables lack RLS and policies on live; no impact while
  every demo service session connects as superuser `karmyq_prod`. Redesign alongside any move off that role. See
  `docs/BUGS.md`.
- **Open, low: BUG-113** (member-state sign-in link) and BUG-109's untriaged severity.
- **Found while planning, not in scope:** `ADR-066:121` links `ADR-031-feed-scoring.md`, which does not exist
  (the file is `ADR-031-unified-trust-scored-feed.md`). PR B's R2 read of ADR-066 should fix it in the trim.
- **Found in Task 7 review, for the community-skins sprint:** `apps/frontend/src/contexts/ThemeContext.tsx` applies a
  community theme's `textMuted`/`textSubtle` (and other tokens) with `setProperty` at runtime and never checks contrast,
  so a community could set a failing muted colour. The defaults are gated (Task 7); overrides are not.
- **Not authorized:** demo-data operations (each needs its own yes), dependency work, any live RLS or role change,
  automatic image rollback (needs its own ADR).

## Verification references

- Sprint 148 merge, deploy, #678 dismissal, migration and live probe: see the archive's *Post-merge evidence*.
- **#346:** merged 2026-12-03T19:19:52Z as `d800110ce4f173b8eab0a150eed00ec63717fbe5`; changes only `docs/IDEAS.md`.
  [CI/CD 47183801320](https://github.com/ravichavali/karmyq/actions/runs/47183801320) concluded success, 14/14 jobs.
- After #346: 0 open critical/high CodeQL alerts on master and 0 open Dependabot alerts (observed 2026-12-03).
- **Planning measurements (2026-12-03, all re-derivable):** 104 ADR files (numbers to 106), ~115,300 words; status
  parse 64 Implemented / 36 Accepted / 3 Proposed / 1 Superseded; all 104 in `ADR_GROUPS`; all 104 index
  descriptions are metadata lines; 0 anchor links into ADRs; 16 numbered-decision citations; contrast ratios in the
  spec; repo visibility PUBLIC (`gh repo view`).
- **Branches deleted 2026-12-03:** `agent/codex/next-product` and `claude/optimistic-goodall-qjrl1y`.

⚠️ GitHub status goes stale. Re-derive PR and deploy state before trusting anything above.

## Next-chat prompt

**For Claude, the post-merge closeout of PR #347 (Sprint 149 PR A):** "Read CLAUDE.md and
`.claude/handoff/CURRENT_HANDOFF.md`. Run `git fetch origin`, `gh pr view 347 --json state,mergedAt,mergeCommit`.
If it is not MERGED, stop and report its state and CI (the maintainer authorized the merge; an admin merge needs green
CI on the head). If it is MERGED, invoke the `deploy` skill at Step 6:
1. Find the CI/CD Pipeline run for the full merge SHA and judge it by conclusion **and** job count.
2. Read the open CodeQL alerts on master.
3. Collect the deploy proofs under *Blockers and carry-forward*: the BUG-114 `Rollback point:` line in the deploy log,
   the BUG-054 BuildStamp, and the BUG-115 live ADR-063 → ADR-083 link. A demo-host read the classifier refuses goes
   to the maintainer.
4. On a new branch from `origin/master`, record the post-merge facts: BUGS 054/114/115 status, ADR-107 status if it
   shipped, and the version. Archive this handoff (`.claude/handoff/README.md`) and start PR B's handoff. Those
   records ride with PR B; never push docs to master.
5. List the human visual checks for the maintainer.

The four CI fixes (`56f0cc09`, `8ee6d504`, `fff0e315`, `029ee77d`) came after Codex's round-4 review at `e78dc861`; offer the
maintainer a scoped Codex look at them, but they are test-only."

---

## Post-merge evidence (2026-12-04)

- **Merged:** #347 admin-squash-merged at 2026-12-04T19:53:46Z as `f32086f356330aef0b47aa94174efcb13e92f227`
  (v11.122.0), with `--match-head-commit adb0e568` and the maintainer's explicit admin-merge answer. Master was
  `d800110c` and no deploy was in flight.
- **Before the merge:** CI/CD Pipeline at `adb0e568` was green, 14 jobs (the deploy job skipped on the PR event).
- **Deploy, attempt 1** (CI/CD run 47413018980): failed at `Code Scanning Gate (ADR-060)`. Master's own CodeQL analysis
  raised **#681** (`js/incomplete-multi-character-sanitization`, high) at
  `tests/regression/sprint-149-adr-plain-display.test.ts:51`, which no PR analysis showed. Docker and Deploy were
  skipped. The maintainer dismissed #681 ("used in tests") at 20:06:36Z.
- **Deploy, attempt 2** (`gh run rerun 47413018980 --failed`): **success, 14/14**, including Deploy to Demo, and every
  service healthy in the health-check step.
- **BUG-114:** the deploy log reads `Rollback point: d800110c` (the previous master) and `HEAD is now at f32086f3`.
- **BUG-054:** the deploy log shows "Generating concepts from ADRs...". The karmyq.org docs BuildStamp reads `f32086f3`.
- **BUG-115:** `https://karmyq.org/docs/concepts/adr-063-canonical-trust-metric-and-unified-graph/` returns 200 and links
  `/docs/concepts/adr-083-contextual-belonging-graph-rendering`. That page returns 200 with plain words first and
  *For builders* in a closed `<details>`. (`karmyq.com/docs/...` is a 404; the docs live on karmyq.org.)
- **Still open:** CodeQL **#680** (`js/shell-command-injection-from-environment`, medium, not blocking) at
  `tests/regression/sprint-149-deploy-rollback-point.test.ts:63`; IDEAS has the follow-up for #680 and #681.
- **Human visual checks** (no test can prove these) are listed under *Blockers and carry-forward* above.
