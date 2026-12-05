// شاشة الصبح — البونص الجماعي + أرقام الموظف (v93 — 5 ديسمبر 2026، طلب المالك)
//
// «عاوز شاشة الـKPI بتاع البونص الجماعي … يكون ظاهر لكل واحد فيهم ع جهازه الصبح» — جوّه سهل.
//
// 🔴 الخطر اللي الهارنس ده موجود عشانه: دي أرقام ناس بتتحاسب عليها.
//    - «الهدف اتحقق» وهو ماتحققش (تقريب) = وعد بفلوس مش مستحقة · أول الشهر «88%» منفوخة = نفس الحاجة.
//    - النافذة تفتح كل تحميل (مش مرة في اليوم) أو فوق كارت الجولة أو والتاب مخفية = الموظف يتعوّد يقفلها من غير ما يقرا.
//    - الشاشة تبان لموظف والأدمن قافلها · اسم فيه HTML · نداء مع كل ↻ (Egress).
//
// اللي بيتفحص:
//   1) منطق نقي: kpiReached بالأعداد · kpiPct بالقطع لتحت · kpiPts · kpiShips · kpiScale · kpiClock · kpiPickMonth بالأيام ·
//      kpiTeamLines / kpiPersonalLines · kpiHandle · kpiWorst
//   2) الافتراضي (السيرفر مابيرجّعش حاجة) = ولا زرار ولا نافذة · الدالة مش على السيرفر = نداء واحد في الجلسة
//   3) موظف والشاشة مقفولة = ولا عنصر
//   4) موظف (إبراهيم): النافذة بتفتح لوحدها · الأرقام والنصوص · الزرار في الشريط (hit-test) · «يلا نبدأ» بضغطة حقيقية ·
//      ريلود = ماتفتحش تاني · الزرار بيفتحها · يوم جديد = بتفتح
//   5) التاب مخفية = بتستنى · لما تبان = بتفتح
//   6) محمد أشرف: الكارتين + شرط التعامل (أحمر/أخضر)
//   7) الأدمن والشاشة مقفولة: الزرار منقّط · مفيش فتح تلقائي · «افتحها للفريق» بمودال تأكيد → kpi_set_enabled · الفشل بيتقال
//   8) الكاش: ↻ جوّه 10 دقايق = مفيش نداء · بعدها = نداء · فتح بالزرار بكاش قديم = نداء في الخلفية
//   9) Esc والضغط برّه = قفل · Enter مابيقفلش (السكانر) · مفيش فوكس على زرار · صفحة السكانر: الضربة بتتسجّل والشاشة بتتقفل
//  10) XSS في الاسم واسم الزميل
//  11) هدف اتحقق (78.6%) · نص الشهر (يوم 15): الشهر الحالي + «على أقل تقدير»
//  12) كارت الجولة ظاهر = مفيش فتح تلقائي (والزرار موجود)
//  13) موبايل 390: الزرار من غير تسمية · الشريط مافاضش · النافذة جوّه الشاشة · «يلا نبدأ» ظاهر وبيقفل
//  14) الليلي: النافذة مش بيضا
//  15) التاب مفتوحة من إمبارح: نفس اليوم = ولا نداء · 1 ص = لأ · 6 ص ومخفية = لأ · بانت = نداء واحد وفتحت · اتحمّلت 12:30 ص =
//      مافتحتش وبتفتح 6 ص · النت واقع = محاولة واحدة ثم بعد نص ساعة · موظف والشاشة مقفولة = نداء في اليوم مش مع كل فوكس
//      · الموظف مشغول (نافذة تانية · بيكتب) = بتستنى وماتخطفش الفوكس
//  معايرات (كل واحدة بحارس «المرساة مش موجودة = فشل»):
//      (أ) kpiReached بالنسبة العشرية           → 1 يقع       (ب) kpiPct بالتقريب العادي     → 1 يقع
//      (ج) شيل «اتشافت النهارده»                → 4 يقع       (د) شيل حارس الجولة            → 12 يقع
//      (هـ) شيل انتظار التاب المخفية             → 5 يقع       (و) عمر الكاش = صفر            → 8 يقع
//      (ز) شيل esc من الاسم                     → 10 يقع      (ح) اختيار الشهر من غير الأيام → 4 يقع
//      (ط) فوكس على «يلا نبدأ»                  → 9 يقع       (ي) تجاهل فشل الحفظ            → 7 يقع
//      (ك) شرط التعامل من غير اسم الشهر         → 6 يقع       (ل) شيل kpiClose من whSubmit   → 9 يقع
//      (م) شيل فحص «اليوم اتغيّر»               → 15 يقع      (ن) شيل قاعدة 6 الصبح          → 15 يقع
//      (س) من غير مهلة المحاولة                 → 15 يقع      (ع) من غير «الموظف مشغول»      → 15 يقع
import { chromium } from 'playwright';
import fs from 'fs';

const APP = process.env.APP_URL || 'http://127.0.0.1:8899/index.html';
const STUB = fs.readFileSync(new URL('./stub.js', import.meta.url), 'utf8');
const JS_KPI = fs.readFileSync(new URL('../app/js/kpi/kpi.js', import.meta.url), 'utf8');
const JS_WH = fs.readFileSync(new URL('../app/js/warehouse/warehouse.js', import.meta.url), 'utf8');

const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
let bad = 0;
const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) bad++; };

const T_TEAM = [{ rate: 78, amount: 500 }, { rate: 80, amount: 1000 }, { rate: 85, amount: 2000 }];
const T_REPLY = [{ rate: 75, amount: 300 }, { rate: 85, amount: 600 }, { rate: 95, amount: 1000 }];
const T_RESCUE = [{ rate: 43, amount: 300 }, { rate: 46, amount: 600 }, { rate: 50, amount: 1000 }];
const REPLY = { start: '2026-12-01', n: 185, hit: 102, late: 55, none: 28, x_admin: 47, x_bot: 0, x_closing: 21, today: { n: 0, hit: 0 }, yday: { n: 31, hit: 20 },
  tiers: T_REPLY, split: 2, mine: true, team: ['محمد أشرف'], window: { from: '11:00', to: '19:00' } };
const RESCUE = { cur: { start: '2026-12-01', ships: 89, delivered: 25, returned: 31, open: 33 }, prev: { start: '2026-11-01', ships: 479, delivered: 194, returned: 285, open: 0 },
  handle: { in_shift: 57, in_1h: 47, off_due: 43, off_ok: 41, min: 90 }, tiers: T_RESCUE, mine: true, team: [] };
const board = (over) => Object.assign({ ok: true, enabled: true, configured: true, trial: true, is_admin: false, name: 'إبراهيم',
  now: '2026-12-05T07:00:00Z', today: '2026-12-05',
  team: { cur: { start: '2026-12-01', delivered: 84, returned: 11, open: 31 }, prev: { start: '2026-11-01', delivered: 831, returned: 275, open: 5 },
          yday: { delivered: 28, returned: 23 }, tiers: T_TEAM },
  reply: REPLY }, over || {});

