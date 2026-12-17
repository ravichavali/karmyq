# Hand-written path comparison gets roots wrong: test it against Node's own path resolution

A path's root is not an ordinary segment. Code that splits paths on `/` and handles `..` itself, or that checks
containment by appending `/` and comparing prefixes, gets the root wrong in ways that read correctly. Prefer
`path.relative`, `path.resolve` or `path.win32`/`path.posix`. When a comparison must be lexical, because it compares a
Windows path with a POSIX one, test it against `path.win32.resolve`.

## The roots

- **Drive:** `C:\` keeps its drive. A root-relative `\repo\x` is on the current directory's drive.
- **UNC:** `\\server\share` is the whole root. `..` never removes the server or the share. A path is UNC only when it
  names both: Windows resolves `\\server` alone to `\server` on the current drive, such as `C:\server`.
- **POSIX `/`, and a drive root `C:/`:** these already end in `/`. Appending another gives `//`, which a lexical
  check then reads as UNC, or as a prefix that nothing starts with.

## What happened (PR #360, Sprint 156)

Two review rounds found five root bugs in two files:

- `scripts/check-jest-suite-evidence.js`, round 2: a root-relative request stayed drive-less, so it matched evidence
  on any drive.
- The same checker, round 3: `..` removed a UNC server or share, so from `//server/share/dir` the request
  `../../other/a.test.ts` accepted `//server/other/a.test.ts`, on another share.
- The same checker, round 3: `C:\` joined to `server/share/a.test.ts` became `//server/share/a.test.ts` and accepted
  evidence from that UNC share.
- The same checker, round 3: `\\server` with no share was read as UNC.
- `scripts/pre-commit-check.sh`, round 3: a checkout at a root (a `subst K:` drive, or `/`) made the containment
  pattern `K://*`, so a TMPDIR inside the checkout was accepted.

Each one passed the tests of its round, which were written from the author's own idea of Windows paths. The checker
is now guarded by a table in
`tests/regression/sprint-156-jest-evidence.test.ts`. For seven cwds that name a drive or a UNC share and twenty
requests, on both platforms, the checker must accept exactly the file `path.win32.resolve(cwd, requested)` names, and
reject it on another share, server or drive. Against the round 2 checker the table reports 132 mismatches: 34 false
accepts and 98 false rejects.

## What to do

- Use Node's path functions when both sides come from the same platform.
- When a check must be lexical, add an oracle table like the one above, including cwds at a root.
- In shell, drop a trailing `/` from both sides before a `"$dir/"*` prefix test.
