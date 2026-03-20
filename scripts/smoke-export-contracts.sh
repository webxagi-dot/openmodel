#!/usr/bin/env bash
set -euo pipefail

BASE_URL="${OMH_BASE_URL:-http://127.0.0.1:3000}"
REQUEST_ID="${OMH_REQUEST_ID:-smoke-export-contracts}"
AUTH_COOKIE="${OMH_AUTH_COOKIE:-}"
STACK_EXPORT_BASE_URL="${OMH_STACK_EXPORT_BASE_URL:-${BASE_URL}/api/deployments/stack?model=atlas-7b-instruct}"
REPORT_EXPORT_BASE_URL="${OMH_REPORT_EXPORT_BASE_URL:-}"
SUBMISSION_EXPORT_BASE_URL="${OMH_SUBMISSION_EXPORT_BASE_URL:-}"
AUDIT_EXPORT_BASE_URL="${OMH_AUDIT_EXPORT_BASE_URL:-}"
ARTIFACT_URL="${OMH_ARTIFACT_URL:-}"

TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

CURL_ARGS=(-sS -H "x-request-id: ${REQUEST_ID}")
if [[ -n "$AUTH_COOKIE" ]]; then
  CURL_ARGS+=(-H "Cookie: ${AUTH_COOKIE}")
fi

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

append_query() {
  local url="$1"
  local query="$2"

  if [[ "$url" == *\?* ]]; then
    printf '%s&%s' "$url" "$query"
  else
    printf '%s?%s' "$url" "$query"
  fi
}

header_value() {
  local file="$1"
  local header_name="$2"

  awk -v target="$(printf '%s' "$header_name" | tr '[:upper:]' '[:lower:]')" '
    {
      sub(/\r$/, "", $0)
      split($0, parts, ":")
      if (tolower(parts[1]) == target) {
        sub(/^[^:]+:[[:space:]]*/, "", $0)
        print $0
        exit
      }
    }
  ' "$file"
}

