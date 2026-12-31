-- v98 — المنتج سليم والطلب بعد 14 يوم = بيترفض من الأول (31 ديسمبر — قرار المالك: «لو سليم و الطلب اتقدم بعد ١٤ يوم الطلب بيترفض اصلاً»)
-- ✅ على الحي من 31 ديسمبر 2:08 صباحًا القاهرة بموافقة المالك («أيوه، انشر»).
-- العميل من الصفحة والموظف من «طلب جديد»: نفس القاعدة عند السيرفر. تاريخ تسليم مش معروف = مابيتمنعش. العيب (30 يوم) زي ما هو: علامة والفريق بيقرر.
-- الرجوع: نفس الـdo بعد تبديل b وa.
do $do$
declare e record; f text; p regprocedure;
begin
  for e in select * from (values
    ('public.return_form_submit(uuid,uuid,text,uuid,text,text,text)',
     '  begin' || chr(10) || '    insert into public.return_requests (',
     '  if p_reason = ''not_suitable'' and v_days > 14 then return jsonb_build_object(''ok'', false, ''error'', ''late''); end if;   -- (v98)' || chr(10)
     || '  begin' || chr(10) || '    insert into public.return_requests ('),
    ('public.return_staff_open(uuid,text,text,text,boolean)',
     '  begin' || chr(10) || '    insert into public.return_requests (',
     '  if p_reason = ''not_suitable'' and v_days > 14 then return jsonb_build_object(''ok'', false, ''error'', ''late''); end if;   -- (v98)' || chr(10)
     || '  begin' || chr(10) || '    insert into public.return_requests (')
  ) v(fn, a, b) loop
    p := e.fn::regprocedure; f := pg_get_functiondef(p);
    if (length(f) - length(replace(f, e.a, ''))) <> length(e.a) then raise exception 'v98 anchor في % مش مرة واحدة', e.fn; end if;
    execute replace(f, e.a, e.b);
  end loop;
end
$do$;
