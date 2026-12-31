# Scripts Directory

Flat directory of operational scripts, plus four subdirectories. **Most are reached through an npm
script — prefer those**, since they carry the right arguments and working directory.

## Entry points wired into `package.json`

| npm script | Runs | Purpose |
|---|---|---|
| `npm test` → `posttest` | `promote-tdd-tests.js` | Moves passing `tests/tdd/*` into `regression/` — **`services/*` and `apps/*` only**, not root `tests/`. ⚠️ Wired as `posttest`, but `ignore-scripts=true` stopped it running on npm 10.8.2 (see `git-hooks/` below); run it by hand |
| `npm run feedback:check` | `feedback-loop.js` | Advisory docs to-do list for the staged diff |
| `npm run kg -- build` / `npm run kg -- check` | `kg-build.js` | Builds the ignored repository graph, or checks it without writing. See below for parser ownership and exits |
| `npm run docs:readability` | `readability-check.js` | Warn-only writing check (sentences over 25 words, unexplained acronyms) for `docs/adr/*` plain sections, `docs/concepts/*` and `docs/guides/*`; takes files or directories (a directory is expanded), prints how many files it checked and says "nothing checked" rather than "no findings" when no path matched; always exits 0; `feedback-loop.js` shows its findings. Sibling `adr-trim-audit.js --before <sha> <file>` lists decision identifiers a trimmed ADR lost (always exits 0) |
| `npm run analyze:services` | `analyze-services.js` | Regenerates the dependency graph + impact analysis |
| `npm run context:generate` | `generate-service-context.js` | Generates a service's `CONTEXT.md` |
| `npm run health:check` | `health-check.sh` | Health of every production service in the registry |
| `npm run dashboard` | `dashboard.js` | Interactive service dashboard |
| `npm run hooks:install` | `install-hooks.sh` | Installs `git-hooks/` into the **active** hooks dir (once after clone) |
| Demo health workflow | `check-demo-health.js` | Asserts a demo session can be issued **and** that the story rows are >14 days from cleanup's hard delete. Models the real two-stage deletion predicate (mark sets `updated_at`; delete keys off it) rather than `expires_at + 7 days`, and reports a `basis` so an operator can tell a running clock from an estimate. Read-only; `tests/regression/sprint-129-demo-health-gate.test.ts` proves it can fail |
| Expo SDK drift workflow | `expo-divergences.js` | Applies the SDK-major-scoped divergence registry to the complete output of Expo's live compatibility check; malformed, stale, or unregistered drift fails closed (ADR-094) |

`.npmrc` sets `ignore-scripts=true` ([ADR-061](../docs/adr/ADR-061-supply-chain-and-secrets-hardening.md)),
so `hooks:install` does **not** run automatically on `npm install` — run it by hand after cloning.

⚠️ **`health-check.sh` requires `jq`, which is not installed on the Windows dev box** — it exits 1
immediately. Run it on the server, or probe an `/api/...` route with `node -e` locally.

## Deploy & database

| Script | Purpose |
|---|---|
| `deploy.sh` | Unified deployment — what CI runs on the demo server |
| `smoke-test.sh` | Post-deploy: hits each service's `/health`, reports pass/fail |
| `apply-migrations.sh` | Applies pending migrations |
| `regenerate-init-sql.sh` | Rebuilds the generated `init.sql` from the migration chain |
| `ci-apply-full-schema.sh` | Teaches CI the full migrated schema; `--drift-check` proves convergence |
| `truncate-database.{sh,bat,sql}` | Wipes data — **destructive** |
| `cleanup-demo-data.ts`, `seed-test-data.sh`, `seed-ui-schemas.ts` | Demo/test data management |
| `audit-*.sql`, `repair-*.sql`, `backfill-*.sql` | One-off data audits and repairs |

**Dry-run every data repair before it touches real rows**, and remember demo-server data ops use
the DB user `karmyq_prod`.

## Docs, deps & maintenance

`audit-exemptions.js` validates audit evidence before matching the ADR-059 registry (Sprint 128,
BUG-038). Empty/malformed reports, npm error objects, invalid severity graphs, unsupported exit
statuses, signals and timeouts fail with an unavailable-evidence error. A severity graph is invalid
when an advisory outranks its own package or a `via` names a missing entry; a dependent ranked below
the package it names is valid npm 10 output (Sprint 134 PR X). The subprocess captures
stderr and has a 120-second timeout; upstream error bodies are not echoed. Only valid npm success
or finding output is evaluated. A critical finding cannot be exempted. Retry unavailable evidence;
remove an unmatched exemption only after a valid report establishes that it no longer matches.
`tests/regression/sprint-128-audit-response-contract.test.ts` covers the boundary and actual CLI.

