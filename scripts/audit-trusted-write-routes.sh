#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
API_DIR="${ROOT_DIR}/app/api"
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

fail() {
  echo "✗ $*" >&2
  exit 1
}

pass() {
  echo "✓ $*"
}

command -v rg >/dev/null 2>&1 || fail "rg is required"
command -v python3 >/dev/null 2>&1 || fail "python3 is required"

ALL_ROUTE_FILES="$TMP_DIR/all-route-files.txt"
PROTECTED_ROUTE_FILES="$TMP_DIR/protected-route-files.txt"
MISSING_GUARDS="$TMP_DIR/missing-guards.txt"
MISSING_IMPORTS="$TMP_DIR/missing-imports.txt"
DUPLICATE_HANDLERS="$TMP_DIR/duplicate-handlers.txt"

rg -l '^export async function (POST|PATCH|PUT|DELETE)\(' "$API_DIR" | sort > "$ALL_ROUTE_FILES"
rg -l 'enforceTrustedWriteRequest' "$API_DIR" | sort > "$PROTECTED_ROUTE_FILES"
comm -23 "$ALL_ROUTE_FILES" "$PROTECTED_ROUTE_FILES" > "$MISSING_GUARDS"

python3 - "$API_DIR" > "$MISSING_IMPORTS" <<'PY'
from pathlib import Path
import sys

api_dir = Path(sys.argv[1])
for path in sorted(api_dir.rglob('route.ts')):
    text = path.read_text()
    if 'enforceTrustedWriteRequest(' in text and 'import { enforceTrustedWriteRequest } from "@/lib/request-security";' not in text:
        print(path.relative_to(api_dir.parent.parent))
PY

python3 - "$API_DIR" > "$DUPLICATE_HANDLERS" <<'PY'
from pathlib import Path
import re
import sys

api_dir = Path(sys.argv[1])
pattern = re.compile(r'^export async function (POST|PATCH|PUT|DELETE)\(', re.M)
for path in sorted(api_dir.rglob('route.ts')):
    counts = {}
    for method in pattern.findall(path.read_text()):
        counts[method] = counts.get(method, 0) + 1
    duplicates = [f'{method}x{count}' for method, count in sorted(counts.items()) if count > 1]
    if duplicates:
        print(f"{path.relative_to(api_dir.parent.parent)} {' '.join(duplicates)}")
PY

write_route_file_count="$(wc -l < "$ALL_ROUTE_FILES" | tr -d '[:space:]')"
protected_route_file_count="$(wc -l < "$PROTECTED_ROUTE_FILES" | tr -d '[:space:]')"

pass "discovered ${write_route_file_count} write-route files"
pass "detected trusted-write guard in ${protected_route_file_count} files"

if [[ -s "$MISSING_GUARDS" ]]; then
  echo "Unprotected write-route files:" >&2
  cat "$MISSING_GUARDS" >&2
  fail "some unsafe handlers are missing trusted-write enforcement"
fi

if [[ -s "$MISSING_IMPORTS" ]]; then
  echo "Routes calling the helper without importing it:" >&2
  cat "$MISSING_IMPORTS" >&2
  fail "trusted-write helper imports are inconsistent"
fi

if [[ -s "$DUPLICATE_HANDLERS" ]]; then
  echo "Routes with duplicate exported write handlers:" >&2
  cat "$DUPLICATE_HANDLERS" >&2
  fail "duplicate write handlers detected"
fi

pass "all app/api write routes are wired to enforceTrustedWriteRequest"
