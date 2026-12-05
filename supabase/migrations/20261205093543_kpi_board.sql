-- kpi_board — شاشة الصبح: البونص الجماعي + أرقام الموظف (v93 · 5 ديسمبر 2026 — طلب المالك)
--
-- ✅ اتطبّق على الحي 5 ديسمبر 2026 09:35 UTC (11:35 القاهرة) بموافقة المالك («طبق يا صاحبي») — version 20261205093543.
--    اتجرّب بترانزاكشن راجعة الأول (5 ديسمبر ~00:55 القاهرة). اللي اتطبّق = الملف من «-- ## الجدول» لآخره بالحرف
--    (الهيدر ده مش جزء منه) — وبعد التطبيق md5(prosrc) للتلات دوال = الملف.
--
-- إضافات بس: جدول إعدادات + 3 دوال. مفيش تعديل على أي جدول موجود · مفيش تريجر · مفيش DROP · مفيش FK (درس 59).
-- قراية بس من: orders · wa_messages · jt_issues · jt_issue_log · user_profiles · ai_settings.
--
-- الرجوع (سطر واحد — الواجهة بتسكت لو الدالة رجّعت enabled=false):
--   update public.kpi_settings set enabled = false;
-- والقفل الكامل: revoke execute on function public.kpi_board() from authenticated;
--
-- 🔴 التعريفات (مصدر واحد — أي تغيير هنا يتقال للمالك، دي أرقام بيتحاسب عليها الناس):
--   • نسبة تسليم الفريق = نفس `rev_rates` بالحرف: بتاريخ الأوردر (شهر القاهرة) · delivered ÷ (delivered + returned%).
--     «في الطريق» (للعرض بس — مش في النسبة) = ليه بوليصة وشركة الشحن مسحته ولسه مااتحسمش.
--   • سرعة الرد: «دور» = أول رسالة عميل بعد آخر رد (موظف أو بوت) في المحادثة. الدور بيتحسب لو بدأ في وقت الشغل
--     (مش يوم البوت شغّال فيه كله — الجمعة · من work_start لحد 10 دقايق قبل معاد البوت). «اترد عليه» = أول رد موظف
--     خلال 10 دقايق من أول رسالة. مستبعد: أول رد من الأدمن · البوت رد خلال 10 دقايق · كلام شكر/تمام بس (مش محتاج رد) · لسه ماعدّاش 10 دقايق.
--   • إنقاذ الاستثناءات: الشحنة اللي أول استثناء ليها في الشهر · اتسلمت ÷ (اتسلمت + رجعت/راجعة). المفتوحة برّه المقام.
--     شرط التعامل: استثناء وصل في الوردية (work_start → ساعة قبل معاد البوت) = أول حفظة عليه خلال 60 دقيقة ·
--     برّه الوردية = قبل معاد البوت في أول يوم شغل بعده.

-- ## الجدول
create table if not exists public.kpi_settings (
  tenant_id       uuid primary key,
  enabled         boolean not null default false,      -- الموظفين يشوفوا الشاشة؟ (الأدمن شايفها دايماً)
  trial           boolean not null default true,       -- «شهر تجربة» — أرقام بس من غير صرف
  work_start      time    not null default '11:00',
  team_tiers      jsonb   not null default '[{"rate":78,"amount":500},{"rate":80,"amount":1000},{"rate":85,"amount":2000}]'::jsonb,
  reply_tiers     jsonb   not null default '[{"rate":75,"amount":300},{"rate":85,"amount":600},{"rate":95,"amount":1000}]'::jsonb,
  rescue_tiers    jsonb   not null default '[{"rate":43,"amount":300},{"rate":46,"amount":600},{"rate":50,"amount":1000}]'::jsonb,
  rescue_handle_min numeric not null default 90,       -- شرط مكافأة الإنقاذ: % التعامل في ساعة
  reply_users     uuid[]  not null default '{}',       -- مين بيشارك في مكافأة الرد (بتتقسم عليهم)
  rescue_users    uuid[]  not null default '{}',
  display_names   jsonb   not null default '{}'::jsonb, -- {"<user id>": "الاسم اللي بيظهر في الشاشة"} — غير كده full_name
  updated_at      timestamptz not null default now(),
  updated_by_name text
);

-- ## RLS — من غير سياسات: القراية والكتابة من الدوال DEFINER بس
alter table public.kpi_settings enable row level security;

-- ## الصلاحيات على الجدول
revoke all on table public.kpi_settings from anon, authenticated;

