// الحضور من الموبايل — مكافأة المواعيد (v94 — 5 ديسمبر 2026، طلب المالك)
//
// 🔴 الخطر اللي الهارنس ده موجود عشانه: حضور بيتحاسب عليه ناس.
//    - المتصفح يبعت وقت أو أي حاجة غير توكن الجهاز = الموظف يكتب وقته بإيده من الكونسول.
//    - ضغطتين = نداءين · الورقة تفتح على كمبيوتر/يوم الإجازة/والتاب مخفية/فوق شغل الموظف · «في الميعاد» وهو متأخر.
//    - شاشة الصبح تفتح تحت ورقة التسجيل · نداء `att_board` مع كل ↻ أو إشارة مع كل دقيقة (Egress).
//    - زرار الأدمن يبان لموظف · اسم فيه HTML في نافذة الأدمن.
//
// اللي بيتفحص:
//   1) منطق نقي: attIsPhone · attUaKind · attDeviceLabel · attHm · attLateText · attSheetState/Auto · attDayLine · attBlockPill · attLatesLine
//   2) الافتراضي (السيرفر مابيرجّعش لوحة) = ولا عنصر وشاشة الصبح بتفتح عادي · الدوال مش على السيرفر = نداء واحد في الجلسة
//   3) موظف والحضور مقفول = ولا عنصر
//   4) موبايل معتمد على نت الشركة: الورقة بتفتح لوحدها بنصوص التصميم · شاشة الصبح مستنية · ضغطة حقيقية → `att_checkin` بالتوكن بس ومرة واحدة →
//      «حضورك اتسجل 10:52 · في الميعاد» + الأسابيع → «شوف أرقامك» → شاشة الصبح بسطر الحضور وكارت «المواعيد»
//   5) متأخر = «متأخر 25 دقيقة» (مش «في الميعاد») · «ساعة و27 دقيقة»
//   6) مفيش جهاز شركة فاتح = «وقتك اتحفظ»
//   7) نت تاني = «افتح واي فاي الشركة» من غير زرار تسجيل · «جرّب تاني» بيقرا اللوحة · رفض السيرفر (other_net) = نفس الحالة
//   8) موبايل مش معتمد: الطلب (kind · توكن 64 hex محفوظ · label) → «طلبك اتبعت» · token_used = توكن جديد ومحاولة واحدة · «حدّث»
//   9) كمبيوتر: مفيش ورقة · شاشة الصبح بتفتح لوحدها بسطر «سجّل من موبايلك» · طلب «جهاز شركة» بمودال تأكيد
//  10) يوم الإجازة = مفيش ورقة ولا سطر
//  11) ✕ = ماتفتحش تاني في نفس التحميل · شاشة الصبح بتفتح بعدها · «سجّل حضوري» في سطرها بيرجّع الورقة · Esc · Enter مابيسجّلش
//  12) التاب مخفية / نافذة تانية مفتوحة = الورقة بتستنى
//  13) جهاز شركة: إشارة واحدة مع التحميل · مفيش إشارة تانية قبل 4 دقايق · بعدها إشارة · not_office = بيقف
//  14) الأدمن: «👥 الحضور» بالعدّاد · الأجهزة (اعتمد/ارفض بتأكيد) · النهارده (يدوي بالوقت · إذن · حد الإذن) · الشهر (والشهر اللي فات) ·
//      الإعدادات (فتح للفريق بتأكيد · مين متابَع) · XSS · الموظف مالوش الزرار
//  15) موبايل 390: الورقة جوّه الشاشة والزرار بيتضغط · الليلي مش أبيض
//  16) Egress: ↻ بعد التسجيل جوّه الكاش = ولا نداء · مستني ورجع للتاب بعد دقيقة = نداء واحد
//  معايرات (كل واحدة بحارس «المرساة مش موجودة = فشل»):
//      (أ) شيل قفل الضغطتين                 → 4 يقع      (ب) وقت من المتصفح في النداء        → 4 يقع
//      (ج) شاشة الصبح مابتستناش             → 4 يقع      (د) «في الميعاد» دايماً              → 5 يقع
//      (هـ) الورقة على أي جهاز               → 9 يقع      (و) تجاهل يوم الإجازة                → 10 يقع
//      (ز) شيل «قفلها في الجلسة دي»         → 11 يقع     (ح) شيل انتظار التاب المخفية         → 12 يقع
//      (ط) إشارة من غير مهلة                → 13 يقع     (ي) شيل esc من اسم الموظف            → 14 يقع
//      (ك) token_used من غير محاولة تانية   → 8 يقع      (ل) كاش «مستني» = كاش عادي           → 16 يقع
//      (م) نافذة الأدمن بتفتح لأي حد        → 14 يقع
//      (ن) Esc من غير stopImmediatePropagation → 11 يقع     (س) شاشة الصبح من غير حارس Esc        → 14 يقع
//      (ع) تصفير مرساة الساعة بعد التسجيل   → 4 يقع
import { chromium } from 'playwright';
import fs from 'fs';

const APP = process.env.APP_URL || 'http://127.0.0.1:8899/index.html';
const STUB = fs.readFileSync(new URL('./stub.js', import.meta.url), 'utf8');
const JS_ATT = fs.readFileSync(new URL('../app/js/att/att.js', import.meta.url), 'utf8');
const JS_KPI = fs.readFileSync(new URL('../app/js/kpi/kpi.js', import.meta.url), 'utf8');

const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
let bad = 0;
const ok = (c, m) => { console.log(c ? '  ✓' : '  ✗', m); if (!c) bad++; };

const ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36';
const PHONE = { viewport: { width: 390, height: 844 }, userAgent: ANDROID, hasTouch: true, isMobile: true };

const T_TEAM = [{ rate: 78, amount: 500 }, { rate: 80, amount: 1000 }, { rate: 85, amount: 2000 }];
const KPI = (over) => Object.assign({ ok: true, enabled: true, configured: true, trial: true, is_admin: false, name: 'عبدالله',
  now: '2026-12-05T07:00:00Z', today: '2026-12-05',
  team: { cur: { start: '2026-12-01', delivered: 84, returned: 11, open: 31 }, prev: { start: '2026-11-01', delivered: 831, returned: 275, open: 5 },
          yday: { delivered: 28, returned: 23 }, tiers: T_TEAM } }, over || {});
const MONTH = { start: '2026-12-01', since: '2026-12-01', lates: 2, absences: 0, on_time: 9, excused: 1, excuses_used: 1, earned: 125, week_bonus: 125, free_lates: 3, excuse_max: 2, today: 'due',
  blocks: [{ n: 1, from: '2026-12-01', to: '2026-12-07', st: 'lost', bad_day: '2026-12-03', bad_st: 'late' }, { n: 2, from: '2026-12-08', to: '2026-12-14', st: 'ok', bad_day: null, bad_st: null },
           { n: 3, from: '2026-12-15', to: '2026-12-21', st: 'now', bad_day: null, bad_st: null }, { n: 4, from: '2026-12-22', to: '2026-12-31', st: 'next', bad_day: null, bad_st: null }],
  days: [{ d: 1, st: 'ok', hm: '10:55' }, { d: 2, st: 'ok', hm: '11:10' }, { d: 3, st: 'late', hm: '11:25' }, { d: 4, st: 'off', hm: null }, { d: 5, st: 'due', hm: null }, { d: 6, st: 'next', hm: null }] };

// سيرفر مزيّف للحضور جوّه الصفحة: `__A` الحالة · `__ATT_BOARD`/`__ATT_R` بيقروها وقت النداء
const ATT_HOOK = `(function(){
  var MONTH = ${JSON.stringify(MONTH)};
  window.__A = Object.assign({ on: true, enabled: true, tracked: true, is_admin: false, name: 'عبدالله', phone: 'approved', office: 'none', net: 'office', off: false, day: null,
    now: '2026-12-05T08:52:00Z', today: '2026-12-05', month: MONTH, pend: { devices: 0, days: 0 },
    checkin: { ok: true, status: 'ok', hm: '10:52', on_time: true, late_min: 0 }, req: { ok: true, status: 'pending' }, beacon: { ok: true },
    manage: null, decide: { ok: true, status: 'approved' }, dayset: { ok: true }, config: { ok: true } }, window.__A0 || {});
  if (!window.__A.on) return;
  window.__ATT_BOARD = function(){
    var a = window.__A;
    if (a.locked) return { ok: true, enabled: false, configured: true, is_admin: false };
    var o = { ok: true, enabled: a.enabled, configured: true, is_admin: a.is_admin, tracked: a.tracked, name: a.name, now: a.now, today: a.today,
      work: { start: '11:00', grace: 10, open: '06:00' }, approver: 'محمد صابر', phone: a.phone, office: a.office, net: a.net, off: a.off, day: a.day };
    if (a.tracked) o.month = a.month;
    if (a.is_admin) o.pend = a.pend;
    return o;
  };
  window.__ATT_R = function(name, args){
    var a = window.__A, r;
    if (name === 'att_checkin') {
      r = a.checkin;
      if (r && r.ok && !r.already) a.day = { status: r.status, hm: r.hm, on_time: r.on_time, late_min: r.late_min, source: 'phone', at: a.now };
      return a.checkinDelay ? new Promise(function(res){ setTimeout(function(){ res(r); }, a.checkinDelay); }) : r;
    }
    if (name === 'att_device_request') {
      a.reqN = (a.reqN || 0) + 1;
      if (a.tokenUsedOnce && a.reqN === 1) return { ok: false, error: 'token_used' };
      r = a.req;
      if (r && r.ok) { if (args.p_kind === 'phone') a.phone = r.status; else a.office = r.status; }
      return r;
    }
    if (name === 'att_beacon') return a.beacon;
    if (name === 'att_manage') return typeof a.manage === 'function' ? a.manage(args) : a.manage;
    if (name === 'att_device_decide') return a.decide;
    if (name === 'att_day_set') return typeof a.dayset === 'function' ? a.dayset(args) : a.dayset;
    if (name === 'att_config_set') { if (args.p_key === 'enabled') a.enabled = !!args.p_on; return a.config; }
    return null;
  };
})();`;

