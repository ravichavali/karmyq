---
name: sprint-planning
description: Use when planning a new sprint for Karmyq — discussing goals, producing a design spec and implementation plan, and updating the handoff so the next conversation can execute immediately.
---

# Sprint Planning

Guide a sprint planning session end-to-end: discussion → spec → plan → handoff ready to execute.

## Output Artifacts

| Artifact | Path |
|----------|------|
| Design spec | `docs/superpowers/specs/YYYY-MM-DD-sprint-NN-{slug}-design.md` |
| Implementation plan | `docs/superpowers/plans/YYYY-MM-DD-sprint-NN-{slug}.md` |
| Updated handoff | `.claude/handoff/CURRENT_HANDOFF.md` |

---

## Step 1: Orient

Before discussing anything, establish context:

```bash
git log --oneline -5           # last sprint number + what was just shipped
cat .claude/handoff/CURRENT_HANDOFF.md   # current state, arc context, known issues
cat docs/IDEAS.md | tail -40   # recently captured ideas that may scope this sprint
```

Determine **sprint number** = last sprint + 1 (from git log or handoff). Never guess — read it.

---

## Step 2: Brainstorm with User

Ask focused questions to scope the sprint. Do NOT write any files yet.

Key questions:
- What is the single most important outcome of this sprint?
- Is this part of a multi-sprint arc? If so, what's the next phase?
- Are there known bugs or carry-forward items that should be included?
- Any constraints (demo date, migration complexity, external dependencies)?
- What does "done" look like for this sprint?

Reflect back a concise sprint goal and confirm before proceeding.

---

## Step 3: Write the Design Spec

File: `docs/superpowers/specs/YYYY-MM-DD-sprint-NN-{slug}-design.md`

Required sections:

```markdown
# Sprint NN: {Title} — Design Spec

**Date**: YYYY-MM-DD
**Status**: Approved
**Version**: vX.X.X → vX.X.X
**Sprint Branch**: `feature/sprint-NN-{slug}`

---

## Overview

[2–3 paragraph description. Lead with the user problem, then the solution approach.]

### Core Principle: [Name]

[One sentence that captures the philosophy behind this sprint's design decisions.]

---

## [Multi-Sprint Arc] (include if applicable)

### Sprint NN–1 — [Previous] (complete)
### Sprint NN — [This sprint]
### Sprint NN+1 — [Next] (upcoming)

---

## New Concepts (include if applicable)

[Define any new domain terms, parameters, or abstractions introduced this sprint.]

---

## Data Model

[SQL DDL or schema changes. Every new table + every modified table.]

---

## API Endpoints

[Table of new/modified endpoints: method, path, description, auth, body, response.]

---

## Frontend Changes

[List of pages/components added or modified, with brief description of each.]

---

## State and Concurrency (required when async work can outlive a state change; see Step 5f rule 2)

[Who owns the state; what goes stale on sign-out, account switch, community switch or offline;
where the code re-checks before committing; the failure-path tests proving stale work cannot
commit; the named environment for any screen check the remote runner cannot do.]

---

## User Guide & Doc Updates

[MANDATORY — every sprint ships doc updates. List every user guide and concept page that needs creating or updating. Be specific: which guide, what section, what changes. If a new feature ships, a guide must ship with it.]

---

## Critical Implementation Notes

[Numbered list of gotchas, constraints, and non-obvious decisions that implementers MUST know.
These appear verbatim in the implementation plan header.]
```

---

## Step 4: Write the Implementation Plan

File: `docs/superpowers/plans/YYYY-MM-DD-sprint-NN-{slug}.md`

**Plan header (required):**

```markdown
# {Title} Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development
> (recommended) or superpowers:executing-plans to implement this plan task-by-task.
> **Subagent models:** implementers and per-task reviewers run on `sonnet` (`haiku` for a
> one-file mechanical task); only the final whole-branch review runs on `opus`. Pass the
> model on every dispatch; SDD's fix-loop escalation still applies.

**Goal:** [One sentence.]

**Architecture:** [Two sentences: what's new + how it fits in.]

**Tech Stack:** the canonical stack in `CLAUDE.md` → *System Architecture*. Do not restate version numbers here — a pinned example goes stale and then gets copied into specs.

---

## File Map

### New files to create
| File | Responsibility |
|------|---------------|
| ... | ... |

### Existing files to modify
| File | Change |
|------|--------|
| ... | ... |

---

## ⚠️ Critical Implementation Notes (read before Task 2)

[Copy from spec. These are the gotchas that prevent bugs.]

---
```

