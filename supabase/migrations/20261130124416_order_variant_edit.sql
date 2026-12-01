-- v91 (30 نوفمبر 2026 — بلاغ المالك): «خصائص المنتج» بتفضل «4 أدوار مدور» بعد ما الموظف يعدّل الأوردر لـ«5 دور مربع»
-- → بتتطبع في البوليصة والتغليف بيتلغبط، والجرد بيتخصم غلط.
--
-- السبب: الخصائص نص بيتسجّل مرة من الموقع (manufacturer_note / var) ومحرر المنتجات (save_order_products)
-- بيكتب product_name والسعر بس. والسكانر بيتجاهلها في أي أوردر اتعدّل (line_prices / has_upsell) فبيخصم من «غير موزع».
--
-- 1) app.order_goods_sig — توقيع البضاعة الفعلية: (المنتج المحلول بمنطق السكانر app.wh_resolve + الكمية)، والخصائص
--    بتتطبّق على أول سطر اسمه = السطر اللي بتوصفه. قراية بس.
-- 2) save_order_products — نفس التوقيع (المحرر القديم والجديد بينادوها زي ما هي):
--    · السطر اللي الخصائص بتوصفه اتشال/اتبدّل = manufacturer_note و"var" بيتصفّروا (البوليصة · رسالة «المندوب في
--      الطريق» · الـAI Agent · الشارة · النسخ — كلهم بيقروا العمودين دول، فبيتصلّحوا من غير ما يتلمسوا).
--    · نص اتغيّر والبضاعة المحلولة هي هي (تثبيت الخاصية في الاسم) = مش upsell. 🔴 الأقفال (jt_waybill_locked ·
--      jt_ship_in_flight · exchange_locked) لسه على مقارنة النص القديمة بالحرف — مااتغيّرتش.
-- 3) order_variant_hint — للواجهة (v91): الخاصية (صف البنت في المخزون) اللي خصائص الأوردر بتتحلّ ليها بمنطق السكانر
--    نفسه (جدول الربط stock_item_aliases ← لابل الخاصية) — عشان قايمة «الخاصية» تفتح على اختيار العميل. قراية بس.
--
-- إصلاح للأمام بس: مفيش أي تعديل على أوردرات موجودة. متوافق الاتجاهين (الواجهة القديمة بتكسب تصفير الخصائص القديمة).

create or replace function app.order_goods_sig(p_tenant uuid, p_name text, p_props_item text, p_note text, p_var text)
 returns text[]
 language sql
 stable
 set search_path to 'public', 'app', 'pg_temp'
as $fn$
  with l as (
    select x.line_no, x.item_key, x.qty,
           (p_props_item is not null and x.item_key = p_props_item
            and x.line_no = (select min(y.line_no) from app.wh_order_lines(p_name) y where y.item_key = p_props_item)) as has_props
      from app.wh_order_lines(p_name) x
  ), r as (
    select coalesce(rs.product_id::text, 'k:' || l.item_key) as k, l.qty
      from l cross join lateral app.wh_resolve(p_tenant, l.item_key,
             case when l.has_props then coalesce(app.wh_props_key(coalesce(nullif(btrim(p_note), ''), p_var)), '') else '' end,
             case when l.has_props then coalesce(app.wh_props_key(p_var), '') else '' end) rs
  )
  select coalesce(array_agg(g.k || ' x' || g.q order by g.k), '{}')
    from (select k, sum(qty) as q from r group by k) g
$fn$;

revoke all on function app.order_goods_sig(uuid, text, text, text, text) from public, anon, authenticated;

