#!/usr/bin/env bash
# Builds and runs the local dev image (see ../Dockerfile), replacing the
# ad-hoc `python3 -m http.server` used for manual/Playwright testing — this
# one actually sends the same CSP/Cache-Control headers html/.htaccess
# declares, so header-related bugs show up locally instead of only in prod.
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PORT="${1:-8791}"
NAME="terra-scale-dev"

ENGINE="docker"
if ! command -v docker >/dev/null 2>&1; then
  if command -v podman >/dev/null 2>&1; then
    ENGINE="podman"
  else
    echo "Neither docker nor podman found on PATH." >&2
    exit 1
  fi
fi

"$ENGINE" build -t terra-scale-dev "$REPO_ROOT"

"$ENGINE" rm -f "$NAME" >/dev/null 2>&1 || true
"$ENGINE" run -d --name "$NAME" -p "$PORT:80" terra-scale-dev >/dev/null

# 127.0.0.1, not localhost — rootless podman's port forwarding is IPv4-only,
# and "localhost" resolving to ::1 first (common on WSL) gets a connection
# reset rather than falling back to IPv4.
echo "terra-scale running at http://127.0.0.1:$PORT (container: $NAME, engine: $ENGINE)"
echo "stop with: $ENGINE rm -f $NAME"
