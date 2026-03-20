#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
source "$ROOT_DIR/scripts/smoke-auth.sh"

HOST="${HOST:-127.0.0.1}"
PORT="${PORT:-3000}"
BASE_URL="${OMH_BASE_URL:-http://${HOST}:${PORT}}"
STARTUP_TIMEOUT_SECONDS="${OMH_SMOKE_STARTUP_TIMEOUT_SECONDS:-60}"
SERVER_LOG_PATH="${OMH_SMOKE_SERVER_LOG_PATH:-}"
REQUEST_ORIGIN="${OMH_REQUEST_ORIGIN:-${BASE_URL}}"
REVIEWER_EMAIL="${OMH_REVIEWER_EMAIL:-maya@openmodelhub.local}"
REVIEWER_PASSWORD="${OMH_REVIEWER_PASSWORD:-reviewer123}"
ORG_ADMIN_EMAIL="${OMH_ORG_ADMIN_EMAIL:-release@openfrontier.example}"
ORG_ADMIN_PASSWORD="${OMH_ORG_ADMIN_PASSWORD:-orgadmin123}"
TMP_DIR="$(mktemp -d)"
SERVER_LOG_FILE="${SERVER_LOG_PATH:-$TMP_DIR/next-start.log}"
SERVER_PID=""

cleanup() {
  if [[ -n "$SERVER_PID" ]] && kill -0 "$SERVER_PID" 2>/dev/null; then
    kill "$SERVER_PID" 2>/dev/null || true
    wait "$SERVER_PID" 2>/dev/null || true
  fi

  if [[ -z "$SERVER_LOG_PATH" ]]; then
    rm -rf "$TMP_DIR"
  fi
}
trap cleanup EXIT

fail() {
  echo "✗ $*" >&2
  if [[ -f "$SERVER_LOG_FILE" ]]; then
    echo "--- next start log ---" >&2
    tail -n 120 "$SERVER_LOG_FILE" >&2 || true
  fi
  exit 1
}

pass() {
  echo "✓ $*"
}

warn() {
  echo "! $*"
}

assert_status() {
  local actual="$1"
  local expected="$2"
  local label="$3"

  if [[ "$actual" != "$expected" ]]; then
    fail "$label expected HTTP $expected, got $actual"
  fi
}

wait_for_server() {
  local attempt=0
  local max_attempts=$(( STARTUP_TIMEOUT_SECONDS * 2 ))
  local health_url="${BASE_URL}/api/health"

  while (( attempt < max_attempts )); do
    if curl -fsS "$health_url" >/dev/null 2>&1; then
      return 0
    fi

    if [[ -n "$SERVER_PID" ]] && ! kill -0 "$SERVER_PID" 2>/dev/null; then
      fail "Next.js server exited before smoke checks began"
    fi

    attempt=$(( attempt + 1 ))
    sleep 0.5
  done

  fail "Timed out waiting for ${health_url}"
}

login_cookie_jar() {
  local label="$1"
  local email="$2"
  local password="$3"
  local cookie_jar="$4"
  local headers_file="$TMP_DIR/${label}.headers"
  local body_file="$TMP_DIR/${label}.body"
  local status

  status="$(smoke_login_cookie_jar "$BASE_URL" "smoke-ci-${label}" "$REQUEST_ORIGIN" "$email" "$password" "$cookie_jar" "$headers_file" "$body_file")"
  assert_status "$status" "200" "$label login"
}

request_with_optional_cookie() {
  local method="$1"
  local url="$2"
  local cookie_header="$3"
  local headers_file="$4"
  local body_file="$5"

  local curl_args=(
    -sS
    -H "x-request-id: smoke-ci-request"
    -H "Origin: ${REQUEST_ORIGIN}"
    -H "Referer: ${REQUEST_ORIGIN}/"
  )

  if [[ -n "$cookie_header" ]]; then
    curl_args+=( -H "Cookie: ${cookie_header}" )
  fi

  : > "$headers_file"
  : > "$body_file"

  if [[ "$method" == "HEAD" ]]; then
    curl "${curl_args[@]}" --head -D "$headers_file" -o /dev/null -w '%{http_code}' "$url"
    return
  fi

  curl "${curl_args[@]}" -X "$method" -D "$headers_file" -o "$body_file" -w '%{http_code}' "$url"
}

check_expected_status() {
  local label="$1"
  local method="$2"
  local url="$3"
  local expected_status="$4"
  local cookie_header="${5:-}"
  local headers_file="$TMP_DIR/${label}.headers"
  local body_file="$TMP_DIR/${label}.body"
  local status

  status="$(request_with_optional_cookie "$method" "$url" "$cookie_header" "$headers_file" "$body_file")"
  assert_status "$status" "$expected_status" "$label $method"
  pass "$label $method"
}