-- ## البيانات — 3ataba (مقفولة على الموظفين لحد ما الأدمن يفتحها)
insert into public.kpi_settings (tenant_id, reply_users, rescue_users, display_names)
select t.id,
  coalesce((select array_agg(up.id order by up.full_name) from public.user_profiles up
             where up.tenant_id = t.id and up.full_name in ('ebrahim', 'MohamedAshraf')), '{}'),
  coalesce((select array_agg(up.id) from public.user_profiles up
             where up.tenant_id = t.id and up.full_name = 'MohamedAshraf'), '{}'),
  coalesce((select jsonb_object_agg(up.id::text, case up.full_name when 'ebrahim' then 'إبراهيم'
                                                   when 'MohamedAshraf' then 'محمد أشرف' else 'شيكو' end)
              from public.user_profiles up
             where up.tenant_id = t.id and up.full_name in ('ebrahim', 'MohamedAshraf', 'shekoz')), '{}'::jsonb)
from public.tenants t
where t.slug = '3ataba'
on conflict (tenant_id) do nothing;

-- ## كلام مش محتاج رد (شكر · تمام · تحية)
-- 🔴 نفس التطبيع والقايمة بتاعة app.wa_esc_reopen بالحرف — لو واحدة اتغيّرت التانية تتغيّر معاها.
-- الفرق الوحيد: نص أطول من 48 حرف (بعد التطبيع) مش «شكر» — الـregex بطيئة على النص الطويل (اتقاس: 367ms على ~900 دور).
create or replace function app.kpi_closing_text(p text)
returns boolean
language sql
immutable
set search_path to 'public', 'app', 'pg_temp'
as $fn$
  select length(t) <= 3 or (length(t) <= 48 and t ~ '^(شكرا|شكرن|شكر|متشكر|متشكره|متشكرة|متشكرين|مشكور|مشكوره|مشكورة|تسلم|تسلمي|تسلمى|تسلمو|تسلموا|يسلمو|يسلموا|تمام|ماشي|ماشى|اوك|أوك|اوكي|اوكى|اوكيه|ok|okay|okk|حاضر|الحمدلله|جزاكاللهخيرا|جزاكاللهخير|ربنايخليك|اللهيسلمك|صباحالخير|صباحالنور|مساءالخير|مساءالنور|مسالخير|مساالخير|السلامعليكم|وعليكمالسلام|جدا|جزيلا|ليك|ليكي|ليكى|لحضرتك|يافندم|فندم|كتير|خالص|اوي|قوي|حبيبي|حبيبى|ياباشا|باشا|الف|ألف|thanks|thank|thx|you|good|nice|ياغالي|اللهفيك|فيك|ربنايكرمك|اللهيكرمك|يكرمك|ميرسي|مرسي|merci|ايدك|ايديك|بالتوفيق|يارب|انشاءالله|انشالله|انشاالله|خلاص|كده|كدا|حبيبتي|حبيبتى|ياحبيبي|ياحبيبتي|منور|منوره|نورت|ربنايسعدك|اللهيسعدك|يسعدك|وصل|وصلت|وصلني|وصلتني|استلمت|استلمته|استلمتها|اتسلم|اتسلمت)+$')
    from (select regexp_replace(replace(lower(coalesce(p, '')), 'ـ', ''), '[^ء-يa-z0-9٠-٩]', '', 'g') as t) x
$fn$;

-- ## اللوحة
create or replace function public.kpi_board()
returns jsonb
language plpgsql
stable security definer
set search_path to 'public', 'app', 'pg_temp'
as $fn$
declare
  me          record;
  s           public.kpi_settings%rowtype;
  v_now       timestamptz := now();
  v_today     date := (now() at time zone 'Africa/Cairo')::date;
  v_m0        date := date_trunc('month', now() at time zone 'Africa/Cairo')::date;
  v_p0        date := (date_trunc('month', now() at time zone 'Africa/Cairo') - interval '1 month')::date;
  v_cur_ts    timestamptz;
  v_prev_ts   timestamptz;
  v_next_ts   timestamptz;
  v_bot       time;
  v_full      smallint[];
  v_reply_on  boolean;
  v_rescue_on boolean;
  v_team      jsonb;
  v_yday      jsonb;
  v_reply     jsonb;
  v_rescue    jsonb;
  v_handle    jsonb;
  v_out       jsonb;
