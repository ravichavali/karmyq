# Contributing to Karmyq

Karmyq uses an **enforced multi-agent PR process**. AI agents (Claude, Codex) and the
maintainer work on branches in this repo; external contributors fork. Either way, the PR is
the contract and nothing merges to `master` without review + green checks.

**Canonical process:** [`claude.md`](claude.md). [`AGENTS.md`](AGENTS.md) is a thin entry point
for agents that auto-load it.

## Quick start

```bash
git clone https://github.com/ravichavali/karmyq.git
cd karmyq
npm ci
npm run hooks:install   # wire up git hooks (not auto-installed; see CLAUDE.md)
```

External contributors: fork first, then clone your fork.

## Workflow

1. Branch off a freshly fetched `origin/master` — never a stale local `master`, whose unpushed
   commits would leak in through the squash-merge. Naming:
   - Humans: `feature/`, `fix/`, `docs/`, `refactor/`, `chore/`
   - Agents: `agent/<agent-name>/<slug>` (e.g. `agent/codex/dashboard-retry`)
2. Make scoped changes. One agent per branch; no direct commits to `master`.
3. Follow the **Pre-Merge Checklist** in [`CLAUDE.md`](CLAUDE.md): tests, docs feedback loop,
   `/simplify`, `/code-review`, `/security-review`.
4. Open a PR. The PR body MUST follow
   [`.github/pull_request_template.md`](.github/pull_request_template.md) — agents using
   `gh pr create`/API must copy it into `--body` (GitHub only auto-injects it in the web UI).
   The `pr-contract` check fails the PR if required sections are missing.
5. A reviewer (maintainer/Claude) verifies the contract. The merge needs the maintainer's
   approval; contributor agents never self-merge.

### One editor at a time

The repo is developed from up to two checkouts on different machines (`.claude/handoff/README.md` →
*Parallel development rules* has the rules that apply when both are active, including how contended
resources are allocated). Whichever is running, a branch has **one active editor** at a time, in
one of two roles — never both at once:

- The **author** writes and pushes their own branch.
- The **reviewer** is a non-author who reads the diff. Reviewers do not co-edit or push the
  author's branch — a review that edits the work is no longer an independent check.

Leave a clean tree when you hand the role over. Before activating a second machine, work through
the checklist in [`.claude/handoff/README.md`](.claude/handoff/README.md).

### Three kinds of knowledge, and only one reaches everyone

| | Lives in | Travels with a clone? |
|---|---|---|
| **Handoff** — state of the work in flight (branch, next task, blockers) | `.claude/handoff/`, in the repo, **branch-local** | Yes, but only on that branch |
| **Gotchas** — durable repo-scoped operational facts | [`docs/gotchas/`](docs/gotchas/), in the repo | Yes, to everyone |
| **Agent memory** — one agent's private notes | `~/.claude/projects/<project>/memory/`, **outside the repo** | **No** |

A fact everyone who clones needs is a **gotcha**, not a memory and not a handoff line —
[`docs/concepts/how-karmyq-learns.md`](docs/concepts/how-karmyq-learns.md) explains why, including
why a branch-local file can record work but never reserve it.

## Tests

`master` requires unit + regression green. See the Testing section in [`CLAUDE.md`](CLAUDE.md).

```bash
npm test            # unit + regression (must pass)
npm run test:tdd    # WIP tests (informational)
npm run type-check --workspace=tests   # root tests project; CI runs it
```

Tests that need a database do not live in `tdd/`. The curated-reset suite runs only through
`cd tests && npm run test:destructive` (disposable Compose database; CI runs it too), and the DB-dependent WIP suites run with
`npm run test:db-wip` inside their service, against the same disposable Compose database, which both scripts mark before the suites will start. See [the testing guide](docs/guides/testing-guide.md). If
`/pre-commit-check` fails, it prints the likely failures and a `Full log:` path with the complete output.

`npm test` runs at most 4 workspaces at once with 2 Jest workers each, sized so a small machine
does not time tests out under load. On a bigger machine, raise both:
`TURBO_CONCURRENCY=8 KARMYQ_JEST_MAX_WORKERS=4 npm test`.

## Recording what you learn

Durable, repo-scoped operational facts live in [`docs/gotchas/`](docs/gotchas/) — the things that
are neither a decision (those are ADRs), a defect (a bug), nor a proposal (an idea). The reasoning
is in [How Karmyq Learns](https://karmyq.org/docs/concepts/how-karmyq-learns/).

Each entry is **a pair of files that must both exist** — an orphan of either kind is rejected:

- `docs/gotchas/<slug>.json` — the metadata sidecar
- `docs/gotchas/<slug>.md` — the prose, including the evidence that made you believe it

The sidecar carries `title`, `owner`, `created`, and `scope`, plus **exactly one** of `verify` or
`expires`:

```json
{
  "title": "Node 24 is gate-locked across images, engines and CI — they move as one",
  "owner": "your-github-handle",
  "created": "2026-09-04",
  "scope": ["package.json", ".github/workflows/ci.yml"],
  "verify": {
    "json_equals": { "path": "package.json", "key": "engines.node", "value": ">=24.0.0" }
  }
}
```

**`scope`** lists the paths the fact applies to. They must be **git-tracked** — a path that exists
only on your machine (`.husky/`, `node_modules/`, build output) fails on every fresh clone. A
trailing `/` means "directory prefix"; anything else must match exactly. Scope is also what
discovery matches against, so it works for files that do not exist yet.

**`verify`** is a declarative check — prefer it whenever the fact is machine-checkable. Four types:

| Type | Argument | Passes when |
|---|---|---|
| `path_exists` | a path string | the path exists |
| `file_matches` | `{ path, pattern }` | the file matches the regex |
| `file_not_matches` | `{ path, pattern }` | the file does **not** match |
| `json_equals` | `{ path, key, value }` | the dotted key holds that value |

There is deliberately no way to run a shell command. This repository accepts pull requests from
forks, and an executable check would be arbitrary code execution.

**`expires`** is for facts a machine cannot check — an ISO date by which a human re-confirms it.
To renew, add to `renewed` with **evidence**, not just a new date:

```json
"renewed": [{ "date": "2027-01-15", "evidence": "re-probed the endpoint 2027-01-15: still 503" }]
```

Reviews are capped at 400 days from the most recent review. Whether a long-lived expiring entry
should be *promoted* to a mechanically enforced check is a reviewer's judgment — the validator
does not decide it for you.

Before committing:

```bash
node scripts/gotcha-check.js                 # validate every entry
node scripts/gotcha-check.js --for <paths>   # which gotchas apply to these paths?
```

**Never put credentials in an entry.** This is a public repository and deletion does not remove
content from git history. A pre-commit hook screens staged entries, but do not rely on it.

## Reporting bugs / suggesting features

Use the GitHub issue templates in [`.github/ISSUE_TEMPLATE/`](.github/ISSUE_TEMPLATE/).

## License

By contributing, you agree your contributions are licensed under the AGPL-3.0-or-later License.