create or replace function public.save_order_products(p_order_id uuid, p_product_name text, p_total_cost numeric default null::numeric, p_prices jsonb default null::jsonb)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'app'
as $function$
declare
  v_uid uuid := auth.uid(); v_p user_profiles; v_o orders;
  v_before numeric; v_after numeric; v_delta numeric; v_amt numeric; v_ev upsell_events;
  v_goods_changed boolean; v_mark boolean := false;
  v_old_lines text[]; v_new_lines text[];
  v_props text; v_k1 text; v_same_goods boolean := false; v_clear_props boolean := false;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  select * into v_p from user_profiles where id = v_uid;
  if not found or coalesce(v_p.active,false) is not true then raise exception 'no_profile'; end if;
  if v_p.tenant_id is null then raise exception 'no_tenant'; end if;
  if app.wallet_depleted() then raise exception 'wallet_depleted'; end if;

  select * into v_o from orders where id = p_order_id and tenant_id = v_p.tenant_id for update;
  if not found then raise exception 'order_not_found'; end if;

  v_before := coalesce(v_o.total_cost, 0);
  v_after  := case when p_total_cost is null then v_before else round(p_total_cost, 2) end;
  if v_after < 0 then raise exception 'negative_total'; end if;
  v_delta := round(v_after - v_before, 2);

  -- الفيصل بين «upsell» و«تصحيح سعر»: قايمة البضاعة نفسها (أسماء + كميات).
  -- سطور متطبّعة (قص الـ+ والمسافات) ومترتبة — إعادة الترتيب مش تغيير.
  select coalesce(array_agg(l order by l), '{}') into v_old_lines from (
    select regexp_replace(trim(x), '^\+\s*', '') as l
    from unnest(regexp_split_to_array(coalesce(v_o.product_name,''), E'\n')) x
  ) t where l <> '';
  select coalesce(array_agg(l order by l), '{}') into v_new_lines from (
    select regexp_replace(trim(x), '^\+\s*', '') as l
    from unnest(regexp_split_to_array(coalesce(p_product_name,''), E'\n')) x
  ) t where l <> '';
  v_goods_changed := v_old_lines is distinct from v_new_lines;

  -- 🔴 بوليصة J&T اتعملت = المبلغ والمنتجات اتبعتوا لـJ&T خلاص (itemsValue + remark).
  -- تغييرهم هنا لوحدهم = المندوب يحصّل رقم والسيستم يقول رقم تاني في صمت (17532).
  if v_o.shipping_carrier = 'jt'
     and nullif(trim(coalesce(v_o.tracking_no, '')), '') is not null
     and (v_goods_changed or v_after <> v_before)
     and not (not v_goods_changed and v_o.jt_cod_amount is not null and v_after = v_o.jt_cod_amount) then
    raise exception 'jt_waybill_locked';
  end if;

  -- (مراجعة 3 أكتوبر) الشحنة لسه بتتعمل عند J&T: jt-ship قرا المنتجات والمبلغ وبعتهم، ولسه مارجعش.
  -- jt-ship v7 بيمسح jt_ship_error لحظة المحاولة وبيكتبه لو فشلت — فـ«محاولة من أقل من دقيقة ومفيش
  -- خطأ ومفيش بوليصة» = في السكة لـJ&T. التعديل دلوقتي = نفس شكل 17532 من الناحية التانية.
  -- الدقيقة سقف أمان لو الدالة وقعت في النص (jt-ship نفسها مهلتها 25+15 ثانية).
  if nullif(trim(coalesce(v_o.tracking_no, '')), '') is null
     and v_o.jt_ship_attempted_at is not null and v_o.jt_ship_attempted_at > now() - interval '60 seconds'
     and v_o.jt_ship_error is null
     and (v_goods_changed or v_after <> v_before) then
    raise exception 'jt_ship_in_flight';
  end if;

  -- (مراجعة 3 أكتوبر) أوردر الاستبدال: الإجمالي = مبلغ التحصيل اللي الموظف كتبه (فرق سعر غالباً) وأسعار
  -- السطور توزيع ليه مش سعر قطعة — أي حفظة من المحرر كانت بترجّع الإجمالي لأسعار المخزون الكاملة
  -- وتسجّل upsell وهمي بالفرق. التغيير = إلغاء الاستبدال وتسجيله تاني من الأوردر الأصلي.
  if v_o.exchange_of is not null and (v_goods_changed or v_after <> v_before) then
    raise exception 'exchange_locked';
  end if;

  -- 🔴 (30 نوفمبر — بلاغ المالك) خصائص الموقع (manufacturer_note / var) بتوصف **أول سطر** في الأوردر زي ما نزل.
  -- المحرر كان بيغيّر المنتج ويسيبها: «تيربو بريمو — 5 دور مربع» وتحته «4 أدوار مدور» في البوليصة ورسالة
  -- «المندوب في الطريق» والـAI Agent (20526). القاعدة: السطر اللي الخصائص بتوصفه اتشال أو اتبدّل باسم تاني
  -- (خاصية صريحة أو منتج تاني) = الخصائص بقت قديمة وبتتشال. لسه موجود بنفس الاسم = بتفضل.
  -- والخطوة دي مساعِدة: أي خطأ فيها مايوقّفش الحفظ (بيتسجّل warning والحفظ يكمّل بالسلوك القديم).
  if v_goods_changed then
    begin
      v_props := coalesce(nullif(btrim(v_o.manufacturer_note), ''), nullif(btrim(v_o."var"), ''));
      select l.item_key into v_k1 from app.wh_order_lines(v_o.product_name) l order by l.line_no limit 1;
      if v_props is not null
         and (v_k1 is null or not exists (select 1 from app.wh_order_lines(p_product_name) l where l.item_key = v_k1)) then
        v_clear_props := true;
      end if;
      -- «تثبيت» خاصية الأوردر في اسم السطر («تيربو بريمو» + «4 أدوار مدور» ← «تيربو بريمو — 4 دور») نص مختلف
      -- بس نفس البضاعة (نفس المنتج المحلول ونفس الكمية بمنطق السكانر) — مش upsell حتى لو الإجمالي زاد.
      v_same_goods := app.order_goods_sig(v_p.tenant_id, v_o.product_name, v_k1, v_o.manufacturer_note, v_o."var")
                    = app.order_goods_sig(v_p.tenant_id, p_product_name,
                                          case when v_clear_props then null else v_k1 end,
                                          v_o.manufacturer_note, v_o."var");
    exception when others then
      raise warning 'save_order_products: props step failed for % — %', p_order_id, sqlerrm;
      v_clear_props := false; v_same_goods := false;
    end;
  end if;

  -- الشارة والعمولة للبضاعة المضافة بس — وأوردر الاستبدال مالوش upsell (مقفول فوق؛ هنا حزام تاني)
  v_mark := v_goods_changed and not v_same_goods and v_delta > 0 and v_o.exchange_of is null;

  update orders set product_name = p_product_name,
         total_cost = case when p_total_cost is null then total_cost else v_after end,
         line_prices = case when p_prices is null then line_prices else p_prices end,
         has_upsell = has_upsell or v_mark,
         manufacturer_note = case when v_clear_props then null else manufacturer_note end,
         "var" = case when v_clear_props then null else "var" end
   where id = p_order_id and tenant_id = v_p.tenant_id
  returning * into v_o;

  if v_mark
     and coalesce(v_p.upsell_commission_enabled,false)
     and v_p.upsell_commission_type is not null
     and coalesce(v_p.upsell_commission_value,0) > 0 then
    v_amt := case when v_p.upsell_commission_type = 'fixed'
                  then v_p.upsell_commission_value
                  else round(v_delta * v_p.upsell_commission_value / 100.0, 2) end;
    insert into upsell_events (tenant_id, order_id, user_id, user_name, before_total,
           after_total, delta, commission_type, commission_rate, commission_amount, status)
    values (v_p.tenant_id, p_order_id, v_uid, coalesce(v_p.full_name,'—'),
            v_before, v_after, v_delta, v_p.upsell_commission_type,
            v_p.upsell_commission_value, v_amt, 'pending')
    returning * into v_ev;
  end if;

  return jsonb_build_object('order', to_jsonb(v_o), 'upsell', to_jsonb(v_ev));
