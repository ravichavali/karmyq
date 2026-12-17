# Moving or renaming a file can resurface dismissed CodeQL findings on master

A green PR does not prove that earlier CodeQL dismissals will carry over to the
new path. In [PR #360](https://github.com/ravichavali/karmyq/pull/360), moving the
Sprint 117 demo-reset test from `tests/tdd/` to `tests/destructive/` resurfaced
five previously dismissed `js/sql-injection` findings (#619–#623) as #714–#718.
The new alerts appeared only on master, after merge. This is an observed failure
mode, not a guarantee that every rename behaves the same way.

[Deploy attempt 1](https://github.com/ravichavali/karmyq/actions/runs/50138545710/attempts/1)
failed the [Code Scanning Gate](../adr/ADR-060-code-scanning-gate.md), so image
builds and Deploy to Demo were skipped. The maintainer reviewed and dismissed
the alerts as “used in tests.” [Attempt 2](https://github.com/ravichavali/karmyq/actions/runs/50138545710/attempts/2)
then passed all 14 jobs, including Deploy to Demo.

After merging a move or rename, check the master CI/CD run and read the open
CodeQL alerts on master. If findings resurface, send them to the maintainer for
review; do not dismiss them yourself or blindly rerun the failed gate.