async function boot(opts) {
  opts = opts || {};
  const page = await browser.newPage({ viewport: opts.viewport || { width: 1366, height: 860 } });
  page.on('pageerror', e => { console.log('  ✗ pageerror:', e.message); bad++; });
  if (opts.role) await page.addInitScript((r) => { window.__ROLE = r; }, opts.role);
  await page.addInitScript(STUB);
  await page.addInitScript((o) => {
    if (o.board !== undefined) window.__KPI_BOARD = o.board;
    if (o.missing) window.__KPI_MISSING = true;
    if (o.setFail) window.__KPI_SET_FAIL = true;
    if (o.tour) { try { localStorage.removeItem('sahl_tour_done_u1'); } catch (e) {} }
    if (o.hidden) { window.__HIDDEN = true; Object.defineProperty(document, 'hidden', { get() { return !!window.__HIDDEN; }, configurable: true }); }
    // مرة واحدة لكل صفحة (الـinit script بيشتغل مع كل ريلود — من غير الحارس ده «اتشافت» كانت هتتكتب تاني)
    if (!sessionStorage.getItem('__kpi_setup')) {
      sessionStorage.setItem('__kpi_setup', '1');
      if (o.seen) localStorage.setItem('sahl_kpi_seen_u1', o.seen);
      if (o.dark) localStorage.setItem('sahl_dark', '1');
    }
  }, { board: opts.board, missing: !!opts.missing, setFail: !!opts.setFail, tour: !!opts.tour, hidden: !!opts.hidden, seen: opts.seen || '', dark: !!opts.dark });
  if (opts.init) await page.addInitScript(opts.init);
  for (const [pat, fn] of (opts.routes || [])) await page.route(pat, fn);
  await page.goto(opts.path ? APP.replace(/\/index\.html$/, opts.path) : APP, { waitUntil: 'networkidle' });
  await page.waitForSelector(opts.path === '/warehouse' ? '#page-warehouse' : '#page-orders', { state: 'visible', timeout: 10000 });
  await page.waitForFunction(() => (window.__calls || []).some(c => c.rpc === 'kpi_board'), null, { timeout: 10000 });
  await page.waitForTimeout(250);
  return page;
}
const calls = (page, name) => page.evaluate((n) => (window.__calls || []).filter(c => c.rpc === n).map(c => c.args), name || 'kpi_board');
const isOpen = (page) => page.evaluate(() => { const b = document.getElementById('kpi-bd'); return !!(b && b.classList.contains('open')); });
const txt = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); return e ? e.textContent.replace(/\s+/g, ' ').trim() : null; }, sel);
const has = (page, sel) => page.evaluate((s) => !!document.querySelector(s), sel);
// hit-test: نص العنصر لازم يرجّع العنصر نفسه (أو ابن ليه) — درس 31/35
const hit = (page, sel) => page.evaluate((s) => {
  const e = document.querySelector(s); if (!e) return 'مفيش عنصر';
  e.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  const r = e.getBoundingClientRect(); if (!r.width || !r.height) return 'مقاسه صفر';
  const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return t && (t === e || e.contains(t)) ? '' : ('فوقه: ' + (t ? (t.id || t.className || t.tagName) : 'null'));
}, sel);
const swap = (from, to) => async (route) => {
  if (!JS_KPI.includes(from)) { console.log('  ✗ مرساة المعايرة مش موجودة:', from.slice(0, 70)); bad++; }
  await route.fulfill({ status: 200, contentType: 'application/javascript; charset=utf-8', body: JS_KPI.split(from).join(to) });
};
const KPI_ROUTE = '**/js/kpi/kpi.js';
const WH_ROUTE = '**/js/warehouse/warehouse.js';
const swapWh = (from, to) => async (route) => {
  if (!JS_WH.includes(from)) { console.log('  ✗ مرساة المعايرة مش موجودة:', from.slice(0, 70)); bad++; }
  await route.fulfill({ status: 200, contentType: 'application/javascript; charset=utf-8', body: JS_WH.split(from).join(to) });
};
// صفحة السكانر: رد بسيط لـwh_* (نفس شكل test-warehouse) — الباقي من الستب
const WH_HOOK = `window.__RPC_HOOK = function(name, args){
  if(String(name).indexOf('wh_') !== 0) return null;
  if(name === 'wh_board') return { data:{ ok:true, enabled:true, baseline_at:'2026-10-15T13:38:32Z', hold_cancel_requested:true, is_admin:false,
    counts:{ not_scanned:0, not_scanned_old:0, pile:0, pull:0, leak:0, leak_cancelled:0, stale_pile:0, courier:0, courier_scanned:0, closed_unscanned:0, out_today:0, in_today:0, unmatched_lines:0, negative_products:0 },
    lists:{ not_scanned:[], pile:[], pull:[], leak:[], courier:[], closed_unscanned:[], today:[] },
    returns:{ counts:{ courier:0, courier_done:0, closed_today:0, scanned_today:0, missing:0, missing_old:0, transit:0 }, courier:[], missing:[], scanned:[], transit:[] } }, error:null };
  if(name === 'wh_scan') return { data:{ ok:true, code:'out_ok', tone:'ok', dir:'out', applied:true, scan_id:501,
    order:{ id:'o-1', uid:'18201', first_name:'منى', status:'BOSTA AUTO', tracking_no:'JEG000538937803', pieces:1, items:[{ text:'منظم المطبخ المتكامل', qty:1 }] },
    lines:[{ text:'منظم المطبخ المتكامل', qty:1, dir:'out', state:'posted', matched_by:'exact', product_id:'p1', product_name:'منظم المطبخ المتكامل', qty_after:61 }], warnings:[], options:[], dry:false }, error:null };
  return { data:{ ok:true, code:'ok' }, error:null };
};`;
// ضربة سكانر زي الجهاز: الزرار الفعلي (e.code) ورا بعض + Enter — على العنصر اللي عليه الفوكس
const scanBurst = (page, code) => page.evaluate((code) => {
  const t = () => document.activeElement || document.body;
  for (const ch of code.split('')) t().dispatchEvent(new KeyboardEvent('keydown', { code: /\d/.test(ch) ? 'Digit' + ch : 'Key' + ch, key: ch, bubbles: true, cancelable: true }));
  t().dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter', key: 'Enter', bubbles: true, cancelable: true }));
}, code);
const pure = (page) => page.evaluate(async () => {
  const m = await import('./js/kpi/kpi.js');
  const T = [{ rate: 78, amount: 500 }, { rate: 80, amount: 1000 }, { rate: 85, amount: 2000 }];
  const st = (a, b) => m.kpiTierState(a, b, T);
  return {
    reach57: m.kpiReached(57, 43, 57), reach78: m.kpiReached(39, 11, 78), reachNo: m.kpiReached(389, 111, 78), reachEmpty: m.kpiReached(0, 0, 78),
    pct7796: m.kpiPct(77.96), pct78: m.kpiPct(78), pctNull: m.kpiPct(null), pct7513: m.kpiPct(831 / 1106 * 100),
    pts: [m.kpiPts(1), m.kpiPts(2), m.kpiPts(7), m.kpiPts(11), m.kpiPts(2.864), m.kpiPts(0.04), m.kpiPts(19.865)],
    ships: [m.kpiShips(1), m.kpiShips(2), m.kpiShips(5), m.kpiShips(61), m.kpiShips(1200)],
    scaleT: m.kpiScale(T), scaleR: m.kpiScale([{ rate: 75, amount: 1 }, { rate: 85, amount: 1 }, { rate: 95, amount: 1 }]),
    clock: [m.kpiClock('11:00'), m.kpiClock('19:00'), m.kpiClock('00:30'), m.kpiClock('12:05')],
    pick5: m.kpiPickMonth({ delivered: 84, returned: 11, open: 31 }, { delivered: 831, returned: 275, open: 5 }, 30, 5).main,
    pick11: m.kpiPickMonth({ delivered: 300, returned: 90, open: 40 }, { delivered: 831, returned: 275, open: 0 }, 30, 11).main,
    pick11few: m.kpiPickMonth({ delivered: 8, returned: 2, open: 3 }, { delivered: 831, returned: 275, open: 0 }, 30, 11).main,
    pickNoPrev: m.kpiPickMonth({ delivered: 8, returned: 2, open: 3 }, { delivered: 0, returned: 0, open: 0 }, 30, 3).main,
    linesBelow: m.kpiTeamLines(st(831, 275), false), linesHit: m.kpiTeamLines(st(912, 248), false), linesTop: m.kpiTeamLines(st(860, 140), true),
    linesNone: m.kpiTeamLines(st(0, 0), false),
    persBelow: m.kpiPersonalLines(m.kpiTierState(102, 83, [{ rate: 75, amount: 300 }, { rate: 85, amount: 600 }]), 2, false),
    persHit: m.kpiPersonalLines(m.kpiTierState(80, 20, [{ rate: 75, amount: 300 }, { rate: 85, amount: 600 }]), 2, false),
    persOne: m.kpiPersonalLines(m.kpiTierState(194, 285, [{ rate: 43, amount: 300 }, { rate: 46, amount: 600 }]), 1, true),
    handleOk: m.kpiHandle({ in_shift: 57, in_1h: 49, off_due: 43, off_ok: 41, min: 90 }), handleBad: m.kpiHandle({ in_shift: 57, in_1h: 47, off_due: 43, off_ok: 41, min: 90 }),
    handleNone: m.kpiHandle({}).rate, worst: m.kpiPct(m.kpiWorst({ delivered: 300, returned: 90, open: 40 })),
    chip: m.kpiChipState({ today: '2026-12-05', team: { cur: { start: '2026-12-01', delivered: 84, returned: 11, open: 31 }, prev: { start: '2026-11-01', delivered: 831, returned: 275, open: 5 } } })
  };
});