end$function$;

create or replace function public.order_variant_hint(p_order_id uuid)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public', 'app', 'pg_temp'
as $fn$
declare
  me record; o record; r record; c record; v_k1 text; v_props text;
begin
  select * into me from app.wh_me();
  if me.uid is null or me.tenant_id is null then return jsonb_build_object('ok', false, 'code', 'not_allowed'); end if;
  select x.product_name, x.manufacturer_note, x."var" as v into o
    from orders x where x.id = p_order_id and x.tenant_id = me.tenant_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'not_found'); end if;
  v_props := coalesce(nullif(btrim(o.manufacturer_note), ''), nullif(btrim(o.v), ''));
  if v_props is null then return jsonb_build_object('ok', true, 'child_id', null); end if;
  select l.item_key into v_k1 from app.wh_order_lines(o.product_name) l order by l.line_no limit 1;
  if v_k1 is null then return jsonb_build_object('ok', true, 'child_id', null, 'props', v_props); end if;
  select * into r from app.wh_resolve(me.tenant_id, v_k1,
           coalesce(app.wh_props_key(v_props), ''), coalesce(app.wh_props_key(o.v), ''));
  if r.state is distinct from 'posted' or r.product_id is null then
    return jsonb_build_object('ok', true, 'child_id', null, 'props', v_props);
  end if;
  select ch.id, ch.name, ch.variant_label, pr.id as parent_id, pr.name as parent_name into c
    from stock_products ch join stock_products pr on pr.id = ch.parent_id
   where ch.id = r.product_id and ch.tenant_id = me.tenant_id and coalesce(ch.active, true);
  if not found then return jsonb_build_object('ok', true, 'child_id', null, 'props', v_props); end if;
  return jsonb_build_object('ok', true, 'child_id', c.id, 'child_name', c.name, 'label', c.variant_label,
                            'parent_id', c.parent_id, 'parent_name', c.parent_name, 'props', v_props);
end $fn$;

revoke all on function public.order_variant_hint(uuid) from public, anon;
grant execute on function public.order_variant_hint(uuid) to authenticated, service_role;

comment on function public.order_variant_hint(uuid) is
  'v91: الخاصية (صف البنت في المخزون) اللي خصائص الموقع بتاعة الأوردر بتتحلّ ليها بمنطق السكانر — لقايمة «الخاصية» في محرر المنتجات. قراية بس.';
comment on function app.order_goods_sig(uuid, text, text, text, text) is
  'v91: توقيع البضاعة الفعلية للأوردر (المنتج المحلول بـwh_resolve + الكمية) — save_order_products بتقارن بيه «نص اتغيّر» بـ«بضاعة اتغيّرت».';