async function boot(opts) {
  opts = opts || {};
  const page = await browser.newPage(opts.phone ? PHONE : { viewport: opts.viewport || { width: 1366, height: 860 } });
  page.on('pageerror', e => { console.log('  ✗ pageerror:', e.message); bad++; });
  if (opts.role) await page.addInitScript((r) => { window.__ROLE = r; }, opts.role);
  await page.addInitScript(STUB);
  await page.addInitScript((o) => {
    window.__A0 = o.att || {};
    if (o.kpi !== undefined) window.__KPI_BOARD = o.kpi;
    if (o.missing) window.__ATT_MISSING = true;
    if (o.hidden) { window.__HIDDEN = true; Object.defineProperty(document, 'hidden', { get() { return !!window.__HIDDEN; }, configurable: true }); }
    if (!sessionStorage.getItem('__att_setup')) {
      sessionStorage.setItem('__att_setup', '1');
      if (o.seenKpi) localStorage.setItem('sahl_kpi_seen_u1', o.seenKpi);
      if (o.dark) localStorage.setItem('sahl_dark', '1');
      if (o.token) localStorage.setItem('sahl_att_dev', o.token);
    }
  }, { att: opts.att || null, kpi: opts.kpi === undefined ? KPI() : opts.kpi, missing: !!opts.missing, hidden: !!opts.hidden, seenKpi: opts.seenKpi || '', dark: !!opts.dark, token: opts.token || '' });
  await page.addInitScript(ATT_HOOK);
  if (opts.init) await page.addInitScript(opts.init);
  for (const [pat, fn] of (opts.routes || [])) await page.route(pat, fn);
  await page.goto(APP, { waitUntil: 'networkidle' });
  await page.waitForSelector('#page-orders', { state: 'visible', timeout: 10000 });
  await page.waitForFunction(() => (window.__calls || []).some(c => c.rpc === 'kpi_board'), null, { timeout: 10000 });
  await page.waitForTimeout(300);
  return page;
}
const attCalls = (page, name) => page.evaluate((n) => (window.__ATTC || []).filter(c => !n || c.name === n).map(c => c.args), name || '');
const sheetOpen = (page) => page.evaluate(() => { const b = document.getElementById('att-bd'); return !!(b && b.classList.contains('open')); });
const kpiOpen = (page) => page.evaluate(() => { const b = document.getElementById('kpi-bd'); return !!(b && b.classList.contains('open')); });
const mgOpen = (page) => page.evaluate(() => { const b = document.getElementById('attm-bd'); return !!(b && b.classList.contains('open')); });
const txt = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); return e ? e.textContent.replace(/\s+/g, ' ').trim() : null; }, sel);
const has = (page, sel) => page.evaluate((s) => !!document.querySelector(s), sel);
const setA = (page, patch) => page.evaluate((p) => { Object.assign(window.__A, p); }, patch);
const dbg = (page) => page.evaluate(async () => (await import('./js/att/att.js')).attDebugState());
const hit = (page, sel) => page.evaluate((s) => {
  const e = document.querySelector(s); if (!e) return 'مفيش عنصر';
  e.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  const r = e.getBoundingClientRect(); if (!r.width || !r.height) return 'مقاسه صفر';
  const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return t && (t === e || e.contains(t)) ? '' : ('فوقه: ' + (t ? (t.id || t.className || t.tagName) : 'null'));
}, sel);
const shift = (page, ms) => page.evaluate((ms) => { if (!window.__realNow) window.__realNow = Date.now.bind(Date); window.__shift = ms; Date.now = () => window.__realNow() + window.__shift; }, ms);
const swapIn = (src, route, from, to) => [route, async (r) => {
  if (!src.includes(from)) { console.log('  ✗ مرساة المعايرة مش موجودة:', from.slice(0, 80)); bad++; }
  await r.fulfill({ status: 200, contentType: 'application/javascript; charset=utf-8', body: src.split(from).join(to) });
}];
const swapAtt = (from, to) => swapIn(JS_ATT, '**/js/att/att.js', from, to);
const swapKpi = (from, to) => swapIn(JS_KPI, '**/js/kpi/kpi.js', from, to);
// نافذة تانية مفتوحة من قبل ما اللوحة توصل. ⚠️ مش على DOMContentLoaded: الستب بيرد فوراً فاللوحة بتوصل قبله (درس الستب) — بتتحط أول ما <html> يتعمل.
const FAKE_OVL = `(function(){ function add(){ if (document.getElementById('fake-ovl')) return true; var r = document.documentElement; if (!r) return false;
  var o = document.createElement('div'); o.className = 'ovl open'; o.id = 'fake-ovl'; r.appendChild(o); return true; }
  if (!add()) new MutationObserver(function(m, ob){ if (add()) ob.disconnect(); }).observe(document, { childList: true, subtree: true }); })();`;
// معايرة: الفحص لازم **يقع** مع الحقنة — cond = «الفحص وقع» (درس 56: المرساة المفقودة فشل مش نجاح)
const cal = (c, m) => ok(c, 'معايرة ' + m);

