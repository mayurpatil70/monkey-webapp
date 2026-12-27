#!/usr/bin/env bash
# Starts the application twice. First the jar, on an empty database. Then the Docker image, with 512 MB
# of memory, on a database where the V1 tables were created by hand (as in our Neon project). Then checks pages, sign-up and login.
set -euo pipefail
# Shows the reason for a failure on the build's summary page.
trap 'echo "::error::smoke.sh stopped at line $LINENO (${db:-setup}): $BASH_COMMAND"' ERR
export PGPASSWORD=postgres
sql() { psql -h localhost -U postgres -v ON_ERROR_STOP=1 "$@"; }
sql -d postgres -qc 'CREATE DATABASE prepared'
sql -d prepared -q < backend/src/main/resources/db/migration/V1__init.sql

U=http://localhost:8080
expect() { # name, wanted, got
  if [ "$2" = "$3" ]; then echo "ok   $1"; else echo "::error::$1 (${db}): wanted '$2', got '$3'"; tail -30 "app-$db.log"; exit 1; fi
}

for db in fresh prepared; do
  echo "--- $db"
  url="postgresql://postgres:postgres@localhost:5432/$db"
  if [ $db = fresh ]; then
    DATABASE_URL=$url APP_ORIGINS=$U java -jar backend/target/noonmoon.jar > "app-$db.log" 2>&1 &
  else
    # Render gives the service its own address in this variable
    docker run --rm --name app --network host --memory 512m -e DATABASE_URL="$url" -e RENDER_EXTERNAL_URL=$U -e PORT=8080 noonmoon > "app-$db.log" 2>&1 &
  fi
  pid=$!
  for _ in $(seq 60); do curl -sf $U/api/health > /dev/null && break; sleep 1; done
  curl -sf $U/api/health > /dev/null || { cat "app-$db.log"; exit 1; }

  for page in / /chat /guides/spot-a-scam /verify /reset /appeal; do
    expect "page $page" "200 text/html" "$(curl -s -o /dev/null -w '%{http_code} %{content_type}' $U$page | cut -d';' -f1)"
  done
  expect "needs login" 401 "$(curl -s -o /dev/null -w '%{http_code}' $U/api/me)"
  body='{"email":"ci@example.com","password":"longpassword1","displayName":"Ci","birthDate":"1995-05-05","country":"IN","interests":["music"],"acceptRules":true}'
  post() { curl -s -o /dev/null -w '%{http_code}' -b jar -c jar -H "Origin: $1" -H 'Content-Type: application/json' -d "$3" "$U$2"; }
  rm -f jar
  expect "other sites refused" 403 "$(post https://evil.example /api/auth/signup "$body")"
  expect "sign-up" 200 "$(post $U /api/auth/signup "$body")"
  expect "duplicate sign-up" 409 "$(post $U /api/auth/signup "$body")"
  expect "bad request" 400 "$(post $U /api/auth/signup '{oops')"
  expect "me" '{"displayName":"Ci"' "$(curl -s -b jar $U/api/me | cut -d, -f1)"
  expect "ice" 200 "$(curl -s -o /dev/null -w '%{http_code}' -b jar $U/api/ice)"
  expect "database is on version 2" 2 "$(sql -d $db -Atc 'SELECT max(version::int) FROM flyway_schema_history WHERE success')"
  expect "password reset request" 204 "$(post $U /api/auth/forgot '{"email":"ci@example.com"}')"
  # On localhost without an email service, the link is written to the log.
  token=$(grep -oE '/reset#[A-Za-z0-9_-]+' "app-$db.log" | tail -1 | cut -d'#' -f2)
  expect "password reset" 204 "$(post $U /api/auth/reset "{\"token\":\"$token\",\"password\":\"another-password\"}")"
  expect "old session ended" 401 "$(curl -s -o /dev/null -w '%{http_code}' -b jar $U/api/me)"
  expect "log in again" 200 "$(post $U /api/auth/login '{"email":"ci@example.com","password":"another-password"}')"
  # curl keeps an accepted WebSocket open until its time limit, so its exit code is ignored
  expect "live connection" 101 "$(curl -s -o /dev/null -m 3 -w '%{http_code}' -b jar -H "Origin: $U" -H 'Connection: Upgrade' \
    -H 'Upgrade: websocket' -H 'Sec-WebSocket-Version: 13' -H 'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==' $U/ws || true)"
  if grep -E ' ERROR ' "app-$db.log"; then echo "::error::the $db log has errors: $(grep -m1 ' ERROR ' "app-$db.log")"; exit 1; fi
  if [ $db = fresh ]; then kill $pid; else docker stats --no-stream --format 'memory in use: {{.MemUsage}}' app; docker stop app > /dev/null; fi
  wait $pid || true
done
echo "All checks passed"
