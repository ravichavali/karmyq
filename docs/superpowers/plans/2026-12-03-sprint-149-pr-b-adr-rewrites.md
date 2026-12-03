# Sprint 149 PR B: Plain-Language Rewrite of the Remaining 92 ADRs — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development
> (recommended) or superpowers:executing-plans to implement this plan task-by-task.
> **Subagent models:** implementers and per-task reviewers run on `sonnet` (`haiku` for a
> one-file mechanical task); only the final whole-branch review runs on `opus`. Pass the
> model on every dispatch; SDD's fix-loop escalation still applies.

**Goal:** Convert the remaining 92 ADRs to the ADR-107 shape (plain words first, trimmed "For builders" part), then
make the format gate cover every ADR.

**Architecture:** No new mechanism. PR A shipped the template, generator split, website display, format gate,
readability check and trim audit; this PR applies the *ADR rewrite procedure* to four batches by website nav group
and retires the gate's `CONVERTED` ratchet.

**Tech Stack:** the canonical stack in `CLAUDE.md` → *System Architecture*. No dependency changes.

**Spec:** [Sprint 149 design](../specs/2026-12-03-sprint-149-plain-language-adrs-design.md).
**Procedure:** *ADR rewrite procedure* (R1–R11) in the
[PR A plan](2026-12-03-sprint-149-pr-a-plain-language-adrs.md), unchanged, except that `PRETRIM` is this PR's
base SHA (Task 1).
**Ledger:** [rewrite ledger](2026-12-03-sprint-149-adr-rewrite-ledger.md) (created in PR A).
**Starts only after PR A has merged and deployed.** **Version:** re-derived from `origin/master` at merge; not
allocated. **Branch:** `feature/sprint-149-adr-rewrites` from `origin/master`.

## Global constraints

- One branch, one PR, one merge (D6). **One chat per batch**; a batch that runs long continues in a fresh chat from
  the handoff checkpoint between its two tasks.
- **Each batch is reviewed before the next starts**: R10's per-task fidelity reviewer, then the non-author agent
  reviews the batch's commits (read-only). The next-chat prompt after each batch is for that reviewer.
- Only `docs/adr/ADR-*.md`, the gate's `CONVERTED` list, regenerated concept JSON, the ledger, the handoff and (in
  Task 9) the docs listed there change. Any other finding goes to `docs/BUGS.md` or `docs/IDEAS.md`, not into this PR.
- No dependency, demo-host or master operation. PR A's post-merge records ride with this PR.

## Review focus

1. Decision fidelity: every decision, number, constraint, amendment, rejected alternative and status survives each
   trim (ledger rows + audit output per ADR).
2. Plain words never overstate status, and say which later ADR changed what.
3. Citations from other docs (`ADR-106 decision 10` ×6, `ADR-103 §1/§2`, `ADR-098 §3`, `ADR-097 §3/§4`,
   `ADR-072 §2`, `ADR-061 §5`, `ADR-060 §6`, `ADR-039 §Phase`, `ADR-059 rules`) still resolve.

---

## File Map

### New files to create
None.

### Existing files to modify
| File | Change |
|------|--------|
| 92 files in `docs/adr/` (lists below) | Plain words + trimmed builders part |
| `apps/landing/tests/regression/sprint-149-adr-format-gate.test.ts` | `CONVERTED` grows per batch; Task 9 replaces it with "every ADR" and deletes the list |
| `apps/landing/src/data/docs/concepts.json`, `apps/landing/src/data/docs/concepts/adr-*.json` | Regenerated (force-added) |
| `docs/superpowers/plans/2026-12-03-sprint-149-adr-rewrite-ledger.md` | One row per ADR |
| `docs/adr/ADR-107-plain-language-decision-records.md`, `docs/adr/README.md` | Task 9: ADR-107 → Implemented |
| `docs/BUGS.md`, `docs/IDEAS.md`, `.claude/handoff/CURRENT_HANDOFF.md` | Records |

