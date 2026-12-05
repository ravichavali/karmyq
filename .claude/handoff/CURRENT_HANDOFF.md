# Sprint 149 PR B — Plain-Language Rewrite of the Remaining 92 ADRs — Handoff

**Date**: 2026-12-04
**Outcome so far**: **PR A shipped as v11.122.0** (#347, merge `f32086f3`, deploy-verified 2026-12-04). Its handoff,
rulings and post-merge evidence are archived in
[`archive/2026-12-04-sprint-149-pr-a-plain-language-adrs-SHIPPED-v11.122.0.md`](archive/2026-12-04-sprint-149-pr-a-plain-language-adrs-SHIPPED-v11.122.0.md).
PR B is executing: Task 1 and Task 2 (batch B1a, 13 ADRs) are done on the branch, and B1a's non-author (Codex)
review is answered (3 Important fixed in `6276855d`). Task 3 (batch B1b, 13 ADRs) is done on the branch, and its
non-author (Codex) review is answered (5 Important + 4 Minors fixed in `af8b4554`). Task 4 (batch B2) is next, in a
fresh chat. 38 of 105 records are converted.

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

**Next step**: Claude is running **Task 4 (batch B2, 14 ADRs)**: groups 4a and 4b done, 4c next. If this chat
stops early, resume from the SDD ledger (`progress.md`, *Task 4*). Then the non-author (Codex) read-only review of
B2, which also covers the B1b fix commit `af8b4554`. `PRETRIM` is
`f32086f356330aef0b47aa94174efcb13e92f227` (the PR A merge; the records commit on this branch touches no ADR).

---

## Task status

| PR | Task | State | Evidence |
|---|---|---|---|
| PR A | 1–15 | **shipped v11.122.0** | See the archive. Deploy run 47413018980 attempt 2, 14/14; BUG-054, BUG-114 and BUG-115 deploy-verified |
| PR B | branch + PR A post-merge records | done on this branch | `docs/BUGS.md` (BUG-054/114/115 FIXED, with deploy proofs), `docs/IDEAS.md` (CodeQL #680/#681 follow-up), handoff archived |
| PR B | 1 — branch, base SHA, baseline | **done** 2026-12-04 | `PRETRIM` `f32086f3…` in the ledger header (PR A rows keep `d800110c`); tooling present (`adr-trim-audit.js`, `readability-check.js`, format gate with 12 `CONVERTED`, ledger); `npm test` exit 0 at `ad751c66` (27/27 Turbo tasks, 25 cached), no landing-docs churn |
| PR B | 2 — batch B1a (ADR-037, 040, 043, 045, 011, 039, 046, 047, 016, 020, 036, 038, 044) | **done** 2026-12-04; **Codex review answered** | Task 1 `a02b9728`; group 2a `bcc22686` + ledger `622a684f`; 2b `5b6957f8` + `1fc3490c`; 2c `0cc326a2`, `cebb9033` + `6e45946d`; R10 fix `6ff3a9a0`; IDEAS `1273a452`. Codex review at `72cb523a`: 3 Important (ADR-036 public karma vs ADR-082; ADR-046 opt-in vs ADR-047's on-by-default; ADR-039 karma as a trust input vs ADR-037/043) + 3 before-merge Minors (ADR-016 Phase 1 tense; ADR-039 "still open" and 0.1 floor), all verified and fixed in `6276855d`; dispositions + IDEAS qualifications `f60df2e8`. After the fix: format gate + doc-links 89 passed, drift + trim-audit unit 71 passed, audit none missing ×4, readability clean ×4. Five Minors not before merge, by the reviewer's disposition (ledger) |
| PR B | 3 — batch B1b (ADR-035, 096, 055, 057, 058, 056, 069, 070, 077, 078, 084, 085, 086) | **done** 2026-12-04; **Codex review answered** | Group 3a `29d024f3`, `c41cc110` + ledger `efa6a626`, R10 fix `a131863e` + `34e87fb8`; 3b `1241d573` + `61fd058b`, fix `792114dc` + `2f406286`; 3c `9076ca71`, `9ec22d8c` + `b06b009a`, fix `13008f2e` + `95a8aa76`; verdicts, summary + IDEAS `2389d225`. 7 Important found by R10 (2 + 1 + 4 raised from Minor), all fixed and re-reviewed. Controller re-verified: audit none missing ×13, readability clean ×13, ledger word counts match, `CONVERTED` = 38, format gate + doc-links 102 passed, drift + trim-audit + license gate 98 passed. `bash scripts/pre-commit-check.sh` exit 0 at `2389d225` (silent success; the first run passed `npm test` and failed only on `build.json` churn, restored). ADR-085 dead link fixed (fixture 40 → 39). Codex review at `cbccc746` (B1a fixes confirmed resolved): 5 Important (ADR-055 two amendment guarantees trimmed; ADR-058 per-member consent overstated; ADR-077 missed ADR-085's live-edge paths; ADR-084 Accepted view stated as available; ADR-056 bond inputs too narrow) + 4 before-merge Minors (ADR-057/058 name ADR-102; ADR-056 cutoff defined; ADR-069 message backstop), all verified and fixed inline in `af8b4554` (plus ADR-084 naming ADR-085, same defect); ledger dispositions `88358293`. After the fix: audit none missing ×7, readability clean ×7, all plain sections ≤ 295 words, format gate + doc-links 102 passed, drift + trim-audit + license gate 98 passed. Six Minors not before merge, by the reviewer's disposition (ledger) |
| PR B | 4 — batch B2 (ADR-004, 010, 102, 103, 013, 003, 006, 074, 007, 099, 100, 101, 005, 008) | **in progress** 2026-12-04 | Three groups (4a access and identity: 003, 010, 102, 103; 4b services, events and API contracts: 004, 101, 013, 006, 074; 4c requests, skills and the dashboard: 007, 099, 100, 005, 008). **4a done**: `e8f89948`, `5de80ed6` + ledger `b689faaf`; R10 (opus) found 5 Important, 7 Minors raised to Important, all fixed in `f7df092a` + `280e0a41`, re-review clean. Audit none missing ×4, readability clean ×4, format gate + doc-links 106 passed, drift + trim-audit 71 passed. **4b done**: `72d2cc98`, `45b8eac9` + ledger `b0d2b7d3`; R10 (opus) found 6 Important (ADR-004 missed ADR-099/100's earlier queue moves; two new builders claims; Accepted changes stated as done; an unsupported member claim; "details" for two things across ADR-006/074), 8 Minors raised, all fixed in `a39a86e0` + `de688edd`, re-review clean. Audit none missing ×5, readability clean ×5, format gate + doc-links 111 passed, drift + trim-audit 71 passed |
| PR B | 5–8 — batches B3a, B3b, B4a, B4b | not started | — |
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
- **Writing rules from the B1b non-author review** (add these to every later dispatch, with the B1a ones): a trim may
  cut test evidence but never a guarantee about behavior (atomicity, replay changing nothing: ADR-055); a group's
  consent is not each member's consent (ADR-058: each community votes, every member moves); a later record that
  changes how a feature works counts even when the property the ADR names survives (ADR-085 rebuilt ADR-077's paths
  from live bonds; the paths are still platform-wide); an Accepted record's plain words use conditional wording all
  the way through, not only in a closing disclaimer (ADR-084); a defined term carries all of its defining record's
  inputs (a bond builds from ADR-054's four interaction kinds) and every term used is defined (ADR-056's cutoff);
  name ADR-102 in any record with admin or member gates, saying what it leaves unchanged (ADR-057, ADR-058); an
  amendment can postdate a record dated after the amended record, so credit the amendment (ADR-055's Sprint 142
  amendment, not ADR-055, made votes equal after ADR-057).
- **The B1a review fixes were made inline by the controller** (four plain-words paragraphs; verified finding by
  finding with `review-response`), not by a dispatched implementer. A cold-start agent cost more than the change.
  **The B1b review fixes were made the same way** (`af8b4554`, seven records); Codex checks them in the B2 review.
- **Trims so far are light** (most files grew because the plain section and the pre-trim note were added). D8
  allows this; the reviewers flagged no lost decision.
- **B1b ran as three topical groups**: 3a karma, standing and governance (035, 096 | 055, 057, 058), 3b fading and
  forgetting (056, 069, 070), 3c connections and the graph (077, 078 | 084, 085, 086). Each group needed one fix
  round. What R10 caught: a superseded rule stated as current (ADR-055's role-holder vote); Accepted rules in the
  present tense (ADR-096); one word for two things across related records (ADR-070's "nearly forgotten" tier vs
  ADR-069's "forgetting"); and claims a little wider than the record (ADR-077, 084, 085). **The reviewer graded the
  last kind Minor; the controller raised them to Important**, because an unsupported plain-words claim is Important
  under the lens. Do the same in later batches.
- **Dead links (ruling R-5):** a trim may correct a dead link **target** when the right file is certain, keeping
  the link text, and must drop that entry from `sprint-149-known-dead-doc-links.json` in the same commit. ADR-085 did
  (40 → 39). `ADR-066:121` is next (batch B3b).
- **Plain sections run long in B1b** (ten of 13 over the 250 target, all under the 300 cap): rule 6 (keep the
  limits) and the later-record statements push them up. The B1a reviewer ruled word counts not a merge blocker.
- SDD workspace (git-ignored): `.superpowers/sdd/2026-12-03-sprint-149-pr-b-adr-rewrites/` holds the briefs
  (`task-2-common-brief.md`, `task-3-common-addendum.md`, `task-2{a,b,c}-brief.md`, `task-3{a,b,c}-brief.md`),
  reports, review lens and the SDD ledger `progress.md`. For a later batch, copy `task-3-common-addendum.md` to
  `task-N-common-addendum.md`, change its batch labels and add new review lessons; write only new group files.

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

**For Claude (next chat), running Sprint 149 PR B Task 4, batch B2:** "Read CLAUDE.md and
`.claude/handoff/CURRENT_HANDOFF.md`; `git status -sb`, `git fetch origin`, `gh pr list`. On
`feature/sprint-149-adr-rewrites`, run Task 4 of `docs/superpowers/plans/2026-12-03-sprint-149-pr-b-adr-rewrites.md`
(batch B2, 14 ADRs: 004, 010, 102, 103, 013, 003, 006, 074, 007, 099, 100, 101, 005, 008) with
`superpowers:subagent-driven-development`, using the B1a/B1b pattern in *Rulings and lessons*: topical groups, one
implementer and one R10 fidelity review per group, dispatched one at a time. In the SDD workspace, copy
`task-3-common-addendum.md` to `task-4-common-addendum.md`, change its batch labels, and add the B1a and B1b
non-author writing rules. Plan notes: ADR-102 carries the Sprint 147 amendment (BUG-109), which is itself marked
Accepted inside the Implemented record (`ADR-102:117-119`); ADR-103 is Proposed, so its plain words say it is
proposed; ADR-006 and ADR-074 overlap (response format vs error contract), so say how they relate. Checkpoint the
ledger and this handoff after each group. End with a read-only Codex review prompt for B2 that also covers the B1b
fix commit `af8b4554`. No merge, deploy, dependency, demo-host or master operation."

**Then, for Codex, reviewing batch B2 and the B1b fixes (read-only):** the B2 chat writes this prompt. It covers
(a) `af8b4554`, the fixes for the B1b review (ADR-055, 056, 057, 058, 069, 077, 084): each finding resolved, no new
overstatement; and (b) B2's 14 records, checked the way B1b was.
