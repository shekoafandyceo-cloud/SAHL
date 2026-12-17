-- بيانات محلية بشكل الحي يوم 17 ديسمبر 2026 (بعد ship_rank_pull + ship_rank_review_fixes) — أرقام وهمية كلها.
--   400 أوردر معدود قديم (10% «جديد») · 53 أوردر من 16 ديسمبر 10:08Z (49 «found» بعدّ صفر ونسبة + 4 مش معروفين · واحد تليفونه اتعدّل) ·
--   10 مستنيين من غير سؤال · سجل التشغيل: ناجح لحد 17 ديسمبر 00:49Z ثم 321 `rate_limited` كل دقيقتين لحد 12:01Z · الـcron متوقف.

-- jt_sync_health = نسخة الحي (17 أكتوبر — من غير eo_stale · فيها ofd)
create or replace function public.jt_sync_health()
 returns jsonb language sql stable security definer set search_path to 'public', 'app'
as $function$
  select case when not public.is_tenant_admin() then null else jsonb_build_object(
    'enabled', exists (select 1 from tenants t where t.id = app.current_tenant_id() and t.shipping_provider = 'jt'),
    'now', now(),
    'trace_last_ok', (select max(ran_at) from jt_sync_runs where job = 'trace_sync' and ok),
    'trace_last_run', (select max(ran_at) from jt_sync_runs where job = 'trace_sync'),
    'trace_last_error', (select error from jt_sync_runs where job = 'trace_sync' and not ok order by ran_at desc limit 1),
    'fee_stuck', (select coalesce(jsonb_agg(o.order_uid order by o.status_changed_at), '[]'::jsonb) from orders o
       where o.tenant_id = app.current_tenant_id() and o.shipping_carrier = 'jt' and o.status = 'Delivered'
         and not coalesce(o.jt_fee_final, false) and o.status_changed_at < now() - interval '24 hours'),
    'unmapped_48h', (select count(*) from jt_events e where e.apply_note = 'unmapped'
       and e.received_at > now() - interval '48 hours' and (e.tenant_id is null or e.tenant_id = app.current_tenant_id())),
    'cod_mismatch', (select coalesce(jsonb_agg(jsonb_build_object('uid', o.order_uid, 'total', o.total_cost,
         'jt', o.jt_cod_amount, 'status', o.status) order by o.created_at desc), '[]'::jsonb) from orders o
       where o.tenant_id = app.current_tenant_id() and o.shipping_carrier = 'jt' and o.jt_cod_amount is not null
         and o.jt_cod_amount <> o.total_cost
         and o.status not in ('cancelled', 'Returned to business', 'returned', 'Returned to business2')),
    'rank_enabled', exists (select 1 from vault.secrets s where s.name = 'bosta_rank_key:' || app.current_tenant_id()::text),
    'rank_stale', (select count(*) from orders o where o.tenant_id = app.current_tenant_id() and o.ship_rank_at is null
       and o.created_at >= now() - interval '72 hours' and o.created_at < now() - interval '15 minutes'
       and app.ship_rank_p10(o.phone) is not null),
    'rank_last_ok', (select max(ran_at) from ship_rank_runs where ok),
    'rank_last_error', (select error from ship_rank_runs r where not r.ok
       and r.ran_at > coalesce((select max(ran_at) from ship_rank_runs where ok), '-infinity') order by r.ran_at desc limit 1),
    'ofd', app.wa_ofd_health(app.current_tenant_id())
  ) end;
$function$;
revoke all on function public.jt_sync_health() from public, anon;
grant execute on function public.jt_sync_health() to authenticated, service_role;

insert into public.tenants values ('9c58b214-f11d-4de5-afc7-a0de0b903f36', '3ataba', 'jt');
insert into public.user_profiles (id, tenant_id, full_name, role, created_at) values
 ('240af4d5-b947-4975-84d0-d2e589f6f935', '9c58b214-f11d-4de5-afc7-a0de0b903f36', 'shekoz', 'admin', '2026-04-01'),
 ('1a89d89a-034c-437c-b603-c01fb3df0c39', '9c58b214-f11d-4de5-afc7-a0de0b903f36', 'ebrahim', 'employee', '2026-05-01');