request() {
  local method="$1"
  local url="$2"
  local headers_file="$3"
  local body_file="$4"
  shift 4

  : > "$headers_file"
  : > "$body_file"

  if [[ "$method" == "HEAD" ]]; then
    curl "${CURL_ARGS[@]}" --head -D "$headers_file" -o /dev/null "$@" -w '%{http_code}' "$url"
    return
  fi

  curl "${CURL_ARGS[@]}" -X "$method" -D "$headers_file" -o "$body_file" "$@" -w '%{http_code}' "$url"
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

body_size() {
  local file="$1"
  wc -c < "$file" | tr -d '[:space:]'
}

discover_first_report_id() {
  local headers_file="$TMP_DIR/discover-reports.headers"
  local body_file="$TMP_DIR/discover-reports.body"
  local status

  status="$(request GET "${BASE_URL}/api/reports" "$headers_file" "$body_file")"
  if [[ "$status" != "200" ]]; then
    warn "Unable to discover public report id from /api/reports (HTTP $status)"
    return 1
  fi

  grep -o '"id":"[^"]*"' "$body_file" | head -n 1 | cut -d '"' -f 4
}

discover_first_artifact_url() {
  local report_id="$1"
  local headers_file="$TMP_DIR/discover-report-detail.headers"
  local body_file="$TMP_DIR/discover-report-detail.body"
  local status

  status="$(request GET "${BASE_URL}/api/reports/${report_id}" "$headers_file" "$body_file")"
  if [[ "$status" != "200" ]]; then
    warn "Unable to inspect public report ${report_id} for artifact urls (HTTP $status)"
    return 1
  fi

  grep -o '"/api/artifacts/[^"]*"' "$body_file" | head -n 1 | tr -d '"'
}

check_export_contract() {
  local label="$1"
  local base_url="$2"
  local format="$3"
  local expected_export_format="$4"
  local url
  url="$(append_query "$base_url" "format=${format}")"

  local head_headers="$TMP_DIR/${label//[^a-zA-Z0-9]/_}_${format}_head.headers"
  local head_body="$TMP_DIR/${label//[^a-zA-Z0-9]/_}_${format}_head.body"
  local get_headers="$TMP_DIR/${label//[^a-zA-Z0-9]/_}_${format}_get.headers"
  local get_body="$TMP_DIR/${label//[^a-zA-Z0-9]/_}_${format}_get.body"
  local fresh_headers="$TMP_DIR/${label//[^a-zA-Z0-9]/_}_${format}_fresh.headers"
  local fresh_body="$TMP_DIR/${label//[^a-zA-Z0-9]/_}_${format}_fresh.body"

  local head_status get_status fresh_get_status fresh_head_status
  head_status="$(request HEAD "$url" "$head_headers" "$head_body")"
  assert_status "$head_status" "200" "$label HEAD ${format}"

  local head_etag head_checksum head_content_length head_export_format
  head_etag="$(header_value "$head_headers" "ETag")"
  head_checksum="$(header_value "$head_headers" "X-Checksum-SHA256")"
  head_content_length="$(header_value "$head_headers" "Content-Length")"
  head_export_format="$(header_value "$head_headers" "X-Export-Format")"

  assert_nonempty "$head_etag" "$label HEAD ${format} ETag"
  assert_nonempty "$head_checksum" "$label HEAD ${format} checksum"
  assert_nonempty "$head_content_length" "$label HEAD ${format} Content-Length"
  assert_equal "$head_export_format" "$expected_export_format" "$label HEAD ${format} export format"

  get_status="$(request GET "$url" "$get_headers" "$get_body")"
  assert_status "$get_status" "200" "$label GET ${format}"

  local get_etag get_checksum get_export_format
  get_etag="$(header_value "$get_headers" "ETag")"
  get_checksum="$(header_value "$get_headers" "X-Checksum-SHA256")"
  get_export_format="$(header_value "$get_headers" "X-Export-Format")"

  assert_equal "$get_etag" "$head_etag" "$label GET ${format} ETag"
  assert_equal "$get_checksum" "$head_checksum" "$label GET ${format} checksum"
  assert_equal "$get_export_format" "$expected_export_format" "$label GET ${format} export format"

  if [[ "$(body_size "$get_body")" == "0" ]]; then
    fail "$label GET ${format} returned an empty body"
  fi

  fresh_get_status="$(request GET "$url" "$fresh_headers" "$fresh_body" -H "If-None-Match: ${head_etag}")"
  assert_status "$fresh_get_status" "304" "$label conditional GET ${format}"
  if [[ "$(body_size "$fresh_body")" != "0" ]]; then
    fail "$label conditional GET ${format} should not return a body"
  fi

  fresh_head_status="$(request HEAD "$url" "$fresh_headers" "$fresh_body" -H "If-None-Match: ${head_etag}")"
  assert_status "$fresh_head_status" "304" "$label conditional HEAD ${format}"
  if [[ "$(body_size "$fresh_body")" != "0" ]]; then
    fail "$label conditional HEAD ${format} should not return a body"
  fi

  pass "$label ${format} contract"
}

check_artifact_contract() {
  local label="$1"
  local url="$2"

  local head_headers="$TMP_DIR/${label//[^a-zA-Z0-9]/_}_artifact_head.headers"
  local head_body="$TMP_DIR/${label//[^a-zA-Z0-9]/_}_artifact_head.body"
  local get_headers="$TMP_DIR/${label//[^a-zA-Z0-9]/_}_artifact_get.headers"
  local get_body="$TMP_DIR/${label//[^a-zA-Z0-9]/_}_artifact_get.body"
  local fresh_headers="$TMP_DIR/${label//[^a-zA-Z0-9]/_}_artifact_fresh.headers"
  local fresh_body="$TMP_DIR/${label//[^a-zA-Z0-9]/_}_artifact_fresh.body"

  local head_status get_status fresh_get_status fresh_head_status
  head_status="$(request HEAD "$url" "$head_headers" "$head_body")"
  assert_status "$head_status" "200" "$label artifact HEAD"

  local head_etag head_checksum head_content_length
  head_etag="$(header_value "$head_headers" "ETag")"
  head_checksum="$(header_value "$head_headers" "X-Checksum-SHA256")"
  head_content_length="$(header_value "$head_headers" "Content-Length")"

  assert_nonempty "$head_etag" "$label artifact ETag"
  assert_nonempty "$head_checksum" "$label artifact checksum"
  assert_nonempty "$head_content_length" "$label artifact Content-Length"

  get_status="$(request GET "$url" "$get_headers" "$get_body")"
  assert_status "$get_status" "200" "$label artifact GET"
  if [[ "$(body_size "$get_body")" == "0" ]]; then
    fail "$label artifact GET returned an empty body"
  fi

  fresh_get_status="$(request GET "$url" "$fresh_headers" "$fresh_body" -H "If-None-Match: ${head_etag}")"
  assert_status "$fresh_get_status" "304" "$label artifact conditional GET"

  fresh_head_status="$(request HEAD "$url" "$fresh_headers" "$fresh_body" -H "If-None-Match: ${head_etag}")"
  assert_status "$fresh_head_status" "304" "$label artifact conditional HEAD"

  pass "$label artifact contract"
}

if [[ -z "$REPORT_EXPORT_BASE_URL" ]]; then
  if report_id="$(discover_first_report_id)" && [[ -n "$report_id" ]]; then
    REPORT_EXPORT_BASE_URL="${BASE_URL}/api/reports/${report_id}/export"
    if [[ -z "$ARTIFACT_URL" ]]; then
      if artifact_path="$(discover_first_artifact_url "$report_id")" && [[ -n "$artifact_path" ]]; then
        ARTIFACT_URL="${BASE_URL}${artifact_path}"
      fi
    fi
  fi
fi

check_export_contract "deployment-stack" "$STACK_EXPORT_BASE_URL" "json" "json"
check_export_contract "deployment-stack" "$STACK_EXPORT_BASE_URL" "markdown" "markdown"
check_export_contract "deployment-stack" "$STACK_EXPORT_BASE_URL" "manifest" "manifest"
check_export_contract "deployment-stack" "$STACK_EXPORT_BASE_URL" "tar" "tar"
check_export_contract "deployment-stack" "$STACK_EXPORT_BASE_URL" "bundle" "tar"

if [[ -n "$REPORT_EXPORT_BASE_URL" ]]; then
  check_export_contract "report-export" "$REPORT_EXPORT_BASE_URL" "json" "json"
  check_export_contract "report-export" "$REPORT_EXPORT_BASE_URL" "markdown" "markdown"
  check_export_contract "report-export" "$REPORT_EXPORT_BASE_URL" "manifest" "manifest"
  check_export_contract "report-export" "$REPORT_EXPORT_BASE_URL" "bundle" "bundle"
else
  warn "Skipping report export smoke checks; set OMH_REPORT_EXPORT_BASE_URL if auto-discovery is unavailable"
fi

if [[ -n "$AUDIT_EXPORT_BASE_URL" ]]; then
  check_export_contract "audit-export" "$AUDIT_EXPORT_BASE_URL" "json" "json"
  check_export_contract "audit-export" "$AUDIT_EXPORT_BASE_URL" "markdown" "markdown"
  check_export_contract "audit-export" "$AUDIT_EXPORT_BASE_URL" "ndjson" "ndjson"
  check_export_contract "audit-export" "$AUDIT_EXPORT_BASE_URL" "manifest" "manifest"
  check_export_contract "audit-export" "$AUDIT_EXPORT_BASE_URL" "bundle" "bundle"
else
  warn "Skipping audit export smoke checks; set OMH_AUDIT_EXPORT_BASE_URL and auth cookie for reviewer-only coverage"
fi

if [[ -n "$SUBMISSION_EXPORT_BASE_URL" ]]; then
  check_export_contract "submission-export" "$SUBMISSION_EXPORT_BASE_URL" "json" "json"
  check_export_contract "submission-export" "$SUBMISSION_EXPORT_BASE_URL" "markdown" "markdown"
  check_export_contract "submission-export" "$SUBMISSION_EXPORT_BASE_URL" "manifest" "manifest"
  check_export_contract "submission-export" "$SUBMISSION_EXPORT_BASE_URL" "bundle" "bundle"
else
  warn "Skipping submission export smoke checks; set OMH_SUBMISSION_EXPORT_BASE_URL for internal review coverage"
fi

if [[ -n "$ARTIFACT_URL" ]]; then
  check_artifact_contract "public-report" "$ARTIFACT_URL"
else
  warn "Skipping artifact smoke checks; set OMH_ARTIFACT_URL if report discovery does not expose a downloadable artifact"
fi

pass "export smoke suite finished"
