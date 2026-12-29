-- v96 — طلبات الاستبدال والاسترجاع اللي العميل بيعملها بنفسه (29 ديسمبر 2026 — طلب المالك)
-- ✅ اتطبّقت على الحي 30 ديسمبر 2026، 1:33 صباحًا (`20261229233315 return_requests`) بموافقة المالك، ومعاها فحص على الحي رجع لوحده. اتجرّبت قبلها على Postgres محلي (tools/returns-dryrun/).
--
-- الفكرة: العميل بيفتح صفحة returns.3ataba.com، يكتب رقم الأوردر + الموبايل المربوط بيه، يرفع صور وفيديو ويوصف
--   المشكلة. الطلب بينزل في تاب «الاستبدال والاسترجاع» جوّه سهل، والعميل بيتابع الحالة من نفس الصفحة.
--
-- 🔴 قواعد الأمان (صفحة عامة فوق بيانات عملاء):
--   • رقم الأوردر لوحده مابيقولش أي حاجة: مش موجود · الموبايل غلط · عليه طلب قبل كده = **نفس الرد** (no_match).
--     اللون الأحمر («عليه طلب قبل كده») بيظهر بس بعد ما الموبايل يطابق.
--   • المتصفح مالوش أي صلاحية على الجداول ولا الـbucket: كله من Edge Function `return-form` بـservice_role.
--   • محاولات غلط: 10 في الساعة للموبايل · 10 للأوردر · 30 في ربع ساعة للـIP. الأرقام بتتخزن hash بس.
--   • الصور والفيديو في bucket خاص، بلينك رفع موقّع لكل ملف، والحجم والنوع بيتفحصوا هنا من storage.objects.
-- إضافات بس: 5 جداول + view + دوال + bucket. مفيش تعديل على جدول موجود.
-- الرجوع: قسم «الرجوع» في CLAUDE.md (v96).

