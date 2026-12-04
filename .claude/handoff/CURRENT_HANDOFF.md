# Sprint 149 PR B — Plain-Language Rewrite of the Remaining 92 ADRs — Handoff

**Date**: 2026-12-04
**Outcome so far**: **PR A shipped as v11.122.0** (#347, merge `f32086f3`, deploy-verified 2026-12-04). Its handoff,
rulings and post-merge evidence are archived in
[`archive/2026-12-04-sprint-149-pr-a-plain-language-adrs-SHIPPED-v11.122.0.md`](archive/2026-12-04-sprint-149-pr-a-plain-language-adrs-SHIPPED-v11.122.0.md).
PR B is executing: Task 1 and Task 2 (batch B1a, 13 ADRs) are done on the branch, and B1a's non-author (Codex)
review is answered (3 Important fixed in `6276855d`). Task 3 (batch B1b) is in progress.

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

**Next step**: **Task 3** (batch B1b), then the non-author (Codex) read-only review of B1b; see *Next-chat prompt*. `PRETRIM` is
`f32086f356330aef0b47aa94174efcb13e92f227` (the PR A merge; the records commit on this branch touches no ADR).

---

## Task status

| PR | Task | State | Evidence |
|---|---|---|---|
| PR A | 1–15 | **shipped v11.122.0** | See the archive. Deploy run 47413018980 attempt 2, 14/14; BUG-054, BUG-114 and BUG-115 deploy-verified |
| PR B | branch + PR A post-merge records | done on this branch | `docs/BUGS.md` (BUG-054/114/115 FIXED, with deploy proofs), `docs/IDEAS.md` (CodeQL #680/#681 follow-up), handoff archived |
| PR B | 1 — branch, base SHA, baseline | **done** 2026-12-04 | `PRETRIM` `f32086f3…` in the ledger header (PR A rows keep `d800110c`); tooling present (`adr-trim-audit.js`, `readability-check.js`, format gate with 12 `CONVERTED`, ledger); `npm test` exit 0 at `ad751c66` (27/27 Turbo tasks, 25 cached), no landing-docs churn |
| PR B | 2 — batch B1a (ADR-037, 040, 043, 045, 011, 039, 046, 047, 016, 020, 036, 038, 044) | **done** 2026-12-04; **Codex review answered** | Task 1 `a02b9728`; group 2a `bcc22686` + ledger `622a684f`; 2b `5b6957f8` + `1fc3490c`; 2c `0cc326a2`, `cebb9033` + `6e45946d`; R10 fix `6ff3a9a0`; IDEAS `1273a452`. Codex review at `72cb523a`: 3 Important (ADR-036 public karma vs ADR-082; ADR-046 opt-in vs ADR-047's on-by-default; ADR-039 karma as a trust input vs ADR-037/043) + 3 before-merge Minors (ADR-016 Phase 1 tense; ADR-039 "still open" and 0.1 floor), all verified and fixed in `6276855d`; dispositions + IDEAS qualifications `f60df2e8`. After the fix: format gate + doc-links 89 passed, drift + trim-audit unit 71 passed, audit none missing ×4, readability clean ×4. Five Minors not before merge, by the reviewer's disposition (ledger) |
| PR B | 3 — batch B1b (ADR-035, 096, 055, 056, 057, 058, 069, 070, 077, 078, 084, 085, 086) | **in progress** | R1 pre-trim check passes on all 13 (unchanged since `PRETRIM`) |
| PR B | 4–8 — batches B2, B3a, B3b, B4a, B4b | not started | — |
| PR B | 9 — every ADR gated; ADR-107 → Implemented | not started | Also restores the concepts index's "every record" wording (PR A Ruling T5-b) |
| PR B | 10–12 — SDLC gates, final verification and PR, merge and deploy | not started | Version re-derived from `origin/master` at merge |

## Rulings and lessons (PR B)

- **B1a ran as three topical groups**, each with its own implementer and its own R10 fidelity review: 2a
  trust-score core (037, 040, 043, 045), 2b decay and evolution (011, 039, 046, 047), 2c principles, feedback,
  carry-over and recognition (016, 020, 036, 038, 044). This matches PR A's per-group R10, keeps each review diff
  readable, and keeps related plain words consistent. Reuse the pattern for later batches.
- **The SDD task reviewer is the R10 fidelity reviewer** (one seat). Reviewers get a filtered diff of `docs/adr`,
  the gate and the ledger; the regenerated JSON is left out (generator output).
- **Implementers also run `apps/landing/tests/regression/sprint-149-doc-links.test.ts`**: a trim can break a link.
- **Ledger SHAs:** ADR commits first, then a ledger-only commit with the real SHAs.
- **Batch review timing:** the plan's Task 3 puts the non-author review after B1 (Tasks 2–3); the maintainer's
  next-chat prompt asked for it after B1a. The prompt wins: Codex reviews B1a now and B1b after Task 3.
- **Writing rules that the reviews enforced** (put these in each implementer's dispatch): say outright whether a
  later record changed the ADR, even when none did; attribute present-tense status to the record ("The record
  lists three open questions"); keep the limits members care about (floors, caps) when summarising decay; a SELECT
  query is not "SQL that lives in a migration"; when a record's SQL contradicts its migration, keep the SQL and log
  the mismatch; never fix a source error in a trim, log it in `docs/IDEAS.md`.
- **Writing rules from the B1a non-author review** (add these to every later dispatch): a platform-wide later
  record changes an ADR even when neither record cites the other (ADR-082's private reputation numbers change any
  record that calls karma or scores public); a "later" record's change can be a default as well as a rule (ADR-047
  turned ADR-046's opt-in on by default); when a record describes a model that another record replaced, date the
  model ("when the record was written") and say what still applies. Check dates before writing "a later record":
  ADR-037 is dated a day before ADR-039.
- **The B1a review fixes were made inline by the controller** (four plain-words paragraphs; verified finding by
  finding with `review-response`), not by a dispatched implementer. A cold-start agent cost more than the change.
- **Trims so far are light** (most files grew because the plain section and the pre-trim note were added). D8
  allows this; the reviewers flagged no lost decision.
- SDD workspace (git-ignored): `.superpowers/sdd/2026-12-03-sprint-149-pr-b-adr-rewrites/` holds the briefs
  (`task-2-common-brief.md`, `task-2{a,b,c}-brief.md`), reports, review lens and the SDD ledger `progress.md`.
  Reuse the common brief for later batches; change only the group files.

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

**For Codex, reviewing Sprint 149 PR B batch B1a (read-only):** "Read `AGENTS.md`, then
`.claude/handoff/CURRENT_HANDOFF.md`. On `feature/sprint-149-adr-rewrites`, review the B1a commits
`ad751c66..HEAD` (`git log --oneline ad751c66..HEAD`; the branch head is named in the chat that hands this over). It
converts 13 ADRs (037, 040, 043, 045, 011, 039, 046, 047, 016, 020, 036, 038, 044) to the ADR-107 shape: a
`## In plain words` section, then `## For builders` with a pre-trim note linking the full text at
`f32086f356330aef0b47aa94174efcb13e92f227`. Compare each with `git diff f32086f356330aef0b47aa94174efcb13e92f227 -- docs/adr/<file>`.
Rules: ADR-107 decisions 2–4 and 7; procedure R1–R11 in
`docs/superpowers/plans/2026-12-03-sprint-149-pr-a-plain-language-adrs.md`; the PR B plan's *Review focus*. Check:
(1) decision fidelity: every decision, number, phase, open question, amendment, rejected alternative and status
survives each trim (`node scripts/adr-trim-audit.js --before f32086f356330aef0b47aa94174efcb13e92f227 <file>`
is read-only); (2) plain words never overstate status (Accepted is not 'in place'; ADR-016 is 'Accepted (Phase 1
implemented; Phase 2 planned)'), claim nothing the record does not say, and name later ADRs that changed it;
(3) cited markers still resolve: ADR-039 `Phase 1`/`Phase 2` (cited from `services/cleanup-service`), ADR-016
`Phase 1` (`badgeService.ts:2`), ADR-037 Open Question #5 (cited by ADR-038). Also triage the deferred Minor list
and the source-error list in the ledger's notes (*PR B Task 2 (B1a)* bullets): say which must be fixed before merge.
Ledger rows: `docs/superpowers/plans/2026-12-03-sprint-149-adr-rewrite-ledger.md`. Read-only: change no file, do not
commit or push. Report findings by severity with file:line."

**Then, for Claude (next chat, after the Codex review):** "Read CLAUDE.md and `.claude/handoff/CURRENT_HANDOFF.md`;
`git status -sb`, `git fetch origin`, `gh pr list`. Verify each Codex B1a finding with the `review-response` skill
and fix forward the verified ones (resume nothing: dispatch a fresh implementer with the common brief in the SDD
workspace). Then run Task 3 (batch B1b) with `superpowers:subagent-driven-development`, using the B1a pattern in
*Rulings and lessons*. End with a read-only Codex review prompt for B1b. No dependency, demo-host or master
operation."
