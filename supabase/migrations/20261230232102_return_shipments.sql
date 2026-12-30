-- v97 — شحنة الاستبدال (J&T) والاسترجاع (Bosta) من الطلب نفسه (30 ديسمبر 2026 — طلب المالك)
-- ✅ على الحي من 31 ديسمبر 1:21 صباحًا القاهرة بموافقة المالك («انشر») — md5 الـ21 دالة والـview = الملف ده. اتجرّبت على Postgres محلي (tools/returns-dryrun/test-ship.mjs).
--
-- صف واحد في return_shipments = **القطعة اللي راجعة من العميل لينا**:
--   • carrier = 'bosta' → استلام من العميل (type 25) — الـEdge Function `return-ship`.
--   • carrier = 'jt'    → بوليصة الرجوع (backBillCode) اللي J&T بتطلّعها مع شحنة الاستبدال (expressType = EX) — `jt-ship`.
--
-- 🔴 القواعد:
--   • الحالة بتمشي مع شركة الشحن لوحدها: اتطلب ← المندوب هيستلم · وصل لينا ← رجع وبيتفحص · اتلغى ← يرجع «اتوافق عليه».
--   • المخزون **مابيتحركش** غير بسكان عبدالله واختياره «سليم» (wh_unknown_in) — حالة شركة الشحن عمرها ما بتضيف قطعة.
--   • الشحنة بفلوس: شحنة واحدة حيّة لكل طلب (unique index)، والحجز بيتكتب **قبل** نداء شركة الشحن.
--   • حالة الشحنة بتتقدّم بس (مسح متأخر مايرجّعهاش)، والطلب اللي الموظف قفله مابيتفتحش لوحده.
-- إضافات: جدول + دوال + عمود في آخر v_return_requests. وتعديل جراحي في 3 دوال سكانر (الأنكور لازم يتلاقى مرة واحدة وإلا الـmigration تقع).

