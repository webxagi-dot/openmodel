#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

fail() {
  echo "✗ $*" >&2
  exit 1
}

warn() {
  echo "! $*" >&2
}

if [[ $# -eq 0 ]]; then
  fail "usage: scripts/prisma-postgres.sh <prisma args...>"
fi

export OMH_DATABASE_PROVIDER="postgresql"

primary_command="$1"
requires_database_url="true"

case "$primary_command" in
  validate|generate|format)
    requires_database_url="false"
    ;;
  *)
    requires_database_url="true"
    ;;
esac

if [[ "$requires_database_url" == "true" && -z "${DATABASE_URL:-}" && -z "${DIRECT_URL:-}" ]]; then
  fail "set DATABASE_URL or DIRECT_URL before running PostgreSQL Prisma commands"
fi

if [[ -z "${DATABASE_URL:-}" && -n "${DIRECT_URL:-}" ]]; then
  export DATABASE_URL="${DIRECT_URL}"
fi

if [[ "$requires_database_url" == "true" ]]; then
  if [[ -z "${DIRECT_URL:-}" ]]; then
    warn "DIRECT_URL is not set; Prisma CLI will fall back to DATABASE_URL"
  else
    export DIRECT_URL
  fi

  if [[ -n "${SHADOW_DATABASE_URL:-}" ]]; then
    export SHADOW_DATABASE_URL
  fi
fi

node "$ROOT_DIR/scripts/sync-prisma-provider-schema.mjs" >/dev/null
cd "$ROOT_DIR"
exec npx prisma "$@"
