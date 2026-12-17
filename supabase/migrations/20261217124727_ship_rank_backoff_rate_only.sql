-- ship_rank_backoff_rate_only (17 ديسمبر 2026) — سحب «نسبة استلام العميل من شركة الشحن»: backoff + النسبة من غير عدّ + حارس + سقف.
-- ✅ اتطبّق على الحي 17 ديسمبر 2026 14:47 القاهرة (النسخة المسجّلة 20261217124727) بموافقة المالك («اه يلا و لما تخلص قولي عشان ارفع الابديت»)
--    — بعد تجربتين بترانزاكشن راجعة على الحي. الـcron اتشغّل تاني 14:57 والبوابة مانعاه.
--
-- اللي حصل (مقاس من ship_rank_runs و orders.ship_rank_raw — 16/17 ديسمبر):
--   1) 16 ديسمبر بين 11:33 و12:10 القاهرة: بوسطة بقت ترجّع الصف وفيه `deliverySuccessRate` بس — و`deliveredDeliveriesCount`
--      و`returnedDeliveriesCount` = صفر. app.ship_rank_part بتحسب النسبة من العدّ → كل عميل اتكتب «جديد» (53 من 53 أوردر ·
--      الطبيعي 9.3%). 49 منهم بوسطة باعتة لهم نسبة (متخزنة في الخام `bosta_rate`) و4 بس جداد بجد.
--      قبلها (4,038 أوردر من 10 أكتوبر): صفر صف «found» بعدّ صفر · و`bosta_rate` = نسبة العدّ في 2,911 من 2,911 (60 يوم).
--   2) «جديد عند الرقمين يتسأل تاني بعد 30 دقيقة» اشتغلت على كل أوردر → النداءات اتضاعفت (102 في 24 ساعة · السابق 93).
--   3) 17 ديسمبر 03:21: بوسطة `429 errorCode 4029 «You requested to get consignee ranking too many times, try again later»`
--      — على مستوى الأكونت (3 نداءات من IP الداتابيز، منهم رقم عمره ما اتسأل = نفس الرفض) · من غير `Retry-After`.
--   4) الـcron فضل يخبط كل دقيقتين من غير أي backoff: 320 نداء مرفوض لحد ما اتوقف يدوي 14:01 (active=false بموافقة المالك).
--
-- الإصلاح (4 حاجات — المالك وافق على الاتجاه 17 ديسمبر 13:58 «ماشي يلا اعمل كدا»):
--   أ) backoff: app.ship_rank_gate() هي اللي بتقرر الـcron ينادي ولا لأ. بعد أي تشغيل فاشل الانتظار بيتضاعف:
--        rate_limited / auth_*            30 → 60 → 120 → 240 → 360 دقيقة (سقف 6 ساعات)
--        شكل الرد / الحراس (bad_row …)    15 → 30 → 60 → 120 دقيقة
--        أي حاجة تانية (شبكة · 5xx)       2 → 4 → 8 → … → 60 دقيقة
--      يعني وقت الرفض ≤ 5 نداءات في اليوم بدل 720.
--   ب) النسبة من غير عدّ: الصف اللي عدّه صفر/مش موجود ونسبته موجودة = `rate_only` — ship_rank = نسبتهم · ship_rank_n = NULL
--      (مش «جديد»). عدّ صفر من غير نسبة = «جديد» زي الأول · صف من غير عدّ ولا نسبة مفهومة = `bad_row` (مفيش كتابة — زي الأول).
--   ج) حارس على التوزيع جوّه ship_rank_apply_v2 (قبل أي كتابة): «جديد» ≥ 50% أو نسبة 0% ≥ 50% على آخر ≥ 12 أوردر
--      (أو الدفعة لوحدها لو ≥ 8: 75% / 60%) = وقف من غير كتابة (`new_share_spike` / `zero_rate_spike`) → التشغيل ok=false
--      → البانر الأحمر + backoff. الطبيعي: «جديد» 9.3% · نسبة 0% = 6.8%.
--   د) تقليل النداءات: إعادة السؤال بعد 30 دقيقة بقت للي بوسطة ماردّتش عليه خالص بس (اللي ليه نسبة = مش «جديد») ·
--      سقف نداءات في آخر 24 ساعة (`platform_settings.ship_rank_day_cap` — 90: أعلى رقم عدّى بسلام 93) — الزيادة بتستنى
--      وتتبعت دفعة واحدة (≤ 25 أوردر في النداء) مش بتضيع · واختياري: برّه مواعيد الفريق نداء كل N دقيقة
--      (`ship_rank_off_gap_min` — **0 = مقفول** لحد ما المالك يقرر · القياس: 54% من الأوردرات برّه المواعيد = −38% نداءات).
--
-- الواجهة: v95 (`orders/delivery-score.js`) بتعرض النسبة من غير «اتسلّم كام من كام». 🟢 متوافقة الاتجاهين:
--   واجهة قديمة + الداتابيز دي = الصف `rate_only` بيبان «جديد» زي دلوقتي (مفيش أسوأ) · واجهة جديدة + داتابيز قديمة = زي ما هي.
-- الترتيب: الـmigration دي ← EF ship-rank-sync v5 ← (ship_rank_repair_dec16) ← تشغيل الـcron تاني:
--   select cron.alter_job(job_id := (select jobid from cron.job where jobname = 'sahl-ship-rank-sync'), active := true);
-- الرجوع: EF v4 بتنادي ship_rank_apply_v1 (ماتلمستش) · ship_rank_part القديمة في 20261010120000_ship_rank_review_fixes.sql · jt_sync_health في 20261017090000_eo_rate_retire.sql
--   · أمر الـcron القديم في 20261010101000_ship_rank_sync_cron.sql · العمود `detail` والصفين في platform_settings مالهمش أثر لو اتسابوا.
-- 🔴 مفيش أي أمر حذف (درس 53) · مفيش أي نداء لبوسطة من هنا.

