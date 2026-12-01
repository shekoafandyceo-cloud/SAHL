-- v92 (1 ديسمبر 2026 — طلب المالك): «مش عاوز كل يومين افضل اعمل جرد يدوي … المنتجات اللي فيها توزيعات بتبقى قارية بالسالب»
--
-- القياس (من الحي): السالب أغلبه بضاعة داخلة من المورد مابتتسجّلش (تعديل 28 نوفمبر زوّد 447 قطعة / 271 ألف ج في مرة) ·
-- وبعده الأوردر المتعدّل بيتخصم من «غير موزع» (46 سطر من 49 في 30 يوم) · وربط اسم منتج بعد تعديل الرقم بالإيد = خصم مرتين.
--
-- 1) stock_receipts + stock_receive / stock_receive_undo — «📥 استلام بضاعة» لأي موظف نشط (الاسم بيتسجّل) · المنتج اللي ليه
--    خصائص لازم خاصيته (variant_required) · client_id = نفس الطلب مرتين نتيجة واحدة · التراجع: صاحبه 15 دقيقة أو الأدمن.
--    الحركة source = NULL (قيد stock_movements_source_check مايتغيّرش) والاستلام بيتعرف من stock_receipts.
-- 2) update_stock_on_movement — التراجع عن استلام يقدر ينزّل الرصيد بالسالب (sahl.stock_neg_ok — جوّه الدالة بس).
-- 3) السكانر بيثق في خاصية الأوردر على أول سطر حتى لو الأوردر اتعدّل (wh_make_lines · wh_order_products2 · wh_items_unmapped):
--    البوليصة بتطبع نفس الخاصية جنب المنتج = اللي في البوليصة هو اللي بيتخصم. save_order_products بيشيل الخاصية لما المنتج يتبدّل (v91).
-- 4) wh_repost — سطر معلّق اتربط بعد «تعديل» يدوي لرقم المنتج = superseded (التعديل رقم مطلق شاف غياب الطرد خلاص).
-- 5) order_variant_gaps — سطور الأوردر اللي هتقع على «غير موزع» بمنطق السكانر نفسه (حارس الشحن في الواجهة). قراية بس.
--
-- مفيش DROP ولا FK · التعديل على الدوال الحية بـreplace محروس بالـmd5 (قبل وبعد) · إعادة التشغيل آمنة.

create table if not exists public.stock_receipts (
  id bigint generated always as identity primary key,
  tenant_id uuid not null,
  client_id uuid not null,
  created_by uuid,
  created_by_name text,
  created_at timestamptz not null default now(),
  note text,
  lines jsonb not null default '[]'::jsonb,
  total_qty integer not null default 0,
  reversed_at timestamptz,
  reversed_by_name text,
  reverse_reason text,
  constraint stock_receipts_client_uniq unique (tenant_id, client_id)
);
create index if not exists stock_receipts_tenant_created_idx on public.stock_receipts (tenant_id, created_at desc);
alter table public.stock_receipts enable row level security;
do $pol$
begin
  if not exists (select 1 from pg_policy where polrelid = 'public.stock_receipts'::regclass and polname = 'stock_receipts_select_same_tenant') then
    execute 'create policy stock_receipts_select_same_tenant on public.stock_receipts for select using (tenant_id = (select app.current_tenant_id()))';
  end if;
end $pol$;
revoke all on public.stock_receipts from anon, authenticated;
grant select on public.stock_receipts to authenticated;

create or replace function pg_temp.sahl_patch(p_sch text, p_name text, p_old_md5 text, p_new_md5 text, p_find text, p_repl text, p_times int)
 returns text language plpgsql
as $patch$
declare v_oid oid; v_def text; v_md5 text; v_n int;
begin
  select p.oid, md5(p.prosrc) into v_oid, v_md5 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = p_sch and p.proname = p_name;
  if v_oid is null then raise exception 'sahl_patch: %.% not found', p_sch, p_name; end if;
  if v_md5 = p_new_md5 then return 'already ' || v_md5; end if;
  if v_md5 <> p_old_md5 then raise exception 'sahl_patch: %.% changed (md5 %)', p_sch, p_name, v_md5; end if;
  v_def := pg_get_functiondef(v_oid);
  v_n := (length(v_def) - length(replace(v_def, p_find, ''))) / length(p_find);
  if v_n <> p_times then raise exception 'sahl_patch: anchor found % times in %.% (expected %)', v_n, p_sch, p_name, p_times; end if;
  execute replace(v_def, p_find, p_repl);
  select md5(p.prosrc) into v_md5 from pg_proc p where p.oid = v_oid;
  if p_new_md5 is not null and v_md5 <> p_new_md5 then raise exception 'sahl_patch: %.% new md5 % (expected %)', p_sch, p_name, v_md5, p_new_md5; end if;
  return v_md5;