// ── 1) منطق نقي ─────────────────────────────────────────────────────────────
console.log('── 1) منطق نقي');
{
  const p = await boot();
  const r = await pure(p);
  ok(r.reach57 === true && r.reach78 === true && r.reachNo === false && r.reachEmpty === false, '1أ) kpiReached بالأعداد: 57 من 100 عند 57% = اتحقق · 389 من 500 عند 78% = لأ · من غير مقام = لأ');
  ok(r.pct7796 === '77.9%' && r.pct78 === '78.0%' && r.pctNull === '—' && r.pct7513 === '75.1%', '1ب) kpiPct بالقطع لتحت: 77.96 → «77.9%» (مش 78.0) — ' + [r.pct7796, r.pct78, r.pct7513].join(' · '));
  ok(JSON.stringify(r.pts) === JSON.stringify(['نقطة واحدة', 'نقطتين', '7 نقط', '11 نقطة', '2.9 نقطة', '0.1 نقطة', '19.9 نقطة']), '1ج) kpiPts بالصيغة العربي وبالتقريب لفوق — ' + r.pts.join(' · '));
  ok(JSON.stringify(r.ships) === JSON.stringify(['شحنة واحدة', 'شحنتين', '5 شحنات', '61 شحنة', '1,200 شحنة']), '1د) kpiShips — ' + r.ships.join(' · '));
  ok(r.scaleT.lo === 70 && r.scaleT.hi === 88 && r.scaleR.lo === 51 && r.scaleR.hi === 100, '1هـ) kpiScale زي التصميم: 78/80/85 → 70..88 · 75/85/95 → 51..100');
  ok(JSON.stringify(r.clock) === JSON.stringify(['11:00 ص', '7:00 م', '12:30 ص', '12:05 م']), '1و) kpiClock — ' + r.clock.join(' · '));
  ok(r.pick5 === 'prev' && r.pick11 === 'cur' && r.pick11few === 'prev' && r.pickNoPrev === 'cur', '1ز) kpiPickMonth: يوم 5 = الشهر اللي بيتقفل (حتى لو 95 اتحسموا) · يوم 11 = الحالي · شحنات قليلة = اللي فات · مفيش شهر فات = الحالي');
  ok(r.linesBelow.length === 1 && r.linesBelow[0] === 'فاضل 2.9 نقطة على أول هدف.', '1ح) تحت أول هدف: «' + r.linesBelow[0] + '»');
  ok(r.linesHit.length === 2 && r.linesHit[0] === 'الهدف الأول اتحقق. لو الشهر قفل كده: 500 جنيه لكل واحد.' && r.linesHit[1] === 'فاضل 1.4 نقطة على هدف الـ 1,000 جنيه.', '1ط) 78.6%: «' + r.linesHit.join(' / ') + '»');
  ok(r.linesTop.length === 1 && r.linesTop[0] === 'أعلى هدف اتحقق. الشهر قفل على كده: 2,000 جنيه لكل واحد.', '1ي) 86% والشهر اتقفل: «' + r.linesTop[0] + '»');
  ok(r.linesNone[0] === 'لسه مفيش شحنات اتحسمت.', '1ك) من غير شحنات محسومة = مفيش نسبة');
  ok(r.persBelow[0] === 'فاضل 19.9 نقطة على أول درجة: 150 جنيه لكل واحد.' && r.persHit[0] === 'الدرجة الأولى اتحققت. لو الشهر قفل كده: 150 جنيه لكل واحد.' && r.persHit[1] === 'فاضل 5 نقط على درجة الـ 300 جنيه لكل واحد.',
    '1ل) المكافأة المشتركة بتتقسم على 2 — «' + r.persBelow[0] + '» · «' + r.persHit[1] + '»');
  ok(r.persOne[0] === 'فاضل 2.5 نقطة على أول درجة: 300 جنيه.', '1م) مكافأة لواحد من غير «لكل واحد»: «' + r.persOne[0] + '»');
  ok(r.handleOk.pass === true && r.handleOk.ok === 90 && r.handleOk.total === 100 && r.handleBad.pass === false && r.handleNone === null, '1ن) شرط التعامل: 90 من 100 عند 90% = اتحقق · 88 = لأ · مفيش استثناءات = مفيش سطر');
  ok(r.worst === '69.7%', '1س) أقل تقدير: 300 ÷ (300+90+40) = ' + r.worst);
  ok(r.chip && r.chip.text === '75.1%' && r.chip.month === 'نوفمبر' && r.chip.main === 'prev', '1ع) رقم الزرار يوم 5 = نوفمبر 75.1%');
  await p.close();
}
{
  const p = await boot({ routes: [[KPI_ROUTE, swap('  return a * 100 >= Number(tierRate) * (a + b) - 1e-9;', '  return (a / (a + b)) * 100 >= Number(tierRate);')]] });
  const r = await pure(p);
  ok(r.reach57 === false, '(أ) معايرة: kpiReached بالنسبة العشرية → 57 من 100 عند 57% مابيتحققش (0.57×100 = 56.99999) → 1أ بيقع');
  await p.close();
}
{
  const p = await boot({ routes: [[KPI_ROUTE, swap("  return (Math.floor(x * 10 + 1e-9) / 10).toFixed(1) + '%';", "  return x.toFixed(1) + '%';")]] });
  const r = await pure(p);
  ok(r.pct7796 === '78.0%', '(ب) معايرة: kpiPct بالتقريب العادي → 77.96 بتتعرض «78.0%» → 1ب بيقع');
  await p.close();
}

// ── 2) الافتراضي + الدالة مش على السيرفر ─────────────────────────────────────
console.log('── 2–3) من غير شاشة');
{
  let p = await boot();
  ok(!(await has(p, '#kpi-chip')) && !(await isOpen(p)) && (await calls(p)).length === 1, '2أ) السيرفر مابيرجّعش حاجة = ولا زرار ولا نافذة · نداء واحد');
  await p.close();
  p = await boot({ missing: true });
  await p.click('#rbtn'); await p.waitForTimeout(250); await p.click('#rbtn'); await p.waitForTimeout(250);
  ok(!(await has(p, '#kpi-chip')) && (await calls(p)).length === 1, '2ب) الدالة مش على السيرفر (PGRST202) = نداء واحد في الجلسة حتى بعد ↻ مرتين — ' + (await calls(p)).length);
  await p.close();
  p = await boot({ role: 'employee', board: { ok: true, enabled: false, configured: true, is_admin: false } });
  ok(!(await has(p, '#kpi-chip')) && !(await isOpen(p)), '3) موظف والشاشة مقفولة = ولا زرار ولا نافذة');
  await p.close();
  p = await boot({ board: { ok: true, enabled: false, configured: false, is_admin: true } });
  ok(!(await has(p, '#kpi-chip')) && !(await isOpen(p)), '3ب) متجر من غير إعداد = ولا عنصر حتى للأدمن');
  await p.close();
}