insert into vault.secrets (name, secret) values ('bosta_rank_key:9c58b214-f11d-4de5-afc7-a0de0b903f36', 'local-test-key');
insert into public.platform_settings (key, value) values ('jt_diag_token', 'local-diag-token-000000000000000000');
select cron.schedule('sahl-ship-rank-sync', '1-59/2 * * * *', $cron$
  select net.http_post(
    url := 'https://gdphjfhelxaofugyiknb.supabase.co/functions/v1/ship-rank-sync',
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-diag-token', (select value from public.platform_settings where key = 'jt_diag_token')),
    timeout_milliseconds := 60000)
  where exists (select 1 from public.ship_rank_candidates_v1(1, null));
$cron$);
select cron.alter_job(job_id := (select jobid from cron.job where jobname = 'sahl-ship-rank-sync'), active := false);

-- 400 أوردر قديم (قبل 16 ديسمبر 09:00Z) — الخام من الدالة القديمة نفسها
insert into public.orders (tenant_id, order_uid, phone, alt_phone, created_at, ship_rank, ship_rank_n, ship_rank_alt, ship_rank_alt_n, ship_rank_at, ship_rank_raw)
select '9c58b214-f11d-4de5-afc7-a0de0b903f36', (20000 + g)::text, x.ph, x.alt, x.ts,
       (x.pr ->> 'rate')::numeric, (x.pr ->> 'delivered')::int + (x.pr ->> 'returned')::int,
       (x.al ->> 'rate')::numeric, case when x.al is null then null else (x.al ->> 'delivered')::int + (x.al ->> 'returned')::int end,
       x.ts + interval '90 seconds',
       jsonb_build_object('at', x.ts + interval '90 seconds', 'primary', x.pr, 'alt', x.al,
                          'unknown_checks', case when (x.pr ->> 'rate') is null and (x.al is null or (x.al ->> 'rate') is null) then 2 else 0 end)
from generate_series(1, 400) g
cross join lateral (
  select '010' || lpad(g::text, 8, '0') as ph,
         case when g % 3 = 0 then '010' || lpad(g::text, 8, '0') when g % 7 = 0 then '011' || lpad(g::text, 8, '0') end as alt,
         timestamptz '2026-12-06 00:00:00+00' + g * interval '37 minutes' as ts,
         (g * 7) % 23 as d, (g * 3) % 5 + case when (g * 7) % 23 = 0 then 1 else 0 end as r
) b
cross join lateral (
  select b.ph, b.alt, b.ts,
         app.ship_rank_part(app.ship_rank_p10(b.ph), case when g % 10 = 0 then null else jsonb_build_object(
           'consigneePhone', '+20' || app.ship_rank_p10(b.ph), 'deliveredDeliveriesCount', b.d, 'returnedDeliveriesCount', b.r,
           'deliverySuccessRate', round(100.0 * b.d / nullif(b.d + b.r, 0), 4)) end) as pr
) p
cross join lateral (
  select p.ph, p.alt, p.ts, p.pr,
         case when p.alt is null then null when p.alt = p.ph then p.pr else app.ship_rank_part(app.ship_rank_p10(p.alt), null) end as al
) x;

-- 53 أوردر من 16 ديسمبر 10:08Z — «found» بعدّ صفر ونسبة (الشكل الجديد) بالدالة القديمة = «جديد»
insert into public.orders (tenant_id, order_uid, phone, alt_phone, created_at, ship_rank, ship_rank_n, ship_rank_alt, ship_rank_alt_n, ship_rank_at, ship_rank_raw)
select '9c58b214-f11d-4de5-afc7-a0de0b903f36', (21567 + g)::text, x.ph, x.alt, x.ts,
       (x.pr ->> 'rate')::numeric, (x.pr ->> 'delivered')::int + (x.pr ->> 'returned')::int,
       (x.al ->> 'rate')::numeric, case when x.al is null then null else (x.al ->> 'delivered')::int + (x.al ->> 'returned')::int end,
       x.ts + interval '33 minutes',
       jsonb_build_object('at', x.ts + interval '33 minutes', 'primary', x.pr, 'alt', x.al, 'unknown_checks', 2)
