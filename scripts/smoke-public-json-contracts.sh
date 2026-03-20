#!/usr/bin/env bash
set -euo pipefail

BASE_URL="${OMH_BASE_URL:-http://127.0.0.1:3000}"
REQUEST_ID="${OMH_REQUEST_ID:-smoke-public-json-contracts}"

TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

CURL_ARGS=(-sS -H "x-request-id: ${REQUEST_ID}")

fail() {
  echo "✗ $*" >&2
  exit 1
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

assert_json_value() {
  local file="$1"
  local expression="$2"
  local expected="$3"
  local label="$4"
  local actual

  actual="$(json_query "$file" "$expression")"
  assert_equal "$actual" "$expected" "$label"
}

check_paginated_listing() {
  local label="$1"
  local url="$2"
  local expected_sort="$3"
  local headers_file="$TMP_DIR/${label//[^a-zA-Z0-9]/_}_page.headers"
  local body_file="$TMP_DIR/${label//[^a-zA-Z0-9]/_}_page.body"
  local status

  status="$(request GET "$url" "$headers_file" "$body_file")"
  assert_status "$status" "200" "$label GET"
  assert_json_value "$body_file" 'data.pageInfo?.page ?? ""' '1' "$label page"
  assert_json_value "$body_file" 'data.pageInfo?.perPage ?? ""' '1' "$label perPage"
  assert_json_value "$body_file" 'data.sort ?? ""' "$expected_sort" "$label sort"

  local total_pages link_header
  total_pages="$(json_query "$body_file" 'data.pageInfo?.totalPages ?? ""')"
  link_header="$(header_value "$headers_file" "Link")"

  if [[ "$total_pages" != "1" ]]; then
    assert_nonempty "$link_header" "$label Link"

    if [[ "$link_header" != *'rel="next"'* ]]; then
      fail "$label Link should include rel="next", got [$link_header]"
    fi

    if [[ "$link_header" != *'rel="last"'* ]]; then
      fail "$label Link should include rel="last", got [$link_header]"
    fi

    if [[ "$link_header" == *'rel="prev"'* ]]; then
      fail "$label Link should not include rel="prev" on page 1, got [$link_header]"
    fi

    if [[ "$link_header" == *'rel="first"'* ]]; then
      fail "$label Link should not include rel="first" on page 1, got [$link_header]"
    fi
  fi

  pass "$label pagination"
}

json_query() {
  local file="$1"
  local expression="$2"

  node -e '
    const fs = require("node:fs");
    const data = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
    const expression = process.argv[2];
    const value = new Function("data", `return ${expression};`)(data);

    if (value === undefined || value === null || value === "") {
      process.exit(1);
    }

    process.stdout.write(String(value));
  ' "$file" "$expression"
}

discover_value() {
  local url="$1"
  local expression="$2"
  local label="$3"
  local headers_file="$TMP_DIR/${label}.headers"
  local body_file="$TMP_DIR/${label}.body"
  local status

  status="$(request GET "$url" "$headers_file" "$body_file")"
  assert_status "$status" "200" "$label discovery"

  json_query "$body_file" "$expression"
}

check_public_json_contract() {
  local label="$1"
  local url="$2"
  local head_headers="$TMP_DIR/${label//[^a-zA-Z0-9]/_}_head.headers"
  local head_body="$TMP_DIR/${label//[^a-zA-Z0-9]/_}_head.body"
  local get_headers="$TMP_DIR/${label//[^a-zA-Z0-9]/_}_get.headers"
  local get_body="$TMP_DIR/${label//[^a-zA-Z0-9]/_}_get.body"
  local fresh_headers="$TMP_DIR/${label//[^a-zA-Z0-9]/_}_fresh.headers"
  local fresh_body="$TMP_DIR/${label//[^a-zA-Z0-9]/_}_fresh.body"

  local head_status get_status fresh_get_status fresh_head_status
  head_status="$(request HEAD "$url" "$head_headers" "$head_body")"
  assert_status "$head_status" "200" "$label HEAD"

  local head_etag head_cache_control head_cdn_cache_control head_vercel_cdn_cache_control head_content_length
  head_etag="$(header_value "$head_headers" "ETag")"
  head_cache_control="$(header_value "$head_headers" "Cache-Control")"
  head_cdn_cache_control="$(header_value "$head_headers" "CDN-Cache-Control")"
  head_vercel_cdn_cache_control="$(header_value "$head_headers" "Vercel-CDN-Cache-Control")"
  head_content_length="$(header_value "$head_headers" "Content-Length")"

  assert_nonempty "$head_etag" "$label HEAD ETag"
  assert_nonempty "$head_cache_control" "$label HEAD Cache-Control"
  assert_nonempty "$head_cdn_cache_control" "$label HEAD CDN-Cache-Control"
  assert_nonempty "$head_vercel_cdn_cache_control" "$label HEAD Vercel-CDN-Cache-Control"
  assert_nonempty "$head_content_length" "$label HEAD Content-Length"

  if [[ "$head_cache_control" != public* ]]; then
    fail "$label HEAD Cache-Control should be public, got [$head_cache_control]"
  fi

  get_status="$(request GET "$url" "$get_headers" "$get_body")"
  assert_status "$get_status" "200" "$label GET"

  local get_etag get_cache_control get_cdn_cache_control get_vercel_cdn_cache_control
  get_etag="$(header_value "$get_headers" "ETag")"
  get_cache_control="$(header_value "$get_headers" "Cache-Control")"
  get_cdn_cache_control="$(header_value "$get_headers" "CDN-Cache-Control")"
  get_vercel_cdn_cache_control="$(header_value "$get_headers" "Vercel-CDN-Cache-Control")"

  assert_equal "$get_etag" "$head_etag" "$label GET ETag"
  assert_equal "$get_cache_control" "$head_cache_control" "$label GET Cache-Control"
  assert_equal "$get_cdn_cache_control" "$head_cdn_cache_control" "$label GET CDN-Cache-Control"
  assert_equal "$get_vercel_cdn_cache_control" "$head_vercel_cdn_cache_control" "$label GET Vercel-CDN-Cache-Control"

  if [[ "$(body_size "$get_body")" == "0" ]]; then
    fail "$label GET returned an empty body"
  fi

  fresh_get_status="$(request GET "$url" "$fresh_headers" "$fresh_body" -H "If-None-Match: ${head_etag}")"
  assert_status "$fresh_get_status" "304" "$label conditional GET"
  if [[ "$(body_size "$fresh_body")" != "0" ]]; then
    fail "$label conditional GET should not return a body"
  fi

  fresh_head_status="$(request HEAD "$url" "$fresh_headers" "$fresh_body" -H "If-None-Match: ${head_etag}")"
  assert_status "$fresh_head_status" "304" "$label conditional HEAD"
  if [[ "$(body_size "$fresh_body")" != "0" ]]; then
    fail "$label conditional HEAD should not return a body"
  fi

  pass "$label contract"
}

DATASET_SLUG="$(discover_value "${BASE_URL}/api/datasets?limit=1" 'data.datasets?.[0]?.slug ?? ""' 'discover_dataset')"
SKILL_SLUG="$(discover_value "${BASE_URL}/api/skills" 'data.skills?.[0]?.slug ?? ""' 'discover_skill')"
ORGANIZATION_SLUG="$(discover_value "${BASE_URL}/api/organizations" 'data.organizations?.[0]?.slug ?? ""' 'discover_organization')"
REPORT_ID="$(discover_value "${BASE_URL}/api/reports" 'data.reports?.[0]?.id ?? ""' 'discover_report')"
MODEL_SLUG="$(discover_value "${BASE_URL}/api/catalog?type=model&limit=1" 'data.models?.[0]?.slug ?? ""' 'discover_model')"
COLLECTION_SLUG="$(discover_value "${BASE_URL}/api/collections?limit=1" 'data.collections?.[0]?.slug ?? ""' 'discover_collection')"
DISCUSSION_ID="$(discover_value "${BASE_URL}/api/discussions?limit=1" 'data.threads?.[0]?.id ?? ""' 'discover_discussion')"

check_public_json_contract "catalog" "${BASE_URL}/api/catalog?type=model&limit=1"
check_public_json_contract "datasets-list" "${BASE_URL}/api/datasets?limit=1"
check_public_json_contract "dataset-detail" "${BASE_URL}/api/datasets/${DATASET_SLUG}"
check_public_json_contract "skills-list" "${BASE_URL}/api/skills"
check_public_json_contract "skill-detail" "${BASE_URL}/api/skills/${SKILL_SLUG}"
check_public_json_contract "skill-manifest" "${BASE_URL}/api/skills/${SKILL_SLUG}/manifest"
check_public_json_contract "skill-deploy" "${BASE_URL}/api/skills/${SKILL_SLUG}/deploy"
check_public_json_contract "model-detail" "${BASE_URL}/api/models/${MODEL_SLUG}"
check_public_json_contract "model-deploy" "${BASE_URL}/api/models/${MODEL_SLUG}/deploy"
check_public_json_contract "organizations-list" "${BASE_URL}/api/organizations"
check_public_json_contract "organization-detail" "${BASE_URL}/api/organizations/${ORGANIZATION_SLUG}"
check_public_json_contract "reports-list" "${BASE_URL}/api/reports"
check_public_json_contract "report-detail" "${BASE_URL}/api/reports/${REPORT_ID}"
check_public_json_contract "collections-list" "${BASE_URL}/api/collections?limit=1"
check_paginated_listing "collections-page" "${BASE_URL}/api/collections?per_page=1&page=1&sort=featured" "featured"
check_public_json_contract "collection-detail" "${BASE_URL}/api/collections/${COLLECTION_SLUG}"
check_public_json_contract "discussions-list" "${BASE_URL}/api/discussions?limit=1"
check_paginated_listing "discussions-page" "${BASE_URL}/api/discussions?per_page=1&page=1&sort=activity" "activity"
check_public_json_contract "discussion-detail" "${BASE_URL}/api/discussions/${DISCUSSION_ID}"
check_public_json_contract "follows-public" "${BASE_URL}/api/follows?type=model&key=${MODEL_SLUG}"

pass "public JSON API smoke suite"
