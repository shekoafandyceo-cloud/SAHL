-- v97 — مزامنة الشحنات الراجعة كل نص ساعة (اتشغّل على الحي بـexecute_sql 31 ديسمبر 1:3x صباحًا القاهرة — مش في list_migrations). job 16
-- الإيقاف: select cron.unschedule('sahl-return-ship-sync');
select cron.schedule('sahl-return-ship-sync', '11,41 * * * *', $cron$
  select net.http_post(
    url := 'https://gdphjfhelxaofugyiknb.supabase.co/functions/v1/return-ship',
    body := jsonb_build_object('action', 'sync'),
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-diag-token', (select value from public.platform_settings where key = 'jt_diag_token')),
    timeout_milliseconds := 120000)
  where exists (select 1 from public.return_shipments where state in ('requested', 'picked', 'transit'));
$cron$);
