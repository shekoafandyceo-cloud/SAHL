#!/usr/bin/env bash
# بيعمل داتابيز محلي فاضي ويطبّق عليه الـmigrations (الطلبات v96 + الشحنات v97). محتاج Postgres 15+ محلي شغّال (PGHOST/PGPORT/PGUSER).
set -euo pipefail
D="$(cd "$(dirname "$0")" && pwd)"
M="$D/../../supabase/migrations"
psql -qXd postgres -c 'drop database if exists returns_dry' -c 'create database returns_dry'
psql -qXv ON_ERROR_STOP=1 -d returns_dry -f "$D/local-setup.sql"
psql -qXv ON_ERROR_STOP=1 -1 -d returns_dry -f "$M/20261229233315_return_requests.sql"
psql -qXv ON_ERROR_STOP=1 -d returns_dry -f "$D/local-setup-ship.sql"
python3 "$D/extract-functions.py" | psql -qXv ON_ERROR_STOP=1 -d returns_dry -f -
psql -qXv ON_ERROR_STOP=1 -1 -d returns_dry -f "$M/20261230232102_return_shipments.sql"
psql -qXv ON_ERROR_STOP=1 -1 -d returns_dry -f "$M/20261231020000_return_late_not_suitable.sql"
echo "✓ returns_dry جاهزة"
