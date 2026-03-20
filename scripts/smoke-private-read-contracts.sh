#!/usr/bin/env bash
set -euo pipefail

source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/smoke-auth.sh"

BASE_URL="${OMH_BASE_URL:-http://127.0.0.1:3000}"
REQUEST_ID="${OMH_REQUEST_ID:-smoke-private-read-contracts}"
REQUEST_ORIGIN="${OMH_REQUEST_ORIGIN:-${BASE_URL}}"
REVIEWER_EMAIL="${OMH_REVIEWER_EMAIL:-maya@openmodelhub.local}"
REVIEWER_PASSWORD="${OMH_REVIEWER_PASSWORD:-reviewer123}"
ORG_ADMIN_EMAIL="${OMH_ORG_ADMIN_EMAIL:-release@openfrontier.example}"
ORG_ADMIN_PASSWORD="${OMH_ORG_ADMIN_PASSWORD:-orgadmin123}"
IDENTITY_PROVIDER_SLUG="${OMH_IDENTITY_PROVIDER_SLUG:-reviewer-console}"
PUBLIC_MODEL_SLUG="${OMH_PUBLIC_MODEL_SLUG:-atlas-7b-instruct}"

TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

CURL_ARGS=(
  -sS
  -H "x-request-id: ${REQUEST_ID}"
  -H "Origin: ${REQUEST_ORIGIN}"
  -H "Referer: ${REQUEST_ORIGIN}/"
)

fail() {
  echo "✗ $*" >&2
  exit 1
}

warn() {
  echo "! $*" >&2
}

pass() {
  echo "✓ $*"
}

header_value() {
  local file="$1"
  local header_name="$2"

  awk -v target="$(printf '%s' "$header_name" | tr '[:upper:]' '[:lower:]')" '
    BEGIN { first = 1 }
    {
      sub(/\r$/, "", $0)
      split($0, parts, ":")
      if (tolower(parts[1]) == target) {
        sub(/^[^:]+:[[:space:]]*/, "", $0)
        if (!first) {
          printf ", "
        }
        printf "%s", $0
        first = 0
      }
    }
  ' "$file"
}

request() {
  local method="$1"
  local url="$2"
  local cookie_jar="$3"
  local headers_file="$4"
  local body_file="$5"
  shift 5

  : > "$headers_file"
  : > "$body_file"

  local cookie_args=()
  if [[ -n "$cookie_jar" ]]; then
    cookie_args=(-b "$cookie_jar" -c "$cookie_jar")
  fi

  if [[ "$method" == "HEAD" ]]; then
    curl "${CURL_ARGS[@]}" "${cookie_args[@]}" --head -D "$headers_file" -o /dev/null "$@" -w '%{http_code}' "$url"
    return
  fi

  curl "${CURL_ARGS[@]}" "${cookie_args[@]}" -X "$method" -D "$headers_file" -o "$body_file" "$@" -w '%{http_code}' "$url"
}

assert_status() {
  local actual="$1"
  local expected="$2"
  local label="$3"

  if [[ "$actual" != "$expected" ]]; then
    fail "$label expected HTTP $expected, got $actual"
  fi
}

assert_nonempty() {
  local value="$1"
  local label="$2"

  if [[ -z "$value" ]]; then
    fail "$label is missing"
  fi
}

assert_equal() {
  local left="$1"
  local right="$2"
  local label="$3"

  if [[ "$left" != "$right" ]]; then
    fail "$label mismatch: expected [$right], got [$left]"
  fi
}

assert_contains_ci() {
  local value="$1"
  local needle="$2"
  local label="$3"

  if [[ "$(printf '%s' "$value" | tr '[:upper:]' '[:lower:]')" != *"$(printf '%s' "$needle" | tr '[:upper:]' '[:lower:]')"* ]]; then
    fail "$label expected to contain [$needle], got [$value]"
  fi
}

body_size() {
  local file="$1"
  wc -c < "$file" | tr -d '[:space:]'
}

login() {
  local label="$1"
  local email="$2"
  local password="$3"
  local cookie_jar="$4"
  local headers_file="$TMP_DIR/${label}.login.headers"
  local body_file="$TMP_DIR/${label}.login.body"
  local status

  status="$(smoke_login_cookie_jar "$BASE_URL" "$REQUEST_ID" "$REQUEST_ORIGIN" "$email" "$password" "$cookie_jar" "$headers_file" "$body_file")"
  assert_status "$status" "200" "$label login"
  assert_nonempty "$(header_value "$headers_file" "Set-Cookie")" "$label Set-Cookie"
  pass "$label login"
}

logout() {
  local label="$1"
  local cookie_jar="$2"
  local headers_file="$TMP_DIR/${label}.logout.headers"
  local body_file="$TMP_DIR/${label}.logout.body"
  local status

  status="$(request DELETE "${BASE_URL}/api/session" "$cookie_jar" "$headers_file" "$body_file")"
  assert_status "$status" "200" "$label logout"
  pass "$label logout"
}

