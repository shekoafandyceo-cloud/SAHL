#!/usr/bin/env bash
# بيشغّل الـshim وشركات الشحن المتقلّدة والدوال محلياً. DENO=مسار deno · NODE_PKGS=ملف جنب node_modules فيه pg
D="$(cd "$(dirname "$0")" && pwd)"; L=${LOGS:-/tmp/returns-dry}; mkdir -p "$L"; cd "$D"
export SUPABASE_URL=http://127.0.0.1:5599 SUPABASE_SERVICE_ROLE_KEY=local-service-key SHIM_KEY=local-service-key BOSTA_BASE_URL=http://127.0.0.1:5597/bosta JT_BASE_URL=http://127.0.0.1:5597/jt JT_ENV=production RETURN_FORM_ORIGINS=https://returns.3ataba.com,https://3ataba-returns.pages.dev,http://127.0.0.1:5594
node shim.mjs 5599 >"$L/shim.log" 2>&1 & echo $! >"$L/pids"
node couriers.mjs 5597 >"$L/couriers.log" 2>&1 & echo $! >>"$L/pids"
for x in return-form:5598 return-ship:5596 jt-ship:5595; do FN=${x%%:*} PORT=${x##*:} "${DENO:-deno}" run -A --config deno.json run-ef.ts >"$L/${x%%:*}.log" 2>&1 & echo $! >>"$L/pids"; done
sleep 4; tail -n 2 "$L"/*.log
