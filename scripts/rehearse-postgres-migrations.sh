#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APPLY_MODE="${OMH_POSTGRES_REHEARSAL_APPLY:-false}"

fail() {
  echo "✗ $*" >&2
  exit 1
}

pass() {
  echo "✓ $*"
}

if [[ -z "${DATABASE_URL:-}" && -z "${DIRECT_URL:-}" ]]; then
  fail "set DATABASE_URL or DIRECT_URL before rehearsing PostgreSQL migrations"
fi

cd "$ROOT_DIR"

npm run prisma:sync:postgres-schema >/dev/null
npm run prisma:validate:postgres >/dev/null
npm run prisma:generate:postgres >/dev/null
npm run audit:postgres-migrations >/dev/null
npm run db:migrate:postgres:status >/dev/null
pass "validated PostgreSQL schema, client generation, migration audit, and migration status"

if [[ "$APPLY_MODE" == "true" ]]; then
  npm run db:migrate:postgres:deploy >/dev/null
  pass "applied pending PostgreSQL migrations"
else
  echo "! skipped migrate deploy; set OMH_POSTGRES_REHEARSAL_APPLY=true to apply pending migrations" >&2
fi