-- ## الجداول
create table if not exists public.return_requests (
  id              uuid primary key default gen_random_uuid(),
  tenant_id       uuid not null,
  order_id        uuid references public.orders(id) on delete set null,
  order_uid       text not null,                       -- نسخة وقت الطلب (الأوردر ممكن يتمسح)
  phone           text not null,                       -- الموبايل اللي العميل طابق بيه (01xxxxxxxxx)
  kind            text not null check (kind in ('exchange', 'return')),
  reason          text not null check (reason in ('defect', 'not_suitable')),
  description     text not null check (char_length(description) between 10 and 1500),
  status          text not null default 'new'
                  check (status in ('new', 'review', 'need_info', 'approved', 'pickup', 'inspect', 'done', 'rejected', 'cancelled')),
  status_at       timestamptz not null default now(),
  public_note     text,                                -- الكلام اللي بيظهر للعميل في صفحة المتابعة
  staff_note      text,                                -- ملاحظة داخلية — عمرها ما بتطلع للعميل
  delivered_at    timestamptz,                         -- NULL = الأوردر لسه مش متسجّل إنه اتسلّم وقت الطلب
  late            boolean not null default false,      -- عدّى المدة (14 يوم سليم · 30 يوم عيب) — الفريق هو اللي يقرر
  received_at     timestamptz,                         -- المنتج رجعلنا (أول مرة دخل «بيتفحص») — منها بتتحسب الـ7 أيام
  closed_at       timestamptz,
  handled_by      uuid,
  handled_by_name text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

-- ## طلب واحد لكل أوردر — «ملغي» بس هو اللي بيفتح الرقم تاني
create unique index if not exists return_requests_order_uq on public.return_requests (tenant_id, order_id) where status <> 'cancelled';

-- ##
create index if not exists return_requests_list_idx on public.return_requests (tenant_id, status, created_at desc);

-- ##
create table if not exists public.return_request_files (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null,
  request_id  uuid not null references public.return_requests(id) on delete cascade,
  kind        text not null check (kind in ('image', 'video')),
  path        text not null unique,
  mime        text not null,
  size        bigint not null,
  sort        integer not null default 0
);

-- ##
create index if not exists return_request_files_req_idx on public.return_request_files (request_id, sort);

-- ##
create table if not exists public.return_request_log (
  id           bigint generated always as identity primary key,
  tenant_id    uuid not null,
  request_id   uuid not null references public.return_requests(id) on delete cascade,
  at           timestamptz not null default now(),
  by_user      uuid,
  by_name      text,                                   -- «العميل» لأول سطر
  from_status  text,
  to_status    text,
  public_note  text,
  staff_note   text
);

-- ##
create index if not exists return_request_log_req_idx on public.return_request_log (request_id, id);

-- ## رفعة لسه ماتأكدتش (بتموت بعد ساعتين — زي لينك الرفع نفسه)
create table if not exists public.return_uploads (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null,
  order_id    uuid not null,
  files       jsonb not null,                          -- [{kind, path, mime, size}]
  ip_hash     text,
  created_at  timestamptz not null default now(),
  used_at     timestamptz
);

-- ##
create index if not exists return_uploads_order_idx on public.return_uploads (order_id, created_at desc);

-- ##
create index if not exists return_uploads_ip_idx on public.return_uploads (ip_hash, created_at desc);

-- ## عدّاد المحاولات — hash بس، مفيش رقم موبايل ولا IP مكشوف
create table if not exists public.return_form_hits (
  id   bigint generated always as identity primary key,
  key  text not null,
  at   timestamptz not null default now()
);

-- ##
create index if not exists return_form_hits_key_idx on public.return_form_hits (key, at desc);

-- ## RLS: الموظف بيقرا طلبات متجره بس، والكتابة من الدوال. الرفعات والعدّاد مالهمش سياسة خالص
alter table public.return_requests      enable row level security;
alter table public.return_request_files enable row level security;
alter table public.return_request_log   enable row level security;
alter table public.return_uploads       enable row level security;
alter table public.return_form_hits     enable row level security;

-- ##
revoke all on public.return_requests, public.return_request_files, public.return_request_log,
              public.return_uploads, public.return_form_hits from public, anon, authenticated;
grant select on public.return_requests, public.return_request_files, public.return_request_log to authenticated;
grant all on public.return_requests, public.return_request_files, public.return_request_log,
             public.return_uploads, public.return_form_hits to service_role;

-- ##
create policy return_requests_select_same_tenant on public.return_requests for select to authenticated
  using (tenant_id = (select app.current_tenant_id()));
create policy return_request_files_select_same_tenant on public.return_request_files for select to authenticated
  using (tenant_id = (select app.current_tenant_id()));
create policy return_request_log_select_same_tenant on public.return_request_log for select to authenticated
  using (tenant_id = (select app.current_tenant_id()));

-- ## الـbucket: خاص · 50 ميجا للملف · صور jpeg بس (المتصفح بيحوّل) وفيديو
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('return-media', 'return-media', false, 52428800,
        array['image/jpeg', 'video/mp4', 'video/quicktime', 'video/webm', 'video/3gpp'])
on conflict (id) do nothing;

-- ## الموظف بيشوف ملفات متجره بس (أول فولدر = tenant_id) — مفيش سياسة رفع: الرفع بلينك موقّع من السيرفر
create policy return_media_read on storage.objects for select to authenticated
  using (bucket_id = 'return-media' and (storage.foldername(name))[1] = (select app.current_tenant_id())::text);

-- ## رقم الأوردر زي ما العميل بيكتبه: «#22400» · «٢٢٤٠٠» · «w-12»
create or replace function app.return_uid(p text)
returns text language sql immutable set search_path to 'pg_catalog'
as $fn$
  select nullif(left(upper(regexp_replace(translate(coalesce(p, ''), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789'), '[^0-9A-Za-z-]', '', 'g')), 30), '')
$fn$;

-- ## حالة الأوردر بالنسبة للطلب: ok = اتسلّم · unconfirmed = خرج ولسه مش متسجّل · blocked = مايتقدّمش عليه
create or replace function app.return_order_state(p_status text)
returns text language sql immutable set search_path to 'pg_catalog'
as $fn$
  select case
    when s = 'delivered' then 'ok'
    when s in ('pending', 'confirmed', '') then 'not_shipped'
    when s like 'cancel%' then 'cancelled'
    when s like 'return%' then 'returned'
    else 'unconfirmed' end
  from (select lower(btrim(coalesce(p_status, ''))) s) x
$fn$;

-- ## وقت التسليم من سجل الحالة (آخر «Delivered»)، وإلا وقت آخر تغيير
create or replace function app.return_delivered_at(p_status text, p_log jsonb, p_changed timestamptz)
returns timestamptz language sql stable set search_path to 'public', 'app', 'pg_temp'
as $fn$
  select case when lower(btrim(coalesce(p_status, ''))) = 'delivered' then coalesce(
    (select max(app.try_timestamptz(e->>'at'))
       from jsonb_array_elements(case when jsonb_typeof(p_log) = 'array' then p_log else '[]'::jsonb end) e
      where jsonb_typeof(e) = 'object' and lower(e->>'to') = 'delivered'), p_changed) end
$fn$;

-- ## الطلب زي ما العميل يشوفه — من غير اسم موظف ولا ملاحظة داخلية ولا ملفات
create or replace function app.return_public_json(p_id uuid)
returns jsonb language sql stable set search_path to 'public', 'app', 'pg_temp'
as $fn$
  select jsonb_build_object(
    'kind', r.kind, 'reason', r.reason, 'status', r.status, 'note', r.public_note,
    'created_at', r.created_at, 'status_at', r.status_at,
    'days', (now() at time zone 'Africa/Cairo')::date - (r.created_at at time zone 'Africa/Cairo')::date,
    'days_total', case when r.closed_at is not null then (r.closed_at at time zone 'Africa/Cairo')::date - (r.created_at at time zone 'Africa/Cairo')::date end,
    'log', coalesce((select jsonb_agg(jsonb_build_object('status', l.to_status, 'at', l.at) order by l.id)
                       from public.return_request_log l where l.request_id = r.id and l.to_status is not null), '[]'::jsonb))
  from public.return_requests r where r.id = p_id
$fn$;

-- ## البحث: الخطوة الأولى في الصفحة وفي «متابعة طلب» (service_role بس — من الـEdge Function)
create or replace function public.return_form_lookup(p_tenant uuid, p_order text, p_phone text, p_ip_hash text, p_salt text)
returns jsonb language plpgsql security definer set search_path to 'public', 'app', 'pg_temp'
as $fn$
declare
  v_uid   text := app.return_uid(p_order);
  v_p10   text := app.ship_rank_p10(p_phone);
  k_ip    text := 'ip:' || coalesce(p_ip_hash, '-');
  k_order text;
  k_phone text;
  o       record;
  v_req   uuid;
  v_state text;
begin
  if v_uid is null then return jsonb_build_object('ok', false, 'error', 'bad_order'); end if;
  if v_p10 is null then return jsonb_build_object('ok', false, 'error', 'bad_phone'); end if;
  k_order := 'o:' || encode(sha256(convert_to(p_salt || v_uid, 'utf8')), 'hex');
  k_phone := 'p:' || encode(sha256(convert_to(p_salt || v_p10, 'utf8')), 'hex');

  delete from public.return_form_hits where at < now() - interval '2 days';
  -- 🔴 السقف قبل البحث، ونفس الرد سواء الأوردر موجود أو لأ
  if (select count(*) from public.return_form_hits where key = k_ip    and at > now() - interval '15 minutes') >= 30
  or (select count(*) from public.return_form_hits where key = k_order and at > now() - interval '1 hour') >= 10
  or (select count(*) from public.return_form_hits where key = k_phone and at > now() - interval '1 hour') >= 10 then
    return jsonb_build_object('ok', false, 'error', 'too_many');
  end if;

  select x.id, x.order_uid, x.product_name, x.status, x.status_log, x.status_changed_at into o
    from public.orders x
   where x.tenant_id = p_tenant and x.order_uid = v_uid
     and v_p10 in (app.ship_rank_p10(x.phone), app.ship_rank_p10(x.alt_phone))
   limit 1;
  if not found then
    insert into public.return_form_hits (key) values (k_ip), (k_order), (k_phone);
    return jsonb_build_object('ok', false, 'error', 'no_match');
  end if;

  select r.id into v_req from public.return_requests r
   where r.tenant_id = p_tenant and r.order_id = o.id and r.status <> 'cancelled';
  if v_req is not null then
    return jsonb_build_object('ok', true, 'state', 'exists', 'order_uid', o.order_uid, 'product', o.product_name,
                              'request', app.return_public_json(v_req));
  end if;

  v_state := app.return_order_state(o.status);
  if v_state in ('not_shipped', 'cancelled', 'returned') then
    return jsonb_build_object('ok', true, 'state', 'blocked', 'why', v_state, 'order_uid', o.order_uid);
  end if;
  return jsonb_build_object('ok', true, 'state', 'open', 'order_id', o.id, 'order_uid', o.order_uid,
                            'product', o.product_name, 'delivered', v_state = 'ok',
                            'since_delivery', (now() at time zone 'Africa/Cairo')::date
                              - (app.return_delivered_at(o.status, o.status_log, o.status_changed_at) at time zone 'Africa/Cairo')::date);
end
$fn$;

-- ## تسجيل رفعة: السيرفر هو اللي بيحدد المسارات — والأنواع والأحجام والعدد بيتفحصوا قبل أي لينك
create or replace function public.return_form_upload(p_tenant uuid, p_order_id uuid, p_ip_hash text, p_files jsonb)
returns jsonb language plpgsql security definer set search_path to 'public', 'app', 'pg_temp'
as $fn$
declare
  v_id uuid := gen_random_uuid();
  v_out jsonb := '[]'::jsonb;
  f jsonb; i int := 0; n_img int := 0; n_vid int := 0; v_kind text; v_mime text; v_size bigint; v_ext text;
begin
  if not exists (select 1 from public.orders o where o.id = p_order_id and o.tenant_id = p_tenant) then
    return jsonb_build_object('ok', false, 'error', 'no_match');
  end if;
  if exists (select 1 from public.return_requests r where r.tenant_id = p_tenant and r.order_id = p_order_id and r.status <> 'cancelled') then
    return jsonb_build_object('ok', false, 'error', 'exists');
  end if;
  if jsonb_typeof(p_files) is distinct from 'array' or jsonb_array_length(p_files) > 7 then
    return jsonb_build_object('ok', false, 'error', 'bad_files');
  end if;
  if (select count(*) from public.return_uploads u where u.order_id = p_order_id and u.created_at > now() - interval '1 day') >= 8
  or (select count(*) from public.return_uploads u where u.ip_hash = p_ip_hash and u.created_at > now() - interval '1 day') >= 40 then
    return jsonb_build_object('ok', false, 'error', 'too_many');
  end if;
  for f in select value from jsonb_array_elements(p_files) loop
    v_kind := f->>'kind'; v_mime := f->>'mime';
    begin v_size := (f->>'size')::bigint; exception when others then v_size := null; end;
    if v_size is null or v_size < 100 then return jsonb_build_object('ok', false, 'error', 'bad_files'); end if;
    if v_kind = 'image' and v_mime = 'image/jpeg' and v_size <= 4194304 then n_img := n_img + 1; v_ext := 'jpg';
    elsif v_kind = 'video' and v_size <= 52428800 and v_mime in ('video/mp4', 'video/quicktime', 'video/webm', 'video/3gpp') then
      n_vid := n_vid + 1;
      v_ext := case v_mime when 'video/mp4' then 'mp4' when 'video/quicktime' then 'mov' when 'video/webm' then 'webm' else '3gp' end;
    else return jsonb_build_object('ok', false, 'error', 'bad_files'); end if;
    i := i + 1;
    v_out := v_out || jsonb_build_array(jsonb_build_object('kind', v_kind, 'mime', v_mime, 'size', v_size,
      'path', p_tenant::text || '/' || v_id::text || '/' || i || '.' || v_ext));
  end loop;
  if n_img < 1 or n_img > 6 or n_vid <> 1 then return jsonb_build_object('ok', false, 'error', 'bad_files'); end if;
  insert into public.return_uploads (id, tenant_id, order_id, files, ip_hash) values (v_id, p_tenant, p_order_id, v_out, p_ip_hash);
  return jsonb_build_object('ok', true, 'upload_id', v_id, 'files', v_out);
end
$fn$;

-- ## ملفات رفعة لسه صالحة — الـEdge Function بتقرا أول بايتات من كل ملف قبل التسجيل
create or replace function public.return_form_upload_files(p_tenant uuid, p_order_id uuid, p_upload uuid)
returns jsonb language sql stable security definer set search_path to 'public', 'pg_temp'
as $fn$
  select u.files from public.return_uploads u
   where u.id = p_upload and u.tenant_id = p_tenant and u.order_id = p_order_id
     and u.used_at is null and u.created_at > now() - interval '2 hours'
$fn$;

-- ## التسجيل
create or replace function public.return_form_submit(p_tenant uuid, p_order_id uuid, p_phone text, p_upload uuid,
                                                     p_kind text, p_reason text, p_description text)
returns jsonb language plpgsql security definer set search_path to 'public', 'app', 'storage', 'pg_temp'
as $fn$
declare
  v_desc text := btrim(regexp_replace(coalesce(p_description, ''), '[\u0001-\u0008\u000B\u000C\u000E-\u001F]', '', 'g'));
  o record; u record; f jsonb; m jsonb; v_id uuid; v_del timestamptz; v_days int; i int := 0; v_state text;
begin
  if p_kind is null or p_kind not in ('exchange', 'return') then return jsonb_build_object('ok', false, 'error', 'bad_kind'); end if;
  if p_reason is null or p_reason not in ('defect', 'not_suitable') then return jsonb_build_object('ok', false, 'error', 'bad_reason'); end if;
  if char_length(v_desc) < 10 or char_length(v_desc) > 1500 then return jsonb_build_object('ok', false, 'error', 'bad_description'); end if;

  select x.id, x.order_uid, x.phone, x.alt_phone, x.status, x.status_log, x.status_changed_at into o
    from public.orders x where x.id = p_order_id and x.tenant_id = p_tenant;
  -- الموبايل بيتفحص تاني: التوكن ساعتين والأوردر ممكن يتعدّل
  if not found or app.ship_rank_p10(p_phone) is null
     or app.ship_rank_p10(p_phone) not in (coalesce(app.ship_rank_p10(o.phone), ''), coalesce(app.ship_rank_p10(o.alt_phone), '')) then
    return jsonb_build_object('ok', false, 'error', 'no_match');
  end if;
  v_state := app.return_order_state(o.status);
  if v_state in ('not_shipped', 'cancelled', 'returned') then return jsonb_build_object('ok', false, 'error', 'blocked'); end if;

  select * into u from public.return_uploads x
   where x.id = p_upload and x.tenant_id = p_tenant and x.order_id = p_order_id for update;
  if not found or u.used_at is not null or u.created_at < now() - interval '2 hours' then
    if exists (select 1 from public.return_requests r where r.tenant_id = p_tenant and r.order_id = p_order_id and r.status <> 'cancelled') then
      return jsonb_build_object('ok', false, 'error', 'exists');
    end if;
    return jsonb_build_object('ok', false, 'error', 'upload_expired');
  end if;

  v_del := app.return_delivered_at(o.status, o.status_log, o.status_changed_at);
  v_days := (now() at time zone 'Africa/Cairo')::date - (v_del at time zone 'Africa/Cairo')::date;
  begin
    insert into public.return_requests (tenant_id, order_id, order_uid, phone, kind, reason, description, delivered_at, late)
    values (p_tenant, o.id, o.order_uid, '0' || app.ship_rank_p10(p_phone), p_kind, p_reason, v_desc, v_del,
            coalesce(v_days > case when p_reason = 'defect' then 30 else 14 end, false))
    returning id into v_id;
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'error', 'exists');
  end;

  for f in select value from jsonb_array_elements(u.files) loop
    i := i + 1;
    -- 🔴 الحقيقة من التخزين نفسه مش من اللي المتصفح قاله
    select x.metadata into m from storage.objects x where x.bucket_id = 'return-media' and x.name = f->>'path';
    if not found or coalesce(m->>'mimetype', '') <> f->>'mime'
       or coalesce((m->>'size')::bigint, 0) not between 100 and (case when f->>'kind' = 'image' then 4194304 else 52428800 end) then
      raise exception 'files_missing' using errcode = 'P0001';
    end if;
    insert into public.return_request_files (tenant_id, request_id, kind, path, mime, size, sort)
    values (p_tenant, v_id, f->>'kind', f->>'path', f->>'mime', (m->>'size')::bigint, i);
  end loop;
  update public.return_uploads set used_at = now() where id = u.id;
  insert into public.return_request_log (tenant_id, request_id, by_name, to_status) values (p_tenant, v_id, 'العميل', 'new');
  return jsonb_build_object('ok', true, 'request', app.return_public_json(v_id));
exception when sqlstate 'P0001' then
  return jsonb_build_object('ok', false, 'error', 'files_missing');   -- الـblock رجع كل اللي اتكتب
end
$fn$;

-- ## ملفات رفعات ماتأكدتش (أقدم من يوم) — الـEdge Function بتمسحها من التخزين وبعدها الصف
create or replace function public.return_form_orphans(p_done uuid[] default null)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp'
as $fn$
begin
  if p_done is not null then
    delete from public.return_uploads where id = any(p_done) and used_at is null and created_at < now() - interval '1 day';
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'paths', (select jsonb_agg(f->>'path') from jsonb_array_elements(x.files) f)))
    from (select id, files from public.return_uploads where used_at is null and created_at < now() - interval '1 day' order by created_at limit 5) x), '[]'::jsonb);
end
$fn$;

-- ## المسموح للموظف من كل حالة (الأدمن: أي حالة)
create or replace function app.return_next(p_from text)
returns text[] language sql immutable set search_path to 'pg_catalog'
as $fn$
  select case p_from
    when 'new'       then array['review', 'need_info', 'approved', 'rejected', 'cancelled']
    when 'review'    then array['need_info', 'approved', 'rejected', 'cancelled']
    when 'need_info' then array['review', 'approved', 'rejected', 'cancelled']
    when 'approved'  then array['pickup', 'inspect', 'cancelled']
    when 'pickup'    then array['inspect', 'approved', 'cancelled']
    when 'inspect'   then array['done', 'rejected']
    else array[]::text[] end
$fn$;

-- ## تحديث الطلب من تاب سهل
create or replace function public.return_request_set(p_id uuid, p_from text, p_to text, p_public_note text default null, p_staff_note text default null)
returns jsonb language plpgsql security definer set search_path to 'public', 'app', 'pg_temp'
as $fn$
declare
  me record; r public.return_requests; v_pub text := nullif(left(btrim(coalesce(p_public_note, '')), 600), '');
  v_staff text := nullif(left(btrim(coalesce(p_staff_note, '')), 2000), ''); v_move boolean;
begin
  select * into me from app.wh_me();
  if me.uid is null then return jsonb_build_object('ok', false, 'error', 'not_allowed'); end if;
  select * into r from public.return_requests x where x.id = p_id and x.tenant_id = me.tenant_id for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  -- زميل غيّر الحالة في نفس الوقت: مانكتبش فوقه
  if r.status is distinct from p_from then return jsonb_build_object('ok', false, 'error', 'stale', 'status', r.status); end if;
  v_move := p_to is not null and p_to is distinct from r.status;
  if v_move then
    if p_to not in ('new', 'review', 'need_info', 'approved', 'pickup', 'inspect', 'done', 'rejected', 'cancelled')
       or (not me.is_admin and not p_to = any (app.return_next(r.status))) then
      return jsonb_build_object('ok', false, 'error', 'bad_move');
    end if;
    -- الرفض و«محتاجين منك حاجة» من غير سبب = العميل يشوف كلمة ناشفة ويتصل
    if p_to in ('rejected', 'need_info') and v_pub is null then return jsonb_build_object('ok', false, 'error', 'need_note'); end if;
    -- قرار المالك 25 ديسمبر: مفيش فلوس ولا بديل قبل ما المنتج يرجع ويتفحص
    if p_to = 'done' and r.received_at is null and not me.is_admin then return jsonb_build_object('ok', false, 'error', 'need_inspect'); end if;
  elsif v_pub is not distinct from r.public_note and v_staff is not distinct from r.staff_note then
    return jsonb_build_object('ok', true, 'same', true);
  end if;
  begin
    update public.return_requests x set
      status      = case when v_move then p_to else x.status end,
      status_at   = case when v_move then now() else x.status_at end,
      public_note = v_pub, staff_note = v_staff,
      received_at = case when v_move and p_to = 'inspect' then coalesce(x.received_at, now()) else x.received_at end,
      closed_at   = case when not v_move then x.closed_at when p_to in ('done', 'rejected', 'cancelled') then now() end,
      handled_by = me.uid, handled_by_name = me.name, updated_at = now()
    where x.id = p_id;
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'error', 'other_active');   -- فتح «ملغي» والعميل عمل غيره
  end;
  insert into public.return_request_log (tenant_id, request_id, by_user, by_name, from_status, to_status, public_note, staff_note)
  values (me.tenant_id, p_id, me.uid, me.name, r.status, case when v_move then p_to end, v_pub, v_staff);
  return jsonb_build_object('ok', true);
