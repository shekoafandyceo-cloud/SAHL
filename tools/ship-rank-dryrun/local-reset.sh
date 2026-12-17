#!/usr/bin/env bash
# قاعدة محلية من الأول بشكل الحي يوم 17 ديسمبر (قبل الـmigration الجديدة). محتاج Postgres محلي شغّال ومتغيّرات PGHOST/PGPORT/PGUSER.
#   tools/ship-rank-dryrun/local-reset.sh            ← قبل الـmigration (للتجربة الراجعة test-run.sql)
#   tools/ship-rank-dryrun/local-reset.sh applied    ← + الـmigrationين الجداد متطبّقين (لتجربة الـEF: test-ef.ts)
set -euo pipefail
cd "$(dirname "$0")/../.."
DB="${PGDATABASE_NAME:-sahl_local}"
psql -d postgres -qAt -c "select pg_terminate_backend(pid) from pg_stat_activity where datname = '$DB' and pid <> pg_backend_pid()" >/dev/null
dropdb --if-exists "$DB"; createdb "$DB"
run() { psql -d "$DB" -q -v ON_ERROR_STOP=1 -f "$1" 2>&1 | grep -v "SET LOCAL can only" || true; }
run tools/ship-rank-dryrun/local-setup.sql
run supabase/migrations/20261010100000_ship_rank_pull.sql
run supabase/migrations/20261010120000_ship_rank_review_fixes.sql
run tools/ship-rank-dryrun/local-seed.sql
if [ "${1:-}" = "applied" ]; then
  run supabase/migrations/20261217130000_ship_rank_backoff_rate_only.sql
  run supabase/migrations/20261217131000_ship_rank_repair_dec16.sql
fi
psql -d "$DB" -Atc "select 'orders=' || count(*) || ' waiting=' || count(*) filter (where ship_rank_at is null) || ' repaired=' || count(*) filter (where ship_rank_raw ? 'repaired') from orders"
