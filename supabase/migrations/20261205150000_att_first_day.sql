-- v94 — الحضور: أول يوم بيتحسب (5 ديسمبر 2026 — اتكشف بعد تطبيق att_checkin وقبل ما حد يستخدمها)
-- ⏳ لسه ماتطبّقش على الحي — مستني موافقة المالك. اتجرّب بترانزاكشن راجعة على الحي.
--
-- المشكلة: «افتحه للفريق» كانت بتكتب started_on = النهارده مهما كانت الساعة. فتحها بعد 11:10 (وده اللي هيحصل
--   عملياً: الموظف مايقدرش يطلب اعتماد موبايله غير بعد الفتح) = اليوم ده «لسه ماسجّلش» وتاني يوم «غياب» على كل
--   المتابَعين = مكافأة الأسبوع الأول بتروح على الكل من غير ما حد يكون قدر يسجّل أصلاً. ونفس الحاجة لموظف اتضاف للمتابعة بعد الضهر.
-- الإصلاح: أول يوم بيتحسب = النهارده لو الساعة لسه قبل آخر ميعاد الحضور (work_start + grace_min) · بعده = بكرة.
-- دالة واحدة (create or replace — نفس التوقيع ونفس الصلاحيات) · مفيش جدول ولا بيانات.

create or replace function public.att_config_set(p_key text, p_user uuid default null, p_on boolean default null)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'app', 'pg_temp'
as $fn$
declare
  me      record;
  s       public.att_settings%rowtype;
  v_today date := (now() at time zone 'Africa/Cairo')::date;
  v_first date;
begin
  select * into me from app.wh_me();
  if me.uid is null or not me.is_admin then return jsonb_build_object('ok', false, 'error', 'admin_only'); end if;
  select * into s from public.att_settings a where a.tenant_id = me.tenant_id;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_configured'); end if;
  -- أول يوم بيتحسب: النهارده لو لسه قبل آخر ميعاد الحضور (11:10) · بعده = بكرة
  v_first := case when (now() at time zone 'Africa/Cairo')::time < s.work_start + make_interval(mins => s.grace_min + 1)
                  then v_today else v_today + 1 end;
  if p_key = 'enabled' then
    update public.att_settings
       set enabled = coalesce(p_on, false),
           started_on = case when coalesce(p_on, false) and started_on is null then v_first else started_on end,
           updated_at = now(), updated_by_name = me.name
     where tenant_id = me.tenant_id;
  elsif p_key = 'tracked' then
    if p_user is null or not exists (select 1 from public.user_profiles up where up.id = p_user and up.tenant_id = me.tenant_id) then
      return jsonb_build_object('ok', false, 'error', 'bad_user');
    end if;
    update public.att_settings
       set tracked = case when coalesce(p_on, false)
                          then case when tracked ? (p_user::text) then tracked
                                    else tracked || jsonb_build_object(p_user::text, to_char(v_first, 'YYYY-MM-DD')) end
                          else tracked - (p_user::text) end,
           updated_at = now(), updated_by_name = me.name
     where tenant_id = me.tenant_id;
  else
    return jsonb_build_object('ok', false, 'error', 'bad_key');
  end if;
  return jsonb_build_object('ok', true);
end
$fn$;
