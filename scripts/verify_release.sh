#!/usr/bin/env bash
# Cairn Release 1 Verification Harness (Milestone 4)
# Runs all deterministic checks available in the current environment and
# clearly distinguishes infrastructure-dependent Postgres/Docker/pytest checks.

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

echo "=== 1. Python syntax & pure-logic verification ==="
python3 -m compileall -q core api scripts tests
python3 -m unittest -v tests/test_milestone3_auth_lifecycle.py tests/test_milestone4_release_integrity.py

echo ""
echo "=== 2. Frontend typecheck, unit tests, lint & production standalone build ==="
test -x frontend/node_modules/.bin/next || npm --prefix frontend ci --no-audit --no-fund
npm --prefix frontend run typecheck
npx --yes tsx --test \
  frontend/tests/milestone1.test.ts \
  frontend/tests/milestone2.test.ts \
  frontend/tests/milestone3.test.ts \
  frontend/tests/milestone4.test.ts
npm --prefix frontend run lint
NODE_ENV=production npm --prefix frontend run build
test -f frontend/.next/standalone/server.js && echo "Standalone server verified: frontend/.next/standalone/server.js"

echo ""
echo "=== 3. Frontend production dependency audit (read-only) ==="
npm --prefix frontend audit --omit=dev --audit-level=high

echo ""
echo "=== 4. PostgreSQL & Flask integration suite (runs when DATABASE_URL/CAIRN_TEST_DATABASE_URL + pytest are available) ==="
TEST_DSN="${CAIRN_TEST_DATABASE_URL:-${DATABASE_URL:-}}"
if command -v pytest >/dev/null 2>&1 && [ -n "$TEST_DSN" ]; then
  CAIRN_TEST_DATABASE_URL="$TEST_DSN" pytest -q
else
  echo "SKIPPED (infrastructure required): set CAIRN_TEST_DATABASE_URL and install backend test dependencies to run pytest + live PostgreSQL migrations."
fi

echo ""
echo "=== 5. Docker Compose configuration check (runs when docker is available) ==="
if command -v docker >/dev/null 2>&1 && docker compose version >/dev/null 2>&1; then
  docker compose config -q && echo "docker compose config valid"
else
  echo "SKIPPED (infrastructure required): Docker Engine / Compose not installed in this environment."
fi

echo ""
echo "Release verification harness completed."