check_private_json_contract() {
  local label="$1"
  local url="$2"
  local cookie_jar="$3"
  local head_headers="$TMP_DIR/${label//[^a-zA-Z0-9]/_}_head.headers"
  local head_body="$TMP_DIR/${label//[^a-zA-Z0-9]/_}_head.body"
  local get_headers="$TMP_DIR/${label//[^a-zA-Z0-9]/_}_get.headers"
  local get_body="$TMP_DIR/${label//[^a-zA-Z0-9]/_}_get.body"

  local head_status get_status
  head_status="$(request HEAD "$url" "$cookie_jar" "$head_headers" "$head_body")"
  assert_status "$head_status" "200" "$label HEAD"

  local head_cache_control head_vary head_content_length
  head_cache_control="$(header_value "$head_headers" "Cache-Control")"
  head_vary="$(header_value "$head_headers" "Vary")"
  head_content_length="$(header_value "$head_headers" "Content-Length")"

  assert_equal "$head_cache_control" "no-store" "$label HEAD Cache-Control"
  assert_contains_ci "$head_vary" "cookie" "$label HEAD Vary"
  assert_nonempty "$head_content_length" "$label HEAD Content-Length"

  get_status="$(request GET "$url" "$cookie_jar" "$get_headers" "$get_body")"
  assert_status "$get_status" "200" "$label GET"
  assert_equal "$(header_value "$get_headers" "Cache-Control")" "no-store" "$label GET Cache-Control"
  assert_contains_ci "$(header_value "$get_headers" "Vary")" "cookie" "$label GET Vary"

  if [[ "$(body_size "$get_body")" == "0" ]]; then
    fail "$label GET returned an empty body"
  fi

  pass "$label contract"
}

check_private_text_contract() {
  local label="$1"
  local url="$2"
  local cookie_jar="$3"
  local expected_content_type="$4"
  local head_headers="$TMP_DIR/${label//[^a-zA-Z0-9]/_}_head.headers"
  local head_body="$TMP_DIR/${label//[^a-zA-Z0-9]/_}_head.body"
  local get_headers="$TMP_DIR/${label//[^a-zA-Z0-9]/_}_get.headers"
  local get_body="$TMP_DIR/${label//[^a-zA-Z0-9]/_}_get.body"

  local head_status get_status
  head_status="$(request HEAD "$url" "$cookie_jar" "$head_headers" "$head_body")"
  assert_status "$head_status" "200" "$label HEAD"
  assert_equal "$(header_value "$head_headers" "Cache-Control")" "no-store" "$label HEAD Cache-Control"
  assert_contains_ci "$(header_value "$head_headers" "Vary")" "cookie" "$label HEAD Vary"
  assert_nonempty "$(header_value "$head_headers" "Content-Length")" "$label HEAD Content-Length"
  assert_contains_ci "$(header_value "$head_headers" "Content-Type")" "$expected_content_type" "$label HEAD Content-Type"

  get_status="$(request GET "$url" "$cookie_jar" "$get_headers" "$get_body")"
  assert_status "$get_status" "200" "$label GET"
  assert_contains_ci "$(header_value "$get_headers" "Content-Type")" "$expected_content_type" "$label GET Content-Type"

  if [[ "$(body_size "$get_body")" == "0" ]]; then
    fail "$label GET returned an empty body"
  fi

  pass "$label contract"
}

discover_value() {
  local label="$1"
  local url="$2"
  local cookie_jar="$3"
  local expression="$4"
  local headers_file="$TMP_DIR/${label}.discover.headers"
  local body_file="$TMP_DIR/${label}.discover.body"
  local status

  status="$(request GET "$url" "$cookie_jar" "$headers_file" "$body_file")"
  assert_status "$status" "200" "$label discovery"
  smoke_json_query "$body_file" "$expression"
}

discover_optional_value() {
  local label="$1"
  local url="$2"
  local cookie_jar="$3"
  local expression="$4"
  local headers_file="$TMP_DIR/${label}.discover.headers"
  local body_file="$TMP_DIR/${label}.discover.body"
  local status

  status="$(request GET "$url" "$cookie_jar" "$headers_file" "$body_file")"
  if [[ "$status" != "200" ]]; then
    warn "$label discovery skipped: HTTP $status"
    return 0
  fi

  smoke_json_query "$body_file" "$expression" 2>/dev/null || true
}

REVIEWER_COOKIE_JAR="$TMP_DIR/reviewer.cookies"
ORG_ADMIN_COOKIE_JAR="$TMP_DIR/org_admin.cookies"

