# Sprint 156: provision the disposable test database's marker. Sourced, not run, by
# scripts/run-destructive-reset-test.sh and scripts/run-db-wip-tests.sh.
#
# provision_disposable_db_marker <repo root> writes a fresh nonce into a runtime-only marker table of the
# DISPOSABLE Compose Postgres (tests/docker-compose.test.yml, service postgres-test), through the Compose
# service itself, never a user-supplied URL, and prints the nonce. The runner then hands the nonce and
# DISPOSABLE_DB_URL to Jest, whose setup (tests/destructive/setup.ts) re-reads the marker read-only before
# any suite connects. The marker schema/table must match tests/destructive/resetTarget.ts (pinned by
# tests/regression/sprint-156-reset-isolation.test.ts); it is never in a migration, init.sql or TABLE_POLICY.
# Prerequisite: `docker compose -f tests/docker-compose.test.yml up -d` with postgres-test healthy.

DISPOSABLE_DB_URL="postgresql://karmyq_test:test_password@localhost:5433/karmyq_test"

provision_disposable_db_marker() {
  local root=$1 nonce
  nonce="$(node -e "process.stdout.write(require('crypto').randomBytes(16).toString('hex'))")" || return 1
  # psql's own output goes to stderr: stdout carries only the nonce.
  docker compose -f "$root/tests/docker-compose.test.yml" exec -T postgres-test \
    psql -U karmyq_test -d karmyq_test -v ON_ERROR_STOP=1 -v "nonce=$nonce" >&2 <<'SQL' || return 1
CREATE SCHEMA IF NOT EXISTS karmyq_reset_test;
CREATE TABLE IF NOT EXISTS karmyq_reset_test.provisioning_marker (nonce text NOT NULL);
DELETE FROM karmyq_reset_test.provisioning_marker;
INSERT INTO karmyq_reset_test.provisioning_marker (nonce) VALUES (:'nonce');
SQL
  printf '%s' "$nonce"
}
