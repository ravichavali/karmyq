# Testing Guide

**Audience:** developers working in this repo.
**Related:** [ADR-029: TDD Test Framework](../adr/ADR-029-tdd-test-framework.md),
[ADR-088: Test-Tier Truthfulness](../adr/ADR-088-test-tier-truthfulness.md),
[ADR-108: Repository Knowledge Graph](../adr/ADR-108-repository-knowledge-graph.md).

---

## The four tiers

Most workspaces (services and apps) keep their tests under `tests/` in one of four tiers:

| Tier | Directory | Meaning |
|---|---|---|
| Unit | `tests/unit/` | Fast, isolated, mocked. No external dependencies. |
| Regression | `tests/regression/` | Locked-in behavior. Once a test lands here, breaking it is a breaking change. |
| TDD | `tests/tdd/` | Work-in-progress. Allowed to fail. Write-tests-first lives here. |
| Integration | `tests/integration/` | Requires a real database (`infrastructure/docker`). |
| Destructive | `tests/destructive/` | The curated-reset suite, which truncates every managed schema. Runs only through `npm run test:destructive`, against a database provisioned for it. |
| DB-WIP | `services/*/tests/db-wip/` | Work-in-progress suites that need a database (most write to it). Run on purpose with `npm run test:db-wip` in that workspace, against the Compose test database only (see below). |

**Two workspaces do not use that directory layout, and both are legitimate:**

- **`packages/shared`** colocates its suites at `src/**/__tests__/` with `roots: ['<rootDir>/src']`
  in its jest config, and has no `tests/` directory at all.
- **The `tests` workspace** *is* the tests directory, so its tiers sit at its own root —
  `tests/unit/`, `tests/regression/` — not at `tests/tests/unit/`.

Both are covered: the tier-coverage gate resolves either shape, and a separate assertion catches
any workspace that has test files but runs none of them, which is what reaches `packages/shared`.

Besides `packages/shared` (above), two workspaces (`apps/landing`, `apps/mobile`) still run a single bare `jest` invocation instead
of tiered `test:unit` / `test:regression` / `test:tdd` scripts. A regression gate
(`tests/regression/sprint-122-tier-parity.test.ts`) checks both layouts the same way: whatever
the workspace's `test` script resolves to must actually cover the test files present on disk for
every tier that has files. That gate proves coverage only; it does not prove that the WIP tier
stays OUT of the blocking run — a bare `jest` also collects `tests/tdd/`, so a red WIP test there
blocks a push.

`cleanup-service` and `simulation-service` used that bare layout until Sprint 139 (BUG-092), and
for exactly that reason a red WIP test blocked pushes; cleanup's also ran `tests/integration/`.
Both are now tiered: `test` = `test:unit && test:regression`, plus `test:tdd`.
`tests/regression/sprint-139-tdd-boundaries.test.ts` proves the default selects exactly unit +
regression (and that a red WIP test fails only an explicit `test:tdd` run), and pins
simulation's `sprint-134-demo-env-file` suite, which was blocking only through the old sweep and
moved to `tests/regression/`.

## What blocks a push, what only reports

- **`npm test` (unit + regression) — BLOCKS.** The pre-push hook runs this and refuses the push on
  any failure. `git push --no-verify` skips it; that's an emergency escape hatch, not a normal
  workflow step. The one exception: a push that changes only planning documents (specs, plans, design notes,
  handoffs, skills, `AGENTS.md`, the bug and idea logs) runs the checks that read them instead, and they block too.
  `scripts/prepush-planning.js` decides, and runs everything when it can't tell. CI still runs the full suite on
  every pull request.
- **`npm run test:integration` — BLOCKS if a database is reachable, otherwise skipped.** The
  pre-push hook checks for `DATABASE_URL`/a live Postgres before running it.