### Batches (from `ADR_GROUPS`, `scripts/generate-docs.ts`; word counts on 2026-12-03)

| Task | Batch | ADRs | Words |
|---|---|---|---|
| 2 | B1a Trust & Reputation | 020, 036, 037, 038, 039, 040, 044, 045, 046, 047, 011, 016, 043 | see ledger |
| 3 | B1b Trust & Reputation | 035, 096, 055, 056, 057, 058, 069, 070, 077, 078, 084, 085, 086 | B1 total 22,998 |
| 4 | B2 Foundation | 004, 010, 102, 103, 013, 003, 006, 074, 007, 099, 100, 101, 005, 008 | 14,556 |
| 5 | B3a Community & Scale + Requests | 019, 021, 050, 062, 106, 022, 031, 048, 032, 034, 041, 042 | see ledger |
| 6 | B3b Requests & Matching | 095, 051, 072, 073, 052, 053, 033, 066, 067, 068, 079 | B3 total 26,106 |
| 7 | B4a Infrastructure | 104, 097, 094, 092, 093, 091, 090, 089, 087, 071, 080, 028, 029, 030, 009 | see ledger |
| 8 | B4b Infrastructure | 015, 049, 001, 002, 012, 014, 023, 024, 027, 059, 060, 061, 064, 098 | B4 total 38,874 |

Over 2,000 words: ADR-037 (2,545), ADR-096 (2,091), ADR-099 (2,117), ADR-022 (2,447), ADR-031 (3,943), ADR-032
(2,753), ADR-092 (2,431), ADR-030 (2,016), ADR-024 (2,067), ADR-059 (6,982), ADR-060 (2,629), ADR-098 (2,173).

---

## ⚠️ Critical Implementation Notes (read before Task 2)

From the spec (all 19 apply; these bite hardest in this PR):

4. **`apps/landing/src/data/docs/` is gitignored but tracked** — `git add -f` regenerated concept JSON; restore
   `build.json` churn.
6. **Decision numbers and `§N` markers never change.** See *Review focus* 3 for the cited ones.
7. **ADR filenames and titles never change.**
8. **Anchor links**: re-run the anchor search in Task 9 before declaring the demotion link-safe.
9. **Verify the pre-trim SHA before editing each file** (`git diff --quiet $PRETRIM HEAD -- <file>`).
15. **Plain words must not overstate status.** Many ADRs here are "Accepted" with partial implementation, or are
    partly replaced (e.g. ADR-008 is "Superseded by ADR-005": its plain words are one paragraph saying what
    replaced it and why).
16. **License gate**: ADR-092 (AGPL licensing) and any plain words mentioning licensing — run
    `tests/regression/sprint-123-license-consistency-gate.test.ts` after B4a.

Additional for PR B:

20. **ADR-059 (6,982 words)** is mostly audit evidence and exemption history. Trim to the rules and their reasons;
    keep every numbered rule and the exemption policy; move evidence behind the pre-trim link. Its plain words
    explain to a non-engineer why a dependency with a known security hole blocks a release.
21. **Metadata format drift is out of scope.** Seven ADRs write `**Status:**` (colon inside the bold) instead of
    `**Status**:` (071, 072, 073, 074, 080, 097, 098); `extractAdrStatus` parses both, and all 104 statuses parsed
    on 2026-12-03 (64 Implemented, 36 Accepted, 3 Proposed, 1 Superseded). Leave the variants as they are; record
    any status or index mismatch found while reading in the ledger and in `docs/IDEAS.md` under Knowledge graph
    Sprint A (taxonomy). Never change a status value in a trim.

---

## Task 1: Branch, base SHA and baseline

