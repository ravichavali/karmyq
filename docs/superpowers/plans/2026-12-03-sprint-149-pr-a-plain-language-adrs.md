# Sprint 149 PR A: Plain-Language Decision Records (mechanism + first 12) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development
> (recommended) or superpowers:executing-plans to implement this plan task-by-task.
> **Subagent models:** implementers and per-task reviewers run on `sonnet` (`haiku` for a
> one-file mechanical task); only the final whole-branch review runs on `opus`. Pass the
> model on every dispatch; SDD's fix-loop escalation still applies.

**Goal:** Give every Karmyq decision record a gated plain-words opening and a folded technical part on karmyq.org,
prove it on 12 ADRs, and ship the bundled accessibility and deploy fixes (contrast, BUG-054, BUG-114).

**Architecture:** A new ADR shape (`## In plain words` then `## For builders`) is enforced by a root regression gate
and published by a generator split that the landing ADR page renders as plain text plus a native `<details>`. The
landing build regenerates docs itself, and the deploy records its rollback point before CI resets the host.

**Tech Stack:** the canonical stack in `CLAUDE.md` → *System Architecture*. No dependency changes.

**Spec:** [Sprint 149 design](../specs/2026-12-03-sprint-149-plain-language-adrs-design.md). Read its *Decisions*
(D1–D9) and *Gates* table first.
**Version:** v11.122.0 (allocated). **ADR:** ADR-107. **Branch:** reuse `agent/claude/sprint-149-planning`; never
rebase or force-push; merge `origin/master` in if it moves.
**Pre-trim SHA (PR A):** `d800110ce4f173b8eab0a150eed00ec63717fbe5`.

## Global constraints

- One branch, one PR. It also carries the Sprint 148 post-merge records already on this branch; the PR body says so.
- No new dependencies, no `npx` in any build path, no demo-host or demo-data operation, no master push.
- Read local context before editing: `apps/claude.md` (landing), `apps/frontend/claude.md`, `tests/claude.md`,
  `scripts/claude.md`; run `node scripts/gotcha-check.js --for <paths>` for each task's files.
- Checkpoint after every ≤3 tasks: commit, update `.claude/handoff/CURRENT_HANDOFF.md` task table (task, state, SHA,
  evidence), say what you are waiting on.
- `/pre-commit-check` runs only in Task 14. Intermediate commits keep normal git hooks.

## Review focus

1. Every ADR trim keeps every decision, its number, constraints, amendments, rejected alternatives and status
   (Tasks 10–11; the ledger and trim audit are the evidence).
2. The display gate actually runs in CI (`REQUIRE_LANDING_BUILD=1` step) and is not a vacuous skip (Task 5).
3. The rollback point survives `deploy.sh`'s re-exec and is not lost to a `$(...)` subshell (Task 9).
4. Contrast gates resolve through the live CSS and fail closed on unresolvable classes (Tasks 6–7).
5. `generate-docs` fails closed when `tsx` is absent and never downloads (Task 4).

---

## File Map

### New files to create
| File | Responsibility |
|------|---------------|
| `docs/adr/ADR-107-plain-language-decision-records.md` | The decision, in its own format |
| `tests/regression/sprint-149-adr-format-gate.test.ts` | Blocking ADR shape gate with `CONVERTED` ratchet and failing fixtures |
| `apps/landing/tests/tdd/sprint-149-adr-split.test.ts` (→ `regression/`) | `splitAdr` exact outputs |
| `apps/landing/tests/tdd/sprint-149-build-regenerates-docs.test.ts` (→ `regression/`) | Build script shape; no `pre*`/`post*`; no `npx` |
| `tests/regression/sprint-149-adr-plain-display.test.ts` | Built HTML: plain before a closed `<details>` |
| `apps/landing/src/components/docs/adrStatus.ts` | One status → badge class map for index and detail pages |
| `apps/landing/tests/tdd/sprint-149-docs-contrast.test.ts` (→ `regression/`) | Docs-scope text colour contrast, fail closed |
| `apps/frontend/tests/tdd/sprint-149-text-contrast.test.ts` (→ `regression/`) | App text tokens ≥ 4.5:1 on every surface token |
| `scripts/readability-check.js` | Warn-only readability detectors + CLI |
| `scripts/adr-trim-audit.js` | Before/after decision-identifier audit (local review aid) |
| `tests/unit/sprint-149-readability-check.test.ts` | Detector fixtures; CLI exit 0 |
| `tests/unit/sprint-149-adr-trim-audit.test.ts` | Audit fixtures |
| `scripts/lib/deploy-rollback-point.sh` | `read_rollback_point` (BUG-114) |
| `tests/regression/sprint-149-deploy-rollback-point.test.ts` | Sandbox proof using the real `ci.yml` heredoc |
| `docs/superpowers/plans/2026-12-03-sprint-149-adr-rewrite-ledger.md` | Per-ADR rewrite evidence (PR A and PR B) |

