#!/usr/bin/env bash
# End-to-end smoke test of a running API against real Postgres/Redis/MinIO (no Docker needed).
# Prereqs: infra up (/workspace/localinfra/infra.sh start), migration applied, API built and started with
#   OCR_PROVIDER=mock LLM_PROVIDER=mock MOCK_FIXTURES_DIR=<samples dir>   (see apps/api/README.md).
# Env: API=http://localhost:4000  SAMPLES=<repo>/samples  DATABASE_URL  MC=mc  S3_BUCKET  API_DIR (for the redis-down check)
set -uo pipefail
API=${API:-http://localhost:4000}
ROOT=$(cd "$(dirname "$0")/../../.." && pwd)
SAMPLES=${SAMPLES:-$ROOT/samples}
DATABASE_URL=${DATABASE_URL:-postgresql://amtsbrief:amtsbrief_dev@localhost:5432/amtsbrief}
PSQL_URL=${DATABASE_URL%%\?*}
MC=${MC:-/workspace/localinfra/bin/mc}
MC_ALIAS=${MC_ALIAS:-local}
BUCKET=${S3_BUCKET:-amtsbrief-letters}
API_DIR=${API_DIR:-$ROOT/apps/api}
PDF=$SAMPLES/finanzamt-fabricated-01.pdf
TMP=$(mktemp -d); JAR=$TMP/jar; cleanup() {
  rm -rf "$TMP"; [ -n "${PID2:-}" ] && kill "$PID2" 2>/dev/null; [ -n "${PIDR:-}" ] && kill "$PIDR" 2>/dev/null
  psql "$PSQL_URL" -Atqc 'drop trigger if exists _smoke_status on "Letter"; drop function if exists _smoke_log_status(); drop table if exists "_smoke_status_log"' >/dev/null 2>&1 || true
}
trap cleanup EXIT
pass=0; fail=0
ok()  { echo "PASS  $1"; pass=$((pass+1)); }
bad() { echo "FAIL  $1  ($2)"; fail=$((fail+1)); }
eq()  { [ "$2" = "$3" ] && ok "$1" || bad "$1" "expected '$3' got '$2'"; }
code() { curl -s -o "$TMP/body" -w '%{http_code}' "$@"; }
export PGOPTIONS='-c client_min_messages=warning'
sql() { psql "$PSQL_URL" -Atqc "$1"; }

eq "GET /health = 200" "$(code "$API/health")" 200
eq "health body ok" "$(jq -c '[.status,.db,.redis,.storage]' "$TMP/body")" '["ok","ok","ok","ok"]'

EMAIL="smoke-$(date +%s)-$RANDOM@example.com"; PW='Smoke-Test-Passw0rd!'
eq "register 201" "$(code -c "$JAR" -H 'content-type: application/json' -d "{\"email\":\"$EMAIL\",\"password\":\"$PW\",\"uiLocale\":\"en\"}" "$API/api/v1/auth/register")" 201
UID_=$(jq -r .id "$TMP/body")
eq "login 200 + cookie" "$(code -c "$JAR" -H 'content-type: application/json' -d "{\"email\":\"$EMAIL\",\"password\":\"$PW\"}" "$API/api/v1/auth/login")" 200
grep -q ab_session "$JAR" && ok "ab_session cookie set (httpOnly: $(grep -c '#HttpOnly_' "$JAR"))" || bad "ab_session cookie" missing
eq "me 200" "$(code -b "$JAR" "$API/api/v1/auth/me")" 200
eq "letters without cookie = 401" "$(code "$API/api/v1/letters")" 401
eq "wrong password = 401 INVALID_CREDENTIALS" "$(code -H 'content-type: application/json' -d "{\"email\":\"$EMAIL\",\"password\":\"nope-nope-nope-1\"}" "$API/api/v1/auth/login")/$(jq -r .error.code "$TMP/body")" "401/INVALID_CREDENTIALS"

# --- upload + pipeline ---
# The mock pipeline finishes in milliseconds, so polling can miss states. A temporary trigger records every status
# write; it is dropped again on exit.
sql 'create table if not exists "_smoke_status_log"(letter_id uuid, status text, at timestamptz default clock_timestamp(), n bigserial)' >/dev/null
sql 'create or replace function _smoke_log_status() returns trigger as $f$ begin insert into "_smoke_status_log"(letter_id,status) values (new.id,new.status::text); return new; end $f$ language plpgsql' >/dev/null
sql 'drop trigger if exists _smoke_status on "Letter"; create trigger _smoke_status after insert or update of status on "Letter" for each row execute function _smoke_log_status()' >/dev/null
eq "upload 201 UPLOADED" "$(code -b "$JAR" -F "file=@$PDF;type=application/pdf" "$API/api/v1/letters")/$(jq -r .status "$TMP/body")" "201/UPLOADED"
LID=$(jq -r .id "$TMP/body"); SEEN="UPLOADED"; ST=UPLOADED
for _ in $(seq 1 1200); do
  ST=$(curl -s -b "$JAR" "$API/api/v1/letters/$LID" | jq -r .status)
  [ "$ST" != "${SEEN##* }" ] && SEEN="$SEEN $ST"
  [ "$ST" = READY ] || [ "$ST" = FAILED ] && break
  sleep 0.05
done
echo "      polled statuses: $SEEN"
TRAIL=$(sql "select string_agg(status, ' ' order by n) from \"_smoke_status_log\" where letter_id='$LID'")
echo "      DB status trail: $TRAIL"
eq "status trail UPLOADED→OCR_PROCESSING→ANALYZING→READY" "$TRAIL" "UPLOADED OCR_PROCESSING ANALYZING READY"
eq "letter reaches READY" "$ST" READY
curl -s -b "$JAR" "$API/api/v1/letters/$LID" > "$TMP/detail.json"
eq "deadline 2026-12-18" "$(jq -r '.nextDeadline[0:10]' "$TMP/detail.json")" 2026-12-18
jq -e '[.analysis.amounts[]?.amountCents] | any(. == 123456)' "$TMP/detail.json" >/dev/null && ok "amount 1.234,56 EUR extracted" || bad "amount 123456 cents" "$(jq -c '.analysis.amounts' "$TMP/detail.json")"
jq -e '[.analysis.deadlines[]?.sourceQuote, .analysis.amounts[]?.sourceQuote] | length > 0 and all(type == "string" and length > 0)' "$TMP/detail.json" >/dev/null && ok "sourceQuotes present" || bad "sourceQuotes" "$(jq -c '.analysis' "$TMP/detail.json" | head -c 300)"
KEY=$($MC ls --recursive "$MC_ALIAS/$BUCKET" 2>/dev/null | grep "$LID" | head -1)
[ -n "$KEY" ] && ok "MinIO object exists for letter" || bad "MinIO object exists" "none for $LID"
eq "DB: letter row present" "$(sql "select count(*) from \"Letter\" where id='$LID'")" 1
eq "GET /letters list contains it" "$(curl -s -b "$JAR" "$API/api/v1/letters" | jq -r "[.items[].id] | index(\"$LID\") != null")" true
eq "GET /letters/:id/file = 302" "$(code -b "$JAR" "$API/api/v1/letters/$LID/file")" 302

# --- explanations ---
for L in en zh de_simple; do
  C=0
  for _ in $(seq 1 100); do C=$(code -b "$JAR" "$API/api/v1/letters/$LID/explanations/$L"); [ "$C" = 202 ] && sleep 0.2 || break; done
  eq "explanation $L = 200" "$C" 200
  jq -e '.language and (.summary // .text // .explanation // . | tostring | length > 10)' "$TMP/body" >/dev/null && ok "explanation $L has content" || bad "explanation $L content" "$(head -c 200 "$TMP/body")"
done
eq "explanation bad lang = 400/404" "$(code -b "$JAR" "$API/api/v1/letters/$LID/explanations/fr" | grep -E '^(400|404)$' | wc -l)" 1

# --- validation ---
printf 'not a document' > "$TMP/x.txt"
eq "wrong type = 415 UNSUPPORTED_TYPE" "$(code -b "$JAR" -F "file=@$TMP/x.txt;type=text/plain" "$API/api/v1/letters")/$(jq -r .error.code "$TMP/body")" "415/UNSUPPORTED_TYPE"
printf '%%PDF-1.4 fake' > "$TMP/fake.pdf"
eq "text renamed .pdf = 415 (magic bytes)" "$(code -b "$JAR" -F "file=@$TMP/x.txt;filename=fake.pdf;type=application/pdf" "$API/api/v1/letters")" 415
PAGES=(); for i in 1 2 3 4 5 6; do PAGES+=("$PDF"); done
pdfunite "${PAGES[@]}" "$TMP/six.pdf" 2>/dev/null && eq "6-page PDF = 422 TOO_MANY_PAGES" "$(code -b "$JAR" -F "file=@$TMP/six.pdf;type=application/pdf" "$API/api/v1/letters")/$(jq -r .error.code "$TMP/body")" "422/TOO_MANY_PAGES" || bad "6-page PDF" "pdfunite missing"
head -c 11000000 /dev/zero > "$TMP/big.pdf"; printf '%%PDF-' | dd of="$TMP/big.pdf" conv=notrunc 2>/dev/null
eq "11 MB file = 413 FILE_TOO_LARGE" "$(code -b "$JAR" -F "file=@$TMP/big.pdf;type=application/pdf" "$API/api/v1/letters")/$(jq -r .error.code "$TMP/body")" "413/FILE_TOO_LARGE"
eq "unknown letter = 404" "$(code -b "$JAR" "$API/api/v1/letters/00000000-0000-4000-8000-000000000000")" 404

# --- DELETE (GDPR, AC9.2) ---
eq "DELETE letter = 204" "$(code -b "$JAR" -X DELETE "$API/api/v1/letters/$LID")" 204
eq "GET deleted letter = 404" "$(code -b "$JAR" "$API/api/v1/letters/$LID")" 404
eq "DB: Letter row gone" "$(sql "select count(*) from \"Letter\" where id='$LID'")" 0
eq "DB: Analysis rows gone" "$(sql "select count(*) from \"Analysis\" where \"letterId\"='$LID'")" 0
eq "DB: Explanation rows gone" "$(sql "select count(*) from \"Explanation\" where \"letterId\"='$LID'")" 0
eq "MinIO: object gone" "$($MC ls --recursive "$MC_ALIAS/$BUCKET" 2>/dev/null | grep -c "$LID")" 0
eq "second DELETE = 404" "$(code -b "$JAR" -X DELETE "$API/api/v1/letters/$LID")" 404