// ── 1) منطق نقي ─────────────────────────────────────────────────────────
console.log('── 1) منطق نقي');
{
  const p = await boot({ att: { on: false } });
  const r = await p.evaluate(async (MONTH) => {
    const m = await import('./js/att/att.js');
    const B = (o) => Object.assign({ ok: true, enabled: true, tracked: true, phone: 'approved', net: 'office', off: false, day: null }, o);
    return {
      phone: [m.attIsPhone('Mozilla/5.0 (Linux; Android 14) Mobile', false, 0), m.attIsPhone('Mozilla/5.0 (iPhone; CPU iPhone OS 17)', false, 0), m.attIsPhone('Mozilla/5.0 (Windows NT 10.0; Win64)', false, 1080),
              m.attIsPhone('Mozilla/5.0 (X11; Linux x86_64)', true, 412), m.attIsPhone('Mozilla/5.0 (Windows NT 10.0)', true, 1080)],
      ua: [m.attUaKind('Mozilla/5.0 (Linux; Android 14) Mobile'), m.attUaKind('Mozilla/5.0 (Windows NT 10.0; Win64; x64)'), m.attUaKind(''), m.attUaKind('curl/8')],
      label: [m.attDeviceLabel('Mozilla/5.0 (Linux; Android 14) Chrome/130 Mobile Safari/537.36'), m.attDeviceLabel('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Version/17.0 Mobile/15E148 Safari/604.1'),
              m.attDeviceLabel('Mozilla/5.0 (Windows NT 10.0) Chrome/130 Safari/537.36 Edg/130'), m.attDeviceLabel('')],
      hm: [m.attHm('10:52'), m.attHm('09:05'), m.attHm('13:05'), m.attHm('12:00'), m.attHm('00:30'), m.attHm('06:00'), m.attHm(''), m.attHm(null)],
      late: [m.attLateText(1), m.attLateText(2), m.attLateText(7), m.attLateText(25), m.attLateText(60), m.attLateText(87), m.attLateText(125), m.attLateText(0)],
      st: {
        none0: m.attSheetState(null, true), locked: m.attSheetState({ ok: true, enabled: false, is_admin: false }, true), untracked: m.attSheetState(B({ tracked: false }), true),
        checkin: m.attSheetState(B({}), true), checkinDesk: m.attSheetState(B({}), false), other: m.attSheetState(B({ net: 'other' }), true), noneNet: m.attSheetState(B({ net: 'none' }), true),
        need: m.attSheetState(B({ phone: 'none' }), true), needDesk: m.attSheetState(B({ phone: 'none' }), false), revoked: m.attSheetState(B({ phone: 'revoked' }), true),
        otherPhone: m.attSheetState(B({ phone: 'other' }), true), pend: m.attSheetState(B({ phone: 'pending' }), true),
        off: m.attSheetState(B({ off: true }), true), done: m.attSheetState(B({ day: { status: 'ok' } }), false), manual: m.attSheetState(B({ day: { status: 'manual' } }), true),
        saved: m.attSheetState(B({ day: { status: 'pending' } }), true), doneOff: m.attSheetState(B({ off: true, day: { status: 'ok' } }), true),
        adminForce: m.attSheetState(B({ tracked: false, is_admin: true, enabled: false, phone: 'none' }), false, true), adminNoForce: m.attSheetState(B({ tracked: false, is_admin: true }), true)
      },
      auto: ['checkin', 'other_net', 'need_dev', 'pending_dev', 'done', 'saved', 'none'].map(m.attSheetAuto),
      line: {
        ok: m.attDayLine(B({ day: { status: 'ok', hm: '10:52', on_time: true, late_min: 0, source: 'phone' } }), false),
        late: m.attDayLine(B({ day: { status: 'ok', hm: '11:25', on_time: false, late_min: 25, source: 'phone' } }), false),
        manual: m.attDayLine(B({ day: { status: 'manual', hm: '11:05', on_time: true, late_min: 5, source: 'manual' } }), false),
        pend: m.attDayLine(B({ day: { status: 'pending', hm: '10:41', on_time: true, late_min: 0, source: 'phone' } }), false),
        noneHere: m.attDayLine(B({}), true), noneAway: m.attDayLine(B({}), false), off: m.attDayLine(B({ off: true }), true), untracked: m.attDayLine(B({ tracked: false }), true)
      },
      pills: MONTH.blocks.map(b => m.attBlockPill(b, 125)).concat([m.attBlockPill({ st: 'na' }, 125), m.attBlockPill({ st: 'lost', bad_day: '2026-12-16', bad_st: 'absent' }, 125)]),
      lates: [m.attLatesLine({ lates: 0, absences: 0, free_lates: 3 }), m.attLatesLine({ lates: 2, absences: 0, free_lates: 3 }), m.attLatesLine({ lates: 3, absences: 0, free_lates: 3 }),
              m.attLatesLine({ lates: 4, absences: 1, free_lates: 3 }), m.attLatesLine(null)]
    };
  }, MONTH);
  ok(JSON.stringify(r.phone) === '[true,true,false,true,false]', '1أ) attIsPhone: أندرويد/آيفون = موبايل · ويندوز = لأ · لمس وشاشة صغيرة = موبايل · لمس وشاشة كبيرة = لأ');
  ok(JSON.stringify(r.ua) === '["phone","desktop","unknown","unknown"]', '1ب) attUaKind — ' + r.ua.join(' · '));
  ok(JSON.stringify(r.label) === JSON.stringify(['Android · Chrome', 'iPhone · Safari', 'Windows · Edge', 'جهاز']), '1ج) attDeviceLabel — ' + r.label.join(' | '));
  ok(JSON.stringify(r.hm) === JSON.stringify(['10:52', '9:05', '1:05 م', '12:00 م', '12:30 ص', '6:00', '', '']), '1د) attHm — ' + r.hm.join(' | '));
  ok(JSON.stringify(r.late) === JSON.stringify(['دقيقة', 'دقيقتين', '7 دقايق', '25 دقيقة', 'ساعة', 'ساعة و27 دقيقة', 'ساعتين و5 دقايق', 'دقيقة']), '1هـ) attLateText — ' + r.late.join(' | '));
  const s = r.st;
  ok(s.none0 === 'none' && s.locked === 'none' && s.untracked === 'none', '1و) مفيش لوحة / مقفول / مش متابَع = مفيش ورقة');
  ok(s.checkin === 'checkin' && s.checkinDesk === 'checkin' && s.noneNet === 'checkin' && s.other === 'other_net', '1ز) موبايل معتمد: نت الشركة أو مفيش جهاز فاتح = تسجيل · نت تاني = «افتح الواي فاي»');
  ok(s.need === 'need_dev' && s.needDesk === 'none' && s.revoked === 'need_dev' && s.otherPhone === 'need_dev' && s.pend === 'pending_dev', '1ح) مش معتمد: على الموبايل = طلب · على الكمبيوتر = ولا حاجة · اتلغى/موبايل تاني = طلب · مستني = مستني');
  ok(s.off === 'none' && s.done === 'done' && s.manual === 'done' && s.saved === 'saved' && s.doneOff === 'done', '1ط) إجازة = مفيش · اتسجّل/يدوي = done · مستني تأكيد = saved');
  ok(s.adminForce === 'need_dev' && s.adminNoForce === 'none', '1ي) الأدمن مش متابَع: «جرّب» بتفتحها · من غيرها لأ');
  ok(JSON.stringify(r.auto) === '[true,true,true,true,false,false,false]', '1ك) الورقة بتفتح لوحدها في الحالات الأربعة اللي فيها حاجة تتعمل بس');
  ok(r.line.ok.cls === 'g' && r.line.ok.text === '✅ حضورك اتسجل 10:52، في الميعاد', '1ل) سطر «في الميعاد»: ' + r.line.ok.text);
  ok(r.line.late.cls === 'r' && r.line.late.text === '🕒 حضورك اتسجل 11:25 — متأخر 25 دقيقة', '1م) سطر المتأخر: ' + r.line.late.text);
  ok(/\(يدوي\)$/.test(r.line.manual.text) && r.line.pend.cls === 'a' && /وقتك اتحفظ 10:41/.test(r.line.pend.text), '1ن) اليدوي متعلّم · «مستني تأكيد» بوقته');
  ok(r.line.noneHere.act === 'open' && !r.line.noneAway.act && /سجّل من موبايلك/.test(r.line.noneAway.text) && r.line.off === null && r.line.untracked === null, '1س) لسه ماسجّلش: زرار على الموبايل · «سجّل من موبايلك» على الكمبيوتر · إجازة/مش متابَع = مفيش سطر');
  ok(r.pills.map(x => x.cls + ':' + x.text).join(' ') === 'lost:راحت ok:125 جنيه now:ماشي تمام next:لسه na:— lost:راحت' && r.pills[0].tip === 'تأخير يوم 3' && r.pills[5].tip === 'غياب بدون إذن يوم 16', '1ع) خانات الأسابيع — ' + r.pills.map(x => x.text).join(' · '));
  ok(r.lates[0] === 'مفيش ولا تأخير الشهر ده.' && r.lates[1] === 'تأخيرات الشهر: 2. الخصم من الرابع.' && r.lates[2] === 'تأخيرات الشهر: 3. الخصم من الرابع.'
    && r.lates[3] === 'تأخيرات الشهر: 4 — من الرابع فيه خصم. غياب بدون إذن: 1.' && r.lates[4] === '', '1ف) سطر التأخيرات — ' + r.lates.slice(0, 4).join(' | '));
  await p.close();
}

// ── 2) الافتراضي / الدوال مش على السيرفر ────────────────────────────────
console.log('── 2) السيرفر من غير الحضور');
{
  const p = await boot({ att: { on: false }, role: 'employee' });
  ok(!(await has(p, '#att-bd')) && !(await has(p, '.att-line')) && !(await has(p, '.att-card')) && !(await has(p, '#att-manage')), '2أ) السيرفر مابيرجّعش لوحة = ولا عنصر حضور');
  ok(await kpiOpen(p), '2ب) شاشة الصبح بتفتح لوحدها عادي (مش مستنية الحضور)');
  await p.close();
  const p2 = await boot({ missing: true, role: 'employee' });
  ok(await kpiOpen(p2), '2ج) الدوال مش على السيرفر (PGRST202) = شاشة الصبح بتفتح عادي');
  await p2.click('#kpi-go');
  await p2.click('#refresh-btn').catch(() => {});
  await p2.evaluate(async () => { (await import('./js/att/att.js')).attRefresh(true); (await import('./js/att/att.js')).attRefresh(true); });
  await p2.waitForTimeout(200);
  ok((await attCalls(p2, 'att_board')).length === 1 && !(await has(p2, '#att-bd')), '2د) …ونداء واحد بس في الجلسة (مفيش محاولات تانية)');
  await p2.close();
}

// ── 3) موظف والحضور مقفول ───────────────────────────────────────────────
console.log('── 3) موظف والحضور مقفول على الفريق');
{
  const p = await boot({ phone: true, role: 'employee', att: { locked: true } });
  ok(!(await sheetOpen(p)) && !(await has(p, '.att-line')) && !(await has(p, '.att-card')), '3أ) مقفول = ولا ورقة ولا سطر ولا كارت');
  ok(await kpiOpen(p), '3ب) شاشة الصبح بتفتح عادي');
  ok((await attCalls(p, 'att_beacon')).length === 0, '3ج) ومفيش إشارة');
  await p.close();
}

