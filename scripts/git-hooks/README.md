# Git Hooks

This directory contains the source git hooks for the karmyq project.

## Installation

Hooks are **not** installed automatically: `.npmrc` sets `ignore-scripts=true` (ADR-061), so no npm lifecycle
script runs on `npm install` / `npm ci`. Install them once after cloning, and again after editing a hook here:
```bash
npm run hooks:install
```
The installer writes to the directory git actually reads: `git config --get core.hooksPath` when that is set
(for example `.husky` on a machine where husky once ran), otherwise `.git/hooks`.

## Available Hooks

### pre-commit
**Purpose**: Ensures service changes are properly analyzed and documented

**What it does**:
1. Detects changes to services/ directory
2. Runs service dependency analysis
3. Generates/updates:
   - `services/dependency-graph.md`
   - `services/impact-analysis.md`
   - `services/version-drift.md`
4. Runs feedback loop checks for required documentation updates

**Excludes**: Auto-generated governance files from triggering their own regeneration

**Skip**: `git commit --no-verify`

### pre-push
**Purpose**: Runs tests before pushing to ensure code quality

**Planning documents only**: when everything pushed is a spec, plan, design note, handoff, skill, `AGENTS.md`,
`docs/BUGS.md` or `docs/IDEAS.md`, the hook runs the knowledge graph check and the regression suites that read those
files, then stops: no service build, test or TDD report. `scripts/prepush-planning.js` decides from the refs git names,
and holds both lists. A push to master, a tag, a deleted branch, a removed document, any other file (ADRs, guides and
concepts, which karmyq.org is built from, and the screenshot manifests under `docs/design/*/captures/`) or any doubt runs
all the steps below. CI runs the full suite on every pull request.

**What it does otherwise**:
1. Checks if PostgreSQL database is available
2. If DB available: Runs integration tests
3. If DB not available: Skips integration tests with warning
4. Always runs unit + regression tests through `scripts/prepush-test-runner.js` (blocking): Turbo
   and Jest parallelism are capped, and a task whose only failures are Jest timeouts is retried
   once, serially. Any other failure blocks. See `scripts/claude.md`.
5. Runs `npm run test:tdd` (the WIP tier, `turbo run test:tdd --continue=always`) for reporting only. Its output
   goes to a unique log under `${TMPDIR:-/tmp}` (`karmyq-prepush-tdd.XXXXXX`), which is kept; the hook prints the
   last 20 lines, the log's path and npm's real exit status. "TDD tests passed" appears only when that status is 0.
   A failed, missing or unbuildable WIP tier is a warning and never blocks a push whose required checks passed
   (Sprint 139, BUG-076: the old `| tail -20` reported tail's status, so every WIP run "passed").

**Environment Variables**:
- `SKIP_PREPUSH=1`: Skip all pre-push checks
- `DATABASE_URL` or `POSTGRES_HOST`: Used to detect database availability
- `TURBO_CONCURRENCY`: Turbo tasks at once (default 4, from `turbo.json`; applies to every `npm test`)
- `KARMYQ_JEST_MAX_WORKERS`: Jest workers per workspace (default 2; applies to every `npm test`)

**Skip Options**:
- `git push --no-verify` - Skip hook entirely
- `SKIP_PREPUSH=1 git push` - Skip via environment variable

## Hook Management

### Source of Truth
- Hooks in this directory (`scripts/git-hooks/`) are the source of truth
- Changes here are copied/symlinked into the active hooks directory (`core.hooksPath`, else `.git/hooks/`) by
  `npm run hooks:install`

### Platform Differences
- **Unix/Linux/Mac**: Hooks are symlinked from the active hooks directory to `scripts/git-hooks/`
- **Windows/Git Bash**: Hooks are copied (symlinks may not work reliably)

### Updating Hooks
After modifying hooks in this directory:
1. Run `npm run hooks:install` to update active hooks
2. Commit changes to `scripts/git-hooks/`
3. Other developers must run `npm run hooks:install` themselves; `npm install` does not (see Installation)

## Troubleshooting

### Hooks not running
```bash
# Reinstall hooks
npm run hooks:install

# Verify hooks are installed where git reads them
HOOKS_DIR=$(git config --get core.hooksPath); [ -z "$HOOKS_DIR" ] && HOOKS_DIR=.git/hooks
ls -la "$HOOKS_DIR"
```

### Pre-push tests failing
```bash
# Check if database is running
docker ps | grep postgres

# Skip tests for this push
git push --no-verify

# Or use environment variable
SKIP_PREPUSH=1 git push
```

### Modifying hook behavior
Edit the hook file in `scripts/git-hooks/`, then run:
```bash
npm run hooks:install
```

## Best Practices

1. **Don't bypass hooks routinely** - They're there for a reason
2. **Update hook logic here** - Not directly in the installed copies
3. **Test hook changes** - Make a test commit/push after modifying
4. **Document changes** - Update this README when adding/modifying hooks
