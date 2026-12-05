declare
  r jsonb; rr jsonb; res text := ''; t0 timestamptz; ms numeric;
  v_tenant uuid := '9c58b214-f11d-4de5-afc7-a0de0b903f36';
  v_admin uuid; v_ebr uuid; v_ash uuid; v_abd uuid; v_sab uuid;
  q0 bigint; q1 bigint; denied boolean; ipr record; v_dev uuid; v_at0 timestamptz;
  T_OFF text := 'tok-office-pc-0000000000000000000000000001';
  T_AP  text := 'tok-admin-phone-00000000000000000000000002';
  T_ABD text := 'tok-abdallah-phone-000000000000000000000003';
  T_EBR text := 'tok-ebrahim-phone-0000000000000000000000004';
  T_EB2 text := 'tok-ebrahim-phone-new-00000000000000000005';
  H_OFF text := '{"cf-connecting-ip":"41.33.10.5","x-forwarded-for":"9.9.9.9, 41.33.10.5","user-agent":"Mozilla/5.0 (Linux; Android 14) Chrome/130 Mobile"}';
  H_HOME text := '{"cf-connecting-ip":"197.55.1.9","user-agent":"Mozilla/5.0 (iPhone)"}';
begin
  set local lock_timeout = '3s';
  select count(*) into q0 from net.http_request_queue;
  select id into v_admin from public.user_profiles where tenant_id = v_tenant and full_name = 'shekoz';
  select id into v_ebr   from public.user_profiles where tenant_id = v_tenant and full_name = 'ebrahim';
  select id into v_ash   from public.user_profiles where tenant_id = v_tenant and full_name = 'MohamedAshraf';
  select id into v_abd   from public.user_profiles where tenant_id = v_tenant and full_name = 'abdallah';
  select id into v_sab   from public.user_profiles where tenant_id = v_tenant and full_name = 'Dr Mohamed Saber';