// ── 4) موبايل معتمد على نت الشركة ───────────────────────────────────────
console.log('── 4) التسجيل من الموبايل المعتمد');
const TOK = 'a'.repeat(64);
{
  const p = await boot({ phone: true, role: 'employee', token: TOK });
  ok(await sheetOpen(p), '4أ) الورقة فتحت لوحدها');
  ok(!(await kpiOpen(p)), '4ب) شاشة الصبح مستنية (مافتحتش تحت الورقة)');
  ok(await txt(p, '#att-title') === 'صباح الخير يا عبدالله', '4ج) «' + await txt(p, '#att-title') + '»');
  const body = await txt(p, '#att-box');
  ok(/سجّل حضورك أول ما توصل\./.test(body) && /الساعة دلوقتي 10:5\d/.test(body) && /انت على نت الشركة/.test(body) && /الحضور بيتحسب من موبايلك ده بس، وانت على واي فاي الشركة\./.test(body)
    && /موبايلك مش معاك أو فاصل\؟ محمد صابر يسجل حضورك يدوي، وبيتكتب إنه يدوي\./.test(body), '4د) نصوص التصميم المعتمد كلها');
  ok(await txt(p, '#att-box .att-go') === 'سجّل حضوري' && await hit(p, '#att-box .att-go') === '', '4هـ) زرار «سجّل حضوري» ظاهر ومش مدفون');
  ok(await p.evaluate(() => document.activeElement && document.activeElement.id) === 'att-box', '4و) الفوكس على الصندوق مش على الزرار');
  await p.keyboard.press('Enter');
  await p.waitForTimeout(150);
  ok((await attCalls(p, 'att_checkin')).length === 0, '4ز) Enter (ضربة سكانر/كيبورد) مابيسجّلش حضور');
  await setA(p, { checkinDelay: 250 });
  await p.click('#att-box .att-go');
  await p.evaluate(() => { const b = document.querySelector('#att-box .att-go'); if (b) b.click(); });   // ضغطة تانية والأولى في السكة
  await p.waitForFunction(() => /حضورك اتسجل/.test(document.getElementById('att-box').textContent), null, { timeout: 4000 });
  const cc = await attCalls(p, 'att_checkin');
  ok(cc.length === 1, '4ح) ضغطتين = نداء واحد (' + cc.length + ')');
  ok(cc[0] && JSON.stringify(Object.keys(cc[0])) === '["p_token"]' && cc[0].p_token === TOK, '4ط) النداء فيه توكن الجهاز بس — مفيش وقت ولا أي حاجة من المتصفح');
  const res = await txt(p, '#att-box');
  ok(/حضورك اتسجل 10:52/.test(res) && /في الميعاد ✅/.test(res) && await has(p, '#att-box .att-res.g'), '4ي) «حضورك اتسجل 10:52 · في الميعاد ✅»');
  ok(await p.evaluate(() => Array.from(document.querySelectorAll('#att-box .att-wk-s')).map(e => e.textContent).join('|')) === 'راحت|125 جنيه|ماشي تمام|لسه', '4ك) الأسابيع الأربعة في الورقة');
  ok(!(await kpiOpen(p)), '4ل) شاشة الصبح لسه مافتحتش لوحدها');
  await p.click('#att-box .att-go');
  await p.waitForTimeout(250);
  ok(!(await sheetOpen(p)) && await kpiOpen(p), '4م) «شوف أرقامك» = الورقة اتقفلت وشاشة الصبح فتحت');
  ok(await txt(p, '#kpi-box .att-line') === '✅ حضورك اتسجل 10:52، في الميعاد' && await has(p, '#kpi-box .att-line.g'), '4ن) سطر الحضور في شاشة الصبح: ' + await txt(p, '#kpi-box .att-line'));
  const card = await txt(p, '#kpi-box .att-card');
  ok(/^المواعيد/.test(card) && /الميعاد 11:00 · سماح 10 دقايق/.test(card) && /تأخيرات الشهر: 2\. الخصم من الرابع\./.test(card) && /= 125 جنيه/.test(card) && /استخدمت 1 من 2/.test(card), '4س) كارت «المواعيد»: ' + (card || '').slice(0, 90));
  ok(await p.evaluate(() => Array.from(document.querySelectorAll('#kpi-box .att-card .att-wk')).map(e => e.className.replace('att-wk ', '')).join('|')) === 'lost|ok|now|next', '4ع) ألوان الأسابيع: راحت · اتكسبت · شغّال · لسه');
  ok(!(await has(p, '#att-manage')) && !(await has(p, '#kpi-box [data-att="reqoffice"]')), '4ف) موظف على موبايل: مفيش زرار أدمن ولا طلب «جهاز شركة»');
  await p.close();
}
{
  // معايرات على 4
  let p = await boot({ phone: true, role: 'employee', token: TOK, att: { checkinDelay: 250 }, routes: [swapAtt("if (att.busy || !sb || !att.data) return;\n  att.busy = true; att.msg = '';\n  renderSheet();\n  var uid = att.uid;\n  sb.rpc('att_checkin'", "if (!sb || !att.data) return;\n  att.busy = true; att.msg = '';\n  var uid = att.uid;\n  sb.rpc('att_checkin'")] });
  await p.click('#att-box .att-go');
  await p.evaluate(() => { const b = document.querySelector('#att-box .att-go'); if (b) b.click(); });
  await p.waitForTimeout(700);
  cal((await attCalls(p, 'att_checkin')).length !== 1, '(أ) شيل قفل الضغطتين → 4ح بيقع');
  await p.close();
  p = await boot({ phone: true, role: 'employee', token: TOK, routes: [swapAtt("sb.rpc('att_checkin', { p_token: token(false) })", "sb.rpc('att_checkin', { p_token: token(false), p_time: '10:00' })")] });
  await p.click('#att-box .att-go');
  await p.waitForTimeout(300);
  const c2 = await attCalls(p, 'att_checkin');
  cal(!(c2[0] && JSON.stringify(Object.keys(c2[0])) === '["p_token"]'), '(ب) وقت من المتصفح في النداء → 4ط بيقع');
  await p.close();
  p = await boot({ phone: true, role: 'employee', token: TOK, routes: [swapKpi("if (document.hidden || userBusy() || attHolds()) { kpi.pending = true; return; }", "if (document.hidden) { kpi.pending = true; return; }")] });
  cal(await kpiOpen(p), '(ج) شاشة الصبح مابتستناش الورقة → 4ب بيقع');
  await p.close();
}
{
  // ساعة الجهاز غلط (8 بالليل) والسيرفر بيقول 10:52 الصبح: التحية والساعة من السيرفر — قبل التسجيل وبعده
  const EVENING = `(function(){ var base = Date.parse('2026-12-05T18:00:00Z'), t0 = performance.now(); Date.now = function(){ return base + (performance.now() - t0); }; })();`;
  const p = await boot({ phone: true, role: 'employee', token: TOK, init: EVENING });
  ok(await txt(p, '#att-title') === 'صباح الخير يا عبدالله' && /^10:5\d$/.test(await txt(p, '#att-clock')), '4ص) ساعة الجهاز غلط = التحية والساعة من السيرفر (' + await txt(p, '#att-clock') + ')');
  await p.click('#att-box .att-go');
  await p.waitForFunction(() => /حضورك اتسجل/.test(document.getElementById('att-box').textContent), null, { timeout: 4000 });
  const t1 = await txt(p, '#att-title');
  await p.waitForTimeout(900);
  ok(t1 === 'صباح الخير يا عبدالله' && await txt(p, '#att-title') === 'صباح الخير يا عبدالله', '4ق) بعد التسجيل التحية لسه من ساعة السيرفر (' + t1 + ')');
  ok((await attCalls(p, 'att_board')).length === 2, '4ر) وقراية واحدة للّوحة بعد التسجيل (الشهر والأسابيع)');
  await p.close();
  const pc = await boot({ phone: true, role: 'employee', token: TOK, init: EVENING, routes: [swapAtt("att.stale = true;", "att.at = 0;")] });
  await pc.click('#att-box .att-go');
  await pc.waitForFunction(() => /حضورك اتسجل/.test(document.getElementById('att-box').textContent), null, { timeout: 4000 });
  cal(await txt(pc, '#att-title') !== 'صباح الخير يا عبدالله', '(ع) تصفير مرساة الساعة بعد التسجيل → 4ق بيقع (التحية بقت بساعة الجهاز)');
  await pc.close();
}

// ── 5) متأخر ────────────────────────────────────────────────────────────
console.log('── 5) متأخر');
{
  const p = await boot({ phone: true, role: 'employee', token: TOK, att: { now: '2026-12-05T09:25:00Z', checkin: { ok: true, status: 'ok', hm: '11:25', on_time: false, late_min: 25 } } });
  await p.click('#att-box .att-go');
  await p.waitForFunction(() => /حضورك اتسجل/.test(document.getElementById('att-box').textContent), null, { timeout: 4000 });
  const t5 = await txt(p, '#att-box');
  ok(/حضورك اتسجل 11:25/.test(t5) && /متأخر 25 دقيقة/.test(t5) && !/في الميعاد/.test(t5) && await has(p, '#att-box .att-res.r'), '5أ) «حضورك اتسجل 11:25 · متأخر 25 دقيقة» بالأحمر ومن غير «في الميعاد»');
  await p.click('#att-box .att-go');
  await p.waitForTimeout(250);
  ok(await txt(p, '#kpi-box .att-line') === '🕒 حضورك اتسجل 11:25 — متأخر 25 دقيقة' && await has(p, '#kpi-box .att-line.r'), '5ب) وسطر شاشة الصبح أحمر: ' + await txt(p, '#kpi-box .att-line'));
  await p.close();
  const p2 = await boot({ phone: true, role: 'employee', token: TOK, att: { day: { status: 'ok', hm: '12:27', on_time: false, late_min: 87, source: 'phone' } } });
  ok(!(await sheetOpen(p2)) && await kpiOpen(p2) && await txt(p2, '#kpi-box .att-line') === '🕒 حضورك اتسجل 12:27 م — متأخر ساعة و27 دقيقة', '5ج) اتسجّل قبل كده = مفيش ورقة وشاشة الصبح بتفتح: ' + await txt(p2, '#kpi-box .att-line'));
  await p2.close();
  const pc = await boot({ phone: true, role: 'employee', token: TOK, att: { checkin: { ok: true, status: 'ok', hm: '11:25', on_time: false, late_min: 25 } },
    routes: [swapAtt("'<p class=\"att-p\">' + (day.on_time ? 'في الميعاد ✅'", "'<p class=\"att-p\">' + (true ? 'في الميعاد ✅'")] });
  await pc.click('#att-box .att-go');
  await pc.waitForTimeout(400);
  cal(/في الميعاد/.test(await txt(pc, '#att-box')), '(د) «في الميعاد» دايماً → 5أ بيقع');
  await pc.close();
}

// ── 6) مفيش جهاز شركة فاتح ──────────────────────────────────────────────
console.log('── 6) مفيش جهاز شركة فاتح');
{
  const p = await boot({ phone: true, role: 'employee', token: TOK, att: { net: 'none', now: '2026-12-05T08:41:00Z', checkin: { ok: true, status: 'pending', hm: '10:41', on_time: true, late_min: 0 } } });
  ok(/مفيش جهاز في الشركة فاتح لسه — سجّل ووقتك هيتحفظ ويتأكد لوحده\./.test(await txt(p, '#att-box')) && await has(p, '#att-box .att-pill.a') && await txt(p, '#att-box .att-go') === 'سجّل حضوري', '6أ) تنبيه «مفيش جهاز فاتح» والزرار شغّال');
  await p.click('#att-box .att-go');
  await p.waitForFunction(() => /وقتك اتحفظ/.test(document.getElementById('att-box').textContent), null, { timeout: 4000 });
  const t6 = await txt(p, '#att-box');
  ok(/وقتك اتحفظ 10:41/.test(t6) && /مفيش جهاز في الشركة فاتح لسه\. أول ما جهاز يفتح، حضورك يتأكد لوحده بنفس الوقت\./.test(t6) && !/حضورك اتسجل/.test(t6), '6ب) «وقتك اتحفظ 10:41» بنص التصميم');
  await p.click('#att-box .att-go');
  await p.waitForTimeout(250);
  ok(/^⏳ وقتك اتحفظ 10:41/.test(await txt(p, '#kpi-box .att-line')) && await has(p, '#kpi-box .att-line.a'), '6ج) سطر شاشة الصبح: ' + await txt(p, '#kpi-box .att-line'));
  await p.close();
}

