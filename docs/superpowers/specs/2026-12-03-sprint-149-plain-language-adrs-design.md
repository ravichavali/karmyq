# Sprint 149: Plain-Language Decision Records — Design Spec

**Date**: 2026-12-03
**Status**: Approved (scope and policy decisions by the maintainer, 2026-12-03; see *Decisions*)
**Version**: v11.121.0 → **v11.122.0** (PR A, allocated by the maintainer). PR B's version is re-derived from
`origin/master` at its merge and is not allocated here.
**Sprint Branches**: PR A executes on `agent/claude/sprint-149-planning` (it already carries the Sprint 148
post-merge records and these planning docs). PR B branches as `feature/sprint-149-adr-rewrites` from
`origin/master` after PR A has merged and deployed.
**ADR**: ADR-107 (next available number; single-stream rule, maintainer 2026-12-03).

---

## Overview

Karmyq has 104 architecture decision records (ADRs), about 115,000 words, and every one of them is written for
engineers. They are also Karmyq's public explanation of itself: `scripts/generate-docs.ts:193-235` publishes each
ADR's whole markdown to karmyq.org under "Concepts", and the page renders it top to bottom
(`apps/landing/src/app/docs/concepts/[slug]/page.tsx`). A community steward who wants to know *why* Karmyq keeps
ratings private, or why a graph won't rank people, meets SQL, CI run numbers and deploy logs first. Even the index
fails them: all 104 descriptions on `/docs/concepts` are the raw `**Status**:` or `**Date**:` metadata line,
asterisks included, because `extractDescription` (`generate-docs.ts:45-54`) takes the first line after the title.

This sprint makes every decision record readable by anyone. Each ADR opens with a short **In plain words** section
(what we decided, why it matters to people, what it means for you, whether it still holds). The technical record
follows under **For builders**, trimmed of repetition and evidence dumps, and karmyq.org shows it folded one click
away. A new template and ADR-107 make the plain section a requirement, and a blocking gate keeps new records from
shipping without it. A warn-only readability check nudges all published docs toward short sentences and explained
terms.

Accessibility for all is the principle, so three accessibility defects ride with this sprint: the app's muted text
colours fail WCAG AA site-wide, the karmyq.org docs pages use the same failing browns, and the docs site has not
been rebuilt from source since 2026-08-07 (BUG-054). BUG-114 (deploys cannot roll back) also rides, because the
maintainer chose to bundle it and its false "auto-rollback" claims sit in docs this sprint already edits.

### Core Principle: Plain words first, the full record one click away

Anyone can learn what Karmyq decided and why without decoding it, and nothing a builder needs is lost; every trim
is traceable to the full earlier text.

---

## Multi-Sprint Arc (`docs/IDEAS.md`, "Sequence for the 2026-12-03 initiatives", maintainer-approved)

### Sprint 148 — Invitation codes and admission recovery (complete, v11.121.0)
### Sprint 149 — Plain-language decision records (this sprint; two PRs)
### Sprint 150 — Knowledge graph Sprint A (upcoming): vocabularies, ontology, graph build, warn-only drift checks

Change to the approved sequence, made by this sprint: Knowledge graph Sprint B no longer "adds plain-language
summaries to the ADRs sprint 1 didn't rewrite"; Sprint 149 rewrites all 104. The open question "is the muted-text
contrast fix too important to wait for sprint 5?" is answered: it ships in Sprint 149. Both edits go into
`docs/IDEAS.md` in PR A.

---

## Decisions (maintainer, 2026-12-03)

