-- v94 — الحضور من الموبايل (مكافأة المواعيد · 5 ديسمبر 2026 — طلب المالك)
-- ✅ اتطبّق على الحي 5 ديسمبر 2026 بموافقة المالك («طبق يا صاحبي») — بعد تجربة بترانزاكشن راجعة على الحي.
--
-- الفكرة (المالك وافق عليها 5 ديسمبر): الموظف بيسجّل حضوره من **موبايله المعتمد** وهو على **نت الشركة**.
--   مفيش Static IP: أجهزة الشركة المعتمدة بتبعت إشارة (`att_beacon`) والسيرفر بيحفظ الـIP اللي جاية منه على إنه
--   «نت الشركة دلوقتي»، والحضور بيتقبل لو موبايل الموظف طالع من نفس الـIP. مفيش جهاز شركة فاتح = الوقت بيتحفظ
--   «مستني تأكيد» وبيتأكد لوحده أول ما جهاز شركة يبعت إشارة من نفس الـIP. مفيش رقم سري.
-- إضافات بس: 5 جداول + دوال. مفيش تعديل على جدول موجود ولا تريجر ولا مسح ولا FK.
-- القراية والكتابة من الدوال DEFINER بس (RLS من غير سياسات · anon/authenticated مالهمش صلاحية على الجداول).
-- الرجوع: att_settings.enabled = false لصف المتجر (الفريق) · القفل الكامل: سحب تنفيذ att_board من authenticated
--         (الجملتين بالحرف في CLAUDE.md — قسم «v94»).

-- ## الجداول
create table if not exists public.att_settings (
  tenant_id       uuid primary key,
  enabled         boolean not null default false,       -- الفريق شايف ويسجّل؟ (الأدمن دايماً)
  started_on      date,                                 -- أول يوم بيتحسب (بيتكتب أول مرة الأدمن يفتحها للفريق)
  work_start      time not null default '11:00',
  grace_min       integer not null default 10,          -- السماح: لحد 11:10
  week_bonus      numeric not null default 125,
  excuse_max      integer not null default 2,           -- إذن التأخير: مرتين في الشهر
  free_lates      integer not null default 3,           -- أول 3 تأخيرات = مكافأة الأسبوع بس (الخصم من الرابع)
  fresh_min       integer not null default 12,          -- «جهاز شركة فاتح» = إشارة من أقل من كده (دقايق — الإشارة كل 5)
  open_from       time not null default '06:00',        -- التسجيل قبل كده مرفوض (تسجيل 12:05 ص مايتحسبش لبكرة)
  default_off     smallint[] not null default '{5}',    -- isodow — الجمعة إجازة للكل
  off_dows        jsonb not null default '{}'::jsonb,   -- {"<uid>": [5]} لو موظف إجازته غير الافتراضي
  tracked         jsonb not null default '{}'::jsonb,   -- {"<uid>": "YYYY-MM-DD"} مين بيتحسب عليه الحضور ومن إمتى
  approver        text not null default 'محمد صابر',    -- الاسم اللي بيتقال للموظف «اطلب من … يعتمد موبايلك»
  updated_at      timestamptz not null default now(),
  updated_by_name text
);

-- ##
create table if not exists public.att_devices (
  id              uuid primary key default gen_random_uuid(),
  tenant_id       uuid not null,
  user_id         uuid not null,                        -- phone: صاحب الموبايل · office: اللي طلب
  kind            text not null check (kind in ('phone', 'office')),
  token_hash      text not null,                        -- sha256 للتوكن اللي على الجهاز — التوكن نفسه مابيتخزنش
  label           text,
  ua              text,                                 -- User-Agent وقت الطلب (من الهيدر مش من المتصفح) — الأدمن يشوف موبايل ولا كمبيوتر
  status          text not null default 'pending' check (status in ('pending', 'approved', 'revoked')),
  requested_at    timestamptz not null default now(),
  requested_ip    text,
  decided_at      timestamptz,
  decided_by_name text,
  last_seen_at    timestamptz,
  last_ip         text
);

-- ##
create unique index if not exists att_devices_token_uq on public.att_devices (tenant_id, token_hash);

-- ##
create index if not exists att_devices_user_idx on public.att_devices (tenant_id, user_id, kind, status);

-- ## «نت الشركة»: صف لكل (يوم × IP) — مش صف لكل إشارة
create table if not exists public.att_net (
  tenant_id   uuid not null,
  day         date not null,
  ip_key      text not null,
  first_seen  timestamptz not null default now(),
  last_seen   timestamptz not null default now(),
  device_id   uuid,
  hits        integer not null default 1,
  primary key (tenant_id, day, ip_key)
);

-- ## حضور اليوم — صف لكل (موظف × يوم)
create table if not exists public.att_days (
  id              bigint generated always as identity primary key,
  tenant_id       uuid not null,
  user_id         uuid not null,
  day             date not null,                        -- يوم القاهرة
  checkin_at      timestamptz not null,                 -- وقت الحضور (ساعة السيرفر — مش ساعة الموبايل)
  status          text not null check (status in ('ok', 'pending', 'manual', 'rejected')),
  source          text not null default 'phone' check (source in ('phone', 'manual')),
  ip_key          text,
  device_id       uuid,
  decided_at      timestamptz,
  decided_by_name text,
  note            text,
  created_at      timestamptz not null default now(),
  unique (tenant_id, user_id, day)
);

