#!/usr/bin/env bash
set -euo pipefail

REPO=${DEPLOY_REPO:-/root/speakup}
HEALTH_WAIT=90
export GIT_SSH_COMMAND="${DEPLOY_GIT_SSH:-ssh -i /root/.ssh/speakup-repo -o IdentitiesOnly=yes}"

exec 9>"${DEPLOY_LOCK:-/var/lock/speakup-deploy}"
flock 9

cd "$REPO"
git fetch --quiet origin main
target="${SSH_ORIGINAL_COMMAND:-${1:-origin/main}}"
if [[ "$target" != origin/main && ! "$target" =~ ^[0-9a-f]{40}$ ]]; then
  echo "expected a full commit hash" >&2
  exit 2
fi
target=$(git rev-parse --verify --quiet "$target^{commit}") || { echo "unknown commit" >&2; exit 2; }
git merge-base --is-ancestor "$target" origin/main || { echo "commit is not on main" >&2; exit 2; }

current=$(git rev-parse HEAD)
if [[ "$target" == "$current" ]]; then
  echo "already at $target"
  exit 0
fi
if git merge-base --is-ancestor "$target" "$current"; then
  echo "skipping $target: a newer commit is already running"
  exit 0
fi

app_health() {
  local id
  id=$(docker compose ps -q app)
  [[ -n "$id" ]] && docker inspect --format '{{.State.Health.Status}}' "$id" 2>/dev/null || echo none
}

start() {
  git reset --quiet --hard "$1"
  (cd deploy && docker compose up -d --build) || return 1
  for _ in $(seq "$HEALTH_WAIT"); do
    case "$(cd deploy && app_health)" in
      healthy) return 0 ;;
      unhealthy) return 1 ;;
    esac
    sleep 1
  done
  return 1
}

echo "deploying $target (was $current)"
if start "$target"; then
  docker image prune -f >/dev/null
  echo "deployed $target"
  exit 0
fi

echo "new version did not start, going back to $current" >&2
(cd deploy && docker compose logs app --tail 40) >&2 || true
if start "$current"; then
  echo "rolled back to $current" >&2
else
  echo "ROLLBACK FAILED: check the server by hand" >&2
fi
exit 1
