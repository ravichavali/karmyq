# Sprint 152: Knowledge graph C — ADR and demo links to code — Design Spec

**Date**: 2026-12-11
**Status**: Scope decisions D1–D4 approved by the maintainer on 2026-12-11 (listed under *Decisions*). Proposals P1–P4
are design choices made in planning, not maintainer decisions; Codex's planning review and the maintainer's plan
approval settle them. Revision 11, after Codex's planning review rounds 1 to 8 and the O1 answer (dispositions under *Planning review*).
**O1 settled**: the audit report and all four D2 findings, ADR-003 and ADR-019 included, are recorded in this public
repository (the maintainer answered "Put them in the repo" on 2026-12-11 15:30 UTC; see *Question O1*).
**Version**: PR A v11.125.0 → v11.125.1; PR B → v11.126.0 (re-derive both from `origin/master` at PR time)
**Sprint Branches**: PR A `feature/sprint-152-knowledge-graph-c` (this branch, cut from `origin/master` `a39ae1f`, #351);
PR B `feature/sprint-152-knowledge-graph-c-links`, cut from `origin/master` only after PR A merges
**Roles**: Claude plans and implements; Codex reviews (planning review, then adversarial review of each PR). Maintainer
decision, 2026-12-11.

---

## Overview

The ADR accuracy audit of 2026-12-11 (committed by PR A as
`docs/superpowers/research/2026-12-11-adr-accuracy-audit.md`; O1) checked all 106 ADRs against the code at `ee0840f4`.
61 have at least one claim that no longer matches the code, 10 more are doubtful, and 34 have a wrong Status line.
ADR-001 is the clearest case: its parser has had no caller since the Sprint 35 request wizard (`1841fd76`, 2026-03-22),
and nothing noticed for nine months. None of the existing checks could have: the plain-language rewrite read other
ADRs, not code; Knowledge graph A leaves factual disputes out; and ADR-109 decision 9 says the graph has no producer
for the edges that would link an ADR to the code it governs.

This sprint closes that gap in two pull requests. **PR A** (documentation only) puts the record straight where no
judgment is needed: the Sprint 151 closeout, the 34 Status lines plus ADR-108 and ADR-109 (now deployed), the ADR-003
text and the two module notes that wrongly say row-level security isolates tenants, and records for the four
BUGS.md entries for the four findings that may be code bugs. **PR B** gives each ADR an explicit, reviewed link file naming the files, functions and
services it covers, and gives curated demo stories explicit links to the concepts and ADRs they show. From those links
the graph can warn when a change touches code an ADR describes, when a function an ADR names disappears or loses
its callers, when an ADR still says Accepted well after its work merged, and which concepts no demo story shows.

### Core principle: the maintainer writes the link, the graph checks it

Every new edge comes from a file a person wrote and reviews on a schedule, as ADR-109 did for concept pages. Nothing is
inferred from names or prose (ADR-108 decision 2). Every new check is advisory.

---

## Multi-sprint arc

### Sprint 150 — Knowledge graph A (merged #350 as `ee0840f4`, v11.124.0, deployed)
### Sprint 151 — Knowledge graph B (merged #351 as `a39ae1f`, v11.125.0, deployed)
Master CI/CD run 48801928499 on `a39ae1f` completed with `success` at 2026-12-11 14:41 UTC, *Deploy to Demo* included
(14 of 14 jobs). The live site was not read from the planning session (host not reachable from it); PR A's Task A1
re-reads it.

### Sprint 152 — Knowledge graph C, re-scoped (this sprint)
ADR and demo links to code, the status record corrected, and the possible bugs logged. The original Sprint C items not
taken here are listed under *Explicitly out of scope* with where they go.

### Then
Per the 2026-12-08 confirmation (`docs/IDEAS.md:1776`): site review + shared tokens → karmyq.org redesign → community
skins → belonging-graph redesign. Decision D2 adds a security sprint for ADR-003 row-level security, to be placed in
that order by the maintainer.

---

## Decisions (maintainer, 2026-12-11, in the Claude Duet planning thread)

| # | Decision | Answer |
|---|---|---|
| D1 | Sprint shape | **Knowledge graph C re-scoped around the ADR audit**: ADR and demo links to code, status fixes first. Not the original Sprint C list, and not an ADR-fixes-only sprint |
| D2 | Possible code bugs (audit section 2) | **Log, don't fix.** BUGS.md entries for ADR-003 (row-level security not isolating), ADR-019 (a possible privacy finding), ADR-011/044 (per-community decay setting ignored) and ADR-058 (merge resets decay). No code fix this sprint. ADR-003 gets its own security sprint later. All four are public (O1) |
| D3 | PR shape | **Two PRs.** PR A documentation only; PR B the graph work, cut from master after PR A merges |
| D4 | ADR | **New ADR-110** for the ADR link files, demo links and status check, rather than amending ADR-109. Maintainer-allocated; recheck for a collision before creating it |

Carried unchanged from earlier sprints: ADR-108 decision 2 (no inference), ADR-109 D5 (the per-edit hook
`scripts/service-context-hook.js` stays unchanged), D6 (six-month review windows) and D7 (operational errors print
code, file, line and an allow-listed type, never message text or source excerpts).

---

## Scope

### PR A — the record (documentation only)

- **A1 Sprint 151 closeout.** Archive the Sprint 151 handoff as
  `.claude/handoff/archive/2026-12-10-sprint-151-knowledge-graph-b-SHIPPED-v11.125.0.md` with a closeout header
  (merge `a39ae1f`, CI/CD 48801928499, deploy). *Done in the planning commit.* Task A1 adds the live-site read.
- **A2 Audit record** (O1: public). Commit the audit report as
  `docs/superpowers/research/2026-12-11-adr-accuracy-audit.md`, unchanged except a header line naming the commit it was
  checked against. It is the lead list for A3 and PR B's link files; every lead is re-checked at `origin/master`
  (critical note 3).
- **A3 Status reconciliation.** For each ADR in the audit's section 4 list, plus ADR-108 and ADR-109:
  - change the `**Status**:` line, and the matching row in `docs/adr/README.md`, to the value in the list
    (Implemented, Superseded by …, or Deprecated), keeping an existing phase qualifier where the audit gives one
    (`Implemented (Phase 1)`, `Implemented (backend)`, `Implemented (partial)`);
  - cite the evidence in the same line's qualifier or in an `**Amended**:` note, as the ADR already does elsewhere:
    the commit, PR or version that shipped it (Superseded: the replacing ADR or commit);
  - update only the plain-words sentences that state the status (ADR-107 template rule: "Do not say a change is in place
    unless the Status says Implemented"). See P3 for ADRs whose other claims the audit found stale;
  - regenerate the ADR's landing page JSON and `concepts.json` / `nav.json` from source;
  - update the Sprint 151 page-hash fixture (Codex R1-1, below).
  The last two steps run once, in plan Task A6 (task N-3), after A3 and A4 have changed every ADR (Codex R4-3).
- **A3a Page-hash fixture** (Codex R1-1). `tests/regression/sprint-151-adr-nav.test.ts:265-272` asserts every ADR page
  JSON equals its hash in `tests/fixtures/sprint-151/adr-json-baseline.json` except ADR-108, so any ADR text change in
  A3/A4 fails it. PR A updates the fixture's data, not the test's logic: for exactly the ADRs PR A changes, the hash is
  replaced with the hash of the newly generated page (generated with the same `KARMYQ_DOCS_OUT_DIR` scratch run the test
  uses), the `description` gains one sentence naming the Sprint 152 amendments and the commit they were generated at,
  and a new `amendedBySprint152` array lists those file names. The test's assertions, its 106-file count and its
  ADR-108 exception stay as they are; its title changes from "as ee0840f4 did" to "as the committed baseline records"
  because the baseline is no longer only ee0840f4's. Guard (Codex R2-1), run once in Task A6, after A4, so ADR-003 is included:
  the set of fixture entries whose hash changed equals the set of changed
  `apps/landing/src/data/docs/concepts/adr-*.json` files **that have an entry in the baseline** (ADR-001 to ADR-108).
  ADR-109 has no baseline entry and the 106-file count stays, so ADR-109 is checked separately: its committed page
  JSON is byte-identical to the scratch-generated page, and the existing test at `:274` still finds it published with
  no navigation line. This is the only test file PR A touches. The menu test at `:220` is unaffected: A3 and A4 change no `Nav group` or `Nav order`
  line.
  ADR-033 is **not** changed: finishing or retiring the offer workflow is a separate maintainer decision (audit
  section 4, "your call"), recorded in IDEAS.md.
- **A4 ADR-003 honesty fix.** ADR-003, `claude.md:164-165` and `infrastructure/claude.md:76-77` say a query
  that skips `setDbContext` sees nothing. Services connect as the table owner, there is no `FORCE ROW LEVEL SECURITY`, and
  `dbContextMiddleware` sets transaction-local settings outside a transaction
  (`packages/shared/middleware/dbContext.ts:32-37`), so such a query sees **every** community's rows. Rewrite those
  passages to say tenant isolation is enforced by application `WHERE` clauses today, that the policies exist but are not
  an isolation layer, and point to the new BUGS.md entry and the existing gotcha
  `docs/gotchas/database-roles-bypass-rls-so-rls-is-not-an-isolation-proof.json`. In ADR-003 itself the fix also covers
  (Codex R1-4): the rejected-alternative reason at `docs/adr/ADR-003-multi-tenant-rls.md:160` ("RLS provides security
  guarantee"), which is rewritten to say the policies were meant as the guarantee but do not provide one today; and the
  builder examples at `:57` (`extractFromToken(req.user.communityMemberships)`) and `:179` (a JWT with
  `communityMemberships`), which get an inline note that the field is `communities` today (`claude.md:147`) and that the
  snippets show the original design, not current code. A builder copying the examples must not be led to a field that
  does not exist or to a guarantee that does not hold. ADR-003's Status stays Accepted with an `**Amended**:` line. No
  code, migration, role or RLS change.
- **A5 BUGS.md entries** (D2, O1: public) for ADR-003, ADR-019, ADR-011/044 and ADR-058. Numbers: next free at
  execution time (BUG-116 onward on `a39ae1f`; recheck). Each entry: the record's claim, the code's behavior with `file:line`, why it may matter, "status: open, logged by Sprint
  152, not scheduled", and severity proposed by Claude for the maintainer to confirm. Before writing each, search
  BUGS.md for an existing entry on the same behavior. Only an open entry may be extended; a finding related to a fixed
  entry gets a new open entry that links it (Codex R7-3, R8-2). BUG-055 is fixed (`docs/BUGS.md:1498`) and notes the
  owner-role bypass in passing (`docs/BUGS.md:1505`), so the ADR-003 finding gets a new open entry linking BUG-055.
- **A6 IDEAS.md entry** (2026-12-11): the Sprint 152 decisions; ADR-033 left for the maintainer; the audit's
  substantive amendments (its "PR 2" list) and the other section-2 rows (009, 033, 035, 038, 039, 045, 054, 055, 056)
  as open items; the dead code the audit surfaced (`requestParser.ts`, `ExtractedDataChips.tsx`, `LeftSidebar.tsx`,
  `RightSidebar.tsx`, `MilestonePost.tsx`, the five per-type request forms) as a deletion candidate, not done here.

### PR B — links and checks (ADR-110)

- **B1 ADR link files** (`docs/adr/ADR-NNN-<slug>.realizes.json`): per ADR, the tracked files or directory prefixes the
  decision lives in, the functions it names, and the services or concepts it governs. Read by a dependency-free reader
  shared with `feedback:check`. Contract below.
- **B1a Input discovery** (Codex R1-2, R1-3). Today `tests/knowledge-graph/io.js:31-46` `listSources` excludes link
  files and product source files, and `build.js:470-475` `collectInputs` reads only that list, so a link file or a
  symbol's file would never reach the graph. `listSources` (`io.js:31-43`, which selects only tracked files) gains four
  tracked-file classes, each read with the existing reader `readSource` (`io.js:69-86`, which checks path containment):
  - `docs/adr/*.realizes.json` and `docs/demo/curated-stories.demonstrates.json`;
  - product source files for the symbol scanner: `.ts`/`.tsx`/`.js`/`.jsx` under `apps/frontend/src/`,
    `apps/landing/src/`, `services/*/src/`, `packages/`, and the mobile app's source directories `apps/mobile/app/`,
    `components/`, `config/`, `hooks/`, `services/`, `store/` and `utils/` (Codex R2-2; mobile has no `src/`),
    excluding `**/tests/**`, `**/__tests__/**`, `*.test.*`, `*.spec.*`, `node_modules/` and `dist/`;
  - resolution config (Codex R2-3): `apps/*/tsconfig.json` and `packages/shared/package.json`.
  `collectInputs` passes link and demo files to their readers, and product files and resolution config to the symbol
  scanner only; neither becomes a node. A `.js`/`.ts` file under `services/*/src/` or in `packages/shared/events/` is
  also an event source, so it stays a graph source and a required input. Scanner-only inputs are not required inputs: one that cannot be read safely or
  parsed without error is skipped with a coverage note and counts nothing (Sprint 152 PR B code review; Codex PR B
  round 2). `tests/regression/helpers/kg-cli.ts` `TOOL_MODULES` (`:13-33`), which copies the graph
  modules into scratch repositories (`:77-82`), gains every new module before any fixture test uses it.
- **B2 Graph edges.** A new ontology edge `realized-in` (ADR → Path) and the first producer for the existing `governs`
  edge (ADR → Service | Concept). Checks: `ADR_REALIZES_PATH_UNKNOWN` (a declared path matches no tracked file),
  `ADR_SYMBOL_MISSING` (a declared function is not declared in its file), `ADR_SYMBOL_UNREFERENCED` (no product file
  imports it from its declaring module; the ADR-001 case; P1), `REALIZES_TARGET_UNKNOWN` (a `governs` id names no node).
  All warnings.
- **B3 Impact.** `kg impact <path>` resolves a path inside a `realized-in` scope to that ADR, the same way gotcha scopes
  resolve today (`tests/knowledge-graph/impact.js:229-241`). The walk table gains `governs`: from an ADR forward, from a
  Service or Concept backward. ADR-109 decision 9's first boundary is replaced; the per-edge-type start table and
  `KNOWN_LIMITS` change to match.
- **B4 Advisory warnings in `feedback:check`.** A staged change that touches a declared path or the file of a declared
  function prints "ADR-NNN describes this code; check it still holds", and link files past `review_by` are listed as
  overdue, exactly as ADR-109 does for concept pages.
- **B5 Status lead** (P2, Codex R1-8). `kg check` prints `ADR_STATUS_SHIP_LEAD` when an ADR is Proposed or Accepted and
  a commit on `HEAD`'s first-parent history whose subject names the ADR (`ADR-NNN`), or names one of the ADR's own
  sprint numbers *and* carries a PR number `(#NNN)`, is older than 14 days at `--as-of`. It is a lead, not a
  finding, and the text names the rule that fired (Codex R2-10): rule `adr-id`, "a commit subject names ADR-NNN N days
  ago; check whether it shipped"; rule `sprint-pr`, "a commit subject names Sprint NNN, this ADR's sprint, with PR #NNN,
  N days ago; check whether this ADR shipped in it". It lists every matching subject's short SHA with its rule. Computed outside `graph.json` like overdue reviews, from `git log`. CI's checkout is
  shallow (`.github/workflows/ci.yml:24`, no `fetch-depth`), so in CI the check prints one coverage-gap line by design
  and is meant for local and agent runs; `ci.yml` is not changed.
  An ADR's *sprint numbers* (Codex R3-6) are read from its `**Sprint**:` line, never from prose: every integer that
  stands alone, plus every integer after an arrow (`→` or `->`), with numbers inside `BUG-NNN`, `ADR-NNN`, `PR #NNN`,
  `#NNN` and dates ignored. ADR-081's `**Sprint**: 110 (research) → 111 (implementation)` gives 110 and 111, ADR-079's
  `104 (research) → implemented in 105` gives 104 and 105, and `133 — PR Q (BUG-060 …)` gives 133. A subject that
  names any of them, with a PR number, fires `sprint-pr`; the lead names the number that matched. An ADR with no
  `**Sprint**:` line, or none that yields a number, gets no `sprint-pr` rule and no warning about that.
- **B6 Demo links** (`docs/demo/curated-stories.demonstrates.json`, P4): a map from each curated demo expectation key to
  the concepts and ADRs it shows. Produces the existing `demonstrates` edge (DemoStory → Concept | ADR). Checks:
  `DEMONSTRATES_STORY_UNKNOWN` (key not in the manifest), `DEMONSTRATES_TARGET_UNKNOWN`, `DEMONSTRATES_TARGET_SUPERSEDED`
  (an ADR whose Status is Superseded or Deprecated). New report `npm run kg -- demos [--json]`: stories with no link,
  and concept pages no story demonstrates. Impact gains `demonstrates` backward from ADR and Concept.
- **B7 Seeding.** Link files for every ADR whose decision still has code behind it, seeded from the audit's file
  citations (a lead list, committed by A2) and each re-checked live. Eligibility is decided by surviving
  code and decision, not by Status (Codex R1-6): a Superseded or Deprecated ADR whose code is still in the tree gets a
  link file so the graph can say the code is stale (ADR-001 is the required case, AC2); one whose code is gone gets
  none. ADRs that govern only process or philosophy get none. Every ADR without a link file is listed in the handoff
  with the reason. Demo links for every curated expectation. Every warning the seeded files produce is
  dispositioned in the ledger: a real finding stays a warning and goes to IDEAS.md; a seeding mistake is fixed.
- **B8 Agent wiring.** `process-reviewer` step 3 adds: for each ADR the branch-wide `kg impact` reaches through a
  `realized-in` scope, is it still accurate? If not, amend or supersede it in the same PR. The session bootstrap text
  in `claude.md` and `AGENTS.md` notes that impact now names governing ADRs where a link file declares them.
- **B9 Docs.** ADR-110; one pointer sentence in ADR-109 decision 9; testing guide sections for link files, demo links,
  `kg demos` and the status check; `docs/concepts/how-karmyq-learns.md` and its sidecar; `docs/adr/README.md` and
  `docs/adr/template.md` (a new ADR names its link file or says why it has none).

### B1 contract — the ADR link file

File: `docs/adr/<ADR file stem>.realizes.json`, beside the ADR, one per ADR at most. Keys, all required except as noted:

| Key | Type | Rule |
|---|---|---|
| `paths` | string[] | Non-empty unless `governs` is non-empty. Repo-relative, forward slashes, no `..`, no leading `/`, no drive letter (`C:/`, `C:src`; Codex PR B round 1). A trailing `/` is a directory prefix; otherwise an exact file. Matched with `scopeMatches` from `scripts/gotcha-registry.js:476-480`, never a glob library |
| `symbols` | `{ "path": string, "name": string }[]` | Optional. `path` is an exact tracked product file (B1a's set, mobile directories included) that also falls under one of `paths`; `name` matches `^[A-Za-z_$][A-Za-z0-9_$]*$` |
| `governs` | string[] | Optional. Ids `service:<name>` or `concept:<slug>`, the ontology's existing `governs` targets |
| `owner` | string | Non-empty |
| `checked` | `YYYY-MM-DD` | Valid date |
| `review_by` | `YYYY-MM-DD` | Not before `checked`, at most six calendar months after it, clamped to month end (ADR-109 D6) |

Unknown keys are an input error reported as the fixed label `unknown-key` (Sprint 151 Codex R1 finding 2). A malformed
tracked link file is an input error, like a malformed `describes` sidecar: the graph build fails with
`KG_REALIZES_INVALID <path>:<line> (schema.REALIZES)` or `KG_REALIZES_JSON_INVALID … (json.SYNTAX)`. A link file
whose ADR file is not tracked is `KG_REALIZES_ORPHAN`, also an input error.

**Symbol rules (P1).** A symbol is *declared* when the TypeScript parser finds, at the top level of `path`, a function,
class, enum, interface or type declaration, or a `const`/`let`/`var` binding, with that name (exported or not).
Interfaces and type aliases are *type symbols*; everything else is a *runtime symbol* (Codex R2-5). An export
specifier is never a declaration of its own (Codex R3-3): `export { x as name }` in `path` makes `name` an exported
alias of the local declaration `x`, and the symbol takes `x`'s declaration and `x`'s class. `export { name } from
'm'`, `export { x as name } from 'm'` and `export type { name } from 'm'` re-export a declaration that lives in `m`:
naming such a re-exported name in a link file is `ADR_SYMBOL_MISSING`, and the warning's evidence names the module it
comes from, so the link file is pointed at the declaring file. `export type` marks a re-export, never a runtime symbol
(the shape of `packages/shared/index.ts:15`, `export type { EventHandler } from './events/consumer'`).

A symbol is *referenced* (Codex R1-7) when another product file (B1a's set) imports it from its declaring module:
`import { name }`, `import { name as x }`, `import * as ns` followed by `ns.name`, a default import when the symbol is
the default export, or an `export { name } from` / `export * from` chain that leads to the declaring module. For a
runtime symbol only a value import counts; `import type`, `import { type name }` and `export type` do not. For a type
symbol both value and type imports count. A use inside the declaring file does not count, and neither does a
same-named identifier imported from an unrelated module.

Specifiers are resolved deterministically, in sorted file order, only from tracked inputs (B1a):
- relative paths, with extension (`.ts`, `.tsx`, `.js`, `.jsx`) and `index` probing;
- the `compilerOptions.paths` of the app's own `tsconfig.json` (Codex R2-3): `apps/frontend` `@/*` → `./src/*`;
  `apps/mobile` `@/*` → `./*`, its narrower `@/components/*` and similar entries, and `@/shared/*` →
  `../../packages/shared/*`. A tsconfig's `extends` is not followed; a file whose app tsconfig has no `paths` resolves
  relative specifiers only;
- `@karmyq/shared/<subpath>` through `packages/shared/package.json` `typesVersions["*"]`, which points at source files
  (ADR-089): `utils/logger` → `packages/shared/utils/logger.ts`, `schemas/ui` → `packages/shared/src/schemas/ui/index.ts`.
  The bare `@karmyq/shared` resolves to `packages/shared/index.ts`, the source of its `main`.

An unresolved specifier (Codex R2-4, R3-2) silences `ADR_SYMBOL_UNREFERENCED` only for symbols declared inside a
**bounded** target, and the bound is a directory prefix, never a whole package. Only a computed `import()` or
`require` makes one. Its static leading part is resolved like any other specifier: a relative or app-alias prefix
resolves to a repository directory, and only symbols declared in files under that directory are silenced
(`` import(`./locales/${x}`) `` bounds to that `locales/` directory). A `@karmyq/shared/` prefix bounds to the files
that the `typesVersions` keys starting with it map to, and to nothing else (`` import(`@karmyq/shared/schemas/${x}`) ``
bounds to the four `schemas/…` entries on `a39ae1f`; `typesVersions["*"]` has no wildcard subpath key, Codex R4-5). A prefix that resolves to no
directory and matches no key bounds nothing. No product file has a computed `import()` or `require` on `a39ae1f`, so
today the rule only matters for fixtures and future code. A static specifier never
silences anything: an unmapped static `@karmyq/shared/<subpath>`, a static leading part that resolves to no directory,
a computed specifier with no static prefix, and a package outside the workspace each add one `coverage` note naming
the importing file, and every warning stays, worded "no static import found", never "dead". A reference from a test, a Markdown file or a script outside B1a's roots does not count.

The scan cost (files parsed, milliseconds) is printed by `kg check --verbose` (a new flag, plan Task B4) and recorded in
the ledger (549 candidate files on `a39ae1f` by Codex R1's count, before the mobile directories were added).

ADR-001's `parseRequestDescription` (declared at `apps/frontend/src/lib/requestParser.ts:74`, Codex R2-11) is the
acceptance case: no product file imports it; its only call is in `apps/frontend/test-parser.js:15`, a script outside
the product roots, and its other mentions are Markdown.

**Edges.** For each `paths` entry: a `Path` node (as gotcha scopes create today) and `ADR realized-in Path`, evidenced at
the entry's line in the link file. For each `governs` id that names a node: `ADR governs <target>`, evidenced the same
way. Symbols are stored as attributes of the ADR's link record, not as nodes (no new node type).

**Impact (B3).** Resolution: a target path matched by any `realized-in` scope adds that ADR as a start (via
`realizes`), alongside service ownership and gotcha scope. The link file itself resolves to its ADR through edge
evidence (`EDGE_STARTS['realized-in'] = 'from'`, `EDGE_STARTS.governs = 'from'`). Walk rows added:
`ADR: [governs F]`, `Service: [governs R]`, `Concept: [governs R]`, `ADR: [demonstrates R]`,
`Concept: [demonstrates R]`. Nothing else chains (ADR-109's rule). `Path` and `DemoStory` stay non-starts.

---

### Proposals (planning choices, not maintainer decisions)

- **P1 Symbol rules** as written in the B1 contract: top-level declarations only; a reference is a resolved import
  from the declaring module in product code (a value import for a runtime symbol; value or type for a type symbol); an
  unresolved *computed* specifier silences the warning only for symbols inside its bound, while an unresolved static
  specifier silences nothing and adds a coverage note (Codex R2-4, R3-2, R4-1); parsing with the
  TypeScript parser already used by `tests/knowledge-graph/documents.js:5`.
- **P2 Status lead evidence and grace.** A first-parent commit on `HEAD` whose subject names `ADR-NNN`, or the ADR's
  own Sprint number together with a PR number (36 ADRs carry a `**Sprint**:` line today); the grace is 14 days. A
  subject match is weak evidence (an unrelated commit in the same Sprint can match), so the output is a lead to check,
  never "behind" or "should be Implemented". Deploys leave no evidence in the repository, so it never says "deployed".
  The maintainer can change the grace or drop the Sprint-number rule.
- **P3 Wording for ADRs marked Implemented whose other claims are stale.** PR A changes only the status sentences.
  Where the audit marked one of that ADR's other claims stale, the plain-words section gets one sentence: "Parts of
  this record no longer match the code; they are listed for review in IDEAS.md." linking the A6 entry. Substantive rewrites
  stay with the audit's PR 2.
- **P4 One demo link file**, not a field in `services/simulation-service/src/fixtures/curatedDemo/manifest.ts`, so no
  runtime or simulation code changes.
- **P5 (replaced by O1, settled).** Whether to commit the audit became question O1, which the maintainer answered.

### Question O1 (settled 2026-12-11)

Should the audit report stay out of this public repository, with the ADR-003 and ADR-019 findings recorded privately
(for example a GitHub security advisory draft the maintainer files) instead of in BUGS.md? Only the two karma-decay
findings (ADR-011/044, ADR-058) would go in BUGS.md. Facts that bear on it: the ADR-003 weakness is already public in
`docs/BUGS.md:1505` (BUG-055's note on the owner-role bypass) and in the gotcha
`docs/gotchas/database-roles-bypass-rls-so-rls-is-not-an-isolation-proof.json`, so A4's correction of ADR-003's wording
adds no new fact as long as it stays at that level; the ADR-019 finding was not yet public.

**Answer**: the maintainer answered "Put them in the repo" on 2026-12-11 15:30 UTC: the audit is committed (A2) and all four findings go in BUGS.md (A5). A4 links ADR-003's new BUGS.md
entry. PR B is unchanged.

---

## Data model, API and frontend

None. No migration, schema, endpoint, service, simulation, frontend or mobile change. `docs/ontology.yaml` gains one
edge type (`realized-in: from [ADR] to [Path]`); `formatVersion` stays 1 (the validator accepts new edge types).

## Third-party dependencies

None. No package or lockfile change except the two version lines in each PR.

---

## Acceptance contract

| # | Given | Then |
|---|---|---|
| AC1 | PR A merged | `kg check` reports 0 `ADR_STATUS_INDEX_MISMATCH` caused by A3, the ADR-107 format gate passes on every changed ADR, `sprint-151-adr-nav.test.ts` passes with only the fixture data changed (A3a), and `sprint-152-adr-record.test.ts` passes: every reconciled ADR has its intended status and each D2 finding has a Bug node with a known severity and area (Codex R5-1, R5-2) |
| AC2 | ADR-001 marked Superseded in PR A and, because its code survives (B7), given a link file in PR B naming `apps/frontend/src/lib/requestParser.ts` and `parseRequestDescription` | `kg check` warns `ADR_SYMBOL_UNREFERENCED` for it |
| AC3 | A fixture link file naming a function that the file does not declare | `ADR_SYMBOL_MISSING`; the same fixture with the declaration and one product file importing it gives neither warning (paired positive) |
| AC3a | Symbol reference fixtures (Codex R1-7, R2-2 to R2-5) | **Unreferenced**: a same-named function in an unrelated module is imported; a runtime symbol imported only with `import type`; the only use is inside its own file; ADR-001's shape alongside an unrelated computed `import(x)` with no static prefix (warning kept, plus one coverage note). **Referenced** (no warning): a relative path; the frontend `@/` alias; the mobile `@/services/...` alias from `apps/mobile/app/`; a mobile `@/shared/...` import; `@karmyq/shared/utils/logger` and `@karmyq/shared/schemas/ui` (both path shapes); bare `@karmyq/shared`; a barrel `export *`; `import * as ns` + `ns.name`; an interface imported only with `import type`. **Silenced** with a coverage note: `` import(`./dir/${x}`) `` for a symbol declared under `./dir/` only, while a symbol in a sibling directory keeps its warning; `` import(`@karmyq/shared/schemas/${x}`) `` for a symbol in a file that a `schemas/…` `typesVersions` key maps to, while a symbol in `utils/logger.ts` keeps its warning. **Not silenced** (Codex R3-2): an unmapped static `@karmyq/shared/<subpath>` import alongside an unrelated `packages/shared` symbol that no one imports: warning kept, one coverage note. **Export specifiers** (Codex R3-3): `export { x as name }` of a runtime `x`, imported as `name` with `import type` only: warning kept; the same with a value import: no warning; a link file naming a name that its file only re-exports with `export type { name } from`: `ADR_SYMBOL_MISSING`, evidence naming the declaring module |
| AC3b | Input discovery (Codex R1-2, R2-2, R2-3) | `listSources` returns staged link files, the demo link file, product files (mobile directories included), app tsconfigs and the shared manifest, and excludes test files, `dist/`, `node_modules/` and untracked files; in a scratch repo a malformed staged link file fails `kg build` with the D7 line and a staged product file reaches the scanner but never becomes a node |
| AC4 | A path inside an ADR's `realized-in` scope | `kg impact <path>` lists that ADR with the link file's line as evidence, and the services it `governs` |
| AC5 | `kg impact service:<name>` for a service some link file governs | the ADR is listed under governing records via `governs R` |
| AC6 | A staged change to a declared path; a staged change to a sibling path outside it (Codex R1-9) | the first prints the ADR warning and exits 0; the second prints none |
| AC7 | A link file with `review_by` before `--as-of`; one with `review_by` equal to `--as-of` (Codex R1-9) | the first is listed as overdue by `kg check` and `feedback:check`, never a failure; the second is not overdue |
| AC7a | `feedback:check` run through its CLI entry point with link files staged (Codex R1-9) | it never builds the graph: `buildGraph` is not called and no `graph.json` is written |
| AC8 | Fixture repos for the status lead (Codex R1-8) | an Accepted ADR named in an ordinary merge-commit subject 15 days before `--as-of`: `ADR_STATUS_SHIP_LEAD`; a squash-merge subject: same; 13 days: none; an Implemented ADR: none; a Sprint-number subject without `(#NNN)`: none; a Sprint-number subject with `(#NNN)` and no ADR id: a lead worded with rule `sprint-pr` (Codex R2-10); two matching subjects: one lead listing both SHAs with their rules; an ADR whose `**Sprint**:` line reads `110 (research) → 111 (implementation)` with a subject naming Sprint 111 and `(#NNN)`: a `sprint-pr` lead naming 111; a subject naming only `BUG-110`: none (Codex R3-6); a shallow clone: one coverage-gap line, exit 0 |
| AC9 | A demo link naming an unknown key, an unknown target or a superseded ADR | the matching `DEMONSTRATES_*` warning |
| AC10 | `kg demos` on the live repo | lists every curated story with its targets and every concept page with no story; exit 0 |
| AC11 | Malformed link file, unknown key, orphan link file | build exits 1 with the D7 line and no input text |
| AC12 | `kg build` run twice on the same tree, on different dates | byte-identical `graph.json` |
| AC13 | `scripts/service-context-hook.js` | unchanged (`git diff --quiet origin/master -- scripts/service-context-hook.js`) |

---

## Explicitly out of scope

| Item | Where it goes |
|---|---|
| Any code fix for the audit's section 2 (ADR-003 RLS, 019, 011/044, 058, 045, 056, 035, 015/024, 032, 055, 009) | BUGS.md entries for the four in D2; IDEAS.md for the rest. ADR-003 gets its own security sprint |
| Substantive ADR amendments (audit "PR 2") and ADR-033's fate | IDEAS.md, for the maintainer |
| Deleting the dead code the audit found | IDEAS.md |
| Shared metric definitions (karma, trust, member count) | After the decay decisions (011/044, 056, 058, 035); IDEAS.md |
| Generated CONTEXT.md / landing sections; release-note node diffs | IDEAS.md (original Sprint C) |
| Promoting any warn-only check to blocking | Later; the graph reports 255 warnings today |
| Prompting a demo verifier run before deploy | After B6's links exist; IDEAS.md |
| `describes:` sidecars for hand-written landing pages (ADR-109 D9) | karmyq.org redesign |
| Serving the graph over MCP; dynamic event publications in cleanup-service and request-service | IDEAS.md (unchanged) |
| A `Last verified` header line on ADRs, or a periodic agent audit skill (audit options 3 and 4) | IDEAS.md |
| Changes to `scripts/service-context-hook.js` | Never this sprint (ADR-109 D5) |

---

## User guide & doc updates

- PR A: ADR files and `docs/adr/README.md` rows (A3, A4); `claude.md`, `infrastructure/claude.md` (A4);
  `docs/BUGS.md` (A5); `docs/IDEAS.md` (A6); the regenerated ADR page JSON.
- PR B: ADR-110 (new); ADR-109 decision 9 pointer; `docs/adr/README.md` (index row, link-file rule);
  `docs/adr/template.md`; `docs/ontology.yaml`; `docs/guides/testing-guide.md` (link files, demo links, `kg demos`,
  status check, new warning codes); `docs/concepts/how-karmyq-learns.md` and its `describes` sidecar (add `adr:110`);
  `scripts/claude.md`, `tests/claude.md`; `.claude/agents/process-reviewer.md`; `claude.md` / `AGENTS.md` bootstrap
  step 5; `docs/IDEAS.md` (Sprint C section dated note; seeding findings).

---

## Critical Implementation Notes

1. Claude implements; Codex reviews. Each PR stops at a clean, tested branch and an open PR. No merge or deploy
   without the maintainer's explicit word. PR B starts only after PR A has merged and master CI/CD has passed.
2. PR A changes documentation and generated landing JSON only, plus the test-data update in A3a (hashes, one
   description sentence, one array, one test title) and one new regression test, `sprint-152-adr-record.test.ts`
   (Codex R5-1). No product code, existing test logic, migration, dependency, RLS, role or demo data change. ADR-003's fix is to its words, not to the database.
3. Every A3 status change cites evidence (commit, PR, version or replacing ADR) that the implementer re-reads at
   `origin/master`; an audit line is a lead, not proof. If the evidence does not hold, leave that ADR unchanged and
   record why in the ledger.
4. Plain-words edits in A3 touch only sentences that state the status (P3). The ADR-107 format and readability gates
   must pass on every changed ADR.
5. Regenerate landing docs with `cd apps/landing && npm run generate-docs`; commit only the JSON for ADRs this PR
   changed plus `concepts.json` / `nav.json` if they change. Restore environment-only churn (`architecture.json`,
   `build.json`, `adr-022`; Sprint 151 ledger, Task 10). The ADR page directory is gitignored: stage with `git add -f`.
6. BUG numbers and ADR-110 are rechecked for collisions (open PRs, `origin/master`) immediately before use.
7. Evidence before inference (ADR-108 decision 2): link files and demo links are written by a person and reviewed on a
   six-month schedule; the graph never derives `governs`, `realized-in` or `demonstrates` from names or prose.
8. Every new check is advisory: a warning in `kg check`, a line in `feedback:check`, never a failure. Only malformed
   link files are input errors (exit 1), as malformed `describes` sidecars are.
9. `graph.json` never depends on the date or on Git history. Overdue reviews and `ADR_STATUS_SHIP_LEAD` are computed
   by `kg check` against a printed `--as-of`, outside the graph.
10. Error output follows ADR-109 D7: `<CODE> <path>:<line> (<type>)`, types from the allow-list in
    `tests/knowledge-graph/errors.js`, never message text, key names or source excerpts.
11. `feedback:check` stays advisory, reads link files through the dependency-free reader, and must not build the full
    graph (ADR-109 critical note 8). Symbol checks therefore run only in `kg check`; `feedback:check` matches paths
    and symbol files only.
12. `scripts/service-context-hook.js` is not changed.
13. The graph reads tracked files only (`git ls-files`); stage every new link file before a live `kg` run.
14. Gotcha-style scopes are matched with `scopeMatches` (`scripts/gotcha-registry.js:476-480`), never a glob library.
15. Verification commands never pipe a tested command into `head`/`tail` without capturing its exit status
    (`claude.md:227`). Save the full log, then print the excerpt.
16. Root graph tests start in `tests/regression/` per `tests/claude.md`; there is no service or app code change.
17. In a cloud session, `npm ci` needs the maintainer's yes first, and `npm test` needs a local `redis-server`
    (Sprint 151 ledger).
18. Task order follows the sprint-planning skill's table (`.claude/skills/sprint-planning/SKILL.md:185-199`; Codex
    R3-4, R4-3). Task N-3 is the closing docs work: in PR A, regenerating the landing pages for every changed ADR, the
    page-hash fixture and its guard, and the IDEAS entry (A6; A3 and A4 edit the ADR text, which is PR A's core work);
    in PR B, ADR-110, guides, the concept page, module notes and IDEAS (B11). Task N-2 is CONTEXT.md, `registry.json`
    and the TDD integration test, plus the version bump, which must come before the gates so the reviews see it (Codex
    R2-8) (A7, B12). Neither PR changes a service, a route or the registry, so CONTEXT.md and `registry.json` do not
    apply; N-2 records that with `git diff --name-only origin/master...HEAD` showing no `services/*/CONTEXT.md` or
    `registry.json` path. PR A's integration test is `tests/regression/sprint-152-adr-record.test.ts`, which builds
    the live graph in process (`buildGraph(collectInputs(ROOT))`, as `sprint-151-adr-nav.test.ts:202` imports them) and
    asserts each reconciled ADR's full Status line (`statusRaw`, so phase qualifiers and superseding targets count) and
    each finding's Bug node and its BUGS.md section; it is written failing before the A3 and A5 edits
    and run whole in A7 (Codex R5-1, R5-2). PR B's integration test
    is `tests/regression/sprint-152-integration.test.ts`, written failing in B4 and extended, failing first, in B5 and
    B8; B12 runs it whole. SDLC gates (`/simplify`, `/code-review`, `/security-review`,
    process-reviewer) are task N-1 (A8, B13); final verification is task N and the only place `pre-commit-check` runs
    (Codex R1-5) (A9, B14). Both plans are tagged `no-deploy`, so task N+1 (Merge + Deploy) is omitted: each PR stops
    at opening the PR (A10, B15). Merge and deploy, when the maintainer authorizes them, follow the `/deploy` skill.
    After the PR opens, the handoff is reconciled (`claude.md:319-325`) in one commit that records PR state only, and
    final verification is re-run on that pushed head. Its evidence goes in the PR description's *Validation ledger*,
    edited after the run, never in another commit, so the verified SHA stays the PR head (Codex R2-9, R3-1).
19. O1 is settled as public: the audit report and all four BUGS.md entries are committed in PR A.

---

## Planning review

### Round 1 (Codex, against `3c69efe`): FAIL, 9 findings, all accepted

| # | Finding | Disposition |
|---|---|---|
| R1-1 | P1. A3 changes ADR text, so `sprint-151-adr-nav.test.ts:265-272` (page hashes vs the ee0840f4 baseline) fails | Accepted. A3a: PR A updates the fixture's hashes for exactly the changed ADRs, adds `amendedBySprint152`, retitles the test; no assertion change. Critical note 2 amended |
| R1-2 | P1. `io.js:31-46` `listSources` excludes link files and product sources, so nothing reaches the graph | Accepted. B1a adds three tracked-file classes read with the safe reader; AC3b |
| R1-3 | P1. `kg-cli.ts` `TOOL_MODULES` would not copy the new modules into scratch repos | Accepted. B1a; plan file map and task order |
| R1-4 | P1. ADR-003 `:160` still claims a security guarantee; `:57` and `:179` show `communityMemberships` | Accepted. A4 covers all three |
| R1-5 | P1. Version bump came after final verification; `pre-commit-check` ran in the gates task | Accepted. Plan tasks reordered (gates, version, final); critical note 18 |
| R1-6 | P1. B7 skipped Superseded ADRs, contradicting AC2 for ADR-001 | Accepted. Eligibility by surviving code, not Status; AC2 reworded |
| R1-7 | P2. References were not tied to the declaring module | Accepted. P1 rewritten: resolved value imports, aliases, packages, barrels; unresolvable silences; AC3a |
| R1-8 | P2. Subject match is weak; no fixtures for merge shapes; CI is shallow | Accepted. Renamed `ADR_STATUS_SHIP_LEAD`, worded as a lead, PR number required for Sprint-number matches, AC8 fixtures, CI coverage gap by design |
| R1-9 | P2. No paired non-match path, no due-today boundary, no no-build test through the entry point | Accepted. AC6, AC7, AC7a |

### Round 2 (Codex, against `4f6cf91`): FAIL, 11 findings, all accepted

Round-1 status per Codex: R1-3, R1-4, R1-6, R1-9 resolved; R1-1, R1-2, R1-5, R1-7, R1-8 partly resolved, finished by the
round-2 fixes below.

| # | Finding | Disposition |
|---|---|---|
| R2-1 | P1. The A3a guard cannot include ADR-109, which has no baseline entry | Accepted. Guard limited to baseline entries and run after A4; ADR-109 checked byte-for-byte separately |
| R2-2 | P1. Mobile source lives outside `apps/mobile/src/` | Accepted. B1a lists the mobile source directories; symbol contract and AC3a fixtures include them |
| R2-3 | P1. `@karmyq/shared` subpaths do not map to one directory shape; resolution config not collected | Accepted. B1a collects app tsconfigs and the shared manifest; subpaths resolve through `typesVersions`; both shapes in AC3a |
| R2-4 | P1. An unbounded unresolved import could silence every warning, ADR-001 included | Accepted. Only bounded targets silence; others add a coverage note and keep the warning; AC3a pairs ADR-001 with an unrelated computed import |
| R2-5 | P2. Type symbols would be reported unreferenced when imported with `import type` | Accepted. Type symbols count type imports; runtime symbols need value imports |
| R2-6 | P1. B2 tests needed B3 readers and the B4 scanner; the pin test covered every `require` | Accepted. B2 keeps discovery only; integration cases move to B4; the pin covers repository-local relative requires |
| R2-7 | P2. `kg check --verbose` was not parsed | Accepted. B4 adds the flag to `parseGraphArgs` with tests |
| R2-8 | P1. The version task sat between the gates and final verification | Accepted. Version bump moved before the gates (A7/B13; B12 from revision 5), gates are N-1, final verification N |
| R2-9 | P1. The handoff must be reconciled after the PR opens, which makes the verified head stale | Accepted. A10/B16 (B15 from revision 5): open the PR, commit the reconciled handoff, re-run final verification on that head; evidence location corrected by R3-1 |
| R2-10 | P2. A Sprint-only match was worded as naming the ADR | Accepted. Output names the rule (`adr-id` or `sprint-pr`) with rule-specific wording; AC8 case added |
| R2-11 | P3. `requestParser.ts:74` is the declaration; `io.js:69` checks containment, not tracking | Accepted. Both statements corrected |

### Round 3 (Codex, against `c701646`): FAIL, 6 findings, all accepted

Earlier status per Codex: R2-4, R2-6 and R2-9 partly resolved, and R1-5 and R1-7 with them; the rest resolved. The
round-3 fixes below finish them.

| # | Finding | Disposition |
|---|---|---|
| R3-1 | P1. Recording the re-run's evidence in the handoff needs another commit, so the verified head goes stale again | Accepted. The handoff commit records PR state only; the re-run on that pushed head records its evidence in the PR description's *Validation ledger*, with no further commit (critical note 18; A10, B15) |
| R3-2 | P1. An unmapped `@karmyq/shared/<subpath>` silenced warnings for all of `packages/shared/` | Accepted. Only a computed specifier bounds, to the directory its static prefix resolves to; a static unresolved specifier silences nothing and adds a coverage note; AC3a cases for both |
| R3-3 | P2. `export { x as name }` was counted as its own declaration and as a runtime symbol | Accepted. A local export specifier is an alias of its declaration and keeps its class; a re-export (`export … from`, `export type … from`) is not a declaration; AC3a cases, including the `packages/shared/index.ts:15` shape |
| R3-4 | P2. Task positions did not match the skill's N-3/N-2/N+1 table, and no `no-deploy` tag omitted N+1 | Accepted. Docs, ADR and module notes are N-3 (A6, and B11 with the old B12 merged in); N-2 is the integration test and version bump, with CONTEXT.md and the registry recorded as not applicable; both plans tagged `no-deploy`; PR B tasks renumbered B12–B15 |
| R3-5 | P2. `errors.js` accepts codes by pattern, so a code allow-list test cannot exist, and a new pin test duplicates `sprint-151-kg-hardening.test.ts:209-230` | Accepted. B2 tests only the two new error types in `TYPES`; warning codes are tested where B4 and B7 produce them; the existing closure test is extended, no new pin test |
| R3-6 | P3. Which of an ADR's sprint numbers counts for `sprint-pr` was undefined | Accepted. Integers standing alone or after an arrow on the `**Sprint**:` line, ignoring `BUG-`/`ADR-`/PR numbers and dates; AC8 case with ADR-081's shape |

### Round 4 (Codex, against `e93596e`): FAIL, 5 findings, all accepted

Earlier status per Codex: R3-1, R3-3, R3-6, R2-9 and R1-5 resolved; R3-2, R3-4, R3-5, R2-4, R2-6 and R1-7 partly
resolved, finished by the round-4 fixes below.

| # | Finding | Disposition |
|---|---|---|
| R4-1 | P2. The P1 summary still said unresolvable specifiers silence the warning | Accepted. P1 summary restates the bounded rule: only a computed specifier silences, inside its bound |
| R4-2 | P2. B2 said warning codes are tested by their D7 line, but warnings print `WARNING <CODE> <message> (<path>:<line>)` (`tests/knowledge-graph/cli.js:67-70`) | Accepted. Warnings are asserted in the warning format; D7 is asserted only for input errors |
| R4-3 | P2. N-2 named no TDD integration test, and A6 only checked ADR and landing work done earlier | Accepted. PR A: landing regeneration, page-hash fixture and guard move to A6 (N-3); A7 records that a documentation-only PR has no integration test. PR B: `sprint-152-integration.test.ts`, written failing in B4, extended in B5 and B8, run whole in B12 |
| R4-4 | P2. A5 may extend an existing bug entry while A7 required four new Bug nodes | Accepted. A5 and A7 require a verified Bug node per finding, new or extended, mapped in the ledger |
| R4-5 | P3. `typesVersions` does have a wildcard key (`"*"`) | Accepted. Reworded: `typesVersions["*"]` has no wildcard subpath key |

### Round 5 (Codex, against `fc07695`): FAIL, 5 findings (P2/P3), all accepted

Earlier status per Codex: R4-1, R4-2, R4-5, R3-2, R3-5, R2-4, R2-6 and R1-7 resolved; R4-3, R4-4 and R3-4 partly
resolved, finished by the round-5 fixes below.

| # | Finding | Disposition |
|---|---|---|
| R5-1 | P2. A7 waived PR A's TDD integration test, which the skill does not allow; PR A changes graph-visible statuses and Bug records | Accepted. New `sprint-152-adr-record.test.ts`: status rows written failing before each A3 edit, Bug rows before A5; run whole in A7. Critical note 2 amended |
| R5-2 | P2. `kg check` prints counts and warnings, not Bug ids (`tests/knowledge-graph/cli.js:74-88`), so it cannot verify the mapping | Accepted. The PR A test asserts each mapped `bug:<id>` node and its severity and area |
| R5-3 | P2. `kg-cli.ts` scratch repos hold only the graph modules, so B8 cannot run `feedback:check` there; adding them to `TOOL_MODULES` breaks the closure test | Accepted. The B8 and integration fixtures copy the feedback entry point and its dependencies separately, as `sprint-151-kg-describes.test.ts:446-462` does |
| R5-4 | P2. The A3a guard compared committed page names, and bytes only for ADR-109 | Accepted. Every changed committed ADR page is compared byte for byte with its scratch-generated page |
| R5-5 | P3. A3's Files line still listed generated landing JSON | Accepted. Removed; A6 owns it |

### Round 6 (Codex, against `2d23846`): FAIL, 5 findings (P2), all accepted

Earlier status per Codex: R5-2 to R5-5 resolved; R5-1, R4-3, R4-4 and R3-4 partly resolved, finished below.

| # | Finding | Disposition |
|---|---|---|
| R6-1 | P2. An extended BUG entry's node may pass before the edit, so the test cannot show the finding was recorded | Accepted. Each bug row also asserts that the mapped `## BUG-NNN` section names the finding's ADR and "Sprint 152"; written failing first for new and extended entries alike |
| R6-2 | P2. The normalized `status` drops phase qualifiers and superseding targets | Accepted. Status rows assert the intended `statusRaw` (full Status line) as well as `status` (`tests/knowledge-graph/documents.js:364-369`) |
| R6-3 | P2. A3 wrote the test from verified evidence before verifying it | Accepted. A3 verifies and records evidence first, then writes the failing table and checks its ids against the ledger's verified rows |
| R6-4 | P2. `realizes.js` needs `scopeMatches` from `scripts/gotcha-registry.js`, which B3 did not permit and the feedback copy list omitted | Accepted. B3 permits it (it requires only `scripts/lib/exemption-registry.js` and has no side effect on load, `scripts/gotcha-registry.js:422`, `:575-583`); the feedback helper copies it; the closure check enforces the list |
| R6-5 | P2. Plan critical note 18 still called PR A's integration test not applicable; the handoff's notes were not the spec's verbatim | Accepted. Plan note 18 synchronized; the handoff's critical notes are now copied verbatim from the spec |

### Round 7 (Codex, against `fb37e93`): FAIL, 4 findings (P2), all accepted

| # | Finding | Disposition |
|---|---|---|
| R7-1 | P2. ADR-003 was in the test table but not in the A3 ledger, so the id-equality check could not hold | Accepted. A3's ledger gets an ADR-003 row (stays Accepted, amended in A4) |
| R7-2 | P2. The index diagnostic compares normalized bases only (`tests/knowledge-graph/documents.js:374-378`), so a wrong README qualifier could pass | Accepted. Each status row also asserts the README index row's full status text |
| R7-3 | P2. Extending a fixed entry (BUG-055, `docs/BUGS.md:1498`) could make a finding look fixed | Accepted. A fixed entry is never extended: the finding gets a new open entry linking it; every bug row asserts the heading says open |
| R7-4 | P2. The ADR-011/044 row named one ADR | Accepted. Its section must name both ADR-011 and ADR-044 |

Separately from Codex, O1 (public vs private recording) was raised and settled: the maintainer answered "Put them in the repo" on 2026-12-11 15:30 UTC. Revision 3 restores A2 and
the full A5.

### Process change after round 7

Seven rounds was too many. The causes: the plan carried test-level detail, so each fix added new text to review; fixes were
narrow, so the next round found the same problem one line over; and no prompt told the reviewer when to stop. At the
maintainer's request (2026-12-11, "make these durable across agents, llms, sprints, machines") this branch adds
`.claude/skills/sprint-planning/SKILL.md` Step 5c, with a pointer in `AGENTS.md` and `claude.md`: author sweeps for the
same class of problem before each round, design-level plans, P1-only stop rule from round 3, maintainer decision after a
round-4 P1. Round 8 is the final planning round and runs under that rule; its P2/P3 notes go into the build.

### Round 8 (Codex, against `c75fa7a`): FAIL, 3 P1s, all accepted

The maintainer approved the build on 2026-12-11 ("If these are not big issues, let's move forward with implementation.
But track these."). The three were fixed in revision 11 before PR A's build started; no round 9.

| # | Finding | Disposition |
|---|---|---|
| R8-1 | P1. A3 put ADR-003 in its verified ledger but named A4's later re-verification as the evidence | Accepted. A3 verifies ADR-003's current Status and that the decision is in force (`init.sql` policies), cited; A4 still re-verifies the isolation claims it amends |
| R8-2 | P1. Spec A5 still said to extend an existing entry and pointed at BUG-055, which is fixed | Accepted. Spec A5: only an open entry may be extended; the ADR-003 finding gets a new open entry linking BUG-055. Swept: plan A5 and the handoff already said this |
| R8-3 | P1. Step 5c sent artifacts to review before Step 6 committed them | Accepted. Step 5c rule 5: commit and push before round 1 and before each resubmission, name the SHA; Step 6 is the final commit. `AGENTS.md` bullet says the same |