set local lock_timeout = '4s';

-- ── 0) سجل التشغيل: تفاصيل (شكل الرد · Retry-After · أرقام الحارس) — من غير أرقام تليفونات ──────────────
alter table public.ship_rank_runs add column if not exists detail jsonb;
comment on column public.ship_rank_runs.detail is
  'تفاصيل التشغيل (ship-rank-sync v5): keys = أسماء حقول أول صف رجع · retry_after/msg لو 429 · guard = أرقام الحارس لو وقّف. من غير أرقام تليفونات.';

insert into public.platform_settings (key, value, description) values
  ('ship_rank_day_cap', '90',
   'سحب نسبة استلام العميل: أقصى عدد نداءات لشركة الشحن في آخر 24 ساعة. الزيادة بتستنى وتتبعت دفعة واحدة. (17 ديسمبر: الرفض بدأ عند 102 · أعلى رقم عدّى بسلام 93)'),
  ('ship_rank_off_gap_min', '0',
   'سحب نسبة استلام العميل: برّه مواعيد الفريق (السبت–الخميس 10:30–19:30) نداء واحد كل كام دقيقة. 0 = مقفول (كل دقيقتين زي المواعيد).')
on conflict (key) do nothing;

-- ── 1) جزء الرقم الواحد: العدّ لو موجود · النسبة لوحدها لو العدّ اختفى · غير كده bad_row ───────────────
create or replace function app.ship_rank_part(p_phone10 text, p_row jsonb)
returns jsonb language plpgsql immutable set search_path = pg_catalog, app
as $$
declare d int; r int; br_raw jsonb; br numeric;
begin
  if p_phone10 is null then return null; end if;
  if p_row is null or jsonb_typeof(p_row) <> 'object' then
    return jsonb_build_object('phone10', p_phone10, 'found', false, 'delivered', 0, 'returned', 0, 'rate', null);
  end if;
  d := app.ship_rank_cnt(p_row -> 'deliveredDeliveriesCount');
  r := app.ship_rank_cnt(p_row -> 'returnedDeliveriesCount');
  br_raw := case when jsonb_typeof(p_row -> 'deliverySuccessRate') = 'number' then p_row -> 'deliverySuccessRate' end;
  br := (br_raw #>> '{}')::numeric;
  -- العدّ موجود = زي الأول بالحرف: النسبة من العدّ نفسه (= معادلتهم — 2,911 من 2,911) و`deliverySuccessRate` بتاعهم جنبها في الخام
  if coalesce(d, 0) + coalesce(r, 0) > 0 then
    d := coalesce(d, 0); r := coalesce(r, 0);
    return jsonb_build_object('phone10', p_phone10, 'found', true, 'delivered', d, 'returned', r,
                              'rate', round(100.0 * d / (d + r), 2), 'bosta_rate', br_raw);
  end if;
  -- (17 ديسمبر) العدّ صفر/مش موجود والنسبة موجودة = «نسبة من غير عدّ» — مش «جديد» (الرقم اللي مايعرفوهوش مابيرجعش خالص)
  if br is not null and br >= 0 and br <= 100 then
    return jsonb_build_object('phone10', p_phone10, 'found', true, 'delivered', null, 'returned', null,
                              'rate', round(br, 2), 'bosta_rate', br_raw, 'rate_only', true);
  end if;
  -- العدّ مفهوم وصفر ومفيش نسبة = رقم معروف عندهم من غير ولا شحنة محسومة = «جديد» (زي الأول بالحرف — مش عطل يوقّف السحب).
  -- لو ده بقى حال **كل** الصفوف (النسبة اتنقلت لحقل تاني مثلاً) حارس «جديد» في ship_rank_apply_v2 هو اللي بيوقف، و`detail.keys` بتقول الشكل.
  if (d is not null or r is not null) and br is null then
    return jsonb_build_object('phone10', p_phone10, 'found', true, 'delivered', coalesce(d, 0), 'returned', coalesce(r, 0),
                              'rate', null, 'bosta_rate', br_raw);
  end if;
  -- صف رجع من غير عدّ ولا نسبة مفهومة (أو نسبة برّه 0–100) = الشكل اتغيّر → مانكتبش «جديد» (ship_rank_apply_v1/v2 بيوقفوا الأوردر ده)
  return jsonb_build_object('phone10', p_phone10, 'found', true, 'bad_row', true);
end $$;
revoke all on function app.ship_rank_part(text, jsonb) from public, anon, authenticated;

-- ── 2) التطبيق v2: حارس التوزيع قبل أي كتابة + rate_only + «جديد» = مالوش نسبة عند الرقمين ──────────────
-- دالة جديدة (مش تعديل على v1): ship_rank_apply_v1 فاضلة زي ما هي للـEF v4 (الرجوع = رجّع الـEF بس) — من غير أي حذف.
create or replace function public.ship_rank_apply_v2(p_items jsonb, p_guard boolean default true)
returns jsonb
language plpgsql security definer set search_path = public, app
as $$
declare it jsonb; v_id uuid; v_p10 text; v_alt10 text; c_p10 text; c_alt10 text; c_raw jsonb; pr jsonb; al jsonb;
        pn int; an int; unk int; tally jsonb := '{}'::jsonb; note text; shown numeric;
        b_sig int := 0; b_new int := 0; b_zero int := 0; h_sig int := 0; h_new int := 0; h_zero int := 0; v_stop text;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' then return jsonb_build_object('ok', false, 'note', 'bad_items'); end if;

  -- ── الحارس (17 ديسمبر): الدفعة دي + آخر تشغيلات ناجحة (لحد 20 أوردر · 24 ساعة) — قبل أي كتابة ──
  if coalesce(p_guard, true) then
    for it in select * from jsonb_array_elements(p_items) loop
      v_p10 := nullif(it ->> 'p10', ''); v_alt10 := nullif(it ->> 'alt10', '');
      continue when v_p10 is null;
      pr := app.ship_rank_part(v_p10, it -> 'primary');
      al := case when v_alt10 is null then null when v_alt10 = v_p10 then pr else app.ship_rank_part(v_alt10, it -> 'alt') end;
      continue when coalesce((pr ->> 'bad_row')::boolean, false) or coalesce((al ->> 'bad_row')::boolean, false);
      shown := coalesce((pr ->> 'rate')::numeric, (al ->> 'rate')::numeric);   -- اللي الشارة هتتبني عليه (الأساسي ثم الإضافي)
      if shown is null then b_new := b_new + 1;
      else b_sig := b_sig + 1; if shown = 0 then b_zero := b_zero + 1; end if;
      end if;
    end loop;
    select coalesce(sum(x.sig), 0), coalesce(sum(x.nw), 0), coalesce(sum(x.zr), 0) into h_sig, h_new, h_zero
    from (
      select s.sig, s.nw, s.zr, coalesce(sum(s.sig + s.nw) over (order by s.ran_at desc rows between unbounded preceding and 1 preceding), 0) as seen
      from (
        select r.ran_at,
               coalesce((r.tally ->> 'rated')::int, 0) + coalesce((r.tally ->> 'rate_only')::int, 0) as sig,
               coalesce((r.tally ->> 'new_customer')::int, 0) as nw,
               coalesce((r.tally ->> 'zero_rate')::int, 0) as zr
        from public.ship_rank_runs r
        where r.ok and r.ran_at > now() - interval '24 hours'
      ) s
    ) x where x.seen < 20;
    v_stop := case
      -- «جديد»: الدفعة لوحدها لو كبيرة (كده مفيش قفلة على تاريخ بايظ — المرشّحين بيتراكموا لحد ما الدفعة تحكم) · غير كده مع التاريخ
      when b_sig + b_new >= 8 then case when b_new >= 0.75 * (b_sig + b_new) then 'new_share_spike' end
      when b_sig + b_new + h_sig + h_new >= 12 and (b_new + h_new) >= 0.5 * (b_sig + b_new + h_sig + h_new) and b_new > 0 then 'new_share_spike'
    end;
    if v_stop is null then
      v_stop := case
        when b_sig >= 8 then case when b_zero >= 0.6 * b_sig then 'zero_rate_spike' end
        when b_sig + h_sig >= 12 and (b_zero + h_zero) >= 0.5 * (b_sig + h_sig) and b_zero > 0 then 'zero_rate_spike'
      end;
    end if;
    if v_stop is not null then
      return jsonb_build_object('ok', false, 'stop', v_stop, 'tally', '{}'::jsonb,
        'guard', jsonb_build_object('batch_sig', b_sig, 'batch_new', b_new, 'batch_zero', b_zero,
                                    'hist_sig', h_sig, 'hist_new', h_new, 'hist_zero', h_zero));
    end if;
  end if;

  for it in select * from jsonb_array_elements(p_items) loop
    begin
      v_id := (it ->> 'order_id')::uuid;
      v_p10 := nullif(it ->> 'p10', '');
      v_alt10 := nullif(it ->> 'alt10', '');
      select app.ship_rank_p10(o.phone), app.ship_rank_p10(o.alt_phone), o.ship_rank_raw into c_p10, c_alt10, c_raw
        from public.orders o where o.id = v_id for update;
      if not found then note := 'order_not_found';
      elsif c_p10 is distinct from v_p10 or c_alt10 is distinct from v_alt10 then note := 'phone_changed';
      else
        pr := app.ship_rank_part(v_p10, it -> 'primary');
        al := case when v_alt10 is null then null
                   when v_alt10 = v_p10 then pr
                   else app.ship_rank_part(v_alt10, it -> 'alt') end;
        if coalesce((pr ->> 'bad_row')::boolean, false) or coalesce((al ->> 'bad_row')::boolean, false) then
          note := 'bad_row';   -- مفيش كتابة: ship_rank_at بيفضل زي ما هو والأوردر بيتسأل تاني (بالـbackoff)
        else
          -- العدّ: المعدود = اتسلّم + رجع · نسبة من غير عدّ = NULL · مش معروف = 0 («جديد»)
          pn := case when coalesce((pr ->> 'rate_only')::boolean, false) then null
                     else (pr ->> 'delivered')::int + (pr ->> 'returned')::int end;
          an := case when al is null or coalesce((al ->> 'rate_only')::boolean, false) then null
                     else (al ->> 'delivered')::int + (al ->> 'returned')::int end;
          shown := coalesce((pr ->> 'rate')::numeric, (al ->> 'rate')::numeric);
          -- «جديد» = مالوش نسبة عند الرقمين (بوسطة ماردّتش عليه خالص) — هو بس اللي بيتسأل تاني بعد 30 دقيقة
          unk := case when shown is null then coalesce((c_raw ->> 'unknown_checks')::int, 0) + 1 else 0 end;
          update public.orders
             set ship_rank = (pr ->> 'rate')::numeric,
                 ship_rank_n = pn,
                 ship_rank_alt = (al ->> 'rate')::numeric,
                 ship_rank_alt_n = an,
                 ship_rank_at = now(),
                 ship_rank_raw = jsonb_build_object('at', now(), 'primary', pr, 'alt', al, 'unknown_checks', unk)
           where id = v_id;
          note := case when pn > 0 or coalesce(an, 0) > 0 then 'rated'
                       when shown is not null then 'rate_only'
                       else 'new_customer' end;
          if shown = 0 then
            tally := jsonb_set(tally, array['zero_rate'], to_jsonb(coalesce((tally ->> 'zero_rate')::int, 0) + 1));
          end if;
        end if;
      end if;
    exception when others then
      note := 'apply_error';
      raise warning 'ship_rank_apply_v2: % %', it ->> 'order_id', sqlerrm;
    end;
    tally := jsonb_set(tally, array[note], to_jsonb(coalesce((tally ->> note)::int, 0) + 1));
  end loop;
  return jsonb_build_object('ok', true, 'tally', tally);