// ── 7) نت تاني ──────────────────────────────────────────────────────────
console.log('── 7) نت تاني');
{
  const p = await boot({ phone: true, role: 'employee', token: TOK, att: { net: 'other' } });
  const t7 = await txt(p, '#att-box');
  ok(await sheetOpen(p) && /افتح واي فاي الشركة/.test(t7) && /انت على داتا الموبايل أو نت تاني\. الحضور بيتسجل من نت الشركة بس\./.test(t7), '7أ) «افتح واي فاي الشركة» بنص التصميم');
  ok(!(await has(p, '#att-box [data-att="checkin"]')) && await txt(p, '#att-box .att-go') === 'جرّب تاني', '7ب) مفيش زرار تسجيل — «جرّب تاني» بس');
  const n0 = (await attCalls(p, 'att_board')).length;
  await p.click('#att-box .att-go');
  await p.waitForTimeout(300);
  ok((await attCalls(p, 'att_board')).length === n0 + 1 && /افتح واي فاي الشركة/.test(await txt(p, '#att-box')), '7ج) «جرّب تاني» = قراية واحدة للّوحة ولسه نفس الحالة');
  await setA(p, { net: 'office' });
  await p.click('#att-box .att-go');
  await p.waitForFunction(() => !!document.querySelector('#att-box [data-att="checkin"]'), null, { timeout: 4000 });
  ok(/انت على نت الشركة/.test(await txt(p, '#att-box')), '7د) فتح الواي فاي و«جرّب تاني» = زرار التسجيل ظهر');
  await setA(p, { checkin: { ok: false, error: 'other_net' } });
  await p.click('#att-box .att-go');
  await p.waitForFunction(() => /افتح واي فاي الشركة/.test(document.getElementById('att-box').textContent), null, { timeout: 4000 });
  ok(!(await has(p, '#att-box [data-att="checkin"]')) && !(await has(p, '#att-box .att-res')), '7هـ) السيرفر رفض (other_net) = «افتح واي فاي الشركة» ومفيش «اتسجل»');
  await p.evaluate(() => { window.__ATT_FAIL = true; });
  await p.click('#att-box .att-go');
  await p.waitForTimeout(300);
  ok(/النت واقع أو السيرفر مارَدّش — جرّب تاني\./.test(await txt(p, '#att-box .att-msg') || '') && await txt(p, '#att-box .att-go') === 'جرّب تاني', '7و) النت واقع = رسالة واضحة والزرار رجع');
  await p.close();
  const p2 = await boot({ phone: true, role: 'employee', token: TOK, att: { checkin: { ok: false, error: 'too_early', open: '06:00' } } });
  await p2.click('#att-box .att-go');
  await p2.waitForTimeout(300);
  ok(/التسجيل بيفتح الساعة 6:00 الصبح\./.test(await txt(p2, '#att-box .att-msg') || ''), '7ز) بدري قوي = «التسجيل بيفتح الساعة 6:00 الصبح.»');
  await p2.close();
}

// ── 8) موبايل مش معتمد ──────────────────────────────────────────────────
console.log('── 8) موبايل مش معتمد');
{
  const p = await boot({ phone: true, role: 'employee', att: { phone: 'none' } });
  const t8 = await txt(p, '#att-box');
  ok(await sheetOpen(p) && /الموبايل ده مش معتمد/.test(t8) && /اطلب من محمد صابر يعتمد موبايلك، ودي بتتعمل مرة واحدة\./.test(t8) && await txt(p, '#att-box .att-go') === 'اطلب اعتماد الموبايل ده', '8أ) «الموبايل ده مش معتمد» بنص التصميم');
  ok((await attCalls(p, 'att_board'))[0].p_token === null && await p.evaluate(() => localStorage.getItem('sahl_att_dev')) === null, '8ب) لسه مفيش توكن (بيتعمل وقت الطلب بس)');
  await p.click('#att-box .att-go');
  await p.waitForFunction(() => /طلبك اتبعت/.test(document.getElementById('att-box').textContent), null, { timeout: 4000 });
  const rq = await attCalls(p, 'att_device_request');
  const tok = await p.evaluate(() => localStorage.getItem('sahl_att_dev'));
  ok(rq.length === 1 && rq[0].p_kind === 'phone' && /^[0-9a-f]{64}$/.test(rq[0].p_token) && rq[0].p_token === tok && rq[0].p_label === 'Android · Chrome', '8ج) الطلب: phone · توكن 64 hex محفوظ على الجهاز · «Android · Chrome»');
  ok(/مستني محمد صابر يعتمد موبايلك/.test(await txt(p, '#att-box')) && await txt(p, '#att-box .att-go') === '↻ حدّث', '8د) «طلبك اتبعت ✅ — مستني محمد صابر» + «حدّث»');
  await setA(p, { phone: 'approved' });
  await p.click('#att-box .att-go');
  await p.waitForFunction(() => !!document.querySelector('#att-box [data-att="checkin"]'), null, { timeout: 4000 });
  const lastB = (await attCalls(p, 'att_board')).pop();
  ok(lastB.p_token === tok, '8هـ) بعد الاعتماد «حدّث» = زرار التسجيل، واللوحة بتتقري بنفس التوكن');
  await p.close();
  const p2 = await boot({ phone: true, role: 'employee', token: TOK, att: { phone: 'revoked', tokenUsedOnce: true } });
  await p2.click('#att-box .att-go');
  await p2.waitForFunction(() => /طلبك اتبعت/.test(document.getElementById('att-box').textContent), null, { timeout: 4000 });
  const r2 = await attCalls(p2, 'att_device_request');
  ok(r2.length === 2 && r2[0].p_token === TOK && r2[1].p_token !== TOK && /^[0-9a-f]{64}$/.test(r2[1].p_token) && await p2.evaluate(() => localStorage.getItem('sahl_att_dev')) === r2[1].p_token,
    '8و) التوكن اتلغى/مستخدم (token_used) = توكن جديد ومحاولة واحدة تانية');
  await p2.close();
  const p3 = await boot({ phone: true, role: 'employee', token: TOK, att: { phone: 'other' } });
  ok(/انت معتمد موبايل تاني قبل كده/.test(await txt(p3, '#att-box')), '8ز) معتمد موبايل تاني = تنبيه إن القديم هيتلغى');
  await p3.close();
  const pc = await boot({ phone: true, role: 'employee', token: TOK, att: { phone: 'revoked', tokenUsedOnce: true },
    routes: [swapAtt("if (res && res.ok === false && res.error === 'token_used' && !again) { doRequest(kind, true); return; }", "")] });
  await pc.click('#att-box .att-go');
  await pc.waitForTimeout(500);
  cal((await attCalls(pc, 'att_device_request')).length !== 2, '(ك) token_used من غير محاولة تانية → 8و بيقع');
  await pc.close();
}

// ── 9) كمبيوتر ──────────────────────────────────────────────────────────
console.log('── 9) موظف على كمبيوتر');
{
  const p = await boot({ role: 'employee', att: { phone: 'none', name: 'إبراهيم' }, kpi: KPI({ name: 'إبراهيم' }) });
  ok(!(await sheetOpen(p)) && !(await has(p, '#att-bd.open')), '9أ) مفيش ورقة تسجيل على الكمبيوتر');
  ok(await kpiOpen(p), '9ب) شاشة الصبح فتحت لوحدها');
  ok(await txt(p, '#kpi-box .att-line') === '⚠️ لسه ماسجّلتش حضورك النهارده — سجّل من موبايلك وانت على واي فاي الشركة.' && !(await has(p, '#kpi-box .att-line button')), '9ج) السطر: «سجّل من موبايلك» من غير زرار');
  ok(await txt(p, '#kpi-box [data-att="reqoffice"]') === '💻 اطلب اعتماد الجهاز ده كجهاز شركة' && await hit(p, '#kpi-box [data-att="reqoffice"]') === '', '9د) لينك «اطلب اعتماد الجهاز ده كجهاز شركة» في الفوتر');
  await p.click('#kpi-box [data-att="reqoffice"]');
  await p.waitForTimeout(200);
  ok(await p.evaluate(() => document.getElementById('cmodal-backdrop').style.display) === 'flex' && /جهاز بيتفتح من البيت هيبوّظ تسجيل الحضور/.test(await txt(p, '#cmodal-sub')) && (await attCalls(p, 'att_device_request')).length === 0, '9هـ) مودال تأكيد بالتحذير — ولسه مفيش نداء');
  await p.click('#cmodal-ok');
  await p.waitForTimeout(300);
  const ro = await attCalls(p, 'att_device_request');
  ok(ro.length === 1 && ro[0].p_kind === 'office' && /^[0-9a-f]{64}$/.test(ro[0].p_token), '9و) الطلب: office بتوكن الجهاز');
  ok(/طلب اعتماد الجهاز مستني الأدمن/.test(await txt(p, '#kpi-box .kpi-foot')) && !(await has(p, '#kpi-box [data-att="reqoffice"]')), '9ز) الفوتر بقى «مستني الأدمن»');
  await p.close();
  const pc = await boot({ role: 'employee', att: { phone: 'none' }, routes: [swapAtt("return attIsPhone(navigator.userAgent, coarse, side);", "return true;")] });
  cal(await sheetOpen(pc), '(هـ) الورقة على أي جهاز → 9أ بيقع');
  await pc.close();
}