`kg-build.js` is the root knowledge-graph launcher. It registers root-declared `tsx/cjs/api`, calls the
main-guarded `tests/knowledge-graph/cli.js`, and releases the loader after synchronous completion. The tests
workspace owns the implementation and its declared TypeScript/YAML parsers; no undeclared root parser import is
allowed. `build` writes only ignored `docs/generated/knowledge-graph/graph.json`; `check` writes nothing. Both
print family counts and completeness. Semantic drift exits 0, except two blocking ADR header findings (`ADR_STATUS_HEADER_MISSING`, `ADR_STATUS_UNKNOWN`) that exit 1 on `check` only and print `Knowledge graph check failed: <CODE> <path>:<line>` to stderr (Sprint 154), operational input/inventory/path failures exit 1,
and unsupported arguments exit 2; an input read only by the symbol scan is skipped with a coverage note instead
(ADR-110 decision 3); service event sources are graph sources and stay required. GitHub Actions output uses
escaped warning annotations, plus `::error` for the blocking header findings. The tool reads indexed
source statically: no service/demo imports, gotcha execution, database, Docker, Redis or network. Backend CI and
final pre-commit call `node scripts/kg-build.js check` without error suppression. See ADR-108.

Sprint 151 (ADR-109) adds `impact` and `adrs` to the same launcher, and `--as-of YYYY-MM-DD` to `build`/`check`
for overdue page reviews, which never enter `graph.json`. An operational exit 1 prints only
`Knowledge graph failed: <CODE> <path>:<line> (<type>)`, the type from the allow-list in
`tests/knowledge-graph/errors.js`; a header finding prints the summary and warnings, then one
`Knowledge graph check failed:` line each. Dependency-free helpers shared by the graph, the generator and `feedback:check`
live in `scripts/lib/`: `describes.js` (sidecar reader, review arithmetic), `adr-nav.js` (`nav-groups.json` and the
two ADR navigation lines, `stripAdrNavLines`), `doc-links.js`, `doc-routes.js`, `tracked-files.js`,
`json-error-line.js`. `generate-docs.ts` derives the ADR menu from `docs/adr/nav-groups.json` and the lines under
each H1 (`deriveAdrGroups`), and strips those lines first (`buildAdrPage`); a new ADR needs both lines.
`feedback-loop.js` (`npm run feedback:check`) sees only the staged diff: it warns when a staged change touches a
source a `describes:` sidecar names, and prints overdue reviews on every run. Branch-wide stale pages come from
`process-reviewer`'s one `kg impact --stdin -z` run.