- [ ] Confirm PR A merged and deployed (`gh pr list --state merged`, the archive's post-merge record). Then
  `git fetch origin && git switch -c feature/sprint-149-adr-rewrites origin/master`.
- [ ] `PRETRIM=$(git rev-parse origin/master)` (full SHA). Record it in the handoff and the ledger header. It is the
  SHA every pre-trim note in this PR links to.
- [ ] Confirm the PR A tooling exists: `scripts/adr-trim-audit.js`, `scripts/readability-check.js`,
  `apps/landing/tests/regression/sprint-149-adr-format-gate.test.ts` with 12 entries in `CONVERTED`, and the ledger.
- [ ] Baseline: `npm test; echo "exit=$?"`; restore landing-docs churn.

## Task 2: Batch B1a — Trust & Reputation, first 13

**Files:** ADR-020, 036, 037, 038, 039, 040, 044, 045, 046, 047, 011, 016, 043; `CONVERTED`; JSON; ledger.

- [ ] R1–R9 per ADR; R10 fidelity review of the batch; R11 commits (≤4 ADRs each).
- [ ] Verify: `cd apps/landing && npx jest tests/regression/sprint-149-adr-format-gate.test.ts && cd ../../tests && npx jest regression/doc-context-drift-gate.test.ts unit/sprint-149-adr-trim-audit.test.ts`.
- [ ] Checkpoint: handoff task table (task, state, SHA, evidence).

## Task 3: Batch B1b — Trust & Reputation, last 13

**Files:** ADR-035, 096, 055, 056, 057, 058, 069, 070, 077, 078, 084, 085, 086.

- [ ] As Task 2. ADR-055 carries two amendments (Sprint 142 proportional ratification, `max(3, ceil(E / 5))`;
  Sprint 143 nomination lifecycle and member rejoin; `ADR-055:8,14-17,46`): its plain words state the current
  rules. ADR-056/069/070 together explain fading and forgetting: keep their plain words consistent.
- [ ] Verify as Task 2. Checkpoint. **Next-chat prompt: non-author review of B1 (Tasks 2–3), read-only.**

## Task 4: Batch B2 — Foundation

**Files:** ADR-004, 010, 102, 103, 013, 003, 006, 074, 007, 099, 100, 101, 005, 008.

- [ ] As Task 2. ADR-102 carries the Sprint 147 amendment (BUG-109); ADR-103 is Proposed, so its plain words say
  it is proposed; ADR-006 and ADR-074 overlap (response format vs error contract): say how they relate.
- [ ] Verify; checkpoint. **Next-chat prompt: non-author review of B2.**

## Task 5: Batch B3a — Community & Scale + Requests, first 12

**Files:** ADR-019, 021, 050, 062, 106, 022, 031, 048, 032, 034, 041, 042.

- [ ] As Task 2. ADR-106 decision 10 (retired by the Sprint 147 amendment, BUG-107) is cited six times: keep the
  number and its retired status. ADR-031 (3,943 words) and ADR-022 (2,447) are feed designs; whether ADR-053,
  ADR-066 or ADR-071 later changed them is **UNVERIFIED** (ADR-066 only lists ADR-031 under related, "where present",
  `ADR-066:121`). R2 settles it before the plain words say anything about it.
- [ ] Verify; checkpoint.

## Task 6: Batch B3b — Requests & Matching, last 11

**Files:** ADR-095, 051, 072, 073, 052, 053, 033, 066, 067, 068, 079.

- [ ] As Task 2. ADR-072 §2 is cited: keep `§2`.
- [ ] Verify; checkpoint. **Next-chat prompt: non-author review of B3 (Tasks 5–6).**

## Task 7: Batch B4a — Infrastructure, first 15

**Files:** ADR-104, 097, 094, 092, 093, 091, 090, 089, 087, 071, 080, 028, 029, 030, 009.

- [ ] As Task 2. Plain words for process ADRs (104, 097, 091, 089, 087, 029) are for contributors and say so.
  ADR-097 §3/§4 are cited: keep them. After ADR-092:
  `cd tests && npx jest regression/sprint-123-license-consistency-gate.test.ts`.
- [ ] Verify; checkpoint.

## Task 8: Batch B4b — Infrastructure, last 14

**Files:** ADR-015, 049, 001, 002, 012, 014, 023, 024, 027, 059, 060, 061, 064, 098.

- [ ] As Task 2, with Critical note 20 for ADR-059. ADR-060 §6, ADR-061 §5 and ADR-098 §3 are cited: keep them.
- [ ] Verify; checkpoint. **Next-chat prompt: non-author review of B4 (Tasks 7–8).**

## Task 9: Every ADR is gated; ADR-107 implemented

**Files:** `apps/landing/tests/regression/sprint-149-adr-format-gate.test.ts`, `docs/adr/ADR-107-plain-language-decision-records.md`,
`docs/adr/README.md`, `docs/IDEAS.md`, `docs/BUGS.md` (only if a finding needs logging),
`apps/landing/src/app/docs/concepts/page.tsx` (intro copy).

- [ ] Replace the in-scope rule with "every `docs/adr/ADR-*.md`" and delete `CONVERTED`. Keep the fixtures. Add a
  case asserting the in-scope count equals the number of ADR files (live `readdirSync`, never a literal).
- [ ] Anchor re-check:
  `git ls-files | grep -v '^apps/landing/src/data/docs/' | xargs grep -hoE 'ADR-[0-9]{3}[A-Za-z0-9_-]*\.md#[A-Za-z0-9_-]+'`
  → expect none; fix any found.
- [ ] Citation re-check: each citation in *Review focus* 3 still names an existing number or `§` in its ADR.
- [ ] ADR-107 → **Implemented** (note: all 104 converted, Sprint 149 PR B); README index line likewise.
- [ ] Concepts index intro copy (`apps/landing/src/app/docs/concepts/page.tsx`): PR A said the rewrite is "in
  progress" so the site never overstated what was live (PR A ruling T5-b). Now that every record is converted, say
  that every record opens in plain words, with the full technical record one click away at the bottom of each page.
  ≤60 words; ADR-107 decision 3 writing rule.
- [ ] `npm run docs:readability -- docs/adr`: record the remaining advisory count in the ledger.
- [ ] Verify: format gate + drift gate; `npm run feedback:check` after staging.

## Task 10: SDLC quality gates (mandatory)

- [ ] **Testing** — `npm test; echo "exit=$?"` → 0; the format gate covers all ADRs. Verification: exit 0 recorded
  with the SHA.
- [ ] **`/simplify`** on the branch diff (docs: look for repeated boilerplate across plain sections and duplicate
  explanations between related ADRs). Verification: findings applied or dismissed in writing.
- [ ] **`/code-review medium`** on the branch diff (prose-only PR; correctness = decision fidelity). Verification:
  findings resolved.
- [ ] **`/security-review`** on the branch diff (published content: no secrets, hostnames, credentials or
  private data surfaced by trims or plain words). Verification: findings resolved.
- [ ] **process-reviewer** once on the full diff.

## Task 11: Final verification and PR

- [ ] `/pre-commit-check`; restore regenerated-docs churn and re-run if that alone failed it.
- [ ] Reconcile the handoff; push with hooks; open the PR with the batch list, the ledger link, PR A's post-merge
  records named as bundled, and the validation ledger. Stop after the PR is open.

## Task 12: Merge and deploy (later ship chat; `/deploy` skill)

- [ ] Re-derive the version; authorized merge; CI/CD to Deploy to Demo success.
- [ ] Live check: three ADRs from different batches on karmyq.org show plain words and a closed "For builders";
  the concepts index shows no `**Status**` descriptions; master CodeQL alerts read.
- [ ] Archive the sprint handoff (`handoff` skill); update `docs/IDEAS.md` sequence (Sprint 149 complete).