| # | Decision | Answer |
|---|---|---|
| D1 | Which ADRs | **All 104** get a plain-words opening |
| D2 | Rewrite depth | **Plain opening + trimmed technical body** (not body-preserved) |
| D3 | Website display | **Plain first; "For builders" folded** behind a disclosure |
| D4 | Enforcement | **Blocking** structure gate for new ADRs (107+); **warn-only** readability check |
| D5 | Bundled | App muted-text contrast; landing docs-page contrast; BUG-114; **BUG-054** (added after D1–D4) |
| D6 | PR split | **2 PRs.** PR A: mechanism, bundled fixes and 12 ADRs. PR B: the other 92 ADRs in 4 batches, one chat per batch, one merge |
| D7 | BUG-114 depth | **Honest minimum:** rollback point recorded before CI's reset; loud failure with instructions; false claims removed |
| D8 | Trimming rule | Keep every decision, its numbering, constraints, amendments, rejected alternatives and status. Cut repetition, logs, CI-run lists and SQL that lives in migrations. Each trimmed ADR links to its full earlier text by commit |
| D9 | App muted colours | `--color-text-muted` → brown-800 `#714a38`; `--color-text-subtle` → brown-700 `#8b5b3f` |

**PR A's twelve ADRs:** the four the belonging-graph redesign will revisit (054, 063, 081, 083) and the most-cited
or karmyq.org-facing ones (082, 105, 065, 075, 076, 017, 018, 088). No page-view data was available; "most-cited"
means citations from `docs/concepts/` and `docs/guides/` (ADR-105 ×7, ADR-082 ×5, ADR-088 ×5, ADR-017 ×4,
ADR-018 ×4, counted 2026-12-03).

**PR B's 92 ADRs**, by website nav group (`ADR_GROUPS`, `generate-docs.ts:439-569`; all 104 ADRs are grouped):
Trust & Reputation 26, Foundation 14, Community & Scale + Requests & Matching 23, Infrastructure 29.

**Confirmed by the maintainer, 2026-12-03** (formerly *Pending*; the sentence threshold and the length were
confirmed as written, and the maintainer chose to add `ADR` to the allowlist):
- Readability thresholds: flag sentences over **25 words**; flag an acronym (2–6 capitals or digits, e.g. `RLS`)
  unless it is spelled out in the same document as `Words (ACR)` or `ACR (words)`. A small allowlist covers
  everyday forms, words the app shows on screen, and the record type itself: `OK`, `US`, `UK`, `PDF`, `FAQ`,
  `ASAP`, `ID`, `TBD`, `RSVP`, `ADR`.
  `ASAP`, `TBD` and `ID` are on-screen labels (`requestParser.ts:541` "Need help ASAP", `CommitmentsTab.tsx:645`
  "Price TBD", `FusionProposalModal.tsx:60` "Target Community ID"); `RSVP` is in `docs/concepts/community-design.md:36`.
  Two rules keep words that are not acronyms out of the findings:
  - **Emphasis:** a capitalised word whose lowercase form appears as a standalone word in the same checked text is
    emphasis (`NOT`, `NEVER`, "DOG WALKING"). A lowercase form inside a filename, path or hyphenated name (`api.ts`,
    `/api/`) does not count.
  - **Filenames:** a token followed by `.` and a lowercase letter (`CLAUDE.md`, `README.md`) is a filename.

  `ADR` is allowlisted (maintainer, 2026-12-03): a plain section may say "ADR" or "this decision record", and
  `ADR-083`-style identifiers were already exempt. Measured 2026-12-03 (before `ADR` was added): with these rules, everything still flagged in
  `docs/concepts/` and `docs/guides/` is a real acronym (API, JSON, UI, SQL, SDK, CI, PR…) or a place name (PDX,
  NW6).
- Plain-section length: about 100–250 words recommended; the gate's hard cap is **300**.

---

## New Concepts

- **In plain words**: an ADR's first `##` section, 1–300 words, prose or simple lists only (no headings, code or
  tables). It answers: what we decided; why it matters to people; what it means for you; whether it still holds
  (current, partly changed by ADR-X, or replaced by ADR-Y).
- **For builders**: the ADR's second and last `##` section. Every technical section nests under it at `###` or
  deeper. For an ADR numbered below 107, it opens with a **pre-trim note** linking the full earlier text.