end
$fn$;

-- ## شاشة سهل: الطلب + الأوردر + الملفات + أوردر الاستبدال لو اتعمل
create or replace view public.v_return_requests with (security_invoker = on) as
select r.id, r.tenant_id, r.order_id, r.order_uid, r.phone, r.kind, r.reason, r.description, r.status, r.status_at,
       r.public_note, r.staff_note, r.delivered_at, r.late, r.received_at, r.closed_at, r.handled_by_name,
       r.created_at, r.updated_at,
       o.customer_name, o.product_name, o.total_cost, o.jt_cod_amount, o.city, o.status as order_status,
       (select jsonb_agg(jsonb_build_object('kind', f.kind, 'path', f.path, 'size', f.size) order by f.sort)
          from public.return_request_files f where f.request_id = r.id) as files,
       (select jsonb_agg(jsonb_build_object('id', e.id, 'uid', e.order_uid, 'status', e.status) order by e.created_at)
          from public.orders e where e.exchange_of = r.order_id) as exchange_orders
  from public.return_requests r
  left join public.orders o on o.id = r.order_id;

-- ##
revoke all on public.v_return_requests from public, anon;
grant select on public.v_return_requests to authenticated, service_role;

-- ## صلاحيات الدوال (anon ممنوح صراحةً من Supabase — لازم يتشال بالاسم)
revoke all on function public.return_form_lookup(uuid, text, text, text, text), public.return_form_upload(uuid, uuid, text, jsonb),
  public.return_form_upload_files(uuid, uuid, uuid), public.return_form_submit(uuid, uuid, text, uuid, text, text, text),
  public.return_form_orphans(uuid[]) from public, anon, authenticated;
grant execute on function public.return_form_lookup(uuid, text, text, text, text), public.return_form_upload(uuid, uuid, text, jsonb),
  public.return_form_upload_files(uuid, uuid, uuid), public.return_form_submit(uuid, uuid, text, uuid, text, text, text),
  public.return_form_orphans(uuid[]) to service_role;
revoke all on function public.return_request_set(uuid, text, text, text, text) from public, anon;
grant execute on function public.return_request_set(uuid, text, text, text, text) to authenticated, service_role;
revoke all on function app.return_public_json(uuid), app.return_delivered_at(text, jsonb, timestamptz),
  app.return_order_state(text), app.return_uid(text), app.return_next(text) from public, anon, authenticated;

-- ## التاب بيتحدّث لوحده لما طلب ينزل
alter publication supabase_realtime add table public.return_requests;

-- ##
notify pgrst, 'reload schema';
