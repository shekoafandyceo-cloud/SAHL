-- v92 تصحيح (1 ديسمبر 2026): الأوردر اللي اتعدّل — سعر القطعة هو اللي بيقول أنهي خاصية، مش الخاصية المكتوبة
--
-- migration الصبح (stock_receive_and_variant_trust) خلّى السكانر يثق في خاصية الأوردر على أول سطر «حتى لو الأوردر اتعدّل».
-- القياس على الحي بعدها (30 يوم — أوردرات اتعدّلت وليها خاصية) قال إن ده غلط في أغلب المتعدّل:
--   سلم معدني «3 دور» بسعر 1275 (= سعر الـ4 دور) 15 مرة · منظم المطبخ «مقاس 65 عرض» بسعر 1499 (= سعر الـ85) 13 مرة ·
--   تيربو «4 أدوار مدور» بسعر 1395/1465/1295 (= أسعار خصائص تانية) 5 مرات — الموظف بيرقّي العميل بتغيير السعر بس والخاصية القديمة بتفضل.
--   (أوردر واحد بس اتضرب بالقاعدة دي — 20519 — وطلع صح بالاتنين. مفيش حركة غلط اتسجّلت.)
--
-- القاعدة الجديدة (دالة واحدة app.wh_resolve_order_line — السكانر والربط والتنبيه قبل الشحن وقايمة «الخاصية» كلهم منها):
--   • الأوردر مااتعدّلش (line_prices فاضي ومفيش upsell) = الخاصية المكتوبة — زي قبل v92 بالحرف.
--   • اتعدّل والاسم ليه أكتر من احتمال (عيلة بخصائص · أو اسم مربوط بمنتجات مختلفة حسب الخاصية):
--       سعر القطعة = سعر احتمال واحد بس            → هو ده (حتى لو الخاصية المكتوبة غيره)
--       السعر مشترك بين كذا احتمال والمكتوب منهم     → المكتوب (ألوان بنفس السعر)
--       غير كده (خصم · سعر مش بتاع حد · مفيش سعر)   → زي قبل v92: من غير خاصية («غير موزع» للعيلة)
--   • اسم متثبّت بخاصيته («تيربو بريمو — 5 دور») = هو، من غير نظر للسعر.
-- order_variant_gaps بقت بترجّع kind: unallocated (مش معروف) · mismatch (المكتوب خاصية والسعر سعر خاصية تانية) · price (من السعر بس).
--
-- مفيش DROP · مفيش جدول ولا عمود · wh_scan_lines.matched_by ليه CHECK بقيم ثابتة فالحل بالسعر بيتسجّل child_label/exact + note.
-- wh_items_unmapped (شاشة الربط) زي ما هي من migration الصبح.

do $guard$
declare v text;
begin
  select md5(p.prosrc) into v from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and p.proname = 'wh_make_lines';
  if v not in ('878faa497f704fb19985226da8106ad1', 'c1a396a7bbbde1a1a81b911b57c28750') then raise exception 'wh_make_lines changed (md5 %)', v; end if;
  select md5(p.prosrc) into v from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and p.proname = 'wh_order_products2';
  if v not in ('f8dff032bb71e6c1bf5ff6ed02ad887e', '599d52ff3260416249c9761d912eeb8b') then raise exception 'wh_order_products2 changed (md5 %)', v; end if;
  select md5(p.prosrc) into v from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'order_variant_gaps';
  if v not in ('3bacdee00cb7736dc32c50d99b6f1a23', 'be15d473e429d234960097cda8e202e4') then raise exception 'order_variant_gaps changed (md5 %)', v; end if;
  select md5(p.prosrc) into v from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'order_variant_hint';
  if v not in ('f2661daa11f01579900488142ae90d73', '5decd071172067d2c110c1480d5c6dff') then raise exception 'order_variant_hint changed (md5 %)', v; end if;
end $guard$;

create or replace function app.wh_resolve_order_line(
  p_tenant uuid, p_item text, p_line_no integer, p_qty integer, p_lines_n integer,
  p_note text, p_var text, p_line_prices jsonb, p_has_upsell boolean, p_total numeric,
  OUT product_id uuid, OUT matched_by text, OUT state text, OUT props_key text, OUT var_key text,
  OUT gap text, OUT props_product uuid, OUT by_price boolean)
 returns record
 language plpgsql
 stable
 set search_path to 'public', 'app', 'pg_temp'
