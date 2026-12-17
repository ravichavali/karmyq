#!/usr/bin/env bash
# Sprint 156: run one service's DB-WIP suites (tests/db-wip/) against the DISPOSABLE Compose Postgres only.
#
# `npm run test:db-wip` in community-, request- or social-graph-service calls this from the service
# directory. It provisions a fresh marker (scripts/lib/disposable-db-marker.sh) and hands the nonce and the
# fixed Compose URL to the service's jest.db-wip.config.js. That config's first setup file,
# tests/destructive/setup.ts, re-reads the marker read-only before any suite or service module loads,
# refuses the run on any mismatch, then points DATABASE_URL at the validated URL and clears DB_*.
# DATABASE_URL and DB_* from the shell are never a target. Extra arguments go to Jest.
# Prerequisite: cd tests && npm run test:integration:setup. Exit status is Jest's.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# shellcheck source=lib/disposable-db-marker.sh
. "$ROOT/scripts/lib/disposable-db-marker.sh"

if [ ! -f jest.db-wip.config.js ]; then
  echo "run-db-wip-tests: no jest.db-wip.config.js here; run npm run test:db-wip in a service that has one." >&2
  exit 2
fi

NONCE="$(provision_disposable_db_marker "$ROOT")"

KARMYQ_RESET_TEST_DATABASE_URL="$DISPOSABLE_DB_URL" \
KARMYQ_RESET_TEST_NONCE="$NONCE" \
  exec npx jest --config jest.db-wip.config.js "$@"
