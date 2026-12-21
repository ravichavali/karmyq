# CI compiles root integration and destructive tests strictly, and they cannot run without a database: type-check the project

A root test that needs PostgreSQL never runs on a machine without one, and `npm test` never compiles it. That covers
`tests/integration/` and the reset suite in `tests/destructive/` (moved from `tests/tdd/` in Sprint 156). CI compiles
them under `strict`, and a type error fails the whole suite before any test runs. Locally one command catches that.

For a new migration, a service-local `tests/tdd/` or `tests/regression/` file is suitable for static DDL contracts,
not for a legacy-row or reapply proof. Routine service Jest has no database and its DB-WIP tier is isolated.
Put the database red case in root `tests/integration/*.integration.test.ts` on a disposable target, and name that
test in the task verification. The static service check and root DB check answer different questions.

## Why CI is strict

- **Strict config.** ts-jest 29.4.12 finds `tests/tsconfig.json`, which sets `"strict": true`. It lays the inline
  `tsconfig` options from `tests/jest.integration.config.js` and `tests/jest.config.js` over that file
  (`_resolveTsConfig` in `node_modules/ts-jest/dist/legacy/config/config-set.js`). The standalone
  `tests/jest.destructive.config.js` reuses the default config's `transform`, so it compiles the same way.
- **Errors fail the suite.** Diagnostics are on unless a config turns them off (`options.diagnostics ?? true`), and
  they throw (`throws: !diagnosticsOpt.warnOnly`).
- **Full type-checking.** Neither config sets `diagnostics` or `isolatedModules`, so ts-jest type-checks each file
  in full.

## The local check (fixed in Sprint 156, BUG-139)

```
npm run type-check --workspace=tests
```

It is `tsc --noEmit` on `tests/tsconfig.json`, which excludes `e2e/` and `load/`. It exits 0, and CI's lint job runs the
same command. Any error it prints is yours: fix it before you push. Before Sprint 156 it exited 2 with 66 errors,
mostly Playwright specs and old `tdd/` files, so a new error was lost among them.

`tests/e2e/` and `tests/load/` have their own `tsconfig.json` and are checked locally only (BUG-144):

```
cd tests/e2e && node ../../node_modules/typescript/bin/tsc --noEmit -p tsconfig.json
cd tests/load && ./node_modules/.bin/tsc --noEmit -p tsconfig.json
```

## What happened

In Sprint 155, `tests/integration/sprint-155-community-decay.integration.test.ts` had two strict errors (spec,
implementation correction C5):

- pg types a notice's `message` as `string | undefined` (`pg-protocol/dist/messages.d.ts:141`), and a listener had
  typed it as `string`.
- TypeScript inferred an array literal of `randomUUID()` results as an array of UUID template strings. Pushing a
  plain `string` id into it failed.

Neither test could run locally, so the CI integration job would have failed to compile the suite.