end $$;
revoke all on function public.ship_rank_apply_v2(jsonb, boolean) from public, anon, authenticated;
grant execute on function public.ship_rank_apply_v2(jsonb, boolean) to service_role;

-- ── 3) البوابة: الـcron ينادي ولا لأ (مرشّحين · backoff · سقف اليوم · برّه المواعيد) ─────────────────────
create or replace function app.ship_rank_gate(p_now timestamptz default now())
returns jsonb
language plpgsql stable security definer set search_path = public, app
as $$
declare
  v_has     boolean;
  v_last    timestamptz;   -- آخر تشغيل (ناجح أو لأ)
  v_last_ok timestamptz;
  v_k       int;           -- تشغيلات فاشلة ورا بعض من آخر نجاح
  v_err     text;
  v_base    int; v_cap int; v_wait int;
  v_until   timestamptz;
  v_calls   int;
  v_day_cap int; v_off_gap int;
  v_lc      timestamp := p_now at time zone 'Africa/Cairo';
  v_work    boolean;
  v_reason  text := 'ok';
  v_next    timestamptz;
begin
  v_has := exists (select 1 from public.ship_rank_candidates_v1(1, null));
  select max(r.ran_at), max(r.ran_at) filter (where r.ok) into v_last, v_last_ok from public.ship_rank_runs r;
  select count(*), (array_agg(r.error order by r.ran_at desc))[1] into v_k, v_err
    from public.ship_rank_runs r where not r.ok and r.ran_at > coalesce(v_last_ok, '-infinity'::timestamptz);
  select count(*) into v_calls from public.ship_rank_runs r where r.ran_at > p_now - interval '24 hours';
  v_day_cap := greatest(10, coalesce((select btrim(s.value)::int from public.platform_settings s
                                       where s.key = 'ship_rank_day_cap' and s.value ~ '^\s*[0-9]{1,5}\s*$'), 90));
  v_off_gap := least(240, coalesce((select btrim(s.value)::int from public.platform_settings s
                                     where s.key = 'ship_rank_off_gap_min' and s.value ~ '^\s*[0-9]{1,4}\s*$'), 0));
  -- مواعيد الفريق: السبت–الخميس 10:30–19:30 القاهرة (الجمعة كلها برّه)
  v_work := extract(dow from v_lc) <> 5 and v_lc::time >= time '10:30' and v_lc::time < time '19:30';

  if v_k > 0 then
    if v_err = 'rate_limited' or left(coalesce(v_err, ''), 5) = 'auth_' then
      v_base := 30; v_cap := 360;                 -- شركة الشحن قافلة علينا / المفتاح مرفوض — الخبط مابيفيدش وممكن يطوّل القفلة
    elsif v_err in ('bad_row', 'unmatched_rows', 'empty_response', 'all_unknown_streak', 'new_share_spike',
                    'zero_rate_spike', 'bad_response', 'no_api_key') or left(coalesce(v_err, ''), 11) = 'keys_failed' then
      v_base := 15; v_cap := 120;                 -- شكل الرد اتغيّر / حارس وقّف — مش هيتصلح لوحده في دقيقتين
    else
      v_base := 2; v_cap := 60;                   -- شبكة · 5xx · أي حاجة عابرة
    end if;
    v_wait := least(v_cap::numeric, v_base * power(2::numeric, least(v_k, 12) - 1))::int;
    v_until := v_last + make_interval(mins => v_wait);
  end if;

  if not v_has then
    v_reason := 'no_candidates';
  elsif v_k > 0 and p_now < v_until then
    v_reason := 'backoff'; v_next := v_until;
  elsif v_calls >= v_day_cap then
    v_reason := 'day_cap';
    v_next := (select r.ran_at + interval '24 hours' from public.ship_rank_runs r
               where r.ran_at > p_now - interval '24 hours' order by r.ran_at offset (v_calls - v_day_cap) limit 1);
  elsif v_k = 0 and not v_work and v_off_gap > 0 and v_last is not null
        and p_now < v_last + make_interval(mins => v_off_gap) then
    v_reason := 'off_hours'; v_next := v_last + make_interval(mins => v_off_gap);
  end if;

  return jsonb_build_object(
    'due', v_reason = 'ok', 'reason', v_reason, 'has_candidates', v_has,
    'fails', v_k, 'last_error', case when v_k > 0 then v_err end, 'wait_min', case when v_k > 0 then v_wait end,
    'next_try', v_next, 'calls_24h', v_calls, 'day_cap', v_day_cap, 'off_gap_min', v_off_gap, 'work_hours', v_work);
