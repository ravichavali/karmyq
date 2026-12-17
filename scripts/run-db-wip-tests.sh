#!/usr/bin/env bash
# Sprint 156: run one service's DB-WIP suites (tests/db-wip/) against the DISPOSABLE Compose Postgres only.
#
# `npm run test:db-wip` in community-, request- or social-graph-service calls this from the service
# directory. It provisions a fresh marker (scripts/lib/disposable-db-marker.sh) and hands the nonce and the
# fixed Compose URL to the service's jest.db-wip.config.js. That config's first setup file,
# tests/destructive/setup.ts, re-reads the marker read-only before any suite or service module loads,
# refuses the run on any mismatch, then points DATABASE_URL at the validated URL and clears DB_*.
# DATABASE_URL and DB_* from the shell are never a target: they are unset before Jest starts.
#
# Extra arguments go to Jest only when they are on the allowlist below (filtering and reporting). Jest's CLI
# can replace the config's setupFiles, the config itself or its selection (--setupFiles, -c, --projects,
# --moduleNameMapper, ...), which would drop the guard, so anything else is refused, exit 2, before
# provisioning. A flag's value is taken as `--flag=value` or as the next argument unless that starts with `-`.
# Prerequisite: cd tests && npm run test:integration:setup. Exit status is Jest's.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# shellcheck source=lib/disposable-db-marker.sh
. "$ROOT/scripts/lib/disposable-db-marker.sh"

if [ ! -f jest.db-wip.config.js ]; then
  echo "run-db-wip-tests: no jest.db-wip.config.js here; run npm run test:db-wip in a service that has one." >&2
  exit 2
fi

refuse() {
  echo "run-db-wip-tests: $1" >&2
  echo "run-db-wip-tests: allowed: test path patterns, -t/--testNamePattern, --testPathPatterns, --runTestsByPath," \
    "--listTests, --verbose, --silent, --json, --outputFile, -i/--runInBand, --forceExit, --detectOpenHandles." >&2
  exit 2
}

pending=""
for arg in "$@"; do
  if [ -n "$pending" ]; then
    case "$arg" in -*) refuse "$pending needs a value, got $arg (write $pending=<value>)" ;; esac
    pending=""
    continue
  fi
  case "$arg" in
    -i|--runInBand|--forceExit|--detectOpenHandles|--verbose|--silent|--json|--listTests|--runTestsByPath) ;;
    -t|--testNamePattern) pending="--testNamePattern" ;;
    --testPathPatterns|--outputFile) pending="$arg" ;;
    --testNamePattern=*|--testPathPatterns=*|--outputFile=*) ;;
    -*) refuse "refusing Jest argument $arg: it is not on the allowlist, and some Jest options replace the guard." ;;
    *) ;; # a test path pattern: it can only narrow jest.db-wip.config.js's selection
  esac
done
[ -z "$pending" ] || refuse "$pending needs a value"

unset DATABASE_URL DB_HOST DB_PORT DB_NAME DB_USER DB_PASSWORD

NONCE="$(provision_disposable_db_marker "$ROOT")"

KARMYQ_RESET_TEST_DATABASE_URL="$DISPOSABLE_DB_URL" \
KARMYQ_RESET_TEST_NONCE="$NONCE" \
  exec npx jest --config jest.db-wip.config.js "$@"
