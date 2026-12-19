A file path built from an environment variable, or a fixed file name in the system temp folder, passes every local
check and fails CodeQL in CI. CodeQL reports `js/path-injection` for the first and `js/insecure-temporary-file` for
the second, both high, and the Code Scanning Gate (ADR-060) blocks the PR. No local check runs CodeQL.

Observed in Sprint 157 (PR #362, alerts 719 to 723): the drill fixture's sync store took its file from
`DRILL_SINK_FILE`, by default `karmyq-drill-sink.json` in `os.tmpdir()`, and wrote a `.tmp` file beside it.

**What to do instead**

- Keep a tool's own data at a fixed path under the tool's folder (`path.join(__dirname, ...)`), and git-ignore it.
- For throwaway files, make a private folder with `fs.mkdtempSync(path.join(os.tmpdir(), "prefix-"))` and work
  inside it. Never use a fixed name directly in the temp folder.
- Don't let an environment variable choose a path the code writes. Ports and flags are fine.

`apps/mobile/tests/regression/emergency-drill.test.ts` checks the drill fixture for both. The `verify` check watches
the premise: if the CI workflow loses its Code Scanning Gate, revisit this entry.

The same path rule applies to a Sprint 158 local radio gateway's bounded persistence. Plan a fixed private path
under the gateway's own directory, or a private `mkdtemp` directory for tests; do not reintroduce an env-selected
write path or fixed temp filename merely because the new process is under `packages/` instead of the drill fixture.

The observed alert was a write, so a secret-file **read** is not yet a proven CodeQL failure. Sprint 158's backend
release-signing key should still use a fixed, read-only mounted file path rather than an environment-selected path;
check the first Code Scanning Gate run on the implementation PR and extend this entry if it flags the read.
