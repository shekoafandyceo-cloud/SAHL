-- ship_rank_repair_dec16 (17 ديسمبر 2026) — رجوع الأوردرات اللي اتكتب عليها «جديد» بالغلط من 16 ديسمبر 12:08 القاهرة.
-- ✅ اتطبّق على الحي 17 ديسمبر 2026 14:47 القاهرة (النسخة المسجّلة 20261217124759) بموافقة المالك — بعد ship_rank_backoff_rate_only (محتاجة app.ship_rank_part الجديدة).
--    النتيجة المقاسة: 49 أوردر (26 جامد · 18 متوسط · 5 زبالة) · 4 فضلوا «جديد» (مالهمش نسبة متخزنة) · ship_rank_at = updated_at في الـ49.
--
-- الأوردرات دي اتسألت وبوسطة ردّت بنسبة (`bosta_rate` في الخام) بس العدّ كان صفر، فاتكتبت ship_rank = NULL / ship_rank_n = 0 = «جديد».
-- هنا النسبة المتخزنة بتتكتب في ship_rank بنفس دالة السحب (app.ship_rank_part → rate_only) — **من غير ولا نداء لبوسطة**.
-- القياس 17 ديسمبر 14:00: 53 أوردر «جديد» من ساعة التغيير = 49 ليهم نسبة متخزنة (دول اللي بيتصلّحوا) + 4 مالهمش أي صف (جداد بجد — زي ما هم).
-- توزيع الـ49 = توزيع 2,911 صف معدود قبل التغيير (0% = 6.1% مقابل 6.8% · 100% = 24.5% مقابل 27.9%) — النسبة بنفس معناها.
--
--   • الشرط: اتسأل (ship_rank_at) · مالوش نسبة عند الرقمين · التليفون مااتعدّلش من ساعة السؤال · جزء واحد على الأقل «found» بعدّ صفر ونسبة رقم.
--   • ship_rank_at = now() (= updated_at بالحرف — «ختم مزامنة» في الواجهة: الحدث بيبدّل قسم النسبة بس من غير جلب) · `at` في الخام فاضل وقت السؤال
--     الأصلي و`repaired` = وقت التصليح · unknown_checks = 0 (مش هيتسأل تاني على الفاضي).
--   • بيتعاد بأمان: اللي اتصلّح بقى ليه ship_rank فمابيتمسكش تاني. الواجهة القديمة بتفضل تعرضهم «جديد» لحد ما v95 تترفع (مفيش أسوأ).
-- الرجوع (لو اتطلب): update … set ship_rank = null, ship_rank_n = 0, ship_rank_alt = null, ship_rank_alt_n = (0 لو فيه رقم إضافي)
--   where ship_rank_raw ? 'repaired' — الخام فيه كل حاجة.
-- 🔴 مفيش أي أمر حذف (درس 53).

set local lock_timeout = '4s';

with src as (
  select o.id, o.ship_rank_raw as raw, o.ship_rank_raw -> 'primary' as pr0, o.ship_rank_raw -> 'alt' as al0
  from public.orders o
  where o.ship_rank_at is not null and o.ship_rank is null and o.ship_rank_alt is null
    and o.created_at >= timestamptz '2026-12-16 09:00:00+00'
    and coalesce(o.ship_rank_raw #>> '{primary,phone10}', '') = coalesce(app.ship_rank_p10(o.phone), '')
    and coalesce(o.ship_rank_raw #>> '{alt,phone10}', '') = coalesce(app.ship_rank_p10(o.alt_phone), '')
), fx as (
  select s.id, s.raw, s.pr0, s.al0,
         -- «found» بعدّ صفر ونسبة رقم = الجزء اللي اتكتب «جديد» بالغلط
         (jsonb_typeof(s.pr0) = 'object' and coalesce((s.pr0 ->> 'found')::boolean, false)
            and coalesce((s.pr0 ->> 'delivered')::int, 0) + coalesce((s.pr0 ->> 'returned')::int, 0) = 0
            and jsonb_typeof(s.pr0 -> 'bosta_rate') = 'number') as pr_fix,
         (jsonb_typeof(s.al0) = 'object' and coalesce((s.al0 ->> 'found')::boolean, false)
            and coalesce((s.al0 ->> 'delivered')::int, 0) + coalesce((s.al0 ->> 'returned')::int, 0) = 0
            and jsonb_typeof(s.al0 -> 'bosta_rate') = 'number') as al_fix
  from src s
), nw as (
  select f.id, f.raw,
         case when f.pr_fix then app.ship_rank_part(f.pr0 ->> 'phone10', jsonb_build_object(
                'deliveredDeliveriesCount', 0, 'returnedDeliveriesCount', 0, 'deliverySuccessRate', f.pr0 -> 'bosta_rate'))
              else f.pr0 end as pr,
         case when f.al_fix then app.ship_rank_part(f.al0 ->> 'phone10', jsonb_build_object(
                'deliveredDeliveriesCount', 0, 'returnedDeliveriesCount', 0, 'deliverySuccessRate', f.al0 -> 'bosta_rate'))
              else f.al0 end as al
  from fx f
  where f.pr_fix or f.al_fix
)
update public.orders o
   set ship_rank       = (n.pr ->> 'rate')::numeric,
       ship_rank_n     = case when coalesce((n.pr ->> 'rate_only')::boolean, false) then null else o.ship_rank_n end,
       ship_rank_alt   = case when jsonb_typeof(n.al) = 'object' then (n.al ->> 'rate')::numeric end,
       ship_rank_alt_n = case when jsonb_typeof(n.al) = 'object' and coalesce((n.al ->> 'rate_only')::boolean, false) then null
                              else o.ship_rank_alt_n end,
       ship_rank_at    = now(),
       ship_rank_raw   = jsonb_build_object('at', n.raw -> 'at', 'primary', n.pr, 'alt', n.al, 'unknown_checks', 0, 'repaired', now())
  from nw n
 where o.id = n.id
   and coalesce((n.pr ->> 'bad_row')::boolean, false) = false
   and (jsonb_typeof(n.al) <> 'object' or coalesce((n.al ->> 'bad_row')::boolean, false) = false);