# --- /health 503 when redis goes away. Uses a private throw-away redis (:6391) + a second API instance (:4001),
#     so the shared redis on :6379 is never stopped. ---
if [ -f "$API_DIR/dist/main.js" ] && command -v redis-server >/dev/null && [ -z "${SKIP_REDIS_DOWN:-}" ]; then
  redis-server --port 6391 --bind 127.0.0.1 --save "" --appendonly no >/dev/null & PIDR=$!
  sleep 1
  ( cd "$API_DIR" && PORT=4001 REDIS_URL=redis://127.0.0.1:6391 exec node dist/main.js >"$TMP/api2.log" 2>&1 ) & PID2=$!
  for _ in $(seq 1 60); do C=$(code http://localhost:4001/health); [ "$C" = 200 ] && break; sleep 0.5; done
  eq "second instance healthy before redis stops" "$C" 200
  kill "$PIDR"; wait "$PIDR" 2>/dev/null; PIDR=
  sleep 1
  eq "health with redis stopped = 503 degraded" "$(code http://localhost:4001/health)/$(jq -r '[.status,.db,.redis,.storage]|join(",")' "$TMP/body")" "503/degraded,ok,down,ok"
fi

# cleanup test user (cascade)
sql "delete from \"User\" where id='$UID_'" >/dev/null
echo; echo "smoke: $pass passed, $fail failed"; [ "$fail" = 0 ]