begin
  select * into me from app.wh_me();
  if me.uid is null then return null; end if;

  select * into s from public.kpi_settings ks where ks.tenant_id = me.tenant_id;
  if not found then
    return jsonb_build_object('ok', true, 'enabled', false, 'configured', false, 'is_admin', me.is_admin);
  end if;
  -- الموظف مايشوفش حاجة لحد ما الأدمن يفتحها
  if not s.enabled and not me.is_admin then
    return jsonb_build_object('ok', true, 'enabled', false, 'configured', true, 'is_admin', false);
  end if;

  v_cur_ts  := (v_m0::timestamp at time zone 'Africa/Cairo');
  v_prev_ts := (v_p0::timestamp at time zone 'Africa/Cairo');
  v_next_ts := ((v_m0 + interval '1 month')::timestamp at time zone 'Africa/Cairo');

  -- معاد البوت = نهاية وقت رد الموظفين · الأيام اللي البوت شغّال فيها كلها (الجمعة) برّه الحساب
  select a.schedule_start, a.schedule_full_dows into v_bot, v_full
    from public.ai_settings a where a.tenant_id = me.tenant_id;
  v_bot  := coalesce(v_bot, time '19:00');
  v_full := coalesce(v_full, array[5]::smallint[]);

  v_reply_on  := me.is_admin or me.uid = any (s.reply_users);
  v_rescue_on := me.is_admin or me.uid = any (s.rescue_users);

  -- ── الفريق: نسبة التسليم (= rev_rates) للشهر الحالي واللي قبله ──
  select jsonb_object_agg(mo.k, jsonb_build_object(
           'start', to_char(mo.m0, 'YYYY-MM-DD'),
           'delivered', coalesce(a.d, 0), 'returned', coalesce(a.r, 0), 'open', coalesce(a.op, 0)))
    into v_team
    from (values ('cur', v_m0), ('prev', v_p0)) mo(k, m0)
    left join (
      select case when o.created_at >= v_cur_ts then 'cur' else 'prev' end as k,
        count(*) filter (where lower(o.status) = 'delivered') as d,
        count(*) filter (where o.status ilike 'returned%') as r,
        -- «في الطريق» = شركة الشحن استلمته فعلاً (ليه مسح) ولسه مااتحسمش. بوليصة اتعملت ومحدش استلمها مش «في الطريق»
        -- (اتقاس 5 ديسمبر: 56 من 61 «مفتوح» في نوفمبر بوالص عمرها ما اتمسحت).
        count(*) filter (where o.tracking_no is not null and o.carrier_status_at is not null and o.status not ilike 'returned%'
                           and lower(o.status) not in ('delivered', 'cancelled', 'canceled', 'pending', 'confirmed')) as op
      from public.orders o
      where o.tenant_id = me.tenant_id and o.created_at >= v_prev_ts and o.created_at < v_next_ts
      group by 1
    ) a on a.k = mo.k;

  -- امبارح: اللي آخر مسح ليه من شركة الشحن كان امبارح
  select jsonb_build_object(
      'delivered', count(*) filter (where lower(o.status) = 'delivered'),
      'returned',  count(*) filter (where o.status ilike 'returned%'))
    into v_yday
    from public.orders o
   where o.tenant_id = me.tenant_id
     and o.created_at >= v_now - interval '75 days'
     and o.carrier_status_at >= ((v_today - 1)::timestamp at time zone 'Africa/Cairo')
     and o.carrier_status_at <  (v_today::timestamp at time zone 'Africa/Cairo');

  -- ── سرعة الرد على الواتساب (الشهر الحالي) ──
  if v_reply_on then
    with ev as (
      select m.conversation_id, m.created_at as at, m.id, m.sent_by, m.body,
        case when m.direction = 'in' and coalesce(m.type, 'text') not in ('button', 'reaction', 'sticker', 'unsupported') then 'in'
             when m.direction = 'out' and m.sent_by is not null then 'staff'
             when m.direction = 'out' and m.sent_by is null and m.sent_by_name like '🤖%' then 'bot' end as k
      from public.wa_messages m
      where m.tenant_id = me.tenant_id and m.created_at >= v_cur_ts - interval '2 days'
    ), g as (
      select ev.*, count(*) filter (where ev.k <> 'in') over (partition by ev.conversation_id order by ev.at, ev.id) as grp
      from ev where ev.k is not null
    ), turns as (
      select g.conversation_id, g.grp, min(g.at) as t0,
        string_agg(coalesce(g.body, ''), ' ' order by g.at) as txt,
        bool_or(coalesce(btrim(g.body), '') = '') as has_media
      from g where g.k = 'in' group by 1, 2
    ), d as (
      select t.t0, t.txt, t.has_media, (t.t0 at time zone 'Africa/Cairo') as lt, r.at as r_at, r.k as r_k,
        coalesce(r.k = 'staff' and r.sent_by in (select up.id from public.user_profiles up
                                                where up.tenant_id = me.tenant_id and up.role = 'admin'), false) as by_admin
      from turns t
      left join g r on r.conversation_id = t.conversation_id and r.grp = t.grp + 1 and r.k <> 'in'
      where t.t0 >= v_cur_ts
    ), c as (
      select d.lt::date as day,
        case when d.by_admin then 'x_admin'
             when d.r_k = 'bot' and d.r_at <= d.t0 + interval '10 minutes' then 'x_bot'
             when not d.has_media and length(d.txt) <= 80 and app.kpi_closing_text(d.txt) then 'x_closing'
             when d.r_at is null and d.t0 > v_now - interval '10 minutes' then 'pending'
             when d.r_k = 'staff' and d.r_at <= d.t0 + interval '10 minutes' then 'hit'
             when d.r_at is null then 'none'
             else 'late' end as cls
      from d
      where not (extract(isodow from d.lt)::smallint = any (v_full))
        and d.lt::time >= s.work_start
        and d.lt::time <  v_bot - interval '10 minutes'
    )
    select jsonb_build_object(
        'start', to_char(v_m0, 'YYYY-MM-DD'),
        'n',    count(*) filter (where cls in ('hit', 'late', 'none')),
        'hit',  count(*) filter (where cls = 'hit'),
        'late', count(*) filter (where cls = 'late'),
        'none', count(*) filter (where cls = 'none'),
        'x_admin', count(*) filter (where cls = 'x_admin'),
        'x_bot',   count(*) filter (where cls = 'x_bot'),
        'x_closing', count(*) filter (where cls = 'x_closing'),
        'today', jsonb_build_object('n', count(*) filter (where day = v_today and cls in ('hit', 'late', 'none')),
                                    'hit', count(*) filter (where day = v_today and cls = 'hit')),
        'yday',  jsonb_build_object('n', count(*) filter (where day = v_today - 1 and cls in ('hit', 'late', 'none')),
                                    'hit', count(*) filter (where day = v_today - 1 and cls = 'hit')))
      into v_reply
      from c;

    v_reply := v_reply || jsonb_build_object(
      'tiers', s.reply_tiers,
      'split', greatest(coalesce(cardinality(s.reply_users), 0), 1),
      'mine',  me.uid = any (s.reply_users),
      'team',  coalesce((select jsonb_agg(coalesce(s.display_names->>(up.id::text), up.full_name) order by up.full_name) from public.user_profiles up
                          where up.id = any (s.reply_users) and up.id <> me.uid), '[]'::jsonb),
      'window', jsonb_build_object('from', to_char(s.work_start, 'HH24:MI'), 'to', to_char(v_bot, 'HH24:MI')));
  end if;

  -- ── إنقاذ الاستثناءات (الشهر الحالي واللي قبله) + شرط التعامل ──
  if v_rescue_on then
    with x as (
      select i.tracking_no, min(i.event_at) as first_at,
        (array_agg(i.outcome order by i.event_at desc))[1] as last_outcome,
        (array_agg(o.status  order by i.event_at desc))[1] as ord_status
      from public.jt_issues i
      left join public.orders o on o.id = i.order_id
      where i.tenant_id = me.tenant_id and i.kind = 'exception'
        and i.event_at >= greatest(app.jt_issues_since(), v_prev_ts - interval '45 days')
      group by 1
    ), y as (
      select case when x.first_at >= v_cur_ts then 'cur' when x.first_at >= v_prev_ts then 'prev' end as mk,
        coalesce(x.last_outcome,
                 case when lower(x.ord_status) = 'delivered' then 'delivered'
                      when x.ord_status ilike 'returned%' then 'returned' end) as oc
      from x
    ), z as (
      select mo.mk, mo.m0,
        count(y.mk) as ships,
        count(*) filter (where y.oc = 'delivered') as d,
        count(*) filter (where y.oc in ('returned', 'returning')) as r,
        count(*) filter (where y.mk is not null and y.oc is null) as op
      from (values ('cur', v_m0), ('prev', v_p0)) mo(mk, m0)
      left join y on y.mk = mo.mk
      group by mo.mk, mo.m0
    )
    select jsonb_object_agg(z.mk, jsonb_build_object('start', to_char(z.m0, 'YYYY-MM-DD'),
             'ships', z.ships, 'delivered', z.d, 'returned', z.r, 'open', z.op))
      into v_rescue
      from z;

    with h as (
      select i.created_at, (i.created_at at time zone 'Africa/Cairo') as lt,
        (select min(l.at) from public.jt_issue_log l where l.issue_id = i.id and l.action = 'save') as first_save
      from public.jt_issues i
      where i.tenant_id = me.tenant_id and i.kind = 'exception'
        and i.event_at >= app.jt_issues_since()
        and i.created_at >= v_cur_ts
    ), hh as (
      select h.*,
        (not (extract(isodow from h.lt)::smallint = any (v_full))
          and h.lt::time >= s.work_start and h.lt::time < v_bot - interval '1 hour') as in_shift,
        -- برّه الوردية: آخر معاد = معاد البوت في أول يوم شغل (النهارده لو لسه قبل بداية الشغل)
        (select ((min(h.lt::date + gs.n) + v_bot)::timestamp at time zone 'Africa/Cairo')
           from generate_series(0, 7) gs(n)
          where not (extract(isodow from h.lt::date + gs.n)::smallint = any (v_full))
            and (gs.n > 0 or h.lt::time < s.work_start)) as due
      from h
    )
    select jsonb_build_object(
        'in_shift', count(*) filter (where in_shift and created_at <= v_now - interval '60 minutes'),
        'in_1h',    count(*) filter (where in_shift and created_at <= v_now - interval '60 minutes'
                                       and first_save <= created_at + interval '60 minutes'),
        'off_due',  count(*) filter (where not in_shift and due <= v_now),
        'off_ok',   count(*) filter (where not in_shift and due <= v_now and first_save <= due),
        'min', s.rescue_handle_min)
      into v_handle
      from hh;

    v_rescue := coalesce(v_rescue, '{}'::jsonb) || jsonb_build_object(
      'handle', v_handle, 'tiers', s.rescue_tiers,
      'mine', me.uid = any (s.rescue_users),
      'team', coalesce((select jsonb_agg(coalesce(s.display_names->>(up.id::text), up.full_name) order by up.full_name) from public.user_profiles up
                         where up.id = any (s.rescue_users) and up.id <> me.uid), '[]'::jsonb));
  end if;

  v_out := jsonb_build_object(
    'ok', true, 'enabled', s.enabled, 'configured', true, 'trial', s.trial,
    'is_admin', me.is_admin, 'name', coalesce(s.display_names->>(me.uid::text), me.name),
    'now', to_char(v_now at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'today', to_char(v_today, 'YYYY-MM-DD'),
    'team', coalesce(v_team, '{}'::jsonb) || jsonb_build_object('yday', v_yday, 'tiers', s.team_tiers));
  if v_reply_on  then v_out := v_out || jsonb_build_object('reply', v_reply);   end if;
  if v_rescue_on then v_out := v_out || jsonb_build_object('rescue', v_rescue); end if;
  return v_out;
end
$fn$;

-- ## فتح/قفل الشاشة للموظفين — الأدمن بس
create or replace function public.kpi_set_enabled(p_on boolean)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'app', 'pg_temp'
as $fn$
declare
  me record;
begin
  select * into me from app.wh_me();
  if me.uid is null or not me.is_admin then
    return jsonb_build_object('ok', false, 'error', 'admin_only');
  end if;
  update public.kpi_settings
     set enabled = coalesce(p_on, false), updated_at = now(), updated_by_name = me.name
   where tenant_id = me.tenant_id;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'not_configured');
  end if;
  return jsonb_build_object('ok', true, 'enabled', coalesce(p_on, false));
end
$fn$;

-- ## صلاحيات الدوال (anon ممنوح صراحةً من Supabase — لازم يتشال بالاسم · درس proacl)
revoke all on function public.kpi_board() from public, anon;

-- ##
grant execute on function public.kpi_board() to authenticated, service_role;

-- ##
revoke all on function public.kpi_set_enabled(boolean) from public, anon;

-- ##
grant execute on function public.kpi_set_enabled(boolean) to authenticated, service_role;

-- ##
revoke all on function app.kpi_closing_text(text) from public, anon, authenticated;

-- ##
notify pgrst, 'reload schema';