// ── 4) موظف: النافذة والزرار ─────────────────────────────────────────────────
console.log('── 4) موظف — النافذة بتفتح لوحدها مرة في اليوم');
{
  const p = await boot({ role: 'employee', board: board() });
  ok(await isOpen(p), '4أ) النافذة فتحت لوحدها');
  ok((await txt(p, '#kpi-title')) === 'صباح الخير يا إبراهيم', '4ب) «' + (await txt(p, '#kpi-title')) + '»');
  ok((await txt(p, '#kpi-team-title')) === 'نوفمبر بيتقفل على' && (await txt(p, '#kpi-team-rate')) === '75.1%', '4ج) كارت الفريق يوم 5: «نوفمبر بيتقفل على» 75.1% — مش «88.4%» بتاعة ديسمبر');
  ok((await txt(p, '#kpi-team .kpi-card-s')) === 'فاضل 5 شحنات في الطريق' && (await txt(p, '#kpi-team-msg')) === 'فاضل 2.9 نقطة على أول هدف.', '4د) «' + (await txt(p, '#kpi-team .kpi-card-s')) + '» · «' + (await txt(p, '#kpi-team-msg')) + '»');
  const sub = await txt(p, '#kpi-team-sub');
  ok(/^ديسمبر لسه في أوله/.test(sub || '') && /اتسلّم\s*84/.test(sub) && /اترجع\s*11/.test(sub) && /في الطريق\s*31/.test(sub), '4هـ) «ديسمبر لسه في أوله»: 84 · 11 · 31');
  ok(/اتسلّم 28/.test(await txt(p, '#kpi-yday')) && /اترجع 23/.test(await txt(p, '#kpi-yday')), '4و) امبارح: اتسلّم 28 · اترجع 23');
  const tiers = await p.evaluate(() => [...document.querySelectorAll('#kpi-team .kpi-tier')].map(e => e.textContent.replace(/\s+/g, ' ').trim() + (e.classList.contains('on') ? ' ✓' : '')));
  ok(JSON.stringify(tiers) === JSON.stringify(['عند 78%500 جنيه', 'عند 80%1,000 جنيه', 'عند 85%2,000 جنيه']), '4ز) المستويات من السيرفر ومفيش واحد متعلّم — ' + tiers.join(' | '));
  const rep = await txt(p, '#kpi-reply');
  ok((await txt(p, '#kpi-reply-rate')) === '55.1%' && /مشتركة مع محمد أشرف/.test(rep) && /اترد على 102 من 185 عميل/.test(rep) && /فاضل 19\.9 نقطة على أول درجة: 150 جنيه لكل واحد\./.test(rep),
    '4ح) كارت الرد: 55.1% · مشتركة مع محمد أشرف · 150 جنيه لكل واحد');
  ok(/من 11:00 ص لحد 7:00 م/.test(rep) && /امبارح: 20 من 31/.test(rep) && !/النهارده:/.test(rep), '4ط) وقت الحساب وامبارح (والنهارده مابيتعرضش وهو صفر)');
  ok(!(await has(p, '#kpi-rescue')) && !(await has(p, '#kpi-admin')), '4ي) مفيش كارت إنقاذ ولا زرار الأدمن عند إبراهيم');
  ok((await txt(p, '.kpi-tag.blue')) === 'شهر تجربة' && /لسه مفيش صرف ولا خصم/.test(await txt(p, '.kpi-trial')), '4ك) «شهر تجربة» + سطر التوضيح');
  ok((await hit(p, '#kpi-go')) === '', '4ل) «يلا نبدأ» مش مدفون — ' + (await hit(p, '#kpi-go')));
  await p.click('#kpi-go');
  ok(!(await isOpen(p)), '4م) ضغطة حقيقية على «يلا نبدأ» قفلت النافذة');
  ok((await p.evaluate(() => localStorage.getItem('sahl_kpi_seen_u1'))) === '2026-12-05', '4ن) «اتشافت» اتسجّلت بيوم السيرفر');
  const chip = await txt(p, '#kpi-chip');
  ok(chip === 'نسبة التسليم75.1%' && (await hit(p, '#kpi-chip')) === '' && !(await p.evaluate(() => document.getElementById('kpi-chip').classList.contains('off'))), '4س) الزرار في الشريط: «' + chip + '» ومش مدفون');
  ok(await p.evaluate(() => { const tr = document.querySelector('.topbar .tright'); return tr && tr.firstElementChild && tr.firstElementChild.id === 'kpi-chip'; }), '4ع) الزرار أول عنصر في الشريط (قبل التاريخ)');
  await p.reload({ waitUntil: 'networkidle' });
  await p.waitForFunction(() => (window.__calls || []).some(c => c.rpc === 'kpi_board')); await p.waitForTimeout(250);
  ok(!(await isOpen(p)) && (await has(p, '#kpi-chip')), '4ف) ريلود في نفس اليوم = مافتحتش تاني والزرار موجود');
  await p.click('#kpi-chip');
  ok(await isOpen(p), '4ص) ضغطة حقيقية على الزرار فتحتها');
  await p.close();
  const p2 = await boot({ role: 'employee', board: board(), seen: '2026-12-04' });
  ok(await isOpen(p2), '4ق) يوم جديد (آخر مرة إمبارح) = بتفتح');
  await p2.close();
}
{
  const p = await boot({ role: 'employee', board: board(), seen: '2026-12-05', routes: [[KPI_ROUTE, swap(' || tourUp() || seenToday(d)) {', ' || tourUp()) {')]] });
  ok(await isOpen(p), '(ج) معايرة: شيل «اتشافت النهارده» → بتفتح تاني في نفس اليوم → 4ف بيقع');
  await p.close();
}
{
  const p = await boot({ role: 'employee', board: board(), routes: [[KPI_ROUTE, swap('  var early = isFinite(day) && day >= 1 && day <= KPI_CLOSING_DAYS;', '  var early = false;')]] });
  ok((await txt(p, '#kpi-team-rate')) === '88.4%', '(ح) معايرة: اختيار الشهر من غير الأيام → يوم 5 بيعرض ديسمبر «88.4%» → 4ج بيقع');
  await p.close();
}

// ── 5) التاب مخفية ───────────────────────────────────────────────────────────
console.log('── 5) التاب مخفية');
{
  const p = await boot({ role: 'employee', board: board(), hidden: true });
  ok(!(await isOpen(p)) && (await p.evaluate(() => localStorage.getItem('sahl_kpi_seen_u1'))) === null, '5أ) التاب مخفية = مافتحتش ومااتسجّلتش «اتشافت»');
  await p.evaluate(() => { window.__HIDDEN = false; document.dispatchEvent(new Event('visibilitychange')); });
  await p.waitForTimeout(150);
  ok(await isOpen(p), '5ب) التاب بانت = فتحت');
  await p.close();
  const p2 = await boot({ role: 'employee', board: board(), hidden: true });
  // تاب تانية عرضتها والتاب دي لسه مخفية
  await p2.evaluate(() => { localStorage.setItem('sahl_kpi_seen_u1', '2026-12-05'); window.__HIDDEN = false; document.dispatchEvent(new Event('visibilitychange')); });
  await p2.waitForTimeout(150);
  ok(!(await isOpen(p2)), '5ج) تاب تانية عرضتها النهارده = دي ماتفتحش لما تبان');
  await p2.close();
}
{
  const p = await boot({ role: 'employee', board: board(), hidden: true, routes: [[KPI_ROUTE, swap('  if (document.hidden || userBusy() || attHolds()) { kpi.pending = true; return; }', '  if (userBusy() || attHolds()) { kpi.pending = true; return; }')]] });
  ok(await isOpen(p), '(هـ) معايرة: شيل انتظار التاب المخفية → بتفتح ومحدش شايفها → 5أ بيقع');
  await p.close();
}

