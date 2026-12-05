-- v94 — اسمين العرض لعبدالله ومحمد صابر (5 ديسمبر 2026 — بموافقة المالك «و ضيف»)
-- ✅ اتنفّذ على الحي 5 ديسمبر ~16:09 القاهرة بـexecute_sql (بيانات بس — **مش في قايمة list_migrations**؛ الملف ده مرآته).
-- اتجرّب بترانزاكشن راجعة الأول: الأسماء التلاتة القديمة زي ما هي · باقي أعمدة kpi_settings زي ما هي · kpi_board شغّالة ·
--   att_manage بتعرض «عبدالله» و«محمد صابر». مفيش تريجر على kpi_settings.
-- الأسماء دي بتظهر في شاشة الصبح (kpi_board) ونافذة الحضور (app.att_name) بدل abdallah و Dr Mohamed Saber.
-- إعادة التشغيل آمنة (نفس القيم).

update public.kpi_settings
   set display_names = display_names || jsonb_build_object(
         '71297e45-fb5c-4fa4-818d-caf7930eeab3', 'عبدالله',
         'd21dd368-f00c-4469-98e5-f5d784976d4e', 'محمد صابر')
 where tenant_id = '9c58b214-f11d-4de5-afc7-a0de0b903f36';