as $function$
declare
  r record; b record;
  v_pk text := ''; v_vk text := '';
  v_price numeric; v_n int := 0; v_pid uuid; v_has_r boolean := false; v_alt boolean := false;
begin
  by_price := false;
  if p_line_no = 1 then
    v_pk := coalesce(app.wh_props_key(coalesce(nullif(btrim(p_note), ''), p_var)), '');
    v_vk := coalesce(app.wh_props_key(p_var), '');
  end if;
  select * into r from app.wh_resolve(p_tenant, p_item, v_pk, v_vk);
  product_id := r.product_id; matched_by := r.matched_by; state := r.state;
  props_key := v_pk; var_key := v_vk; props_product := r.product_id;

  if p_line_no = 1 and (p_line_prices is not null or coalesce(p_has_upsell, false)) then
    -- الأوردر اتعدّل: الخاصية المكتوبة ممكن تكون اختيار العميل القديم — «b» = الحل من غير خصائص (سلوك قبل v92 للمتعدّل)
    select * into b from app.wh_resolve(p_tenant, p_item, '', '');
    if b.state = 'ignored' then
      product_id := null; matched_by := b.matched_by; state := 'ignored'; props_key := ''; var_key := ''; props_product := null;
      return;
    end if;
    -- الاسم ليه أكتر من احتمال؟ عيلة بخصائص · اسم مربوط بخاصية (alias_item على بنت) · أو ربط لنفس الاسم بخصائص مختلفة
    v_alt := exists (select 1 from stock_products c where c.parent_id = b.product_id and coalesce(c.active, true))
          or (b.matched_by = 'alias_item' and exists (select 1 from stock_products x where x.id = b.product_id and x.parent_id is not null))
          or exists (select 1 from stock_item_aliases a
                      where a.tenant_id = p_tenant and a.item_key = p_item and a.props_key <> '' and not coalesce(a.ignore, false));
    if not v_alt then
      -- اسم محدد (منتج واحد أو خاصية متثبّتة في الاسم) = هو — زي قبل v92
      product_id := b.product_id; matched_by := b.matched_by; state := b.state; props_key := ''; var_key := '';
    else
      -- سعر القطعة في السطر الأول
      if jsonb_typeof(p_line_prices) = 'array' then
        select (e.value ->> 'p')::numeric into v_price
          from jsonb_array_elements(p_line_prices) with ordinality as e(value, ord)
         where jsonb_typeof(e.value) = 'object'
           and app.wh_key(e.value ->> 'n') = p_item
           and coalesce(e.value ->> 'p', '') ~ '^[0-9]{1,9}(\.[0-9]{1,4})?$'
         order by e.ord limit 1;
      end if;
      if v_price is null and p_lines_n = 1 and p_total is not null and coalesce(p_qty, 0) > 0 then
        v_price := p_total / p_qty;
      end if;
      if v_price is not null and v_price <= 0 then v_price := null; end if;

      if v_price is not null then
        with cand as (
          -- خصائص العيلة (الاسم اسم الأم)
          select c.id, c.unit_price from stock_products c
           where c.tenant_id = p_tenant and c.parent_id = b.product_id and coalesce(c.active, true)
          union
          -- أخوات البنت اللي الاسم مربوط بيها
          select c.id, c.unit_price from stock_products x join stock_products c on c.parent_id = x.parent_id
           where b.matched_by = 'alias_item' and x.id = b.product_id and x.parent_id is not null
             and c.tenant_id = p_tenant and coalesce(c.active, true)
          union
          -- المنتج نفسه + أهداف الربط لنفس الاسم بأي خاصية — المنتجات النهائية بس (الأم اللي ليها خصائص مش احتمال)
          select sp.id, sp.unit_price from stock_products sp
           where sp.tenant_id = p_tenant and coalesce(sp.active, true)
             and (sp.id = b.product_id
                  or sp.id in (select a.product_id from stock_item_aliases a
                                where a.tenant_id = p_tenant and a.item_key = p_item and not coalesce(a.ignore, false)))
             and not exists (select 1 from stock_products c where c.parent_id = sp.id and coalesce(c.active, true))
        )
        select count(*)::int, min(cand.id::text)::uuid, coalesce(bool_or(cand.id = r.product_id), false)
          into v_n, v_pid, v_has_r
          from cand where cand.unit_price = v_price;
      end if;

      if v_price is not null and v_n = 1 and r.state is distinct from 'ignored' then
        if v_pid is distinct from r.product_id or r.state is distinct from 'posted' then
          by_price := true;
          product_id := v_pid; state := 'posted'; props_key := ''; var_key := '';
          matched_by := case when exists (select 1 from stock_products x where x.id = v_pid and x.parent_id is not null)
                             then 'child_label' else 'exact' end;
        end if;
      elsif v_price is not null and v_n > 1 and v_has_r and r.state = 'posted' then
        null;   -- السعر مشترك بين كذا احتمال (ألوان) والمكتوب منهم = المكتوب
      else
        product_id := b.product_id; matched_by := b.matched_by; state := b.state; props_key := ''; var_key := '';
      end if;
    end if;
  end if;

  -- التنبيه قبل الشحن: السطر ده البوليصة مش هتقول خاصيته صح؟
  if state = 'posted' and product_id is not null then
    if exists (select 1 from stock_products c where c.parent_id = product_id and coalesce(c.active, true)) then
      gap := 'unallocated';
    elsif by_price and exists (select 1 from stock_products x where x.id = product_id and x.parent_id is not null) then
      gap := case when props_product is not null and props_product <> product_id
                   and exists (select 1 from stock_products x join stock_products y on y.parent_id = x.parent_id
                                where x.id = props_product and y.id = product_id)
                  then 'mismatch' else 'price' end;
    end if;
  end if;
