#!/bin/bash
# Sourced by scripts/deploy.sh (BUG-114). CI's "Pre-deploy cleanup" step writes the host's HEAD (the last
# commit checked out there; if the previous deploy failed after its reset, that is the failed commit) to
# the state file BEFORE resetting to origin/master; this reads it once and exports it so the
# value survives deploy.sh's re-exec. Call as a statement — inside $(...) the export is lost.
DEPLOY_ROLLBACK_STATE_FILE="${DEPLOY_ROLLBACK_STATE_FILE:-$HOME/.karmyq-deploy-rollback-point}"

read_rollback_point() {
  local repo_dir="$1" sha=""
  if [ -n "${DEPLOY_ROLLBACK_POINT:-}" ]; then
    sha="$DEPLOY_ROLLBACK_POINT"
  elif [ -f "$DEPLOY_ROLLBACK_STATE_FILE" ]; then
    sha="$(tr -d '[:space:]' < "$DEPLOY_ROLLBACK_STATE_FILE")"
    local fresh
    fresh="$(find "$DEPLOY_ROLLBACK_STATE_FILE" -mmin -60 2>/dev/null)"
    rm -f "$DEPLOY_ROLLBACK_STATE_FILE"
    if [ -z "$fresh" ]; then
      echo "[WARN] rollback-point file older than 60 minutes (left by a failed CI run?); using HEAD" >&2
      sha=""
    elif ! git -C "$repo_dir" cat-file -e "${sha}^{commit}" 2>/dev/null; then
      echo "[WARN] rollback-point file held '${sha}', not a commit in ${repo_dir}; using HEAD" >&2
      sha=""
    fi
  fi
  [ -n "$sha" ] || sha="$(git -C "$repo_dir" rev-parse HEAD)"
  export DEPLOY_ROLLBACK_POINT="$sha"
}
