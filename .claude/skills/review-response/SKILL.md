---
name: review-response
description: Respond to code-review or plan-review findings by verifying each one against the repo before fixing. Use when the user relays review feedback ("here are the review findings", "reviewer says…", "/review-response"), after /code-review, /security-review, or an external agent review returns findings, or when the user pastes another agent's (Codex, Kimi) fix-forward report or checkpoint whose claims need checking against the live branch.
disable-model-invocation: false
---

# Review Response

Findings arrive from three places here: the SDLC gates (`/simplify`, `/code-review`,
`/security-review`), CI (audit, CodeQL, drift gate), and the maintainer relaying an external
agent's review. **All three are hypotheses, not facts** — including the maintainer's. Verifying
each one against the repo before touching code is the whole point of this skill; it is the step
that has historically caught wrong claims on both sides.

Superpowers `receiving-code-review` covers the general posture (no performative agreement). This
skill is the Karmyq-specific procedure. Create a todo per finding before starting.

---

## Per finding, in order

**1. Quote it verbatim.** Never paraphrase into your own reading of it first — paraphrase drift
is how a finding gets "fixed" without being addressed.

**2. Verify against the repo.** Open the actual file. Paste `file:line` evidence. Do not trust
the reviewer, your own memory, a changelog, or an upgrade guide — the manifest, `node_modules`,
and the compiler are the evidence. For a claim about behavior, run it.

**3. Classify out loud:** `CONFIRMED` / `FALSE POSITIVE` / `PARTIAL` — with the evidence line
that decides it. A `FALSE POSITIVE` needs written justification (it goes in the PR body; CodeQL
dismissals go under "Security dismissals").

**4. Fix minimally, if CONFIRMED.** The smallest diff that resolves the stated problem. No
opportunistic refactors, no `npm install --workspace`, no `npm dedupe`, no lockfile regen, no new
root dependency (see `CLAUDE.md` → Workspace dependencies). If the minimal fix is architectural,
stop and raise it rather than growing the diff.

**4a. Fix the class, not the line.** For a finding in a cross-agent plan or PR review, follow
`sprint-planning` → Step 5e before the next round: name the rule the finding breaks, sweep the whole
repo for every place that states or depends on it, add a check that fails if it breaks again where
feasible, record a gotcha when it is a trap, and list the sweep in the next review prompt. Each
instance still gets the minimal fix.

**5. Re-verify against the SYMPTOM, not the diff.** "I changed padding" is not "the elements no
longer overlap." Prove the original complaint is gone:
- UI/layout → Playwright: measure both bounding boxes, assert no intersection.
- Dependency → `npm ls <pkg>` before/after; confirm nothing new landed in production deps and the
  image surface didn't grow.
- Behavior/logic → the failing test that would have caught it, now passing.
- Gate/check → prove it can still **fail** (inject a violation); a green gate that cannot fail is
  worse than no gate.

If you cannot demonstrate the symptom is gone, say so — do not report the fix as complete.

---

## Another agent's progress report

A pasted fix-forward report or checkpoint makes **state claims**, such as "pushed", "CI green",
"alert dismissed" or "tests pass". Treat each one as a finding and run it through steps 1–3. The
evidence is the live state:

- `git fetch origin && git log --oneline origin/<branch>` for commits and the head SHA
- `gh run view <id> --json conclusion,jobs` on that exact head for CI
- `gh api repos/{owner}/{repo}/code-scanning/alerts?state=open&ref=<ref>` for alerts

If the handoff lags the commits the report describes, say so in one line (the commit range and
the stage it appears to reach) and stop. The executing agent reconciles its own handoff. The merge
decision stays with the maintainer, however green the report reads.

---

## After all findings

1. Unit + regression must pass. **Reuse a passing full required-suite result from the same HEAD
   commit instead of re-running it** when its recorded SHA matches `git rev-parse HEAD`, exit
   status is 0, command/cache/limitations are recorded, and `git status --porcelain` (including
   untracked files) was empty at that run and remains empty now. `npm test`, the normal pre-push
   runner or equivalent complete CI jobs qualify; focused suites or incomplete CI graphs do not.
   A pre-commit run on a parent
   SHA does not qualify. Any code/test/config/dependency fix invalidates earlier evidence;
   documentation-only commits also need same-HEAD evidence for reuse. Without qualifying
   evidence, run `bash scripts/pre-commit-check.sh` once and name its actual HEAD and result.
   After deletes/renames, require stale-reference search and a forced or direct affected-suite
   run too — `cd tests && npx jest regression/<file>`.
2. `npm run feedback:check` — work its to-do list for this diff.
3. Re-run whichever gate produced the findings.
4. **Reconcile `CURRENT_HANDOFF.md`** against `gh pr list` and `git log` — a handoff contradicting
   real PR state is a blocking defect.
5. **Refresh the PR's evidence ledger** (`## Validation`, format in
   `.github/pull_request_template.md`) before pushing the fixes. A fix changes the tested commit,
   so every row it touches is re-run or marked as predating it, and any claim the finding
   disproved is corrected in the PR body, the handoff and the commit message, not just the code.

**Final output — one table, no prose padding:**

| # | Finding | Verdict | Evidence (`file:line`) | Fix | Symptom proof |

Then state explicitly what you are **less than fully confident about**. Never self-authorize a
merge; stop at the maintainer's authorization gate.
