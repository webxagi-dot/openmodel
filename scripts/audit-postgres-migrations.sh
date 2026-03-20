#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
MIGRATIONS_DIR="$ROOT_DIR/prisma/migrations-postgresql"
SCHEMA_PATH="$ROOT_DIR/prisma/schema.postgresql.prisma"
BASELINE_MIGRATION_DIR="$MIGRATIONS_DIR/20260313000000_init_postgresql"
BASELINE_SQL="$BASELINE_MIGRATION_DIR/migration.sql"
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

fail() {
  echo "✗ $*" >&2
  exit 1
}

pass() {
  echo "✓ $*"
}

node "$ROOT_DIR/scripts/sync-prisma-provider-schema.mjs" >/dev/null

if [[ ! -f "$MIGRATIONS_DIR/migration_lock.toml" ]]; then
  fail "missing PostgreSQL migration_lock.toml"
fi

if [[ ! -f "$BASELINE_SQL" ]]; then
  fail "missing PostgreSQL baseline migration at $BASELINE_SQL"
fi

migration_dirs=()
while IFS= read -r directory; do
  migration_dirs+=("$directory")
done < <(find "$MIGRATIONS_DIR" -mindepth 1 -maxdepth 1 -type d | sort)

shadow_database_url="${SHADOW_DATABASE_URL:-${DIRECT_URL:-}}"

if [[ ${#migration_dirs[@]} -eq 1 && "${migration_dirs[0]}" == "$BASELINE_MIGRATION_DIR" && -z "$shadow_database_url" ]]; then
  generated_sql="$TMP_DIR/generated-baseline.sql"
  npx prisma migrate diff \
    --from-empty \
    --to-schema "$SCHEMA_PATH" \
    --script \
    --output "$generated_sql" >/dev/null

  if cmp -s "$BASELINE_SQL" "$generated_sql"; then
    pass "PostgreSQL baseline migration matches prisma/schema.postgresql.prisma"
    exit 0
  fi

  diff -u "$BASELINE_SQL" "$generated_sql" >&2 || true
  fail "PostgreSQL baseline migration drifted from prisma/schema.postgresql.prisma"
fi

if [[ -z "$shadow_database_url" ]]; then
  fail "set SHADOW_DATABASE_URL (or DIRECT_URL) to audit multi-migration PostgreSQL history with prisma migrate diff"
fi

set +e
npx prisma migrate diff \
  --exit-code \
  --from-migrations "$MIGRATIONS_DIR" \
  --to-schema "$SCHEMA_PATH" \
  --shadow-database-url "$shadow_database_url" \
  >"$TMP_DIR/diff.txt" 2>&1
status=$?
set -e

if [[ $status -eq 0 ]]; then
  pass "PostgreSQL migrations are in sync with prisma/schema.postgresql.prisma"
  exit 0
fi

if [[ $status -eq 2 ]]; then
  cat "$TMP_DIR/diff.txt" >&2
  fail "PostgreSQL schema and migration history diverged"
fi

cat "$TMP_DIR/diff.txt" >&2
fail "unable to compare PostgreSQL migrations against schema"