// ── 10) يوم الإجازة ─────────────────────────────────────────────────────
console.log('── 10) يوم الإجازة');
{
  const p = await boot({ phone: true, role: 'employee', token: TOK, att: { off: true } });
  ok(!(await sheetOpen(p)) && await kpiOpen(p), '10أ) الجمعة = مفيش ورقة وشاشة الصبح بتفتح');
  ok(!(await has(p, '#kpi-box .att-line')) && await has(p, '#kpi-box .att-card'), '10ب) مفيش سطر «لسه ماسجّلتش» · كارت المواعيد موجود');
  await p.close();
  const pc = await boot({ phone: true, role: 'employee', token: TOK, att: { off: true }, routes: [swapAtt("if (d.off && !force) return 'none';", "")] });
  cal(await sheetOpen(pc), '(و) تجاهل يوم الإجازة → 10أ بيقع');
  await pc.close();
}

// ── 11) القفل وإعادة الفتح ──────────────────────────────────────────────
console.log('── 11) ✕ · Esc · إعادة الفتح');
{
  const p = await boot({ phone: true, role: 'employee', token: TOK });
  await p.click('#att-box .att-x');
  await p.waitForTimeout(250);
  ok(!(await sheetOpen(p)) && await kpiOpen(p), '11أ) ✕ = الورقة اتقفلت وشاشة الصبح فتحت بعدها');
  ok(await txt(p, '#kpi-box .att-line button') === 'سجّل حضوري', '11ب) سطر شاشة الصبح فيه زرار «سجّل حضوري»');
  await p.evaluate(async () => { (await import('./js/att/att.js')).attRefresh(true); });
  await p.waitForTimeout(300);
  ok(!(await sheetOpen(p)), '11ج) قراية جديدة للّوحة = الورقة مافتحتش تاني لوحدها');
  await p.click('#kpi-box .att-line button');
  await p.waitForTimeout(200);
  ok(await sheetOpen(p) && await hit(p, '#att-box .att-go') === '', '11د) الزرار رجّع الورقة — فوق شاشة الصبح والزرار بيتضغط');
  await p.keyboard.press('Escape');
  await p.waitForTimeout(150);
  ok(!(await sheetOpen(p)) && await kpiOpen(p), '11هـ) Esc قفل الورقة بس (شاشة الصبح لسه مفتوحة)');
  await p.close();
  const pc = await boot({ phone: true, role: 'employee', token: TOK, routes: [swapAtt("if (!attSheetAuto(s) || att.dismissed || tourActive) { att.want = false; return; }", "if (!attSheetAuto(s) || tourActive) { att.want = false; return; }")] });
  await pc.click('#att-box .att-x');
  await pc.waitForTimeout(200);
  await pc.evaluate(async () => { (await import('./js/att/att.js')).attRefresh(true); });
  await pc.waitForTimeout(300);
  cal(await sheetOpen(pc), '(ز) شيل «قفلها في الجلسة دي» → 11ج بيقع');
  await pc.close();
  // الورقة اتبنت قبل شاشة الصبح = هاندلرها الأول على نفس الـwindow: من غير stopImmediatePropagation الضغطة بتقفل الاتنين
  const pe = await boot({ phone: true, role: 'employee', token: TOK, routes: [swapAtt("e.stopImmediatePropagation(); closeSheet();", "e.stopPropagation(); closeSheet();")] });
  await pe.click('#att-box .att-x');
  await pe.waitForTimeout(250);
  await pe.click('#kpi-box .att-line button');
  await pe.waitForTimeout(200);
  await pe.keyboard.press('Escape');
  await pe.waitForTimeout(150);
  cal(!(await kpiOpen(pe)), '(ن) Esc من غير stopImmediatePropagation → 11هـ بيقع (شاشة الصبح اتقفلت معاها)');
  await pe.close();
}

// ── 12) التاب مخفية / الموظف مشغول ──────────────────────────────────────
console.log('── 12) التاب مخفية / نافذة تانية');
{
  const p = await boot({ phone: true, role: 'employee', token: TOK, hidden: true });
  ok(!(await sheetOpen(p)) && !(await kpiOpen(p)) && (await dbg(p)).want === true, '12أ) التاب مخفية = الورقة مستنية (وشاشة الصبح كمان)');
  await p.evaluate(() => { window.__HIDDEN = false; document.dispatchEvent(new Event('visibilitychange')); });
  await p.waitForTimeout(250);
  ok(await sheetOpen(p) && !(await kpiOpen(p)), '12ب) بانت = الورقة فتحت (وشاشة الصبح لسه مستنياها)');
  await p.close();
  const p2 = await boot({ phone: true, role: 'employee', token: TOK, init: FAKE_OVL });
  ok(!(await sheetOpen(p2)) && (await dbg(p2)).want === true, '12ج) نافذة تانية مفتوحة = الورقة مستنية');
  await p2.evaluate(() => { document.getElementById('fake-ovl').remove(); window.dispatchEvent(new Event('focus')); });
  await p2.waitForTimeout(250);
  ok(await sheetOpen(p2), '12د) النافذة اتقفلت = الورقة فتحت');
  await p2.close();
  const pc = await boot({ phone: true, role: 'employee', token: TOK, hidden: true, routes: [swapAtt("if (document.hidden || busy) { att.want = true; return; }", "if (busy) { att.want = true; return; }")] });
  cal(await sheetOpen(pc), '(ح) شيل انتظار التاب المخفية → 12أ بيقع');
  await pc.close();
}

// ── 13) إشارة جهاز الشركة ───────────────────────────────────────────────
console.log('── 13) جهاز الشركة');
{
  const p = await boot({ role: 'employee', token: TOK, att: { office: 'approved', phone: 'none', day: { status: 'ok', hm: '10:52', on_time: true, late_min: 0, source: 'phone' } } });
  const b0 = await attCalls(p, 'att_beacon');
  ok(b0.length === 1 && JSON.stringify(Object.keys(b0[0])) === '["p_token"]' && b0[0].p_token === TOK, '13أ) إشارة واحدة مع التحميل بتوكن الجهاز بس');
  ok(/💻 جهاز شركة معتمد/.test(await txt(p, '#kpi-box .kpi-foot')), '13ب) الفوتر: «جهاز شركة معتمد»');
  await p.evaluate(async () => { const m = await import('./js/att/att.js'); m.attRefresh(true); window.dispatchEvent(new Event('focus')); });
  await p.waitForTimeout(300);
  ok((await attCalls(p, 'att_beacon')).length === 1, '13ج) قراية تانية وفوكس جوّه الـ4 دقايق = مفيش إشارة تانية');
  await shift(p, 4 * 60e3 + 5e3);
  await p.evaluate(() => { window.dispatchEvent(new Event('focus')); });
  await p.waitForTimeout(300);
  ok((await attCalls(p, 'att_beacon')).length === 2, '13د) بعد 4 دقايق = إشارة تانية');
  await setA(p, { beacon: { ok: false, error: 'not_office' } });
  await shift(p, 9 * 60e3);
  await p.evaluate(() => { window.dispatchEvent(new Event('focus')); });
  await p.waitForTimeout(300);
  await shift(p, 14 * 60e3);
  await p.evaluate(() => { window.dispatchEvent(new Event('focus')); });
  await p.waitForTimeout(300);
  ok((await attCalls(p, 'att_beacon')).length === 3 && (await dbg(p)).office === 'none', '13هـ) السيرفر قال «مش جهاز شركة» = الإشارة وقفت');
  await p.close();
  const p2 = await boot({ role: 'employee', token: TOK, att: { office: 'none', phone: 'none' } });
  ok((await attCalls(p2, 'att_beacon')).length === 0, '13و) جهاز مش معتمد = ولا إشارة');
  await p2.close();
  const pc = await boot({ role: 'employee', token: TOK, att: { office: 'approved', phone: 'none', day: { status: 'ok', hm: '10:52', on_time: true, late_min: 0, source: 'phone' } },
    routes: [swapAtt("if (now - last < ATT_BEACON_GAP_MS) return;", "")] });
  await pc.evaluate(async () => { const m = await import('./js/att/att.js'); m.attRefresh(true); });
  await pc.waitForTimeout(300);
  cal((await attCalls(pc, 'att_beacon')).length !== 1, '(ط) إشارة من غير مهلة → 13ج بيقع');
  await pc.close();
}

