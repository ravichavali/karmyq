#!/usr/bin/env bash
# Sprint 156: run the destructive Sprint 117 curated-reset integration suite against the
# DISPOSABLE Compose Postgres only (tests/docker-compose.test.yml, service postgres-test).
#
# The suite truncates every managed schema, so it refuses to run without proof the target was
# provisioned for it. This script is the provisioner: it generates a fresh nonce, writes it to a
# runtime-only marker table through the Compose service itself (never a user-supplied URL), then
# hands the nonce and the fixed Compose URL to the dedicated Jest config, which re-reads the marker
# read-only before any write. The marker schema/table must match tests/destructive/resetTarget.ts
# (pinned by tests/regression/sprint-156-reset-isolation.test.ts); it is never in a migration,
# init.sql or TABLE_POLICY. Prerequisite: `docker compose -f tests/docker-compose.test.yml up -d`
# with postgres-test healthy. Exit status is Jest's.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
COMPOSE_FILE="$ROOT/tests/docker-compose.test.yml"

NONCE="$(node -e "process.stdout.write(require('crypto').randomBytes(16).toString('hex'))")"

docker compose -f "$COMPOSE_FILE" exec -T postgres-test \
  psql -U karmyq_test -d karmyq_test -v ON_ERROR_STOP=1 -v "nonce=$NONCE" <<'SQL'
CREATE SCHEMA IF NOT EXISTS karmyq_reset_test;
CREATE TABLE IF NOT EXISTS karmyq_reset_test.provisioning_marker (nonce text NOT NULL);
DELETE FROM karmyq_reset_test.provisioning_marker;
INSERT INTO karmyq_reset_test.provisioning_marker (nonce) VALUES (:'nonce');
SQL

cd "$ROOT/tests"
KARMYQ_RESET_TEST_DATABASE_URL="postgresql://karmyq_test:test_password@localhost:5433/karmyq_test" \
KARMYQ_RESET_TEST_NONCE="$NONCE" \
  npx jest --config jest.destructive.config.js \
    --runTestsByPath destructive/sprint-117-demo-reset.integration.test.ts \
    --runInBand --forceExit