- **`npm run test:tdd` — NEVER blocks.** It's informational. Tests here are expected to fail. It is
  `turbo run test:tdd --continue=always`: every workspace's WIP tier runs (uncached, after its
  build), one red workspace doesn't hide the others, and the command exits nonzero if any failed.
  The pre-push hook writes its output to a kept log under `${TMPDIR:-/tmp}`, prints the last 20
  lines, the log's path and the real exit status, and says "TDD tests passed" only when that
  status is 0 (Sprint 139, BUG-076: it used to report tail's status, so every run "passed").
  Expect a nonzero status while WIP suites are red; that's a warning, not a blocked push.
- **`npm run feedback:check` — NEVER blocks.** It's an advisory to-do list for the diff (see
  CLAUDE.md's Pre-Merge Checklist), not a test run.
- **`npm run kg -- check` — semantic drift warns; operational failure blocks.** It runs in final pre-commit
  verification and backend CI before `npm test`. Its regression tests block if the implementation or wiring breaks.

## Repository knowledge graph checks

The graph is a static, local inventory of facts already declared in the repository. It is not a product
relationship graph or a live deployment report. Every node and relationship has file-and-line evidence.

```bash
# Write only the ignored docs/generated/knowledge-graph/graph.json artifact.
npm run kg -- build

# Compute and print the same graph and warnings without writing the artifact.
npm run kg -- check
```

Both commands print per-family record/file counts and completeness. New source inputs must be staged before a
real-repository check because indexed Git files are authoritative. A fixture or an old branch can therefore
have different coverage from an untracked working-tree file.

`check` has three distinct outcomes:

| Exit | Meaning | What to do |
|---|---|---|
| 0 | Extraction succeeded. There may be semantic warnings and incomplete families, but no blocking ADR header finding. | Read each warning and coverage line; do not equate exit 0 with no drift. |
| 1 | An ADR header has no status or an unknown one (the next section), or a required source could not be read or parsed, Git enumeration failed, or a path was unsafe. A product file read only by the symbol scan, or resolution config, is not required: it is skipped with a coverage note instead. Service event sources stay required. | Fix the header or the operational problem. A header finding prints the usual summary and warnings first, then the stderr line below. An operational failure prints no summary. Neither writes a graph artifact. |
| 2 | The command or arguments are unsupported. | Use `build` or `check` with at most one `--as-of YYYY-MM-DD`, or `impact` or `adrs` as below. |

An operational exit-1 failure prints one line in this form. It quotes nothing from the failing file:

```text
Knowledge graph failed: <CODE> <path>:<line> (<type>)
Knowledge graph failed: KG_INPUT_INVALID docs/ontology.yaml:12 (yaml.DUPLICATE_KEY)
```

A blocking ADR header finding is not an operational failure. It prints the usual summary and warnings, then one line like this to stderr for each finding, with the code, the file and the line:

```text
Knowledge graph check failed: <CODE> <path>:<line>
```

A part the tool cannot locate prints as a dash. The type comes from a fixed list, or reads "unclassified". The line
never quotes the input or a parser message, so a secret in a broken file cannot leak into a log.

### What might this change touch: `kg impact`

```bash
# Paths and graph ids; a directory expands to the tracked files under it.
npm run kg -- impact services/request-service/src/routes/dibs.ts adr:008

# A whole branch, NUL-delimited (a Git path can contain a newline), as JSON.
git diff -z --name-only origin/master...HEAD | npm run kg -- impact --json --stdin -z
```

A path starts from the nodes its own evidence names. Those are the service that owns it, the gotchas scoped to it,
and anything defined or evidenced in it. A graph id (`service:`, `event:`, `adr:`, `concept:`, `page:`, `gotcha:`,
`bug:`, `pr:`, `schema:`, `endpoint:`, `path:`, `demo-story:`) starts from that node. From there the query follows
only a fixed table of stored edges. One example: a service reaches the services that subscribe to events it
publishes, but never another publisher of the same event. Every route lists each hop's edge, direction and evidence,
in the text output as well as in `--json`.

Each target prints its coverage: `not tracked`, `not a graph source`, `graph source, no evidence here`, or the nodes
it resolved to. The `Gaps` section lists incomplete source families and known limits. An empty group is not proof
of no impact. A path inside an ADR link file's scope also starts from that ADR (`via realizes`), and the query names
an ADR as governing a service or concept only where a link file declares it (below). An ADR with no link file says
nothing either way, so whether it governs a change stays a reviewer's judgment.

| Exit | Meaning |
|---|---|
| 0 | The query ran; read the coverage and gaps with the results. |
| 1 | An operational failure, in the one-line form above, or stdin could not be read. |
| 2 | Bad options or targets: no target, an empty or absolute one, `..` outside the repository, or `--stdin` with targets. The reason names the target's position, never its text. |

### Decision record numbers: `kg adrs`

`npm run kg -- adrs` lists the ADR numbers in tracked filenames, the highest, the gaps and any duplicates
(`--json` for machine output). It sees only this checkout: a free number here may be taken on an open branch.
The maintainer allocates ADR numbers. It also reads each tracked ADR and `docs/ontology.yaml`, and prints a
`Statuses:` line that counts each lifecycle status. A malformed ontology is an operational failure (exit 1). The
per-file status records are described under *ADR header statuses* below.

### Which pages explain what: `describes:` sidecars

A concept page can declare the decisions and concepts it explains in `docs/concepts/<slug>.describes.json`:

```json
{ "describes": ["adr:054", "concept:trust-score"], "owner": "ravichavali", "checked": "2026-12-11", "review_by": "2027-06-11" }
```

`review_by` may be at most six calendar months after `checked`, clamped to the month end. A target that names no
graph node is the warning `DESCRIBES_TARGET_UNKNOWN`; that is how a page that still declares a deleted ADR shows up.
A malformed tracked sidecar fails `kg check` with exit 1, and CI with it. Stage a new sidecar before a live check.

Overdue reviews are not stored in the graph. `kg check` and `npm run feedback:check` print them against an as-of
date and always say which date they used. Pass `--as-of YYYY-MM-DD` to choose it; the default is today in
Coordinated Universal Time (UTC). A page is overdue from the day after its review date. The same
`feedback:check` also warns, without blocking, when a staged change touches a source that a sidecar names.

### Which code a decision lives in: ADR link files

An ADR whose decision still has code behind it names that code in `docs/adr/<ADR file stem>.realizes.json`
([ADR-110](../adr/ADR-110-adr-and-demo-links-to-code.md)):

```json
{
  "paths": ["apps/frontend/src/lib/requestParser.ts"],
  "symbols": [{ "path": "apps/frontend/src/lib/requestParser.ts", "name": "parseRequestDescription" }],
  "governs": ["service:request-service"],
  "owner": "ravichavali",
  "checked": "2026-12-11",
  "review_by": "2027-06-11"
}
```

`paths` lists exact files, or directory prefixes that end in `/`; it may be empty only when `governs` is not.
Every path is relative to the repository root and uses forward slashes. A leading `/`, a drive letter such as
`C:`, a backslash or a `..` segment makes the file invalid.
`symbols` (optional) names top-level functions, classes, types or bindings in a listed file. `governs` (optional)
names `service:<name>` or `concept:<slug>` ids. `review_by` follows the sidecar rule above. An ADR that governs
only process or philosophy has no link file and says why in its References.

| Code | Kind | Meaning |
|---|---|---|
| `KG_REALIZES_INVALID`, `KG_REALIZES_JSON_INVALID`, `KG_REALIZES_ORPHAN` | input error, exit 1 | The file does not parse, breaks the format (unknown keys print as `unknown-key`), or names no tracked ADR file, as `README.realizes.json` does. |
| `ADR_REALIZES_PATH_UNKNOWN` | warning | A declared path matches no tracked file. |
| `ADR_SYMBOL_MISSING` | warning | A declared symbol is not declared at the top level of its file. A re-exported name points at its declaring module. |
| `ADR_SYMBOL_UNREFERENCED` | warning | No product file imports the symbol from its declaring module ("no static import found"). A runtime symbol needs a value import. |
| `REALIZES_TARGET_UNKNOWN` | warning | A `governs` id names no graph node. |
| `ADR_REALIZES_REVIEW_OVERDUE` | listed | The link file is past `review_by` at the as-of date. |

The symbol scan reads product source under `apps/frontend/src/`, `apps/landing/src/`, `apps/mobile/` source
folders, `services/*/src/` and `packages/`, never tests or scripts. It resolves relative imports, each app's own
`tsconfig.json` `paths` and `@karmyq/shared` subpaths; anything else adds a `coverage note` and never silences a
warning. A product file read only by the scan, or resolution config, that cannot be read safely or has any syntax error
is skipped with an `unreadable-source` or `unparsed-source` coverage note and counts nothing, so it can only add
warnings. A `.js` or `.ts` file under `services/*/src/` or in `packages/shared/events/` is also an event source, a
graph source, so a read or parse failure there still exits 1.
`kg check --verbose` prints the files parsed and the time taken.

When a staged change touches a declared path or a symbol's file, `npm run feedback:check` prints
`ADR-NNN describes this code; check it still holds`, and it lists link files that do not parse (`kg check` fails on
them). `kg build`, `kg check` and `feedback:check` print `ADR link file reviews as of D: N overdue`. None of this
blocks a commit.

### Which stories show what: demo links and `kg demos`

`docs/demo/curated-stories.demonstrates.json` maps each curated demo expectation key to the concepts and ADRs it
shows:

```json
{ "stories": { "onehop.maria": ["concept:reading-the-trust-graph", "adr:081"] }, "owner": "ravichavali", "checked": "2026-12-11", "review_by": "2027-06-11" }
```

A key that is not a curated story is `DEMONSTRATES_STORY_UNKNOWN`; a target that names no node is
`DEMONSTRATES_TARGET_UNKNOWN`; an ADR that is Superseded or Deprecated is `DEMONSTRATES_TARGET_SUPERSEDED` (the link
stays). A malformed file is `KG_DEMONSTRATES_INVALID` or `KG_DEMONSTRATES_JSON_INVALID`, exit 1. `kg impact` follows
these links backward from an ADR or a concept.

`npm run kg -- demos [--json]` lists every story with its links, the stories with no link, and the concept pages no
story demonstrates. Bad options exit 2.

### ADR header statuses: the one blocking check

`npm run kg -- check` reads the `**Status**:` line of every tracked ADR file, including files with a duplicate or
missing number. The line must open with one of five statuses: Proposed, Accepted, Implemented, Superseded or
Deprecated. These come from `docs/ontology.yaml`, and the ADR index (`docs/adr/README.md`, "Status Lifecycle")
gives each its public meaning. A qualifier may follow the label: `Implemented (partial: ...)` marks partial
delivery, and `Superseded by ADR-NNN` names each replacement. A leading checkmark is ignored. The detail counts
as partial when it starts with the whole word `partial` or `partially`. A separator (`—`, `-`, `:`, `,`, `;`) and
one opening parenthesis may come first. `partially amended by ADR-NNN` (also `superseded`, `replaced` or `revised`) is a
note about another record, not partial delivery. One older form is still read: `Partially implemented` means
Implemented, partial.

Two findings block `check` with exit 1. `ADR_STATUS_HEADER_MISSING` means no status line, reported at the title line.
`ADR_STATUS_UNKNOWN` means the status does not open with one of the five labels, reported at the status line. Under GitHub
Actions each also prints `::error file=<path>,line=<n>::<CODE> <message>`. `build`, `impact`, `adrs` and `demos` do not
block on them. A header that disagrees with the index (`ADR_STATUS_INDEX_MISMATCH`) stays a warning.

```text
**Status**: Implemented (partial: shared helpers shipped; most routes still bypass them)   <- passes
**Status**: Done                                                                          <- ADR_STATUS_UNKNOWN
```

To fix a failure, edit that `**Status**:` line so it names one of the five labels, then re-run
`npm run kg -- check`. `npm run kg -- adrs --json` lists each file's `status`, `statusRaw`, `statusDetail`,
`statusPartial` and `statusSuccessors` under `records`.

### ADR status leads in `kg check`

`kg check` prints `ADR status leads as of D: N lead(s)`. An `ADR_STATUS_SHIP_LEAD` fires when an ADR is Proposed or
Accepted and a commit on `HEAD`'s first-parent history, older than 14 days at the as-of date, either names the ADR
(rule `adr-id`) or names one of the sprint numbers on its `**Sprint**:` line with a PR number `(#NNN)` (rule
`sprint-pr`). The lead lists each matching commit's short SHA and rule. It asks you to check whether the decision
shipped; it never says it did. In a shallow clone, such as CI's checkout, the line reads `coverage gap` with the
reason instead, so run it locally or in an agent session.

### ADR menu lines

Every ADR carries two navigation lines directly under its H1: the menu group key, then its position in the group.
The keys, labels and group order live in `docs/adr/nav-groups.json`. The landing menu comes from them, and the
published page never shows the two lines. A missing or invalid line stops `kg check` with exit 1 and stops the
docs generator, so add both lines when you write a new ADR.

For example, `WARNING SERVICE_DEPENDENCY_UNKNOWN example-service declares invalid service dependency
missing-service` means the registry contains a dependency name with no matching service entry. The warning
leaves the unresolved declaration visible; it does not create a fake service or a relationship. Similarly,
`ADR_STATUS_INDEX_MISMATCH` reports a header/index difference without choosing which historical claim is true.

The final pre-commit script invokes `node scripts/kg-build.js check` once after rejecting an unclean tree and
before its mandatory `npm test`. Backend CI invokes the same command after `npm ci`. In GitHub Actions it also
emits escaped warning annotations, plus one `::error` annotation for each blocking ADR header finding. Other semantic warnings still exit 0; neither path uses `continue-on-error` or a
shell error-suppression fallback. The Sprint 133 event-route test remains the separate **blocking**
registry-event comparison, using the same scanner as graph extraction.

Limitations matter: source is parsed, never executed; dynamic event names can remain unresolved; missing or
stale generated public JSON warns; a bare endpoint method stays unknown; and missing families are incomplete,
not clean. Inferred links, live demo verification and blanket blocking drift checks remain out of scope
([ADR-109](../adr/ADR-109-knowledge-graph-impact-and-page-freshness.md) decision 9).

## Scoping with `--testPathPatterns`: use `(unit|regression)/`, not a positional argument

Jest's positional filename argument does a **substring** match against the full path, not a
directory match. `npx jest unit` does not mean "run the `unit/` directory" — it means "run any
test file whose path contains the substring `unit`." That substring shows up in places you don't
expect: **`comm-unit-y`** (as in `community`) contains `unit`. A positional `unit` filter can pull
in `community`-named test files that have nothing to do with the unit tier, or silently miss files
depending on naming.

The correct, unambiguous form is an explicit regex anchored to the tier directory:

```bash
npx jest --testPathPatterns='(unit|regression)/'
```

This is why `@karmyq/tests`' scripts use `--testPathPatterns=unit/`, `--testPathPatterns=regression/`,
etc. instead of a bare positional argument — see ADR-029.

> **The flag was renamed in jest 30** (Sprint 122 PR 4): it used to be `--testPathPattern`,
> singular. The old spelling is **not** silently ignored — jest 30 exits 1 with
> *"Option `testPathPattern` was replaced by `--testPathPatterns`"* — so a stale command fails
> loudly rather than quietly running the wrong set. `tests/regression/sprint-122-jest-toolchain-gate.test.ts`
> checks every flag in every jest script against the installed jest's own option table, so the
> next rename is caught the same way without anyone maintaining a list.

## Turbo caches test results — how to force a real run

Turbo caches `#test` task output keyed on the task's `inputs`. As of ADR-088, `turbo.json`
declares `inputs: ["$TURBO_DEFAULT$"]` for the `test` task, so the cache key includes the
package's own test files, jest config, and setup files — a test edit invalidates the cache.

**`@karmyq/tests#test` is uncached, deliberately.** The five gates in `tests/regression/` and
`tests/unit/` that audit *other* workspaces (Turbo cache-key shape, tier-coverage parity, lint
config loadability, Expo SDK alignment, the promoter's directory walk) live in the `tests`
workspace but read files outside it. `$TURBO_DEFAULT$` scopes a task's cache key to its own
package directory, so `@karmyq/tests#test`'s inputs never include the services/apps it's
checking — a change to, say, `services/reputation-service/package.json` doesn't invalidate the
`tests` workspace's cache, and a warm cache would replay a stale pass instead of re-running the
gate. `turbo.json` gives `@karmyq/tests#test` a package-specific override (`"cache": false`), so
it always runs live. **`karmyq-landing#test` is uncached for the same reason** (Sprint 149). Its
docs gates read `docs/adr/`, `docs/guides/`, service `CONTEXT.md` files and
`scripts/generate-docs.ts`. A cached run replayed a pass after an ADR edit had broken the
format gate. `karmyq-landing#build` stays cached but hashes the same root sources through `$TURBO_ROOT$`
inputs. `tests/regression/sprint-122-turbo-test-inputs.test.ts` checks both against Turbo's own dry
run. **A local `npm test` only guarantees a task ran for real if either it isn't cross-workspace,
or it is one of these uncached tasks.** Don't assume a green cached run elsewhere re-validated
anything outside its own package directory.

Two ways to bypass the cache when you need a guaranteed real run on a workspace that IS cached:

```bash
# Force every workspace's test task to actually run
npx turbo run test --force

# Or just run the workspace directly, bypassing Turbo entirely
cd services/auth-service && npm test
```

Prefer running the workspace directly when you're debugging a specific failure — it also avoids
Turbo's cross-workspace cache masking a stale pass for a test that reads across workspace
boundaries (see the flake note below).

## Backend mocks are reset before every test

Root `jest.config.js` sets `clearMocks`, `resetMocks` and `restoreMocks`. The service configs that
extend it (cleanup, messaging, notification, reputation, request, simulation) inherit all three; auth,
community and social-graph use standalone configs that reset nothing. Where inherited, `resetMocks` strips the implementation from **every** mock before each test, including a
`jest.fn(impl)` created in a `jest.mock` factory or at module scope. So a module-scope
`mockResolvedValue` silently becomes `undefined` from the second test onward. Install behavior in
`beforeEach` or inside the test (`services/messaging-service/tests/regression/messageService.test.ts`
is a small example).

`apps/frontend` does **not** inherit this: its `next/jest` config clears nothing, so call counts
accumulate across tests unless a test resets them.

## How a `tdd/` test graduates

`scripts/promote-tdd-tests.js` runs every test file under each workspace's `tests/tdd/` (and, as
of ADR-088, walks `apps/` as well as `services/` — it previously only walked `services/`) and
individually checks whether it passes:

- **Passes → moved to `tests/regression/`.** From that point on, it's a locked-in contract; a
  future change that breaks it blocks the push.
- **Fails → left in `tests/tdd/`.** No action needed; it stays informational.

Root `package.json` wires the promoter as a `posttest` hook, but `.npmrc` sets `ignore-scripts=true`
(ADR-061), so npm runs no pre- or post-script and `npm test` does **not** promote anything. Run it
directly with `node scripts/promote-tdd-tests.js` — and review what it moves: it promotes **every**
green `tests/tdd/` file in `services/*` and `apps/*`, not just yours, and only `.test.ts` files
(move a green `.test.tsx` by hand).

**Known gap (as of Sprint 122 PR 2):** the promoter's file matcher (`findTestFiles()`) only
recognizes `*.test.ts`. `apps/frontend/tests/tdd/` is mostly `.test.tsx` files (component tests),
so most of that directory is currently invisible to the promoter even though the directory walk
itself now reaches `apps/frontend`. This is a deliberate, logged limitation — extending the filter
would move a large batch of tests into the blocking regression tier in one change, which needs its
own review. See `docs/BUGS.md` and ADR-088's Consequences section.

**Promote deliberately, one exact file at a time (Sprint 140).** Run the suite directly, watch it pass, then
`git mv` that exact file into the workspace's `tests/regression/` (root `tests/` included — the promoter
never walks it). Don't run the promoter as a shortcut: it sweeps every green `.test.ts` under every
`services/*` and `apps/*` workspace, not just yours.
Sprint 140 PR A repaired and promoted **eleven** WIP suites this way: eight frontend suites, request-service
`sprint-125-provider-reach-gate`, and root `sprint-36-commitment-depth` and `preferredProviderNotification`.
Each was repaired to the *current* contract (a later deliberate change, cited in the test, made the old
expectation stale), never to whatever the code happened to output.

