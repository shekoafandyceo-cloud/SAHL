-- توزيع «غير موزع» الحالي على الخصائص — مرة واحدة · بموافقة المالك 1 ديسمبر 2026 («التوزيع نفذ»).
-- ✅ اتطبّق على الحي 1 ديسمبر 12:56 UTC (version 20261201125634).
-- بيانات بس (مفيش DDL): 9 سطور سكان اتخصمت/اترجعت على الأم بعد تعديل 28 نوفمبر، والخاصية معروفة من سعر القطعة
-- أو من المكتوب (سعر 1285 = سعر الأم في المخزون ومش مقصود — المالك أكّد — فالمكتوب «4 أدوار مدور» هو الحكم).
-- لكل سطر: حركة عكسية على الأم + نفس الحركة على الخاصية (بنفس scan_id) + السطر بيتنقل للخاصية
-- (المرتجع والتراجع بعد كده بيقروا السطر فبيرجعوا على الخاصية). إجمالي العيلة مابيتغيّرش.
-- اتجرّب بترانزاكشن راجعة الأول: الأم 0 · تيربو «4 دور» 6→4 · «5 دور مربع» 4→1 · سلم «4 دور» −5→−8 · الشبكة 0 ·
-- والتراجع عن سكان اتوزّع بيرجّع على الخاصية.
-- 🔴 ممنوع يتشغّل تاني: الحارس بيرفض (السطور مابقتش على الأم).
do $$
declare
  t uuid := '9c58b214-f11d-4de5-afc7-a0de0b903f36';
  r record; l record; v_child uuid; v_par uuid; v_a uuid; v_b uuid; v_after int; v_note text;
  v_s0 jsonb; v_s1 jsonb;
begin
  set local lock_timeout = '3s';
  select jsonb_object_agg(f, s) into v_s0 from (select split_part(name, ' — ', 1) f, sum(current_qty) s from stock_products
    where tenant_id = t and (name like 'تيربو بريمو%' or name like 'سلم معدني%') group by 1) z;
  for r in select * from (values
      (2047::bigint, '20412', 'تيربو بريمو', 'تيربو بريمو — 5 دور مربع', 'out', 2),
      (2048, '20316', 'تيربو بريمو', 'تيربو بريمو — 5 دور مربع', 'out', 1),
      (2077, '20396', 'تيربو بريمو', 'تيربو بريمو — 4 دور', 'out', 1),
      (2109, '20562', 'تيربو بريمو', 'تيربو بريمو — 4 دور', 'out', 1),
      (2065, '20453', 'سلم معدني', 'سلم معدني — 4 دور', 'out', 1),
      (2068, '20466', 'سلم معدني', 'سلم معدني — 4 دور', 'out', 1),
      (2079, '20479', 'سلم معدني', 'سلم معدني — 4 دور', 'out', 1),
      (2080, '20476', 'سلم معدني', 'سلم معدني — 4 دور', 'out', 1),
      (2184, '20245', 'سلم معدني', 'سلم معدني — 4 دور', 'in', 1)
    ) as x(line_id, uid, parent_name, child_name, dir, qty)
  loop
    select id into v_par from stock_products where tenant_id = t and name = r.parent_name and parent_id is null;
    select id into v_child from stock_products where tenant_id = t and name = r.child_name and parent_id = v_par and coalesce(active, true);
    if v_par is null or v_child is null then raise exception 'منتج مش موجود للأوردر %', r.uid; end if;
    select wl.id, wl.scan_id, wl.state, wl.movement_id, wl.product_id, wl.dir, wl.qty, s.tracking_no as trk, s.reversed_at, o.order_uid
      into l
      from wh_scan_lines wl join wh_scans s on s.id = wl.scan_id left join orders o on o.id = wl.order_id
     where wl.id = r.line_id and wl.tenant_id = t
       for update of wl;
    if l.id is null or l.state <> 'posted' or l.movement_id is null or l.product_id is distinct from v_par
       or l.dir <> r.dir or l.qty <> r.qty or l.order_uid is distinct from r.uid or l.reversed_at is not null then
      raise exception 'السطر % اتغيّر (أوردر %) — التوزيع اتلغى كله', r.line_id, r.uid;
    end if;
    v_note := 'توزيع «غير موزع» على الخاصية — أوردر ' || r.uid || ' (بموافقة المالك 1 ديسمبر)';
    insert into stock_movements (tenant_id, product_id, product_name, movement_type, qty_in, qty_out, tracking_no, movement_date, notes, scan_id, source, created_by_name)
    values (t, v_par, r.parent_name, case when r.dir = 'out' then 'in' else 'out' end,
            case when r.dir = 'out' then r.qty else 0 end, case when r.dir = 'in' then r.qty else 0 end,
            l.trk, (now() at time zone 'Africa/Cairo')::date, v_note, l.scan_id, 'repost', 'توزيع غير موزع')
    returning id into v_a;
    insert into stock_movements (tenant_id, product_id, product_name, movement_type, qty_in, qty_out, tracking_no, movement_date, notes, scan_id, source, created_by_name)
    values (t, v_child, r.child_name, r.dir,
            case when r.dir = 'in' then r.qty else 0 end, case when r.dir = 'out' then r.qty else 0 end,
            l.trk, (now() at time zone 'Africa/Cairo')::date, v_note, l.scan_id, 'repost', 'توزيع غير موزع')
    returning id into v_b;
    select current_qty into v_after from stock_products where id = v_child;
    update wh_scan_lines
       set product_id = v_child, matched_by = 'child_label', movement_id = v_b, qty_after = v_after,
           note = 'اتنقل من «غير موزع» للخاصية (توزيع 1 ديسمبر — المالك وافق)', resolved_at = now(), resolved_by_name = 'توزيع غير موزع'
     where id = r.line_id;
  end loop;
  select jsonb_object_agg(f, s) into v_s1 from (select split_part(name, ' — ', 1) f, sum(current_qty) s from stock_products
    where tenant_id = t and (name like 'تيربو بريمو%' or name like 'سلم معدني%') group by 1) z;
  if v_s0 is distinct from v_s1 then raise exception 'إجمالي العيلة اتغيّر: % → %', v_s0, v_s1; end if;
  if (select current_qty from stock_products where tenant_id = t and name = 'تيربو بريمو' and parent_id is null) <> 0
     or (select current_qty from stock_products where tenant_id = t and name = 'سلم معدني' and parent_id is null) <> 0 then
    raise exception 'الأم مابقتش صفر — التوزيع اتلغى كله';
  end if;
end $$;