end $function$;
revoke all on function app.wh_resolve_order_line(uuid, text, integer, integer, integer, text, text, jsonb, boolean, numeric) from public, anon, authenticated;

create or replace function app.wh_make_lines(p_scan_id bigint, p_order_id uuid, p_dir text)
 returns void
 language plpgsql
 set search_path to 'public', 'app', 'pg_temp'
as $function$
declare
  o record; l record; r record; v_n int;
begin
  select x.id, x.tenant_id, x.product_name, x.manufacturer_note, x."var" as v, x.line_prices, x.has_upsell, x.total_cost
    into o from orders x where x.id = p_order_id;
  select count(*)::int into v_n from app.wh_order_lines(o.product_name);
  for l in select * from app.wh_order_lines(o.product_name) loop
    -- (v92) حل واحد للسكانر والتنبيه قبل الشحن: الأوردر المتعدّل بسعر القطعة مش بالخاصية المكتوبة
    select * into r from app.wh_resolve_order_line(o.tenant_id, l.item_key, l.line_no, l.qty, v_n,
                                                   o.manufacturer_note, o.v, o.line_prices, o.has_upsell, o.total_cost);
    insert into wh_scan_lines (tenant_id, scan_id, order_id, dir, line_no, line_text, item_key, props_key, var_key,
                               qty, product_id, matched_by, state, note)
    values (o.tenant_id, p_scan_id, o.id, p_dir, l.line_no, l.line_text, l.item_key, r.props_key, r.var_key,
            l.qty, r.product_id, r.matched_by, r.state,
            case when r.by_price then 'اتحدد من سعر القطعة (الأوردر اتعدّل)' end);
  end loop;
end $function$;

create or replace function app.wh_order_products2(p_order uuid)
 returns table(line_no integer, product_id uuid, qty integer, state text)
 language sql
 stable
 set search_path to 'public', 'app', 'pg_temp'
as $function$
  select l.line_no, r.product_id, l.qty, r.state
    from orders x
    cross join lateral (select count(*)::int as n from app.wh_order_lines(x.product_name)) c
    cross join lateral app.wh_order_lines(x.product_name) l
    cross join lateral app.wh_resolve_order_line(x.tenant_id, l.item_key, l.line_no, l.qty, c.n,
                         x.manufacturer_note, x."var", x.line_prices, x.has_upsell, x.total_cost) r
   where x.id = p_order
$function$;