-- ##
create index if not exists att_days_day_idx on public.att_days (tenant_id, day);

-- ## الإذن (تأخير بإذن) والإجازة بإذن — الإلغاء علامة مش مسح
create table if not exists public.att_marks (
  id                bigint generated always as identity primary key,
  tenant_id         uuid not null,
  user_id           uuid not null,
  day               date not null,
  kind              text not null check (kind in ('excuse', 'leave')),
  note              text,
  by_name           text,
  created_at        timestamptz not null default now(),
  cancelled_at      timestamptz,
  cancelled_by_name text
);

-- ##
create unique index if not exists att_marks_live_uq on public.att_marks (tenant_id, user_id, day, kind) where cancelled_at is null;

-- ## RLS — من غير سياسات
alter table public.att_settings enable row level security;

-- ##
alter table public.att_devices enable row level security;

-- ##
alter table public.att_net enable row level security;

-- ##
alter table public.att_days enable row level security;

-- ##
alter table public.att_marks enable row level security;

-- ## الصلاحيات على الجداول
revoke all on table public.att_settings, public.att_devices, public.att_net, public.att_days, public.att_marks from anon, authenticated;

-- ## البيانات — 3ataba (مقفولة على الفريق لحد ما الأدمن يفتحها)
insert into public.att_settings (tenant_id, tracked)
select t.id,
  coalesce((select jsonb_object_agg(up.id::text, to_char((now() at time zone 'Africa/Cairo')::date, 'YYYY-MM-DD'))
              from public.user_profiles up
             where up.tenant_id = t.id and coalesce(up.active, true) and up.full_name in ('ebrahim', 'MohamedAshraf', 'abdallah')), '{}'::jsonb)
from public.tenants t
where t.slug = '3ataba'
on conflict (tenant_id) do nothing;

-- ## الـIP اللي الطلب جاي منه (من هيدرز PostgREST) — IPv4 كامل · IPv6 أول 64 بت (مشترك بين أجهزة الراوتر)
-- 🔴 الترتيب: cf-connecting-ip (Cloudflare بتكتبه بنفسها — العميل مايقدرش يزوّره) ثم x-real-ip ثم أول x-forwarded-for.
--    أي هيدر مش مفهوم = null (الحضور ساعتها «مستني تأكيد» — مفيش تخمين).
create or replace function app.att_ip(out ip_key text, out src text)
returns record
language plpgsql
stable
set search_path to 'public', 'app', 'pg_temp'
as $fn$
declare
  h jsonb;
  k text;
  v text;
  a inet;
begin
  begin
    h := nullif(current_setting('request.headers', true), '')::jsonb;
  exception when others then
    h := null;
  end;
  if h is null then return; end if;
  foreach k in array array['cf-connecting-ip', 'x-real-ip', 'x-forwarded-for'] loop
    v := btrim(split_part(coalesce(h->>k, ''), ',', 1));
    if v <> '' then
      begin
        a := v::inet;
        if family(a) = 4 then ip_key := host(a);
        else ip_key := host(network(set_masklen(a, 64))) || '/64';
        end if;
        src := k;
        return;
      exception when others then
        ip_key := null;
      end;
    end if;
  end loop;
end
$fn$;

-- ## الاسم اللي بيظهر (نفس أسماء شاشة الصبح)
create or replace function app.att_name(p_tenant uuid, p_uid uuid)
returns text
language sql
stable
set search_path to 'public', 'app', 'pg_temp'
as $fn$
  select coalesce(
    (select nullif(btrim(ks.display_names->>(p_uid::text)), '') from public.kpi_settings ks where ks.tenant_id = p_tenant),
    (select nullif(btrim(up.full_name), '') from public.user_profiles up where up.id = p_uid),
    'موظف')
$fn$;

-- ## بصمة التوكن
create or replace function app.att_hash(p_token text)
returns text
language sql
immutable
set search_path to 'public', 'app', 'pg_temp'
as $fn$
  select case when p_token is not null and length(p_token) between 32 and 200
              then encode(sha256(convert_to(p_token, 'UTF8')), 'hex') end
$fn$;