from generate_series(1, 53) g
cross join lateral (
  select '012' || lpad(g::text, 8, '0') as ph,
         case when g = 20 then '015' || lpad(g::text, 8, '0')          -- الأساسي مش معروف والإضافي ليه نسبة
              when g % 9 = 0 then '015' || lpad(g::text, 8, '0')       -- إضافي مختلف وليه نسبة
              when g % 11 = 0 then '011' || lpad(g::text, 8, '0')      -- إضافي مختلف ومش معروف
              when g % 4 = 0 then '012' || lpad(g::text, 8, '0') end as alt,   -- إضافي = الأساسي
         timestamptz '2026-12-16 10:08:00+00' + (g - 1) * interval '16 minutes' as ts,
         case when g = 5 then 0 when g = 3 then 0 when g = 33 then 0 when g = 37 then 15 else (g * 17) % 101 end as br
) b
cross join lateral (
  select b.ph, b.alt, b.ts, b.br,
         app.ship_rank_part(app.ship_rank_p10(b.ph), case when g % 13 = 0 or g = 20 then null else jsonb_build_object(
           'consigneePhone', '+20' || app.ship_rank_p10(b.ph), 'deliveredDeliveriesCount', 0, 'returnedDeliveriesCount', 0,
           'deliverySuccessRate', b.br) end) as pr
) p
cross join lateral (
  select p.ph, p.alt, p.ts, p.pr,
         case when p.alt is null then null
              when p.alt = p.ph then p.pr
              when left(p.alt, 3) = '015' then app.ship_rank_part(app.ship_rank_p10(p.alt), jsonb_build_object(
                'deliveredDeliveriesCount', 0, 'returnedDeliveriesCount', 0, 'deliverySuccessRate', 40))
              else app.ship_rank_part(app.ship_rank_p10(p.alt), null) end as al
) x;
-- واحد تليفونه اتعدّل بعد السؤال (التصليح لازم يسيبه)
update public.orders set phone = '01299999999' where order_uid = '21574';

-- 10 مستنيين من غير سؤال (من 02:13Z النهارده) + واحد رقمه مش موبايل
insert into public.orders (tenant_id, order_uid, phone, alt_phone, created_at)
select '9c58b214-f11d-4de5-afc7-a0de0b903f36', (21620 + g)::text, case when g = 4 then '0224567890' else '010' || lpad((9000 + g)::text, 8, '0') end,
       case when g % 3 = 0 then '011' || lpad((9000 + g)::text, 8, '0') end,
       timestamptz '2026-12-17 02:13:00+00' + (g - 1) * interval '58 minutes'
from generate_series(1, 11) g;

-- سجل التشغيل: واحد لكل أوردر قديم · اتنين لكل أوردر من الـ53 (السؤال + إعادته بعد 30 دقيقة) · ثم 321 رفض
insert into public.ship_rank_runs (ran_at, ok, candidates, tally)
select o.ship_rank_at, true, 1,
       case when o.ship_rank_n > 0 then '{"rated":1,"phones_asked":1,"phones_known":1}'::jsonb else '{"new_customer":1,"phones_asked":1}'::jsonb end
from public.orders o where o.ship_rank_at is not null and o.created_at < timestamptz '2026-12-16 09:00:00+00';
insert into public.ship_rank_runs (ran_at, ok, candidates, tally)
select o.created_at + d.dt, true, 1, '{"new_customer":1,"phones_asked":1,"phones_known":1}'::jsonb
from public.orders o cross join (values (interval '1 minute'), (interval '33 minutes')) d(dt)
where o.ship_rank_at is not null and o.created_at >= timestamptz '2026-12-16 09:00:00+00';
insert into public.ship_rank_runs (ran_at, ok, candidates, tally, error)
select t, false, 5, '{}'::jsonb, 'rate_limited'
from generate_series(timestamptz '2026-12-17 01:21:02+00', timestamptz '2026-12-17 12:01:02+00', interval '2 minutes') t;