// ── 14) الأدمن ──────────────────────────────────────────────────────────
console.log('── 14) نافذة الأدمن');
const XSS = '<img src=x onerror="window.__XSS=1">';
const MANAGE = (over) => Object.assign({ ok: true, enabled: false, started_on: null, month: '2026-12-01', week_bonus: 125, excuse_max: 2, free_lates: 3, today: '2026-12-05', now: '2026-12-05T09:30:00Z',
  work: { start: '11:00', grace: 10 }, net: { fresh: true, mine: true, last: '2026-12-05T09:28:00Z', ips_today: 1, ip: '41.33.10.5', src: 'cf-connecting-ip' },
  users: [{ id: 'u-ebr', name: 'إبراهيم', admin: false, tracked: true }, { id: 'u-abd', name: XSS, admin: false, tracked: true }, { id: 'u-sab', name: 'محمد صابر', admin: true, tracked: false }],
  rows: [
    { id: 'u-ebr', name: 'إبراهيم', phone: 'approved', day: { status: 'ok', source: 'phone', hm: '10:52', by: null, note: null }, excuse: false, leave: false, month: Object.assign({}, MONTH, { today: 'ok' }) },
    { id: 'u-abd', name: XSS, phone: 'pending', day: null, excuse: false, leave: false, month: Object.assign({}, MONTH, { today: 'missing' }) },
    { id: 'u-ash', name: 'محمد أشرف', phone: 'none', day: { status: 'pending', source: 'phone', hm: '10:41', by: null, note: null }, excuse: true, leave: false, month: Object.assign({}, MONTH, { today: 'ok' }) }],
  pending: [{ user_id: 'u-ash', name: 'محمد أشرف', day: '2026-12-05', hm: '10:41', seen: false }, { user_id: 'u-ebr', name: 'إبراهيم', day: '2026-12-03', hm: '10:50', seen: true }],
  devices: [
    { id: 'd-1', user_id: 'u-abd', name: XSS, kind: 'phone', status: 'pending', label: 'x', ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130', at: '2026-12-05T09:20:00Z', seen: null, on_net: false },
    { id: 'd-2', user_id: 'u-ebr', name: 'إبراهيم', kind: 'phone', status: 'approved', label: 'x', ua: ANDROID, at: '2026-12-04T09:20:00Z', seen: null, on_net: true },
    { id: 'd-3', user_id: 'u-sab', name: 'محمد صابر', kind: 'office', status: 'approved', label: 'x', ua: 'Mozilla/5.0 (Windows NT 10.0) Chrome/130', at: '2026-12-04T09:20:00Z', seen: '2026-12-05T09:28:00Z', on_net: true }] }, over || {});
const ADMIN_INIT = `window.__A.manage = function(args){ window.__MG_N = (window.__MG_N || 0) + 1; var m = JSON.parse(JSON.stringify(window.__MG)); m.month = args && args.p_month === 1 ? '2026-11-01' : '2026-12-01'; m.enabled = window.__A.enabled; return m; };`;
async function bootAdmin(extra) {
  const o = Object.assign({ role: 'admin', kpi: KPI({ is_admin: true, name: 'شيكو' }),
    att: { is_admin: true, tracked: false, name: 'شيكو', enabled: false, phone: 'none', office: 'none', pend: { devices: 1, days: 2 } } }, extra || {});
  o.init = `window.__MG = ${JSON.stringify(MANAGE())};` + ADMIN_INIT + (o.init || '');
  const p = await boot(o);
  if (!(await kpiOpen(p))) { await p.click('#kpi-chip'); await p.waitForTimeout(200); }
  return p;
}
{
  const p = await bootAdmin();
  ok(!(await sheetOpen(p)), '14أ) الأدمن مش متابَع = مفيش ورقة تسجيل');
  ok(await txt(p, '#att-manage') === '👥 الحضور 3' && await hit(p, '#att-manage') === '', '14ب) زرار «👥 الحضور» في فوتر شاشة الصبح بالعدّاد (3)');
  await p.click('#att-manage');
  await p.waitForFunction(() => !!document.querySelector('#attm-body .attm-row'), null, { timeout: 4000 });
  ok(await mgOpen(p) && JSON.stringify(await attCalls(p, 'att_manage')) === '[{"p_month":0}]', '14ج) النافذة فتحت بنداء واحد `att_manage` (p_month 0)');
  ok(await txt(p, '#attm-box .attm-tab.on') === 'الأجهزة (1)', '14د) فتحت على «الأجهزة (1)» عشان فيه طلب مستني');
  ok(!(await p.evaluate(() => window.__XSS)) && !(await has(p, '#attm-box img')) && /<img src=x/.test(await txt(p, '#attm-body')), '14هـ) اسم فيه HTML بيتعرض نص (مفيش عنصر اتحقن)');
  ok(/⚠️ ده كمبيوتر مش موبايل/.test(await txt(p, '#attm-body .attm-row.pend')) && /اتطلب من نت تاني/.test(await txt(p, '#attm-body .attm-row.pend')), '14و) طلب «موبايل» جاي من كمبيوتر ومن نت تاني = متعلّم');
  await p.click('#attm-body [data-m="approve:d-1"]');
  await p.waitForTimeout(300);
  ok(JSON.stringify(await attCalls(p, 'att_device_decide')) === '[{"p_id":"d-1","p_action":"approve"}]' && (await attCalls(p, 'att_manage')).length === 2, '14ز) «اعتمد» = `att_device_decide` approve ثم تحميل تاني');
  await p.click('#attm-body [data-m="revoke:d-2"]');
  await p.waitForTimeout(200);
  ok(await p.evaluate(() => document.getElementById('cmodal-backdrop').style.display) === 'flex' && (await attCalls(p, 'att_device_decide')).length === 1, '14ح) «الغي الاعتماد» بمودال تأكيد — ولسه مفيش نداء');
  await p.click('#cmodal-ok');
  await p.waitForTimeout(300);
  ok(JSON.stringify((await attCalls(p, 'att_device_decide'))[1]) === '{"p_id":"d-2","p_action":"revoke"}', '14ط) التأكيد = `att_device_decide` revoke');
  // النهارده
  await p.click('#attm-box [data-m="tab:today"]');
  await p.waitForTimeout(150);
  const today = await txt(p, '#attm-body');
  ok(/نت الشركة معروف دلوقتي/.test(today) && /10:52 في الميعاد/.test(today) && /ماسجّلش لحد دلوقتي/.test(today) && /10:41 في الميعاد · مستني تأكيد/.test(today) && /مستني تأكيد من أيام فاتت/.test(today), '14ي) «النهارده»: النت · في الميعاد · ماسجّلش · مستني تأكيد · أيام فاتت');
  await p.click('#attm-body [data-m="form:u-abd:2026-12-05"]');
  await p.waitForTimeout(150);
  ok(await has(p, '#attm-time') && await p.evaluate(() => document.activeElement && document.activeElement.id) === 'attm-time', '14ك) «✍️ يدوي» = فورم بالوقت والفوكس عليه');
  await p.fill('#attm-time', '11:05');
  await p.fill('#attm-note', 'موبايله فاصل');
  await p.click('#attm-body [data-m="manual:u-abd:2026-12-05"]');
  await p.waitForTimeout(300);
  ok(JSON.stringify(await attCalls(p, 'att_day_set')) === '[{"p_user":"u-abd","p_day":"2026-12-05","p_action":"manual","p_time":"11:05","p_note":"موبايله فاصل"}]', '14ل) «سجّل يدوي» = `att_day_set` manual بالوقت والملاحظة');
  await setA(p, { dayset: { ok: false, error: 'excuse_limit', max: 2 } });
  await p.click('#attm-body [data-m="excuse:u-ebr:2026-12-05"]');
  await p.waitForTimeout(300);
  const ds = await attCalls(p, 'att_day_set');
  ok(ds[1].p_action === 'excuse' && ds[1].p_user === 'u-ebr' && /الإذن مرتين في الشهر بس/.test(await txt(p, '#attm-body .att-msg') || ''), '14م) «إذن» فوق الحد = «الإذن مرتين في الشهر بس — الموظف ده استخدمهم.»');
  await setA(p, { dayset: { ok: true } });
  await p.click('#attm-body [data-m="confirm:u-ash:2026-12-05"]');
  await p.waitForTimeout(300);
  ok((await attCalls(p, 'att_day_set'))[2].p_action === 'confirm', '14ن) «✅ أكّد» للمستني = confirm');
  await p.click('#attm-body [data-m="dayreject:u-ebr:2026-12-05"]');
  await p.waitForTimeout(200);
  await p.click('#cmodal-ok');
  await p.waitForTimeout(300);
  ok((await attCalls(p, 'att_day_set'))[3].p_action === 'reject', '14س) «الغي الحضور» بتأكيد = reject');
  // الشهر
  await p.click('#attm-box [data-m="tab:month"]');
  await p.waitForTimeout(150);
  ok(await p.evaluate(() => document.querySelectorAll('#attm-body .att-wk').length) === 12 && await p.evaluate(() => document.querySelectorAll('#attm-body .attm-row')[0].querySelectorAll('.attm-d').length) === 6
    && /المستحق لحد دلوقتي: 125 جنيه/.test(await txt(p, '#attm-body')) && await has(p, '#attm-body .attm-d.late'), '14ع) «الشهر»: الأسابيع والأيام والمستحق لكل موظف');
  const nm = (await attCalls(p, 'att_manage')).length;
  await p.click('#attm-body [data-m="month:1"]');
  await p.waitForTimeout(300);
  const mc = await attCalls(p, 'att_manage');
  ok(mc.length === nm + 1 && mc[mc.length - 1].p_month === 1, '14ف) «الشهر اللي فات» = `att_manage` p_month 1');
  // الإعدادات
  await p.click('#attm-box [data-m="tab:settings"]');
  await p.waitForTimeout(150);
  ok(/تسجيل الحضور مقفول على الفريق/.test(await txt(p, '#attm-body')) && /41\.33\.10\.5/.test(await txt(p, '#attm-body')) && /cf-connecting-ip/.test(await txt(p, '#attm-body')), '14ص) «الإعدادات»: الحالة + فحص النت (الـIP والمصدر)');
  await p.click('#attm-body [data-m="enable:1"]');
  await p.waitForTimeout(200);
  ok(await p.evaluate(() => document.getElementById('cmodal-backdrop').style.display) === 'flex' && (await attCalls(p, 'att_config_set')).length === 0, '14ق) «افتحه للفريق» بمودال تأكيد');
  await p.click('#cmodal-ok');
  await p.waitForTimeout(300);
  ok(JSON.stringify(await attCalls(p, 'att_config_set')) === '[{"p_key":"enabled","p_user":null,"p_on":true}]' && /تسجيل الحضور مفتوح للفريق/.test(await txt(p, '#attm-body')), '14ر) التأكيد = `att_config_set` enabled والحالة اتحدّثت');
  await p.click('#attm-body input[data-track="u-sab"]');
  await p.waitForTimeout(300);
  ok(JSON.stringify((await attCalls(p, 'att_config_set'))[1]) === '{"p_key":"tracked","p_user":"u-sab","p_on":true}', '14ش) علامة على «محمد صابر» = tracked');
  await p.keyboard.press('Escape');
  await p.waitForTimeout(150);
  ok(!(await mgOpen(p)) && await kpiOpen(p), '14ت) Esc قفل نافذة الأدمن بس');
  await p.close();
  // «جرّب» + اعتماد جهاز الشركة للأدمن
  const p2 = await bootAdmin({ att: { is_admin: true, tracked: false, name: 'شيكو', enabled: false, phone: 'none', office: 'none', pend: { devices: 0, days: 0 }, req: { ok: true, status: 'approved' } } });
  ok(await txt(p2, '#att-manage') === '👥 الحضور', '14ث) من غير طلبات = الزرار من غير عدّاد');
  await p2.click('#att-manage');
  await p2.waitForFunction(() => !!document.querySelector('#attm-body .attm-row'), null, { timeout: 4000 });
  ok(await txt(p2, '#attm-box .attm-tab.on') === 'النهارده', '14خ) من غير طلبات = بتفتح على «النهارده»');
  await p2.click('#attm-box [data-m="tab:devices"]');
  await p2.waitForTimeout(150);
  await p2.click('#attm-body [data-att="reqoffice"]');
  await p2.waitForTimeout(200);
  await p2.click('#cmodal-ok');
  await p2.waitForTimeout(400);
  const rq2 = await attCalls(p2, 'att_device_request');
  ok(rq2.length === 1 && rq2[0].p_kind === 'office' && (await attCalls(p2, 'att_beacon')).length === 1 && /الجهاز اللي قدامك جهاز شركة معتمد/.test(await txt(p2, '#attm-body')), '14ذ) الأدمن اعتمد جهازه كجهاز شركة = اتعتمد على طول وبعت إشارة');
  await p2.click('#attm-body [data-m="try"]');
  await p2.waitForTimeout(250);
  ok(!(await mgOpen(p2)) && await sheetOpen(p2) && await txt(p2, '#att-box .att-go') === 'اعتمد موبايلي ده', '14ض) «جرّب تسجيل الحضور» = الورقة للأدمن («اعتمد موبايلي ده»)');
  await p2.close();
  // موظف: مالوش الزرار
  const p3 = await boot({ role: 'employee', att: { phone: 'none', day: { status: 'ok', hm: '10:52', on_time: true, late_min: 0, source: 'phone' } } });
  await p3.evaluate(async () => { (await import('./js/att/att.js')).attAct('manage'); });
  await p3.waitForTimeout(200);
  ok(!(await has(p3, '#att-manage')) && !(await mgOpen(p3)) && (await attCalls(p3, 'att_manage')).length === 0, '14ظ) موظف: مفيش زرار «الحضور» ونداء الفتح من الكونسول مابيعملش حاجة');
  await p3.close();
  let pc = await bootAdmin({ routes: [swapAtt("h += '<div class=\"attm-row\"><div class=\"attm-who\"><b>' + esc(r.name) + '</b>", "h += '<div class=\"attm-row\"><div class=\"attm-who\"><b>' + r.name + '</b>")] });
  await pc.click('#att-manage');
  await pc.waitForFunction(() => !!document.querySelector('#attm-body .attm-row'), null, { timeout: 4000 });
  await pc.click('#attm-box [data-m="tab:today"]');
  await pc.waitForTimeout(300);
  cal(!!(await pc.evaluate(() => window.__XSS)) || await has(pc, '#attm-box img'), '(ي) شيل esc من اسم الموظف → 14هـ بيقع');
  await pc.close();
  pc = await boot({ role: 'employee', att: { phone: 'none', day: { status: 'ok', hm: '10:52', on_time: true, late_min: 0, source: 'phone' } }, routes: [swapAtt("if (!d || !d.is_admin) return;\n  buildManage();", "if (!d) return;\n  buildManage();")] });
  await pc.evaluate(async () => { (await import('./js/att/att.js')).attAct('manage'); });
  await pc.waitForTimeout(200);
  cal(await mgOpen(pc), '(م) نافذة الأدمن بتفتح لأي حد → 14ظ بيقع');
  await pc.close();
  // شاشة الصبح اتبنت قبل نافذة الأدمن = هاندلرها الأول: من غير الحارس بتاعها Esc بيقفلها هي (والنافذة اللي فوقها كمان)
  pc = await bootAdmin({ routes: [swapKpi("if (document.querySelector('.att-bd.open, .attm-bd.open')) return;", "")] });
  await pc.click('#att-manage');
  await pc.waitForFunction(() => !!document.querySelector('#attm-body .attm-row'), null, { timeout: 4000 });
  await pc.keyboard.press('Escape');
  await pc.waitForTimeout(150);
  cal(!(await kpiOpen(pc)), '(س) شاشة الصبح من غير حارس «فيه نافذة حضور فوقي» → 14ت بيقع');
  await pc.close();
}

// ── 15) الموبايل والليلي ────────────────────────────────────────────────
console.log('── 15) موبايل 390 · الليلي');
{
  const p = await boot({ phone: true, role: 'employee', token: TOK });
  const g = await p.evaluate(() => { const r = document.getElementById('att-box').getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: innerWidth, h: innerHeight, sw: document.documentElement.scrollWidth }; });
  ok(g.l >= 0 && g.r <= g.w + 0.5 && g.t >= 0 && g.b <= g.h + 0.5 && g.sw <= g.w + 1, '15أ) الورقة جوّه الشاشة ومفيش سكرول أفقي (' + Math.round(g.r - g.l) + '×' + Math.round(g.b - g.t) + ')');
  const bb = await p.evaluate(() => { const r = document.querySelector('#att-box .att-go').getBoundingClientRect(); return r.height; });
  ok(bb >= 48 && await hit(p, '#att-box .att-go') === '', '15ب) زرار التسجيل كبير (' + Math.round(bb) + 'px) وبيتضغط');
  await p.close();
  const pd = await boot({ phone: true, role: 'employee', token: TOK, dark: true });
  const bg = await pd.evaluate(() => getComputedStyle(document.getElementById('att-box')).backgroundColor);
  ok(await sheetOpen(pd) && bg !== 'rgb(255, 255, 255)', '15ج) الليلي: الورقة مش بيضا (' + bg + ')');
  await pd.close();
}