end $$;
revoke all on function app.ship_rank_gate(timestamptz) from public, anon, authenticated;
grant execute on function app.ship_rank_gate(timestamptz) to service_role;

-- للبانر: نفس البوابة ببلوك exception (لو وقعت مابتوقّعش باقي jt_sync_health)
create or replace function app.ship_rank_gate_safe()
returns jsonb language plpgsql stable security definer set search_path = public, app
as $$
begin
  return app.ship_rank_gate();
exception when others then
  return jsonb_build_object('due', false, 'reason', 'gate_error', 'fails', 0);
end $$;
revoke all on function app.ship_rank_gate_safe() from public, anon, authenticated;
grant execute on function app.ship_rank_gate_safe() to service_role;

-- ── 4) الـcron: نفس النداء — بس لما البوابة تقول (مش «كل ما فيه مرشّحين») · حالة active زي ما هي ────────────
select cron.alter_job(
  job_id := (select jobid from cron.job where jobname = 'sahl-ship-rank-sync'),
  command := $cron$
  select net.http_post(
    url := 'https://gdphjfhelxaofugyiknb.supabase.co/functions/v1/ship-rank-sync',
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-diag-token', (select value from public.platform_settings where key = 'jt_diag_token')),
    timeout_milliseconds := 60000)
  where (app.ship_rank_gate() ->> 'due')::boolean;
$cron$);