**Some WIP suites are still red, on purpose.** They need infrastructure or a rewrite-versus-retire decision,
so they stay in a visible folder instead of being moved somewhere that never runs. Moving a test into a tier CI
does not execute is retirement by another name: today **required CI runs only root `tests/integration/`** plus
the named suites below, and the service `tests/integration/` directories are not part of it.

**Tests that need a database stay out of `tdd/` (Sprint 156).** The pre-push hook runs every workspace's
`tdd/` tier, so a suite there that writes to a database could write to your default database on a push. Two folders hold them. This does not make every other tier safe: other routes that can reach a dev database with `DATABASE_URL` set are open and logged in BUG-147.

- **`tests/destructive/`** holds the Sprint 117 curated-reset suite. Default Jest ignores the folder. Only
  `cd tests && npm run test:destructive` selects it. That script needs the Compose test database up
  (`npm run test:integration:setup`), creates a one-time marker in it, and the suite reads the marker back before
  it writes anything. It refuses to run without that marker, so a generic Jest run cannot reach it. Never point it
  at a real database. CI runs it as the last integration step. Details: [`tests/claude.md`](../../tests/claude.md).
- **`services/<name>/tests/db-wip/`** (community, social-graph and request services) holds 14 WIP suites that
  need a database. Nine write to it, four only read, and one has no database setup yet. Start the Compose test
  database (`cd tests && npm run test:integration:setup`), then run `npm run test:db-wip` in that workspace. Like
  the reset script, it creates a one-time marker in that database. To narrow the run, pass a test path pattern or
  `-t <name>` after `--`. The script accepts only Jest's filtering and reporting options. It refuses any other,
  because some Jest options would switch off the marker check. The suites refuse to start unless they read the
  marker back, so a `DATABASE_URL` in your shell is never used. No routine script, pre-push run, watch or coverage run
  lists them. They never block and are never auto-promoted.