-- ## شهر موظف: حالة كل يوم ← الأسابيع الأربعة (1–7 · 8–14 · 15–21 · 22–آخر الشهر)
-- حالة اليوم: na (قبل البداية) · off (إجازته الأسبوعية) · leave (إجازة بإذن) · next (لسه جاي) · ok (في الميعاد) ·
--   excused (متأخر بإذن) · late · due (النهارده ولسه في الميعاد) · missing (النهارده وعدّى الميعاد ولسه ماسجّلش) · absent
-- الأسبوع: late/absent = راحت (lost) · خلص ونضيف = ok · النهارده جوّاه = now · لسه = next · مفيش ولا يوم محسوب = na
-- 🔴 «مستني تأكيد» (pending) بيتحسب حضور بوقته لحد ما الأدمن يرفضه — والمرفوض = مفيش حضور.
create or replace function app.att_month(p_tenant uuid, p_user uuid, p_m0 date, p_today date, p_now timestamptz)
returns jsonb
language sql
stable
set search_path to 'public', 'app', 'pg_temp'
as $fn$
  with lim as (
    select s.work_start, s.grace_min, s.week_bonus, s.free_lates, s.excuse_max,
           case when s.started_on is null then null      -- لسه ماتفتحتش للفريق = مفيش يوم بيتحسب
                else greatest(s.started_on, nullif(s.tracked->>(p_user::text), '')::date) end as since,
           case when jsonb_typeof(s.off_dows->(p_user::text)) = 'array'
                then coalesce((select array_agg(e.v::smallint) from jsonb_array_elements_text(s.off_dows->(p_user::text)) e(v)), '{}'::smallint[])
                else s.default_off end as off
      from public.att_settings s
     where s.tenant_id = p_tenant
  ), d as (
    select g::date as day, least((extract(day from g)::int - 1) / 7, 3) + 1 as blk
      from generate_series(p_m0::timestamp, (p_m0 + interval '1 month' - interval '1 day')::timestamp, interval '1 day') g
  ), x as (
    select d.day, d.blk,
      case when a.id is not null and a.status <> 'rejected' then to_char(a.checkin_at at time zone 'Africa/Cairo', 'HH24:MI') end as hm,
      case
        when lim.since is null or d.day < lim.since then 'na'
        when extract(isodow from d.day)::smallint = any (lim.off) then 'off'
        when exists (select 1 from public.att_marks m where m.tenant_id = p_tenant and m.user_id = p_user and m.day = d.day
                        and m.kind = 'leave' and m.cancelled_at is null) then 'leave'
        when d.day > p_today then 'next'
        when a.id is not null and a.status in ('ok', 'manual', 'pending') then
          case when (a.checkin_at at time zone 'Africa/Cairo')::time < lim.work_start + make_interval(mins => lim.grace_min + 1) then 'ok'
               when exists (select 1 from public.att_marks m where m.tenant_id = p_tenant and m.user_id = p_user and m.day = d.day
                               and m.kind = 'excuse' and m.cancelled_at is null) then 'excused'
               else 'late' end
        when d.day = p_today then
          case when (p_now at time zone 'Africa/Cairo')::time < lim.work_start + make_interval(mins => lim.grace_min + 1) then 'due' else 'missing' end
        else 'absent'
      end as st
    from d cross join lim
    left join public.att_days a on a.tenant_id = p_tenant and a.user_id = p_user and a.day = d.day
  ), b as (
    select x.blk, min(x.day) as d0, max(x.day) as d1,
      count(*) filter (where x.st in ('late', 'absent')) as bad,
      count(*) filter (where x.st in ('ok', 'excused')) as good,
      count(*) filter (where x.st not in ('na', 'off', 'leave')) as live,
      (array_agg(x.day order by x.day) filter (where x.st in ('late', 'absent')))[1] as bad_day,
      (array_agg(x.st  order by x.day) filter (where x.st in ('late', 'absent')))[1] as bad_st
    from x group by x.blk
  ), bb as (
    select b.*, case when b.live = 0 then 'na'            -- مفيش ولا يوم بيتحسب (قبل البداية · إجازة كله)
                     when b.bad > 0 then 'lost'
                     when b.d1 < p_today then case when b.good > 0 then 'ok' else 'na' end
                     when b.d0 > p_today then 'next'
                     else 'now' end as st
      from b
  )
  select jsonb_build_object(
    'start', to_char(p_m0, 'YYYY-MM-DD'),
    'since', (select to_char(lim.since, 'YYYY-MM-DD') from lim),
    'blocks', (select jsonb_agg(jsonb_build_object('n', bb.blk, 'from', to_char(bb.d0, 'YYYY-MM-DD'), 'to', to_char(bb.d1, 'YYYY-MM-DD'),
                 'st', bb.st, 'bad_day', to_char(bb.bad_day, 'YYYY-MM-DD'), 'bad_st', bb.bad_st) order by bb.blk) from bb),
    'lates',    (select count(*) from x where x.st = 'late'),
    'absences', (select count(*) from x where x.st = 'absent'),
    'on_time',  (select count(*) from x where x.st = 'ok'),
    'excused',  (select count(*) from x where x.st = 'excused'),
    'excuses_used', (select count(*) from public.att_marks m where m.tenant_id = p_tenant and m.user_id = p_user and m.kind = 'excuse'
                        and m.cancelled_at is null and m.day >= p_m0 and m.day < (p_m0 + interval '1 month')::date),
    'earned', (select count(*) from bb where bb.st = 'ok') * (select lim.week_bonus from lim),
    'week_bonus', (select lim.week_bonus from lim),
    'free_lates', (select lim.free_lates from lim),
    'excuse_max', (select lim.excuse_max from lim),
    'today', (select x.st from x where x.day = p_today),
    'days', (select jsonb_agg(jsonb_build_object('d', extract(day from x.day)::int, 'st', x.st, 'hm', x.hm) order by x.day) from x))
$fn$;

-- ## لوحة الموظف: حالة الجهاز ده · النت · حضور النهارده · موقف الشهر
create or replace function public.att_board(p_token text default null)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public', 'app', 'pg_temp'
as $fn$
declare
  me       record;
  s        public.att_settings%rowtype;
  ip       record;
  v_now    timestamptz := now();
  v_today  date := (now() at time zone 'Africa/Cairo')::date;
  v_m0     date := date_trunc('month', now() at time zone 'Africa/Cairo')::date;
  v_hash   text := app.att_hash(p_token);
  v_phone  text;
  v_office text;
  v_net    text;
  v_trk    boolean;
  r        record;
  v_out    jsonb;
