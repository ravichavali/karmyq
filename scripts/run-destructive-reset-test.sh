#!/usr/bin/env bash
# Sprint 156: run the destructive Sprint 117 curated-reset integration suite against the
# DISPOSABLE Compose Postgres only (tests/docker-compose.test.yml, service postgres-test).
#
# The suite truncates every managed schema, so it refuses to run without proof the target was
# provisioned for it. This script provisions it: scripts/lib/disposable-db-marker.sh writes a fresh
# nonce to a runtime-only marker table through the Compose service itself (never a user-supplied
# URL), then this script hands the nonce and the fixed Compose URL to the dedicated Jest config,
# which re-reads the marker read-only before any write. scripts/run-db-wip-tests.sh provisions the
# same way. Prerequisite: `docker compose -f tests/docker-compose.test.yml up -d` with postgres-test
# healthy. Exit status is Jest's, or the evidence checker's when Jest passed but a named suite did
# not execute (scripts/check-jest-suite-evidence.js).
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# shellcheck source=lib/disposable-db-marker.sh
. "$ROOT/scripts/lib/disposable-db-marker.sh"

# The shell's target never reaches Jest, even before the setup assigns the validated URL.
unset DATABASE_URL DB_HOST DB_PORT DB_NAME DB_USER DB_PASSWORD

NONCE="$(provision_disposable_db_marker "$ROOT")"

# The suite path is declared ONCE and handed to both Jest (--runTestsByPath) and the evidence
# checker, so a deleted or skipped reset suite cannot pass silently (never derived from discovery).
SUITES=(destructive/sprint-117-demo-reset.integration.test.ts)
RESULTS_DIR="$(mktemp -d)"
trap 'rm -rf "$RESULTS_DIR"' EXIT
RESULTS="$RESULTS_DIR/jest-results.json"
SINCE="$(node -e "process.stdout.write(String(Date.now()))")"

cd "$ROOT/tests"
jest_status=0
KARMYQ_RESET_TEST_DATABASE_URL="$DISPOSABLE_DB_URL" \
KARMYQ_RESET_TEST_NONCE="$NONCE" \
  npx jest --config jest.destructive.config.js \
    --runTestsByPath "${SUITES[@]}" \
    --runInBand --forceExit --json --outputFile "$RESULTS" || jest_status=$?

evidence_status=0
node "$ROOT/scripts/check-jest-suite-evidence.js" --results "$RESULTS" --since "$SINCE" -- "${SUITES[@]}" \
  || evidence_status=$?

[ "$jest_status" -eq 0 ] || exit "$jest_status"
exit "$evidence_status"
