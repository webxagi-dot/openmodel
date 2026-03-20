#!/usr/bin/env bash

smoke_json_query() {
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

smoke_cookie_jar_to_header() {
  local cookie_jar="$1"

  awk '
    BEGIN { first = 1 }
    ($0 !~ /^#/ || $0 ~ /^#HttpOnly_/) && NF >= 7 {
      if (!first) {
        printf "; "
      }
      printf "%s=%s", $6, $7
      first = 0
    }
  ' "$cookie_jar"
}

smoke_login_cookie_jar() {
  local base_url="$1"
  local request_id="$2"
  local request_origin="$3"
  local email="$4"
  local password="$5"
  local cookie_jar="$6"
  local headers_file="$7"
  local body_file="$8"
  local payload status

  payload=$(printf '{"email":"%s","password":"%s"}' "$email" "$password")
  status="$(curl -sS -b "$cookie_jar" -c "$cookie_jar" \
    -H "x-request-id: ${request_id}" \
    -H "Origin: ${request_origin}" \
    -H "Referer: ${request_origin}/" \
    -H 'Content-Type: application/json' \
    -X POST -D "$headers_file" -o "$body_file" --data "$payload" \
    -w '%{http_code}' "${base_url}/api/session")"

  printf '%s' "$status"
}