// ── 6) محمد أشرف ────────────────────────────────────────────────────────────
console.log('── 6) محمد أشرف — الكارتين');
{
  const p = await boot({ role: 'employee', board: board({ name: 'محمد أشرف', reply: Object.assign({}, REPLY, { team: ['إبراهيم'] }), rescue: RESCUE }) });
  const rs = await txt(p, '#kpi-rescue');
  ok((await has(p, '#kpi-reply')) && (await txt(p, '#kpi-rescue-rate')) === '40.5%' && /فاضل 2\.5 نقطة على أول درجة: 300 جنيه\./.test(rs), '6أ) الكارتين · الإنقاذ يوم 5 = نوفمبر 40.5% · «فاضل 2.5 نقطة على أول درجة: 300 جنيه.»');
  ok(/نوفمبر: من 479 شحنة عليها استثناء واتحسمت، اتسلّم 194\./.test(rs) && /ديسمبر لحد دلوقتي: اتسلّم 25 · رجع 31 · لسه مفتوح 33/.test(rs), '6ب) سطر نوفمبر وسطر ديسمبر');
  ok(await p.evaluate(() => { const c = document.getElementById('kpi-cond'); return !!c && c.classList.contains('bad') && /88\.0%/.test(c.textContent) && /88 من 100/.test(c.textContent); }), '6ج) شرط التعامل 88 من 100 (تحت 90%) = أحمر');
  ok(/ديسمبر لحد دلوقتي: 88\.0%/.test(await txt(p, '#kpi-cond')), '6ج-2) الشرط بيقول «ديسمبر لحد دلوقتي» — مش «دلوقتي» تحت أرقام نوفمبر (الشرط محسوب للشهر الحالي بس)');
  ok(/مشتركة مع إبراهيم/.test(await txt(p, '#kpi-reply')), '6د) كارت الرد «مشتركة مع إبراهيم»');
  await p.close();
  const pk = await boot({ role: 'employee', board: board({ name: 'محمد أشرف', rescue: RESCUE }),
    routes: [[KPI_ROUTE, swap("esc(kpiMonthName(rs.cur.start)) + ' لحد دلوقتي: <b dir=\"ltr\">'", "'دلوقتي <b dir=\"ltr\">'")]] });
  ok(!/ديسمبر لحد دلوقتي: 88\.0%/.test(await txt(pk, '#kpi-cond')), '(ك) معايرة: «دلوقتي» من غير اسم الشهر → 6ج-2 بيقع');
  await pk.close();
  const p2 = await boot({ role: 'employee', board: board({ name: 'محمد أشرف', rescue: Object.assign({}, RESCUE, { handle: { in_shift: 57, in_1h: 49, off_due: 43, off_ok: 41, min: 90 } }) }) });
  ok(await p2.evaluate(() => { const c = document.getElementById('kpi-cond'); return !!c && c.classList.contains('ok') && /90\.0%/.test(c.textContent); }), '6هـ) 90 من 100 = أخضر');
  await p2.close();
  const p3 = await boot({ role: 'employee', board: board({ name: 'عبدالله', reply: undefined }) });
  ok((await isOpen(p3)) && !(await has(p3, '#kpi-reply')) && (await p3.evaluate(() => document.querySelector('.kpi-cols').classList.contains('one') && document.querySelectorAll('.kpi-col').length === 1)), '6و) موظف من غير أرقام فردية = عمود الفريق بس');
  await p3.close();
}

// ── 7) الأدمن ────────────────────────────────────────────────────────────────
console.log('── 7) الأدمن — الشاشة مقفولة للفريق');
const ADMIN = () => board({ is_admin: true, enabled: false, name: 'شيكو', reply: Object.assign({}, REPLY, { mine: false, team: ['إبراهيم', 'محمد أشرف'] }), rescue: Object.assign({}, RESCUE, { mine: false, team: ['محمد أشرف'] }) });
{
  const p = await boot({ board: ADMIN() });
  ok(!(await isOpen(p)) && (await p.evaluate(() => { const c = document.getElementById('kpi-chip'); return !!c && c.classList.contains('off'); })), '7أ) مفيش فتح تلقائي والزرار منقّط (مقفولة للفريق)');
  await p.click('#kpi-chip');
  ok((await isOpen(p)) && /مقفولة للفريق/.test(await txt(p, '#kpi-admin')) && (await txt(p, '#kpi-toggle')) === 'افتحها للفريق', '7ب) الزرار فتحها · «🔒 مقفولة للفريق» + «افتحها للفريق»');
  ok(/إبراهيم ومحمد أشرف/.test(await txt(p, '#kpi-reply')) && /محمد أشرف/.test(await txt(p, '#kpi-rescue .kpi-card-top')) && /أرقام الموظفين/.test(await txt(p, '.kpi-cols')), '7ج) كروت الموظفين بأسمائهم');
  ok(/فاضل 19\.9 نقطة على أول درجة: 150 جنيه لكل واحد\./.test(await txt(p, '#kpi-reply')), '7د) المكافأة المشتركة عند الأدمن بنفس القسمة');
  await p.click('#kpi-toggle');
  await p.waitForSelector('#cmodal-backdrop', { state: 'visible' });
  ok((await calls(p, 'kpi_set_enabled')).length === 0 && (await hit(p, '#cmodal-ok')) === '', '7هـ) مودال تأكيد فوق النافذة (مش مدفون) ومفيش نداء قبل التأكيد');
  await p.click('#cmodal-ok'); await p.waitForTimeout(200);
  const set = await calls(p, 'kpi_set_enabled');
  ok(set.length === 1 && set[0].p_on === true, '7و) التأكيد = kpi_set_enabled(true) مرة واحدة');
  ok(/الفريق شايف الشاشة دي/.test(await txt(p, '#kpi-admin')) && (await txt(p, '#kpi-toggle')) === 'اقفلها' && !(await p.evaluate(() => document.getElementById('kpi-chip').classList.contains('off'))), '7ز) النافذة والزرار اتحدّثوا: «✅ الفريق شايف» + «اقفلها»');
  await p.close();
  const p2 = await boot({ board: ADMIN(), setFail: true });
  await p2.click('#kpi-chip'); await p2.click('#kpi-toggle'); await p2.waitForSelector('#cmodal-backdrop', { state: 'visible' }); await p2.click('#cmodal-ok'); await p2.waitForTimeout(200);
  ok(/مقفولة للفريق/.test(await txt(p2, '#kpi-admin')) && (await has(p2, '.kpi-err')) && (await p2.evaluate(() => document.getElementById('kpi-chip').classList.contains('off'))), '7ح) الحفظ اترفض = رسالة والحالة زي ما هي');
  await p2.close();
  const p3 = await boot({ board: Object.assign(ADMIN(), { enabled: true }) });
  ok(await isOpen(p3), '7ط) الأدمن والشاشة مفتوحة للفريق = بتفتحله لوحدها زيهم');
  await p3.close();
}
{
  const p = await boot({ board: ADMIN(), setFail: true, routes: [[KPI_ROUTE, swap("    if (r && r.error || !res || res.ok !== true) {", "    if (false) {")]] });
  await p.click('#kpi-chip'); await p.click('#kpi-toggle'); await p.waitForSelector('#cmodal-backdrop', { state: 'visible' }); await p.click('#cmodal-ok'); await p.waitForTimeout(200);
  ok(!(await has(p, '.kpi-err')), '(ي) معايرة: تجاهل فشل الحفظ → مفيش رسالة → 7ح بيقع');
  await p.close();
}