login reviewer "$REVIEWER_EMAIL" "$REVIEWER_PASSWORD" "$REVIEWER_COOKIE_JAR"
check_private_json_contract "reviewer-session" "${BASE_URL}/api/session" "$REVIEWER_COOKIE_JAR"
check_private_json_contract "reviewer-audit" "${BASE_URL}/api/audit?page=1&pageSize=5" "$REVIEWER_COOKIE_JAR"
check_private_json_contract "reviewer-jobs" "${BASE_URL}/api/jobs" "$REVIEWER_COOKIE_JAR"
check_private_json_contract "reviewer-workers" "${BASE_URL}/api/workers" "$REVIEWER_COOKIE_JAR"
check_private_json_contract "reviewer-metrics-json" "${BASE_URL}/api/metrics?format=json" "$REVIEWER_COOKIE_JAR"
check_private_text_contract "reviewer-metrics-text" "${BASE_URL}/api/metrics" "$REVIEWER_COOKIE_JAR" "text/plain"
check_private_json_contract "reviewer-identity-provider" "${BASE_URL}/api/identity/providers/${IDENTITY_PROVIDER_SLUG}" "$REVIEWER_COOKIE_JAR"
check_private_json_contract "reviewer-follows-mine" "${BASE_URL}/api/follows?mine=true" "$REVIEWER_COOKIE_JAR"
check_private_json_contract "reviewer-follow-snapshot" "${BASE_URL}/api/follows?type=model&key=${PUBLIC_MODEL_SLUG}" "$REVIEWER_COOKIE_JAR"
check_private_json_contract "reviewer-collections-mine" "${BASE_URL}/api/collections?mine=true" "$REVIEWER_COOKIE_JAR"
logout reviewer "$REVIEWER_COOKIE_JAR"

login org-admin "$ORG_ADMIN_EMAIL" "$ORG_ADMIN_PASSWORD" "$ORG_ADMIN_COOKIE_JAR"
ORG_SLUG="$(discover_value org_admin_session "${BASE_URL}/api/session" "$ORG_ADMIN_COOKIE_JAR" 'data.user?.organization?.slug ?? ""')"
check_private_json_contract "org-admin-session" "${BASE_URL}/api/session" "$ORG_ADMIN_COOKIE_JAR"
check_private_json_contract "org-admin-notifications" "${BASE_URL}/api/notifications" "$ORG_ADMIN_COOKIE_JAR"
check_private_json_contract "org-admin-notification-preferences" "${BASE_URL}/api/notification-preferences" "$ORG_ADMIN_COOKIE_JAR"
check_private_json_contract "org-admin-destinations" "${BASE_URL}/api/deployment-destinations" "$ORG_ADMIN_COOKIE_JAR"
check_private_json_contract "org-admin-deployment-runs" "${BASE_URL}/api/deployments/runs" "$ORG_ADMIN_COOKIE_JAR"
check_private_json_contract "org-admin-workspace-invites" "${BASE_URL}/api/workspaces/${ORG_SLUG}/invites" "$ORG_ADMIN_COOKIE_JAR"
check_private_json_contract "org-admin-submissions" "${BASE_URL}/api/submissions" "$ORG_ADMIN_COOKIE_JAR"
check_private_json_contract "org-admin-follows-mine" "${BASE_URL}/api/follows?mine=true" "$ORG_ADMIN_COOKIE_JAR"
check_private_json_contract "org-admin-follow-snapshot" "${BASE_URL}/api/follows?type=model&key=${PUBLIC_MODEL_SLUG}" "$ORG_ADMIN_COOKIE_JAR"
check_private_json_contract "org-admin-collections-mine" "${BASE_URL}/api/collections?mine=true" "$ORG_ADMIN_COOKIE_JAR"

DEPLOYMENT_RUN_ID="$(discover_optional_value org_admin_run "${BASE_URL}/api/deployments/runs" "$ORG_ADMIN_COOKIE_JAR" 'data.runs?.[0]?.id ?? ""')"
if [[ -n "$DEPLOYMENT_RUN_ID" ]]; then
  check_private_json_contract "org-admin-deployment-run-detail" "${BASE_URL}/api/deployments/runs/${DEPLOYMENT_RUN_ID}" "$ORG_ADMIN_COOKIE_JAR"
else
  warn "Skipping deployment run detail smoke: no deployment run id discovered"
fi

SUBMISSION_ID="$(discover_optional_value org_admin_submission "${BASE_URL}/api/submissions" "$ORG_ADMIN_COOKIE_JAR" 'data.submissions?.[0]?.id ?? ""')"
if [[ -n "$SUBMISSION_ID" ]]; then
  check_private_json_contract "org-admin-submission-detail" "${BASE_URL}/api/submissions/${SUBMISSION_ID}" "$ORG_ADMIN_COOKIE_JAR"
  check_private_json_contract "org-admin-submission-assignments" "${BASE_URL}/api/submissions/${SUBMISSION_ID}/assignments" "$ORG_ADMIN_COOKIE_JAR"
else
  warn "Skipping submission detail smoke: no submission id discovered"
fi

logout org-admin "$ORG_ADMIN_COOKIE_JAR"
pass "private read API smoke suite"