end $patch$;

do $apply$
declare v text := '';
begin
  -- (2) التراجع عن استلام يقدر ينزّل بالسالب
  v := v || ' mv=' || pg_temp.sahl_patch('public', 'update_stock_on_movement', 'fe36cb4b4c5cbc5c33a757c22e96eeea', '7a7a5ed3b7612d37958f265a18efd3b7',
    '  if v_new_qty < 0 and NEW.scan_id is null and v_new_qty < v_current_qty then',
    E'  if v_new_qty < 0 and NEW.scan_id is null and v_new_qty < v_current_qty\n     and coalesce(current_setting(''sahl.stock_neg_ok'', true), '''') <> ''1'' then', 1);
  -- (3) الخاصية على أول سطر حتى لو الأوردر اتعدّل
  v := v || ' ml=' || pg_temp.sahl_patch('app', 'wh_make_lines', '05ff1678622534525b4f6411f8c7ca11', '878faa497f704fb19985226da8106ad1',
    'if l.line_no = 1 and o.line_prices is null and not coalesce(o.has_upsell, false) then',
    'if l.line_no = 1 then', 1);
  v := v || ' op=' || pg_temp.sahl_patch('app', 'wh_order_products2', '4d47cc57ad5fc374cdd08be75b820fe9', 'f8dff032bb71e6c1bf5ff6ed02ad887e',
    'case when l.line_no = 1 and x.line_prices is null and not coalesce(x.has_upsell, false)',
    'case when l.line_no = 1', 2);
  v := v || ' um=' || pg_temp.sahl_patch('public', 'wh_items_unmapped', '022a20f512d1cb630334b54ed37dd5cb', '88a5c53d8c81cc2b36e21133b0c19187',
    'case when l.line_no = 1 and x.line_prices is null and not coalesce(x.has_upsell, false)',
    'case when l.line_no = 1', 2);
  -- (4) الربط بعد تعديل يدوي لرقم المنتج = مفيش خصم/إضافة تاني
  v := v || ' rp=' || pg_temp.sahl_patch('app', 'wh_repost', 'b42c41d69fc162e89cf99a9ae2d8d5d3', 'ca3df180423d9575ed63240b1c129586',
    E'    if v_m is not null and (case when l.dir = ''out'' then app.wh_last_count2(p_tenant, r.product_id, v_m, l.order_id)',
    E'    -- (v92) الرقم اتعدّل بالإيد بعد السكان: التعديل رقم مطلق لللي على الرف — الطرد ده كان خرج (أو المرتجع كان رجع) وقتها\n'
    || E'    if exists (select 1 from stock_movements a where a.tenant_id = p_tenant and a.product_id = r.product_id\n'
    || E'                  and a.scan_id is null and a.source = ''adjust'' and a.created_at > l.created_at) then\n'
    || E'      update wh_scan_lines set state = ''superseded'', product_id = r.product_id, matched_by = r.matched_by,\n'
    || E'             note = ''الرقم اتعدّل بالإيد بعد السكان'', resolved_at = now(), resolved_by_name = p_by where id = l.id;\n'
    || E'      v_sup := v_sup + 1; continue;\n'
    || E'    end if;\n'
    || E'    if v_m is not null and (case when l.dir = ''out'' then app.wh_last_count2(p_tenant, r.product_id, v_m, l.order_id)', 1);
  raise notice 'v92 patches:%', v;
end $apply$;

create or replace function public.stock_receive(p_lines jsonb, p_note text default null, p_client_id uuid default null)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'app', 'pg_temp'
 set lock_timeout to '3s'
as $function$
declare
  me record; it jsonb; p record; h record;
  v_pid uuid; v_q int; v_pids uuid[] := '{}';
  v_id bigint; v_note text; v_lines jsonb := '[]'::jsonb; v_total int := 0; v_mid uuid; v_after int; v_err text;
begin
  select * into me from app.wh_me();
  if me.uid is null then
    return jsonb_build_object('ok', false, 'code', case when auth.uid() is null then 'not_authenticated' else 'not_allowed' end);
  end if;
  if p_client_id is null or p_lines is null or jsonb_typeof(p_lines) <> 'array'
     or jsonb_array_length(p_lines) < 1 or jsonb_array_length(p_lines) > 40 then
    return jsonb_build_object('ok', false, 'code', 'bad_args');
  end if;
  -- نفس الطلب اتبعت قبل كده (ضغطتين · الرد ضاع) = نفس النتيجة من غير إضافة تانية
  select x.* into h from stock_receipts x where x.tenant_id = me.tenant_id and x.client_id = p_client_id;
  if h.id is not null then
    return jsonb_build_object('ok', true, 'code', 'ok', 'replay', true, 'receipt_id', h.id, 'lines', h.lines,
                              'total_qty', h.total_qty, 'by', h.created_by_name);
  end if;
  v_note := left(nullif(btrim(coalesce(p_note, '')), ''), 200);
  for it in select e.value from jsonb_array_elements(p_lines) e loop
    v_pid := case when coalesce(it ->> 'product_id', '') ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                  then (it ->> 'product_id')::uuid end;
    v_q := case when coalesce(it ->> 'qty', '') ~ '^[0-9]{1,5}$' then (it ->> 'qty')::int end;
    if v_pid is null or v_q is null or v_q < 1 or v_q > 20000 or v_pid = any(v_pids) then
      return jsonb_build_object('ok', false, 'code', 'bad_args');
    end if;
    select sp.id, sp.name, exists (select 1 from stock_products c where c.parent_id = sp.id and coalesce(c.active, true)) as fam
      into p from stock_products sp
     where sp.id = v_pid and sp.tenant_id = me.tenant_id and coalesce(sp.active, true);
    if p.id is null then return jsonb_build_object('ok', false, 'code', 'bad_product'); end if;
    -- المنتج اللي ليه خصائص: الوارد لازم ينزل على الخاصية — مش على «غير موزع»
    if p.fam then return jsonb_build_object('ok', false, 'code', 'variant_required', 'product_id', p.id, 'name', p.name); end if;
    v_pids := v_pids || v_pid;
  end loop;
  begin
    insert into stock_receipts (tenant_id, client_id, created_by, created_by_name, note)
    values (me.tenant_id, p_client_id, me.uid, me.name, v_note)
    on conflict (tenant_id, client_id) do nothing
    returning id into v_id;
    if v_id is null then
      select x.* into h from stock_receipts x where x.tenant_id = me.tenant_id and x.client_id = p_client_id;
      return jsonb_build_object('ok', true, 'code', 'ok', 'replay', true, 'receipt_id', h.id, 'lines', h.lines,
                                'total_qty', h.total_qty, 'by', h.created_by_name);
    end if;
    for it in select e.value from jsonb_array_elements(p_lines) e loop
      v_pid := (it ->> 'product_id')::uuid; v_q := (it ->> 'qty')::int;
      select sp.name into p from stock_products sp where sp.id = v_pid;
      insert into stock_movements (tenant_id, product_id, product_name, movement_type, qty_in, qty_out, movement_date, notes, created_by_name)
      values (me.tenant_id, v_pid, p.name, 'in', v_q, 0, (now() at time zone 'Africa/Cairo')::date,
              left('📥 استلام بضاعة #' || v_id || coalesce(' · ' || v_note, '') || ' · ' || me.name, 300), me.name)
      returning id into v_mid;
      select coalesce(sp.current_qty, 0) into v_after from stock_products sp where sp.id = v_pid;
      v_lines := v_lines || jsonb_build_object('product_id', v_pid, 'name', p.name, 'qty', v_q, 'movement_id', v_mid, 'qty_after', v_after);
      v_total := v_total + v_q;
    end loop;
    update stock_receipts set lines = v_lines, total_qty = v_total where id = v_id;
  exception
    when lock_not_available or deadlock_detected or serialization_failure then
      return jsonb_build_object('ok', false, 'code', 'busy');
    when others then
      get stacked diagnostics v_err = returned_sqlstate;
      return jsonb_build_object('ok', false, 'code', 'error', 'sqlstate', v_err);
  end;
  return jsonb_build_object('ok', true, 'code', 'ok', 'receipt_id', v_id, 'lines', v_lines, 'total_qty', v_total, 'by', me.name);
end $function$;

create or replace function public.stock_receive_undo(p_receipt_id bigint, p_reason text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'app', 'pg_temp'
 set lock_timeout to '3s'
as $function$
declare
  me record; h record; it jsonb; v_pid uuid; v_q int; v_name text; v_skip int := 0; v_err text;
  v_reason text := left(btrim(coalesce(p_reason, '')), 200);
begin
  select * into me from app.wh_me();
  if me.uid is null then
    return jsonb_build_object('ok', false, 'code', case when auth.uid() is null then 'not_authenticated' else 'not_allowed' end);
  end if;
  if char_length(v_reason) < 2 then return jsonb_build_object('ok', false, 'code', 'reason_required'); end if;
  begin
    select x.* into h from stock_receipts x where x.id = p_receipt_id and x.tenant_id = me.tenant_id for update;
    if h.id is null then return jsonb_build_object('ok', false, 'code', 'not_found'); end if;
    if h.reversed_at is not null then return jsonb_build_object('ok', false, 'code', 'already_reversed'); end if;
    if not me.is_admin then
      if h.created_by is distinct from me.uid then return jsonb_build_object('ok', false, 'code', 'not_allowed'); end if;
      if h.created_at < now() - interval '15 minutes' then return jsonb_build_object('ok', false, 'code', 'too_late'); end if;
    end if;
    -- الاستلام كان غلط: التراجع بيتسجّل حتى لو الرصيد هينزل بالسالب (اتباع منه خلاص) — الحقيقة أهم من رقم شكله حلو
    perform set_config('sahl.stock_neg_ok', '1', true);
    for it in select e.value from jsonb_array_elements(h.lines) e loop
      v_pid := (it ->> 'product_id')::uuid; v_q := (it ->> 'qty')::int;
      select sp.name into v_name from stock_products sp where sp.id = v_pid and sp.tenant_id = me.tenant_id;
      if not found then v_skip := v_skip + 1; continue; end if;
      insert into stock_movements (tenant_id, product_id, product_name, movement_type, qty_in, qty_out, movement_date, notes, created_by_name)
      values (me.tenant_id, v_pid, v_name, 'out', 0, v_q, (now() at time zone 'Africa/Cairo')::date,
              left('↩️ تراجع عن استلام #' || h.id || ' · ' || v_reason || ' · ' || me.name, 300), me.name);
    end loop;
    perform set_config('sahl.stock_neg_ok', '', true);
    update stock_receipts set reversed_at = now(), reversed_by_name = me.name, reverse_reason = v_reason where id = h.id;
  exception
    when lock_not_available or deadlock_detected or serialization_failure then
      return jsonb_build_object('ok', false, 'code', 'busy');
    when others then
      get stacked diagnostics v_err = returned_sqlstate;
      return jsonb_build_object('ok', false, 'code', 'error', 'sqlstate', v_err);
  end;
  return jsonb_build_object('ok', true, 'code', 'ok', 'receipt_id', h.id, 'skipped', v_skip);
end $function$;

create or replace function public.order_variant_gaps(p_order_id uuid)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public', 'app', 'pg_temp'
as $function$
declare me record; o record; v jsonb;
begin
  select * into me from app.wh_me();
  if me.uid is null then return jsonb_build_object('ok', false, 'code', 'not_allowed'); end if;
  select x.id, x.product_name into o from orders x where x.id = p_order_id and x.tenant_id = me.tenant_id;
  if o.id is null then return jsonb_build_object('ok', false, 'code', 'not_found'); end if;
  -- نفس حل السكانر بالحرف (wh_order_products2): السطر اللي هيقع على منتج ليه خصائص = «غير موزع»
  select coalesce(jsonb_agg(jsonb_build_object('line_no', l.line_no, 'text', l.line_text, 'product_id', sp.id, 'name', sp.name)
                            order by l.line_no), '[]'::jsonb)
    into v
    from app.wh_order_products2(o.id) r
    join app.wh_order_lines(o.product_name) l on l.line_no = r.line_no
    join stock_products sp on sp.id = r.product_id
   where r.state = 'posted'
     and exists (select 1 from stock_products c where c.parent_id = sp.id and coalesce(c.active, true));
  return jsonb_build_object('ok', true, 'gaps', v);
end $function$;

revoke all on function public.stock_receive(jsonb, text, uuid) from public, anon;
revoke all on function public.stock_receive_undo(bigint, text) from public, anon;
revoke all on function public.order_variant_gaps(uuid) from public, anon;
grant execute on function public.stock_receive(jsonb, text, uuid) to authenticated, service_role;
grant execute on function public.stock_receive_undo(bigint, text) to authenticated, service_role;
grant execute on function public.order_variant_gaps(uuid) to authenticated, service_role;

notify pgrst, 'reload schema';