discover_submission_export_base_url() {
  local cookie_jar="$1"
  local headers_file="$TMP_DIR/discover-submissions.headers"
  local body_file="$TMP_DIR/discover-submissions.body"
  local status submission_id

  status="$(curl -sS -b "$cookie_jar" -c "$cookie_jar" \
    -H "x-request-id: smoke-ci-discover-submission" \
    -H "Origin: ${REQUEST_ORIGIN}" \
    -H "Referer: ${REQUEST_ORIGIN}/" \
    -D "$headers_file" -o "$body_file" -w '%{http_code}' \
    "${BASE_URL}/api/submissions")"

  if [[ "$status" != "200" ]]; then
    warn "Unable to discover internal submission export url (HTTP ${status})"
    return 1
  fi

  submission_id="$(smoke_json_query "$body_file" 'data.submissions?.[0]?.id ?? ""' 2>/dev/null || true)"
  if [[ -z "$submission_id" ]]; then
    warn "No submission id discovered for internal export smoke coverage"
    return 1
  fi

  printf '%s/api/submissions/%s/export' "$BASE_URL" "$submission_id"
}

cd "$ROOT_DIR"

: > "$SERVER_LOG_FILE"
OMH_RUNTIME_MODE="${OMH_RUNTIME_MODE:-local}" \
OMH_DATABASE_PROVIDER="${OMH_DATABASE_PROVIDER:-sqlite}" \
DATABASE_URL="${DATABASE_URL:-file:./prisma/dev.db}" \
APP_ORIGIN="${APP_ORIGIN:-$BASE_URL}" \
NEXT_PUBLIC_APP_ORIGIN="${NEXT_PUBLIC_APP_ORIGIN:-$BASE_URL}" \
OMH_RATE_LIMIT_PROVIDER="${OMH_RATE_LIMIT_PROVIDER:-memory}" \
npm run start -- --hostname "$HOST" --port "$PORT" >"$SERVER_LOG_FILE" 2>&1 &
SERVER_PID="$!"

wait_for_server
pass "smoke server ready at ${BASE_URL}"

OMH_BASE_URL="$BASE_URL" npm run smoke:public-api
OMH_BASE_URL="$BASE_URL" npm run smoke:private-api

REVIEWER_COOKIE_JAR="$TMP_DIR/reviewer-export.cookies"
ORG_ADMIN_COOKIE_JAR="$TMP_DIR/org-admin-export.cookies"

login_cookie_jar "reviewer-export-login" "$REVIEWER_EMAIL" "$REVIEWER_PASSWORD" "$REVIEWER_COOKIE_JAR"
login_cookie_jar "org-admin-export-login" "$ORG_ADMIN_EMAIL" "$ORG_ADMIN_PASSWORD" "$ORG_ADMIN_COOKIE_JAR"

REVIEWER_AUTH_COOKIE="$(smoke_cookie_jar_to_header "$REVIEWER_COOKIE_JAR")"
ORG_ADMIN_AUTH_COOKIE="$(smoke_cookie_jar_to_header "$ORG_ADMIN_COOKIE_JAR")"

if [[ -z "$REVIEWER_AUTH_COOKIE" ]]; then
  fail "Unable to serialize reviewer auth cookie for export smoke coverage"
fi

if [[ -z "$ORG_ADMIN_AUTH_COOKIE" ]]; then
  fail "Unable to serialize org-admin auth cookie for export negative checks"
fi

AUDIT_EXPORT_BASE_URL="${BASE_URL}/api/audit/export"
SUBMISSION_EXPORT_BASE_URL="$(discover_submission_export_base_url "$REVIEWER_COOKIE_JAR" || true)"

check_expected_status "audit-export-anonymous" "GET" "${AUDIT_EXPORT_BASE_URL}?format=json" "401"
check_expected_status "audit-export-anonymous" "HEAD" "${AUDIT_EXPORT_BASE_URL}?format=json" "401"
check_expected_status "audit-export-org-admin" "GET" "${AUDIT_EXPORT_BASE_URL}?format=json" "403" "$ORG_ADMIN_AUTH_COOKIE"
check_expected_status "audit-export-org-admin" "HEAD" "${AUDIT_EXPORT_BASE_URL}?format=json" "403" "$ORG_ADMIN_AUTH_COOKIE"

if [[ -n "$SUBMISSION_EXPORT_BASE_URL" ]]; then
  check_expected_status "submission-export-anonymous" "GET" "${SUBMISSION_EXPORT_BASE_URL}?format=json" "401"
  check_expected_status "submission-export-anonymous" "HEAD" "${SUBMISSION_EXPORT_BASE_URL}?format=json" "401"
else
  warn "Skipping anonymous submission export auth checks; no submission export url discovered"
fi

OMH_BASE_URL="$BASE_URL" \
OMH_AUTH_COOKIE="$REVIEWER_AUTH_COOKIE" \
OMH_AUDIT_EXPORT_BASE_URL="$AUDIT_EXPORT_BASE_URL" \
OMH_SUBMISSION_EXPORT_BASE_URL="$SUBMISSION_EXPORT_BASE_URL" \
npm run smoke:exports

pass "smoke CI suite finished"