// ── 16) Egress ──────────────────────────────────────────────────────────
console.log('── 16) Egress');
{
  const p = await boot({ phone: true, role: 'employee', token: TOK, att: { day: { status: 'ok', hm: '10:52', on_time: true, late_min: 0, source: 'phone' } } });
  const n0 = (await attCalls(p, 'att_board')).length;
  await p.evaluate(async () => { const k = await import('./js/kpi/kpi.js'); k.kpiRefresh(false); k.kpiRefresh(false); window.dispatchEvent(new Event('focus')); });
  await p.waitForTimeout(250);
  ok(n0 === 1 && (await attCalls(p, 'att_board')).length === 1, '16أ) اتسجّل خلاص: ↻ وفوكس جوّه الكاش = ولا نداء تاني');
  await shift(p, 11 * 60e3);
  await p.evaluate(async () => { (await import('./js/kpi/kpi.js')).kpiRefresh(false); });
  await p.waitForTimeout(250);
  ok((await attCalls(p, 'att_board')).length === 2, '16ب) بعد 10 دقايق ↻ = نداء واحد');
  await p.close();
  const p2 = await boot({ phone: true, role: 'employee', token: TOK, att: { phone: 'pending' } });
  await p2.evaluate(() => { window.dispatchEvent(new Event('focus')); });
  await p2.waitForTimeout(200);
  ok((await attCalls(p2, 'att_board')).length === 1, '16ج) مستني اعتماد: فوكس قبل دقيقة = ولا نداء');
  await shift(p2, 61e3);
  await p2.evaluate(() => { window.dispatchEvent(new Event('focus')); window.dispatchEvent(new Event('focus')); });
  await p2.waitForTimeout(250);
  ok((await attCalls(p2, 'att_board')).length === 2, '16د) مستني اعتماد ورجع للتاب بعد دقيقة = نداء واحد (مش مع كل فوكس)');
  await p2.close();
  const pc = await boot({ phone: true, role: 'employee', token: TOK, att: { phone: 'pending' }, routes: [swapAtt("var ttl = waiting() ? ATT_WAIT_TTL_MS : ATT_TTL_MS;", "var ttl = ATT_TTL_MS;"), ] });
  await shift(pc, 61e3);
  await pc.evaluate(async () => { (await import('./js/kpi/kpi.js')).kpiRefresh(false); });
  await pc.waitForTimeout(250);
  cal((await attCalls(pc, 'att_board')).length !== 2, '(ل) كاش «مستني» = كاش عادي → ↻ بعد دقيقة مابيقراش (16 بيقع)');
  await pc.close();
}

await browser.close();
console.log(bad ? `\n❌ ${bad} فحص وقع` : '\n✅ كله عدّى');
process.exit(bad ? 1 : 0);