- **Pre-trim note**: one blockquote line at the top of *For builders*:
  `> Trimmed in Sprint 149 for readability. Full earlier text: [ADR-NNN at <short-sha>](https://github.com/ravichavali/karmyq/blob/<40-hex-sha>/docs/adr/<this-file>.md)`.
  The repository is public (`gh repo view`: PUBLIC, 2026-12-03), so the link works for karmyq.org readers. The SHA
  is a commit on `origin/master` whose copy of the file is byte-identical to the text before the trim.
- **Converted ADR**: an ADR in the new format. During the migration, the gate holds an explicit `CONVERTED` list
  (a migration ratchet, not a mirror of live state). PR B's last batch replaces it with "every ADR" and deletes the list.
- **Trim audit**: a local review aid (`scripts/adr-trim-audit.js`) that lists the decision identifiers in an ADR
  before and after a trim and reports any that disappeared. The reviewer accounts for each one in the rewrite
  ledger. It must recognise every form the ADRs actually use (inventory of all 104 outside code fences, 2026-12-03):
  numbered decision headings `### 1.` (29 ADRs; other docs cite ADR-103's as "§1/§2", so a numbered heading also
  answers to `§N`), bold numbered list items `1. **…**` (50), amendment headings (15), alternative headings (64),
  inline `§N` (12), `### D1`-style headings (ADR-081), and the status value. Identifiers are keyed by their
  enclosing section path, independent of heading level, so demotion (`###` → `####`) loses nothing. A numbered
  heading enters the path as its number, not its text, so shortening a heading's words moves no key. Two sections
  that both number from 1 also stay distinct: e.g. ADR-030's `### 1. Database Schema` (`ADR-030:48`) and the list
  `1. **Cohousing Default**` inside its `### 2. Starter Templates` (`:114,118`). ADR-055's amendments are amendment
  headings only; they hold no numbered items (lines 14–84).

### Converted ADR shape

```markdown
# ADR-083: Contextual Belonging Graph Rendering (Earned Structure)   ← title unchanged

**Status**: Accepted                                                 ← metadata lines unchanged
**Date**: …

## In plain words

When Karmyq draws who is connected to whom, it only draws what people have actually shared. …

## For builders

> Trimmed in Sprint 149 for readability. Full earlier text: [ADR-083 at d800110c](https://github.com/ravichavali/karmyq/blob/d800110ce4f173b8eab0a150eed00ec63717fbe5/docs/adr/ADR-083-contextual-belonging-graph-rendering.md)

### Context
…
### Decision
1. … (decision numbers unchanged)
```

---

## Data Model

No database change. No migration.

## API Endpoints

No API change. No `services/registry.json` or service `CONTEXT.md` change.

---

## Generator (`scripts/generate-docs.ts`)