**Task structure — follow this exact pattern for each task:**

```markdown
## Task N: {Short name}

**Files:**
- Create: `path/to/new-file.ts`
- Modify: `path/to/existing-file.ts`

- [ ] **Step description**

[Code block if the step has non-trivial implementation]

- [ ] **Verification step**

```bash
[verification command]
```
```

**Task ordering — always use this sequence:**

| Position | Task content |
|----------|-------------|
| Task 1 | Feature branch + DB migration (if schema changes) or first new file |
| Tasks 2–(N-4) | Core implementation (backend services, routes, frontend, events) |
| Task N-3 | User guides + landing page docs (mandatory every sprint) + ADR (if architectural decision) |
| Task N-2 | CONTEXT.md + registry.json + TDD integration test |
| Task N-1 | **SDLC quality gates** (mandatory every sprint) — see below |
| Task N | Final type check + `/pre-commit-check` (runs `bash scripts/pre-commit-check.sh` once); retain git pre-commit feedback check and pre-push hooks |
| Task N+1 | **Merge + Deploy** — merge to master, push, monitor GitHub Actions, SSH if migration scripts needed. Use the `/deploy` skill. **Omit this task only if the plan is tagged `no-deploy`**. |

**SDLC quality gates — every sprint runs all four (this is the standing process, not optional):**

Generated plans MUST put `/pre-commit-check` only in **Task N (final verification)**, never
after each implementation task. Intermediate plan-execution commits keep focused TDD checks
and normal git hooks; do not invoke the full pre-commit skill or process-reviewer per task.
Run process-reviewer once on the full branch diff before opening the PR. All four gates below
remain mandatory. Later ship/review-response steps reuse full test evidence only for the same
clean HEAD, with the SHA, command, exit status, cache state and limitations recorded in the PR
Validation ledger; otherwise run tests and record fresh evidence.

| Gate | How | When |
|------|-----|------|
| **Testing** | TDD tests written before implementation; `npm test` (unit + regression) green | Throughout + final |
| **Simplify** | `/simplify` on the PR diff; per-task only for substantial tasks | Calibrated to diff size |
| **Code review** | `/code-review` on the branch diff; resolve correctness findings before merge | Task N-1 |
| **Security review** | `/security-review` on the branch diff; resolve real findings, justify dismissals | Task N-1 |

The Task N-1 quality-gate task MUST list `/simplify`, `/code-review`, and `/security-review` as explicit steps with a verification line each. Standing CI security gates (dependency audit per ADR-059, code scanning per ADR-060) run automatically on push — the per-sprint `/security-review` is the human-level complement, not a replacement.

The plan's PR-opening step MUST name `.github/pull_request_template.md`: the PR description fills in that
template's headings, with the Validation ledger in it. A plan that only says "open the PR" leaves the description to
memory (Sprint 153 planning review, round 2, finding 4).

**TDD requirement — embed in the test task:**
- Unit tests are written BEFORE implementation (TDD) — the task that creates the test file must precede the implementation task
- **New sprint tests start in the CHANGED workspace's `tests/tdd/`** (e.g.
  `services/request-service/tests/tdd/`), not in root `tests/`
- **Read [`tests/claude.md`](../../../tests/claude.md) before placing any test.** It states the
  tier contract and the promotion mechanism next to the script that implements them — including
  why a rule "enforced" by a root `tests/tdd/` test is not enforced at all

**Minimum tasks:** 8. **Typical range:** 10–14. Do not artificially inflate or compress.

---

## Step 5: Update the Handoff

Rewrite `.claude/handoff/CURRENT_HANDOFF.md` so the next conversation can execute immediately.

The handoff **Quick Start** section MUST include:

```markdown
## Quick Start

1. Read this handoff. Before implementing, confirm the checkout (sprint-planning Step 5f rule 1).
2. Reuse the existing task branch if one exists; otherwise `git fetch origin` then
   `git switch -c feature/sprint-NN-{slug} origin/master`. Never branch off a stale local master —
   unpushed local-master commits leak in via the squash-merge.
3. Open plan: `docs/superpowers/plans/YYYY-MM-DD-sprint-NN-{slug}.md`
4. Invoke `superpowers:subagent-driven-development` directly (or `superpowers:executing-plans`).
   There is no `/execute-plan` slash command — superpowers removed it as a deprecated stub.
5. Checkpoint: after every group of at most 3 tasks, and before starting any long-running suite or
   subagent review, commit and update this handoff's task status (task, state, SHA, evidence) and
   say what you are waiting on. A mid-sprint pickup reads this handoff, never `git log`.
```

The handoff MUST include:
- Sprint goal (one sentence)
- Multi-sprint arc context (if applicable)
- Link to spec and plan files
- Critical implementation notes from the spec (copied verbatim)
- Any carry-forward issues or known bugs relevant to this sprint
- Persistent context section (copy from previous handoff unchanged)

---

## Step 5b: Pre-review self-audit

Before the spec, plan or handoff goes to the other agent for review, audit it for the defect
classes that first drafts here keep shipping. The cross-agent review should confirm, not discover.

1. **Citations:** re-open every `file:line` and confirm the line still says what the doc claims.
   Line numbers drift by one or two between drafting and committing.
2. **Behavior-changing config:** `.npmrc` sets `ignore-scripts=true`, so no `pre*`/`post*`
   lifecycle script runs, locally or in CI. Confirm that the tier each new test lands in actually
   runs in CI. CI's integration step runs only root `tests/integration/*.integration.test.ts`
   (`tests/jest.integration.config.js` `roots` + `testMatch`); a service's `tests/integration/`
   never runs there.
3. **Ordering and invariants:** for each migration, dependency or lockfile-splice step, list its
   preconditions. Check that no two requirements contradict each other and that every task's
   inputs exist when it runs.
4. **Gates fail closed:** every new gate or test names the red case it fails on, and every
   negative assertion is paired with a positive match on a known-bad input.
5. **Claim scope:** "every writer" or "all callers" is enumerated with a live search, never a
   sample. Policy choices are marked pending until the maintainer decides them; scope approval
   does not approve them.
6. **Async state:** if any async work (a network call, signing, storage, a timer) can finish after
   sign-out, an account or community switch, or going offline, the spec's *State and Concurrency*
   section and the plan cover everything Step 5f rule 2 names.

For a plan with schema, migration, dependency or security-gate tasks, run this checklist through
**one** fresh-context reviewer subagent on the session model (ADR-104: judgment is not delegated
to a cheaper model). Verify each of its findings with `review-response` before applying it. This
pass does not replace the cross-agent review. Record "self-audit at `<sha>`: N findings fixed" in
the handoff.

---

## Step 5c: Cross-agent planning review loop

The spec, plan and handoff go to a second agent (usually Codex; any LLM can play the role) for
review before the build starts. This loop is a standing practice for every sprint, every agent
and every machine. It exists because Sprint 152 took eight planning rounds: each fix added new
implementation-level text, each round reviewed that new text, and no round could ever say "done".

**Rules for the author (the planning agent):**

1. **Plan at design level.** The plan names each task's goal, files, acceptance criteria and the
   red case each new test or gate fails on. It does not script every test case or assertion. Test
   details are judged against real code in the PR review, not against prose in the plan.
2. **Sweep before every resubmission.** For each finding, search the whole spec, plan and handoff
   for the same class of problem (every sibling citation, every other task with the same
   ordering, every other place the same rule is stated) and fix them all in one pass. A narrow
   fix invites the same finding next round, one line over.
3. **Verify each finding first** with the `review-response` skill (quote, verify against the repo,
   classify). Record each round in the spec's planning-review table: finding, verdict, fix.
4. **Keep spec, plan and handoff in sync** in the same commit: the handoff's critical notes are
   copied verbatim from the spec (Step 5), so a fix to one is a fix to all three.