/*EXEC*/

  -- 0) md5 = الملف · الصلاحيات · البيانات
  res := res || 'md5_bad=' || coalesce((select string_agg(f.n, ',') from /*MDVALUES*/
       where not exists (select 1 from pg_proc p where p.proname = f.n and md5(p.prosrc) = f.h)), 'none') || E'\n';
  res := res || 'acl ' || (select string_agg(p.proname || ':' || coalesce(p.proacl::text,'null'), ' | ' order by p.proname)
       from pg_proc p where p.proname like 'att\_%') || E'\n';
  res := res || 'tblacl ' || (select string_agg(c.relname || ':' || coalesce(c.relacl::text,'null'), ' | ' order by c.relname)
       from pg_class c where c.relnamespace = 'public'::regnamespace and c.relname like 'att\_%' and c.relkind = 'r') || E'\n';
  res := res || 'rls ' || (select string_agg(c.relname || '=' || c.relrowsecurity::text, ' ' order by c.relname)
       from pg_class c where c.relnamespace = 'public'::regnamespace and c.relname like 'att\_%' and c.relkind = 'r') || E'\n';
  res := res || 'seed ' || (select jsonb_build_object('enabled', enabled, 'started_on', started_on, 'tracked', tracked, 'off', default_off)::text from public.att_settings where tenant_id = v_tenant) || E'\n';
  res := res || 'ids ' || jsonb_build_object('ebr', v_ebr, 'ash', v_ash, 'abd', v_abd, 'sab', v_sab)::text || E'\n';

  -- 1) att_ip
  perform set_config('request.headers', H_OFF, true); select * into ipr from app.att_ip(); res := res || 'ip1=' || coalesce(ipr.ip_key,'-') || '/' || coalesce(ipr.src,'-');
  perform set_config('request.headers', '{"x-forwarded-for":"156.200.3.4, 10.0.0.1"}', true); select * into ipr from app.att_ip(); res := res || ' ip2=' || coalesce(ipr.ip_key,'-') || '/' || coalesce(ipr.src,'-');
  perform set_config('request.headers', '{"cf-connecting-ip":"2a01:4f8:c0c:1234:aaaa:bbbb:cccc:dddd"}', true); select * into ipr from app.att_ip(); res := res || ' ip3=' || coalesce(ipr.ip_key,'-');
  perform set_config('request.headers', '{"cf-connecting-ip":"2a01:4f8:c0c:1234:1::9"}', true); select * into ipr from app.att_ip(); res := res || ' ip3b=' || coalesce(ipr.ip_key,'-');
  perform set_config('request.headers', '{"cf-connecting-ip":"not-an-ip","x-real-ip":"8.8.4.4"}', true); select * into ipr from app.att_ip(); res := res || ' ip4=' || coalesce(ipr.ip_key,'-') || '/' || coalesce(ipr.src,'-');
  perform set_config('request.headers', '{"x-forwarded-for":"garbage"}', true); select * into ipr from app.att_ip(); res := res || ' ip5=' || coalesce(ipr.ip_key,'-');
  perform set_config('request.headers', '', true); select * into ipr from app.att_ip(); res := res || ' ip6=' || coalesce(ipr.ip_key,'-');
  perform set_config('request.headers', 'not json', true); select * into ipr from app.att_ip(); res := res || ' ip7=' || coalesce(ipr.ip_key,'-') || E'\n';

  -- 2) موظف والشاشة مقفولة
  perform set_config('request.headers', H_OFF, true);
  perform set_config('request.jwt.claim.sub', v_abd::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_abd, 'role', 'authenticated')::text, true);
  set local role authenticated;
  r := public.att_board(T_ABD);
  res := res || 'emp_locked board=' || r::text;
  res := res || ' checkin=' || public.att_checkin(T_ABD)::text || ' req=' || public.att_device_request('phone', T_ABD, 'x')::text
      || ' manage=' || public.att_manage()::text || ' cfg=' || public.att_config_set('enabled', null, true)::text
      || ' decide=' || public.att_device_decide(gen_random_uuid(), 'approve')::text || ' dayset=' || public.att_day_set(v_abd, current_date, 'manual', '10:00')::text
      || ' beacon=' || public.att_beacon(T_OFF)::text;
  denied := false; begin perform 1 from public.att_days limit 1; exception when insufficient_privilege then denied := true; end;
  res := res || ' tbl_denied=' || denied::text;
  denied := false; begin perform app.att_month(v_tenant, v_abd, current_date, current_date, now()); exception when insufficient_privilege then denied := true; end;
  res := res || ' app_denied=' || denied::text || E'\n';
  reset role;

  -- 2b) anon
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('request.jwt.claim.sub', '', true);
  set local role anon;
  denied := false; begin r := public.att_board(null); exception when insufficient_privilege then denied := true; end;
  reset role;
  res := res || 'anon_denied=' || denied::text || E'\n';

  -- 3) الأدمن والشاشة مقفولة: جهاز شركة + إشارة + موبايله + حضوره
  perform set_config('request.jwt.claim.sub', v_admin::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  set local role authenticated;
  t0 := clock_timestamp(); r := public.att_board(T_OFF); ms := extract(epoch from clock_timestamp() - t0) * 1000;
  res := res || 'admin_board0(' || round(ms) || 'ms) ' || r::text || E'\n';
  res := res || 'beacon_unapproved=' || public.att_beacon(T_OFF)::text;
  res := res || ' short_token=' || public.att_device_request('office', 'short', 'x')::text;
  res := res || ' bad_kind=' || public.att_device_request('tv', T_OFF, 'x')::text;
  res := res || ' office_req=' || public.att_device_request('office', T_OFF, 'كمبيوتر الشات')::text;
  res := res || ' office_again=' || public.att_device_request('office', T_OFF, 'كمبيوتر الشات')::text;
  res := res || ' token_reuse=' || public.att_device_request('phone', T_OFF, 'x')::text;
  res := res || ' beacon=' || public.att_beacon(T_OFF)::text;
  res := res || ' admin_phone=' || public.att_device_request('phone', T_AP, 'موبايلي')::text;
  res := res || ' admin_checkin=' || public.att_checkin(T_AP)::text;
  res := res || ' admin_checkin2=' || public.att_checkin(T_AP)::text || E'\n';
  r := public.att_board(T_AP);
  res := res || 'admin_board1 ' || (r - 'now')::text || E'\n';
  res := res || 'enable=' || public.att_config_set('enabled', null, true)::text || ' bad_key=' || public.att_config_set('zzz', null, true)::text
      || ' track_bad=' || public.att_config_set('tracked', gen_random_uuid(), true)::text || E'\n';
  reset role;
  res := res || 'after_enable ' || (select jsonb_build_object('enabled', enabled, 'started_on', started_on, 'by', updated_by_name)::text from public.att_settings where tenant_id = v_tenant)
      || ' net=' || (select jsonb_agg(jsonb_build_object('ip', ip_key, 'hits', hits))::text from public.att_net where tenant_id = v_tenant) || E'\n';

  -- 4) عبدالله: موبايل مش معتمد ← طلب ← اعتماد ← نت تاني ← حضور
  perform set_config('request.jwt.claim.sub', v_abd::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_abd, 'role', 'authenticated')::text, true);
  set local role authenticated;
  r := public.att_board(T_ABD);
  res := res || 'abd_board0 ' || (r - 'now' - 'month')::text || ' month.today=' || coalesce(r->'month'->>'today','-') || ' since=' || coalesce(r->'month'->>'since','-') || E'\n';
  res := res || 'abd_checkin_nodev=' || public.att_checkin(T_ABD)::text || ' req=' || public.att_device_request('phone', T_ABD, 'Android')::text
      || ' req_again=' || public.att_device_request('phone', T_ABD, 'Android')::text;
  res := res || ' board.phone=' || (public.att_board(T_ABD)->>'phone');
  res := res || ' checkin_pending_dev=' || public.att_checkin(T_ABD)::text || ' office_req_emp=' || public.att_device_request('office', 'tok-emp-office-req-000000000000000000000009', 'لابتوب')::text || E'\n';
  reset role;
  select id into v_dev from public.att_devices where tenant_id = v_tenant and user_id = v_abd and kind = 'phone' and status = 'pending';
  perform set_config('request.jwt.claim.sub', v_sab::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_sab, 'role', 'authenticated')::text, true);
  set local role authenticated;
  r := public.att_board(null);
  res := res || 'saber_board pend=' || coalesce(r->'pend','null')::text || ' is_admin=' || (r->>'is_admin') || ' tracked=' || (r->>'tracked');
  res := res || ' approve=' || public.att_device_decide(v_dev, 'approve')::text || ' approve_again=' || public.att_device_decide(v_dev, 'approve')::text
      || ' bad_action=' || public.att_device_decide(v_dev, 'zzz')::text || ' not_found=' || public.att_device_decide(gen_random_uuid(), 'approve')::text || E'\n';
  reset role;
  perform set_config('request.jwt.claim.sub', v_abd::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_abd, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform set_config('request.headers', H_HOME, true);
  res := res || 'abd_home board.net=' || (public.att_board(T_ABD)->>'net') || ' checkin=' || public.att_checkin(T_ABD)::text;
  perform set_config('request.headers', H_OFF, true);
  res := res || ' | office board.net=' || (public.att_board(T_ABD)->>'net') || ' checkin=' || public.att_checkin(T_ABD)::text || ' again=' || public.att_checkin(T_ABD)::text
      || ' other_token=' || public.att_checkin(T_EBR)::text || E'\n';
  t0 := clock_timestamp(); r := public.att_board(T_ABD); ms := extract(epoch from clock_timestamp() - t0) * 1000;
  res := res || 'abd_board1(' || round(ms) || 'ms) day=' || (r->'day')::text || ' month=' || ((r->'month') - 'days')::text || E'\n';
  reset role;

  -- 5) إبراهيم: مفيش جهاز شركة فاتح ← الوقت بيتحفظ ← إشارة من IP تاني ← إشارة من نفس الـIP
  update public.att_net set last_seen = now() - interval '40 minutes' where tenant_id = v_tenant;
  perform set_config('request.jwt.claim.sub', v_ebr::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_ebr, 'role', 'authenticated')::text, true);
  set local role authenticated;
  res := res || 'ebr req=' || public.att_device_request('phone', T_EBR, 'iPhone')::text;
  reset role;
  update public.att_devices set status = 'approved' where tenant_id = v_tenant and user_id = v_ebr and kind = 'phone';
  set local role authenticated;
  perform set_config('request.headers', H_HOME, true);
  r := public.att_board(T_EBR);
  res := res || ' board.net=' || (r->>'net') || ' checkin=' || public.att_checkin(T_EBR)::text;
  r := public.att_board(T_EBR);
  res := res || ' day=' || (r->'day')::text || ' month.today=' || (r->'month'->>'today') || E'\n';
  reset role;
  select checkin_at into v_at0 from public.att_days where tenant_id = v_tenant and user_id = v_ebr;
  -- إشارة جهاز الشركة من IP المكتب (≠ IP اللي إبراهيم سجّل منه) = يفضل مستني
  perform set_config('request.jwt.claim.sub', v_admin::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform set_config('request.headers', H_OFF, true);
  res := res || 'beacon_off=' || public.att_beacon(T_OFF)::text;
  reset role;
  res := res || ' ebr_status=' || (select status from public.att_days where tenant_id = v_tenant and user_id = v_ebr);
  set local role authenticated;
  r := public.att_manage();
  res := res || ' manage.pending=' || (r->'pending')::text;
  -- إشارة من نفس الـIP = بيتأكد بوقته الأصلي
  perform set_config('request.headers', H_HOME, true);
  res := res || ' beacon_same=' || public.att_beacon(T_OFF)::text;
  reset role;
  res := res || ' ebr_status=' || (select status || ' same_time=' || (checkin_at = v_at0)::text || ' by=' || decided_by_name from public.att_days where tenant_id = v_tenant and user_id = v_ebr) || E'\n';

  -- 5b) إبراهيم بيغيّر موبايله: طلب جديد ← الأدمن يعتمد ← القديم بيتلغى
  perform set_config('request.jwt.claim.sub', v_ebr::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_ebr, 'role', 'authenticated')::text, true);
  set local role authenticated;
  res := res || 'ebr_newphone req=' || public.att_device_request('phone', T_EB2, 'Samsung')::text;
  res := res || ' board.phone=' || (public.att_board(T_EB2)->>'phone') || ' old.phone=' || (public.att_board(T_EBR)->>'phone');
  reset role;
  select id into v_dev from public.att_devices where tenant_id = v_tenant and user_id = v_ebr and kind = 'phone' and status = 'pending';
  perform set_config('request.jwt.claim.sub', v_admin::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  set local role authenticated;
  res := res || ' approve=' || public.att_device_decide(v_dev, 'approve')::text;
  reset role;
  res := res || ' phones=' || (select string_agg(status, ',' order by requested_at) from public.att_devices where tenant_id = v_tenant and user_id = v_ebr and kind = 'phone') || E'\n';

  -- 6) محمد أشرف: حضور يدوي متأخر + إذن + حد الإذن + إجازة + رفض
  set local role authenticated;
  res := res || 'ash manual_bad_time=' || public.att_day_set(v_ash, (now() at time zone 'Africa/Cairo')::date, 'manual', '25:00')::text
      || ' future=' || public.att_day_set(v_ash, (now() at time zone 'Africa/Cairo')::date + 1, 'manual', '10:00')::text
      || ' bad_user=' || public.att_day_set(gen_random_uuid(), (now() at time zone 'Africa/Cairo')::date, 'manual', '10:00')::text
      || ' manual=' || public.att_day_set(v_ash, (now() at time zone 'Africa/Cairo')::date, 'manual', '00:30', 'موبايله فاصل')::text;
  reset role;
  -- نخلّي الوقت اليدوي متأخر (11:25) من غير ما نعتمد على ساعة التشغيل
  update public.att_days set checkin_at = (((now() at time zone 'Africa/Cairo')::date::text || ' 11:25')::timestamp at time zone 'Africa/Cairo') where tenant_id = v_tenant and user_id = v_ash;
  res := res || ' today_late=' || (app.att_month(v_tenant, v_ash, date_trunc('month', now() at time zone 'Africa/Cairo')::date, (now() at time zone 'Africa/Cairo')::date, now())->>'today');
  set local role authenticated;
  res := res || ' excuse=' || public.att_day_set(v_ash, (now() at time zone 'Africa/Cairo')::date, 'excuse', null, 'بلّغ قبلها')::text
      || ' excuse_again=' || public.att_day_set(v_ash, (now() at time zone 'Africa/Cairo')::date, 'excuse')::text;
  reset role;
  res := res || ' today_excused=' || (app.att_month(v_tenant, v_ash, date_trunc('month', now() at time zone 'Africa/Cairo')::date, (now() at time zone 'Africa/Cairo')::date, now())->>'today');
  set local role authenticated;
  res := res || ' excuse2=' || public.att_day_set(v_ash, (now() at time zone 'Africa/Cairo')::date + 1, 'excuse')::text
      || ' excuse3=' || public.att_day_set(v_ash, (now() at time zone 'Africa/Cairo')::date + 2, 'excuse')::text
      || ' unexcuse=' || public.att_day_set(v_ash, (now() at time zone 'Africa/Cairo')::date + 1, 'unexcuse')::text
      || ' excuse3b=' || public.att_day_set(v_ash, (now() at time zone 'Africa/Cairo')::date + 2, 'excuse')::text
      || ' leave=' || public.att_day_set(v_ash, (now() at time zone 'Africa/Cairo')::date + 3, 'leave')::text
      || ' reject=' || public.att_day_set(v_ash, (now() at time zone 'Africa/Cairo')::date, 'reject')::text
      || ' reject_again=' || public.att_day_set(v_ash, (now() at time zone 'Africa/Cairo')::date, 'reject')::text
      || ' bad_action=' || public.att_day_set(v_ash, (now() at time zone 'Africa/Cairo')::date, 'zzz')::text || E'\n';
  t0 := clock_timestamp(); r := public.att_manage(); ms := extract(epoch from clock_timestamp() - t0) * 1000;
  res := res || 'manage(' || round(ms) || 'ms) keys=' || (select string_agg(k, ',' order by k) from jsonb_object_keys(r) k)
      || ' net=' || (r->'net')::text || ' users=' || (r->'users')::text
      || ' rows=' || (select jsonb_agg(jsonb_build_object('n', x->>'name', 'phone', x->>'phone', 'day', x->'day', 'ex', x->'excuse', 'today', x->'month'->>'today', 'used', x->'month'->'excuses_used')) from jsonb_array_elements(r->'rows') x)::text
      || ' devices=' || (select jsonb_agg(jsonb_build_object('n', x->>'name', 'k', x->>'kind', 's', x->>'status', 'l', x->>'label', 'ua', left(x->>'ua', 24), 'on', x->'on_net')) from jsonb_array_elements(r->'devices') x)::text || E'\n';
  r := public.att_manage(1);
  res := res || 'manage_prev month=' || (r->>'month') || ' rows0.blocks=' || (r->'rows'->0->'month'->'blocks')::text || E'\n';
  -- too_early
  reset role;
  update public.att_settings set open_from = '23:59:59' where tenant_id = v_tenant;
  update public.att_days set tenant_id = gen_random_uuid() where tenant_id = v_tenant and user_id = v_abd;   -- بيتشال من المتجر (من غير جملة مسح)
  perform set_config('request.jwt.claim.sub', v_abd::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_abd, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform set_config('request.headers', H_OFF, true);
  res := res || 'too_early=' || public.att_checkin(T_ABD)::text;
  reset role;
  update public.att_settings set open_from = '00:00' where tenant_id = v_tenant;
  -- rejected ← يسجّل تاني
  insert into public.att_days (tenant_id, user_id, day, checkin_at, status, source) values (v_tenant, v_abd, (now() at time zone 'Africa/Cairo')::date, now() - interval '1 hour', 'rejected', 'phone');
  set local role authenticated;
  res := res || ' after_reject=' || public.att_checkin(T_ABD)::text;
  -- untrack
  reset role;
  perform set_config('request.jwt.claim.sub', v_admin::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  set local role authenticated;
  res := res || ' untrack=' || public.att_config_set('tracked', v_abd, false)::text || ' track_saber=' || public.att_config_set('tracked', v_sab, true)::text
      || ' disable=' || public.att_config_set('enabled', null, false)::text;
  reset role;
  res := res || ' settings=' || (select jsonb_build_object('enabled', enabled, 'started_on', started_on, 'tracked_n', (select count(*) from jsonb_object_keys(tracked)), 'has_abd', tracked ? v_abd::text, 'has_sab', tracked ? v_sab::text)::text from public.att_settings where tenant_id = v_tenant) || E'\n';

  -- 7) حسبة الشهر على بيانات مرسومة (ديسمبر 2026: 1 = الثلاثاء · الجمعة 4/11/18/25)
  update public.att_days set tenant_id = gen_random_uuid() where tenant_id = v_tenant;
  update public.att_marks set tenant_id = gen_random_uuid() where tenant_id = v_tenant;
  update public.att_settings set started_on = '2026-12-01', tracked = jsonb_build_object(v_ebr::text, '2026-11-01', v_ash::text, '2026-12-10') where tenant_id = v_tenant;
  insert into public.att_days (tenant_id, user_id, day, checkin_at, status, source)
  select v_tenant, v_ebr, d::date, ((d::date::text || ' ' || t)::timestamp at time zone 'Africa/Cairo'), st, 'phone'
    from (values ('2026-12-01','10:55:00','ok'), ('2026-12-02','11:10:59','ok'), ('2026-12-03','11:11:00','ok'), ('2026-12-05','09:00:00','manual'),
                 ('2026-12-06','11:00:00','ok'), ('2026-12-07','10:40:00','pending'),
                 ('2026-12-08','11:00:00','ok'), ('2026-12-09','12:30:00','ok'), ('2026-12-10','10:59:00','ok'), ('2026-12-12','10:59:00','ok'),
                 ('2026-12-13','10:59:00','ok'), ('2026-12-14','10:59:00','rejected'),
                 ('2026-12-15','10:59:00','ok')) as v(d, t, st);
  insert into public.att_marks (tenant_id, user_id, day, kind) values (v_tenant, v_ebr, '2026-12-09', 'excuse'), (v_tenant, v_ebr, '2026-12-14', 'leave');
  r := app.att_month(v_tenant, v_ebr, '2026-12-01', '2026-12-16', '2026-12-16 08:00+00');   -- 10:00 القاهرة
  res := res || 'month_A(16 ديسمبر 10:00) ' || (r - 'days')::text || E'\n  days=' || (select string_agg((x->>'d') || ':' || (x->>'st'), ' ' order by (x->>'d')::int) from jsonb_array_elements(r->'days') x) || E'\n';
  r := app.att_month(v_tenant, v_ebr, '2026-12-01', '2026-12-16', '2026-12-16 10:00+00');   -- 12:00 القاهرة
  res := res || 'month_B(16 ديسمبر 12:00) today=' || (r->>'today') || ' b3=' || (r->'blocks'->2->>'st') || E'\n';
  r := app.att_month(v_tenant, v_ebr, '2026-12-01', '2026-12-17', '2026-12-17 08:00+00');
  res := res || 'month_C(17 ديسمبر) b3=' || (r->'blocks'->2)::text || ' absences=' || (r->>'absences') || E'\n';
  r := app.att_month(v_tenant, v_ebr, '2026-12-01', '2027-01-05', '2027-01-05 08:00+00');
  res := res || 'month_D(بعد الشهر) blocks=' || (select string_agg((x->>'n') || ':' || (x->>'st'), ' ' order by (x->>'n')::int) from jsonb_array_elements(r->'blocks') x) || ' earned=' || (r->>'earned') || ' lates=' || (r->>'lates') || ' abs=' || (r->>'absences') || E'\n';
  r := app.att_month(v_tenant, v_ash, '2026-12-01', '2026-12-16', '2026-12-16 08:00+00');
  res := res || 'month_ash(since 10) since=' || (r->>'since') || ' days=' || (select string_agg((x->>'d') || ':' || (x->>'st'), ' ' order by (x->>'d')::int) from jsonb_array_elements(r->'days') x)
      || ' blocks=' || (select string_agg((x->>'n') || ':' || (x->>'st'), ' ' order by (x->>'n')::int) from jsonb_array_elements(r->'blocks') x) || E'\n';
  update public.att_settings set started_on = null where tenant_id = v_tenant;
  r := app.att_month(v_tenant, v_ebr, '2026-12-01', '2026-12-16', '2026-12-16 08:00+00');
  res := res || 'month_notstarted since=' || coalesce(r->>'since','null') || ' blocks=' || (select string_agg((x->>'n') || ':' || (x->>'st'), ' ' order by (x->>'n')::int) from jsonb_array_elements(r->'blocks') x) || ' earned=' || (r->>'earned') || E'\n';
  update public.att_settings set started_on = '2026-12-01', off_dows = jsonb_build_object(v_ebr::text, '[6,7]'::jsonb) where tenant_id = v_tenant;
  r := app.att_month(v_tenant, v_ebr, '2026-12-01', '2026-12-08', '2026-12-08 08:00+00');
  res := res || 'month_off_sat_sun days1-8=' || (select string_agg((x->>'d') || ':' || (x->>'st'), ' ' order by (x->>'d')::int) from jsonb_array_elements(r->'days') x where (x->>'d')::int <= 8) || E'\n';

  select count(*) into q1 from net.http_request_queue;
  res := res || 'netq ' || q0 || '->' || q1;
  raise exception E'النتيجة:\n%', res;
end