On a Windows box without PostgreSQL `npm run test:tdd` can still exit nonzero; read *which* suites fail rather than
the exit code.

## Checks you can run on the root tests project

```bash
npm run type-check --workspace=tests                                   # root tests project; CI lint job runs this too
(cd tests/e2e && node ../../node_modules/typescript/bin/tsc --noEmit -p tsconfig.json)   # local only
(cd tests/load && ./node_modules/.bin/tsc --noEmit -p tsconfig.json)                      # local only
```

The root project excludes `e2e/` and `load/`, which have their own `tsconfig.json`. CI does not type-check those two
yet. It would need an audited install (BUG-144 in `docs/BUGS.md`). Run them yourself when you edit those folders.

## Proof that a named CI suite ran

A required CI step that names its suites also checks that they ran. It declares the paths once, passes the same list to
`npx jest --runTestsByPath ... --json --outputFile <file>` and to the checker:

```bash
node scripts/check-jest-suite-evidence.js --results <jest-json-file> --since <epoch ms> --cwd <dir Jest ran in> -- <path>...
```

`--cwd` is the directory the requested paths are relative to. A relative `--cwd` resolves against the directory you run
the checker from, and the default is that directory too, so run it from the directory Jest ran in or pass `--cwd`.

It exits 0 only if every requested suite ran at least one test. Otherwise it exits 1 and prints one
`check-jest-suite-evidence: FAIL` line per problem. The problems are a missing, empty or stale results file, a suite with no
result or zero tests, and a suite nobody requested. Jest's own exit status still decides test failures. The step exits
with Jest's status if it is nonzero, otherwise the checker's. Two steps use it: the landing production CSS and ADR
display gate in `ci.yml`, and `scripts/run-destructive-reset-test.sh`.

