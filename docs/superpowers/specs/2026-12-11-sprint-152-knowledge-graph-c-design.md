# Sprint 152: Knowledge graph C — ADR and demo links to code — Design Spec

**Date**: 2026-12-11
**Status**: Scope decisions D1–D4 approved by the maintainer on 2026-12-11 (listed under *Decisions*). Proposals P1–P5
are design choices made in planning, not maintainer decisions; Codex's planning review and the maintainer's plan
approval settle them. Revision 1, before Codex's planning review.
**Version**: PR A v11.125.0 → v11.125.1; PR B → v11.126.0 (re-derive both from `origin/master` at PR time)
**Sprint Branches**: PR A `feature/sprint-152-knowledge-graph-c` (this branch, cut from `origin/master` `a39ae1f`, #351);
PR B `feature/sprint-152-knowledge-graph-c-links`, cut from `origin/master` only after PR A merges
**Roles**: Claude plans and implements; Codex reviews (planning review, then adversarial review of each PR). Maintainer
decision, 2026-12-11.

---

## Overview

The ADR accuracy audit of 2026-12-11 (committed with this sprint as
`docs/superpowers/research/2026-12-11-adr-accuracy-audit.md`) checked all 106 ADRs against the code at `ee0840f4`.
61 have at least one claim that no longer matches the code, 10 more are doubtful, and 34 have a wrong Status line.
ADR-001 is the clearest case: its parser has had no caller since the Sprint 35 request wizard (`1841fd76`, 2026-03-22),
and nothing noticed for nine months. None of the existing checks could have: the plain-language rewrite read other
ADRs, not code; Knowledge graph A leaves factual disputes out; and ADR-109 decision 9 says the graph has no producer
for the edges that would link an ADR to the code it governs.

This sprint closes that gap in two pull requests. **PR A** (documentation only) puts the record straight where no
judgment is needed: the Sprint 151 closeout, the 34 Status lines plus ADR-108 and ADR-109 (now deployed), the ADR-003
text and the two module notes that wrongly say row-level security isolates tenants, and BUGS.md entries for the four
findings that may be code bugs. **PR B** gives each ADR an explicit, reviewed link file naming the files, functions and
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
| D2 | Possible code bugs (audit section 2) | **Log, don't fix.** BUGS.md entries for ADR-003 (row-level security not isolating), ADR-019 (inviter shown to every member), ADR-011/044 (per-community decay setting ignored) and ADR-058 (merge resets decay). No code fix this sprint. ADR-003 gets its own security sprint later |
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
- **A2 Audit record.** Commit the audit report as `docs/superpowers/research/2026-12-11-adr-accuracy-audit.md`,
  unchanged except a header line naming the commit it was checked against. It is the evidence source for A3 and for
  PR B's link files.
- **A3 Status reconciliation.** For each ADR in the audit's section 4 list, plus ADR-108 and ADR-109:
  - change the `**Status**:` line, and the matching row in `docs/adr/README.md`, to the value in the list
    (Implemented, Superseded by …, or Deprecated), keeping an existing phase qualifier where the audit gives one
    (`Implemented (Phase 1)`, `Implemented (backend)`, `Implemented (partial)`);
  - cite the evidence in the same line's qualifier or in an `**Amended**:` note, as the ADR already does elsewhere:
    the commit, PR or version that shipped it (Superseded: the replacing ADR or commit);
  - update only the plain-words sentences that state the status (ADR-107 template rule: "Do not say a change is in place
    unless the Status says Implemented"). See P3 for ADRs whose other claims the audit found stale;
  - regenerate the ADR's landing page JSON and `concepts.json` / `nav.json` from source.
  ADR-033 is **not** changed: finishing or retiring the offer workflow is a separate maintainer decision (audit
  section 4, "your call"), recorded in IDEAS.md.
- **A4 ADR-003 honesty fix.** ADR-003, `claude.md:164-165` and `infrastructure/claude.md:76-77` say a query that skips
  `setDbContext` sees nothing. Services connect as the table owner, there is no `FORCE ROW LEVEL SECURITY`, and
  `dbContextMiddleware` sets transaction-local settings outside a transaction
  (`packages/shared/middleware/dbContext.ts:32-37`), so such a query sees **every** community's rows. Rewrite those
  passages to say tenant isolation is enforced by application `WHERE` clauses today, that the policies exist but are not
  an isolation layer, and point to the new BUGS.md entry and the existing gotcha
  `docs/gotchas/database-roles-bypass-rls-so-rls-is-not-an-isolation-proof.json`. ADR-003's Status stays Accepted with
  an `**Amended**:` line. No code, migration, role or RLS change.
- **A5 BUGS.md entries** (D2), next free numbers at execution time (BUG-116 to BUG-119 on `a39ae1f`; recheck). Each
  entry: the record's claim, the code's behavior with `file:line`, why it may matter, "status: open, logged by Sprint
  152, not scheduled", and severity proposed by Claude for the maintainer to confirm. Before writing each, search
  BUGS.md for an existing entry on the same behavior and extend it instead of duplicating (BUG-055 already notes the
  owner-role bypass in passing, `docs/BUGS.md:1505`).
- **A6 IDEAS.md entry** (2026-12-11): the Sprint 152 decisions; ADR-033 left for the maintainer; the audit's
  substantive amendments (its "PR 2" list) and the other section-2 rows (009, 033, 035, 038, 039, 045, 054, 055, 056)
  as open items; the dead code the audit surfaced (`requestParser.ts`, `ExtractedDataChips.tsx`, `LeftSidebar.tsx`,
  `RightSidebar.tsx`, `MilestonePost.tsx`, the five per-type request forms) as a deletion candidate, not done here.

### PR B — links and checks (ADR-110)

- **B1 ADR link files** (`docs/adr/ADR-NNN-<slug>.realizes.json`): per ADR, the tracked files or directory prefixes the
  decision lives in, the functions it names, and the services or concepts it governs. Read by a dependency-free reader
  shared with `feedback:check`. Contract below.
- **B2 Graph edges.** A new ontology edge `realized-in` (ADR → Path) and the first producer for the existing `governs`
  edge (ADR → Service | Concept). Checks: `ADR_REALIZES_PATH_UNKNOWN` (a declared path matches no tracked file),
  `ADR_SYMBOL_MISSING` (a declared function is not declared in its file), `ADR_SYMBOL_UNREFERENCED` (no other tracked
  source file references it; the ADR-001 case), `REALIZES_TARGET_UNKNOWN` (a `governs` id names no node). All warnings.
- **B3 Impact.** `kg impact <path>` resolves a path inside a `realized-in` scope to that ADR, the same way gotcha scopes
  resolve today (`tests/knowledge-graph/impact.js:229-241`). The walk table gains `governs`: from an ADR forward, from a
  Service or Concept backward. ADR-109 decision 9's first boundary is replaced; the per-edge-type start table and
  `KNOWN_LIMITS` change to match.
- **B4 Advisory warnings in `feedback:check`.** A staged change that touches a declared path or the file of a declared
  function prints "ADR-NNN describes this code; check it still holds", and link files past `review_by` are listed as
  overdue, exactly as ADR-109 does for concept pages.
- **B5 Status-vs-merge check** (P2). `kg check` warns `ADR_STATUS_BEHIND_MERGE` when an ADR is Proposed or Accepted and
  a commit on `HEAD`'s first-parent history whose subject names the ADR (`ADR-NNN`) or the ADR's own `**Sprint**:`
  number is older than 14 days at `--as-of`. Computed outside `graph.json` like overdue reviews, from `git log`; a
  shallow or unreadable history is a coverage gap, not a failure.
- **B6 Demo links** (`docs/demo/curated-stories.demonstrates.json`, P4): a map from each curated demo expectation key to
  the concepts and ADRs it shows. Produces the existing `demonstrates` edge (DemoStory → Concept | ADR). Checks:
  `DEMONSTRATES_STORY_UNKNOWN` (key not in the manifest), `DEMONSTRATES_TARGET_UNKNOWN`, `DEMONSTRATES_TARGET_SUPERSEDED`
  (an ADR whose Status is Superseded or Deprecated). New report `npm run kg -- demos [--json]`: stories with no link,
  and concept pages no story demonstrates. Impact gains `demonstrates` backward from ADR and Concept.
- **B7 Seeding.** Link files for every ADR whose decision lives in code, seeded from the audit appendix's file
  citations and each re-checked live; ADRs that govern only process or philosophy get none and are listed in the
  handoff with the reason. Demo links for every curated expectation. Every warning the seeded files produce is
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
| `paths` | string[] | Non-empty unless `governs` is non-empty. Repo-relative, forward slashes, no `..`, no leading `/`. A trailing `/` is a directory prefix; otherwise an exact file. Matched with `scopeMatches` from `scripts/gotcha-registry.js:476-480`, never a glob library |
| `symbols` | `{ "path": string, "name": string }[]` | Optional. `path` is an exact tracked `.ts`, `.tsx`, `.js` or `.jsx` file that also falls under one of `paths`; `name` matches `^[A-Za-z_$][A-Za-z0-9_$]*$` |
| `governs` | string[] | Optional. Ids `service:<name>` or `concept:<slug>`, the ontology's existing `governs` targets |
| `owner` | string | Non-empty |
| `checked` | `YYYY-MM-DD` | Valid date |
| `review_by` | `YYYY-MM-DD` | Not before `checked`, at most six calendar months after it, clamped to month end (ADR-109 D6) |

Unknown keys are an input error reported as the fixed label `unknown-key` (Sprint 151 Codex R1 finding 2). A malformed
tracked link file is an input error, like a malformed `describes` sidecar: the graph build fails with
`KG_REALIZES_INVALID <path>:<line> (schema.REALIZES)` or `KG_REALIZES_JSON_INVALID … (json.SYNTAX)`. A link file
whose ADR file is not tracked is `KG_REALIZES_ORPHAN`, also an input error.

**Symbol rules (P1).** A symbol is *declared* when the TypeScript parser finds, at the top level of `path`, a function,
class, enum, interface or type declaration, or a `const`/`let`/`var` binding, with that name (exported or not), or an
`export { name }` / `export { x as name }` specifier. It is *referenced* when any other tracked file under
`apps/*/src/`, `services/*/src/` or `packages/` (excluding `**/tests/**`, `**/__tests__/**` and `*.test.*` /
`*.spec.*` files) contains that name as an identifier (import specifier, call, property name or JSX tag), found with the
same parser. A reference from a test, a Markdown file or a script outside those roots does not count. These rules are
advisory and conservative: a dynamic or string-keyed call is missed and reported as unreferenced, and the warning says
"no static reference found", never "dead". ADR-001's `parseRequestDescription` (`apps/frontend/src/lib/requestParser.ts`)
is the acceptance case: declared, unreferenced (its only other mentions are in `apps/frontend/test-parser.js` and
Markdown).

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

- **P1 Symbol rules** as written in the B1 contract: top-level declarations only, references only from product code
  roots, identifiers found by the TypeScript parser already used by `tests/knowledge-graph/documents.js:5`.
- **P2 Status-vs-merge evidence and grace.** "Merged" means a first-parent commit on `HEAD` whose subject names
  `ADR-NNN` or the ADR's own Sprint number (36 ADRs carry a `**Sprint**:` line today); the grace period is 14 days.
  The template defines Implemented as "shipped and deployed"; deploys leave no evidence in the repository, so the
  warning says "merged N days ago", not "deployed". The maintainer can change the grace or drop the Sprint-number rule.
- **P3 Wording for ADRs marked Implemented whose other claims are stale.** PR A changes only the status sentences.
  Where the audit marked one of that ADR's other claims stale, the plain-words section gets one sentence: "Parts of
  this record no longer match the code; the 2026-12-11 audit lists them." linking the research file. Substantive
  rewrites stay with the audit's PR 2.
- **P4 One demo link file**, not a field in `services/simulation-service/src/fixtures/curatedDemo/manifest.ts`, so no
  runtime or simulation code changes.
- **P5 Committing the audit** to `docs/superpowers/research/` as A2's evidence. It names security-relevant behavior
  (ADR-003, ADR-019) in the public repository; the same facts are already public in BUGS.md (BUG-055) and the RLS
  gotcha for ADR-003, but ADR-019's is new. The maintainer may prefer to keep the report out and commit only the
  BUGS.md entries.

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
| AC1 | PR A merged | `kg check` reports 0 `ADR_STATUS_INDEX_MISMATCH` caused by A3 and the ADR-107 format gate passes on every changed ADR |
| AC2 | ADR-001 marked Superseded in PR A and given a link file in PR B naming `apps/frontend/src/lib/requestParser.ts` and `parseRequestDescription` | `kg check` warns `ADR_SYMBOL_UNREFERENCED` for it |
| AC3 | A fixture link file naming a function that the file does not declare | `ADR_SYMBOL_MISSING`; the same fixture with the declaration and one product-code reference gives neither warning (paired positive) |
| AC4 | A path inside an ADR's `realized-in` scope | `kg impact <path>` lists that ADR with the link file's line as evidence, and the services it `governs` |
| AC5 | `kg impact service:<name>` for a service some link file governs | the ADR is listed under governing records via `governs R` |
| AC6 | A staged change to a declared path | `feedback:check` prints the ADR warning and exits 0 |
| AC7 | A link file with `review_by` before `--as-of` | listed as overdue by `kg check` and `feedback:check`; never a failure |
| AC8 | An Accepted ADR with a first-parent subject naming it 15 days before `--as-of` | `ADR_STATUS_BEHIND_MERGE`; 13 days: none; an Implemented ADR: none; a shallow fixture repo: a coverage gap line and exit 0 |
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
2. PR A changes documentation and generated landing JSON only. No code, test, migration, dependency, RLS, role or demo
   data change. ADR-003's fix is to its words, not to the database.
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
9. `graph.json` never depends on the date or on Git history. Overdue reviews and `ADR_STATUS_BEHIND_MERGE` are computed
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

---

## Planning review

Not yet reviewed. Codex's findings and their dispositions will be recorded here by round.
