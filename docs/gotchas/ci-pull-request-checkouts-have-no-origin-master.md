A regression test that reads `origin/master` (`git show origin/master:package.json`,
`git diff origin/master -- package-lock.json`, `git merge-base origin/master HEAD`) passes on a
developer's checkout and errors in CI.

Every job in `.github/workflows/ci.yml` checks out with `actions/checkout` defaults: no
`fetch-depth`, so a shallow clone of the one commit under test. On a pull request that commit is
the merge ref, and no `refs/remotes/origin/master` exists. The only `git fetch origin master` in
the file runs on the demo host in the deploy job, after the tests. A PR-style clone reproduces it
locally: fetch one merge ref at depth 1, check it out detached, and
`git show origin/master:package.json` exits 128 with `invalid object name 'origin/master'`.

Even where the ref exists, a permanent test that compares the working tree with `origin/master`
asserts a branch-scoped claim. "This PR changes no dependency or lockfile" is true of one branch.
Once merged, the same assertion fails every later PR that bumps the version or touches a
dependency.

Observed in Sprint 150 (PR #350, finding PR-1): the knowledge-graph wiring test in
`tests/regression/sprint-150-kg-cli.test.ts` pinned the version, dependencies and lockfile to
`origin/master`. It went red on the PR's own 11.124.0 bump. Seven review rounds missed it because
the version never moved and the branch had never run in CI.

**What to do instead**

- Put branch-scoped claims ("no dependency change", "only these files changed") in the PR's
  evidence ledger, with the command and the commit it ran on, not in a permanent test.
- Make a permanent test assert what stays true after merge: the wiring itself, the declared
  imports, the exact file content it guards.
- A script that needs a base ref (`scripts/pre-commit-check.sh`, `scripts/readability-check.js`)
  is a local tool. It must fail closed or say "nothing checked" when the ref is missing, never
  pretend the comparison happened. A test of such a script builds its own disposable repository
  and sets `refs/remotes/origin/master` there, as `tests/regression/pre-commit-check.test.ts` does.

The `verify` check watches the premise. If a CI checkout gains a `fetch-depth`, revisit this
entry: a full-history checkout may carry the ref, but the permanent-comparison problem remains.