// ── 8) الكاش ─────────────────────────────────────────────────────────────────
console.log('── 8) الكاش (Egress)');
{
  const p = await boot({ role: 'employee', board: board(), seen: '2026-12-05' });
  await p.click('#rbtn'); await p.waitForTimeout(250); await p.click('#rbtn'); await p.waitForTimeout(250);
  ok((await calls(p)).length === 1, '8أ) ↻ مرتين جوّه 10 دقايق = مفيش نداء تاني — ' + (await calls(p)).length);
  await p.click('#kpi-chip'); await p.waitForTimeout(150);
  ok((await calls(p)).length === 1 && (await isOpen(p)), '8ب) فتح النافذة بكاش طازة = مفيش نداء');
  await p.click('#kpi-go');
  // 3 دقايق عدّت: ↻ لسه من الكاش · فتح النافذة = نداء في الخلفية
  await p.evaluate(() => { const real = Date.now.bind(Date); const t0 = real(); Date.now = () => real() + 3 * 60 * 1000 + (real() - t0); });
  await p.click('#rbtn'); await p.waitForTimeout(250);
  ok((await calls(p)).length === 1, '8ج) بعد 3 دقايق ↻ = لسه من الكاش');
  await p.evaluate(() => { window.__KPI_BOARD.team.prev.delivered = 900; });
  await p.click('#kpi-chip'); await p.waitForTimeout(300);
  ok((await calls(p)).length === 2 && (await txt(p, '#kpi-team-rate')) === '76.5%', '8د) فتح النافذة بكاش أقدم من دقيقتين = نداء واحد والنافذة اترسمت بالجديد (76.5%)');
  await p.click('#kpi-go');
  await p.evaluate(() => { const real = Date.now.bind(Date); Date.now = () => real() + 30 * 60 * 1000; });
  await p.click('#rbtn'); await p.waitForTimeout(250);
  ok((await calls(p)).length === 3 && !(await isOpen(p)), '8هـ) بعد 10 دقايق ↻ = نداء جديد (والنافذة مافتحتش — اتشافت النهارده)');
  await p.close();
}
{
  const p = await boot({ role: 'employee', board: board(), seen: '2026-12-05', routes: [[KPI_ROUTE, swap('export var KPI_TTL_MS = 10 * 60 * 1000;', 'export var KPI_TTL_MS = 0;')]] });
  await p.click('#rbtn'); await p.waitForTimeout(250); await p.click('#rbtn'); await p.waitForTimeout(250);
  ok((await calls(p)).length >= 3, '(و) معايرة: عمر الكاش = صفر → كل ↻ بنداء → 8أ بيقع');
  await p.close();
}

// ── 9) القفل ─────────────────────────────────────────────────────────────────
console.log('── 9) Esc · برّه الصندوق · Enter');
{
  const p = await boot({ role: 'employee', board: board() });
  ok(await p.evaluate(() => { const a = document.activeElement; return !!a && a.id === 'kpi-box'; }), '9أ) الفوكس على الصندوق نفسه مش على زرار');
  await p.keyboard.press('Enter'); await p.keyboard.type('JEG000538937803'); await p.keyboard.press('Enter'); await p.waitForTimeout(100);
  ok(await isOpen(p), '9ب) Enter وضربة سكانر مابيقفلوش النافذة');
  await p.keyboard.press('Escape'); await p.waitForTimeout(100);
  ok(!(await isOpen(p)), '9ج) Esc بيقفل');
  await p.click('#kpi-chip');
  await p.mouse.click(8, 8); await p.waitForTimeout(100);
  ok(!(await isOpen(p)), '9د) الضغط برّه الصندوق بيقفل');
  await p.click('#kpi-chip'); await p.click('#kpi-x'); await p.waitForTimeout(100);
  ok(!(await isOpen(p)), '9هـ) ✕ بيقفل');
  await p.close();
}
{
  // صفحة السكانر: الشاشة مفتوحة فوقها والموظف ضرب طرد = السكان بيتسجّل والشاشة بتتقفل (الكارت مايفضلش مستخبي)
  const p = await boot({ role: 'employee', board: board(), path: '/warehouse', init: WH_HOOK });
  ok(await isOpen(p), '9و) صفحة السكانر: الشاشة بتفتح فوقها عادي');
  await scanBurst(p, 'JEG000538937803'); await p.waitForTimeout(400);
  const sc = (await calls(p, 'wh_scan')).map(a => a && a.p_code);
  ok(sc.length === 1 && sc[0] === 'JEG000538937803', '9ز) ضربة السكانر اتسجّلت (wh_scan مرة واحدة بالكود) — مفيش سكان بيضيع');
  ok(!(await isOpen(p)), '9ح) والشاشة اتقفلت لوحدها');
  ok(!(await hit(p, '#wh-result')), '9ط) كارت النتيجة ظاهر (hit-test) مش مستخبي ورا الشاشة');
  await p.close();
  const p2 = await boot({ role: 'employee', board: board(), path: '/warehouse', init: WH_HOOK,
    routes: [[WH_ROUTE, swapWh("  kpiClose();\n  if(d.type === 'lookup')", "  if(d.type === 'lookup')")]] });
  await scanBurst(p2, 'JEG000538937803'); await p2.waitForTimeout(400);
  ok((await calls(p2, 'wh_scan')).length === 1 && (await isOpen(p2)), '(ل) معايرة: شيل kpiClose من whSubmit → السكان اتسجّل والشاشة لسه مغطّية الكارت → 9ح بيقع');
  await p2.close();
}
{
  const p = await boot({ role: 'employee', board: board(), routes: [[KPI_ROUTE, swap("  try { box.focus({ preventScroll: true }); } catch (e) { swallow('kpi/focus', e); }", "  $id('kpi-go').focus();")]] });
  await p.keyboard.press('Enter'); await p.waitForTimeout(100);
  ok(!(await isOpen(p)), '(ط) معايرة: فوكس على «يلا نبدأ» → Enter (السكانر) بيقفل النافذة → 9ب بيقع');
  await p.close();
}

// ── 10) XSS ─────────────────────────────────────────────────────────────────
console.log('── 10) XSS');
const XSS = '<img src=x onerror="window.__XSS=1">';
{
  const p = await boot({ role: 'employee', board: board({ name: XSS, reply: Object.assign({}, REPLY, { team: [XSS] }) }) });
  await p.waitForTimeout(150);
  ok((await isOpen(p)) && !(await has(p, '#kpi-box img')) && !(await p.evaluate(() => window.__XSS)) && /<img src=x/.test(await txt(p, '#kpi-title')), '10) اسم فيه HTML = نص متهرّب في العنوان وفي اسم الزميل');
  await p.close();
  const p2 = await boot({ role: 'employee', board: board({ name: XSS }), routes: [[KPI_ROUTE, swap("<h2 id=\"kpi-title\">' + esc(greetHtml(d)) + '</h2>'", "<h2 id=\"kpi-title\">' + greetHtml(d) + '</h2>'")]] });
  await p2.waitForTimeout(150);
  ok(await has(p2, '#kpi-box img'), '(ز) معايرة: شيل esc → الوسم اترسم → 10 بيقع');
  await p2.close();
}

// ── 11) هدف اتحقق + نص الشهر ────────────────────────────────────────────────
console.log('── 11) هدف اتحقق · نص الشهر');
{
  const b = board(); b.team.prev = { start: '2026-11-01', delivered: 912, returned: 248, open: 0 };
  const p = await boot({ role: 'employee', board: b });
  const tiers = await p.evaluate(() => [...document.querySelectorAll('#kpi-team .kpi-tier')].map(e => (e.classList.contains('on') ? 'on' : '-') + (e.classList.contains('top') ? '+top' : '')));
  ok((await txt(p, '#kpi-team-title')) === 'نوفمبر اتقفل على' && (await txt(p, '#kpi-team-rate')) === '78.6%' && JSON.stringify(tiers) === JSON.stringify(['on+top', '-', '-']), '11أ) 78.6% والشهر اتقفل: المستوى الأول بس متعلّم');
  ok((await txt(p, '#kpi-team-msg')) === 'الهدف الأول اتحقق. الشهر قفل على كده: 500 جنيه لكل واحد.فاضل 1.4 نقطة على هدف الـ 1,000 جنيه.', '11ب) «' + (await txt(p, '#kpi-team-msg')) + '»');
  ok((await p.evaluate(() => document.querySelectorAll('#kpi-team .kpi-tick.on').length)) === 1, '11ج) علامة المستوى الأول على الشريط خضرا');
  await p.close();
  const b2 = board({ today: '2026-12-15', now: '2026-12-15T12:30:00Z' }); b2.team.cur = { start: '2026-12-01', delivered: 300, returned: 90, open: 40 }; b2.team.prev.open = 0;
  const p2 = await boot({ role: 'employee', board: b2 });
  ok((await txt(p2, '#kpi-title')) === 'مساء الخير يا إبراهيم' && (await txt(p2, '#kpi-team-title')) === 'نسبة تسليم ديسمبر لحد النهارده' && (await txt(p2, '#kpi-team-rate')) === '76.9%', '11د) يوم 15 الساعة 2:30 م: «مساء الخير» · الشهر الحالي 76.9%');
  ok((await txt(p2, '#kpi-team .kpi-card-s')) === 'اتحسم 390 من 430 شحنة' && /على أقل تقدير \(لو كل اللي في الطريق رجع\): 69\.7%/.test(await txt(p2, '#kpi-team-low')), '11هـ) «اتحسم 390 من 430 شحنة» + «على أقل تقدير … 69.7%»');
  ok(/نوفمبر اتقفل على 75\.1%/.test(await txt(p2, '#kpi-team-sub')) && (await txt(p2, '#kpi-chip')) === 'نسبة التسليم76.9%', '11و) سطر الشهر اللي فات + رقم الزرار بقى الشهر الحالي');
  await p2.close();
}