## When `/pre-commit-check` fails

The script is silent on success. On a failed `npm test` it prints `FAIL: npm test exited <status>.` and up to 25 lines
that look like real failures (Jest `FAIL ` suite lines, `●` failure blocks, `✕`, `ERR!`). Then it prints the last 15
lines and a line `Full log: <path>`. Open that file for the complete output. It sits in your temp directory and is
kept after a failure. Nothing deletes it for you. If the log could not be written in full, that line reads
`Full log: unavailable (<reason>)` instead. The script refuses to start when `TMPDIR` is not a directory or is
inside the checkout. A link that leads into the checkout counts as inside. Files there would dirty the tree it checks.

## Two known flakes — not bugs, don't debug them

- **Windows Turbo timeout on the shared rate-limiter test.** Under Turbo on Windows,
  `packages/shared`'s rate-limiter `errorContract` test occasionally times out. If you hit it,
  confirm by running the package directly (`cd packages/shared && npm test`) before concluding
  anything is actually broken — it's Turbo-and-Windows specific, not a real regression.
- **`feed-dibs` privacy timestamp flake.** A digit regex in the feed-dibs privacy test false-fires
  on millisecond timestamps roughly 2 times in 1000 runs. A lone red run on this specific test in
  CI is expected noise — rerun the job rather than investigating it as a regression.