- New pure function `splitAdr(content)` returns `{ plain: string | null, builders: string, description: string }`.
  `plain` is the body of `## In plain words` (null when absent). `builders` is the body of `## For builders` when
  present; otherwise everything after the H1 and metadata (today's content).
- `description`: the first paragraph of `plain`, markdown stripped, at most 200 characters, cut at a word boundary.
  For an unconverted ADR: the first paragraph that is not a `**Key**: value` metadata line, so the index stops
  showing raw `**Status**:` lines for every ADR from PR A on.
- Each concept JSON gains `plain` and `builders`; `content` stays for compatibility.
- `extractAdrStatus` (`:57-60`) is unchanged; the metadata block stays above the plain section.

## Website (`apps/landing`)

- **ADR page** (`src/app/docs/concepts/[slug]/page.tsx`): when `plain` is present, render it first, then a native
  `<details>` (closed by default) whose `<summary>` reads "For builders: the full technical record", containing
  `builders`. Native `<details>`/`<summary>` is keyboard- and screen-reader-operable without script; it gets a
  visible focus style. Unconverted ADRs render as today.
- **Concepts index** (`src/app/docs/concepts/page.tsx`): shows the new descriptions; its intro copy is rewritten in
  plain words and says each record opens in plain words with the technical record one click away.
- **Status badges**: one shared map for the index and the detail page (today duplicated in both), using karmyq
  palette pairs that pass 4.5:1.
- **Build regenerates docs (BUG-054)**: `apps/landing/package.json` `build` becomes
  `npm run generate-docs && next build --webpack`, and the dead `prebuild` is removed. The existing blocking
  bundler pin, `tests/regression/landing-production-css.test.ts:162-168` (assertion at `:165`), requires `build` to match
  `^next build\b` for both apps, so it changes in the same task. It asserts the script's `next build` command
  segment still carries `--webpack`, and fixture cases prove it still fails without it. `.npmrc`
  `ignore-scripts=true` (ADR-061) skips every `pre*`/`post*` script, so CI (`ci.yml:249`) and deploy
  (`deploy.sh:177`) have built from stale committed JSON since 2026-08-07. `generate-docs` runs through `npx tsx`;
  `tsx` is a root **devDependency** (`package.json:35,44`). CI installs devDependencies with `npm ci`. That the demo
  host's `npm ci` (`deploy.sh:101`) does too is **UNVERIFIED**. The merge deploy's step-7 log proves it
  ("Generating concepts from ADRs..."). If it fails there, step 7 only warns and the docs stay stale, so the
  post-merge check must read that log line.
- **Fail closed, never download**: `npx tsx` fetches and runs `tsx` from the registry when it isn't installed.
  `generate-docs` changes to call the installed binary (`tsx ../../scripts/generate-docs.ts`; `npm run` puts the
  ancestor `node_modules/.bin` directories on `PATH`), so a missing `tsx` is a "command not found" error, not a
  download. That `npm run --workspace=karmyq-landing` resolves the root `.bin` is **UNVERIFIED**; the executor
  proves it, and the absent-binary failure, in a scratch package before relying on it.

## Contrast fixes

**App** (`apps/frontend/src/styles/globals.css:37-38`): muted `#b48455` → `#714a38`, subtle `#c19a6f` → `#8b5b3f`.
Measured WCAG 2.x ratios (2026-12-03):

| Token | Today on cream `#faf8f3` | New on cream | New, worst listed surface (brown-100 `#f2eade`) |
|---|---|---|---|
| `--color-text` `#5c3e30` | 9.05 | unchanged | 8.05 |
| `--color-text-muted` | 3.10 ✗ | 7.22 | 6.43 |
| `--color-text-subtle` | 2.44 ✗ | 5.40 | 4.80 |

One change reaches all 665 `text-text-muted` and 196 `text-text-subtle` usages across 153 frontend files. The
frontend has no dark mode. `bg-text-muted/40` (providers off-duty dot, `src/pages/providers/index.tsx:111`) darkens
with it, which is acceptable for a status dot.

**Landing docs pages**: scope is `apps/landing/src/app/docs/**`, `apps/landing/src/components/docs/**` and the
`.docs-prose` rules in `apps/landing/src/app/globals.css`. The failing classes are brown-300/400/500/600 text (for
example the BuildStamp `text-karmyq-brown-400` in `docs/layout.tsx`, the index description `text-karmyq-brown-500`,
and the blockquote `text-karmyq-brown-600` at 3.84:1), plus Tailwind default-palette badge colours the gate cannot
resolve. Docs surfaces: body `karmyq-warmWhite` `#fdfcf9`, cards `white`, code and table headers `karmyq-brown-50`.
The home page, Footer, `how-it-works`, JoinForm and `landing/primitives.tsx` also use failing browns. They stay
out of scope and belong to the site-review sprint in the IDEAS sequence.

## BUG-114: honest rollback point (D7)

Today `ci.yml:448-449` resets the host to `origin/master` before `deploy.sh:62` reads `git rev-parse HEAD`, so the
"rollback point" is always the commit being deployed. The only rollback, on migration failure
(`deploy.sh:157-161`), checks out that same commit. A failed health check has no rollback path.

- **CI pre-deploy step**: before `git fetch`/`git reset`, write `git rev-parse HEAD` to
  `~/.karmyq-deploy-rollback-point` (outside the repo, so `git clean` cannot remove it). This must be **inline in
  `ci.yml`**: at that moment the host still has the *previous* commit's scripts, which lack any new helper. The
  remote heredoc runs without `set -e` (`ci.yml:443-451`), so the capture is guarded: if `git rev-parse` or the
  write fails, or the file ends up empty, the heredoc exits non-zero **before** the reset, and the deploy job
  stops with the host untouched.
- **`scripts/lib/deploy-rollback-point.sh`** (new, sourced by `deploy.sh`): `read_rollback_point` returns, in
  order: an exported `DEPLOY_ROLLBACK_POINT`; else the state file's SHA, if the file is under 60 minutes old and
  the SHA is a commit in the repo, then the file is deleted (consumed). A file left behind by a CI run that failed
  before `deploy.sh` started is ignored once stale, with a warning, so a later manual deploy cannot pick it up.
  Otherwise it returns `HEAD` (a manual deploy with no CI reset, which is today's correct behaviour). It exports `DEPLOY_ROLLBACK_POINT`, so the value survives
  `deploy.sh`'s re-exec (`:86-93`). That path runs for real for the first time, because `PREVIOUS_COMMIT` now
  differs from `COMMIT`.
- **Failure messages**: `ci.yml`'s "Notify on failure" step (`:527`, claim at `:532`) and the summary line (`:525`) stop claiming an
  automatic rollback. They say none ran, that the rollback point is in the deploy step's log, and that the restore
  path is reverting the merge through a PR (every master push redeploys). `deploy.sh`'s failure summary prints the
  rollback point.
- **False claims removed**: `CLAUDE.md:247` ("rollback on failure"), `docs/GITHUB_ACTIONS_SETUP.md:13,123,211`,
  `deploy.sh:16` header comment, `ci.yml:525,532`.
- **Proof**: a regression test runs the real `ci.yml` pre-deploy heredoc body and the real library in a temporary
  git sandbox (bare origin + host clone). The deploy job only runs on master, so the live proof is the merge
  deploy's log line `Current commit: <previous master SHA> (rollback point)`.

Not in scope (D7): automatic image rollback on a failed health check. That needs an ADR on rollback policy, because
migrations only move forward.

---

## Tooling

- **`scripts/readability-check.js`** (warn-only): pure detectors (long sentences, unexplained acronyms) over ADR
  plain sections, `docs/concepts/*.md` and `docs/guides/*.md`. It skips code blocks, tables, link targets and
  inline code. CLI: `npm run docs:readability -- [paths]`; with no paths it checks files changed since
  `git merge-base HEAD origin/master`. It always exits 0. `scripts/feedback-loop.js` lists its findings for staged
  docs files as advisory items. Known limit: `feedback:check` reads only `--cached`, so it is silent on a committed
  branch (memory `feedback_feedback_check_false_green_on_committed_branch`); the npm script is the branch-wide view.
- **`scripts/adr-trim-audit.js`** (local review aid): `node scripts/adr-trim-audit.js --before <sha> <file>` prints
  the identifiers from *New Concepts → Trim audit* that are missing after the trim. It is not a CI gate: CI's
  shallow checkout has no pre-trim commit.

## Gates (each named with the red case it fails on)

| Gate | File | Fails when |
|---|---|---|
| ADR format | `apps/landing/tests/tdd/sprint-149-adr-format-gate.test.ts` (→ regression) + `apps/landing/scripts/render-markdown.mjs` | Structure is judged by **the renderer that publishes the page** (react-markdown + remark-gfm, exactly as `MarkdownContent.tsx`), run in a child `node` process because both are ESM. For an ADR numbered ≥107 or in `CONVERTED`, the rendered HTML must have one `<h1>`, and `<h2>` texts exactly [In plain words, For builders]. The plain part must render no `<pre>`, `<table>` or heading, and have 1–300 words. Text checks keep the generator's split in agreement: the first line is `# `, there is exactly one ATX line each for `## In plain words` and `## For builders`, and (<107) a pre-trim permalink names this file at a 40-hex SHA. Each fixture fails red: backtick fence, tilde fence, indented code, table without outer pipes, ATX heading in plain, setext heading in plain or builders, 0 and 301 words, permalink missing, naming another file or with a short SHA |
| Docs display | `tests/regression/sprint-149-adr-plain-display.test.ts` | Built `out/docs/concepts/adr-083-…/index.html` lacks the plain text before a closed `<details>` holding the builders text. Skips locally without a build; **fails** under `REQUIRE_LANDING_BUILD=1`, which the CI `build-landing` step sets (that step is extended to run this file) |
| Build regenerates docs | `apps/landing/tests/tdd/sprint-149-build-regenerates-docs.test.ts` (→ regression) + CI `build-landing` check | `build` script doesn't start with `npm run generate-docs &&`; a `prebuild`/`postbuild` key exists; or `generate-docs` uses `npx`. CI live proof: after the build, `build.json` `commitSha` equals `git rev-parse --short HEAD`, which no committed `build.json` can, since a commit can't contain its own hash |
| Generator split | `apps/landing/tests/tdd/sprint-149-adr-split.test.ts` (→ regression) | `splitAdr` on fixtures: wrong `plain`/`builders`/`description`; an unconverted ADR's description is a metadata line |
| App contrast | `apps/frontend/tests/tdd/sprint-149-text-contrast.test.ts` (→ regression) | Any of `--color-text{,-muted,-subtle}` below 4.5:1 on `--color-surface`, `--color-surface-raised`, white or a `*-light` surface token, resolved from the live `globals.css`. Red on today's values |
| Docs contrast | `apps/landing/tests/tdd/sprint-149-docs-contrast.test.ts` (→ regression) | Scans **every string literal** (quoted, and each template literal's static parts) in every `.ts`/`.tsx` in docs scope, not only `className` attributes. That covers status and method badge maps (`methodColors`, `criticalityColors`, `statusColors`, the new `adrStatus.ts`) and ternary branches such as `DocsSidebar.tsx:55-58`, plus `@apply` lines in `.docs-prose`. Fails when a text colour resolves below 4.5:1 against its paired `bg-*` (same literal) or every docs surface, **or** cannot be resolved through the landing `@theme` (Tailwind default palette, arbitrary value, opacity modifier such as `/50`): fail closed. Discovery is proved by injecting a failing colour into temp copies of real files (a map value, a ternary branch, a plain `className`, an `@apply` rule); each must be reported |
| Rollback point | `tests/regression/sprint-149-deploy-rollback-point.test.ts` | Sandbox: host at A, origin at B; after the real `ci.yml` heredoc and `read_rollback_point`, the point is not A; the file is not consumed; an exported value doesn't win across a simulated re-exec; a missing file doesn't fall back to HEAD. **Capture failure**: with the state path unwritable (a directory), the real heredoc exits non-zero and the host is still at A (no reset) |
| Build bundler pin | `tests/regression/landing-production-css.test.ts` (updated) | Either app's `next build` command segment lacks `--webpack`, or there is no such segment. Fixture cases: `next build` and `npm run generate-docs && next build` fail; both `--webpack` forms pass |
| Readability, trim audit | `tests/unit/sprint-149-readability-check.test.ts`, `tests/unit/sprint-149-adr-trim-audit.test.ts` | Exact findings on fixtures; the readability CLI exits 0 with findings (warn-only contract). Trim audit: real-source excerpts (ADR-081 `### D1`–`D6`, ADR-103 `### 1.`–`3.`, ADR-055's two amendment headings plus its numbered Decision, ADR-030's numbered heading and the numbered list in a sibling section, ADR-018's bold numbered list) plus a synthetic fixture with two sibling sections each numbering from 1 find every identifier, and no key the source lacks; one-level demotion (including to `####`) loses none; a removed or renumbered identifier is reported; a shortened one is not. A live tripwire asserts those identifiers exist in the real ADRs at HEAD |

---

## Frontend Changes

- `apps/frontend/src/styles/globals.css`: two token values (D9). No component changes.
- `apps/landing`: ADR page (plain + folded builders), concepts index (descriptions, intro copy, shared status
  badges), docs-scope contrast fixes, `package.json` build script.
- `apps/mobile`: none. Its own colours are out of scope (site-review sprint).

## User Guide & Doc Updates

**PR A**
- `docs/adr/template.md`: rewritten in the new shape with writing prompts for each part.
- `docs/adr/ADR-107-plain-language-decision-records.md`: new, written in its own format. Added to the
  `docs/adr/README.md` index and to `ADR_GROUPS` (Foundation group).
- `docs/adr/README.md`: "Format" section describes plain-first records, the writing rule and the trim rule.
- The 12 ADRs, converted.
- `apps/landing` concepts index intro copy: the reader-facing explanation of plain-first records. This is the
  sprint's user-facing doc; no app behaviour changes, so no `docs/guides/` page or onboarding workflow
  (`apps/frontend/src/lib/onboarding/workflows.ts`) changes. Stated here so the omission is deliberate.
- `CLAUDE.md` (+ `AGENTS.md` if it restates the rule): one line in *Docs feedback loop* (new ADRs start from
  `docs/adr/template.md`; plain section gated). Fix *Deployment* "rollback on failure".
- `apps/claude.md` *Authoring docs*: ADR shape; the build regenerates docs. `scripts/claude.md`: the
  `generate-docs.ts` line (no longer "the landing prebuild runs it"), plus the new scripts.
- `docs/gotchas/landing-docs-are-generated-never-authored.md`: correct the mechanism ("the landing prebuild runs
  `generate-docs`" is false under `ignore-scripts`). Its sidecar carries a `verify` check, not a review date, and
  the registry allows exactly one of `verify` or `expires` (`scripts/gotcha-registry.js:82-89`), so no date is
  added.
- `docs/GITHUB_ACTIONS_SETUP.md`: rollback claims.
- `docs/BUGS.md`: BUG-054 and BUG-114 marked fixed on the branch, pending deploy proof.
- `docs/IDEAS.md`: the two sequence edits under *Multi-Sprint Arc*.

**PR B**: the 92 ADRs; ADR-107 → Implemented; `README.md` index status note; the gate covers every ADR.

---

## Critical Implementation Notes

1. **`ignore-scripts=true` kills every `pre*`/`post*` npm script** (`.npmrc`, ADR-061), locally and in CI. Never
   re-add a `prebuild`; the `build` script calls `generate-docs` itself (BUG-054).
2. **A red test in `apps/landing/tests/tdd/` fails `npm test` and the pre-push hook**: the landing jest
   `testMatch` is `**/tests/**/*.test.ts` (`apps/landing/jest.config.js`), so it runs the tdd tier. Write it red,
   implement, and go green before any push. The frontend runs `tests/unit` + `tests/regression` only.
3. **Root `tests/tdd/` never promotes or blocks** (`tests/claude.md:25-30`). Gates for root scripts go straight
   into `tests/regression/` or `tests/unit/`. Workspace tdd tests move to `regression/` with `git mv` once green.
   Never run the promoter, which sweeps unrelated files.
4. **`apps/landing/src/data/docs/` is gitignored but tracked.** Regenerate (`npm run generate-docs --workspace=karmyq-landing`), then `git add -f` the
   changed concept JSON, and restore `build.json`'s SHA/date churn. After BUG-054 the deployed site no longer
   depends on the committed copy, but the copy stays truthful.
5. **ADR-107's slug must be added to `ADR_GROUPS`** or the doc-context drift gate fails (`apps/claude.md:61-65`).
6. **Decision numbers and `§N` markers never change.** Other docs cite them (at least 16: that is what a pattern search for `ADR-NNN decision|§|section…` found on 2026-12-03, e.g.
   "ADR-106 decision 10" ×6, "ADR-103 §1/§2"). A trim may shorten an item's text, never renumber or drop it.
7. **ADR filenames and titles never change.** They are the slug, the nav label, the README index text and the
   citation identifier.
8. **Demoting `##` to `###` under *For builders* is link-safe**: no tracked file links to an anchor inside an ADR
   (0 matches for `ADR-NNN-*.md#…` on 2026-12-03). Re-run that search before PR B's final batch.
9. **Verify the pre-trim SHA before editing**: `git diff --quiet <sha> HEAD -- <file>` must succeed. For PR A the
   SHA is `d800110ce4f173b8eab0a150eed00ec63717fbe5` (`origin/master`, 2026-12-03); none of the 12 ADRs differs on
   this branch.
10. **Record the rollback point inline in `ci.yml`, before the reset.** The host runs the old commit's files at that
    moment; a new helper script would not exist on the first deploy after merge.
11. **The rollback point must survive `deploy.sh`'s re-exec** (`:86-93`). The state file is consumed on first read,
    so the value travels as exported `DEPLOY_ROLLBACK_POINT`. The merge deploy *will* re-exec, because `deploy.sh`
    changes in this PR and `PREVIOUS_COMMIT` now differs from `COMMIT`.
12. **BUG-114 and BUG-054 are proven live only at merge**: the deploy log must show
    `Current commit: <previous master short SHA> (rollback point)`, and the docs BuildStamp on karmyq.org must show
    the merge commit's SHA.
13. **The display gate is false-green unless CI builds first**: extend `ci.yml`'s `build-landing` step that sets
    `REQUIRE_LANDING_BUILD=1` to run `sprint-149-adr-plain-display` too, using `--testPathPatterns` (plural; Jest
    30), never a bare positional pattern.
14. **Contrast gates resolve colours through the app's own CSS** (the live arbiter) and fail closed on anything
    unresolvable. Replace unresolvable classes in scope; never allowlist them.
15. **Plain words must not overstate status.** Accepted is not "in place"; a partly superseded ADR says which part
    changed and links the successor. The fidelity reviewer checks this against the metadata and amendment lines.
16. **License gate**: plain words that mention licensing ("AGPL", "open source", "proprietary") can trip
    `tests/regression/sprint-123-license-consistency-gate.test.ts`, which scans every tracked file
    (`docs/gotchas/license-gate-flags-claim-phrases-in-any-tracked-file.md`). Run it after any such ADR (ADR-092 in
    PR B).
17. **Windows Bash tool**: code containing backslashes, regexes, `$` or apostrophes goes into files written with
    the editor tool, never inline `node -e`, heredocs or `sed`.
18. **Readability check, trim audit and the display test are advisory or skip locally.** Only the format gate,
    the contrast gates, the split test, the build-script test and the rollback test block.
19. **No `npx` for a build step that runs on every deploy.** `npx` downloads a missing package and runs it. Call the
    installed `tsx` binary so a missing one fails closed. Prove the resolution in a scratch package and never
    execute a downloaded tarball (memory `feedback_dependency_briefs_forbid_running_downloads`).
20. **Changing the landing `build` script breaks an existing blocking pin** (`landing-production-css.test.ts:165`,
    `^next build\b`). Update the pin in the same task to check the `next build` segment for `--webpack`; don't
    weaken it to a substring match on the whole script.
21. **Markdown structure is judged by the renderer, not by regexes.** react-markdown + remark-gfm render tilde
    fences and indented code blocks (a 4-space indent after a blank line) as `<pre>`, while a 4-space nested list
    item stays a list, a table without outer pipes as `<table>`, and a setext underline as
    `<h2>`. A line-regex gate misses all four (reproduced 2026-12-03). The format gate renders through
    `apps/landing/scripts/render-markdown.mjs`, which must import exactly what `MarkdownContent.tsx` uses. Run it
    as a child `node` process: Jest's module loader cannot load these ESM packages.
22. **The rollback capture must abort the reset on failure.** The remote heredoc has no `set -e`; guard the capture
    explicitly and test the failure path.