// ── 12) الجولة ───────────────────────────────────────────────────────────────
console.log('── 12) كارت الجولة');
{
  const p = await boot({ board: Object.assign(ADMIN(), { enabled: true }), tour: true });
  ok((await p.evaluate(() => { const c = document.getElementById('tour-center'); return !!c && c.style.display === 'flex'; })) && !(await isOpen(p)) && (await has(p, '#kpi-chip')), '12) كارت الجولة ظاهر = النافذة مافتحتش فوقه (والزرار موجود)');
  await p.close();
  const p2 = await boot({ board: Object.assign(ADMIN(), { enabled: true }), tour: true, routes: [[KPI_ROUTE, swap(' || isOpen() || tourUp() || seenToday(d)) {', ' || isOpen() || seenToday(d)) {')]] });
  ok(await isOpen(p2), '(د) معايرة: شيل حارس الجولة → النافذة بتفتح تحت كارت الجولة → 12 بيقع');
  await p2.close();
}

// ── 13) موبايل ───────────────────────────────────────────────────────────────
console.log('── 13) موبايل 390×844');
{
  const p = await boot({ role: 'employee', viewport: { width: 390, height: 844 }, board: board({ name: 'محمد أشرف', rescue: RESCUE }) });
  ok(await isOpen(p), '13أ) فتحت');
  const g = await p.evaluate(() => {
    const box = document.getElementById('kpi-box').getBoundingClientRect(), go = document.getElementById('kpi-go').getBoundingClientRect();
    return { l: box.left, r: box.right, t: box.top, b: box.bottom, w: innerWidth, h: innerHeight, goT: go.top, goB: go.bottom, sw: document.getElementById('kpi-scroll').scrollWidth, cw: document.getElementById('kpi-scroll').clientWidth };
  });
  ok(g.l >= 0 && g.r <= g.w + 0.5 && g.t >= 0 && g.b <= g.h + 0.5 && g.sw <= g.cw + 1, '13ب) الصندوق جوّه الشاشة ومن غير سكرول عرضي — ' + JSON.stringify(g));
  ok(g.goT >= 0 && g.goB <= g.h + 0.5 && (await hit(p, '#kpi-go')) === '', '13ج) «يلا نبدأ» ظاهر من غير سكرول ومش مدفون');
  await p.evaluate(() => { document.getElementById('kpi-scroll').scrollTop = 99999; }); await p.waitForTimeout(80);
  ok((await hit(p, '#kpi-go')) === '' && (await hit(p, '#kpi-cond')) === '', '13د) بعد السكرول لآخر النافذة: الزرار لسه ظاهر وآخر كارت مش متغطّي');
  await p.click('#kpi-go');
  ok(!(await isOpen(p)), '13هـ) ضغطة حقيقية قفلتها');
  const c = await p.evaluate(() => {
    const chip = document.getElementById('kpi-chip'), l = chip.querySelector('.kpi-chip-l'), r = chip.getBoundingClientRect();
    return { lbl: getComputedStyle(l).display, l: r.left, r: r.right, w: innerWidth, docW: document.documentElement.scrollWidth, tb: document.querySelector('.topbar').scrollWidth, tbc: document.querySelector('.topbar').clientWidth };
  });
  ok(c.lbl === 'none' && c.l >= 0 && c.r <= c.w && c.docW <= c.w && c.tb <= c.tbc + 1 && (await hit(p, '#kpi-chip')) === '', '13و) الزرار من غير تسمية · جوّه الشاشة · الشريط مافاضش — ' + JSON.stringify(c));
  ok((await hit(p, '#rbtn')) === '' && (await hit(p, '#logout-btn')) === '', '13ز) ↻ والخروج لسه بيتضغطوا جنبه');
  await p.close();
}

// ── 14) الليلي ───────────────────────────────────────────────────────────────
console.log('── 14) الوضع الليلي');
{
  const p = await boot({ role: 'employee', board: board(), dark: true });
  const d = await p.evaluate(() => {
    const lum = (c) => { const m = c.match(/\d+(\.\d+)?/g).map(Number); return (0.299 * m[0] + 0.587 * m[1] + 0.114 * m[2]); };
    const cs = (s) => getComputedStyle(document.querySelector(s));
    return { dark: document.documentElement.classList.contains('dark'), box: lum(cs('#kpi-box').backgroundColor), card: lum(cs('#kpi-team').backgroundColor), big: lum(cs('#kpi-team-rate').color), line: lum(cs('#kpi-team-msg .kpi-line').color), chip: lum(cs('#kpi-chip').color) };
  });
  ok(d.dark && d.box < 60 && d.card < 70 && d.big > 180 && d.line > 180 && d.chip > 180, '14) الصندوق والكروت غامقين والأرقام فاتحة — ' + JSON.stringify(d));
  await p.close();
}