begin
  select * into me from app.wh_me();
  if me.uid is null then return null; end if;
  select * into s from public.att_settings a where a.tenant_id = me.tenant_id;
  if not found then
    return jsonb_build_object('ok', true, 'enabled', false, 'configured', false, 'is_admin', me.is_admin);
  end if;
  if not s.enabled and not me.is_admin then
    return jsonb_build_object('ok', true, 'enabled', false, 'configured', true, 'is_admin', false);
  end if;
  v_trk := s.tracked ? (me.uid::text);

  -- الجهاز ده: موبايل الموظف المعتمد؟ جهاز شركة؟
  select d.status into v_phone from public.att_devices d
   where d.tenant_id = me.tenant_id and d.kind = 'phone' and d.user_id = me.uid and d.token_hash = v_hash;
  if v_phone is null then
    v_phone := case when exists (select 1 from public.att_devices d where d.tenant_id = me.tenant_id and d.kind = 'phone'
                                    and d.user_id = me.uid and d.status = 'approved') then 'other' else 'none' end;
  end if;
  select d.status into v_office from public.att_devices d
   where d.tenant_id = me.tenant_id and d.kind = 'office' and d.token_hash = v_hash;
  v_office := coalesce(v_office, 'none');

  -- النت: الطلب ده جاي من نفس IP جهاز شركة بعت إشارة من قريب؟
  select * into ip from app.att_ip();
  if ip.ip_key is null then v_net := 'unknown';
  elsif not exists (select 1 from public.att_net n where n.tenant_id = me.tenant_id
                      and n.last_seen >= v_now - make_interval(mins => s.fresh_min)) then v_net := 'none';
  elsif exists (select 1 from public.att_net n where n.tenant_id = me.tenant_id and n.ip_key = ip.ip_key
                  and n.last_seen >= v_now - make_interval(mins => s.fresh_min)) then v_net := 'office';
  else v_net := 'other';
  end if;

  select a.status, a.checkin_at, a.source into r from public.att_days a
   where a.tenant_id = me.tenant_id and a.user_id = me.uid and a.day = v_today and a.status <> 'rejected';

  v_out := jsonb_build_object(
    'ok', true, 'enabled', s.enabled, 'configured', true, 'is_admin', me.is_admin, 'tracked', v_trk,
    'name', app.att_name(me.tenant_id, me.uid),
    'now', to_char(v_now at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'today', to_char(v_today, 'YYYY-MM-DD'),
    'work', jsonb_build_object('start', to_char(s.work_start, 'HH24:MI'), 'grace', s.grace_min, 'open', to_char(s.open_from, 'HH24:MI')),
    'approver', s.approver, 'phone', v_phone, 'office', v_office, 'net', v_net,
    'off', (extract(isodow from v_today)::smallint = any (
              case when jsonb_typeof(s.off_dows->(me.uid::text)) = 'array'
                   then coalesce((select array_agg(e.v::smallint) from jsonb_array_elements_text(s.off_dows->(me.uid::text)) e(v)), '{}'::smallint[])
                   else s.default_off end)),
    'day', case when r.status is null then null else jsonb_build_object(
             'status', r.status, 'source', r.source,
             'at', to_char(r.checkin_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
             'hm', to_char(r.checkin_at at time zone 'Africa/Cairo', 'HH24:MI'),
             'late_min', greatest(0, floor(extract(epoch from ((r.checkin_at at time zone 'Africa/Cairo')::time - s.work_start)) / 60))::int,
             'on_time', (r.checkin_at at time zone 'Africa/Cairo')::time < s.work_start + make_interval(mins => s.grace_min + 1)) end);
  if v_trk then
    v_out := v_out || jsonb_build_object('month', app.att_month(me.tenant_id, me.uid, v_m0, v_today, v_now));
  end if;
  if me.is_admin then
    v_out := v_out || jsonb_build_object('pend', jsonb_build_object(
      'devices', (select count(*) from public.att_devices d where d.tenant_id = me.tenant_id and d.status = 'pending'),
      'days',    (select count(*) from public.att_days a where a.tenant_id = me.tenant_id and a.status = 'pending' and a.day >= v_today - 14)));
  end if;
  return v_out;
end
$fn$;

-- ## تسجيل الحضور — من الموبايل المعتمد بس، والوقت وقت السيرفر
create or replace function public.att_checkin(p_token text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'app', 'pg_temp'
as $fn$
declare
  me      record;
  s       public.att_settings%rowtype;
  ip      record;
  v_now   timestamptz := now();
  v_today date := (now() at time zone 'Africa/Cairo')::date;
  v_hash  text := app.att_hash(p_token);
  v_dev   public.att_devices%rowtype;
  v_row   public.att_days%rowtype;
  v_st    text;
  v_fresh boolean;
begin
  select * into me from app.wh_me();
  if me.uid is null then return jsonb_build_object('ok', false, 'error', 'no_user'); end if;
  select * into s from public.att_settings a where a.tenant_id = me.tenant_id;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_configured'); end if;
  if not s.enabled and not me.is_admin then return jsonb_build_object('ok', false, 'error', 'disabled'); end if;
  if not (s.tracked ? (me.uid::text)) and not me.is_admin then return jsonb_build_object('ok', false, 'error', 'not_tracked'); end if;

  select * into v_dev from public.att_devices d
   where d.tenant_id = me.tenant_id and d.kind = 'phone' and d.user_id = me.uid and d.token_hash = v_hash and d.status = 'approved';
  if not found then return jsonb_build_object('ok', false, 'error', 'device'); end if;

  select * into v_row from public.att_days a
   where a.tenant_id = me.tenant_id and a.user_id = me.uid and a.day = v_today;
  if found and v_row.status <> 'rejected' then
    return jsonb_build_object('ok', true, 'already', true, 'status', v_row.status,
                              'hm', to_char(v_row.checkin_at at time zone 'Africa/Cairo', 'HH24:MI'));
  end if;

  if (v_now at time zone 'Africa/Cairo')::time < s.open_from then
    return jsonb_build_object('ok', false, 'error', 'too_early', 'open', to_char(s.open_from, 'HH24:MI'));
  end if;

  select * into ip from app.att_ip();
  v_fresh := exists (select 1 from public.att_net n where n.tenant_id = me.tenant_id
                        and n.last_seen >= v_now - make_interval(mins => s.fresh_min));
  if ip.ip_key is null or not v_fresh then
    v_st := 'pending';        -- مفيش جهاز شركة فاتح (أو الـIP مش معروف): الوقت بيتحفظ وبيتأكد بعدين
  elsif exists (select 1 from public.att_net n where n.tenant_id = me.tenant_id and n.ip_key = ip.ip_key
                  and n.last_seen >= v_now - make_interval(mins => s.fresh_min)) then
    v_st := 'ok';
  else
    return jsonb_build_object('ok', false, 'error', 'other_net');   -- جهاز شركة فاتح والموبايل على نت تاني
  end if;

  insert into public.att_days (tenant_id, user_id, day, checkin_at, status, source, ip_key, device_id)
  values (me.tenant_id, me.uid, v_today, v_now, v_st, 'phone', ip.ip_key, v_dev.id)
  on conflict (tenant_id, user_id, day) do update
     set checkin_at = excluded.checkin_at, status = excluded.status, source = 'phone', ip_key = excluded.ip_key, device_id = excluded.device_id,
         decided_at = null, decided_by_name = null, note = null
   where public.att_days.status = 'rejected';

  update public.att_devices set last_seen_at = v_now, last_ip = ip.ip_key where id = v_dev.id;

  return jsonb_build_object('ok', true, 'status', v_st,
    'hm', to_char(v_now at time zone 'Africa/Cairo', 'HH24:MI'),
    'late_min', greatest(0, floor(extract(epoch from ((v_now at time zone 'Africa/Cairo')::time - s.work_start)) / 60))::int,
    'on_time', (v_now at time zone 'Africa/Cairo')::time < s.work_start + make_interval(mins => s.grace_min + 1));
end
$fn$;

-- ## إشارة جهاز الشركة: «نت الشركة دلوقتي» + تأكيد اللي مستني من نفس الـIP
create or replace function public.att_beacon(p_token text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'app', 'pg_temp'
as $fn$
declare
  me      record;
  ip      record;
  v_now   timestamptz := now();
  v_today date := (now() at time zone 'Africa/Cairo')::date;
  v_dev   uuid;
begin
  select * into me from app.wh_me();
  if me.uid is null then return jsonb_build_object('ok', false, 'error', 'no_user'); end if;
  select d.id into v_dev from public.att_devices d
   where d.tenant_id = me.tenant_id and d.kind = 'office' and d.token_hash = app.att_hash(p_token) and d.status = 'approved';
  if v_dev is null then return jsonb_build_object('ok', false, 'error', 'not_office'); end if;
  select * into ip from app.att_ip();
  if ip.ip_key is null then return jsonb_build_object('ok', true, 'ip', false); end if;

  insert into public.att_net (tenant_id, day, ip_key, device_id)
  values (me.tenant_id, v_today, ip.ip_key, v_dev)
  on conflict (tenant_id, day, ip_key) do update set last_seen = v_now, hits = public.att_net.hits + 1, device_id = excluded.device_id;

  update public.att_devices set last_seen_at = v_now, last_ip = ip.ip_key where id = v_dev;

  update public.att_days set status = 'ok', decided_at = v_now, decided_by_name = 'تلقائي — جهاز شركة فتح على نفس النت'
   where tenant_id = me.tenant_id and day = v_today and status = 'pending' and ip_key = ip.ip_key;

  return jsonb_build_object('ok', true);
end
$fn$;

-- ## طلب اعتماد الجهاز ده (موبايل الموظف · جهاز شركة) — الأدمن طلبه بيتعتمد على طول
create or replace function public.att_device_request(p_kind text, p_token text, p_label text default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'app', 'pg_temp'
as $fn$
declare
  me     record;
  s      public.att_settings%rowtype;
  ip     record;
  v_hash text := app.att_hash(p_token);
  v_old  public.att_devices%rowtype;
  v_st   text;
  v_ua   text;
begin
  select * into me from app.wh_me();
  if me.uid is null then return jsonb_build_object('ok', false, 'error', 'no_user'); end if;
  select * into s from public.att_settings a where a.tenant_id = me.tenant_id;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_configured'); end if;
  if not s.enabled and not me.is_admin then return jsonb_build_object('ok', false, 'error', 'disabled'); end if;
  begin
    v_ua := nullif(left(btrim(coalesce(nullif(current_setting('request.headers', true), '')::jsonb->>'user-agent', '')), 240), '');
  exception when others then
    v_ua := null;
  end;
  if p_kind is null or p_kind not in ('phone', 'office') then return jsonb_build_object('ok', false, 'error', 'bad_kind'); end if;
  if v_hash is null then return jsonb_build_object('ok', false, 'error', 'bad_token'); end if;

  select * into v_old from public.att_devices d where d.tenant_id = me.tenant_id and d.token_hash = v_hash;
  if found then
    if v_old.kind = p_kind and (p_kind = 'office' or v_old.user_id = me.uid) and v_old.status <> 'revoked' then
      return jsonb_build_object('ok', true, 'status', v_old.status, 'same', true);
    end if;
    return jsonb_build_object('ok', false, 'error', 'token_used');   -- الواجهة بتعمل توكن جديد وتطلب تاني
  end if;
  if (select count(*) from public.att_devices d where d.tenant_id = me.tenant_id and d.user_id = me.uid
        and d.requested_at > now() - interval '1 day') >= 6 then
    return jsonb_build_object('ok', false, 'error', 'too_many');
  end if;

  select * into ip from app.att_ip();
  v_st := case when me.is_admin then 'approved' else 'pending' end;
  if p_kind = 'phone' then
    -- طلب جديد بيلغي طلباته المعلّقة · واعتماد موبايل جديد بيلغي القديم (موبايل واحد لكل موظف)
    update public.att_devices set status = 'revoked', decided_at = now(), decided_by_name = 'طلب أحدث'
     where tenant_id = me.tenant_id and user_id = me.uid and kind = 'phone'
       and (status = 'pending' or (v_st = 'approved' and status = 'approved'));
  end if;
  insert into public.att_devices (tenant_id, user_id, kind, token_hash, label, ua, status, requested_ip, decided_at, decided_by_name)
  values (me.tenant_id, me.uid, p_kind, v_hash, nullif(left(btrim(coalesce(p_label, '')), 160), ''), v_ua, v_st, ip.ip_key,
          case when v_st = 'approved' then now() end, case when v_st = 'approved' then me.name end);
  return jsonb_build_object('ok', true, 'status', v_st);
end
$fn$;

-- ## اعتماد/رفض/إلغاء جهاز — الأدمن بس
create or replace function public.att_device_decide(p_id uuid, p_action text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'app', 'pg_temp'
as $fn$
declare
  me  record;
  d   public.att_devices%rowtype;
begin
  select * into me from app.wh_me();
  if me.uid is null or not me.is_admin then return jsonb_build_object('ok', false, 'error', 'admin_only'); end if;
  select * into d from public.att_devices x where x.id = p_id and x.tenant_id = me.tenant_id;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if p_action = 'approve' then
    if d.status <> 'pending' then return jsonb_build_object('ok', false, 'error', 'not_pending'); end if;
    if d.kind = 'phone' then
      update public.att_devices set status = 'revoked', decided_at = now(), decided_by_name = me.name
       where tenant_id = me.tenant_id and user_id = d.user_id and kind = 'phone' and status = 'approved' and id <> d.id;
    end if;
    update public.att_devices set status = 'approved', decided_at = now(), decided_by_name = me.name where id = d.id;
  elsif p_action in ('reject', 'revoke') then
    if d.status = 'revoked' then return jsonb_build_object('ok', true, 'status', 'revoked'); end if;
    update public.att_devices set status = 'revoked', decided_at = now(), decided_by_name = me.name where id = d.id;
  else
    return jsonb_build_object('ok', false, 'error', 'bad_action');
  end if;
  return jsonb_build_object('ok', true, 'status', case when p_action = 'approve' then 'approved' else 'revoked' end);
end
$fn$;

-- ## لوحة الأدمن: النهارده · اللي مستني · الأجهزة · الشهر
create or replace function public.att_manage(p_month integer default 0)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public', 'app', 'pg_temp'
as $fn$
declare
  me      record;
  s       public.att_settings%rowtype;
  ip      record;
  v_now   timestamptz := now();
  v_today date := (now() at time zone 'Africa/Cairo')::date;
  v_m0    date := (date_trunc('month', now() at time zone 'Africa/Cairo')
                   - make_interval(months => least(greatest(coalesce(p_month, 0), 0), 12)))::date;   -- 0 = الشهر ده · 1 = اللي فات
begin
  select * into me from app.wh_me();
  if me.uid is null or not me.is_admin then return jsonb_build_object('ok', false, 'error', 'admin_only'); end if;
  select * into s from public.att_settings a where a.tenant_id = me.tenant_id;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_configured'); end if;
  select * into ip from app.att_ip();
  return jsonb_build_object(
    'ok', true, 'enabled', s.enabled, 'started_on', to_char(s.started_on, 'YYYY-MM-DD'),
    'month', to_char(v_m0, 'YYYY-MM-DD'), 'week_bonus', s.week_bonus, 'excuse_max', s.excuse_max, 'free_lates', s.free_lates,
    'today', to_char(v_today, 'YYYY-MM-DD'),
    'now', to_char(v_now at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'work', jsonb_build_object('start', to_char(s.work_start, 'HH24:MI'), 'grace', s.grace_min),
    'net', jsonb_build_object(
      'fresh', exists (select 1 from public.att_net n where n.tenant_id = me.tenant_id and n.last_seen >= v_now - make_interval(mins => s.fresh_min)),
      'mine',  exists (select 1 from public.att_net n where n.tenant_id = me.tenant_id and n.ip_key = ip.ip_key
                          and n.last_seen >= v_now - make_interval(mins => s.fresh_min)),
      'last',  (select to_char(max(n.last_seen) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') from public.att_net n where n.tenant_id = me.tenant_id),
      'ips_today', (select count(*) from public.att_net n where n.tenant_id = me.tenant_id and n.day = v_today),
      'ip', ip.ip_key, 'src', ip.src),
    'users', coalesce((select jsonb_agg(jsonb_build_object('id', up.id, 'name', app.att_name(me.tenant_id, up.id), 'admin', up.role = 'admin',
                         'tracked', s.tracked ? (up.id::text)) order by up.created_at)
                         from public.user_profiles up where up.tenant_id = me.tenant_id and coalesce(up.active, true)), '[]'::jsonb),
    'rows', coalesce((select jsonb_agg(jsonb_build_object(
                'id', up.id, 'name', app.att_name(me.tenant_id, up.id),
                'phone', coalesce((select d.status from public.att_devices d where d.tenant_id = me.tenant_id and d.user_id = up.id and d.kind = 'phone'
                                     and d.status in ('approved', 'pending') order by (d.status = 'approved') desc, d.requested_at desc limit 1), 'none'),
                'day', (select jsonb_build_object('status', a.status, 'source', a.source, 'hm', to_char(a.checkin_at at time zone 'Africa/Cairo', 'HH24:MI'),
                          'by', a.decided_by_name, 'note', a.note) from public.att_days a
                         where a.tenant_id = me.tenant_id and a.user_id = up.id and a.day = v_today and a.status <> 'rejected'),
                'excuse', exists (select 1 from public.att_marks m where m.tenant_id = me.tenant_id and m.user_id = up.id and m.day = v_today and m.kind = 'excuse' and m.cancelled_at is null),
                'leave',  exists (select 1 from public.att_marks m where m.tenant_id = me.tenant_id and m.user_id = up.id and m.day = v_today and m.kind = 'leave' and m.cancelled_at is null),
                'month', app.att_month(me.tenant_id, up.id, v_m0, v_today, v_now)) order by up.created_at)
              from public.user_profiles up
             where up.tenant_id = me.tenant_id and coalesce(up.active, true) and s.tracked ? (up.id::text)), '[]'::jsonb),
    'pending', coalesce((select jsonb_agg(jsonb_build_object('user_id', a.user_id, 'name', app.att_name(me.tenant_id, a.user_id),
                  'day', to_char(a.day, 'YYYY-MM-DD'), 'hm', to_char(a.checkin_at at time zone 'Africa/Cairo', 'HH24:MI'),
                  'seen', exists (select 1 from public.att_net n where n.tenant_id = me.tenant_id and n.day = a.day and n.ip_key = a.ip_key)) order by a.checkin_at)
                from public.att_days a where a.tenant_id = me.tenant_id and a.status = 'pending' and a.day >= v_today - 14), '[]'::jsonb),
    'devices', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'user_id', d.user_id, 'name', app.att_name(me.tenant_id, d.user_id),
                  'kind', d.kind, 'status', d.status, 'label', d.label, 'ua', d.ua,
                  'at', to_char(d.requested_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
                  'seen', to_char(d.last_seen_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
                  'on_net', exists (select 1 from public.att_net n where n.tenant_id = me.tenant_id and n.ip_key = d.requested_ip
                                       and n.day >= (d.requested_at at time zone 'Africa/Cairo')::date - 1))
                  order by (d.status = 'pending') desc, d.kind, d.requested_at desc)
                from public.att_devices d where d.tenant_id = me.tenant_id and d.status in ('pending', 'approved')), '[]'::jsonb));
end
$fn$;

-- ## تعديل يوم موظف — الأدمن بس: حضور يدوي · تأكيد/رفض المستني · إذن · إجازة · إلغاء العلامة
create or replace function public.att_day_set(p_user uuid, p_day date, p_action text, p_time text default null, p_note text default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'app', 'pg_temp'
as $fn$
declare
  me      record;
  s       public.att_settings%rowtype;
  v_today date := (now() at time zone 'Africa/Cairo')::date;
  v_at    timestamptz;
  v_note  text := nullif(left(btrim(coalesce(p_note, '')), 200), '');
  v_kind  text;
  n       integer;
begin
  select * into me from app.wh_me();
  if me.uid is null or not me.is_admin then return jsonb_build_object('ok', false, 'error', 'admin_only'); end if;
  select * into s from public.att_settings a where a.tenant_id = me.tenant_id;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_configured'); end if;
  if p_user is null or not exists (select 1 from public.user_profiles up where up.id = p_user and up.tenant_id = me.tenant_id) then
    return jsonb_build_object('ok', false, 'error', 'bad_user');
  end if;
  if p_day is null or p_day < v_today - 45 or p_day > v_today + 45 then return jsonb_build_object('ok', false, 'error', 'bad_day'); end if;

  if p_action = 'manual' then
    if p_day > v_today then return jsonb_build_object('ok', false, 'error', 'future'); end if;
    if p_time is null or p_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then return jsonb_build_object('ok', false, 'error', 'bad_time'); end if;
    v_at := ((p_day::text || ' ' || p_time)::timestamp at time zone 'Africa/Cairo');
    if v_at > now() + interval '2 minutes' then return jsonb_build_object('ok', false, 'error', 'future'); end if;
    insert into public.att_days (tenant_id, user_id, day, checkin_at, status, source, decided_at, decided_by_name, note)
    values (me.tenant_id, p_user, p_day, v_at, 'manual', 'manual', now(), me.name, v_note)
    on conflict (tenant_id, user_id, day) do update
       set checkin_at = excluded.checkin_at, status = 'manual', source = 'manual', decided_at = now(), decided_by_name = me.name, note = excluded.note;
  elsif p_action in ('confirm', 'reject') then
    update public.att_days set status = case when p_action = 'confirm' then 'ok' else 'rejected' end,
           decided_at = now(), decided_by_name = me.name, note = coalesce(v_note, note)
     where tenant_id = me.tenant_id and user_id = p_user and day = p_day
       and (status = 'pending' or (p_action = 'reject' and status in ('ok', 'manual')));
    get diagnostics n = row_count;
    if n = 0 then return jsonb_build_object('ok', false, 'error', 'no_row'); end if;
  elsif p_action in ('excuse', 'leave') then
    if exists (select 1 from public.att_marks m where m.tenant_id = me.tenant_id and m.user_id = p_user and m.day = p_day
                  and m.kind = p_action and m.cancelled_at is null) then
      return jsonb_build_object('ok', true, 'same', true);
    end if;
    if p_action = 'excuse' and (select count(*) from public.att_marks m where m.tenant_id = me.tenant_id and m.user_id = p_user
          and m.kind = 'excuse' and m.cancelled_at is null
          and m.day >= date_trunc('month', p_day)::date and m.day < (date_trunc('month', p_day) + interval '1 month')::date) >= s.excuse_max then
      return jsonb_build_object('ok', false, 'error', 'excuse_limit', 'max', s.excuse_max);
    end if;
    insert into public.att_marks (tenant_id, user_id, day, kind, note, by_name) values (me.tenant_id, p_user, p_day, p_action, v_note, me.name);
  elsif p_action in ('unexcuse', 'unleave') then
    v_kind := case when p_action = 'unexcuse' then 'excuse' else 'leave' end;
    update public.att_marks set cancelled_at = now(), cancelled_by_name = me.name
     where tenant_id = me.tenant_id and user_id = p_user and day = p_day and kind = v_kind and cancelled_at is null;
  else
    return jsonb_build_object('ok', false, 'error', 'bad_action');
  end if;
  return jsonb_build_object('ok', true);
end
$fn$;

-- ## إعدادات — الأدمن بس: فتح/قفل للفريق · مين بيتحسب عليه الحضور
create or replace function public.att_config_set(p_key text, p_user uuid default null, p_on boolean default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'app', 'pg_temp'
as $fn$
declare
  me      record;
  v_today date := (now() at time zone 'Africa/Cairo')::date;
begin
  select * into me from app.wh_me();
  if me.uid is null or not me.is_admin then return jsonb_build_object('ok', false, 'error', 'admin_only'); end if;
  if not exists (select 1 from public.att_settings a where a.tenant_id = me.tenant_id) then
    return jsonb_build_object('ok', false, 'error', 'not_configured');
  end if;
  if p_key = 'enabled' then
    update public.att_settings
       set enabled = coalesce(p_on, false),
           started_on = case when coalesce(p_on, false) and started_on is null then v_today else started_on end,
           updated_at = now(), updated_by_name = me.name
     where tenant_id = me.tenant_id;
  elsif p_key = 'tracked' then
    if p_user is null or not exists (select 1 from public.user_profiles up where up.id = p_user and up.tenant_id = me.tenant_id) then
      return jsonb_build_object('ok', false, 'error', 'bad_user');
    end if;
    update public.att_settings
       set tracked = case when coalesce(p_on, false)
                          then case when tracked ? (p_user::text) then tracked
                                    else tracked || jsonb_build_object(p_user::text, to_char(v_today, 'YYYY-MM-DD')) end
                          else tracked - (p_user::text) end,
           updated_at = now(), updated_by_name = me.name
     where tenant_id = me.tenant_id;
  else
    return jsonb_build_object('ok', false, 'error', 'bad_key');
  end if;
  return jsonb_build_object('ok', true);
end
$fn$;

-- ## صلاحيات الدوال (anon ممنوح صراحةً من Supabase — لازم يتشال بالاسم)
revoke all on function public.att_board(text), public.att_checkin(text), public.att_beacon(text),
  public.att_device_request(text, text, text), public.att_device_decide(uuid, text), public.att_manage(integer),
  public.att_day_set(uuid, date, text, text, text), public.att_config_set(text, uuid, boolean) from public, anon;

-- ##
grant execute on function public.att_board(text), public.att_checkin(text), public.att_beacon(text),
  public.att_device_request(text, text, text), public.att_device_decide(uuid, text), public.att_manage(integer),
  public.att_day_set(uuid, date, text, text, text), public.att_config_set(text, uuid, boolean) to authenticated, service_role;

-- ##
revoke all on function app.att_ip(), app.att_name(uuid, uuid), app.att_hash(text),
  app.att_month(uuid, uuid, date, date, timestamptz) from public, anon, authenticated;

-- ##
notify pgrst, 'reload schema';
