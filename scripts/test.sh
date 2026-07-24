#!/usr/bin/env bash
# Runs test/check_site.py with the right (non-system) Python — the site test
# needs playwright, which isn't installed system-wide, only in a dedicated
# venv (see memory/terrascale_playwright_setup for how that venv was built).
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VENV_PY="$HOME/.venvs/playwright/bin/python3"

if [ ! -x "$VENV_PY" ]; then
  echo "Playwright venv not found at $VENV_PY" >&2
  echo "Set it up once with:" >&2
  echo "  python3 -m venv --without-pip ~/.venvs/playwright" >&2
  echo "  curl -sS https://bootstrap.pypa.io/get-pip.py -o /tmp/get-pip.py" >&2
  echo "  ~/.venvs/playwright/bin/python3 /tmp/get-pip.py" >&2
  echo "  ~/.venvs/playwright/bin/pip install playwright" >&2
  echo "  ~/.venvs/playwright/bin/python3 -m playwright install chromium" >&2
  exit 1
fi

exec "$VENV_PY" "$REPO_ROOT/test/check_site.py" "$@"
