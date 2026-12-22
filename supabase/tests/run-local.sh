#!/bin/sh
# Runs the database setup and the access-rule tests on a throwaway local Postgres, then deletes it.
# Needs Postgres installed (for example Postgres.app). Touches no other database.
set -e
DIR=$(mktemp -d)
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
initdb -D "$DIR/data" -U postgres -A trust >/dev/null
pg_ctl -D "$DIR/data" -o "-p 55432 -k $DIR" -l "$DIR/log.txt" start >/dev/null
sleep 2
trap 'pg_ctl -D "$DIR/data" stop >/dev/null; rm -rf "$DIR"' EXIT
psql -h "$DIR" -p 55432 -U postgres -v ON_ERROR_STOP=1 -q -f "$ROOT/supabase/tests/auth_stub.sql"
for f in "$ROOT"/supabase/migrations/*.sql; do psql -h "$DIR" -p 55432 -U postgres -v ON_ERROR_STOP=1 -q -f "$f"; done
for t in "$ROOT"/supabase/tests/*_test.sql; do
  echo "== $(basename "$t")"
  psql -h "$DIR" -p 55432 -U postgres -tA -f "$t" | grep -E '^(PASS|FAIL)|passed,'
  # Each test file starts from an empty database.
  psql -h "$DIR" -p 55432 -U postgres -q -c "truncate auth.users cascade; truncate public.families, public.planners cascade; delete from storage.objects; drop table if exists public.results; drop function if exists public.expect(boolean,text); drop function if exists public.expect_error(text,text);" >/dev/null 2>&1
done
