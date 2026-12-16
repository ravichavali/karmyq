# CI compiles root integration tests strictly, but the tests workspace never type-checks clean

A root integration test needs PostgreSQL. That covers `tests/integration/` and the Sprint 117 reset file in
`tests/tdd/`. On a machine without a database these tests never run, and `npm test` never compiles them. CI compiles
them under `strict`, and a type error fails the whole suite before any test runs. Locally there is one way to catch
that, and it is easy to miss.

## Why CI is strict

- **Strict config.** ts-jest 29.4.12 finds `tests/tsconfig.json`, which sets `"strict": true`. It lays the inline
  `tsconfig` options from `tests/jest.integration.config.js:42-44` and `tests/jest.config.js:7-13` over that file
  (`_resolveTsConfig` in `node_modules/ts-jest/dist/legacy/config/config-set.js`).
- **Errors fail the suite.** Diagnostics are on unless a config turns them off (`options.diagnostics ?? true`), and
  they throw (`throws: !diagnosticsOpt.warnOnly`).
- **Full type-checking.** Neither config sets `diagnostics` or `isolatedModules`, so ts-jest type-checks each file
  in full.

## Why the local check is easy to miss

`node node_modules/typescript/bin/tsc --noEmit -p tests/tsconfig.json` already exits 2 before any change. It reports
66 errors in files no recent sprint touched: Playwright specs under `tests/e2e/`, which the workspace's `**/*.ts`
include picks up, and older `tests/tdd/` files (BUG-139). No CI job type-checks this workspace. So a clean `tsc` run
is never possible here, and a new error is lost among the old ones.

## What happened

In Sprint 155, `tests/integration/sprint-155-community-decay.integration.test.ts` had two strict errors (spec,
implementation correction C5):

- pg types a notice's `message` as `string | undefined` (`pg-protocol/dist/messages.d.ts:141`), and a listener had
  typed it as `string`.
- TypeScript inferred an array literal of `randomUUID()` results as an array of UUID template strings. Pushing a
  plain `string` id into it failed.

Neither test could run locally, so the CI integration job would have failed to compile the suite.

## What to do

Run the workspace check, and require zero errors in the files your branch changes. Filter its output by path against
`git diff --name-only origin/master...HEAD`. Compare the total error count before and after your change: the two
should differ only by the errors you fixed. Once BUG-139 is fixed, a plain exit 0 is the check.