## Declare what you import — the workspace declarations gate

`tests/regression/sprint-131-workspace-declarations.test.ts` (blocking) reads every tracked source file in every
workspace and fails when a file imports a package its own `package.json` doesn't declare. Root hoisting makes an
undeclared import work locally until a root bump de-hoists or changes it.

- **Shipping code** (anything not in `tests/`, `e2e/`, `__tests__/`, `__mocks__/`, a `*.test.*`/`*.spec.*` file, or a
  jest/eslint/playwright/next/postcss/tailwind/babel/metro/ecosystem config) must use **`dependencies`**. Images install
  with `--omit=dev`.
- **`peerDependencies` counts as shipping-scope only for a library under `packages/`.** `.npmrc` sets
  `legacy-peer-deps=true`, so npm installs no peer — the consumer provides it. That is a real contract for a package
  others depend on (`@karmyq/shared`'s `express` and `pg`), but a service or app is a leaf that ships its own image and
  has nothing downstream to provide anything, so a peer there would satisfy the gate while the import still resolved
  through root hoisting — which is BUG-046 itself. The gate rejects it.
- **Tests and tooling** may use `devDependencies`.
- Use root's exact range when root declares the package. The gate fails when a declared range isn't satisfied by the
  version `package-lock.json` resolves for that workspace, **and separately** when root's *hoisted* version no longer
  satisfies a range the workspace declares. The second check is what makes a root major bump fail: npm answers a
  stranded range by nesting a satisfying older copy under the workspace, so satisfaction alone stays green while the
  workspace silently drops off root's copy. Bumping a root major therefore means bumping every workspace that
  declares that package, in the same PR.
- A workspace that genuinely intends to lag root goes on the gate's `DIVERGENCE_ALLOWLIST` with a reason (today:
  none — the zod 3 holdback ended in Sprint 131 D6). A
  stale-entry test **rejects entries that have stopped being divergences**, so an exception cannot outlive the thing it
  excuses — but adding a new, still-valid one is allowed. The same holds for the gate's `ALLOWLIST` of knowingly
  undeclared imports.
- After editing a manifest, splice the same field into that workspace's `package-lock.json` node and prove it with
  `npx -y npm@11.19.0 ci` (see CLAUDE.md "Workspace dependencies"). The gate checks that the two mirror each other.
- The range check covers **every** existing declaration in every workspace, not just the ones your diff adds. If it goes
  red on a change that doesn't touch that manifest, your change moved a resolved version in `package-lock.json` and
  stranded someone else's range. Fix that range in the same PR; the gate is not reporting a regression in your own code.
- Path aliases come from `tsconfig.json` `paths`. Only a file that is really never built belongs on the gate's allowlist.

## Don't trust a suspiciously-green run after deletes or renames

Turbo's cache can miss cross-workspace test inputs — a test in `tests/regression/` that reads
files from `apps/landing` can cache a stale pass while a fresh CI run (which starts cold) fails.
If you've just deleted or renamed files, re-run the relevant test directly rather than trusting a
green Turbo-cached result:

```bash
cd tests && npx jest regression/<file> --force
```