### Existing files to modify
| File | Change |
|------|--------|
| `docs/adr/template.md` | New plain-first shape with writing prompts |
| `docs/adr/README.md` | Format section; ADR-107 index entry |
| 12 ADRs: 054, 063, 081, 083, 082, 105, 065, 075, 076, 017, 018, 088 | Plain words + trimmed builders part |
| `scripts/generate-docs.ts` | `splitAdr`; `plain`/`builders` fields; description fix; ADR-107 in `ADR_GROUPS` |
| `apps/landing/package.json` | `build` runs `generate-docs`; drop `prebuild`; `generate-docs` calls `tsx` directly |
| `apps/landing/src/app/docs/concepts/[slug]/page.tsx` | Plain first + `<details>` builders; shared badges |
| `apps/landing/src/app/docs/concepts/page.tsx` | Plain intro copy; shared badges; contrast |
| `apps/landing/src/app/docs/**`, `apps/landing/src/components/docs/**` | Contrast class fixes |
| `apps/landing/src/app/globals.css` | `.docs-prose` blockquote (and any failing rule); `details`/`summary` focus style |
| `apps/frontend/src/styles/globals.css` | `:37-38` token values (D9) |
| `scripts/feedback-loop.js` | Advisory readability items for staged docs |
| `package.json` | `docs:readability` script; version 11.122.0 |
| `package-lock.json` | version 11.122.0 (root `version` and `packages[""].version` only) |
| `.github/workflows/ci.yml` | Record rollback point before reset; honest failure text; `build-landing` runs display test + regeneration proof |
| `scripts/deploy.sh` | Source the lib; rollback-point log line; header comment; failure summary |
| `CLAUDE.md` (tracked as `claude.md`), `AGENTS.md` if needed | Template line; Deployment rollback wording |
| `apps/claude.md`, `scripts/claude.md` | Authoring docs; generator line; new scripts |
| `docs/gotchas/landing-docs-are-generated-never-authored.md` | Mechanism correction; review date |
| `docs/GITHUB_ACTIONS_SETUP.md` | `:13,123,211` rollback claims |
| `docs/BUGS.md` | BUG-054, BUG-114 fixed on branch (pending deploy proof) |
| `docs/IDEAS.md` | Sequence edits (spec → *Multi-Sprint Arc*) |
| `.claude/handoff/CURRENT_HANDOFF.md` | Checkpoints |

---

## ⚠️ Critical Implementation Notes (read before Task 2)

Copied from the spec, verbatim in substance:

1. **`ignore-scripts=true` kills every `pre*`/`post*` npm script** (`.npmrc`, ADR-061), locally and in CI. Never
   re-add a `prebuild`; the `build` script calls `generate-docs` itself (BUG-054).
2. **A red test in `apps/landing/tests/tdd/` fails `npm test` and the pre-push hook**: the landing jest
   `testMatch` is `**/tests/**/*.test.ts`. Write it red, implement, go green before any push. The frontend runs
   `tests/unit` + `tests/regression` only.
3. **Root `tests/tdd/` never promotes or blocks.** Gates for root scripts go straight into `tests/regression/` or
   `tests/unit/`. Workspace tdd tests move to `regression/` with `git mv` once green; never run the promoter.
4. **`apps/landing/src/data/docs/` is gitignored but tracked.** Regenerate, `git add -f` the changed concept JSON,
   restore `build.json`'s SHA/date churn (`git restore apps/landing/src/data/docs/build.json`).
5. **ADR-107's slug must be added to `ADR_GROUPS`** or the doc-context drift gate fails.
6. **Decision numbers and `§N` markers never change** (at least 16 by pattern search, e.g. "ADR-106 decision 10" ×6; R2 finds the rest per ADR).
7. **ADR filenames and titles never change.**
8. **Demoting `##` to `###` under *For builders* is link-safe** (0 anchor links into ADRs on 2026-12-03).
9. **Verify the pre-trim SHA before editing**: `git diff --quiet d800110ce4f173b8eab0a150eed00ec63717fbe5 HEAD -- <file>`.
10. **Record the rollback point inline in `ci.yml`, before the reset.** The host has the old commit's files then.
11. **The rollback point must survive `deploy.sh`'s re-exec** (`:86-93`) as exported `DEPLOY_ROLLBACK_POINT`. A
    function that `export`s inside `$(...)` exports nothing: call it as a statement, then read the variable.
12. **BUG-114 and BUG-054 are proven live only at merge** (deploy log rollback-point line; karmyq.org BuildStamp
    shows the merge SHA; step 7 log shows "Generating concepts from ADRs...").
13. **The display gate is false-green unless CI builds first**: extend the `build-landing` step that sets
    `REQUIRE_LANDING_BUILD=1`; use `--testPathPatterns` (plural).
14. **Contrast gates resolve colours through the app's own CSS** and fail closed on anything unresolvable.
15. **Plain words must not overstate status.**
16. **License gate**: plain words mentioning licensing can trip `sprint-123-license-consistency-gate`.
17. **Windows Bash tool**: code with backslashes, regexes, `$` or apostrophes goes into files via the editor tool.
18. Only the format gate, contrast gates, split test, build-script test and rollback test block.
19. **No `npx` in a build step that runs on every deploy.** Call the installed `tsx`; prove resolution in a scratch
    package; never execute a downloaded tarball.

---

## Task 1: Resume the branch and record the baseline

**Files:** none changed.

- [ ] **Confirm live state** — `git status -sb`, `git fetch origin`, `gh pr list`, `git log --oneline origin/master -3`.
  If `origin/master` moved past `d800110c`, merge it in (`git merge origin/master`) and re-run step 9's
  `git diff --quiet` for the 12 ADRs against the new master SHA; if any differs, use the newer master SHA as the
  pre-trim SHA for that file and note it in the ledger.
- [ ] **Baseline the blocking suites** (record command, exit status and SHA in the handoff):

```bash
npm test; echo "exit=$?"
git status --short   # generate-docs churn from the landing test: restore it, don't commit it
```

- [ ] **Gotchas** — `node scripts/gotcha-check.js --for docs/adr/template.md scripts/generate-docs.ts apps/landing/package.json apps/landing/src/app/globals.css apps/frontend/src/styles/globals.css .github/workflows/ci.yml scripts/deploy.sh scripts/feedback-loop.js`
  and read each named file.

---

## Task 2: ADR format gate, template and ADR-107

**Files:**
- Create: `tests/regression/sprint-149-adr-format-gate.test.ts`, `docs/adr/ADR-107-plain-language-decision-records.md`
- Modify: `docs/adr/template.md`, `docs/adr/README.md`, `scripts/generate-docs.ts` (`ADR_GROUPS` only)

- [ ] **Write the gate first (red on fixtures).** A pure `checkAdr(markdown, fileName)` returns violation strings;
  the suite (a) proves every rule fails on a fixture, (b) runs over every real ADR in scope.