// ── 15) التاب مفتوحة من إمبارح ───────────────────────────────────────────────
// المحادثات والسكانر بيفضلوا مفتوحين طول اليوم (وساعات من إمبارح) — loadAll مابتتنادهاش تاني، فالشاشة لازم تفتح
// «الصبح» من غير ريلود: فحص محلي (فوكس · رجوع التاب · كل 5 دقايق) ونداء واحد لليوم الجديد.
console.log('── 15) التاب مفتوحة من إمبارح (اليوم اتغيّر من غير ريلود)');
const shift = (page, ms) => page.evaluate((ms) => { if (!window.__realNow) window.__realNow = Date.now.bind(Date); window.__shift = ms; Date.now = () => window.__realNow() + window.__shift; }, ms);
const setDay = (page, today, now) => page.evaluate(({ today, now }) => { window.__KPI_BOARD.today = today; window.__KPI_BOARD.now = now; }, { today, now });
const focus = async (page) => { await page.evaluate(() => window.dispatchEvent(new Event('focus'))); await page.waitForTimeout(300); };
const H = 3600e3;
{
  const p = await boot({ role: 'employee', board: board() });   // 5 ديسمبر 9:00 ص — فتحت واتشافت
  await p.click('#kpi-go');
  await focus(p);
  ok((await calls(p)).length === 1 && !(await isOpen(p)), '15أ) نفس اليوم واتشافت: الفوكس = ولا نداء ولا فتح');
  await shift(p, 16 * H);                                        // 1:00 ص يوم 6
  await setDay(p, '2026-12-06', '2026-12-05T23:00:00Z');
  await focus(p);
  ok((await calls(p)).length === 1 && !(await isOpen(p)), '15ب) بعد نص الليل (1 ص): ولا نداء ولا فتح — لسه مش صبح');
  await shift(p, 21 * H + 5 * 60e3);                             // 6:05 ص يوم 6
  await setDay(p, '2026-12-06', '2026-12-06T04:05:00Z');
  await p.evaluate(() => { Object.defineProperty(document, 'hidden', { get() { return !!window.__HIDDEN; }, configurable: true }); window.__HIDDEN = true; });
  await focus(p);
  ok((await calls(p)).length === 1, '15ج) 6:05 ص والتاب مخفية: ولا نداء');
  await p.evaluate(() => { window.__HIDDEN = false; document.dispatchEvent(new Event('visibilitychange')); });
  await p.waitForTimeout(300);
  ok((await calls(p)).length === 2 && (await isOpen(p)), '15د) التاب بانت: نداء واحد لليوم الجديد والنافذة فتحت من غير ريلود');
  ok((await p.evaluate(() => localStorage.getItem('sahl_kpi_seen_u1'))) === '2026-12-06', '15هـ) «اتشافت» اتسجّلت باليوم الجديد');
  await p.click('#kpi-go'); await focus(p); await focus(p);
  ok((await calls(p)).length === 2 && !(await isOpen(p)), '15و) بعدها الفوكس = ولا نداء ولا فتح تاني');
  await p.close();
}
{
  // اتحمّلت 12:30 ص (المالك شغّال بالليل): يوم جديد عند السيرفر بس لسه مش صبح
  const p = await boot({ role: 'employee', board: board({ today: '2026-12-06', now: '2026-12-05T22:30:00Z' }), seen: '2026-12-05' });
  ok(!(await isOpen(p)) && (await has(p, '#kpi-chip')), '15ز) اتحمّلت 12:30 ص: مافتحتش لوحدها والزرار موجود');
  await shift(p, 5 * H + 40 * 60e3);                             // 6:10 ص
  await setDay(p, '2026-12-06', '2026-12-06T04:10:00Z');
  await focus(p);
  ok((await calls(p)).length === 2 && (await isOpen(p)), '15ح) 6:10 ص: الأرقام اتجددت بنداء واحد والنافذة فتحت');
  await p.close();
}
{
  // النت واقع وقت تغيّر اليوم: محاولة واحدة — مش نداء مع كل فوكس
  const p = await boot({ role: 'employee', board: board() });
  await p.click('#kpi-go');
  await shift(p, 21 * H + 5 * 60e3);
  await p.evaluate(() => { window.__KPI_FAIL = true; });
  await focus(p); await focus(p); await focus(p);
  ok((await calls(p)).length === 2 && !(await isOpen(p)), '15ط) النت واقع: 3 مرات فوكس = محاولة واحدة بس — ' + (await calls(p)).length);
  await shift(p, 21 * H + 40 * 60e3);                            // بعد 35 دقيقة والنت رجع
  await p.evaluate(() => { window.__KPI_FAIL = false; });
  await setDay(p, '2026-12-06', '2026-12-06T04:40:00Z');
  await focus(p);
  ok((await calls(p)).length === 3 && (await isOpen(p)), '15ي) بعد نص ساعة والنت رجع: محاولة تانية والنافذة فتحت');
  await p.close();
}
{
  // موظف والشاشة مقفولة: الرد من غير أرقام ولا تاريخ — تاني يوم نداء واحد، ولو الأدمن فتحها الشاشة بتبان
  const p = await boot({ role: 'employee', board: { ok: true, enabled: false, configured: true, is_admin: false } });
  await focus(p); await focus(p);
  ok((await calls(p)).length === 1 && !(await has(p, '#kpi-chip')), '15ك) مقفولة للموظف: الفوكس في نفس اليوم = ولا نداء (مش poll)');
  await p.evaluate((b) => { window.__KPI_BOARD = b; }, board({ today: '2099-01-01', now: '2099-01-01T08:00:00Z' }));
  await shift(p, 30 * H);                                        // بكرة (بساعة الجهاز — الرد القديم مافيهوش وقت السيرفر)
  const hr = await p.evaluate(() => parseInt(new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', hourCycle: 'h23' }).format(new Date(Date.now())), 10));
  await focus(p); await focus(p);
  const n = (await calls(p)).length;
  ok(hr < 6 ? n === 1 : (n === 2 && (await has(p, '#kpi-chip'))), '15ل) تاني يوم: ' + (hr < 6 ? 'قبل 6 الصبح بساعة الجهاز = ولا نداء' : 'نداء واحد والأدمن كان فتحها = الزرار بان') + ' — ' + n);
  await p.close();
}
{
  // الموظف مشغول وقت ما اليوم اتغيّر: نافذة تانية مفتوحة · أو لسه بيكتب — الشاشة بتستنى وماتخطفش الفوكس
  const p = await boot({ role: 'employee', board: board() });
  await p.click('#kpi-go');
  await shift(p, 21 * H + 5 * 60e3);
  await setDay(p, '2026-12-06', '2026-12-06T04:05:00Z');
  await p.evaluate(() => { const m = document.createElement('div'); m.className = 'jt-bd open'; m.id = 'fake-modal'; m.innerHTML = '<input id="fake-in">'; document.body.appendChild(m); document.getElementById('fake-in').focus(); });
  await focus(p);
  ok((await calls(p)).length === 2 && !(await isOpen(p)) && (await p.evaluate(() => document.activeElement && document.activeElement.id)) === 'fake-in',
    '15م) نافذة تانية مفتوحة: أرقام اليوم الجديد اتجابت بس الشاشة مافتحتش والفوكس فضل في خانته');
  await p.evaluate(() => document.getElementById('fake-modal').remove());
  await p.keyboard.press('a');                                   // لسه بيكتب
  await focus(p);
  ok(!(await isOpen(p)), '15ن) لسه ضاغط على الكيبورد من ثواني: مافتحتش');
  await shift(p, 21 * H + 7 * 60e3);                             // دقيقتين من غير كتابة
  await focus(p);
  ok((await calls(p)).length === 2 && (await isOpen(p)), '15س) بطّل يكتب: فتحت من غير نداء تاني');
  await p.close();
  const p2 = await boot({ role: 'employee', board: board(), routes: [[KPI_ROUTE, swap("  if (document.hidden || userBusy() || attHolds()) { kpi.pending = true; return; }", "  if (document.hidden || attHolds()) { kpi.pending = true; return; }")]] });
  await p2.click('#kpi-go');
  await shift(p2, 21 * H + 5 * 60e3);
  await setDay(p2, '2026-12-06', '2026-12-06T04:05:00Z');
  await p2.evaluate(() => { const m = document.createElement('div'); m.className = 'jt-bd open'; m.innerHTML = '<input id="fake-in">'; document.body.appendChild(m); document.getElementById('fake-in').focus(); });
  await focus(p2);
  ok(await isOpen(p2), '(ع) معايرة: من غير «الموظف مشغول» → الشاشة بتفتح تحت نافذة تانية وتخطف الفوكس → 15م بيقع');
  await p2.close();
}
{
  const p = await boot({ role: 'employee', board: board(), routes: [[KPI_ROUTE, swap("  if (c.day !== kpi.day) { if (canFetch) { kpi.rollAt = now; kpiRefresh(true); } return; }", "")]] });
  await p.click('#kpi-go');
  await shift(p, 21 * H + 5 * 60e3);
  await setDay(p, '2026-12-06', '2026-12-06T04:05:00Z');
  await focus(p);
  ok((await calls(p)).length === 1 && !(await isOpen(p)), '(م) معايرة: شيل فحص «اليوم اتغيّر» → التاب المفتوحة من إمبارح عمرها ما بتفتح → 15د بيقع');
  await p.close();
}
{
  const p = await boot({ role: 'employee', board: board({ today: '2026-12-06', now: '2026-12-05T22:30:00Z' }), seen: '2026-12-05',
    routes: [[KPI_ROUTE, swap("  if (c && c.hour < KPI_MORNING_HOUR) { kpi.pending = false; return; }", "")]] });
  ok(await isOpen(p), '(ن) معايرة: شيل قاعدة 6 الصبح → بتفتح 12:30 ص → 15ز بيقع');
  await p.close();
}
{
  const p = await boot({ role: 'employee', board: board(), routes: [[KPI_ROUTE, swap("  var canFetch = now - kpi.rollAt >= KPI_ROLL_RETRY_MS;", "  var canFetch = true;")]] });
  await p.click('#kpi-go');
  await shift(p, 21 * H + 5 * 60e3);
  await p.evaluate(() => { window.__KPI_FAIL = true; });
  await focus(p); await focus(p); await focus(p);
  ok((await calls(p)).length === 4, '(س) معايرة: من غير مهلة المحاولة → نداء مع كل فوكس والنت واقع → 15ط بيقع — ' + (await calls(p)).length);
  await p.close();
}

await browser.close();
console.log(bad ? `\n✗ ${bad} فحص وقع` : '\n✓ كله تمام');
process.exit(bad ? 1 : 0);