-- ── 5) البانر: + إمتى المحاولة الجاية وسبب الانتظار · «ماتسألش» مابتعدّش الانتظار المقصود برّه المواعيد ─────
create or replace function public.jt_sync_health()
returns jsonb
language sql stable security definer set search_path = public, app
as $$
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
    -- المرتجع والملغي مالهمش تحصيل — الاختلاف هناك مالوش أثر على الفلوس
    'cod_mismatch', (select coalesce(jsonb_agg(jsonb_build_object('uid', o.order_uid, 'total', o.total_cost,
         'jt', o.jt_cod_amount, 'status', o.status) order by o.created_at desc), '[]'::jsonb) from orders o
       where o.tenant_id = app.current_tenant_id() and o.shipping_carrier = 'jt' and o.jt_cod_amount is not null
         and o.jt_cod_amount <> o.total_cost
         and o.status not in ('cancelled', 'Returned to business', 'returned', 'Returned to business2')),
    -- (10 أكتوبر) نسبة استلام العميل من شركة الشحن: أوردرات رقمها سليم وماتسألتش بقالها > 15 دقيقة (الطبيعي ≤ 3)
    -- (17 ديسمبر) برّه المواعيد والانتظار مقصود (off_hours) = 15 دقيقة فوق الفاصل — عشان البانر مايطلعش على حاجة مش عطل
    'rank_enabled', exists (select 1 from vault.secrets s where s.name = 'bosta_rank_key:' || app.current_tenant_id()::text),
    'rank_stale', (select count(*) from orders o where o.tenant_id = app.current_tenant_id() and o.ship_rank_at is null
       and o.created_at >= now() - interval '72 hours'
       and o.created_at < now() - make_interval(mins => 15 + case when g.j ->> 'reason' = 'off_hours'
                                                                  then coalesce((g.j ->> 'off_gap_min')::int, 0) else 0 end)
       and app.ship_rank_p10(o.phone) is not null),
    'rank_last_ok', (select max(ran_at) from ship_rank_runs where ok),
    'rank_last_error', (select error from ship_rank_runs r where not r.ok
       and r.ran_at > coalesce((select max(ran_at) from ship_rank_runs where ok), '-infinity') order by r.ran_at desc limit 1),
    -- (17 ديسمبر) البوابة: backoff / day_cap / off_hours + إمتى المحاولة الجاية + الـcron نفسه شغّال ولا متوقف
    'rank_gate', g.j ->> 'reason',
    'rank_next_try', g.j -> 'next_try',
    'rank_fails', coalesce((g.j ->> 'fails')::int, 0),
    'rank_cron_active', coalesce((select j.active from cron.job j where j.jobname = 'sahl-ship-rank-sync'), false),
    -- (17 أكتوبر) eo_stale (EasyOrders) اتشال — التقييم اتشال والسحب اتوقف بقصد
    -- (11 أكتوبر) رسايل «المندوب في الطريق» — دالة لوحدها ببلوك exception (لو وقعت مابتوقّعش باقي البانر)
    'ofd', app.wa_ofd_health(app.current_tenant_id())
  ) end
  from (select app.ship_rank_gate_safe() as j) g;
$$;
revoke all on function public.jt_sync_health() from public, anon;
grant execute on function public.jt_sync_health() to authenticated, service_role;