```typescript
// Scope: ADRs numbered >= 107, plus the migration ratchet below. PR B's final batch replaces
// this list with "every ADR" and deletes it. It is a policy list, not a mirror of live state.
const CONVERTED: string[] = [];

const PLAIN = 'In plain words';
const BUILDERS = 'For builders';
const PERMALINK = (file: string) =>
  new RegExp(`https://github\\.com/ravichavali/karmyq/blob/[0-9a-f]{40}/docs/adr/${escapeRe(file)}\\)`);

export function checkAdr(md: string, file: string): string[] {
  const v: string[] = [];
  const body = stripFences(md);                 // headings inside ``` blocks don't count
  const h1 = [...body.matchAll(/^# (.+)$/gm)];
  if (h1.length !== 1 || !md.trimStart().startsWith('# ')) v.push('exactly one H1, first line');
  const h2 = [...body.matchAll(/^## (.+)$/gm)].map((m) => m[1].trim());
  if (h2.length !== 2 || h2[0] !== PLAIN || h2[1] !== BUILDERS)
    v.push(`H2 sequence must be [${PLAIN}, ${BUILDERS}], got [${h2.join(', ')}]`);
  const plain = section(md, PLAIN);             // text between the two H2s
  if (plain !== null) {
    const words = plain.split(/\s+/).filter(Boolean).length;
    if (words === 0) v.push('plain section empty');
    if (words > 300) v.push(`plain section ${words} words > 300`);
    if (/^#{1,6} /m.test(plain)) v.push('plain section contains a heading');
    if (/^```/m.test(plain)) v.push('plain section contains code');
    if (/^\s*\|.*\|\s*$/m.test(plain)) v.push('plain section contains a table');
  }
  const n = Number(/^ADR-(\d+)/.exec(file)?.[1]);
  if (n < 107 && !PERMALINK(file).test(section(md, BUILDERS) ?? ''))
    v.push('pre-trim permalink to this file at a 40-hex SHA missing');
  return v;
}
```

  Fixtures, each asserting the exact violation: no plain section; plain not first; extra `## Context` H2; empty
  plain; 301-word plain; heading in plain; fence in plain; table in plain; <107 without permalink; permalink naming
  another file; permalink with a short SHA; a valid fixture returning `[]`; a `## ` line inside a code fence not
  counted. Real-file case: every ADR with number ≥107 or listed in `CONVERTED` returns `[]`.

```bash
cd tests && npx jest regression/sprint-149-adr-format-gate.test.ts
```
  Expected now: fixture cases pass (they assert violations), the real-file case passes vacuously only if no
  ADR ≥107 exists. Add a case asserting the in-scope set is non-empty once ADR-107 exists (red until the next step).

- [ ] **Write `docs/adr/template.md`** in the new shape: H1 + metadata (`Status` from the fixed list
  Proposed | Accepted | Implemented | Superseded by ADR-YYY | Deprecated; `Date`; `Deciders`; `Related`), then
  `## In plain words` with four prompts (what we decided; why it matters to people; what it means for you; whether
  it still holds), the writing rule in one short list, the 300-word cap; then `## For builders` with `### Context`,
  `### Decision` (numbered; numbers never change), `### Consequences`, `### Alternatives considered`,
  `### References`.
- [ ] **Write ADR-107** from the template, Status **Accepted**. Numbered decisions (keep these numbers):
  1. Record shape (plain first, builders second, technical sections nested).
  2. Plain-section content and limits (four questions; ≤300 words; no headings, code, tables).
  3. Writing rule for all published content (ADRs, concept pages, guides, karmyq.org copy, in-app text): short
     sentences, everyday words, define terms at first use, no unexplained acronyms, speak to the reader; text and
     background colours meet WCAG 2.x AA 4.5:1.
  4. Trimming existing records (spec D8 keep/cut/link; a trim never changes a decision; changing one takes an
     amendment or a new ADR).
  5. Website display (plain shown; builders folded in a native disclosure; index uses the plain description).
  6. Enforcement (blocking shape gate for 107+ and converted records; warn-only readability; contrast gates).
  7. Titles and filenames are identifiers and don't change.
  Alternatives considered: summary card above the full ADR; two pages per ADR; body preserved verbatim (each with
  why not chosen, from the 2026-12-03 decisions). Implementation status: PR A mechanism; PR B completes the 92.
- [ ] **Index and nav**: add ADR-107 to `docs/adr/README.md` (Core Architecture list, "— Accepted") and its slug
  `adr-107-plain-language-decision-records` as the first entry of the Foundation group in `ADR_GROUPS`.
- [ ] **Verify**

```bash
cd tests && npx jest regression/sprint-149-adr-format-gate.test.ts regression/doc-context-drift-gate.test.ts
npm run docs:readability -- docs/adr/ADR-107-plain-language-decision-records.md   # after Task 8; skip now
```

---

## Task 3: Generator split and descriptions

**Files:**
- Create: `apps/landing/tests/tdd/sprint-149-adr-split.test.ts`
- Modify: `scripts/generate-docs.ts`

- [ ] **Test first.** Import `splitAdr` from `../../../../scripts/generate-docs` (export it). The file ends with an
  unconditional `main();` today, so importing it would regenerate every doc: guard it as
  `if (require.main === module) main();` and confirm `npm run generate-docs` still runs it under `tsx`. Exact-value
  cases:
  - Converted fixture → `plain` equals the section body (trimmed); `builders` equals the `## For builders` body;
    `description` equals the first plain paragraph with `**`, `_`, backticks and link syntax stripped.
  - 230-character first paragraph → description ≤200 chars, ends at a word boundary with `…`.
  - Unconverted fixture whose first lines are `**Status**: Accepted` / `**Date**: …` → `plain` null; description is
    the first non-metadata paragraph (the Context text), never a `**Key**:` line.
  - Real ADR-083 before conversion → description does not start with `**`.
  Red now (no export).
- [ ] **Implement** `splitAdr` and use it in `generateConcepts` (`:193-235`): write `plain`, `builders`,
  `description` into each concept JSON and `concepts.json` entries; keep `content`.
- [ ] **Verify and regenerate**

```bash
cd apps/landing && npx jest tests/tdd/sprint-149-adr-split.test.ts && cd ../..
npm run generate-docs --workspace=karmyq-landing
node -e "const c=require('./apps/landing/src/data/docs/concepts.json').concepts;console.log(c.filter(x=>x.description.startsWith('**')).length)"
# expected: 0
git restore apps/landing/src/data/docs/build.json
git add -f apps/landing/src/data/docs/concepts.json apps/landing/src/data/docs/concepts/
```

- [ ] **Checkpoint** (Tasks 1–3): commit, update the handoff task table.

---

## Task 4: The landing build regenerates docs (BUG-054), failing closed

**Files:**
- Create: `apps/landing/tests/tdd/sprint-149-build-regenerates-docs.test.ts`
- Modify: `apps/landing/package.json`, `.github/workflows/ci.yml` (`build-landing` → "Verify docs output")

- [ ] **Prove the resolution in a scratch package first** (in the session scratchpad, not the repo; no network, no
  downloaded code). Make a two-level npm workspace whose root has `node_modules/.bin/fake-tsx` (a tiny script) and
  whose workspace script calls `fake-tsx`. Confirm `npm run <script> --workspace=<ws>` finds the root `.bin`, and
  that removing it gives "command not found" with a nonzero exit (no download attempt). Record the result in the
  handoff. If root `.bin` is **not** on the path, use `node ../../node_modules/tsx/dist/cli.mjs` instead, after
  confirming that path exists in `node_modules/tsx/package.json` `bin`.
- [ ] **Test first** (red): `build` starts with `npm run generate-docs && `; `generate-docs` does not contain
  `npx`; no key of `scripts` matches `/^(pre|post)/`.
- [ ] **Implement**: `"generate-docs": "tsx ../../scripts/generate-docs.ts"` (or the proven alternative),
  `"build": "npm run generate-docs && next build --webpack"`, delete `"prebuild"`.
- [ ] **CI live proof**: append to `build-landing`'s "Verify docs output" step:

```bash
built=$(node -p "require('./apps/landing/src/data/docs/build.json').commitSha")
head=$(git rev-parse --short HEAD)
[ "$built" = "$head" ] || { echo "FAIL: docs not regenerated by the build ($built != $head)"; exit 1; }
```
  Also rename the step "Generate docs and build landing page" only if its name is now true (it is).
- [ ] **Verify**

```bash
cd apps/landing && npx jest tests/tdd/sprint-149-build-regenerates-docs.test.ts && npm run build; echo "exit=$?"
node -p "require('./src/data/docs/build.json').commitSha"; git rev-parse --short HEAD   # must match
cd ../.. && git restore apps/landing/src/data/docs/build.json
```
  If the local Windows build fails for an environment reason unrelated to this change, record the error and rely on
  CI's `build-landing` job as the arbiter; don't work around it in the build script.

---

## Task 5: ADR page display, index copy and the display gate

**Files:**
- Create: `apps/landing/src/components/docs/adrStatus.ts`, `tests/regression/sprint-149-adr-plain-display.test.ts`
- Modify: `apps/landing/src/app/docs/concepts/[slug]/page.tsx`, `apps/landing/src/app/docs/concepts/page.tsx`,
  `apps/landing/src/app/globals.css`, `.github/workflows/ci.yml` (`build-landing` CSS step)

- [ ] **Display test first.** Mirror `landing-production-css.test.ts`'s `REQUIRE_LANDING_BUILD` pattern: find
  `apps/landing/out/docs/concepts/<slug>/index.html` (`next.config` sets `trailingSlash: true`) for one converted ADR
  (ADR-107 now; ADR-083 after Task 10). Assert: a known sentence from its plain section appears; it appears before
  the first `<details`; that `<details` has no `open` attribute; a known builders sentence appears after it, inside
  it; the `<summary>` text is "For builders: the full technical record". Missing build: skip locally, fail when
  `REQUIRE_LANDING_BUILD` is set. Add a fixture case proving the HTML predicate fails when the builders text sits
  before `<details>`.
- [ ] **Implement the page**: when `doc.plain` is set, render `<MarkdownContent content={doc.plain} />`, then
  `<details className="adr-builders mt-8"><summary>For builders: the full technical record</summary>
  <MarkdownContent content={doc.builders} /></details>`; otherwise today's `content` rendering. Add `plain?` and
  `builders?` to `AdrDoc`. Add `.adr-builders summary` styles in `globals.css`: pointer cursor, `karmyq-brown-900`
  text, visible `:focus-visible` outline (`karmyq-green-600`, 2px, offset 2px).
- [ ] **Shared badges**: `adrStatus.ts` exports `adrStatusClasses(status)` using karmyq palette pairs (implemented →
  `bg-karmyq-green-50 text-karmyq-green-800`, accepted → `bg-karmyq-teal-50 text-karmyq-teal-800`, proposed →
  `bg-karmyq-orange-50 text-karmyq-orange-800`, superseded/deprecated/unknown → `bg-karmyq-brown-100
  text-karmyq-brown-800`); Task 6's gate confirms every pair. Both pages import it; delete both inline maps.
- [ ] **Index copy** (plain words, ≤60 words): what these records are; each opens in plain words; the full
  technical record is one click away on each page.
- [ ] **CI**: change the `build-landing` "Verify landing production CSS" run line to
  `cd tests && npx jest --testPathPatterns 'regression/(landing-production-css|sprint-149-adr-plain-display)' --verbose`
  and rename the step to cover both. Keep `REQUIRE_LANDING_BUILD: '1'`.
- [ ] **Verify**

```bash
cd apps/landing && npm run build && cd ../../tests && REQUIRE_LANDING_BUILD=1 npx jest --testPathPatterns 'regression/sprint-149-adr-plain-display'
```
  Then remove the build output from the tree if it is untracked noise (`apps/landing/out`, `.next` are ignored;
  confirm with `git status --short`).

---

## Task 6: Landing docs contrast gate and fixes

**Files:**
- Create: `apps/landing/tests/tdd/sprint-149-docs-contrast.test.ts`
- Modify: files under `apps/landing/src/app/docs/**`, `apps/landing/src/components/docs/**`,
  `.docs-prose` rules in `apps/landing/src/app/globals.css`

- [ ] **Test first.** Helpers (in the test file): parse the landing `@theme` block of `globals.css` into a
  `name → hex` map (`--color-karmyq-brown-700` → `#8b5b3f`; add `white` `#ffffff`, `black` `#000000`); WCAG
  relative luminance and ratio (as in the spec's measurements). Collect, from every `.tsx` in scope, each
  `className` string literal and template-literal static part, plus each `@apply` line inside `.docs-prose` rules.
  For each token `text-<colour>` (after stripping variant prefixes such as `hover:`, `group-hover:`): resolve via
  the theme map; **unresolvable → violation** (Tailwind default palette, `/opacity`, `[arbitrary]`). Background:
  the `bg-<colour>` in the same string if present (unresolvable → violation), else each docs surface
  (`karmyq-warmWhite`, `white`, `karmyq-brown-50`). Ratio < 4.5 → violation `file: class on bg = ratio`.
  Non-colour `text-*` utilities (`text-sm`, `text-left`, `text-xs`…) are skipped by an explicit size/alignment
  list. Fixture cases: `text-karmyq-brown-500` fails at 3.21 on warmWhite; `text-gray-500` fails as unresolvable;
  `bg-karmyq-green-50 text-karmyq-green-800` passes; `hover:text-karmyq-brown-400` fails.
  Red now on the real files.
- [ ] **Fix** each violation in scope: brown-300/400/500/600 text → brown-700 (secondary) or brown-800 (primary);
  `.docs-prose blockquote` → brown-700; replace any Tailwind default-palette colour class in scope with a karmyq one.
  Footer, home page, `how-it-works`, JoinForm, `landing/primitives.tsx` stay as they are (site-review sprint).
- [ ] **Verify**

```bash
cd apps/landing && npx jest tests/tdd/sprint-149-docs-contrast.test.ts
```

- [ ] **Checkpoint** (Tasks 4–6): commit, handoff task table.

---

## Task 7: App muted-text tokens

**Files:**
- Create: `apps/frontend/tests/tdd/sprint-149-text-contrast.test.ts`
- Modify: `apps/frontend/src/styles/globals.css:37-38`

- [ ] **Test first.** Parse `@theme` from the real `globals.css`. Text tokens: `--color-text`, `--color-text-muted`,
  `--color-text-subtle`. Surfaces: `--color-surface`, `--color-surface-raised`, every `--color-*-light` token, and
  `#ffffff`. Assert each pair ≥ 4.5 with exact expected ratios for the two changed tokens on cream (7.22 and 5.40,
  to 2 decimals). Pure-function case proving red on the old values (`#b48455` on `#faf8f3` = 3.10).
  Red now.
- [ ] **Implement**: `--color-text-muted: #714a38; /* karmyq-brown-800 */`,
  `--color-text-subtle: #8b5b3f; /* karmyq-brown-700 */`.
- [ ] **Verify** — `cd apps/frontend && npx jest tests/tdd/sprint-149-text-contrast.test.ts`, then
  `git mv` the file to `tests/regression/` and run `npx jest tests/regression/sprint-149-text-contrast.test.ts`.
- [ ] **Visual check (human-judgment item, record in the PR's validation ledger)**: run the frontend locally and
  screenshot the dashboard, a community page and a profile at 1440px and 390px; confirm muted copy is still visibly
  secondary to body text.

---

## Task 8: Writing tools — readability check and trim audit

**Files:**
- Create: `scripts/readability-check.js`, `scripts/adr-trim-audit.js`, `tests/unit/sprint-149-readability-check.test.ts`,
  `tests/unit/sprint-149-adr-trim-audit.test.ts`
- Modify: `scripts/feedback-loop.js`, `package.json` (`"docs:readability": "node scripts/readability-check.js"`)

- [ ] **Readability tests first** (exact findings):
  - `findLongSentences(text, 25)` on a 26-word sentence → one finding with its line number and word count; 25 words
    → none; sentences split on `.`, `?`, `!` followed by space/end; list items count as sentences.
  - `findUnexplainedAcronyms(text)`: `RLS` alone → finding; `row-level security (RLS)` earlier in the document →
    none; `RLS (row-level security)` → none; `OK`, `US`, `UK`, `PDF`, `FAQ` → none; `ADR-083` → none (identifier);
    acronyms in fenced code, inline code and link URLs → none.
  - `extractCheckedText(file, md)`: for `docs/adr/*` only the `## In plain words` body; for `docs/concepts/*` and
    `docs/guides/*` the whole file minus code, tables and link targets; other paths → skipped.
  - CLI with findings exits **0** and prints `file:line: message`; with no paths it uses
    `git diff --name-only $(git merge-base HEAD origin/master)` filtered to those globs.
- [ ] **Implement** `scripts/readability-check.js` (exports detectors; CLI under `require.main === module`). In
  `scripts/feedback-loop.js`, for staged files matching the globs, append an advisory "Readability (warn-only)"
  block listing findings (cap 20 lines, then "…N more").
- [ ] **Trim-audit tests first**: `extractIdentifiers(md)` returns `{ status, numbered: ['Decision 1: <first 8
  words>', …], sections: ['§1', …], amendments: [...], alternatives: [...] }` from fixtures covering numbered lists
  under `Decision` headings at `##` and `###` level, `**Decision N**` labels, `§N` markers, `Amendment` headings and
  lines, and `Alternative` headings. `diffIdentifiers(before, after)` lists missing ones by key (number or label);
  a renumbered item counts as missing; shortened text with the same number does not.
- [ ] **Implement** `scripts/adr-trim-audit.js` (`--before <sha> <file>`: reads the before text with
  `git show <sha>:<file>` via `execFileSync` argv, never a shell string). Exit 0 always; prints missing identifiers.
- [ ] **Verify** — `cd tests && npx jest unit/sprint-149-readability-check.test.ts unit/sprint-149-adr-trim-audit.test.ts`

---

## Task 9: BUG-114 — record the rollback point before CI resets the host

**Files:**
- Create: `scripts/lib/deploy-rollback-point.sh`, `tests/regression/sprint-149-deploy-rollback-point.test.ts`
- Modify: `.github/workflows/ci.yml` (Pre-deploy cleanup `:441-451`, Deployment summary `:525`, Notify on failure
  `:527-538`), `scripts/deploy.sh` (`:12-16` header, step 1 `:58-63`, failure summary `:401-408`)

- [ ] **Test first** (in a temp dir under the OS temp; `git init --bare origin.git`; a `seed` clone commits A, pushes,
  then commits B and pushes; a `karmyq` clone checked out at A plays the host; `HOME` points at the sandbox):
  1. Parse `ci.yml` with `yaml`; take the `Pre-deploy cleanup` step's `run`; extract the heredoc body between
     `<< 'ENDSSH'` and `ENDSSH`. Run it with `bash -c` under the sandbox `HOME`. Assert the host is now at B and
     `$HOME/.karmyq-deploy-rollback-point` holds A's full SHA. (The body's `sudo rm -rf services/...` runs relative
     to the sandbox; it is harmless there and swallowed by `|| true` where `sudo` is absent.)
  2. `bash -c 'source scripts/lib/deploy-rollback-point.sh; read_rollback_point "$HOST"; echo "$DEPLOY_ROLLBACK_POINT"'`
     → prints A; the state file is gone afterwards.
  3. Re-exec: with `DEPLOY_ROLLBACK_POINT` exported as A, run a child `bash` that sources the lib and calls
     `read_rollback_point` → A, even though the file is gone and HEAD is B.
  4. No file, no env → HEAD (B).
  5. File holding a non-commit string → HEAD, with a warning on stderr.
  5b. File holding A but with mtime 61 minutes ago (`touch -d '61 minutes ago'`) → HEAD, stale warning, file gone.
     Note: `find -mmin` and `touch -d` are GNU; they work in Git Bash and on the Ubuntu CI runner and demo host.
  6. Ordering guard on the real `ci.yml`: in that heredoc, the line writing the rollback file comes before
     `git reset --hard`. Prove the guard fails on a fixture with the two lines swapped.
  7. `deploy.sh` step 1 sources the lib and calls `read_rollback_point` as a statement (not inside `$(...)`); prove
     the predicate fails on a fixture using `PREVIOUS_COMMIT=$(read_rollback_point …)`.
  Red now.
- [ ] **Implement the lib**

```bash
#!/bin/bash
# Sourced by scripts/deploy.sh (BUG-114). CI's "Pre-deploy cleanup" step writes the host's HEAD to
# the state file BEFORE resetting to origin/master; this reads it once and exports it so the
# value survives deploy.sh's re-exec. Call as a statement — inside $(...) the export is lost.
DEPLOY_ROLLBACK_STATE_FILE="${DEPLOY_ROLLBACK_STATE_FILE:-$HOME/.karmyq-deploy-rollback-point}"

read_rollback_point() {
  local repo_dir="$1" sha=""
  if [ -n "${DEPLOY_ROLLBACK_POINT:-}" ]; then
    sha="$DEPLOY_ROLLBACK_POINT"
  elif [ -f "$DEPLOY_ROLLBACK_STATE_FILE" ]; then
    sha="$(tr -d '[:space:]' < "$DEPLOY_ROLLBACK_STATE_FILE")"
    local fresh
    fresh="$(find "$DEPLOY_ROLLBACK_STATE_FILE" -mmin -60 2>/dev/null)"
    rm -f "$DEPLOY_ROLLBACK_STATE_FILE"
    if [ -z "$fresh" ]; then
      echo "[WARN] rollback-point file older than 60 minutes (left by a failed CI run?); using HEAD" >&2
      sha=""
    elif ! git -C "$repo_dir" cat-file -e "${sha}^{commit}" 2>/dev/null; then
      echo "[WARN] rollback-point file held '${sha}', not a commit in ${repo_dir}; using HEAD" >&2
      sha=""
    fi
  fi
  [ -n "$sha" ] || sha="$(git -C "$repo_dir" rev-parse HEAD)"
  export DEPLOY_ROLLBACK_POINT="$sha"
}
```

- [ ] **`ci.yml` Pre-deploy cleanup**: insert before `git fetch origin master`:
  `git rev-parse HEAD > ~/.karmyq-deploy-rollback-point  # BUG-114: before the reset below`.
- [ ] **`deploy.sh` step 1**: replace `:62-63` with
  `source "$APP_DIR/scripts/lib/deploy-rollback-point.sh"`, `read_rollback_point "$APP_DIR"`,
  `PREVIOUS_COMMIT=$(git rev-parse --short "$DEPLOY_ROLLBACK_POINT")`,
  `log_info "Rollback point: $PREVIOUS_COMMIT (the commit deployed before this run)"`.
  Header `:12` → "Read the rollback point (recorded by CI before its reset)"; `:16` → drop "(auto-rollback if
  fail)". Failure summary: print `Rollback point: $PREVIOUS_COMMIT. No automatic rollback ran; to restore, revert
  the merge on master through a PR (every master push redeploys).`
  Known one-time edge: a *manual* `deploy.sh` run that crosses this change re-execs into the new version without the
  exported value and reports HEAD. Note it in `scripts/claude.md`.
- [ ] **`ci.yml` text**: `:525` → `echo "  ✅ Rollback point recorded before deploy (no automatic rollback)"`;
  Notify on failure → "No automatic rollback ran. The rollback point is in the 'Deploy to karmyq.com' step log.
  To restore it, revert the merge on master through a PR (every master push redeploys)." Keep the manual-deploy
  lines.
- [ ] **Verify** — `cd tests && npx jest regression/sprint-149-deploy-rollback-point.test.ts`; also
  `bash -n scripts/deploy.sh scripts/lib/deploy-rollback-point.sh`.
- [ ] **Checkpoint** (Tasks 7–9): commit, handoff task table.

---

## ADR rewrite procedure (Tasks 10–11; PR B uses it unchanged)

`PRETRIM=d800110ce4f173b8eab0a150eed00ec63717fbe5` for PR A. For each ADR:

- **R1 Pre-trim check**: `git diff --quiet $PRETRIM HEAD -- docs/adr/<file>`; exit 0 required.
- **R2 Read** the whole ADR, its metadata (`Supersedes`, `Builds on`, amendments), the ADRs that amend or replace
  it (`git grep -n "ADR-NNN" docs/adr`), and what other docs cite from it (`git grep -n "ADR-NNN"` outside
  `docs/adr`), so "whether it still holds" is right and cited numbers survive.
- **R3 Plain words** (target 100–250 words, cap 300): what we decided; why it matters to people; what it means for
  you; whether it still holds. ADR-107 decision 3 writing rule. No headings, code or tables.
- **R4 Restructure**: add `## In plain words` before the first former `##`; add `## For builders`, the pre-trim note
  (`> Trimmed in Sprint 149 for readability. Full earlier text: [ADR-NNN at <8-char sha>](https://github.com/ravichavali/karmyq/blob/$PRETRIM/docs/adr/<file>)`),
  then demote every former heading one level.
- **R5 Trim** (D8). Keep: every decision and its number, constraints and invariants, amendments, rejected
  alternatives with the reason, status and metadata. Cut: restatements, deploy logs, CI-run lists, step-by-step
  build narratives, SQL that lives in a migration (replace with the migration's path). Never add a new claim.
- **R6 Audit**: `node scripts/adr-trim-audit.js --before $PRETRIM docs/adr/<file>`. Restore each missing identifier,
  or record in the ledger why it is safe (e.g. a duplicate restatement of decision 2).
- **R7 Gate**: add the filename to `CONVERTED`; run the format gate; `npm run docs:readability -- docs/adr/<file>`
  and fix reasonable findings.
- **R8 Regenerate**: `npm run generate-docs --workspace=karmyq-landing`; `git add -f` the ADR's concept JSON and
  `concepts.json`; `git restore apps/landing/src/data/docs/build.json`.
- **R9 Ledger row**: ADR | words before → after | plain words | audit missing → disposition | reviewer verdict | SHA.
- **R10 Fidelity review** (once per task, fresh `sonnet` reviewer): input is `git diff $PRETRIM -- <files>`, the
  audit outputs and the ledger rows. Checks: every decision, number, constraint, amendment, rejected alternative and
  status preserved; plain words accurate and not overstating status (Accepted is not "in place"); nothing new
  claimed. Verify each finding with `review-response` before applying; record verdicts in the ledger.
- **R11 Commit** at most 4 ADRs per commit: `docs(adr): plain words + trim ADR-NNN, … (Sprint 149)`.

---

## Task 10: Rewrite the four graph ADRs

**Files:**
- Create: `docs/superpowers/plans/2026-12-03-sprint-149-adr-rewrite-ledger.md` (header, column legend, PRETRIM)
- Modify: `docs/adr/ADR-054-trust-graph-architecture.md` (684 words), `ADR-063-canonical-trust-metric-and-unified-graph.md`
  (624), `ADR-081-belonging-graph-system.md` (1,853), `ADR-083-contextual-belonging-graph-rendering.md` (823);
  `tests/regression/sprint-149-adr-format-gate.test.ts` (`CONVERTED`); regenerated concept JSON

- [ ] **R1–R9 for each**, in the order 054, 063, 081, 083 (each builds on the previous; ADR-083 partly supersedes
  063 and 081, so their plain words say which part changed and link ADR-083).
- [ ] **R10 fidelity review** of all four; apply verified findings.
- [ ] **Point the display test at ADR-083** (it now has a plain section) and rebuild once to confirm it passes.
- [ ] **Verify**

```bash
cd tests && npx jest regression/sprint-149-adr-format-gate.test.ts regression/doc-context-drift-gate.test.ts
```

---

## Task 11: Rewrite the eight most-cited and karmyq.org-facing ADRs

**Files:**
- Modify: ADR-082 (1,705 words), ADR-105 (1,048), ADR-065 (363), ADR-075 (625), ADR-076 (962), ADR-017 (830),
  ADR-018 (1,052), ADR-088 (2,172); `CONVERTED`; regenerated JSON; ledger

- [ ] **R1–R9 for each.** ADR-105 is cited 7 times from guides and concept pages: re-read those citations so the
  plain words match what readers are told there. ADR-082's plain words must keep "reputation numbers stay private"
  exact. ADR-088 is about test tiers; its plain words are for contributors, and it says so.
- [ ] **R10 fidelity review** of all eight.
- [ ] **License gate** if any plain words mention licensing:
  `cd tests && npx jest regression/sprint-123-license-consistency-gate.test.ts`.
- [ ] **Verify** — format gate + drift gate as in Task 10; `npm run docs:readability -- docs/adr` (record the count
  of remaining warnings in the ledger; they are advisory).
- [ ] **Checkpoint** (Tasks 10–11): commit, handoff task table.

---

## Task 12: Docs, records and version

**Files:** see File Map rows for `docs/adr/README.md`, `CLAUDE.md`, `AGENTS.md`, `apps/claude.md`,
`scripts/claude.md`, the gotcha, `docs/GITHUB_ACTIONS_SETUP.md`, `docs/BUGS.md`, `docs/IDEAS.md`, `package.json`,
`package-lock.json`.

- [ ] `docs/adr/README.md` *Format*: plain-first shape, writing rule, trim rule, link to ADR-107 and the template.
- [ ] `CLAUDE.md` (edit the tracked `claude.md`; `git add claude.md`): in *Docs feedback loop* add "new ADRs start
  from `docs/adr/template.md`: `## In plain words` first (gated, ADR-107)"; in *Deployment* replace "**rollback on
  failure**" with "rollback point recorded; no automatic rollback (BUG-114)". Mirror in `AGENTS.md` only if it
  restates either rule (it did not on 2026-12-03; re-check).
- [ ] `apps/claude.md` *Authoring docs*: the ADR shape; "the landing `build` runs `generate-docs`". `scripts/claude.md`:
  correct the `generate-docs.ts` sentence ("the landing prebuild runs it" → "the landing `build` and `npm test`'s
  docs-generation test run it"); add `readability-check.js`, `adr-trim-audit.js`, `lib/deploy-rollback-point.sh`
  (with the manual-deploy edge).
- [ ] Gotcha `landing-docs-are-generated-never-authored.md`: fix "(the landing prebuild runs `generate-docs`)";
  update the review date in its paired `.json` per ADR-097; run `node scripts/gotcha-check.js` with no arguments
  (full mode validates schema, dates, pairing and references; `scripts/gotcha-check.js:89-100`).
- [ ] `docs/GITHUB_ACTIONS_SETUP.md:13,123,211`: replace the auto-rollback claims with the honest behaviour.
- [ ] `docs/BUGS.md`: BUG-054 and BUG-114 → "fixed on `agent/claude/sprint-149-planning` (Sprint 149 PR A), pending
  deploy proof" with the proofs to collect (Critical note 12). Final FIXED status is written post-merge.
- [ ] `docs/IDEAS.md`: the two sequence edits (spec → *Multi-Sprint Arc*), dated 2026-12-03.
- [ ] Version: `package.json` `"version": "11.122.0"`; in `package-lock.json` change only the root `"version"` and
  `packages[""].version` (surgical splice; no install). Prove with `npm ci` locally if time allows, or rely on CI's
  strict `npm ci`.
- [ ] **Verify** — `npm run feedback:check` (advisory; stage first, it reads `--cached`);
  `cd tests && npx jest regression/doc-context-drift-gate.test.ts`.

---

## Task 13: SDLC quality gates (mandatory)

- [ ] **Testing** — every new test exists and was seen red before green (record each red run's SHA or output line
  in the handoff); workspace tdd files moved to `regression/` with `git mv`:
  `git mv apps/landing/tests/tdd/sprint-149-*.test.ts apps/landing/tests/regression/`.
  Verification: `npm test; echo "exit=$?"` → 0.
- [ ] **`/simplify`** on the branch diff (one pass; this PR is large, so also run it on the two new scripts
  separately). Verification: findings applied or dismissed with a written reason in the PR body.
- [ ] **`/code-review high`** on the branch diff (deploy-path and gate changes make this risky). Verification:
  correctness findings resolved; each dismissal justified.
- [ ] **`/security-review`** on the branch diff. Focus: `npx`/binary resolution on the deploy host, the rollback
  state file under `$HOME` (written by CI as the deploy user, read once, validated as a commit), `execFileSync` argv
  in the trim audit, `<details>` content rendering (markdown only, no raw HTML enabled). Verification: real findings
  fixed; dismissals justified.
- [ ] **process-reviewer** agent once on the full branch diff. Verification: its judgment items resolved.

---

## Task 14: Final verification and PR

- [ ] `npx tsc --noEmit -p apps/landing` and `-p apps/frontend` (or the workspaces' `type-check` scripts);
  `bash -n scripts/deploy.sh`.
- [ ] `/pre-commit-check` (runs `bash scripts/pre-commit-check.sh` once). If it fails only because
  `npm test` regenerated landing docs, restore the churn and re-run (memory
  `feedback_npm_test_regenerates_landing_docs`).
- [ ] Reconcile the handoff against `git log`, `gh pr list`; push with hooks (`git push -u origin
  agent/claude/sprint-149-planning`). A push that finishes instantly and silently means no hook ran: stop.
- [ ] Open the PR using `.github/pull_request_template.md`. Body: summary; **bundled** items (Sprint 148 post-merge
  records, BUG-054, BUG-114, both contrast fixes) and why each rides here; the 12 ADRs with the ledger link;
  validation ledger (SHA, command, exit status, cache state, limits: deploy-path proofs happen only at merge);
  the human visual check from Task 7. End with the attribution line.
- [ ] Stop after the PR is open (memory `feedback_stop_after_pr_creation`). The next step is the non-author agent's
  review.

---

## Task 15: Merge and deploy (later ship chat; `/deploy` skill)

Only after the cross-agent review passes and the maintainer authorizes the merge.

- [ ] Re-derive the version from `origin/master` (still 11.122.0 unless something merged first).
- [ ] Merge as authorized; watch CI/CD to "Deploy to Demo" success.
- [ ] **Live proofs** (record in the archive): deploy log shows `Rollback point: <previous master short SHA>`
  (BUG-114); the step-7 log shows "Generating concepts from ADRs..." and "Landing page built and deployed" (BUG-054);
  karmyq.org docs BuildStamp shows the merge SHA; `https://karmyq.org/docs/concepts/adr-083-contextual-belonging-graph-rendering`
  shows plain words with a closed "For builders" disclosure; app muted text renders in the new colours.
- [ ] Read master CodeQL alerts after the merge (memory `feedback_codeql_dismissals_die_on_line_shift`).
- [ ] Post-merge records ride with PR B. Mark BUG-054 and BUG-114 FIXED with the proofs. Hand over to PR B planning
  of batch B1.
