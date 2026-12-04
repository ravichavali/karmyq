# Sprint 149 PR B — Plain-Language Rewrite of the Remaining 92 ADRs — Handoff

**Date**: 2026-12-04
**Outcome so far**: **PR A shipped as v11.122.0** (#347, merge `f32086f3`, deploy-verified 2026-12-04). Its handoff,
rulings and post-merge evidence are archived in
[`archive/2026-12-04-sprint-149-pr-a-plain-language-adrs-SHIPPED-v11.122.0.md`](archive/2026-12-04-sprint-149-pr-a-plain-language-adrs-SHIPPED-v11.122.0.md).
PR B has not started executing. Its branch exists and carries PR A's post-merge records (one commit).

> The handoff carries **state between sessions**. It is branch-local, so it can reserve nothing; see
> `.claude/handoff/README.md` → *Parallel development rules* for how contended resources are allocated.

**Sprint goal:** every Karmyq decision record opens in plain words anyone can read; the technical part is trimmed
and folded behind "For builders" on karmyq.org; new records can't ship without the plain part. PR A converted 12
ADRs plus ADR-107 (13 of 105) and shipped the tooling; PR B converts the other 92 and gates every ADR.

---

## Quick Start

1. Read this handoff and [claude.md](../../claude.md). Confirm live state: `git status -sb`, `git fetch origin`,
   `gh pr list`, `git log --oneline origin/master -3`.
2. Branch: **`feature/sprint-149-adr-rewrites`**, cut from `origin/master` at `f32086f3`. If `origin/master` moved,
   `git merge origin/master`; never rebase or force-push.
3. Plan: [`docs/superpowers/plans/2026-12-03-sprint-149-pr-b-adr-rewrites.md`](../../docs/superpowers/plans/2026-12-03-sprint-149-pr-b-adr-rewrites.md).
   Procedure R1–R11 lives in the PR A plan; the ledger is
   [`2026-12-03-sprint-149-adr-rewrite-ledger.md`](../../docs/superpowers/plans/2026-12-03-sprint-149-adr-rewrite-ledger.md).
4. Invoke `superpowers:subagent-driven-development` directly. **One chat per batch**; each batch is reviewed by the
   non-author agent before the next starts.
5. Checkpoint after every task: commit and update this handoff's task status (task, state, SHA, evidence).

**Next unchecked task**: PR B **Task 2** (batch B1a), in progress. `PRETRIM` is
`f32086f356330aef0b47aa94174efcb13e92f227` (the PR A merge; the records commit on this branch touches no ADR).

---

## Task status

| PR | Task | State | Evidence |
|---|---|---|---|
| PR A | 1–15 | **shipped v11.122.0** | See the archive. Deploy run 47413018980 attempt 2, 14/14; BUG-054, BUG-114 and BUG-115 deploy-verified |
| PR B | branch + PR A post-merge records | done on this branch | `docs/BUGS.md` (BUG-054/114/115 FIXED, with deploy proofs), `docs/IDEAS.md` (CodeQL #680/#681 follow-up), handoff archived |
| PR B | 1 — branch, base SHA, baseline | **done** 2026-12-04 | `PRETRIM` `f32086f3…` in the ledger header (PR A rows keep `d800110c`); tooling present (`adr-trim-audit.js`, `readability-check.js`, format gate with 12 `CONVERTED`, ledger); `npm test` exit 0 at `ad751c66` (27/27 Turbo tasks, 25 cached), no landing-docs churn |
| PR B | 2–8 — batches B1a, B1b, B2, B3a, B3b, B4a, B4b | not started | — |
| PR B | 9 — every ADR gated; ADR-107 → Implemented | not started | Also restores the concepts index's "every record" wording (PR A Ruling T5-b) |
| PR B | 10–12 — SDLC gates, final verification and PR, merge and deploy | not started | Version re-derived from `origin/master` at merge |

## Carry-forward from PR A

- **Read CI every round.** PR A's CI was red on every head through four review rounds because nobody read it; local
  Windows runs were green. Before each review prompt or merge ask, read
  `gh run list --commit <pushed head>` for the CI/CD Pipeline.
- **Expect master-only CodeQL alerts after the merge.** #681 appeared only in master's analysis and blocked the
  deploy until dismissed. After the merge, read
  `gh api 'repos/ravichavali/karmyq/code-scanning/alerts?state=open&ref=refs/heads/master'`.
- **Human visual checks after PR A's deploy** (owed by the maintainer; no test can prove these):
  - **Landing badges:** DELETE and `critical` badges are solid dark orange, and GET is teal.
  - **App muted and subtle text** (`#714a38` / `#8b5b3f`) on the dashboard, community and profile pages.
  - **A converted ADR page:** the metadata block comes first, then plain words, then a closed "For builders" `<details>`.
- **Dead source links:** 40 inventoried in `apps/landing/tests/regression/fixtures/sprint-149-known-dead-doc-links.json`.
  PR B's rewrites should shrink it; the test requires the fixture to match exactly, so a fixed link drops its entry.
  `ADR-066:121` links the non-existent `ADR-031-feed-scoring.md`; fix it in ADR-066's trim.
- **Open, low:** BUG-112 (migration-009 tables lack RLS), BUG-113 (member-state sign-in link), BUG-109 (untriaged).
- **For the community-skins sprint:** `apps/frontend/src/contexts/ThemeContext.tsx` applies community colour tokens at
  runtime without a contrast check.
- **Not authorized:** demo-data operations, dependency work, live RLS or role changes, automatic image rollback.

## Next-chat prompt

**For Claude, executing Sprint 149 PR B (Task 1, then batch B1a):** "Read CLAUDE.md and
`.claude/handoff/CURRENT_HANDOFF.md`. Run `git status -sb`, `git fetch origin`, `gh pr list` and confirm you are on
`feature/sprint-149-adr-rewrites`. Finish PR B Task 1 from the plan: record `PRETRIM`
(`f32086f356330aef0b47aa94174efcb13e92f227`) in the ledger header, confirm the PR A tooling, and run the `npm test`
baseline. Then invoke `superpowers:subagent-driven-development` for Task 2 (batch B1a). End the chat after the batch
with a read-only review prompt for Codex. No dependency, demo-host or master operation."
