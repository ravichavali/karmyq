# ADR-104: Agent Process Economy — Mechanical Checks Are Scripts, Judgment Runs Once per PR, and Context and Model Fit the Task
**Nav group**: infrastructure
**Nav order**: 20

**Date**: 2026-11-11
**Status**: Implemented (part 1 shipped in PR #335, merged and deployed 2026-11-11 as `edc867e9`; parts 2–4 shipped in PR #336, merged 2026-11-12 as `06685ea4` and deployed by master CI/CD run 43262546443, 14/14 jobs including Deploy to Demo)
**Deciders**: Maintainer (scope, repo frontmatter over user scope, and this ADR number, allocated 2026-11-11); Codex (PR #335); Claude (the follow-up PR, #336)
**Related**: [ADR-029](ADR-029-tdd-test-framework.md) (test tiers),
[ADR-088](ADR-088-test-tier-truthfulness.md) (test-tier truthfulness),
[ADR-091](ADR-091-verification-before-assertion.md) (verification before assertion),
[ADR-097](ADR-097-ecosystem-knowledge-registry.md) (repo-scoped operational knowledge)

## In plain words

This record is for contributors, people and coding agents, who make and review changes to Karmyq.

We decided to stop three repeated costs that bought no extra safety, without weakening the four quality steps: testing, simplifying, code review and security review. The automatic checks and installed git hooks, scripts git runs for you, stay as they are.

1. Routine checks are one script. It runs once, before the final commit (a saved change) of a task or pull request (a proposed change). It is silent on success and brief on failure. It also fails when the tested files may differ from what gets saved.
2. One review agent only judges whether tests mean something, documents are accurate and evidence names the version tested. It runs once per pull request, before it opens.
3. The main instructions file keeps only global rules; area-specific text moved to each area's file. The record says every requirement was kept, and that no test checks the moved text or its pointers.
4. The search agent runs on a cheaper model, the engine behind an agent, and the database-change checker on a mid-level one. The review agent keeps the session's model. These settings ship with the project.

Why it matters: the record says coding agents write and review most changes here, so the process mostly costs agent time. Agents reran checks, every session loaded the whole instructions file, and every helper agent used the session's model.

What it means for you: run the check script before your final commit. If it fails on regenerated website pages, undo them and rerun it; never bypass it.

Does it still hold? The record is marked Implemented, and no later record changes it. It says no saving in agent use is measured or claimed.

## For builders

> Trimmed in Sprint 149 for readability. Full earlier text: [ADR-104 at f32086f3](https://github.com/ravichavali/karmyq/blob/f32086f356330aef0b47aa94174efcb13e92f227/docs/adr/ADR-104-agent-process-economy.md)

### Context

Most of this repository's changes are written and reviewed by coding agents, so the cost of the
process is mostly the cost of agent sessions. Three costs were paid repeatedly without buying any
extra assurance:

1. **Mechanical checks were run by agents, again and again.** The pre-commit check ran after
   intermediate plan commits, `process-reviewer` re-did mechanical diff checks inside a model
   context, and full test logs were read back into the conversation to decide pass or fail.
2. **Every session, and every custom subagent, loaded the whole root `CLAUDE.md`.** The built-in
   `Explore` and `Plan` agents skip it. On master `edc867e9` it is 29,978 bytes / 498 lines. Much of that text matters only inside one area: parallel
   development rules, landing-docs authoring, the new-service checklist and event routing.
3. **Every subagent inherited the main session's model**, including broad read-only searches
   whose job is to locate files, not to judge them.

None of the remedies may weaken what the process guarantees: the four SDLC gates (testing,
`/simplify`, `/code-review`, `/security-review`), the installed git hooks and CI stay as they are.

### Decision

#### 1. Mechanical checks are one deterministic script, run once per task or PR (PR #335)

`scripts/pre-commit-check.sh` compares the Git index with `git merge-base origin/master HEAD`, so
it also covers earlier commits on the branch, and it fails closed when that base is missing. It
requires a service `CONTEXT.md` update for `src/` changes and a tracked test for new TS/TSX
source, then runs `npm test`, capturing the exit status directly. On success it prints nothing; on
failure it prints focused diagnostics, the last 15 lines and the path of a saved full log (see the Sprint 156
amendment under Verification).

- `/pre-commit-check` runs before the final commit of a task or PR, not after every intermediate
  plan commit.
- A test result can be reused only for the same HEAD SHA, with exit 0 and a clean tree both when
  the test ran and now.

The follow-up PR (#336) closes three holes where the script's own exit 0 could not be trusted:

- **Untracked files are refused before npm runs.** `npm test` tests the working tree, so a test
  could pass by importing a file that the commit will never contain.
- **A passing run that changed the tree fails, and lists the changed paths.** Regenerated landing
  docs are the known case. Exit 0 means "commit now", so churn must not get through silently.
- **A passing run that staged changes fails, and lists the staged paths.** The script snapshots
  the index with `git write-tree` before npm and compares it afterwards. Staging leaves the
  worktree equal to the index, so the worktree check alone cannot see it, and the CONTEXT and
  test checks had already run on the index from before npm. The Codex review of PR #336 found
  this hole.
- **The printed recovery command restores from that same snapshot, never from HEAD.** Restoring
  from HEAD (`git restore --staged --worktree` with no source) would discard work that was staged
  before the run. The Codex re-review caught that.

#### 2. Judgment review runs once per PR

`process-reviewer` does judgment work only: whether the tests are meaningful, whether
`CONTEXT.md` and other docs are accurate, and whether the validation evidence is specific to a
commit. It runs once per PR, before the PR is opened. Mechanical checks belong to the script in §1.

#### 3. Context is scoped to the work

The root `CLAUDE.md` keeps global rules only. Text that applies to one area moves into the local
context file that area already loads, and the root keeps a one-line pointer. The moves are **not
word-for-word**. Each was adapted to its new location, and every requirement was kept. The
maintainer accepted these edits on 2026-11-11, after the Codex review of PR #336 found them:

| Moved section | New home | Edits made in the move |
|---|---|---|
| Parallel development rules | `.claude/handoff/README.md` → *Parallel development rules* | "duplicating it into this file" became "into the repo". In the README, "this file" would mean the README |
| Landing-docs authoring | `apps/claude.md` → *Authoring docs*, replacing stale guidance there to hand-edit `src/data/docs/` | Heading and introduction reworded. The parenthetical about the landing prebuild and `nav.json` was dropped, because `apps/claude.md:53` already makes both points |
| New-service must-dos | `docs/SERVICE_GOVERNANCE.md` → §4 *Service Creation Checklist* | The paragraph became bullets. `/health` and `docker-compose.yml` were dropped because §4's checklist already lists them (items 4 and 5), and the link from that file to itself was removed |
| Event routing | `packages/claude.md` → *Event routing* | The `events/routes.ts` path moved from the first sentence into the heading, and the registry link became plain code |

The root file goes from 29,978 bytes / 498 lines to 18,109 bytes / 317 lines, as measured with
`wc -c -l` on the staged file. **No test validates the relocation pointers or the preserved section
content.** The doc/context drift gate reads `.claude/handoff/README.md`, but only to scan it for
forbidden push recipes. On 2026-11-11 each root pointer was checked by hand, and each names a
heading that exists in its destination. A gate for that is a follow-up.

Hooks that fire on every edit must not cost a turn when they cannot help. The service-context
reminder (`scripts/service-context-hook.js`) emits `additionalContext` for a file under
`services/<name>/`. It now exits 0 with no output when stdin is empty or malformed, instead of
throwing.

#### 4. Model routing lives in repo agent frontmatter

- `.claude/agents/Explore.md` overrides the built-in `Explore` agent. It uses `model: haiku`,
  the tools `Read, Grep, Glob, Bash`, and `omitClaudeMd: true`. Claude Code's
  [subagent reference](https://code.claude.com/docs/en/sub-agents) (checked 2026-11-11) says:
  - a project agent named `Explore` overrides the built-in and keeps its own `model`;
  - the built-in `Explore` starts without `CLAUDE.md`, but a custom agent loads it unless it sets
    `omitClaudeMd`, which needs Claude Code v2.1.271 or later. So `omitClaudeMd: true` gives the
    override the same context as the built-in, and saves nothing beyond that;
  - listing `Bash` in `tools` does not restrict which commands run, and subagents inherit the
    session's permission rules and mode. Explore's read-only rule is therefore a prompt
    instruction, and only those inherited permissions actually stop a write. A
    `permissions.deny` rule or a `PreToolUse` hook would enforce it; neither is added here.
- `.claude/agents/migration-validator.md` uses `model: sonnet`.
- `process-reviewer` is deliberately unchanged and inherits the session model, because its work
  is judgment.

The maintainer chose **repo frontmatter over user scope** (`~/.claude/agents/`) so that both
development machines and every clone get the same routing, with no step to sync. The accepted
trade-off is that Codex and Kimi ignore both `.claude/agents/` and `model:`.

### Consequences

**Easier**
- A task pays for one quiet test run instead of several runs read back into context.
- The root `CLAUDE.md` is 39.6% smaller (29,978 → 18,109 bytes) for the sessions and custom
  subagents that load it. Savings in total context and in tokens are not measured.
- Broad searches run on a cheaper model, and judgment stays on the session model.

**Harder / risks**
- A haiku `Explore` can miss things. It only locates code: it reports what it searched and what
  it did not find, and nothing it returns counts as review.
- `Explore` does not see the repository rules, and neither did the built-in. That is acceptable
  for a search agent. Its own body carries the few rules a search needs: `jq` may be missing, and
  `node_modules` must be excluded.
- `Explore` keeps `Bash`, so its read-only rule is enforced only by its prompt and the session's
  inherited permissions (§4). It is kept for `git log` and `git show`.
- Moved text is read only when its area's file loads. That is the intent, so each root pointer
  has to stay accurate, and no test yet checks that it does (§3).
- `pre-commit-check.sh` now fails on landing-docs churn even when every test passes. The fix is
  to revert the churn and re-run; it is never to bypass the script.
- **No token saving is measured or claimed.** Proving one would need `/usage` comparisons across
  comparable sessions before and after. UNVERIFIED.

### Alternatives Considered

- **User-scope agents (`~/.claude/agents/`).** They are not in a clone and not synced between
  the two machines, so routing would differ per box.
- **`CLAUDE_CODE_SUBAGENT_MODEL`.** It is set per machine and applies to every subagent,
  including the judgment-heavy ones.
- **Running `process-reviewer` on a smaller model.** Rejected: its remaining work is judgment,
  which is exactly what a smaller model does worst.
- **Deleting area-specific text instead of moving it.** That would lose knowledge paid for in
  past incidents. Moving it keeps the knowledge and changes only who loads it.
- **Keeping the per-commit pre-commit run.** That is the repeated cost this ADR exists to remove.

### Verification

- `tests/regression/pre-commit-check.test.ts`: disposable-repo fixtures for each violation,
  including the untracked-file refusal, and passing runs that change the tree or stage changes.
- `tests/regression/service-context-hook.test.ts`: the configured command identity, the reminder
  output and quiet exit on unusable stdin.
- `tests/regression/doc-context-drift-gate.test.ts`: this ADR's index and nav entries. No test
  validates the relocation pointers or the preserved section content.
- The ledger in the PR's `## Validation` section records the commits these tests ran on.

### Amendment (2026-12-16, Sprint 156)

The old failure output matched any line containing "failed", so passing test names could fill the 25-line budget and
hide the real failure. `scripts/pre-commit-check.sh` now prints, in order, when `npm test` fails:

1. `FAIL: npm test exited <status>.`
2. Up to 25 focused lines, after stripping a Turbo `pkg:task: ` prefix for matching only. Jest suite headers
   (`FAIL `) print first, so a suite with many failure blocks cannot push another suite's header out; then failure
   blocks (`● `, except `● Console` and the Next.js `● (SSG)` legend), lines with `✕`, `ERR!`, a leading `npm error ` (npm 7+), Turbo's ` ERROR  run failed` line, and lines
   starting `Failed:`.
3. The last 15 lines, always, so a failure that matches nothing still explains itself.
4. `Full log: <path>` only for a log written in full, otherwise `Full log: unavailable (mktemp failed)` or
   `Full log: unavailable (write failed)`, and a partly written log is removed.

The console budget did not grow: at most 42 lines, and `tests/regression/pre-commit-check.test.ts` asserts at most 43.
The exit status is still npm's, and a passing run is still silent. The full log holds all stdout and stderr. It is made
with `mktemp` under `${TMPDIR:-/tmp}`, kept after a failure, never created on success, and not pruned. Delete old logs
yourself. The script's scratch directory lives there too. Before anything else the script checks that `TMPDIR` is a
directory outside the checkout, comparing physical paths so a link into the checkout is caught. It refuses to start
otherwise, because its files there would dirty the tree it checks (PR #360 review round 1).