create or replace function public.order_variant_gaps(p_order_id uuid)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public', 'app', 'pg_temp'
as $function$
declare me record; o record; v jsonb; v_n int;
begin
  select * into me from app.wh_me();
  if me.uid is null then return jsonb_build_object('ok', false, 'code', 'not_allowed'); end if;
  select x.id, x.tenant_id, x.product_name, x.manufacturer_note, x."var" as v, x.line_prices, x.has_upsell, x.total_cost
    into o from orders x where x.id = p_order_id and x.tenant_id = me.tenant_id;
  if o.id is null then return jsonb_build_object('ok', false, 'code', 'not_found'); end if;
  select count(*)::int into v_n from app.wh_order_lines(o.product_name);
  -- نفس حل السكانر بالحرف (wh_resolve_order_line): unallocated = هيقع على «غير موزع» · mismatch = المكتوب خاصية والسعر سعر
  -- خاصية تانية · price = الخاصية اتعرفت من السعر بس (البوليصة مش هتقولها)
  select coalesce(jsonb_agg(jsonb_build_object(
           'line_no', l.line_no, 'text', l.line_text, 'product_id', fam.id, 'name', fam.name, 'kind', r.gap,
           'props', case when l.line_no = 1 then nullif(btrim(coalesce(nullif(btrim(o.manufacturer_note), ''), o.v, '')), '') end,
           'by_price', case when r.gap in ('mismatch', 'price') then ch.variant_label end)
           order by l.line_no), '[]'::jsonb)
    into v
    from app.wh_order_lines(o.product_name) l
    cross join lateral app.wh_resolve_order_line(o.tenant_id, l.item_key, l.line_no, l.qty, v_n,
                         o.manufacturer_note, o.v, o.line_prices, o.has_upsell, o.total_cost) r
    join stock_products ch on ch.id = r.product_id
    join stock_products fam on fam.id = coalesce(ch.parent_id, ch.id)
   where r.gap is not null;
  return jsonb_build_object('ok', true, 'gaps', v);
end $function$;

create or replace function public.order_variant_hint(p_order_id uuid)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to 'public', 'app', 'pg_temp'
as $function$
declare
  me record; o record; r record; c record; l1 record; v_props text; v_n int;
begin
  select * into me from app.wh_me();
  if me.uid is null or me.tenant_id is null then return jsonb_build_object('ok', false, 'code', 'not_allowed'); end if;
  select x.product_name, x.manufacturer_note, x."var" as v, x.line_prices, x.has_upsell, x.total_cost into o
    from orders x where x.id = p_order_id and x.tenant_id = me.tenant_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'not_found'); end if;
  v_props := coalesce(nullif(btrim(o.manufacturer_note), ''), nullif(btrim(o.v), ''));
  if v_props is null then return jsonb_build_object('ok', true, 'child_id', null); end if;
  select l.line_no, l.item_key, l.qty into l1 from app.wh_order_lines(o.product_name) l order by l.line_no limit 1;
  if l1.item_key is null then return jsonb_build_object('ok', true, 'child_id', null, 'props', v_props); end if;
  select count(*)::int into v_n from app.wh_order_lines(o.product_name);
  -- (v92) نفس حل السكانر: الأوردر المتعدّل بسعر القطعة — القايمة بتفتح على اللي هيتخصم فعلاً
  select * into r from app.wh_resolve_order_line(me.tenant_id, l1.item_key, l1.line_no, l1.qty, v_n,
                         o.manufacturer_note, o.v, o.line_prices, o.has_upsell, o.total_cost);
  if r.state is distinct from 'posted' or r.product_id is null then
    return jsonb_build_object('ok', true, 'child_id', null, 'props', v_props);
  end if;
  select ch.id, ch.name, ch.variant_label, pr.id as parent_id, pr.name as parent_name into c
    from stock_products ch join stock_products pr on pr.id = ch.parent_id
   where ch.id = r.product_id and ch.tenant_id = me.tenant_id and coalesce(ch.active, true);
  if not found then return jsonb_build_object('ok', true, 'child_id', null, 'props', v_props); end if;
  return jsonb_build_object('ok', true, 'child_id', c.id, 'child_name', c.name, 'label', c.variant_label,
                            'parent_id', c.parent_id, 'parent_name', c.parent_name, 'props', v_props);
end $function$;

notify pgrst, 'reload schema';
