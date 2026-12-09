# Sprint 149 PR B — Plain-Language Rewrite of the Remaining 92 ADRs — SHIPPED v11.123.0

**Archived**: 2026-12-08 by Claude, as orchestrator. **Outcome**: **Sprint 149 is complete**. PR A shipped as
v11.122.0 and PR B as v11.123.0. *Sprint 149 closeout* at the end of this file is the final record, and it
supersedes the pending text in the snapshot below ("closeout/archive remains", *Next step*, *Next-chat prompt*).

**Date**: 2026-12-08
**Outcome so far**: **PR A shipped as v11.122.0** (#347, merge `f32086f3`, deploy-verified 2026-12-04). Its handoff,
rulings and post-merge evidence are archived in
[`archive/2026-12-04-sprint-149-pr-a-plain-language-adrs-SHIPPED-v11.122.0.md`](archive/2026-12-04-sprint-149-pr-a-plain-language-adrs-SHIPPED-v11.122.0.md).
PR B's implementation and reviews are finished: Task 1 and Task 2 (batch B1a, 13 ADRs) are done, and B1a's non-author (Codex)
review is answered (3 Important fixed in `6276855d`). Task 3 (batch B1b, 13 ADRs) is done on the branch, and its
non-author (Codex) review is answered (5 Important + 4 Minors fixed in `af8b4554`). Task 4 (batch B2, 14 ADRs) is
done on the branch, and its non-author (Codex) review, which also confirmed the `af8b4554` fixes, is answered
(4 Important fixed in `16f1e774`, dispositions `3d7de690`). Task 5 (batch B3a, 12 ADRs) is done on the branch
(records `52d2962a`), and its non-author (Codex) review, which also confirmed the `16f1e774` fixes, is answered
(2 Important + 3 Minors fixed in `8811dffb` and `8f69c015`, dispositions in the ledger). Task 6 (batch B3b, 11 ADRs) is done on the
branch (records `04764c27`), so 76 of 105 records are converted (`CONVERTED` = 75, plus ADR-107). Its non-author
(Codex) review, which also approved the B3a fixes `8811dffb` and `8f69c015`, is answered: no Critical or Important;
1 new Minor + 6 deferred Minors fixed in `9a295076`, dispositions in the ledger. Task 7 (batch B4a, 15 ADRs) is
done on the branch (records `53ae5714`), so 91 of 105 records are converted (`CONVERTED` = 90, plus ADR-107). Its
non-author (Codex) review, which also approved the B3b fixes in `9a295076`, is answered: 1 Important (ADR-030) fixed
in `6312e318`, dispositions in the ledger; Codex approved that fix at `3c14aaf4`. Task 8 (batch B4b, 14 ADRs) is
done on the branch (records `b22dda33`), so all 105 records are converted (`CONVERTED` = 104, plus ADR-107). Its
non-author (Codex) review, which also approved the ADR-091 fix `f4c092d9`, is answered: no Critical or Important;
4 Minors fixed in `f9da9c25`, dispositions in the ledger. Task 9 is done on the branch: the format gate covers every
ADR, with `CONVERTED` retired (`e4dd521e`), and ADR-107 is Implemented (`e6b748cd`). Task 10 (the SDLC gates on the
full branch diff) is done: `npm test` exit 0, `/simplify` fixes in `5db53669`, `/code-review medium` (no Important)
fixes in `49c1a71d`, `/security-review` no findings, process-reviewer PASS at `bd51a725`. Every finding and disposition is in the
ledger's Task 10 note. Task 11 is done: `bash scripts/pre-commit-check.sh` exited 0 at `2507031e` on a clean tree,
and `3cd005fd` was pushed with hooks and opened as **PR #349** against `master`. The PR's non-author (Codex) review at
`3cd005fd` found no Critical, Important or new Minor, approved the Task 10 fixes and the eight `/simplify`
dismissals, and is recorded in the ledger (PR B review note). **PR #349 is deployed and verified as v11.123.0,
merge `ec1942b8`. Task 12's deployment and live checks passed; Claude's sprint closeout/archive remains.**

> The handoff carries **state between sessions**. It is branch-local, so it can reserve nothing; see
> `.claude/handoff/README.md` → *Parallel development rules* for how contended resources are allocated.

**Sprint goal:** every Karmyq decision record opens in plain words anyone can read; the technical part is trimmed
and folded behind "For builders" on karmyq.org; new records can't ship without the plain part. PR A converted 12
ADRs plus ADR-107 (13 of 105) and shipped the tooling; PR B converts the other 92 and gates every ADR.

---

## Quick Start

1. Read this handoff and [claude.md](../../claude.md). Confirm live state: `git status -sb`, `git fetch origin`,
   `gh pr list`, `git log --oneline origin/master -3`.
2. Local follow-up branch: **`agent/codex/sprint-149-deploy-records`**, cut from fetched master `ec1942b8` after
   PR #349 merged. It holds post-merge records for the next product PR; do not push a docs-only release or master.
3. Plan: [`docs/superpowers/plans/2026-12-03-sprint-149-pr-b-adr-rewrites.md`](../../docs/superpowers/plans/2026-12-03-sprint-149-pr-b-adr-rewrites.md).
   Procedure R1–R11 lives in the PR A plan; the ledger is
   [`2026-12-03-sprint-149-adr-rewrite-ledger.md`](../../docs/superpowers/plans/2026-12-03-sprint-149-adr-rewrite-ledger.md).
4. Deployment is verified on merge SHA `ec1942b87fd3bcc1278ef2e6367c5f2e54368c47`, CI/CD run **48191184716**.
   Re-read that run before the remaining closeout; do not merge or redeploy PR #349 again.
5. Checkpoint post-merge evidence here; keep the follow-up tree clean with a local commit for the next PR.

**Next step**: **Claude's sprint closeout/archive**, using this local post-merge records branch as the starting
point for the next product PR. Deployment and live checks are verified below. Re-read CI/CD 48191184716 and master
state, declare sprint completion as orchestrator, archive this handoff and update the IDEAS sequence. These records
ride with the next product PR; no separate docs-only deployment. No merge or deploy permission is pending for #349.

**Live state (2026-12-08, after the authorized admin merge):** **PR #349 is MERGED** as
`ec1942b87fd3bcc1278ef2e6367c5f2e54368c47`, v11.123.0, at 2026-12-08T23:54:54Z. The maintainer explicitly said
"I authorize admin merge" for head `e1b089845db051f4949297491c3eccffbfa4ad13`. Codex rechecked the clean tree,
unchanged master `f32086f3`, no master deploy in flight and all head checks, then ran one matched-head admin
squash-merge. Release-head [CI/CD 48188863017](https://github.com/ravichavali/karmyq/actions/runs/48188863017)
succeeded with 14 jobs (13 passed, Deploy to Demo skipped); required pre-push tests passed 27/27. The post-merge
[CI/CD 48191184716](https://github.com/ravichavali/karmyq/actions/runs/48191184716) **succeeded, 14/14 jobs** on
the merge SHA, including Deploy to Demo and nine service health checks. Public live checks also passed (evidence
below, 2026-12-08 PT). Master's alert baseline remains the existing medium #680, with no open critical/high.
PR #348 remains open. `PRETRIM` remains `f32086f356330aef0b47aa94174efcb13e92f227` (PR A).

---

## Task status

| PR | Task | State | Evidence |
|---|---|---|---|
| PR A | 1–15 | **shipped v11.122.0** | See the archive. Deploy run 47413018980 attempt 2, 14/14; BUG-054, BUG-114 and BUG-115 deploy-verified |
| PR B | branch + PR A post-merge records | done on this branch | `docs/BUGS.md` (BUG-054/114/115 FIXED, with deploy proofs), `docs/IDEAS.md` (CodeQL #680/#681 follow-up), handoff archived |
| PR B | 1 — branch, base SHA, baseline | **done** 2026-12-04 | `PRETRIM` `f32086f3…` in the ledger header (PR A rows keep `d800110c`); tooling present (`adr-trim-audit.js`, `readability-check.js`, format gate with 12 `CONVERTED`, ledger); `npm test` exit 0 at `ad751c66` (27/27 Turbo tasks, 25 cached), no landing-docs churn |
| PR B | 2 — batch B1a (ADR-037, 040, 043, 045, 011, 039, 046, 047, 016, 020, 036, 038, 044) | **done** 2026-12-04; **Codex review answered** | Task 1 `a02b9728`; group 2a `bcc22686` + ledger `622a684f`; 2b `5b6957f8` + `1fc3490c`; 2c `0cc326a2`, `cebb9033` + `6e45946d`; R10 fix `6ff3a9a0`; IDEAS `1273a452`. Codex review at `72cb523a`: 3 Important (ADR-036 public karma vs ADR-082; ADR-046 opt-in vs ADR-047's on-by-default; ADR-039 karma as a trust input vs ADR-037/043) + 3 before-merge Minors (ADR-016 Phase 1 tense; ADR-039 "still open" and 0.1 floor), all verified and fixed in `6276855d`; dispositions + IDEAS qualifications `f60df2e8`. After the fix: format gate + doc-links 89 passed, drift + trim-audit unit 71 passed, audit none missing ×4, readability clean ×4. Five Minors not before merge, by the reviewer's disposition (ledger) |
| PR B | 3 — batch B1b (ADR-035, 096, 055, 057, 058, 056, 069, 070, 077, 078, 084, 085, 086) | **done** 2026-12-04; **Codex review answered** | Group 3a `29d024f3`, `c41cc110` + ledger `efa6a626`, R10 fix `a131863e` + `34e87fb8`; 3b `1241d573` + `61fd058b`, fix `792114dc` + `2f406286`; 3c `9076ca71`, `9ec22d8c` + `b06b009a`, fix `13008f2e` + `95a8aa76`; verdicts, summary + IDEAS `2389d225`. 7 Important found by R10 (2 + 1 + 4 raised from Minor), all fixed and re-reviewed. Controller re-verified: audit none missing ×13, readability clean ×13, ledger word counts match, `CONVERTED` = 38, format gate + doc-links 102 passed, drift + trim-audit + license gate 98 passed. `bash scripts/pre-commit-check.sh` exit 0 at `2389d225` (silent success; the first run passed `npm test` and failed only on `build.json` churn, restored). ADR-085 dead link fixed (fixture 40 → 39). Codex review at `cbccc746` (B1a fixes confirmed resolved): 5 Important (ADR-055 two amendment guarantees trimmed; ADR-058 per-member consent overstated; ADR-077 missed ADR-085's live-edge paths; ADR-084 Accepted view stated as available; ADR-056 bond inputs too narrow) + 4 before-merge Minors (ADR-057/058 name ADR-102; ADR-056 cutoff defined; ADR-069 message backstop), all verified and fixed inline in `af8b4554` (plus ADR-084 naming ADR-085, same defect); ledger dispositions `88358293`. After the fix: audit none missing ×7, readability clean ×7, all plain sections ≤ 295 words, format gate + doc-links 102 passed, drift + trim-audit + license gate 98 passed. Six Minors not before merge, by the reviewer's disposition (ledger) |
| PR B | 4 — batch B2 (ADR-004, 010, 102, 103, 013, 003, 006, 074, 007, 099, 100, 101, 005, 008) | **done** 2026-12-04; **Codex review answered** | Three groups (4a access and identity: 003, 010, 102, 103; 4b services, events and API contracts: 004, 101, 013, 006, 074; 4c requests, skills and the dashboard: 007, 099, 100, 005, 008). 4a `e8f89948`, `5de80ed6` + ledger `b689faaf`, fix `f7df092a` + `280e0a41`; 4b `72d2cc98`, `45b8eac9` + `b0d2b7d3`, fix `a39a86e0` + `de688edd`; 4c `56f233ee`, `cd5b7195` + `b400f171`, fix `f06d32ff` + `23ca2139`, round 2 `02a6b2e6` + `6bc47913`; ADR-103 punctuation + IDEAS `8a893037`; verdicts, summary and deferred Minors `dbdbd0aa`. R10 (opus) found 14 Important (5 + 6 + 3) and 21 Minors raised to Important (7 + 8 + 6), all fixed and re-reviewed clean (4c needed two rounds). Controller re-verified at `8a893037`: ledger counts match ×14, audit none missing ×14, readability clean ×14, no code in plain words, `CONVERTED` = 52, format gate + doc-links 116 passed, drift + trim-audit + license gate 98 passed, `bash scripts/pre-commit-check.sh` exit 0 (second run; the first passed `npm test` and failed only on `build.json` churn, restored). IDEAS logs four B2 source errors, including ADR-103's stale Proposed status (`docs/BUGS.md:2733,2753` say it shipped in v11.113.0). Codex review at `bb76ec33` (B1b fixes in `af8b4554` confirmed resolved): no Critical; 4 Important (ADR-077's `af8b4554` fix overstated, since ADR-085 keeps a union of live edges across communities; ADR-007 missed ADR-032's database-driven forms and hybrid validation; ADR-007's builders trim cut the 0–100% match score, subscriptions and interest filtering, and badge thresholds; ADR-003's Alternative 3 is a single-community system, a deferred Minor raised), all verified and fixed inline in `16f1e774`, plus a controller addition of the same defect (ADR-030's community-defined request types change ADR-007). Ledger dispositions and IDEAS (ADR-032's Status says Accepted, its text and the index say deployed) in `3d7de690`. After the fix: audit none missing ×3, readability clean ×3, plain counts 259/296/294, format gate + doc-links 116 passed, drift + trim-audit + license gate 98 passed. The other deferred Minors do not block merge (the reviewer's disposition) |
| PR B | 5 — batch B3a (ADR-019, 021, 050, 062, 106, 022, 031, 048, 032, 034, 041, 042) | **done** 2026-12-05; **Codex review answered** | Three groups (5a trust paths and communities: 019, 021, 034 \| 050, 062, 106; 5b the feed: 022, 031, 048; 5c request forms and providers: 032, 041, 042). **5a done**: `84624394`, `1d3ad9b8` + ledger `adc4f9fd`; R10 (opus) found 6 Important + 1 confirmed cannot-verify (ADR-030/047 hop setting on ADR-021's subject), all 11 Minors raised; four fix rounds (`0b8434b2`, `ea41576a` + `3a53463a`, `71c45706`; `55455e6d` + `81a2966d`; `50d4d88d` + `24b03687`; `d3d9c0ed` + `a2a3794a`), re-reviewed on opus (ruling R-23), clean after round 4. Most churn came from cuts made to fit the 300-word cap; addendum rules 29–33 now carry those lessons. **5b done**: `f1151b8a` + ledger `276a2d5b`; R10 (opus) found the builders parts faithful and 8 Important in the plain words (ADR-018's 2026-03-04 update and the ADR-034/085 path rebuilds missed; overstated defaults and display), all 13 Minors raised; three fix rounds (`0382c65a` + `201832b3`; `22625b04` + `b871930d`; `637e15d7` + `c1d23109`), the last two with controller-written replacements measured by the format gate's own word count; clean after round 3 with Minors deferred in the SDD ledger. Addendum rules 34–35 added. **5c done**: `63553a30` + ledger `eeac6776`; R10 (opus) found the builders trims faithful and 6 Important (ADR-042's status-less amendment stated as in force; ADR-102/105 missed on the provider backfill; ADR-082's "opted-in" dropped; ADR-041 "standing"/"reach" undefined and ADR-073 undated; a stray `#---` from an unrecorded cut); two fix rounds (`8c074f4e` + `d3741ec1`; `81a0368c` + `83c76eed`), clean. **Batch end** (`52d2962a`): controller re-verify at `83c76eed` (audit none missing ×12, readability clean ×11 plus one deferred warn-only, gate word counts 278–297, `CONVERTED` = 64, gates exit 0; `pre-commit-check` exit 0 after restoring `build.json`); final R10 verdict cells; *Batch B3a* source errors in `docs/IDEAS.md`. **Codex review** at `1eb71528`: the `16f1e774` B2 fixes are resolved, with no new regression. No Critical. 2 Important (ADR-021 applied ADR-085's live-connection rule to all paths, but `ADR-085:90-94` keeps the shared-community and invitation fallbacks; ADR-031 named ADR-082's hidden score but not requester trust leaving the ranking, `ADR-031:9-13`, `requests.ts:127,736`) and 3 deferred Minors ruled fix-now (ADR-031 "trust network" defined, "out of 100"; ADR-048:17 shortened), all verified and fixed inline in `8811dffb`. `8f69c015` restores ADR-031's "the record says" (rule 29). The other three deferred Minors were left by the reviewer's ruling. After the fix: audit none missing ×3, readability clean ×3, gate counts 295/300 (the cap)/294, format gate + doc-links 128 passed, drift + trim-audit + license gate 98 passed. Dispositions in the ledger |
| PR B | 6 — batch B3b (ADR-095, 051, 072, 073, 052, 053, 033, 066, 067, 068, 079) | **done** 2026-12-05; **Codex review answered** 2026-12-06 | Three groups (ruling R-26): 6a the feed and request vocabulary (053, 066, 067, 033); 6b dibs and providers (051, 072, 073, 095); 6c community page, design system and security (068, 079, 052). **6a done**: `5ef17109` + ledger `ae613abc`; R10 (opus) found the builders faithful and 8 Important in the plain words (texture placed on Dashboard Home; principle 1 widened; ADR-053 listed as later in ADR-066 though earlier; ADR-082's ranking change half-stated; undefined terms), 11 Minors raised; two fix rounds with controller-written replacements (`1f222589` + `f53b96e5`; `6efaeb10` + `c51073f0`), clean. ADR-066's dead link fixed (fixture 39 → 38). Gate counts 292/295/267/244. **6b done**: `92c371d0` + ledger `de67611f`; R10 (opus) found the builders lossless and 9 Important (the 50 default and real scores widened to providers; ADR-085's connection rule missed in ADR-051/072; a misread ADR-099 line from the controller's own brief lead; ADR-072's status-less addendum stated as live; an earlier record listed as later; ADR-095's member condition dropped); one fix round with controller-written replacements (`280fe185` + `ea3bbfc6`), clean, plus the maintainer's point that ADR-095's plain words say it narrows ADR-041. Gate counts 294/291/274/277; the re-review's N1 (ADR-095) and an ADR-051 polish were applied by the controller in `7068d191` (gate 278/294), not re-reviewed by R10. **6c done**: `b7582ef4` + ledger `9e504262`; R10 (opus) found the builders faithful and 6 Important (ADR-079's Direction B stated as built, from the controller's own brief lead, and its status unattributed; ADR-052's unsupported refresh-token lifetime, ADR-082's members-only, five-member rule for a community's trust total missed, ADR-102 not named (rule 13), two undefined terms), 4 Minors raised; one fix round with controller-written replacements (`78bf7769` + `51bba3cd`), clean. Gate counts 295/264/293. **Batch end** (`04764c27`): controller re-verify at `7068d191` (audit none missing ×11, readability clean ×11, gate counts 244–295, `CONVERTED` = 75, dead-link fixture 38, format gate + doc-links 139 passed, drift + trim-audit + license gate 98 passed; `bash scripts/pre-commit-check.sh` exit 0 at `04764c27` with this handoff staged, third run, silent success. The first run passed `npm test` and failed only on `build.json` churn plus this handoff edited mid-run; the second refused the unstaged handoff); final R10 verdict cells; *Batch B3b* source errors in `docs/IDEAS.md`. **Codex review** at `30d3613e`: no Critical or Important. It approved `8811dffb`, `8f69c015` and both `7068d191` phrases, and approved 033, 067, 073, 079 and 095; the other six were faithful with Minors. One new Minor: five plain sections said ADR-099 excludes "asks sent to one person", but its target is a person or a community (`ADR-099:74,82`); they now say "private asks to borrow listed items". The reviewer ruled six deferred Minors fix-now (ADR-051's ADR-072 line names the neighbour/provider wording and checks; ADR-068 "the community feed"; ADR-052 "then in place", "protect accounts and personal data", "calls this acceptable", "cleanup service") and four left. All were verified with `review-response` and fixed inline in `9a295076`. After the fix: audit none missing ×6, readability clean ×6, gate counts 292–299, format gate + doc-links 139 passed, drift + trim-audit + license gate 98 passed. `bash scripts/pre-commit-check.sh` exited 0 at `9a295076`, with the ledger and this handoff staged. That was the second run; the first passed `npm test` and failed only on `build.json` churn, which was restored. Dispositions are in the ledger |
| PR B | 7 — batch B4a (ADR-104, 097, 094, 092, 093, 091, 090, 089, 087, 071, 080, 028, 029, 030, 009) | **done** 2026-12-07; **Codex review answered** 2026-12-07 | Four groups (ruling R-31): 7a build, test and runtime toolchain (028, 029, 089, 090); 7b services, community configuration and data lifecycle (009, 030, 071, 080); 7c the database seed, verification and the Sprint 123 audit (087, 091, 092, 093); 7d exemption registries, the knowledge registry and agent process (094, 097, 104). **7a done**: `840ea732` + ledger `c47793ff`; R10 (opus) found the procedure and lead searches sound and 4 Important (ADR-089's builders rewrite dropped the jest-toolchain gate's roster check, rule 8; ADR-090's gate described wider than decision 4; ADR-029 overstated what ADR-088 fixed; ADR-028 undefined terms), 5 Minors raised; two fix rounds with controller-written pairs (`28e47bca` + `92079012`; `6b0f7e91` + `2c4a48ef`), clean. Gate counts 260/290/250/288; ADR-029's audit lists 6 File Changes ids, folded with behavior kept (R10: safe). **7b done**: the sonnet implementer stopped on the weekly model limit with uncommitted edits (ruling R-32: opus implementers while sonnet is limited); an opus takeover committed `f165f938` + ledger `57dfd373`. R10 (opus) found builders fidelity clean in all four and 1 Important (ADR-030's ADR-055 line picked one side of ADR-055's self-contradicting founder/settings rule and omitted the end of founder privilege), 7 Minors raised; three fix rounds with controller-written pairs (`41b3134f` + `5c97b627`; `e408441f` + `9265af15`, which restored an ADR-047 qualifier a controller cut had dropped against rule 29; `955fbafc` + `fceeae8e`), clean. Gate counts 288/295/262/261 (ruling R-33: a fix round may land at 295 or less). One Minor deferred: ADR-009 could name ADR-069's retirement of the older 30-day cleanup job (no room under the cap). **7c done** (opus implementer, R-32): `960e0a29` + ledger `4a585ef0`; builders parts unchanged apart from heading demotion (ADR-092's D7-D11, D13, audit 2.1-2.3, F1-F3, provenance and seven UNVERIFIED claims verified intact); license gate 27/27 after the ADR commit. R10 (opus) approved ADR-087, 091 and 093 and found 2 Important in ADR-092's plain words (the D13 sentence unattributed, rule 5; "package files" undefined, rule 40), 4 Minors raised; one fix round with controller-written pairs (`d6e69dd8` + `bfa1977e`), clean. Gate counts 289/290/290/290. **7d done** (opus): `b90056e1` + ledger `e6202c8b`; builders parts byte-identical apart from heading demotion (ADR-097 §3/§4 intact; ADR-059's Sprint 125 and 133 amendments credited, each attributed). R10 (opus; stopped once on the 5-hour usage limit and resumed) approved ADR-094 and 104 and found 1 Important (ADR-097's rule 6 said "in the project's history"; the record requires files git tracks now), 9 Minors raised; one fix round (`605779f8` + `c343625c`), clean. Gate counts 290/290/290. **Batch end**: controller re-verify on all 15 (audit none missing except ADR-029's 6 and ADR-030's 4 R10-approved folds; readability clean; gate counts 250-295; `CONVERTED` = 90; landing 154 + tests 98 incl. the license gate, exit 0; `pre-commit-check.sh` exit 0); records `53ae5714` (R10 cells, ADR-029's round-2 note, IDEAS *Batch B4a*). **Codex review** at `53f7aa31`: it approved `9a295076` and the *Batch B4a* IDEAS claims. It found no Critical and no new Minor, and approved 14 of 15 records. 1 Important: ADR-030's 7b builders trim had cut four bullets of UI behavior as "display-only", which rule 26 forbids. They are help text for complex fields, a template preview with key settings highlighted, community cards showing config previews and expandable config details (`f32086f3` lines 216, 254, 280-281). Verified with `review-response` and restored verbatim in `6312e318`. The edit-mode bullet stays cut, since `ADR-030:226` keeps both modes. The deferred ADR-009 Minor stays, by the reviewer's ruling. After the fix: plain section unchanged (gate 295), trim audit the same 4 R10-approved ids, readability clean, format gate + doc-links 154 passed, drift + trim-audit + license gate 98 passed. `bash scripts/pre-commit-check.sh` exited 0 at `6312e318`, with the ledger and this handoff staged. That was the second run; the first passed `npm test` and failed only on `build.json` churn, which was restored. `npm run feedback:check`: no updates needed. Dispositions are in the ledger |
| PR B | 8 — batch B4b (ADR-015, 049, 001, 002, 012, 014, 023, 024, 027, 059, 060, 061, 064, 098) | **done** 2026-12-07; **Codex review answered** 2026-12-08 | Five groups (ruling R-34, amended: ADR-059 gets its own group): 8a location, real-time and observability (001, 002, 012 \| 015, 049); 8b testing, simulation, infrastructure and images (014, 024, 023, 027); 8c request identity and proxies (064, 098); 8d the dependency security gate (059); 8e code scanning and supply chain (060, 061). Pre-flight and rulings R-34 to R-37 in the SDD ledger; addendum `task-8-common-addendum.md` carries rules 1–46 (42 from the B4a non-author review, 43–46 the 7b–7d lessons). **8a done** (opus implementer, R-32): `73f60a4e`, `9d548d66` + ledger `ba371169`; builders parts verbatim (headings demoted only). R10 (opus) approved 001, 002 and 012 and found 2 Important (ADR-015's line on ADR-049's reference number wider than ADR-049, an R-25 defect; ADR-049's "no other later record" after an unchanged-it record, rule 17), 7 Minors raised; one fix round with controller-written pairs (`559db83c` + `b6e67174`), clean. Gate counts 285/293/294/294/285. **8b done** (opus implementer): `362f8e08` + ledger `5d8f451b`; builders parts verbatim (headings demoted; ADR-024's two in-body `---` rules dropped). R10 (opus) approved ADR-027 and found 5 Important (ADR-014's closing line disproved by ADR-088/061/090, rule 17; ADR-014's ADR-029 line wider than ADR-029's "every service and app"; ADR-024 missed ADR-055's deployed Sprint 142 amendment keeping simulated nomination and ratification disabled; ADR-024's undefined "weight of zero"; ADR-023's "members see no change" against its own brief-outage cost), 5 Minors raised, m-4 deferred (no room); one fix round with controller-written pairs (`846a4413` + `561f5320`), clean. Gate counts 293/294/287/294. **8c done** (opus implementer): `0b93c5bf` (with the R-35 fixture fix, 38 → 37 entries) + ledger `8e92e68e`; ADR-098 lost one repeated Context sentence, otherwise headings demoted only; §1–§4 kept. R10 (opus) approved ADR-064 and found 1 Important (ADR-098's "the record makes limits safe", a present effect for a Proposed record, rule 11), 4 Minors raised; one fix round (`a7ab82de` + `68b9e481`), clean; one ledger-note citation Minor deferred to the batch-end records commit. Gate counts 288/293. **8d done** (opus implementer; stopped once at the 5-hour usage limit and resumed): `50f2a5b9` + ledger `8dca9b59`. Light trim by R-36's keep-list (6,982 → 7,051 words with the plain words): R10 judged all 10 removed blocks evidence or separators and the depth not a defect; all 14 amendment headings and 12 Status lines verbatim; outside citations resolve. R10 approved with 3 optional Minors, raised by ruling (ADR-059's plain words are the plan's non-engineer explanation); one fix round plus a readability amendment (`a6a9d7d2`, `3983ab6d`, `a08085f3`, `a5ee51be`), clean; one optional Minor in a controller offset deferred to the Codex review. Gate count 293. **8e done** (opus
implementer): `c490bea1` + ledger `2d93020e`; builders parts headings demoted only (ADR-060 §6, §6b, §6c and ADR-061
§5 kept with their numbers). R10 (opus) approved ADR-060 with 3 Minors and found 1 Important in ADR-061 ("ready-made
steps from other publishers … are pinned" was wider than §6, which leaves GitHub's own steps on tags,
`ADR-061:78`). It also found ADR-091's plain words, a B4a record, wider than the record ("could never block one";
`ADR-091:58`, `ADR-060:142`), fixed in the same round by ruling, since ADR-091 is in this unmerged PR. One fix round
(`f4c092d9` + `509e99ef`), clean. Gate counts 295/291, ADR-091 292. **Batch end**: controller re-verify at
`509e99ef` (trim audit none missing ×14; readability clean ×14; gate counts 285–295; pre-trim note ×14;
`CONVERTED` = 104, no duplicates; dead-link fixture 37; format gate + doc-links 168 passed, drift + trim-audit +
license gate 98 passed, exit 0); records `b22dda33` (R10 cells, three deferred ledger-note fixes, *Batch B4b* in
`docs/IDEAS.md` with 11 items). `bash scripts/pre-commit-check.sh` exited 0 on the second run; the first passed
`npm test` and failed only on `build.json` churn, which was restored. **Codex review** at `1b2b7037`: no Critical or
Important. It approved `f4c092d9` and 12 of the 15 records (ADR-091 included); 024, 027 and 059 were faithful with
four Minors, all ruled fix-now. The *Batch B4b* IDEAS claims check out, and the dead-link fixture holds 37. Verified
with `review-response` and fixed inline in `f9da9c25`: M1, ADR-024's marker now says it confirms the target is the
demo. Codex's exact text made a 28-word sentence, so two list items were tightened to fit 25. M2, ADR-059 says "no
difference", not "no change". M3, ADR-027 says "An image packages a service, a program on our servers." M4, ADR-059
says "which runs our server code", not "the runtime for". Left, by the reviewer's ruling: ADR-002:25's observation,
ADR-059:432's measurement sentence (nonblocking), and the unnamed ADR-097/090 in ADR-060/061. The same-defect search
found "service" undefined in 015, 023, 049 and 064. Those records are approved, the uses are incidental and ADR-015
has no room, so they were left for Task 10's review. After the fix: gate 292/294/292, trim audit none missing ×3,
readability clean ×3, format gate + doc-links 168 passed, drift + trim-audit + license gate 98 passed. `bash
scripts/pre-commit-check.sh` exited 0 at `f9da9c25`, with the ledger and this handoff staged. That was the second
run; the first passed `npm test` and failed only on `build.json` churn, which was restored. Dispositions are in the
ledger |
| PR B | 9 — every ADR gated; ADR-107 → Implemented | **done** 2026-12-08 (inline, no subagents) | **Gate** `e4dd521e`: the in-scope rule is every `docs/adr/ADR-NNN-slug.md`. `CONVERTED` (104 ids), the case that checked its ids and the reverse-scope case are gone (T9-3). A new case compares the in-scope set with an independent, looser live listing of `docs/adr`, by count and then identity (T9-2). Format gate + doc-links 166 passed (168, less three removed cases, plus one). **Proved it can still fail:** with ADR-001's `## In plain words` line deleted, only that record failed (1 failed, 133 passed); with a stray `docs/adr/ADR-108.md`, only the new case failed (106 against 105). Both were restored. **Anchor re-check:** two hits, both invented inputs to `rewriteDocLinks` unit cases (`sprint-149-doc-links.test.ts:37,127`). No document links to an anchor in an ADR. **Citation re-check:** every *Review focus* 3 citation resolves. The gotcha's "ADR-098 §3" pointer predates the PR and is already logged in IDEAS. **`e6b748cd`:** ADR-107 Implemented. Its plain words say the decision is in place (gate 170, readability clean); decision 6, Consequences and the implementation-status line are past tense for the retired ratchet (T9-1). `docs/adr/README.md` scope sentence and index line match. The concepts index intro is 37 words ("Every record opens in plain words…"). Regenerated JSON: 105 records, 65 implemented. **Readability:** `npm run docs:readability -- docs/adr` gives **0** advisories in 107 files; a planted 30-word sentence proved it can still flag one. Landing suite 280 passed; drift + trim-audit + license gate 98 passed; `feedback:check`'s two TODOs (README index, ADR status) done. `bash scripts/pre-commit-check.sh` exited 0 with the ledger staged. That was the second run; the first passed `npm test` and failed only on `build.json` churn, which was restored. Ledger note and rulings T9-1 to T9-3 are in the Task 9 records commit |
| PR B | 10 — SDLC gates on the full branch diff | **done** 2026-12-08 (controller, opus subagents per R-32) | **Testing:** `npm test` exit 0 at `efe1e765` (27/27 Turbo tasks, 25 cached; landing 280 passed uncached, format gate and doc-links included; tests workspace 1143 passed; no `build.json` churn). **`/simplify`** (four reviewers) → `5db53669`: the format gate's every-ADR case now compares with `buildDocRoutes().adrs`, the generator's own listing, and drops the count assertion (mutation: a planted `docs/adr/ADR-108.md` failed it and the diff named the file); the constant renamed; one read per record. Plain words in 24 records (Accepted glossed one way, repeated facts cut, one term for ADR-047's path-length setting); IDEAS gets one upstream fix per repeated status defect. Eight dismissals written in the ledger (six findings, plus untouched wordings left and a pre-existing `spawnSync` timeout). **`/code-review medium`**: no Important, six nits → `49c1a71d` (ADR-024's list comma; "service" ruling; ADR-021/022/030 "same-direction cycles"; ADR-003/010/103 status glosses; T9-2 superseded in the ledger), plus the karma gloss in 14 records ("points for giving and getting help", `ADR-043:9`). ADR-107 marked Implemented before the merge is dismissed (plan Task 9 places the flip here; master gets it only with the merge, which deploys). **`/security-review`**: no findings (5,382 added lines scanned; the 94 concept JSON files match their sources). **process-reviewer** (once, opus, at `bd51a725`): **PASS, ready to open the PR**; its four record inaccuracies are fixed in the commit after `bd51a725` (ledger, Task 10 note). **Same-HEAD run:** `npm test` exit 0 at `bd51a725` on a clean tree (27/27 Turbo tasks, 24 cached; landing 280, tests 1143 + 177; `build.json` stamp restored). After the fixes: gate counts ≤ 295 except ADR-005 (299) and ADR-031 (300), neither raised by Task 10 (ADR-005 300 → 299); check-applied identical ×26; readability clean; format gate + doc-links 166 passed; drift + trim-audit + license gate 98 passed. Ledger: 39 rows updated, Task 10 note |
| PR B | 11 — final verification and PR | **done** 2026-12-08; **Codex review approved** 2026-12-08 | `origin/master` unmoved (`f32086f3`), no merge. `bash scripts/pre-commit-check.sh` exit 0 at `2507031e`, first run, on a clean tree (silent success; no `build.json` churn). Gates re-run at `2507031e`: format gate + doc-links 166 passed; drift + trim-audit + license gate 98 passed; `npm run docs:readability -- docs/adr` no findings in 107 files (105 records). `3cd005fd` pushed with hooks (pre-push 27/27) and opened as **PR #349**. CI on `3cd005fd`: CI/CD Pipeline 48168686396 success, 14 jobs (13 passed, Deploy to Demo skipped); Tests, PR Contract and CodeQL passed; the scanning gate found every required analysis for the SHA and 0 open critical/high. **Codex review** at `3cd005fd`: no Critical, Important or new Minor; no Minor blocks merge. It approved the Task 10 fixes `5db53669` and `49c1a71d` (39 plain sections faithful; gate counts ≤ 295 except ADR-005 299 and ADR-031 300; readability clean), all eight `/simplify` dismissals, ADR-107 Implemented, T9-1, T9-3 and T9-2's supersession, and the bundled PR A records. Its state claims were verified with `review-response` (head, both CI runs, the scanning-gate log, PR A's deploy run attempt 2 at 14/14, both live ADR pages at 200 with the `f32086f3` stamp). Re-run at `3cd005fd`: format gate + doc-links 166, drift + trim-audit + license gate 98, readability no findings in 107 files. Nothing fixed. Ledger: PR B review note |
| PR B | 12 — merge and deploy | **deployment and live checks verified; Claude closeout remains** | v11.123.0 release `e1b08984`: strict `npm ci`, pre-commit and required pre-push checks passed; exact-head CI/CD 48188863017 success, 14 jobs (13 passed, deploy skipped). Explicit maintainer admin authorization; one matched-head squash-merge produced `ec1942b8`. Post-merge CI/CD 48191184716 succeeded 14/14, nine services healthy. Public app and ADR-037/032/098, concepts index and ADR-107 passed live checks at merge BuildStamp `ec1942b8`; no critical/high alerts, existing medium #680 remains. Evidence below and PR #349 Validation. Claude's sprint-completion/archive is next |

## Task 12 deployment evidence (2026-12-08 PT)

- **Merge:** [PR #349](https://github.com/ravichavali/karmyq/pull/349), admin squash-merge after the maintainer's
  explicit authorization of release head `e1b089845db051f4949297491c3eccffbfa4ad13`; merge commit
  `ec1942b87fd3bcc1278ef2e6367c5f2e54368c47`, v11.123.0. No direct master push or second merge attempt.
- **Deploy:** [CI/CD 48191184716](https://github.com/ravichavali/karmyq/actions/runs/48191184716), success,
  all 14 jobs successful. [Deploy job 147924281422](https://github.com/ravichavali/karmyq/actions/runs/48191184716/job/147924281422)
  logs `Rollback point: f32086f3`, `All migrations already applied. Database is up to date.`, and
  `Generating concepts from ADRs...`. No manual server or data operation was run.
- **Health:** the same job confirms auth, community, request, reputation, notification, messaging, cleanup,
  geocoding and social-graph healthy (9/9), plus `All critical services healthy.`.
- **Public smoke:** read-only HTTP fetches returned 200 for karmyq.com and three ADR pages from different batches:
  [ADR-037](https://karmyq.org/docs/concepts/adr-037-multi-signal-trust-score/) (B1a),
  [ADR-032](https://karmyq.org/docs/concepts/adr-032-server-driven-ui-dynamic-schemas/) (B3a), and
  [ADR-098](https://karmyq.org/docs/concepts/adr-098-trusted-proxy-and-rate-limit-keys/) (B4b).
  Each page has the merge BuildStamp `ec1942b8`, metadata before plain words, plain words before builders,
  and a builders `<details>` with no `open` attribute. These are HTML checks, not visual contrast judgments.
- **Index and decision:** the [concepts index](https://karmyq.org/docs/concepts/) returned 200, carries `ec1942b8`,
  says every record opens in plain words and has no raw `**Status**`/`**Date**` descriptions.
  [ADR-107](https://karmyq.org/docs/concepts/adr-107-plain-language-decision-records/) returned 200 with the same
  BuildStamp and the Implemented badge.
- **Master CodeQL after deployment:** no open critical/high; existing medium
  [#680](https://github.com/ravichavali/karmyq/security/code-scanning/680) remains the documented IDEAS follow-up.
  No alert was dismissed during this deployment.
- **Record routing:** only this handoff changes on local branch `agent/codex/sprint-149-deploy-records`, based on
  fetched master `ec1942b8`. Keep it for the next product PR; no records-only push to master. Claude owns the final
  sprint-completion declaration and archive.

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
- **B2 ran as three topical groups**, 4a first so later groups could read ADR-102's new plain words: 4a access and
  identity (003, 010 | 102, 103), 4b services, events and API contracts (004, 101, 013 | 006, 074), 4c requests,
  skills and the dashboard (007, 099, 100 | 005, 008). **The fidelity reviewers ran on opus** (ruling R-14), because
  B1b's sonnet reviews let 5 Important through to Codex; they found 14 Important, and the controller raised 21 Minors
  (unsupported or wider claims, undefined terms, ledger gaps). Implementers and scoped re-reviews stayed on sonnet.
  Keep opus for the R10 seat in later batches.
- **Writing rules from the B2 reviews** (add these to every later dispatch, with the B1a and B1b ones):
  - For every later record named, say what it changed or what it left alone. Never let "We found no other later
    record" follow a list, because the list then reads as a list of changes (ADR-003, ADR-010).
  - Find uncited later records by subject, not by citation. ADR-071 and ADR-101 changed ADR-004; ADR-099 and ADR-100
    moved queues before ADR-101; ADR-067 renamed ADR-007's request types; ADR-066 put a feed on ADR-005's dashboard.
  - When folding a file list into one pointer line, add no claim. Keep the scope wording; ADR-006 "was updated" had
    contradicted the record's own migration status. Never point at a current-state source (`services/registry.json`,
    `CLAUDE.md`, code) for a record's own list.
  - An amendment with no status of its own inside an Implemented record gets conditional wording (ADR-100's Sprint
    134 amendment), like an Accepted one (ADR-102's Sprint 147 amendment).
  - No code or backticks in plain words. Name fields in words.
  - Take a term's definition from the record that defines it, never from your own reading (trust score: ADR-037).
  - One word for one thing applies inside a linked pair too ("details" in ADR-006 against ADR-074's `details` field).
- **Writing rules from the B2 non-author review** (add these to every later dispatch, with the earlier ones):
  - A fix for an overstatement can add a new one. When something "stops", say which piece stops: a bond leaving
    one community stops counting, but paths are a union of live edges across communities, so another bond or chain
    can still link the pair (ADR-077, from ADR-085).
  - Search later records by subject for every process the plain words describe, not only the decision. Adding a
    request kind was changed by ADR-032 (database-driven forms, hybrid validation). A record that cites the ADR as
    Related can still change it: ADR-030's community-defined request types change ADR-007.
  - A builders trim may cut a build narrative, test counts and timelines, but never the behavior inside them: score
    ranges, thresholds, user-facing preferences (ADR-007's 0–100% match score, badge thresholds, subscriptions).
  - Describe a rejected alternative by its description, not its heading alone (ADR-003's "No Isolation (Single
    Tenant)" is a single-community system).
  - Do not write "We found no other later record" unless the subject search is done; a disproved one is Important.
- **Status mismatches stay logged, never fixed in a trim.** ADR-103 still says Proposed, though `docs/BUGS.md` says
  its work shipped in #334. Its plain words say "proposed", and `docs/IDEAS.md` (*Batch B2*) asks for an amendment.
- SDD workspace (git-ignored): `.superpowers/sdd/2026-12-03-sprint-149-pr-b-adr-rewrites/` holds the briefs
  (`task-2-common-brief.md`, `task-3-common-addendum.md`, `task-4-common-addendum.md`, `task-2{a,b,c}-brief.md`,
  `task-3{a,b,c}-brief.md`, `task-4{a,b,c}-brief.md`), the review lenses (`task-2-review-lens.md`,
  `task-4-review-lens.md`), the reports, the fix-findings files and the SDD ledger `progress.md`. For a later batch,
  copy `task-4-common-addendum.md` and `task-4-review-lens.md` to `task-N-…`, change their batch labels, and add the
  B2 rules above to the addendum's numbered list. Write only new group files. **From B3b on, copy the task-5 files
  instead** (`task-5-common-addendum.md` carries rules 1–37; `task-5-review-lens.md` cites them).
- **B3a ran as three topical groups** (ruling R-21): 5a trust paths and communities (019, 021, 034 | 050, 062, 106),
  5b the feed (022, 031, 048), 5c request forms and providers (032, 041, 042). Implementers on sonnet; R10 reviews
  **and the scoped re-reviews on opus** (R-23, after 5a's sonnet-era churn). Fix rounds: 5a four, 5b three, 5c two.
  **All three reviewers found the builders trims faithful; every finding was in the plain words.**
- **B3a rulings:** R-15, the three B3a dead-link fixture entries stay (no certain target). R-16, ADR-106's "decision
  10" stays verbatim; the plain words call it "the exception the record calls decision 10". R-18, ADR-032's plain words
  follow its Status (Accepted) and attribute the deploy report; no amendment in PR B. R-20, ADR-021's 2025-01-01 Date
  is a likely source error; never call a record "later" on that date alone. R-22, header amendment/note blockquotes
  (ADR-031, ADR-048, ADR-041) stay above the plain words. All are logged in `docs/IDEAS.md` (*Batch B3a*) where they
  are source questions.
- **The 300-word cap drove most of B3a's churn.** Cuts made to fit it dropped the "why", attributions, definitions and
  later-record statements. Addendum rules 29–35 now say what is never cut, how to cut a term (search for its
  synonyms), that a later record keeps its own scope, that `**Updated**` lines and amendment dates decide "later"
  (ADR-018's 2026-03-04 update changed ADR-022 and ADR-031), and that "built" is only as wide as the record says.
- **Count words the way the gate does.** The format gate counts the rendered plain section, which runs 1–4 words
  above `wc -w` (a link followed by "'s" or punctuation counts twice; list markers do not count). The controller's
  scratch helper `gate-count.js` reproduced it exactly by rendering through `apps/landing/scripts/render-markdown.mjs`.
  It now lives in the SDD workspace (`.superpowers/sdd/2026-12-03-sprint-149-pr-b-adr-rewrites/gate-count.js`,
  git-ignored): `node <it> <repoRoot> <edits.json|-> <file>...` dry-runs exact `[old, new]` pairs (each must match
  once) and prints the gate count and `wc -w`. Target a gate count of 290 or less at the first commit, so review
  fixes have room.
- **Controller-written exact replacements converge.** From 5b round 2 on, the controller wrote each fix as an exact
  old/new pair, dry-ran it against the head for one match and the gate count, and the implementer applied it
  verbatim. Rounds then closed in one or two passes; two of the controller's own edits still needed follow-ups (a
  dropped blank line, a misplaced restored sentence), which the scoped re-review caught.
- **Deferred Minors from B3a, as Codex ruled them:** fixed in `8811dffb`: ADR-031's "trust network" (now its
  definition, "people linked beyond them"), ADR-031's no-path score ("10 or 20 out of 100"), ADR-048:17 ("New ones
  are"), and ADR-031's "seven signals", which was raised to Important (requester trust no longer ranks requests).
  Left: ADR-022's moving-help example, ADR-031's "admin boost" wording, ADR-031 decision 6's skill-demand bonus.
- **Writing rules from the B3a non-author review** (addendum rules 36–37; add them to every later dispatch):
  - A later record that changes one kind of a thing changes only that kind. ADR-085 builds **exchange** paths from
    current connections between active members; shared-community and invitation paths stay. ADR-021 said "paths".
  - Hiding a number and removing it as an input are different decisions. ADR-082 did both to requester trust in the
    feed; ADR-031 stated only the hiding. Read the ADR's own amendment notice clause by clause.
- **The B3a review fixes were made inline by the controller**, like B1a's, B1b's and B2's. Measure every
  replacement with the gate counter before applying it. Restored lesson: rule 29 forbids cutting "the record says"
  from an Accepted record's "why" to make room, and `8811dffb` did, so `8f69c015` restored it. ADR-031 now sits at
  the 300-word cap; any later change there needs a cut of equal length. An ADR fix commit also carries its
  regenerated `apps/landing/src/data/docs/concepts/adr-*.json` (as `16f1e774` did); the B3a fixes missed theirs,
  which the next records commit synced. Restore `build.json`, which is only churn.
- **B3b ran as three topical groups** (ruling R-26): 6a the feed and request vocabulary (053, 066, 067, 033), 6b dibs
  and providers (051, 072, 073, 095), 6c community page, design system and security (068, 079, 052). Implementers on
  sonnet; R10 reviews and scoped re-reviews on opus. Fix rounds: 6a two, 6b one, 6c one (B3a needed four, three and
  two). **All three reviewers again found the builders trims faithful; every finding was in the plain words.**
- **B3b rulings:** R-24, ADR-066's link target is certain (`ADR-031-unified-trust-scored-feed.md`), so the fixture
  drops it (39 → 38). R-25, "keep consistent with ADR-031's and ADR-048's plain words" means no contradictory claim,
  never copying an error. R-26, the three groups. R-27, every fix is a controller-written exact pair, dry-run with
  `gate-count.js` before dispatch and checked byte for byte after (`check-applied.js`). The 6b re-review's two
  phrases (ADR-095 N1, ADR-051 polish) went in as the controller's own commit `7068d191`; the Codex review checks
  them. Source questions are logged in `docs/IDEAS.md` (*Batch B3b*).
- **Check every brief lead against its file line before writing it into a brief.** Controller-written pairs closed
  6b and 6c in one round each; the remaining errors were the controller's own leads. Two became Important findings
  (6b: `ADR-099:188-189` concerns ADR-084's relationship-context contract, not dibs; 6c: ADR-079 deferred Direction
  B's hooks, `ADR-079:57,89,139`, and never built them). The implementers caught four more and left them out
  (ADR-072 replacing the subtitle; ADR-105's Schema Manager links under Stewardship; ADR-075 naming ADR-079; ADR-102
  naming the pulse or the cleanup service). Write an unchecked lead as a question ("check whether…"), never as a fact.
- **SDD workspace helpers** (git-ignored, `.superpowers/sdd/2026-12-03-sprint-149-pr-b-adr-rewrites/`):
  - `mk-edits.js` turns a spec into exact pairs.
  - `check-applied.js <root> <base> <edits.json>` proves HEAD equals base plus the pairs.
  - `apply-edits.js <root> <edits.json>` applies pairs for the controller's own inline fixes.
  - `filtered-package.sh <label> <base> <head>` writes a review diff limited to `docs/adr`, the format gate, the
    ledger and the fixture.

  An implementer may apply pairs by script instead of Edit; `check-applied.js` decides.
- **Cap headroom after the B3b review fixes:** ADR-031 at gate 300, ADR-051 at 299, ADR-052 at 297, ADR-066 at
  296, ADR-068 at 292. Any fix there needs a cut of equal length.
- **Deferred Minors from B3b, as Codex ruled them:**
  - Fixed in `9a295076`:
    - 6b M1: ADR-051's ADR-072 line now says it separates neighbour and provider wording and checks.
    - 6c M5: ADR-068 now says "the community feed".
    - 6c M6: ADR-052 now says "All 10 services then in place".
    - 6c M7: ADR-052's "why" says the fixes protect accounts and personal data. The prior-audit fact moved into
      the opening sentence as "Karmyq's first security review".
    - ADR-052 now says "calls this acceptable for a demo platform" and "cleanup service".
  - Left:
    - 6a M11: ADR-033's Phase 4 names no gate, so naming ADR-102 would invent one.
    - 6b M3: the record's gloss is ambiguous, so a stronger gloss could invent meaning.
    - 6c M9: no audience label is needed.
    - ADR-068's Sprint 130 note is supported (`ADR-082:199,208`).
- **Writing rule from the B3b non-author review** (add it to every later dispatch as addendum rule 38): state a later
  record's boundary at its full width, not as a true subset. ADR-099 keeps every private borrow ask off browse
  surfaces, whether it goes to a person or to a community; five records said "one person". Take the wording from the
  defining record's own plain words. ADR-022:27 got this right.
- **B4a rulings** (SDD ledger, Task 7 pre-flight): R-28, ADR-092's plain words may name the license it chose (the
  license gate allowlists `docs/adr/ADR-09[23]-` as the records of that decision); every other B4a plain section
  carries no licensing words. R-29, ADR-028's Dockerfile samples stay verbatim (`node:18-alpine` included);
  `ADR-090:148-151` leaves superseding that template "to whoever next touches ADR-028", which takes an amendment, not
  a trim (IDEAS at batch end). R-30, ADR-029's dead `CLAUDE.md` GitHub link stays (fixture stays at 38). R-31, the
  four groups. Process records (104, 097, 091, 089, 087, 029) open by saying they are for contributors, as ADR-088
  does. ADR-097 §3 and §4 are cited at `scripts/gotcha-registry.js:110` and
  `tests/regression/sprint-127-gotcha-registry-gate.test.ts:109`.
- **7a ruling on ADR-088's posttest line:** `ADR-088:39-40` says root `package.json` runs the promoter as `posttest`,
  but npm skips pre- and post-scripts when `ignore-scripts` is set (ADR-061's `.npmrc`), so ADR-029's plain words keep
  the record's own "run by hand for now" (`ADR-029:247-248`). The source conflict goes to `docs/IDEAS.md` at batch end.
- **7b rulings:** R-32, implementers run on opus while sonnet is limited (resets 2026-12-10); if opus is also
  limited, stop and tell the maintainer. R-33, a fix round may land a plain section at gate 295 or less (the hard cap
  is 300; the 290 target binds the first ADR commit); it never lifts addendum rule 29 (qualifiers are never cut).
  For IDEAS at batch end: `ADR-055:100` (founders hold full rights until trust matures) contradicts `:110` (read-only
  config in that stage); ADR-037's 0.5 default vs ADR-043's 60/40; `docs/ARCHITECTURE.md:32` says 9 services.
- **B4a lessons (7b-7d R10 findings):** a word-count cut once dropped a qualifier rule 29 protects (the controller's
  own pair in 7b; restored in round 2). Paraphrasing a record's label can widen it ("no lasting writes"); attribute
  the label instead. When a later record contradicts itself, state both sides, attributed. Attribute every "still
  open/unchecked" statement to the record (rule 5). A reviewer's line pointers taken from the diff file are diff
  lines, not file lines: re-derive them before they reach a ledger. All logged in the B4a IDEAS block or the SDD
  ledger.
- **Writing rule from the B4a non-author review** (add it to every later dispatch as addendum rule 42): a UI bullet
  that says what a user sees or can do is behavior under rule 26, not "display-only". ADR-030 lost help text,
  a template preview with key settings highlighted, config-preview cards and expandable details. Cut such a bullet
  only when a kept line states the same behavior: the edit-mode bullet went because `ADR-030:226` keeps "read-only
  and edit modes". The 7b R10 review accepted the implementer's "display-only" label. An R10 reviewer checks
  each cut against rule 26 itself and never takes the ledger's reason for granted. No other ledger note uses that
  reason. For B4b, copy `task-7-common-addendum.md` (rules 1–41) and `task-7-review-lens.md` to `task-8-…` and
  add rule 42.
- **B4b rulings** (SDD ledger, Task 8 pre-flight): R-34, five topical groups (amended from four so ADR-059 got its
  own implementer and R10 seat). R-35, ADR-098's Related link now targets
  `ADR-074-canonical-error-response-contract.md`, and its fixture entry went (38 → 37). R-36, ADR-059's keep-list:
  Decisions 1–3 and the SLA, the exemption policy, every amendment heading verbatim, the Implementation Notes
  numbering and the Sprint 146 notes. Its trim came out light (6,982 → 7,051 words with the plain words), and R10
  judged all 10 removed blocks evidence or separators. R-37, B4b plain words are for anyone, except ADR-014's,
  which are for contributors. The ADR-091 fix during B4b follows the `6312e318` precedent: a later batch may fix an
  earlier record in this unmerged PR, and the next non-author review sees the fix.
- **B4b lessons:** four controller brief leads were wrong (ADR-080's role in ADR-002; ADR-090 in ADR-059 read as a
  use, not a change; where ADR-061's amendment sits; the dates of ADR-060 §6b and §6c). Each implementer caught its
  one by checking the file line, so keep asking them to. Two controller-written texts broke a rule: an ADR-059 pair
  made a 26-word sentence with an undefined term (amended before re-review), and an ADR-098 ledger citation was off
  by a line (fixed in the records commit). Dry-run controller pairs for readability as well as the gate count. Two
  implementers (8b, 8d) stopped on the 5-hour usage limit; resuming the same agent after the reset lost nothing.
- **Deferred Minors from B4b, as Codex ruled:** ADR-002:25 (an observation on ADR-080's order of checks) left;
  ADR-024:22 ("an explicit demo marker") and ADR-059:17 (two senses of "change") fixed in `f9da9c25`.
- **Lesson from the B4b review:** a reviewer's exact replacement can pass the gate count and still break the 25-word
  sentence limit. Codex measured its ADR-024 text at gate 295, but the sentence came to 28 words, since
  `readability-check.js:92` ends a sentence only at `.`, `?` or `!`, so a colon list counts as one sentence. Run
  `npm run docs:readability` on every applied pair, the reviewer's included, before committing.
- **Task 9 rulings** (rewrite ledger, the Task 9 note):
  - T9-1: ADR-107's decision 6, Consequences bullet and implementation-status line are past tense for the retired
    ratchet. Decision 6 already said the final batch replaces the list, so no decision changed.
  - T9-2: the live-listing case asserts identity as well as count.
  - T9-3: the reverse-scope case went, because it can never fail once every record is in scope.

  `gate-count.js` needs an absolute repo root: with `.` it resolves the renderer from the wrong directory.
- **Task 10 rulings** (rewrite ledger, the Task 10 note):
  - T9-2 is superseded: the every-ADR case compares with the generator's own listing (`buildDocRoutes().adrs`, the
    live arbiter), identity only. A hand-written looser listing was a second rule to keep in step.
  - "service": where a plain word exists, use it ("server program", or the section's own "program"); where the
    meaning rests on the word, gloss it at first use ("a program on our servers"). About 15 records keep passing uses;
    IDEAS logs one upstream fix (a glossary page).
  - Karma is "points for giving and getting help" everywhere (`ADR-043:9`, ADR-041's approved gloss). "The points
    you earn for helping" was helper-only, and ADR-035 split the pool with the requester in the same paragraph.
  - ADR-107 stays Implemented in this PR. If the PR is held or reverted, set it back to Accepted.
  - A `/simplify` finding that turns out to be a fidelity defect gets verified against the defining record and fixed
    with `/code-review`'s fixes, not dropped: `/code-review` did not rule on the karma gloss because its brief did
    not name it. Name every routed observation in the next reviewer's brief.
- **For the maintainer (from `/security-review`, not findings):** ADR-098's plain words now say what its builders
  part already said at `f32086f3` (`ADR-098:222-225`): the demo runs with rate limits off, so sign-in has no limit
  on repeated password guesses. Check whether that is still true; if limits are now on, the sentence is stale. ADR-092's
  commit-author table (`ADR-092:116-119`) publishes contributors' email addresses; it predates this PR and is
  unchanged.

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
  37 remain: B1b fixed ADR-085's link, B3b fixed ADR-066's (`5ef17109`) and B4b fixed ADR-098's (`0b93c5bf`).
- **Open, low:** BUG-112 (migration-009 tables lack RLS), BUG-113 (member-state sign-in link), BUG-109 (untriaged).
- **For the community-skins sprint:** `apps/frontend/src/contexts/ThemeContext.tsx` applies community colour tokens at
  runtime without a contrast check.
- **Not authorized:** demo-data operations, dependency work, live RLS or role changes, automatic image rollback.

## Next-chat prompt

**For Claude, the deploy continuation / closeout of Sprint 149 PR B:** "Read the bootstrap and invoke `deploy`
at Step 6 for **PR #349**, already merged as `ec1942b87fd3bcc1278ef2e6367c5f2e54368c47` (v11.123.0).
Work on local branch `agent/codex/sprint-149-deploy-records`; its post-merge records ride with the next product
PR and must not trigger a second docs-only deployment. First re-read `gh run view 48191184716 --json conclusion,jobs`
and master state: deployment was verified at 14/14 with 9/9 healthy services, and all public smoke checks passed at
`ec1942b8` (evidence above). Confirm the existing medium #680 is still the only open master alert. Declare the
sprint complete as orchestrator, archive this handoff and update the IDEAS sequence for the next product PR.
The merge and deployment are already authorized and executed; do not merge or redeploy #349 again.
Not authorized: demo-data operations, dependency work, live RLS or role changes."

---

## Sprint 149 closeout (2026-12-08, Claude as orchestrator)

- **Deploy run re-read.** [CI/CD 48191184716](https://github.com/ravichavali/karmyq/actions/runs/48191184716), a
  push to master at `ec1942b87fd3bcc1278ef2e6367c5f2e54368c47`, attempt 1: conclusion **success**, **14 jobs, all 14
  success**. The jobs are the Code Scanning Gate, Security Audit, backend unit + regression tests, Lint & Type Check,
  Integration Tests, Build Landing Page, seven image builds and Deploy to Demo. The same SHA's Tests (48191184520)
  and CodeQL (48191185567) workflows also succeeded.
- **Deploy log** (job 147924281422): `Rollback point: f32086f3`, `All migrations already applied`, `Generating
  concepts from ADRs...`, nine `<service> is healthy` lines (auth, community, request, reputation, notification,
  messaging, cleanup, geocoding, social-graph) and `All services healthy`. No server or data operation was run.
- **Master.** `origin/master` is still `ec1942b8` and root `package.json` says 11.123.0. PR #349 is MERGED
  (2026-12-08T23:54:54Z, from head `e1b08984`).
- **CodeQL on master:** one open alert, medium [#680](https://github.com/ravichavali/karmyq/security/code-scanning/680)
  (`js/shell-command-injection-from-environment`, `tests/regression/sprint-149-deploy-rollback-point.test.ts:63`,
  opened 2026-12-04). No critical or high alert is open, and nothing was dismissed.
- **Live re-probe** (read-only fetches, 2026-12-08 PT): karmyq.com returned 200. The karmyq.org concepts index,
  ADR-107 and ADR-037 returned 200 with BuildStamp `ec1942b8`. ADR-107 shows Implemented, and ADR-037's plain words
  come before a `<details>` with no `open` attribute. ADR-037 also contains `f32086f3`, but that is its pre-trim
  source link, not a stale build.
- **Records.** ADR-107 is Implemented in the record and the README index, shipped in #349. `docs/BUGS.md` has no
  pending Sprint 149 PR B entry. `docs/IDEAS.md`'s 2026-12-03 sequence now marks sprint 1 done and names Knowledge
  graph Sprint A next. This archive and the new `CURRENT_HANDOFF.md` ride with the next product PR on local branch
  `agent/codex/sprint-149-deploy-records`; there is no docs-only push.
- **Sprint 149 is complete.** Both PRs are merged and deploy-verified: PR A
  [#347](https://github.com/ravichavali/karmyq/pull/347) (`f32086f3`, v11.122.0, CI/CD 47413018980 attempt 2) and PR B
  [#349](https://github.com/ravichavali/karmyq/pull/349) (`ec1942b8`, v11.123.0, CI/CD 48191184716). All 105 decision
  records open in plain words, and the blocking format gate covers every one.