Sprint 152 (ADR-110) adds ADR link files (`docs/adr/*.realizes.json`) and the demo link file
(`docs/demo/curated-stories.demonstrates.json`), read by two more dependency-free helpers in `scripts/lib/`:
`realizes.js` (link-file reader, path matching, review arithmetic) and `demonstrates.js`. The launcher gains
`demos [--json]` and `check --verbose` (the symbol scan's cost). `kg check` also prints ADR status leads from the
first-parent `git log`, and `build`/`check` print overdue link-file reviews; neither enters `graph.json`.
`feedback-loop.js` reads link files with the same helper: a staged change to a declared path or a symbol's file prints
"ADR-NNN describes this code; check it still holds", and link files past `review_by` are listed on every run. Its
fixture tests copy `helpers/feedback-cli.ts` `FEEDBACK_MODULES`; add any new module it requires there.

`sprint-facts.js` (Sprint 161 framework pilot; no npm script, run it directly) prints the facts an agent
needs for sprint orientation and handoff reconciliation, and leaves the reading to the agent:
`node scripts/sprint-facts.js [--json] [--offline] [--repo <owner>/<name>] [--handoff <path>]`.
It reports the local checkout (branch, HEAD, upstream, last fetch, the local `origin/<default>` tip and
newest subjects, versions, clean or dirty worktree, shallow or partial clone), the handoff's SHAs, branches
and PR, issue and `#N` references, and GitHub REST facts (default tip, open PRs, each named PR and branch).
It then compares each handoff statement, the status words near a PR or branch reference in one sentence
(`PENDING_WORDS`, `MERGED_WORDS`, `CLOSED_WORDS` and `WINDOW` in the script; pending, merged or closed), with
the evidence. **mismatch:** the observed state contradicts it, such as pending while GitHub REST shows it
merged, or merged while REST shows it closed unmerged. REST decides when it answers (a branch by its newest
PR in the same repository); otherwise a `(#N)` squash subject on `origin/<default>` proves a merge, but only
when origin is known to be the repository being checked (an unreadable or non-GitHub origin gives none). **conflicting_evidence:** REST and such a subject disagree.
**unknown:** the evidence is missing, malformed or unreadable (no gh, signed out, offline, timed out, a REST
answer without the fields a decision needs, a git read that failed, no remote-tracking ref, no PR for a
branch), never reported as consistent; git history can prove a merge, never that a PR is open. A REST pull
counts only with state open and no merge time, or state closed and a valid merge timestamp (a real calendar
date and time, so 2026-02-30 is malformed) or none. A link
to another repository's PR (another owner, repository or host, a port included) is listed, not compared, and so is a
`PR #N` label whose link the tool cannot read (`link_not_identified`). **Read-only:** git read commands only, each run with
`GIT_GUARD_ARGS` and `GIT_GUARD_ENV`: no index refresh, fsmonitor off, inherited `GIT_TRACE*` dropped and Trace2 off (`GIT_TRACE2*=0`, which
also overrides a trace target in global config), and
every transport refused (`GIT_ALLOW_PROTOCOL` set to the empty list, git's override of every protocol
policy including one the caller exported, plus `protocol.*.allow=never` and `GIT_NO_LAZY_FETCH=1`), so a
partial clone reports a missing object as unknown; no fetch; `gh api -X GET` (REST, no GraphQL) with
validated or encoded endpoint parts. **Output:** only reason codes and fixed error lines, never stderr,
error bodies, the origin remote URL or a handoff path outside the checkout, and no error line echoes an argument
value; a report names the validated `--repo` owner/name as its target and a `--handoff` path inside the checkout
relative to its top; every string
of the finished facts passes through one gate (`sanitize()` → `redact()`), which drops any URL carrying
credentials and masks common token shapes. URLs without credentials in handoff text (PR links) stay. Every fact carries the `observedAt` of the
read that produced it (facts from one command share it); the report is not an atomic snapshot and says
when HEAD moved during the run. `--offline`, or a gh failure, still prints every local fact, and the first
transport failure stops further gh calls. Lookup limits are the `MAX_*` constants. **Exit:** 0 report
printed (a mismatch is a fact, not a failure), 1 not inside a Git work tree, 2 bad usage.
`tests/regression/sprint-161-sprint-facts.test.ts` builds disposable repositories (one a partial clone) and
proves the mismatch, unknown, identity, redaction and read-only cases.

`generate-docs.ts` (build-time landing-docs generator — the landing `build` runs it, so `npm test` can leave
`apps/landing/src/data/docs/` dirty whenever Turbo re-runs `karmyq-landing#build`; revert timestamp/HEAD-sha
churn before committing. `KARMYQ_DOCS_OUT_DIR` redirects its output; only the landing `docs-generation` test
sets it, to a scratch directory. Generation deletes its output directory first, so `resolveOutDir` refuses any
override that is not an existing directory strictly inside the OS temp directory and clear of the checkout) ·
`readability-check.js` (warn-only: sentences over 25 words and unexplained acronyms in ADR plain sections, concepts and guides; always exits 0) · `adr-trim-audit.js`
(`--before <sha> <file>`; advisory: lists decision identifiers a trimmed ADR lost, ADR-107 decision 4) ·
`lib/deploy-rollback-point.sh` (sourced by `deploy.sh`, BUG-114: `read_rollback_point` takes the commit CI
recorded in `~/.karmyq-deploy-rollback-point` before its reset (the host's HEAD then: the last commit checked out, which may be a deploy that failed), or else the current HEAD, and exports it as
`DEPLOY_ROLLBACK_POINT`, which `deploy.sh` logs as `Rollback point: <sha>`; **no automatic rollback runs**, to
restore, revert the merge on master through a PR. ⚠️ Manual edge: a manual `deploy.sh` run that crosses this
change has the old script re-exec the new one without the exported value, so the new one reports HEAD as the
rollback point and finds no state file) · `update-service-tdd-docs.js` · `add-tdd-scripts.js` ·
`check-jest-suite-evidence.js` (Sprint 156: `--results <jest-json> --since <epoch ms> [--cwd <dir Jest ran in>] -- <path>...`; exit 0 when every requested suite ran at least one test, exit 1 with `check-jest-suite-evidence: FAIL ...` lines, exit 2 for bad usage; judges execution only, Jest's exit status still decides failures; a Windows drive letter is compared when both paths name one, so `C:` and `D:` are different files, a root-relative `\repo\...` is on the cwd's drive, and a UNC `\\server\share\...` path never equals a drive path; as on Windows, a path is UNC only when it names a server and a share, `..` never removes either, and a relative path joined onto a root stays on it — `path.win32.resolve` is the regression's oracle) · `run-destructive-reset-test.sh` (Sprint 156: `npm run test:destructive`; provisions a marker in the Compose `postgres-test` database, runs `tests/jest.destructive.config.js`, then the evidence checker) · `run-db-wip-tests.sh` (Sprint 156: `npm run test:db-wip` in community-, request- and social-graph-service; provisions the same marker and runs that service's `jest.db-wip.config.js`, whose first setup file is the reset guard `tests/destructive/setup.ts`; it unsets `DATABASE_URL`/`DB_*` and passes Jest only an allowlist of filtering and reporting arguments, refusing any other with exit 2 before provisioning, because Jest options such as `--setupFiles`, `-c` or `--projects` would replace the guard. `run-destructive-reset-test.sh` passes no caller arguments at all) · `lib/disposable-db-marker.sh` (sourced by both runners: `provision_disposable_db_marker` writes a fresh nonce through the Compose service and prints it; `DISPOSABLE_DB_URL` is the Compose URL. Sprint 161: `provision_capture_db_marker` writes the same marker into the full-stack Compose `postgres` for the `e2e-tests.yml` capture job only, refusing unless `KARMYQ_CAPTURE=1`, `GITHUB_ACTIONS=true` and `RUNNER_ENVIRONMENT=github-hosted`; `CAPTURE_DB_URL` is that job's URL) · `check-storage.sh` · `clean-docker-logs.sh` · `setup-log-rotation.sh` · `start-dev-services.sh` ·
`test-all.{sh,bat}` / `test-local.{sh,bat}`.

**Deleted in Sprint 131 PR B2: `update-service-deps.js`.** It stripped a hardcoded `HOISTED_DEPS`
list (`express`, `pg`, `redis`, `bull`, `winston`, `zod`, `dotenv`, `express-rate-limit`, `bcryptjs`,
`jsonwebtoken`, `ioredis`, `cors`) out of every `services/*/package.json` "since they're now in the
root package.json" — which is precisely the "declare what you import" violation that became BUG-046.
Nothing invoked it (no npm script, no CI step); re-running it would have reverted this PR's
declarations. `tests/regression/sprint-131-workspace-declarations.test.ts` now blocks that state, so
the script was a landmine with no remaining use.

## Claude Code hooks

`pre-commit-check.sh` — final task/PR verification, invoked by `/pre-commit-check`, not by every
intermediate plan commit. It compares the index to `git merge-base origin/master HEAD`
(NUL-delimited paths), covering earlier branch commits too and failing closed if the base is
unavailable. It requires service CONTEXT updates for `src/` changes and tracked tests for new
TS/TSX source, by matching basename or a quoted module-path import in indexed test content. It refuses
unstaged tracked changes and untracked files, then invokes `node scripts/kg-build.js check` directly once.
Its output is captured: graph warnings exit 0 and print nothing here, but a blocking ADR header finding (Sprint 154) is replayed like an operational failure (ADR-104: silent on success; run
`npm run kg -- check` to read them), while an operational graph failure replays the captured output, preserves
its nonzero status and stops before npm. The script then runs `npm test` with direct exit-status capture. It fails a passing run that left
the tree changed (e.g. regenerated landing docs) or changed the index (a `git write-tree` snapshot
taken before npm), listing the paths and a `git restore --source=<snapshot>` recovery command
(restoring from HEAD would discard work staged before the run). With no graph warnings, success is
silent; on failure it prints `FAIL: npm test exited <status>.`, up to 25 focused diagnostic lines (Jest `FAIL ` suite headers first, then `●` failure
blocks except `● Console` and the Next.js `● (SSG)` legend, `✕`, `ERR!`, `npm error `, Turbo's ` ERROR  run failed`, `Failed:`; a Turbo `pkg:task: ` prefix is ignored for matching), the final 15 lines
and `Full log: <path>` (at most 42 console lines). The full stdout and stderr are saved by `mktemp` under `${TMPDIR:-/tmp}`,
kept after a failure, never created on success, and not pruned (ADR-104 Sprint 156 amendment); the path is printed only for a
log written in full, else `Full log: unavailable (mktemp failed|write failed)`. Its scratch directory (`karmyq-precommit-check.*`)
lives there too, so before anything else the script refuses a `TMPDIR` that is not a directory or whose physical path (links
resolved, `cygpath -m` on Git Bash, case-folded when `core.ignorecase` is true) is inside the checkout. It does not
run `feedback:check`; the installed git pre-commit hook owns that. Regression fixtures in
`tests/regression/pre-commit-check.test.ts` inject each violation in disposable Git repos.

`service-context-hook.js` — the PreToolUse `Edit|Write` reminder reads `tool_input.file_path`
from JSON stdin and emits stdout JSON with `hookSpecificOutput.hookEventName: "PreToolUse"`
and `additionalContext`. The [Claude Code hook reference](https://code.claude.com/docs/en/hooks#pretooluse-decision-control)
(checked 2026-11-11) specifies this model-context field; exit-0 stderr is not a context channel.
The reminder neither grants permission nor blocks the edit; empty or malformed stdin exits 0
with no output. The old inline environment lookup
and stderr reminder are replaced; other hook handlers are unchanged. The configured command
is exercised by `tests/regression/service-context-hook.test.ts`.

`update-memory-state.js` — refreshes the memory state file from live git state; wired to the
**Stop** hook. `dependency-guard-hook.js` — wired to **PreToolUse/PostToolUse** on Bash; blocks
`npm install --workspace`, `npm dedupe`, and lockfile deletion, and warns on lockfile churn over
60 lines. Both are configured in [`.claude/settings.json`](../.claude/settings.json); the guard is
covered by `tests/regression/dependency-guard-hook.test.ts`.

## Subdirectories

- **`lib/`** — shared script internals, not standalone entry points.
  `exemption-registry.js` validates the structural rules common to the audit and Expo registries;
  each caller owns its own identity, field, and expiry policy (ADR-094). The spec supplies
  `entryName` and `dateFields` too — the core names no field of its own, so nothing audit-shaped
  leaks into a future registry.
- **`git-hooks/`** — `pre-commit`, `pre-push` sources. Edit these, not the installed copies.
  ⚠️ **`core.hooksPath` decides where hooks live.** When it is set — husky sets it, and it outlives
  husky's removal — git reads *only* that directory and ignores `.git/hooks` entirely. The
  installer resolves it (Sprint 123; it used to hardcode `.git/hooks`, which made every hook on
  such a machine dead code and every push silent). `scripts/setup/setup-git-hooks.sh` is a **third,
  vestigial** installer that reintroduces husky — don't run it.
  `pre-push` runs unit + regression through `prepush-test-runner.js` (blocking), integration if a
  DB is reachable, and `test:tdd` for reporting only. `SKIP_PREPUSH=1` skips it; `--no-verify`
  for emergencies only. A push of planning documents only takes `prepush-planning.js`'s short path (the checks that read
  them, no builds or service tests); it must prove that from what git says is pushed, or everything runs. A regression
  suite that starts reading a planning document joins its `SUITES`.
  ⚠️ The hook does NOT run the TDD promoter, whatever older docs say (`npm test`'s `posttest`
  never runs under `.npmrc`'s `ignore-scripts=true`; verified with npm 10.8.2).
  **The `test:tdd` step reports the truth since Sprint 139 (BUG-076).** It used to run nothing
  (turbo: "Could not find task `test:tdd`") and still print "✓ TDD tests passed", because
  `| tail -20` tested tail's exit status (BUG-053). Now `turbo.json` defines `test:tdd`
  (`cache: false`, `outputs: []`, `dependsOn: ["build"]`, so a clean checkout builds shared first),
  the root script is `turbo run test:tdd --continue=always` (one red workspace does not hide the
  others' reports; the aggregate is still nonzero), and the hook writes npm's output to a unique,
  retained `mktemp` log under `${TMPDIR:-/tmp}`, keeps npm's exit status, then prints the last 20
  lines, the log path and that status. Success needs status 0; anything else is a warning, never a
  block. Gates: `tests/regression/sprint-139-prepush-tdd-report.test.ts` (real installed hook, real
  push into a temp bare repo) and `sprint-139-tdd-boundaries.test.ts` (real Turbo graph + a
  clean-output temp monorepo). After editing a hook, re-run `npm run hooks:install`: on Windows the
  installed hook is a copy, so git keeps running the old one until you do (on macOS/Linux it is a
  symlink to the source).
  None of this is the answer to a slow or flaky push: tune the caps below instead, and never read
  "open the PR" as permission to skip the hook.
  **Test parallelism is capped for every `npm test`**, the hook, CI and your shell alike.
  Uncapped, every workspace ran at once with cores-1 Jest workers each, and on the 8-core, 7.6 GB
  Windows box ordinary tests hit their Jest timeouts and passed standalone. Two caps:
  `turbo.json` `"concurrency": "4"` (override with `TURBO_CONCURRENCY` or `--concurrency`), and
  **`jest-worker-cap.js`**: 2 Jest workers (override with `KARMYQ_JEST_MAX_WORKERS`), which every
  jest config wraps, directly or through the root config; a config that pins its own
  `maxWorkers` keeps it. On a bigger machine, raise both.
  **`prepush-test-runner.js`** (the hook's gate, not `npm test`'s) runs the same bounded
  `turbo run test` and adds one thing: a test task whose ONLY failures are Jest timeouts (every
  failure block opens with Jest's timeout error) is re-run once, alone, serially, together with
  any task that never ran; its first-run log is kept in `.turbo/prepush/`. A `cache: false` task
  (the root `tests` suite) gets no Turbo log file, so its log is read from Turbo's prefixed
  output, which the runner streams live and keeps. Everything else
  blocks: assertions, suites that failed to run, build failures, missing logs, tasks that never
  ran while nothing failed, and missing or contradictory run summaries. A new jest config (any
  `jest*.config.js`) must wrap its export in `withWorkerCap` or pin `maxWorkers`, and
  `KARMYQ_JEST_MAX_WORKERS` must stay in `turbo.json`'s `globalPassThroughEnv` (strict env mode
  strips it otherwise); `tests/regression/sprint-131-prepush-test-runner.test.ts` enforces both,
  proves the repo's turbo honours the config, and proves the hook rejects a real push.
- **`demo/`** — demo-host wiring for `rotate:demo-stories` (Sprint 129, BUG-039).
  `enable-demo.sh` (`DEMO_ENABLE_CMD`) idempotently sets `DEMO_SESSION_ENABLED=true` and asserts the
  post-condition on **every** occurrence of the key — the env file is known to carry duplicates, and
  last-wins means one stale line would disable the demo while the first looked right.
  `restart-auth.sh` (`DEMO_RESTART_AUTH_CMD`) recreates the auth container so compose re-interpolates
  the republished ids — a plain `docker restart` reuses the old environment and would not.
  `probe-story-rows.js` is the read-only retention probe the demo-health workflow pipes into
  `docker exec -i karmyq-auth-service node`; **SELECT only**, and it emits story *kinds* rather than
  UUIDs because its output is rendered into a public GitHub issue.
  ⚠️ Both shell scripts re-anchor to the repo root from `${BASH_SOURCE[0]}`: `npm --workspace` sets
  cwd to the *workspace* directory, so a relative path would resolve under `services/…` and miss.
- **`setup/`** — server and first-run setup: `init-production-database.sh`, `run-migrations.sh`,
  `setup-registry*.sh`, `setup-logging.sh`, git-hook installers, `restart-services.sh`.
- **`test-utils/`** — `test-validation.js`.
- **`archive/`** — deprecated scripts superseded by `deploy.sh`; see its `README.md`. **Nothing in
  here is live.** Don't copy a pattern out of it without checking the current equivalent first.

## Conventions

Bash with `set -e`; accept configuration through environment variables; log to stdout/stderr. When
a script is wrong, **fix that script** — never fork a workaround copy alongside it.
