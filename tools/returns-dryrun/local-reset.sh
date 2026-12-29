#!/usr/bin/env bash
# بيعمل داتابيز محلي فاضي ويطبّق عليه الـmigration. محتاج Postgres 15+ محلي شغّال (PGHOST/PGPORT/PGUSER).
set -euo pipefail
D="$(cd "$(dirname "$0")" && pwd)"
psql -qXd postgres -c 'drop database if exists returns_dry' -c 'create database returns_dry'
psql -qXv ON_ERROR_STOP=1 -d returns_dry -f "$D/local-setup.sql"
psql -qXv ON_ERROR_STOP=1 -1 -d returns_dry -f "$D/../../supabase/migrations/20261229233315_return_requests.sql"
echo "✓ returns_dry جاهزة"