5. **Commit and push before every round.** The reviewer reads git, not your working tree: the
   other agent may be on another machine, or share this tree and need it clean (`claude.md` →
   [*Shared checkout and agent lanes*](../../../claude.md#shared-checkout-and-agent-lanes)).
   Commit and push the first draft before round 1 and each revision before it is
   resubmitted, and name the head SHA in the review prompt. Step 6 is the final commit once the
   review passes.

**Rules for the reviewer, carried in the review prompt:**

- **Rounds 1 and 2 are full reviews.** Report every finding with a severity:
  - P1: the plan would make the implementer build the wrong thing, break an existing test or gate,
    or skip a required process step (task order, gates, docs, handoff, a missing *State and
    Concurrency* section under Step 5f rule 2).
  - P2/P3: anything smaller (wording, a stale line number, a test detail).
- **From round 3 on, a P1-only stop rule.** The reviewer returns PASS unless it finds a P1. P2/P3
  items are listed as notes under the PASS. The author carries them into the build as handoff
  notes and fixes them during implementation; they do not start another planning round.
- **Hard cap:** if round 4 still has a P1, stop and bring the maintainer the open P1s with a
  recommendation instead of starting round 5. Repeated P1s mean the design needs a decision,
  not another edit.
- **Code is reviewed in the PR.** The same reviewer reviews each PR's diff against the code; that
  is where test-level findings belong.

Give plan reviewers the committed plan, spec and handoff at the review SHA. Do not rely on prior
chat or private memory.

**Review prompt template** (fill in the angle brackets; keep it a self-contained paste):

```text
Review round <N> of the Sprint <NN> plan for <repo>, branch <branch> at <sha>.
Confirm the review SHA. Review read-only; make no changes.
Follow claude.md#setup-when-a-prerequisite-is-missing for missing capabilities and report
checks not run separately from findings.
Read at that SHA: <spec path>, <plan path>, .claude/handoff/CURRENT_HANDOFF.md, and the sprint process in
.claude/skills/sprint-planning/SKILL.md (Steps 3, 4, 5, 5b, 5c, 5e, 5f).
Earlier findings and their fixes are in the spec's planning-review table; do not re-raise a
fixed finding unless the fix is wrong. Each fix lists its rule and sweep (Step 5e): check that the
sweep covers the whole class, and report a missed sibling.
Severity: P1 = the plan would make the implementer build the wrong thing, break an existing test
or gate, or skip a required process step. P2/P3 = anything smaller.
<Rounds 1-2:> Report every finding with its severity, file:line evidence and a suggested fix.
<Round 3+:> Return PASS unless you find a P1. List P2/P3 items as notes under the PASS; they are
handled during the build. For a FAIL, list only the P1s, each with file:line evidence.
End with one line: PASS or FAIL, and the count of P1s.
```

Record the round count and the final verdict in the handoff's self-audit line, e.g. "planning
review: 3 rounds, PASS at `<sha>`, 2 P2 notes carried into the build".

---

## Step 5d: Cross-agent PR review loop

### GitHub reviews variant (Sprint 163 pilot)

Use this variant when the reviewer and builder can work on the PR on GitHub; keep the paste prompt below as the fallback when GitHub reviews are unavailable. A review never approves or merges; every merge waits for the maintainer's explicit word.

1. Round 1: request `@codex review` on the PR for a full read. Findings arrive as a GitHub review. The builder verifies each finding, sweeps its class under Step 5e, fixes, pushes, waits for CI, updates the Review packet and answers each thread.
2. Later requests name the last reviewed SHA and ask only whether the changes since that SHA fix those findings and introduce a P1. The builder rereads the entire PR for every finding class and records the sweep in the Review packet. From round 2, the P1-only stop rule below applies.
3. A P1 in round 3 goes to the maintainer, as do product decisions and scope changes. Do not start round 4.
4. A PR planned as low risk because it changes no access, data, migration or concurrency rule gets one full round. The builder proves its fixes with tests and its own full reread. If its scope grows into one of those rules, use the full loop.
5. Pilot on Sprint 163 PR A: at the same head SHA and time as its first GitHub round, request one local Codex review with the paste prompt below. The Review packet records what each reviewer found that the other missed.

Each PR the plan opens goes to the same second agent for review of the diff against the code. The
loop has the same aim as Step 5c: one review, one fix, one confirming pass. Sprint 152 PR A is the
reason it is written down: its first PR review found three real problems, and the maintainer asked
that every later review say plainly what blocks a merge and what is a nitpick.

Use the self-contained prompt below; do not rely on prior chat or private memory.

**Rules for the author (the implementing agent):**

1. **Verify each finding first** (`review-response`: quote, verify against the code at the PR head
   or base, classify). A finding that does not hold gets a reply with the evidence, not a change.
2. **Sweep the whole PR before pushing a fix.** For each finding, search every file the PR touches,
   and the docs that make the same claim, for the same class of problem. Fix them all in one push.
3. **Re-run on the pushed head.** Re-run the gates the fix touches, then final verification
   (`npm test -- --force`, `pre-commit-check`) on the pushed head, and update the PR description's
   *Validation ledger* so every row names that head. For every workflow run on the head SHA, read
   `gh run view <id> --json conclusion,jobs`, compare the required jobs with `.github/workflows/ci.yml`,
   and record missing or red jobs as P1 unless the PR records a known external failure. See the
   equivalent evidence check in [review-response](../review-response/SKILL.md).
4. **Record each round** in the PR description's *Review packet* (Step 5f rule 4): finding,
   verified or not, fix, and the sweep's extra fixes. The handoff's *PR review* section links to it
   rather than copying it. Update the handoff's Quick Start whenever the PR's state changes.
5. **Name the head SHA in the prompt.** Commit and push before each round, as in Step 5c rule 5.

**Rules for the reviewer, carried in the review prompt:**

- **Round 1 is a full review, done once.** Read the whole diff and report every P1 in that round;
  holding one back costs a round. Before reporting a P1, search the PR for the same problem and list
  every instance in that one finding.
- **What blocks a merge (P1):**
  - a record the PR adds or edits (ADR, bug entry, module note, guide, handoff) states something
    false about the code that a reader would act on;
  - a code change behaves wrongly, or a test, gate or CI check is broken or passes for the wrong
    reason;
  - a required process step is missing or wrong (handoff state, *Validation ledger* rows, a
    *Review packet* with no row for the round under review, a third patch on one invariant without
    the Step 5f rule 3 design review, version bump, regenerated pages, docs feedback loop);
  - a change outside the PR's authorized scope, or a secret or private detail in the diff.
- **What is a note, not a FAIL (P2/P3):** wording or style when the text is accurate; a citation a
  few lines off when the code it points to is unambiguous; a problem that is also on master in a
  file the PR does not touch or claim to fix (name it as a follow-up); ideas for more tests or
  another structure; disagreement with a settled maintainer decision or a proposed bug severity;
  historical text that records what was true at the time (planning-review tables, archived
  handoffs, dated ledger rows).
- **From round 2 on, a P1-only stop rule.** The reviewer returns PASS unless it finds a P1 and does
  not re-raise a fixed finding unless the fix is wrong. P2/P3 items go under the PASS as notes; the
  author fixes them in the same PR when cheap, or lists them as follow-ups, without another round.
- **Hard cap:** if round 3 still has a P1, stop and bring the maintainer the open P1s with a
  recommendation instead of starting round 4.
- **A PASS is not a merge.** Merge and deploy still wait for the maintainer's explicit word.

**PR review prompt template** (fill in the angle brackets; keep it a self-contained paste):

```text
Review round <N> of <repo> PR #<n> (Sprint <NN> PR <X>), branch <branch> at <sha>. Read-only: make no
changes and post no PR comments. Base: <base sha>. Diff: git diff <base>...<sha>.
Confirm the PR head matches <sha>. Read the PR Review packet and Validation ledger: <link>.
List the workflow runs for that head SHA; for every run read `gh run view <id> --json conclusion,jobs`.
Compare the required jobs with .github/workflows/ci.yml. A missing or red required job is P1 unless
the PR records it as a known external failure. Do not infer CI green from a passing checks list.
Follow claude.md#setup-when-a-prerequisite-is-missing for missing capabilities and report
checks not run separately from findings. A read-only review does not certify an unrun gate.
What this PR may change: <scope from the plan>. Settled maintainer decisions: <list or spec path>.
<Round 2+:> Round <N-1> findings and their fixes are in the handoff's PR review section and the PR
description; do not re-raise them unless the fix is wrong. Each fix lists its rule and sweep (Step 5e):
check that the sweep covers the whole class, and report a missed sibling as a P1.
Read the whole diff once and report every P1 this round. Check claims against the code, not other
prose. Before reporting a P1, search the PR for the same problem and list every instance in it.
P1 (blocks the merge): a record that states something false about the code; a code change that
behaves wrongly; a broken test, gate or CI check, or one that passes for the wrong reason; a missing
or wrong process step (handoff, Validation ledger, no Review packet row for this round, a third
patch on one invariant without the Step 5f rule 3 design review, version, regenerated pages,
docs); a change outside the PR's scope; a secret or private detail.
Note, not a FAIL: accurate wording you would phrase differently; a citation a few lines off; a
problem also on master in a file the PR does not touch; more-test or restructure ideas; disagreement
with a settled decision or a proposed severity; historical text dated before a later fix.
<Round 1:> Report every finding with its severity, file:line evidence and the smallest fix.
<Round 2+:> Return PASS unless you find a P1; list notes under the PASS. For a FAIL, list only the
P1s, each with file:line at the head, the contradicting code or output, and the smallest fix.
End with one line: PASS or FAIL: <n> P1, then Notes: <n>.
```

Record the round count and the final verdict in the handoff and the PR description, e.g. "PR
review: 2 rounds, PASS at `<sha>`, 3 notes (2 fixed, 1 follow-up)".

---

## Step 5e: Fix the class, not the line

Every review finding, in a planning review (Step 5c) or a PR review (Step 5d), gets these five steps
before the next round. Sprint 152 PR A is the reason: its round 3 and narrow-check findings were
siblings of claims round 2 had already flagged. Each fix corrected the sentence the reviewer cited,
and the same claim survived one file over.

1. **Name the rule.** Write the rule the finding breaks in one line, such as "only members see
   member-only community data". A finding with no nameable rule is usually a wording note.
2. **Sweep for the rule.** Search the whole repository, not only the diff, for every place that
   states or depends on that rule: code, ADRs, guides, module notes, `claude.md`, `AGENTS.md`, tests
   and the handoff. Fix every instance in the same push, or list the ones out of scope as
   follow-ups with the reason.
3. **Make it fail loudly.** Where a check is feasible, add a test, gate or graph check that fails if
   the rule breaks again. Prefer defaults that fail safe: an allowlist of response fields, so a new
   field stays hidden until someone allows it, rather than a denylist that a new field slips past.
   If no check is feasible, say why in the handoff.
4. **Record it.** When the rule is a trap a later change could fall into, add or extend an entry in
   `docs/gotchas/` scoped to the paths that depend on it, so `node scripts/gotcha-check.js --for
   <paths>` names it to the next agent.
5. **Show the sweep.** The handoff's review section and the next review prompt list, for each
   finding, the rule, the search used, every place fixed, the check added and the gotcha entry.
   The reviewer then checks the class, not only the cited line, and a sibling it finds is a P1 in
   that same round.

---

## Step 5f: Keep the build from churning

Four rules for every sprint, agent and machine, alongside Steps 5c–5e; rule 2 starts at planning,
the rest at the build. Sprint 158 PR 363 is the reason: three PR rounds and seven narrow checks
failed, several on stale-state races that sweeps of success paths missed, and each round reached
the next reviewer only through the maintainer. The aim is fewer repeat findings and fewer
maintainer relays, not more ceremony.

1. **Confirm the checkout before building.** Before the first implementation step, check that
   `git rev-parse --show-toplevel` and `git branch --show-current` are the ones the handoff or PR
   names, and that `git rev-parse HEAD` is the PR head or contains the handoff's last recorded SHA
   (`git merge-base --is-ancestor <sha> HEAD`). Repository instructions, project skills and agent
   hooks (`.claude/settings.json`) load from the folder where the session starts, so if the runner
   started elsewhere, read `claude.md`, the handoff and the local context explicitly, then confirm
   that each required skill and gate actually runs against this checkout. In the PR's Validation
   ledger, record any check that cannot run here and where it will run (see
   [Setup](../../../claude.md#setup-when-a-prerequisite-is-missing)), and for each push the
   platform on which the git hooks passed (`uname -s`, or `$PSVersionTable.OS` in native Windows
   PowerShell), or that they were skipped and why.
2. **Plan the state, not only the happy path.** When async work can outlive a state change, the
   spec's *State and Concurrency* section (Step 3) names the state owner; what goes stale on
   sign-out, account switch, community switch or offline; where the code re-checks before it
   commits; and the failure-path tests that prove stale work cannot commit. A screen check the
   remote runner cannot exercise gets a named environment (device, emulator, machine) before
   implementation starts. Self-review each round as the reviewer would: ordering, races and
   failure paths, not only success paths.
3. **Two failures on one invariant: stop patching.** When two reviews fail on the same invariant
   (any full round, narrow check or confirming pass counts), pause fixes and write a short
   design-level review on the PR, linked from its Review packet: the invariant, where the design
   enforces it, and why the patches missed. Rewrite only if the design cannot enforce the
   invariant cleanly; two findings alone do not force a rewrite. A rewrite that changes agreed
   scope goes to the maintainer first.
4. **Put the review packet on the PR.** The PR description carries the plan link, the exact head
   SHA under review, each round's findings and fixes with their sweeps (Step 5e), and the
   validation evidence, in the template's *Review packet* and *Validation* sections. The next
   reviewer starts from the PR, with no maintainer relay. Update it before each round.

---

## Step 6: Commit

The final commit after the Step 5c review passes; each review round already committed and pushed
its own revision (Step 5c, rule 5).

```bash
git add docs/superpowers/specs/ docs/superpowers/plans/ .claude/handoff/CURRENT_HANDOFF.md
git commit -m "docs: Sprint NN spec + plan — ready to execute"
```

---

## Common Mistakes

| Mistake | Fix |
|---------|-----|
| Starting to write the plan before user confirms goal | Always get explicit confirmation after Step 2 |
| Forgetting `⚠️ Critical Implementation Notes` section in plan | These prevent the most common bugs — copy from spec verbatim |
| Task N-1 missing TDD test | Every plan ends with a docs/registry task then a verification task |
| Handoff Quick Start doesn't name the execution skill | Next conversation won't know how to start — name `superpowers:subagent-driven-development`, never the removed `/execute-plan` |
| Sprint number guessed instead of read from git | Always `git log --oneline -5` first |
| Sending a draft to review without the Step 5b self-audit | Cross-agent rounds then spend themselves on mechanical defects (stale citations, contradictory migration steps); run 5b first |
| Fixing a review finding in one place, then sending the next round | Sweep the whole spec/plan/handoff for the same class of problem first (Step 5c); otherwise the next round finds its sibling |
| Review prompt with no stop rule after round 2 | From round 3 the prompt says PASS unless P1; P2/P3 become build notes (Step 5c) |
| Fixing the cited sentence and sending the next round | Name the broken rule, sweep the whole repo for it, add a check where feasible, record a gotcha, and list the sweep in the next prompt (Step 5e) |
| PR review prompt that does not say what blocks a merge | Name the P1 classes and the notes in the prompt; from round 2 the reviewer returns PASS unless P1 (Step 5d) |
| Building in a session that started outside the intended checkout | Confirm the checkout, load instructions explicitly, and record checks that cannot run here and where they will (Step 5f rule 1) |
| A third patch for the same invariant after two failed rounds | Pause and write the short design-level review first (Step 5f rule 3) |
| Review rounds relayed through the maintainer's chat | Put the plan, head SHA, findings and evidence in the PR's Review packet (Step 5f rule 4) |
| Setting `evolution_enabled` defaults to `false` (opt-in) when it should be `true` (opt-out) | See `docs/IDEAS.md` [2026-03-20] — evolution defaults are opt-out |
| Treating docs as optional ("no ADR this sprint") | User guides MUST be updated every sprint — even without an ADR, update affected guides and concept pages in `apps/landing/` |
