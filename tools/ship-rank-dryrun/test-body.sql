  -- ═══ T1) app.ship_rank_part ═══
  res := res || jsonb_build_object('part', jsonb_build_object(
    'counted',        app.ship_rank_part('1000000001', '{"deliveredDeliveriesCount":22,"returnedDeliveriesCount":2,"deliverySuccessRate":91.6667}'::jsonb) - 'phone10',
    'rate_only',      app.ship_rank_part('1000000001', '{"deliveredDeliveriesCount":0,"returnedDeliveriesCount":0,"deliverySuccessRate":83.3333}'::jsonb) - 'phone10',
    --@local
    'rate_only_zero', app.ship_rank_part('1000000001', '{"deliveredDeliveriesCount":0,"returnedDeliveriesCount":0,"deliverySuccessRate":0}'::jsonb) - 'phone10',
    'no_counts_rate', app.ship_rank_part('1000000001', '{"deliverySuccessRate":75}'::jsonb) - 'phone10',
    'zero_no_rate',   app.ship_rank_part('1000000001', '{"deliveredDeliveriesCount":0,"returnedDeliveriesCount":0}'::jsonb) - 'phone10',
    'zero_null_rate', app.ship_rank_part('1000000001', '{"deliveredDeliveriesCount":0,"returnedDeliveriesCount":0,"deliverySuccessRate":null}'::jsonb) - 'phone10',
    'no_fields',      app.ship_rank_part('1000000001', '{"somethingNew":1}'::jsonb) - 'phone10',
    'rate_string',    app.ship_rank_part('1000000001', '{"deliveredDeliveriesCount":0,"returnedDeliveriesCount":0,"deliverySuccessRate":"abc"}'::jsonb) - 'phone10',
    'rate_150',       app.ship_rank_part('1000000001', '{"deliveredDeliveriesCount":0,"returnedDeliveriesCount":0,"deliverySuccessRate":150}'::jsonb) - 'phone10',
    'null_row',       app.ship_rank_part('1000000001', null) - 'phone10',
    --@end
    'str_counts',     app.ship_rank_part('1000000001', '{"deliveredDeliveriesCount":"3","returnedDeliveriesCount":"1","deliverySuccessRate":75}'::jsonb) - 'phone10'));
  -- كل الصفوف المعدودة القديمة: الدالة الجديدة = اللي اتخزّن بالحرف
  select jsonb_build_object('rows', count(*), 'same', count(*) filter (where q.newp = q.oldp)) into j from (
    select o.ship_rank_raw -> 'primary' as oldp,
           app.ship_rank_part(o.ship_rank_raw #>> '{primary,phone10}', jsonb_build_object(
             'deliveredDeliveriesCount', o.ship_rank_raw #> '{primary,delivered}',
             'returnedDeliveriesCount',  o.ship_rank_raw #> '{primary,returned}',
             'deliverySuccessRate',      o.ship_rank_raw #> '{primary,bosta_rate}')) as newp
    from public.orders o
    where o.ship_rank_at is not null and o.created_at < timestamptz '2026-12-16 09:00:00+00'
      and (o.ship_rank_raw #>> '{primary,found}')::boolean) q;
  res := res || jsonb_build_object('part_hist', j);

  -- ═══ C1) البوابة على الحالة الحقيقية (قبل أي صف صناعي) ═══
  res := res || jsonb_build_object(
    'gate_now',    app.ship_rank_gate(now()),
    'gate_plus7h', app.ship_rank_gate(now() + interval '7 hours'),
    'gate_plus21h', app.ship_rank_gate(now() + interval '21 hours'),
    'gate_plus22h', app.ship_rank_gate(now() + interval '22 hours'));

  -- ═══ D) البانر (أدمن حقيقي) ═══
  perform set_config('request.jwt.claims', json_build_object('role', 'authenticated', 'sub',
    (select up.id from public.user_profiles up where up.tenant_id = TEN and up.role = 'admin' and coalesce(up.active, false) order by up.created_at limit 1))::text, true);
  j := public.jt_sync_health();
  res := res || jsonb_build_object('health', jsonb_build_object('rank_enabled', j -> 'rank_enabled', 'rank_stale', j -> 'rank_stale',
    'rank_last_error', j -> 'rank_last_error', 'rank_gate', j -> 'rank_gate', 'rank_next_try', j -> 'rank_next_try',
    'rank_fails', j -> 'rank_fails', 'rank_cron_active', j -> 'rank_cron_active', 'keys', (select count(*) from jsonb_object_keys(j))));
  perform set_config('request.jwt.claims', '', true);

  -- ═══ E) تصليح 16 ديسمبر ═══
  select count(*) into n from public.orders o where o.created_at >= timestamptz '2026-12-16 09:00:00+00'
     and o.ship_rank_at is not null and o.ship_rank is null and o.ship_rank_alt is null;
  execute fix;
  get diagnostics k = row_count;
  select jsonb_build_object(
      'new_before', n, 'updated', k,
      'repaired', count(*) filter (where o.ship_rank_raw ? 'repaired'),
      'stamp_eq', count(*) filter (where o.ship_rank_raw ? 'repaired' and o.ship_rank_at = o.updated_at),
      'by_primary', count(*) filter (where o.ship_rank_raw ? 'repaired' and o.ship_rank is not null and o.ship_rank_n is null),
      'by_alt_only', count(*) filter (where o.ship_rank_raw ? 'repaired' and o.ship_rank is null and o.ship_rank_alt is not null and o.ship_rank_alt_n is null),
      'good_80', count(*) filter (where o.ship_rank_raw ? 'repaired' and coalesce(o.ship_rank, o.ship_rank_alt) >= 80),
      'mid_50', count(*) filter (where o.ship_rank_raw ? 'repaired' and coalesce(o.ship_rank, o.ship_rank_alt) >= 50 and coalesce(o.ship_rank, o.ship_rank_alt) < 80),
      'low', count(*) filter (where o.ship_rank_raw ? 'repaired' and coalesce(o.ship_rank, o.ship_rank_alt) < 50),
      'still_new', count(*) filter (where o.ship_rank_at is not null and o.ship_rank is null and o.ship_rank_alt is null),
      'still_candidates_recheck', count(*) filter (where o.ship_rank_raw ? 'repaired' and coalesce((o.ship_rank_raw ->> 'unknown_checks')::int, 0) = 1),
      'sample', (select jsonb_agg(jsonb_build_object('uid', s.order_uid, 'rank', s.ship_rank, 'n', s.ship_rank_n, 'alt', s.ship_rank_alt, 'alt_n', s.ship_rank_alt_n,
                    'p', (s.ship_rank_raw -> 'primary') - 'phone10') order by s.order_uid)
                 from public.orders s where s.order_uid in ('21568', '21570', '21600', '21604') and s.tenant_id = TEN))
    into j
  from public.orders o where o.created_at >= timestamptz '2026-12-16 09:00:00+00';
  res := res || jsonb_build_object('repair', j);
  -- إعادة التشغيل = صفر
  execute fix;
  get diagnostics k = row_count;
  res := res || jsonb_build_object('repair_rerun_updated', k);

  -- ═══ A/B) ship_rank_apply_v2 على أوردرات حقيقية (كله راجع) ═══
  select array_agg(z.id order by z.created_at desc), array_agg(app.ship_rank_p10(z.phone) order by z.created_at desc),
         array_agg(app.ship_rank_p10(z.alt_phone) order by z.created_at desc)
    into ids, p10s, alts
  from (select o.id, o.created_at, o.phone, o.alt_phone from public.orders o
        where o.tenant_id = TEN and app.ship_rank_p10(o.phone) is not null and o.created_at > now() - interval '6 days'
        order by o.created_at desc limit 40) z;
  execute $f$ create function pg_temp.it(p_id uuid, p_p10 text, p_alt text, p_pr jsonb, p_al jsonb) returns jsonb language sql as
    $i$ select jsonb_build_object('order_id', p_id, 'p10', p_p10, 'alt10', p_alt, 'primary', p_pr, 'alt', p_al) $i$ $f$;
  execute $f$ create function pg_temp.snap(p_id uuid) returns jsonb language sql as
    $i$ select jsonb_build_object('rank', o.ship_rank, 'n', o.ship_rank_n, 'alt', o.ship_rank_alt, 'alt_n', o.ship_rank_alt_n,
          'asked_now', o.ship_rank_at = now(), 'stamp_eq', o.ship_rank_at = o.updated_at, 'unk', o.ship_rank_raw -> 'unknown_checks',
          'ro', o.ship_rank_raw #> '{primary,rate_only}', 'alt_ro', o.ship_rank_raw #> '{alt,rate_only}')
        from public.orders o where o.id = p_id $i$ $f$;
  -- تاريخ سليم (أحدث تشغيل = 25 معدود)
  insert into public.ship_rank_runs (ran_at, ok, candidates, tally) values (now() + interval '1 second', true, 25, '{"rated":25}');

  r := public.ship_rank_apply_v2(jsonb_build_array(pg_temp.it(ids[1], p10s[1], alts[1], ro, case when alts[1] = p10s[1] then ro end)));
  res := res || jsonb_build_object('A1_rate_only', jsonb_build_object('ret', r, 'row', pg_temp.snap(ids[1])));
  r := public.ship_rank_apply_v2(jsonb_build_array(pg_temp.it(ids[2], p10s[2], alts[2], null, null)));
  res := res || jsonb_build_object('A2_new', jsonb_build_object('ret', r, 'row', pg_temp.snap(ids[2])));
  r := public.ship_rank_apply_v2(jsonb_build_array(pg_temp.it(ids[2], p10s[2], alts[2], null, null)));
  res := res || jsonb_build_object('A2b_new_again_unk', pg_temp.snap(ids[2]) -> 'unk');
  r := public.ship_rank_apply_v2(jsonb_build_array(pg_temp.it(ids[3], p10s[3], alts[3], cnt, case when alts[3] = p10s[3] then cnt end)));
  res := res || jsonb_build_object('A3_counted', jsonb_build_object('ret', r, 'row', pg_temp.snap(ids[3])));
  j := pg_temp.snap(ids[4]);
  r := public.ship_rank_apply_v2(jsonb_build_array(pg_temp.it(ids[4], p10s[4], alts[4], bad, null)));
  res := res || jsonb_build_object('A4_bad_row', jsonb_build_object('ret', r, 'unchanged', (pg_temp.snap(ids[4]) - 'asked_now') = (j - 'asked_now')));
  r := public.ship_rank_apply_v2(jsonb_build_array(pg_temp.it(ids[5], p10s[5], alts[5], ro0, case when alts[5] = p10s[5] then ro0 end)));
  res := res || jsonb_build_object('A5_zero', jsonb_build_object('ret', r, 'row', pg_temp.snap(ids[5])));
  select min(g) into ai from generate_subscripts(ids, 1) g where g > 20 and alts[g] is not null and alts[g] <> p10s[g];
  if ai is not null then
    r := public.ship_rank_apply_v2(jsonb_build_array(pg_temp.it(ids[ai], p10s[ai], alts[ai], null, '{"deliveredDeliveriesCount":0,"returnedDeliveriesCount":0,"deliverySuccessRate":40}'::jsonb)));
    res := res || jsonb_build_object('A7_alt_rate_only', jsonb_build_object('ret', r, 'row', pg_temp.snap(ids[ai])));
  end if;
  -- التليفون اتغيّر من ساعة السؤال = مفيش كتابة
  r := public.ship_rank_apply_v2(jsonb_build_array(pg_temp.it(ids[6], '1000000009', alts[6], cnt, null)));
  res := res || jsonb_build_object('A8_phone_changed', r);

  -- الحارس: دفعة 8 كلها «مش معروف» / كلها 0% / 5 معدود + 3 جديد
  select md5(string_agg(coalesce(o.ship_rank_at::text, '-') || coalesce(o.ship_rank::text, '-'), '|' order by o.id)) into h1 from public.orders o where o.id = any(ids[10:17]);
  select jsonb_agg(pg_temp.it(ids[g], p10s[g], alts[g], null, null)) into j from generate_series(10, 17) g;
  r := public.ship_rank_apply_v2(j);
  select md5(string_agg(coalesce(o.ship_rank_at::text, '-') || coalesce(o.ship_rank::text, '-'), '|' order by o.id)) into h2 from public.orders o where o.id = any(ids[10:17]);
  res := res || jsonb_build_object('B1_all_new', jsonb_build_object('ret', r, 'no_write', h1 = h2));
  --@local
  select jsonb_agg(pg_temp.it(ids[g], p10s[g], alts[g], ro0, case when alts[g] = p10s[g] then ro0 end)) into j from generate_series(10, 17) g;
  r := public.ship_rank_apply_v2(j);
  select md5(string_agg(coalesce(o.ship_rank_at::text, '-') || coalesce(o.ship_rank::text, '-'), '|' order by o.id)) into h2 from public.orders o where o.id = any(ids[10:17]);
  res := res || jsonb_build_object('B2_all_zero', jsonb_build_object('ret', r, 'no_write', h1 = h2));
  r := public.ship_rank_apply_v2(j, false);
  res := res || jsonb_build_object('B2b_all_zero_forced', r);
  select jsonb_agg(pg_temp.it(ids[g], p10s[g], alts[g], case when g <= 14 then cnt end, case when g <= 14 and alts[g] = p10s[g] then cnt end)) into j from generate_series(10, 17) g;
  r := public.ship_rank_apply_v2(j);
  res := res || jsonb_build_object('B3_5rated_3new', r);
  -- تاريخ بايظ (أحدث تشغيل = 20 «جديد») + دفعة صغيرة
  insert into public.ship_rank_runs (ran_at, ok, candidates, tally) values (now() + interval '2 seconds', true, 20, '{"new_customer":20}');
  j := pg_temp.snap(ids[18]);
  r := public.ship_rank_apply_v2(jsonb_build_array(pg_temp.it(ids[18], p10s[18], alts[18], null, null)));
  res := res || jsonb_build_object('B4_small_new_poisoned', jsonb_build_object('ret', r, 'no_write', (pg_temp.snap(ids[18]) - 'asked_now') = (j - 'asked_now')));
  r := public.ship_rank_apply_v2(jsonb_build_array(pg_temp.it(ids[18], p10s[18], alts[18], null, null)), false);
  res := res || jsonb_build_object('B4b_forced', r);
  r := public.ship_rank_apply_v2(jsonb_build_array(pg_temp.it(ids[19], p10s[19], alts[19], cnt, case when alts[19] = p10s[19] then cnt end)));
  res := res || jsonb_build_object('B5_small_rated_poisoned', r);
  -- 12 أوردر تاريخ نصهم 0% + دفعة صغيرة 0%
  insert into public.ship_rank_runs (ran_at, ok, candidates, tally) values (now() + interval '3 seconds', true, 20, '{"rate_only":20,"zero_rate":11}');
  r := public.ship_rank_apply_v2(jsonb_build_array(pg_temp.it(ids[20], p10s[20], alts[20], ro0, case when alts[20] = p10s[20] then ro0 end)));
  res := res || jsonb_build_object('B6_small_zero_poisoned', r);

  -- ═══ C2..C7) البوابة على خط زمني صناعي (كل سيناريو بعد اللي قبله) ═══
  t0 := now() + interval '10 days';
  insert into public.ship_rank_runs (ran_at, ok, candidates, tally) values (t0, true, 1, '{"rated":1}');
  res := res || jsonb_build_object('C2_after_ok', app.ship_rank_gate(t0 + interval '1 minute') - 'next_try');
  w := '{}';
  for g in 1..7 loop
    insert into public.ship_rank_runs (ran_at, ok, candidates, tally, error) values (t0 + make_interval(days => g), false, 1, '{}', 'rate_limited');
    j := app.ship_rank_gate(t0 + make_interval(days => g, secs => 5));
    w := w || (j ->> 'wait_min')::int;
    if g = 1 then res := res || jsonb_build_object('C3_first_429', j); end if;
  end loop;
  res := res || jsonb_build_object('C3_waits_429', to_jsonb(w),
    'C3_after_wait', app.ship_rank_gate(t0 + make_interval(days => 7, mins => 361)) ->> 'reason');
  t0 := now() + interval '30 days';
  insert into public.ship_rank_runs (ran_at, ok, candidates, tally) values (t0, true, 1, '{"rated":1}');
  w := '{}';
  for g in 1..5 loop
    insert into public.ship_rank_runs (ran_at, ok, candidates, tally, error) values (t0 + make_interval(days => g), false, 1, '{}',
      case when g % 2 = 1 then 'bad_row' else 'new_share_spike' end);
    w := w || (app.ship_rank_gate(t0 + make_interval(days => g, secs => 5)) ->> 'wait_min')::int;
  end loop;
  res := res || jsonb_build_object('C4_waits_shape', to_jsonb(w));
  t0 := now() + interval '50 days';
  insert into public.ship_rank_runs (ran_at, ok, candidates, tally) values (t0, true, 1, '{"rated":1}');
  w := '{}';
  for g in 1..7 loop
    insert into public.ship_rank_runs (ran_at, ok, candidates, tally, error) values (t0 + make_interval(days => g), false, 1, '{}',
      case when g % 2 = 1 then 'fetch_error' else 'http_502' end);
    w := w || (app.ship_rank_gate(t0 + make_interval(days => g, secs => 5)) ->> 'wait_min')::int;
  end loop;
  res := res || jsonb_build_object('C5_waits_transient', to_jsonb(w));
  -- سقف اليوم: 90 نداء ناجح في آخر 24 ساعة
  t0 := now() + interval '70 days';
  insert into public.ship_rank_runs (ran_at, ok, candidates, tally) select t0 - make_interval(mins => g), true, 1, '{"rated":1}' from generate_series(1, 90) g;
  j := app.ship_rank_gate(t0);
  res := res || jsonb_build_object('C6_day_cap', jsonb_build_object('reason', j -> 'reason', 'calls', j -> 'calls_24h',
    'next_is_oldest_plus_24h', (j ->> 'next_try')::timestamptz = t0 - interval '90 minutes' + interval '24 hours'));
  update public.platform_settings set value = '200' where key = 'ship_rank_day_cap';
  res := res || jsonb_build_object('C6b_cap_200', app.ship_rank_gate(t0) ->> 'reason');
  update public.platform_settings set value = 'abc' where key = 'ship_rank_day_cap';
  res := res || jsonb_build_object('C6c_cap_garbage_falls_to_90', app.ship_rank_gate(t0) ->> 'reason');
  update public.platform_settings set value = '90' where key = 'ship_rank_day_cap';
  -- برّه المواعيد: جمعة 03:00 القاهرة
  t0 := (date_trunc('week', (now() + interval '90 days') at time zone 'Africa/Cairo') + interval '4 days 3 hours') at time zone 'Africa/Cairo';
  insert into public.ship_rank_runs (ran_at, ok, candidates, tally) values (t0, true, 1, '{"rated":1}');
  res := res || jsonb_build_object('C7_off_gap0', app.ship_rank_gate(t0 + interval '10 minutes') ->> 'reason');
  update public.platform_settings set value = '60' where key = 'ship_rank_off_gap_min';
  j := app.ship_rank_gate(t0 + interval '10 minutes');
  res := res || jsonb_build_object('C7_off_gap60', jsonb_build_object('reason', j -> 'reason', 'work', j -> 'work_hours',
      'next_ok', (j ->> 'next_try')::timestamptz = t0 + interval '60 minutes'),
    'C7_off_gap60_after61', app.ship_rank_gate(t0 + interval '61 minutes') ->> 'reason');
  -- السبت 12:00 = مواعيد — الفاصل مابيتطبّقش
  insert into public.ship_rank_runs (ran_at, ok, candidates, tally) values (t0 + interval '1 day 9 hours', true, 1, '{"rated":1}');
  j := app.ship_rank_gate(t0 + interval '1 day 9 hours 3 minutes');
  res := res || jsonb_build_object('C7_work_hours', jsonb_build_object('reason', j -> 'reason', 'work', j -> 'work_hours'));
  update public.platform_settings set value = '0' where key = 'ship_rank_off_gap_min';
  --@end

  -- ═══ F) الـcron والصلاحيات ═══
  res := res || jsonb_build_object('cron', (select jsonb_build_object('active', c.active, 'gate', position('ship_rank_gate' in c.command) > 0,
      'old_where', position('ship_rank_candidates_v1(1, null)' in c.command) > 0) from cron.job c where c.jobname = 'sahl-ship-rank-sync'),
    'acl', jsonb_build_object(
      'apply_v2_anon', has_function_privilege('anon', 'public.ship_rank_apply_v2(jsonb, boolean)', 'execute'),
      'apply_v2_auth', has_function_privilege('authenticated', 'public.ship_rank_apply_v2(jsonb, boolean)', 'execute'),
      'apply_v2_service', has_function_privilege('service_role', 'public.ship_rank_apply_v2(jsonb, boolean)', 'execute'),
      'gate_auth', has_function_privilege('authenticated', 'app.ship_rank_gate(timestamptz)', 'execute'),
      'gate_safe_auth', has_function_privilege('authenticated', 'app.ship_rank_gate_safe()', 'execute'),
      'part_auth', has_function_privilege('authenticated', 'app.ship_rank_part(text, jsonb)', 'execute'),
      'health_auth', has_function_privilege('authenticated', 'public.jt_sync_health()', 'execute'),
      'health_anon', has_function_privilege('anon', 'public.jt_sync_health()', 'execute'),
      'apply_v1_still_there', to_regprocedure('public.ship_rank_apply_v1(jsonb)') is not null),
    'settings', (select jsonb_object_agg(s.key, s.value) from public.platform_settings s where s.key like 'ship_rank_%'));