-- ## الجدول
create table if not exists public.return_shipments (
  id                uuid primary key default gen_random_uuid(),   -- وهو نفسه uniqueBusinessReference عند Bosta
  tenant_id         uuid not null,
  request_id        uuid references public.return_requests(id) on delete set null,
  order_id          uuid references public.orders(id) on delete set null,      -- الأوردر الأصلي (اللي القطعة منه)
  order_uid         text not null,
  exchange_order_id uuid references public.orders(id) on delete set null,      -- J&T: أوردر الاستبدال (W-…)
  carrier           text not null check (carrier in ('jt', 'bosta')),
  tracking_no       text,
  carrier_id        text,
  account           text not null default 'main' check (account in ('main', 'alt')),   -- Bosta: أنهي حساب (alt = حساب الاسترجاع الأرخص)
  state             text not null default 'creating'
                    check (state in ('creating', 'requested', 'picked', 'transit', 'arrived', 'cancelled', 'lost', 'failed')),
  state_code        text,
  state_text        text,
  state_at          timestamptz,
  picked_at         timestamptz,
  arrived_at        timestamptz,
  items             text,                    -- اللي المندوب هياخده
  size              text,
  city_id           text,
  district_id       text,
  fee_quote         numeric,
  fee_final         numeric,
  inspected         text check (inspected in ('ok', 'damaged')),   -- نتيجة السكان
  inspected_at      timestamptz,
  inspected_by      text,
  scan_id           bigint,
  error             text,
  created_by        uuid,
  created_by_name   text,
  checked_at        timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

-- ## شحنة حيّة واحدة لكل طلب
create unique index if not exists return_shipments_live_uq on public.return_shipments (request_id)
  where state in ('creating', 'requested', 'picked', 'transit', 'arrived');
create unique index if not exists return_shipments_trk_uq on public.return_shipments (tenant_id, tracking_no) where tracking_no is not null;
create index if not exists return_shipments_open_idx on public.return_shipments (checked_at) where state in ('requested', 'picked', 'transit');
create index if not exists return_shipments_ex_idx on public.return_shipments (exchange_order_id) where exchange_order_id is not null;

-- ##
alter table public.return_shipments enable row level security;
revoke all on public.return_shipments from public, anon, authenticated;
grant select on public.return_shipments to authenticated;
grant all on public.return_shipments to service_role;
create policy return_shipments_select_same_tenant on public.return_shipments for select to authenticated
  using (tenant_id = (select app.current_tenant_id()));

-- ## كود شركة الشحن ← حالتنا (NULL = معلومة بس، الحالة ماتتغيّرش: استثناء · محتاج رد)
create or replace function app.return_ship_state(p_carrier text, p_code text)
returns text language sql immutable set search_path to 'pg_catalog'
as $fn$
  select case when p_carrier = 'bosta' then case
      when p_code in ('10', '11', '20', '21', '22') then 'requested'
      when p_code = '23' then 'picked'
      when p_code in ('24', '30', '40', '41') then 'transit'
      when p_code = '46' then 'arrived'
      when p_code in ('48', '49') then 'cancelled'
      when p_code in ('100', '101') then 'lost' end
    when p_carrier = 'jt' then case
      when p_code = '10' then 'picked'
      when p_code in ('50', '92', '94') then 'transit'
      when p_code = '100' then 'arrived' end
  end
$fn$;

-- ##
create or replace function app.return_ship_rank(p_state text)
returns int language sql immutable set search_path to 'pg_catalog'
as $fn$ select case p_state when 'creating' then 0 when 'requested' then 1 when 'picked' then 2 when 'transit' then 3 when 'arrived' then 4 else 9 end $fn$;

-- ## نقل الطلب بإيد السيستم: من الحالات المسموحة بس، والموظف اللي سبق هو اللي بيكسب
create or replace function app.return_ship_move(p_req uuid, p_from text[], p_to text, p_note text, p_by text, p_at timestamptz default now())
returns boolean language plpgsql set search_path to 'public', 'app', 'pg_temp'
as $fn$
declare r public.return_requests; v_move boolean;
begin
  select * into r from public.return_requests x where x.id = p_req for update;
  if not found or not r.status = any (p_from) then return false; end if;
  v_move := p_to is distinct from r.status;
  if not v_move and p_note is not distinct from r.public_note then return false; end if;
  update public.return_requests x
     set status = p_to, status_at = case when v_move then now() else x.status_at end,
         public_note = coalesce(p_note, x.public_note),
         received_at = case when p_to = 'inspect' then coalesce(x.received_at, p_at, now()) else x.received_at end,
         updated_at = now()
   where x.id = r.id;
  insert into public.return_request_log (tenant_id, request_id, by_name, from_status, to_status, public_note)
  values (r.tenant_id, r.id, p_by, r.status, case when v_move then p_to end, p_note);
  return true;
end
$fn$;

-- ## حجز قبل نداء Bosta. 'creating' قديم (> دقيقة) = محاولة ردّها ضاع: نفس الـid بيترجع عشان Bosta ترفض التكرار
create or replace function public.return_ship_claim(p_tenant uuid, p_request uuid, p_user uuid, p_by text, p jsonb)
returns jsonb language plpgsql security definer set search_path to 'public', 'app', 'pg_temp'
as $fn$
declare r public.return_requests; s public.return_shipments;
begin
  select * into r from public.return_requests x where x.id = p_request and x.tenant_id = p_tenant for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if r.kind <> 'return' then return jsonb_build_object('ok', false, 'error', 'not_return'); end if;
  if r.status not in ('approved', 'pickup') then return jsonb_build_object('ok', false, 'error', 'bad_status', 'status', r.status); end if;
  if r.order_id is null then return jsonb_build_object('ok', false, 'error', 'no_order'); end if;
  select * into s from public.return_shipments x where x.request_id = r.id and x.state in ('creating', 'requested', 'picked', 'transit', 'arrived') for update;
  if found then
    if s.state <> 'creating' then return jsonb_build_object('ok', false, 'error', 'exists', 'tracking_no', s.tracking_no); end if;
    if s.updated_at > now() - interval '60 seconds' then return jsonb_build_object('ok', false, 'error', 'busy'); end if;
    update public.return_shipments x set updated_at = now(), items = p->>'items', size = p->>'size', city_id = p->>'city_id',
           district_id = p->>'district_id', fee_quote = nullif(p->>'fee_quote', '')::numeric where x.id = s.id;
    return jsonb_build_object('ok', true, 'id', s.id, 'retry', true, 'account', s.account);   -- نفس الحساب اللي المحاولة الأولى راحت له
  end if;
  insert into public.return_shipments (tenant_id, request_id, order_id, order_uid, carrier, items, size, city_id, district_id, fee_quote, created_by, created_by_name, account)
  values (r.tenant_id, r.id, r.order_id, r.order_uid, 'bosta', p->>'items', p->>'size', p->>'city_id', p->>'district_id',
          nullif(p->>'fee_quote', '')::numeric, p_user, p_by, coalesce(p->>'account', 'main'))
  returning * into s;
  return jsonb_build_object('ok', true, 'id', s.id, 'retry', false, 'account', s.account);
end
$fn$;

-- ## رد Bosta: اتعملت · أو اترفضت (الحجز بيتفك) · أو مش معروف (الحجز بيفضل والمحاولة الجاية بنفس الـid)
create or replace function public.return_ship_created(p_id uuid, p_tracking text, p_carrier_id text, p_note text)
returns jsonb language plpgsql security definer set search_path to 'public', 'app', 'pg_temp'
as $fn$
declare s public.return_shipments;
begin
  select * into s from public.return_shipments x where x.id = p_id for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if s.tracking_no is not null then return jsonb_build_object('ok', true, 'tracking_no', s.tracking_no, 'idempotent', true); end if;
  update public.return_shipments x set tracking_no = nullif(btrim(p_tracking), ''), carrier_id = p_carrier_id, state = 'requested',
         state_at = now(), error = null, updated_at = now() where x.id = s.id;
  perform app.return_ship_move(s.request_id, array['approved', 'pickup'], 'pickup', nullif(left(btrim(coalesce(p_note, '')), 600), ''), s.created_by_name);
  return jsonb_build_object('ok', true, 'tracking_no', p_tracking);
end
$fn$;

-- ##
create or replace function public.return_ship_failed(p_id uuid, p_error text, p_definite boolean)
returns void language sql security definer set search_path to 'public', 'pg_temp'
as $fn$
  update public.return_shipments set error = left(p_error, 500), state = case when p_definite then 'failed' else state end, updated_at = now()
   where id = p_id and state = 'creating'
$fn$;

-- ## J&T: بوليصة الرجوع اللي طلعت مع شحنة الاستبدال. مربوطة بالطلب لو الأوردر الأصلي عليه طلب مفتوح (والاستبدال من غير طلب شغال برضه)
create or replace function public.return_ship_jt_back(p_exchange_order uuid, p_back_bill text, p_items text, p_by text)
returns jsonb language plpgsql security definer set search_path to 'public', 'app', 'pg_temp'
as $fn$
declare e public.orders; o public.orders; v_req uuid; v_id uuid;
begin
  select * into e from public.orders x where x.id = p_exchange_order;
  if not found or e.exchange_of is null then return jsonb_build_object('ok', false, 'error', 'not_exchange'); end if;
  if nullif(btrim(coalesce(p_back_bill, '')), '') is null then return jsonb_build_object('ok', false, 'error', 'no_back_bill'); end if;
  select x.id into v_id from public.return_shipments x where x.tenant_id = e.tenant_id and x.tracking_no = p_back_bill;
  if v_id is not null then return jsonb_build_object('ok', true, 'id', v_id, 'idempotent', true); end if;
  select * into o from public.orders x where x.id = e.exchange_of;
  select r.id into v_req from public.return_requests r
   where r.tenant_id = e.tenant_id and r.order_id = e.exchange_of and r.status in ('approved', 'pickup')
     and not exists (select 1 from public.return_shipments s where s.request_id = r.id and s.state in ('creating', 'requested', 'picked', 'transit', 'arrived'))
   for update;
  insert into public.return_shipments (tenant_id, request_id, order_id, order_uid, exchange_order_id, carrier, tracking_no, state, state_at, items, fee_quote, created_by_name)
  values (e.tenant_id, v_req, e.exchange_of, coalesce(o.order_uid, '—'), e.id, 'jt', p_back_bill, 'requested', now(), left(p_items, 500), round(o.jt_freight / 2, 2), p_by)
  returning id into v_id;
  if v_req is not null then
    perform app.return_ship_move(v_req, array['approved', 'pickup'], 'pickup', 'المنتج البديل في الطريق ليك. جهّز المنتج القديم، المندوب هياخده منك وهو بيسلّمك.', p_by);
  end if;
  return jsonb_build_object('ok', true, 'id', v_id, 'request', v_req is not null);
end
$fn$;

-- ## تحديث من شركة الشحن (المزامنة). بيتقدّم بس · «اتلغى/ضاع» بيقفل الشحنة
create or replace function public.return_ship_apply(p_id uuid, p_code text, p_text text, p_at timestamptz, p_fee numeric default null)
returns jsonb language plpgsql security definer set search_path to 'public', 'app', 'pg_temp'
as $fn$
declare s public.return_shipments; n text; v_by constant text := 'شركة الشحن'; v_moved boolean := false;
begin
  select * into s from public.return_shipments x where x.id = p_id for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  n := app.return_ship_state(s.carrier, p_code);
  if s.state not in ('requested', 'picked', 'transit') or n is null or app.return_ship_rank(n) <= app.return_ship_rank(s.state) then
    update public.return_shipments x set checked_at = now(), fee_final = coalesce(p_fee, x.fee_final),
           state_code = case when n is null or n = x.state then coalesce(p_code, x.state_code) else x.state_code end,
           state_text = case when n is null or n = x.state then coalesce(left(p_text, 200), x.state_text) else x.state_text end
     where x.id = s.id;
    return jsonb_build_object('ok', true, 'note', case when n is null then 'info' else 'same' end);
  end if;
  update public.return_shipments x
     set state = n, state_code = p_code, state_text = left(p_text, 200), state_at = coalesce(p_at, now()), checked_at = now(), updated_at = now(),
         picked_at  = case when n in ('picked', 'transit', 'arrived') then coalesce(x.picked_at, p_at, now()) else x.picked_at end,
         arrived_at = case when n = 'arrived' then coalesce(p_at, now()) else x.arrived_at end,
         fee_final = coalesce(p_fee, x.fee_final)
   where x.id = s.id;
  if s.request_id is not null then
    if n = 'arrived' then
      v_moved := app.return_ship_move(s.request_id, array['approved', 'pickup'], 'inspect', 'المنتج وصلنا، وبنفحصه دلوقتي.', v_by, coalesce(p_at, now()));
    elsif n in ('picked', 'transit') and app.return_ship_rank(s.state) < 2 then
      v_moved := app.return_ship_move(s.request_id, array['approved', 'pickup'], 'pickup', 'المندوب استلم المنتج منك، وهو في الطريق لينا.', v_by);
    elsif n = 'cancelled' then
      v_moved := app.return_ship_move(s.request_id, array['pickup'], 'approved', 'المندوب مااستلمش المنتج. هنكلمك نحدد ميعاد تاني.', v_by);
    end if;
  end if;
  return jsonb_build_object('ok', true, 'note', 'state', 'state', n, 'moved', v_moved);
end
$fn$;

-- ## المفتوح اللي محتاج يتسأل عنه. واستبدال العميل رفضه (الشحنة رجعت) = بوليصة الرجوع عمرها ما هتتحرك → بتتقفل
create or replace function public.return_ship_open(p_limit int default 100)
returns table (id uuid, tenant_id uuid, carrier text, tracking_no text, state text, account text)
language plpgsql security definer set search_path to 'public', 'app', 'pg_temp'
as $fn$
declare v record;
begin
  for v in select s.id, s.request_id from public.return_shipments s join public.orders e on e.id = s.exchange_order_id
            where s.carrier = 'jt' and s.state = 'requested' and (lower(e.status) like 'return%' or lower(e.status) = 'cancelled') loop
    update public.return_shipments x set state = 'cancelled', state_text = 'العميل مااستلمش البديل', state_at = now(), updated_at = now() where x.id = v.id;
    if v.request_id is not null then
      perform app.return_ship_move(v.request_id, array['pickup'], 'approved', 'المنتج البديل رجعلنا من غير ما يتسلّم. هنكلمك نحدد ميعاد تاني.', 'شركة الشحن');
    end if;
  end loop;
  return query select s.id, s.tenant_id, s.carrier, s.tracking_no, s.state, s.account from public.return_shipments s
    where s.state in ('requested', 'picked', 'transit') and s.tracking_no is not null and s.created_at > now() - interval '60 days'
    order by s.checked_at nulls first limit greatest(1, least(coalesce(p_limit, 100), 300));
end
$fn$;

-- ## السكانر: رقم Bosta أرقام بس (من غير JEG) — بيتقبل **بس** لو مسجّل عندنا كشحنة راجعة
create or replace function app.return_ship_code(p_tenant uuid, p_raw text)
returns text language sql stable set search_path to 'public', 'app', 'pg_temp'
as $fn$
  select s.tracking_no from public.return_shipments s
   where s.tenant_id = p_tenant
     and s.tracking_no = regexp_replace(upper(translate(coalesce(p_raw, ''), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789')), '[^A-Z0-9]', '', 'g')
$fn$;

-- ## عبدالله ضرب الطرد = المنتج في إيده فعلًا: الطلب بيدخل الفحص حتى لو تحديث شركة الشحن اتأخر. **من غير أي حركة مخزون**
create or replace function app.return_ship_seen(p_tenant uuid, p_code text, p_by text)
returns jsonb language plpgsql set search_path to 'public', 'app', 'pg_temp'
as $fn$
declare s public.return_shipments; r public.return_requests;
begin
  select * into s from public.return_shipments x where x.tenant_id = p_tenant and x.tracking_no = p_code for update;
  if not found then return null; end if;
  update public.return_shipments x set state = 'arrived', arrived_at = coalesce(x.arrived_at, now()), picked_at = coalesce(x.picked_at, now()),
         state_at = case when x.state = 'arrived' then x.state_at else now() end, updated_at = now() where x.id = s.id;
  if s.request_id is not null then
    perform app.return_ship_move(s.request_id, array['approved', 'pickup'], 'inspect', 'المنتج وصلنا، وبنفحصه دلوقتي.', p_by);
    select * into r from public.return_requests x where x.id = s.request_id;
  end if;
  return jsonb_build_object('id', s.id, 'order_uid', s.order_uid, 'items', s.items, 'carrier', s.carrier, 'inspected', s.inspected,
                            'kind', coalesce(r.kind, 'exchange'), 'reason', r.reason, 'description', left(r.description, 300));
end
$fn$;

-- ## اتسجّل «سليم» (wh_unknown_in ضاف القطعة) · والتراجع بيشيل العلامة
create or replace function app.return_ship_stocked(p_tenant uuid, p_code text, p_scan bigint, p_by text)
returns void language sql set search_path to 'public', 'pg_temp'
as $fn$
  update public.return_shipments set inspected = 'ok', inspected_at = now(), inspected_by = p_by, scan_id = p_scan, updated_at = now()
   where tenant_id = p_tenant and tracking_no = p_code
$fn$;
create or replace function app.return_ship_unstocked(p_tenant uuid, p_scan bigint)
returns void language sql set search_path to 'public', 'pg_temp'
as $fn$
  update public.return_shipments set inspected = null, inspected_at = null, inspected_by = null, scan_id = null, updated_at = now()
   where tenant_id = p_tenant and scan_id = p_scan
$fn$;

-- ## «فيه عيب»: القطعة وصلت ومش هتتباع — علامة على الطلب بس، ومفيش إضافة للمخزن
create or replace function public.wh_return_damaged(p_code text, p_undo boolean default false)
returns jsonb language plpgsql security definer set search_path to 'public', 'app', 'pg_temp'
as $fn$
declare me record; s public.return_shipments;
begin
  select * into me from app.wh_me();
  if me.uid is null then return jsonb_build_object('ok', false, 'code', 'not_allowed'); end if;
  select * into s from public.return_shipments x where x.tenant_id = me.tenant_id and x.tracking_no = app.return_ship_code(me.tenant_id, p_code) for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'not_found'); end if;
  if s.inspected = 'ok' then return jsonb_build_object('ok', false, 'code', 'already_stocked'); end if;   -- اتضافت: اتراجع عن التسجيل الأول
  update public.return_shipments x set inspected = case when p_undo then null else 'damaged' end, inspected_at = case when p_undo then null else now() end,
         inspected_by = case when p_undo then null else me.name end, updated_at = now() where x.id = s.id;
  if s.request_id is not null then
    insert into public.return_request_log (tenant_id, request_id, by_user, by_name, staff_note)
    values (me.tenant_id, s.request_id, me.uid, me.name, case when p_undo then 'رجع في «فيه عيب»' else 'فحص المخزن: المنتج فيه عيب، ومااتضافش للمخزن' end);
  end if;
  return jsonb_build_object('ok', true, 'code', case when p_undo then 'undone' else 'damaged' end, 'order_uid', s.order_uid);
end
$fn$;

-- ## تعديل جراحي في دوال السكانر — كل أنكور لازم يتلاقى **مرة واحدة** بالظبط، غير كده الـmigration بتقع ومفيش حاجة بتتغيّر
do $do$
declare
  function_text text;
  procedure_oid regprocedure;
  e record;
begin
  for e in select * from (values
    -- wh_scan: رقم Bosta المسجّل عندنا مابقاش «كود الشركة القديمة»
    (1, 'public.wh_scan(text,uuid,text,text,text,text)',
     '  v_code := app.wh_code(p_code);' || chr(10) || '  begin',
     '  v_code := coalesce(app.wh_code(p_code), app.return_ship_code(me.tenant_id, p_code));   -- (v97) رقم شحنة راجعة' || chr(10) || '  begin'),
    -- wh_scan: بوليصة مش ليها أوردر بس ليها شحنة راجعة = «ده المنتج اللي راجع من أوردر كذا»
    (2, 'public.wh_scan(text,uuid,text,text,text,text)',
     '        v_res := jsonb_build_object(''ok'', true, ''code'', ''not_found'', ''tone'', ''stop'', ''applied'', false,' || chr(10)
     || '                                    ''scan_id'', v_scan_id, ''tracking_no'', v_code);' || chr(10)
     || '        update wh_scans set code = ''not_found'', tracking_no = v_code, result = v_res where id = v_scan_id;',
     '        v_ret := app.return_ship_seen(me.tenant_id, v_code, me.name);   -- (v97)' || chr(10)
     || '        v_res := jsonb_build_object(''ok'', true, ''code'', case when v_ret is null then ''not_found'' else ''return_item'' end,' || chr(10)
     || '                                    ''tone'', case when v_ret is null then ''stop'' else ''in'' end, ''applied'', false,' || chr(10)
     || '                                    ''scan_id'', v_scan_id, ''tracking_no'', v_code)' || chr(10)
     || '                 || case when v_ret is null then ''{}''::jsonb else jsonb_build_object(''ret'', v_ret) end;' || chr(10)
     || '        update wh_scans set code = v_res ->> ''code'', tracking_no = v_code, result = v_res where id = v_scan_id;'),
    (0, 'public.wh_scan(text,uuid,text,text,text,text)', 'v_unk record;', 'v_unk record; v_ret jsonb;'),
    -- wh_unknown_in: يقبل رقم الشحنة الراجعة، ويعلّم «سليم»
    (4, 'public.wh_unknown_in(text,jsonb,uuid,text)',
     '  v_code := app.wh_code(p_code);' || chr(10) || '  if v_code is null or v_code not like ''JEG%'' then',
     '  v_code := coalesce(app.wh_code(p_code), app.return_ship_code(me.tenant_id, p_code));   -- (v97)' || chr(10)
     || '  if v_code is null or (v_code not like ''JEG%'' and app.return_ship_code(me.tenant_id, v_code) is null) then'),
    (5, 'public.wh_unknown_in(text,jsonb,uuid,text)', 'and s.code = ''not_found'' and', 'and s.code in (''not_found'', ''return_item'') and'),
    (6, 'public.wh_unknown_in(text,jsonb,uuid,text)',
     '    update wh_scans set code = ''unknown_in'', applied = true, result = v_res where id = v_scan_id;',
     '    update wh_scans set code = ''unknown_in'', applied = true, result = v_res where id = v_scan_id;' || chr(10)
     || '    perform app.return_ship_stocked(me.tenant_id, v_code, v_scan_id, me.name);   -- (v97)'),
    -- التراجع
    (7, 'public.wh_unknown_undo(bigint,text)',
     '    update wh_scans set code = ''undone'', applied = true, result = v_res where id = v_new;',
     '    update wh_scans set code = ''undone'', applied = true, result = v_res where id = v_new;' || chr(10)
     || '    perform app.return_ship_unstocked(me.tenant_id, s.id);   -- (v97)')
  ) v(n, fn, a, b) order by n loop
    procedure_oid := e.fn::regprocedure;
    function_text := pg_get_functiondef(procedure_oid);
    if (length(function_text) - length(replace(function_text, e.a, ''))) <> length(e.a) then
      raise exception 'v97 anchor % في % اتلاقى % مرة', e.n, e.fn, (length(function_text) - length(replace(function_text, e.a, ''))) / length(e.a);
    end if;
    execute replace(function_text, e.a, e.b);
  end loop;
end
$do$;

-- ## الموظف بيفتح الطلب بدل العميل (31 ديسمبر — سؤال المالك «الموظف هيعمله منين؟»): برقم الأوردر بس، والباقي من الأوردر نفسه
alter table public.return_requests add column if not exists source text not null default 'customer' check (source in ('customer', 'staff'));
alter table public.return_requests add column if not exists created_by uuid;
alter table public.return_requests add column if not exists created_by_name text;
-- وصف العميل لسه 10 حروف على الأقل (return_form_submit) · ملاحظة الموظف ممكن تبقى أقصر
alter table public.return_requests drop constraint if exists return_requests_description_check;
alter table public.return_requests add constraint return_requests_description_check check (char_length(description) between 3 and 1500);

-- ##
create or replace function public.return_staff_find(p_order text)
returns jsonb language plpgsql stable security definer set search_path to 'public', 'app', 'pg_temp'
as $fn$
declare me record; o public.orders; r public.return_requests; v_state text; v_del timestamptz;
begin
  select * into me from app.wh_me();
  if me.uid is null then return jsonb_build_object('ok', false, 'error', 'not_allowed'); end if;
  if app.return_uid(p_order) is null then return jsonb_build_object('ok', false, 'error', 'bad_order'); end if;
  select * into o from public.orders x where x.tenant_id = me.tenant_id and x.order_uid = app.return_uid(p_order) limit 1;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  select * into r from public.return_requests x where x.tenant_id = me.tenant_id and x.order_id = o.id and x.status <> 'cancelled';
  v_state := app.return_order_state(o.status);
  v_del := app.return_delivered_at(o.status, o.status_log, o.status_changed_at);
  return jsonb_build_object('ok', true,
    'state', case when r.id is not null then 'exists' when v_state = 'ok' then 'open' else 'blocked' end, 'why', v_state,
    'request_id', r.id, 'request_status', r.status,
    'order', jsonb_build_object('id', o.id, 'uid', o.order_uid, 'name', o.customer_name, 'phone', o.phone, 'alt_phone', o.alt_phone, 'city', o.city,
      'address', o.address, 'product', o.product_name, 'paid', coalesce(o.jt_cod_amount, o.total_cost), 'status', o.status, 'delivered_at', v_del,
      'days', (now() at time zone 'Africa/Cairo')::date - (v_del at time zone 'Africa/Cairo')::date));
end
$fn$;

-- ## اتسلّم بس · طلب واحد لكل أوردر (الـunique index) · «عدّى المدة» بيتحسب هنا · الموظف بيتسجّل
create or replace function public.return_staff_open(p_order_id uuid, p_kind text, p_reason text, p_note text, p_approve boolean default false)
returns jsonb language plpgsql security definer set search_path to 'public', 'app', 'pg_temp'
as $fn$
declare
  me record; o public.orders; v_note text := btrim(coalesce(p_note, '')); v_del timestamptz; v_days int; v_id uuid; v_late boolean; v_p10 text;
  v_to text := case when p_approve then 'approved' else 'review' end;
begin
  select * into me from app.wh_me();
  if me.uid is null then return jsonb_build_object('ok', false, 'error', 'not_allowed'); end if;
  if p_kind is null or p_kind not in ('exchange', 'return') then return jsonb_build_object('ok', false, 'error', 'bad_kind'); end if;
  if p_reason is null or p_reason not in ('defect', 'not_suitable') then return jsonb_build_object('ok', false, 'error', 'bad_reason'); end if;
  if char_length(v_note) < 3 or char_length(v_note) > 1500 then return jsonb_build_object('ok', false, 'error', 'need_note'); end if;
  select * into o from public.orders x where x.id = p_order_id and x.tenant_id = me.tenant_id;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if app.return_order_state(o.status) <> 'ok' then return jsonb_build_object('ok', false, 'error', 'not_delivered'); end if;
  v_p10 := coalesce(app.ship_rank_p10(o.phone), app.ship_rank_p10(o.alt_phone));
  if v_p10 is null then return jsonb_build_object('ok', false, 'error', 'bad_phone'); end if;
  v_del := app.return_delivered_at(o.status, o.status_log, o.status_changed_at);
  v_days := (now() at time zone 'Africa/Cairo')::date - (v_del at time zone 'Africa/Cairo')::date;
  v_late := coalesce(v_days > case when p_reason = 'defect' then 30 else 14 end, false);
  begin
    insert into public.return_requests (tenant_id, order_id, order_uid, phone, kind, reason, description, status, delivered_at, late,
                                        source, created_by, created_by_name, handled_by, handled_by_name)
    values (me.tenant_id, o.id, o.order_uid, '0' || v_p10, p_kind, p_reason, v_note, v_to, v_del, v_late, 'staff', me.uid, me.name, me.uid, me.name)
    returning id into v_id;
  exception when unique_violation then return jsonb_build_object('ok', false, 'error', 'exists'); end;
  insert into public.return_request_log (tenant_id, request_id, by_user, by_name, from_status, to_status)
  values (me.tenant_id, v_id, me.uid, me.name, null, 'new'), (me.tenant_id, v_id, me.uid, me.name, 'new', v_to);
  return jsonb_build_object('ok', true, 'id', v_id, 'late', v_late, 'status', v_to);
end
$fn$;

-- ## حساب Bosta تاني للاسترجاع بس (المالك عنده حسابين وواحد أرخص). المفتاح نفسه في الـVault (`bosta_return_key:<tenant>`)،
-- وtenants.shipping_api_key مابيتلمسش. الجدول ده من غير أي سياسة = المتصفح مابيشوفوش خالص، كله من `return-ship` للأدمن
create table if not exists public.return_bosta_account (
  tenant_id     uuid primary key,
  enabled       boolean not null default false,     -- الأدمن داس «استخدمه» بعد ما شاف السعر وعنوان المخزن
  location_id   text,
  location_text text,
  key_set_at    timestamptz,
  key_set_by    text,
  updated_at    timestamptz not null default now()
);
alter table public.return_bosta_account enable row level security;
revoke all on public.return_bosta_account from public, anon, authenticated;
grant all on public.return_bosta_account to service_role;

-- ## المفتاح للسيرفر بس · p_key فاضي = امسحه
create or replace function public.return_bosta_key(p_tenant uuid)
returns text language sql stable security definer set search_path to 'public', 'vault'
as $fn$ select s.decrypted_secret from vault.decrypted_secrets s where s.name = 'bosta_return_key:' || p_tenant::text $fn$;
create or replace function public.return_bosta_key_set(p_tenant uuid, p_key text, p_by text)
returns void language plpgsql security definer set search_path to 'public', 'vault'
as $fn$
declare v_name text := 'bosta_return_key:' || p_tenant::text; v_id uuid;
begin
  select s.id into v_id from vault.secrets s where s.name = v_name;
  if nullif(btrim(coalesce(p_key, '')), '') is null then
    delete from vault.secrets s where s.name = v_name;
    delete from public.return_bosta_account a where a.tenant_id = p_tenant;
    return;
  end if;
  if v_id is null then perform vault.create_secret(btrim(p_key), v_name, 'حساب Bosta للاسترجاع (من إعدادات سهل)');
  else perform vault.update_secret(v_id, btrim(p_key)); end if;
  -- مفتاح جديد = لازم يتوافق عليه من الأول (ممكن يبقى حساب تاني بعنوان تاني)
  insert into public.return_bosta_account as a (tenant_id, enabled, key_set_at, key_set_by) values (p_tenant, false, now(), p_by)
  on conflict (tenant_id) do update set enabled = false, location_id = null, location_text = null, key_set_at = now(), key_set_by = excluded.key_set_by, updated_at = now();
end
$fn$;

-- ## الشاشة: نفس الـview + الشحنات وتكلفة شحن الأوردر الأصلي (تقدير شحن الاستبدال) — الأعمدة في الآخر
create or replace view public.v_return_requests with (security_invoker = on) as
select r.id, r.tenant_id, r.order_id, r.order_uid, r.phone, r.kind, r.reason, r.description, r.status, r.status_at,
       r.public_note, r.staff_note, r.delivered_at, r.late, r.received_at, r.closed_at, r.handled_by_name,
       r.created_at, r.updated_at,
       o.customer_name, o.product_name, o.total_cost, o.jt_cod_amount, o.city, o.status as order_status,
       (select jsonb_agg(jsonb_build_object('kind', f.kind, 'path', f.path, 'size', f.size) order by f.sort)
          from public.return_request_files f where f.request_id = r.id) as files,
       (select jsonb_agg(jsonb_build_object('id', e.id, 'uid', e.order_uid, 'status', e.status, 'tracking_no', e.tracking_no) order by e.created_at)
          from public.orders e where e.exchange_of = r.order_id) as exchange_orders,
       (select jsonb_agg(jsonb_build_object('id', s.id, 'carrier', s.carrier, 'tracking_no', s.tracking_no, 'state', s.state, 'text', s.state_text,
                 'code', s.state_code, 'at', s.state_at, 'picked_at', s.picked_at, 'arrived_at', s.arrived_at, 'items', s.items, 'fee', coalesce(s.fee_final, s.fee_quote),
                 'fee_final', s.fee_final is not null, 'inspected', s.inspected, 'inspected_by', s.inspected_by, 'error', s.error, 'by', s.created_by_name,
                 'created_at', s.created_at) order by s.created_at)
          from public.return_shipments s where s.request_id = r.id and not (s.state = 'failed' and s.updated_at < now() - interval '2 days')) as shipments,
       o.jt_freight, o.address, o.ship_prov, o.ship_city, o.ship_area, r.source, r.created_by_name
  from public.return_requests r
  left join public.orders o on o.id = r.order_id;

-- ## صلاحيات الدوال
revoke all on function public.return_ship_claim(uuid, uuid, uuid, text, jsonb), public.return_ship_created(uuid, text, text, text),
  public.return_ship_failed(uuid, text, boolean), public.return_ship_jt_back(uuid, text, text, text),
  public.return_ship_apply(uuid, text, text, timestamptz, numeric), public.return_ship_open(int) from public, anon, authenticated;
grant execute on function public.return_ship_claim(uuid, uuid, uuid, text, jsonb), public.return_ship_created(uuid, text, text, text),
  public.return_ship_failed(uuid, text, boolean), public.return_ship_jt_back(uuid, text, text, text),
  public.return_ship_apply(uuid, text, text, timestamptz, numeric), public.return_ship_open(int) to service_role;
revoke all on function public.return_bosta_key(uuid), public.return_bosta_key_set(uuid, text, text) from public, anon, authenticated;
grant execute on function public.return_bosta_key(uuid), public.return_bosta_key_set(uuid, text, text) to service_role;
revoke all on function public.return_staff_find(text), public.return_staff_open(uuid, text, text, text, boolean) from public, anon;
grant execute on function public.return_staff_find(text), public.return_staff_open(uuid, text, text, text, boolean) to authenticated, service_role;
revoke all on function public.wh_return_damaged(text, boolean) from public, anon;
grant execute on function public.wh_return_damaged(text, boolean) to authenticated, service_role;
revoke all on function app.return_ship_state(text, text), app.return_ship_rank(text), app.return_ship_move(uuid, text[], text, text, text, timestamptz),
  app.return_ship_code(uuid, text), app.return_ship_seen(uuid, text, text), app.return_ship_stocked(uuid, text, bigint, text),
  app.return_ship_unstocked(uuid, bigint) from public, anon, authenticated;

-- ##
alter publication supabase_realtime add table public.return_shipments;
notify pgrst, 'reload schema';
