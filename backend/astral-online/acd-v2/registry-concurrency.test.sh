#!/usr/bin/env bash
# Only run against a disposable PostgreSQL CI database. Writes test reservations.
set -euo pipefail
[[ "${CI:-}" == true && "${PGHOST:-}" == 127.0.0.1 && "${PGDATABASE:-}" == acceptance ]]
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
reserve() {
  psql -XAt -v ON_ERROR_STOP=1 -v req="$1" -v role_key="$2" -v cid="$3" <<'SQL'
begin;
set local statement_timeout='12s';
select astral_acd_v2.reserve_batch(
 :'req'::uuid,jsonb_build_array(jsonb_build_object('key',:'role_key','characterId',:'cid','expectedRevision',0)));
select pg_sleep(0.25);
commit;
SQL
}
race() {
  local a=0 b=0 p1 p2
  reserve "$1" "$2" "$5" >"$tmp/a" 2>&1 & p1=$!
  reserve "$3" "$4" "$5" >"$tmp/b" 2>&1 & p2=$!
  wait "$p1" || a=$?
  wait "$p2" || b=$?
  if [[ "$6" == replay ]]; then
    [[ $a == 0 && $b == 0 ]]
    [[ $(grep -h '"replayed": true' "$tmp/a" "$tmp/b" | wc -l) == 1 ]]
    [[ $(grep -h '"replayed": false' "$tmp/a" "$tmp/b" | wc -l) == 1 ]]
  else
    [[ $a == 0 && $b != 0 ]] || [[ $a != 0 && $b == 0 ]]
    grep -q 'RESERVATION_ID_CONFLICT' "$tmp/a" "$tmp/b"
  fi
  echo "PASS: simultaneous $6 for $5"
}
race 00000000-0000-4000-8000-000000000021 fixture-left \
     00000000-0000-4000-8000-000000000022 fixture-right CHR-995001 collision
race 00000000-0000-4000-8000-000000000023 fixture-retry \
     00000000-0000-4000-8000-000000000023 fixture-retry CHR-995002 replay
