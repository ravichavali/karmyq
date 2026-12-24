# Keeping a destructive test out of the default run is not proof of which database it hits

The Sprint 117 reset suite truncates every managed schema. Until Sprint 156 it sat in `tests/tdd/`, where the pre-push
hook ran it on every push against whatever database the environment named (BUG-140). Moving the file out of the
default Jest run fixed *who runs it*. It does not prove *which database it hits* when somebody does run it.

## What to do when you add or change a destructive suite

- **Prove the target before the first write.** The suite needs a marker that only the provisioning script creates in the
  disposable database. The guard (`tests/destructive/resetTarget.ts`) reads it with one read-only connection and aborts
  on a missing table, a missing row, a mismatch or a read error. A path ignore or an env name alone proves nothing.
- **Give every reachable pool the validated URL.** Service modules build a `pg` Pool when they are imported (the
  social-graph service does). `tests/destructive/setup.ts` runs as a Jest setup file, so it validates first, then sets
  `DATABASE_URL` to the validated URL and deletes `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER` and `DB_PASSWORD`. A
  suite-local fix would miss an import-time pool.
- **Never fall back.** The guard reads `KARMYQ_RESET_TEST_DATABASE_URL` and `KARMYQ_RESET_TEST_NONCE` and nothing else.
  `tests/setup.ts` defaults `DATABASE_URL` to the dev database and loads `.env.demo`, so the dedicated config does not
  use it.
- **Keep the marker out of the schema.** `karmyq_reset_test.provisioning_marker` is created at run time by
  `scripts/lib/disposable-db-marker.sh`, which both runners source. It must stay outside `MANAGED_SCHEMAS`, the
  migrations, `init.sql` and `TABLE_POLICY`, or the reset would wipe it, or a real database would carry it.
- **Select it only by an explicit config.** `tests/jest.config.js` ignores `destructive/`. Only
  `tests/jest.destructive.config.js` lists it, through `npm run test:destructive`.
- **Guard every explicit config that reaches a database, not only the destructive one.** Moving a suite out of the
  default run and giving it a script of its own is a new entry point, and it needs the same guard. The services'
  `jest.db-wip.config.js` files run `tests/destructive/setup.ts` as their first setup file, and `npm run test:db-wip`
  (`scripts/run-db-wip-tests.sh`) provisions the marker. Sprint 156 first shipped them without it (PR #360 review
  round 1).
- **A wrapper must not forward arbitrary arguments to a guarded config.** A guard in `setupFiles` is only as strong
  as the command line: Jest's CLI accepts `--setupFiles`, `-c`/`--config`, `--projects`, `--moduleNameMapper` and
  more, and each can drop or replace it. `scripts/run-db-wip-tests.sh` passes only an allowlist of filtering and
  reporting arguments and refuses the rest before provisioning; it also unsets `DATABASE_URL` and `DB_*`, so a
  dropped guard cannot inherit the shell's target (PR #360 review round 2). The reset runner forwards nothing.

- **A database that also runs on developer machines needs a scope check too.** Sprint 161's capture job loads the
  curated fixture into the full-stack Compose database (`infrastructure/docker/docker-compose.yml`), which developers
  run locally, so a marker alone would only prove the database was provisioned, not that it is disposable.
  `provision_capture_db_marker` and `tests/e2e/capture/load-curated-demo.ts` both refuse unless `KARMYQ_CAPTURE=1`,
  `GITHUB_ACTIONS=true` and `RUNNER_ENVIRONMENT=github-hosted`; the loader also takes only the fixed job URL and
  imports the reset modules after the marker check. `tests/regression/sprint-161-capture-guard.test.ts` pins both.

## What this does not cover

The live demo reset has an environment-only guard (BUG-145). A named CI step must also prove the suite executed
(`scripts/check-jest-suite-evidence.js`).

## Evidence

`tests/regression/sprint-156-reset-isolation.test.ts` pins the selection, the guard's failure modes and the marker's
location. The gate cannot prove a disposable database; CI's integration job does that, at its last step.
