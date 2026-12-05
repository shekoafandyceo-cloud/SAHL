// الحضور من الموبايل — مكافأة المواعيد (v94 · 5 ديسمبر 2026 — طلب المالك)
//
// الموظف بيسجّل حضوره من **موبايله المعتمد** وهو على **نت الشركة**. مفيش Static IP ومفيش رقم سري:
//   أجهزة الشركة المعتمدة بتبعت إشارة (`att_beacon`) والسيرفر بيحفظ الـIP اللي جاية منه = «نت الشركة دلوقتي»،
//   والحضور بيتقبل لو موبايل الموظف طالع من نفس الـIP. مفيش جهاز شركة فاتح = «وقتك اتحفظ» وبيتأكد لوحده.
// 🔴 المتصفح مابيبعتش غير توكن الجهاز — الوقت والـIP والهوية كلهم من السيرفر (`att_checkin`).
// 🔴 Egress (قاعدة v82): مفيش poll ولا ريل-تايم — `att_board` نداء واحد مع الدخول/↻ (كاش 10 دقايق، ودقيقة لو مستني
//    حاجة ورجع للتاب) · إشارة جهاز الشركة رد صغير كل ~5 دقايق ومرة واحدة بين تابات الجهاز.
// السيرفر من غير الدوال (PGRST202) = الموديول ساكت خالص (متوافق الاتجاهين).
// الربط مع شاشة الصبح: `kpi.js` بيستورد من هنا (اتجاه واحد) وبيسجّل الهوكات بـ`attBind` — الملف ده مابيستوردش kpi.

import { $id, esc } from '../core/dom.js';
import { num } from '../core/format.js';
import { sb } from '../core/supabase.js';
import { swallow } from '../core/log.js';
import { showModal } from '../core/modal.js';
import { currentUser } from '../auth/auth.js';
import { tourActive } from '../tour/tour.js';

export var ATT_TTL_MS = 10 * 60 * 1000;        // عمر كاش اللوحة
export var ATT_WAIT_TTL_MS = 60 * 1000;        // مستني حاجة (اعتماد · حضور · تأكيد): رجوع التاب بعد دقيقة = قراية تانية
export var ATT_BEACON_TICK_MS = 60 * 1000;     // فحص محلي كل دقيقة…
export var ATT_BEACON_GAP_MS = 4 * 60 * 1000;  // …والإشارة نفسها مش أقرب من 4 دقايق (لكل الجهاز — كل تاباته)
export var ATT_HOLD_MS = 8000;                 // شاشة الصبح بتستنى رد اللوحة لحد كده بس

var TOKEN_KEY = 'sahl_att_dev';
var BEACON_KEY = 'sahl_att_beacon';

var att = { uid: null, data: null, at: 0, off: false, gen: 0, flight: false, flightAt: 0, busy: false, msg: '',
            dismissed: false, force: false, want: false, retrying: false, stale: false, memToken: null };
var mg = { tab: 'today', data: null, month: 0, busy: false, err: '', flight: false, gen: 0, form: null };
var hooks = { rerender: null, openKpi: null, kick: null, busy: null };

// ───────────────────────── منطق نقي (الهارنس بيستورده) ─────────────────────────

export function attIsPhone(ua, coarse, minSide){
  if (/Android|iPhone|iPad|iPod|Mobile|Windows Phone/i.test(String(ua || ''))) return true;
  return !!coarse && Number(minSide) > 0 && Number(minSide) <= 820;
}

// 'phone' | 'desktop' | 'unknown' — من الـUser-Agent اللي السيرفر سجّله وقت الطلب (الأدمن يعرف الطلب جاي من إيه)
export function attUaKind(ua){
  ua = String(ua || '');
  if (!ua) return 'unknown';
  if (/Android|iPhone|iPad|iPod|Mobile|Windows Phone/i.test(ua)) return 'phone';
  if (/Windows NT|Macintosh|X11|Linux x86_64|CrOS/i.test(ua)) return 'desktop';
  return 'unknown';
}

export function attDeviceLabel(ua){
  ua = String(ua || '');
  var os = /Android/i.test(ua) ? 'Android' : /iPhone|iPod/i.test(ua) ? 'iPhone' : /iPad/i.test(ua) ? 'iPad'
         : /Windows/i.test(ua) ? 'Windows' : /Macintosh/i.test(ua) ? 'Mac' : /Linux/i.test(ua) ? 'Linux' : '';
  var br = /Edg\//.test(ua) ? 'Edge' : /SamsungBrowser/i.test(ua) ? 'Samsung Internet' : /Chrome\//.test(ua) ? 'Chrome'
         : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : '';
  return [os, br].filter(Boolean).join(' · ') || 'جهاز';
}

// '10:52' → «10:52» · '13:05' → «1:05 م»
export function attHm(hm){
  var p = String(hm || '').split(':'), h = parseInt(p[0], 10), m = parseInt(p[1], 10);
  if (!isFinite(h) || !isFinite(m)) return '';
  var mm = (m < 10 ? '0' : '') + m;
  return h < 12 ? (h === 0 ? 12 : h) + ':' + mm + (h < 6 ? ' ص' : '') : (h % 12 === 0 ? 12 : h % 12) + ':' + mm + ' م';
}

function minsAr(m){
  return m === 1 ? 'دقيقة' : m === 2 ? 'دقيقتين' : m <= 10 ? m + ' دقايق' : m + ' دقيقة';
}

// 25 → «25 دقيقة» · 87 → «ساعة و27 دقيقة»
export function attLateText(min){
  min = Math.max(0, Math.round(Number(min) || 0));
  if (min < 60) return minsAr(Math.max(min, 1));
  var h = Math.floor(min / 60), m = min % 60;
  var hs = h === 1 ? 'ساعة' : h === 2 ? 'ساعتين' : h <= 10 ? h + ' ساعات' : h + ' ساعة';
  return hs + (m ? ' و' + minsAr(m) : '');
}

// حالة ورقة التسجيل على الجهاز ده
//   none (مفيش حاجة تتعرض) · checkin · other_net · need_dev · pending_dev · done · saved
export function attSheetState(d, phoneLike, force){
  if (!d || d.ok !== true || !(d.enabled || d.is_admin)) return 'none';
  if (!d.tracked && !force) return 'none';
  if (d.day) return d.day.status === 'pending' ? 'saved' : 'done';
  if (d.off && !force) return 'none';
  if (d.phone === 'approved') return d.net === 'other' ? 'other_net' : 'checkin';
  if (d.phone === 'pending') return 'pending_dev';
  return (phoneLike || force) ? 'need_dev' : 'none';
}

// الحالات اللي الورقة بتفتح فيها لوحدها (لسه فيه حاجة الموظف يعملها أو يعرفها)
export function attSheetAuto(state){
  return state === 'checkin' || state === 'other_net' || state === 'need_dev' || state === 'pending_dev';
}

// سطر الحالة في شاشة الصبح — { cls, text, act }
export function attDayLine(d, canHere){
  if (!d || d.ok !== true || !d.tracked) return null;
  var day = d.day;
  if (day) {
    var hm = attHm(day.hm), man = day.source === 'manual' ? ' (يدوي)' : '';
    if (day.status === 'pending') return { cls: 'a', text: '⏳ وقتك اتحفظ ' + hm + ' — هيتأكد لوحده أول ما جهاز في الشركة يفتح.' };
    if (day.on_time) return { cls: 'g', text: '✅ حضورك اتسجل ' + hm + '، في الميعاد' + man };
    return { cls: 'r', text: '🕒 حضورك اتسجل ' + hm + ' — متأخر ' + attLateText(day.late_min) + man };
  }
  if (d.off) return null;
  return canHere ? { cls: 'a', text: '⚠️ لسه ماسجّلتش حضورك النهارده.', act: 'open', actText: 'سجّل حضوري' }
                 : { cls: 'a', text: '⚠️ لسه ماسجّلتش حضورك النهارده — سجّل من موبايلك وانت على واي فاي الشركة.' };
}

// خانة الأسبوع — { cls, text, tip }
export function attBlockPill(b, bonus){
  var st = b && b.st, day = b && b.bad_day ? parseInt(String(b.bad_day).split('-')[2], 10) : 0;
  if (st === 'lost') return { cls: 'lost', text: 'راحت', tip: (b.bad_st === 'absent' ? 'غياب بدون إذن يوم ' : 'تأخير يوم ') + day };
  if (st === 'ok') return { cls: 'ok', text: num(Math.round(Number(bonus) || 0)) + ' جنيه', tip: 'أسبوع من غير ولا تأخير' };
  if (st === 'now') return { cls: 'now', text: 'ماشي تمام', tip: 'الأسبوع ده لسه شغّال ونضيف لحد دلوقتي' };
  if (st === 'next') return { cls: 'next', text: 'لسه', tip: 'لسه مابدأش' };
  return { cls: 'na', text: '—', tip: 'مش محسوب' };
}

export function attLatesLine(m){
  if (!m) return '';
  var l = Number(m.lates) || 0, a = Number(m.absences) || 0, free = Number(m.free_lates) || 3, s;
  if (!l) s = 'مفيش ولا تأخير الشهر ده.';
  else if (l <= free) s = 'تأخيرات الشهر: ' + l + '. الخصم من ' + ordAr(free + 1) + '.';
  else s = 'تأخيرات الشهر: ' + l + ' — من ' + ordAr(free + 1) + ' فيه خصم.';
  if (a) s += ' غياب بدون إذن: ' + a + '.';
  return s;
}

function ordAr(n){ return ['', 'الأول', 'التاني', 'التالت', 'الرابع', 'الخامس', 'السادس'][n] || ('رقم ' + n); }

function cairo(ms){
  try {
    var parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms));
    var o = {};
    parts.forEach(function(x){ o[x.type] = x.value; });
    var h = parseInt(o.hour, 10) % 24;
    if (!o.year || !isFinite(h)) return null;
    return { day: o.year + '-' + o.month + '-' + o.day, hour: h, hm: (h < 10 ? '0' : '') + h + ':' + o.minute };
  } catch (e) { return null; }
}

// «دلوقتي» بساعة السيرفر: وقت آخر رد + اللي عدّى على الجهاز من ساعتها
function nowMs(){
  var d = att.data, t = d && d.now ? Date.parse(d.now) : NaN;
  return isFinite(t) && att.at ? t + (Date.now() - att.at) : Date.now();
}

function egp(v){ return num(Math.round(Number(v) || 0)) + ' جنيه'; }

// ───────────────────────── توكن الجهاز ─────────────────────────

function randHex(n){
  var a = new Uint8Array(n), s = '', i;
  try { (window.crypto || window.msCrypto).getRandomValues(a); }
  catch (e) { for (i = 0; i < n; i++) a[i] = Math.floor(Math.random() * 256); }
  for (i = 0; i < n; i++) s += (a[i] < 16 ? '0' : '') + a[i].toString(16);
  return s;
}

function token(make, fresh){
  var t = null;
  try { t = localStorage.getItem(TOKEN_KEY); } catch (e) { t = att.memToken; }
  if (!fresh && t && t.length >= 32) return t;
  if (!make) return null;
  t = randHex(32);
  att.memToken = t;
  try { localStorage.setItem(TOKEN_KEY, t); } catch (e) { swallow('att/token', e); }
  return t;
}

function phoneLike(){
  var coarse = false, side = 0;
  try { coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches); } catch (e) { coarse = false; }
  try { side = Math.min(window.screen.width, window.screen.height); } catch (e) { side = 0; }
  return attIsPhone(navigator.userAgent, coarse, side);
}

// ───────────────────────── اللوحة ─────────────────────────

function missingFn(err){
  if (!err) return false;
  var c = String(err.code || ''), m = String(err.message || '');
  return c === 'PGRST202' || c === '42883' || c === '404' || m.indexOf('att_board') >= 0;
}

function state(){ return attSheetState(att.data, phoneLike(), att.force); }
function waiting(){ var s = state(); return attSheetAuto(s) || s === 'saved'; }
function sheetOpen(){ var bd = $id('att-bd'); return !!(bd && bd.classList.contains('open')); }
function kick(){ if (hooks.kick) { try { hooks.kick(); } catch (e) { swallow('att/kick', e); } } }
function rerenderKpi(){ if (hooks.rerender) { try { hooks.rerender(); } catch (e) { swallow('att/rerender', e); } } }

// شاشة الصبح تستنى؟ (لسه بنقرا اللوحة لأول مرة · الورقة مفتوحة أو هتفتح)
export function attHolds(){
  if (att.off) return false;
  if (sheetOpen() || att.want) return true;
  return att.flight && !att.data && Date.now() - att.flightAt < ATT_HOLD_MS;
}

// بيتنادى من `kpiRefresh` (بعد الدخول ومع كل ↻). force = تخطّي الكاش.
export function attRefresh(force){
  if (!sb || !currentUser || !currentUser.id || tourActive) return;
  if (att.uid !== currentUser.id) {
    att = { uid: currentUser.id, data: null, at: 0, off: false, gen: att.gen + 1, flight: false, flightAt: 0, busy: false, msg: '',
            dismissed: false, force: false, want: false, retrying: false, stale: false, memToken: att.memToken };
    mg = { tab: 'today', data: null, month: 0, busy: false, err: '', flight: false, gen: mg.gen + 1, form: null };
    closeSheet(true); closeManage();
  }
  if (att.off) return;
  var ttl = waiting() ? ATT_WAIT_TTL_MS : ATT_TTL_MS;
  if (!force && att.data && !att.stale && Date.now() - att.at < ttl) { afterBoard(); return; }
  if (att.flight) return;
  att.flight = true; att.flightAt = Date.now();
  var gen = att.gen, uid = att.uid, q;
  try { q = sb.rpc('att_board', { p_token: token(false) }); }
  catch (e) { att.flight = false; swallow('att/refresh', e); kick(); return; }
  Promise.resolve(q).then(function(r){
    if (gen !== att.gen || uid !== att.uid) return;
    att.flight = false;
    if (r && r.error) {
      if (missingFn(r.error)) att.off = true;
      refreshFailed(); return;
    }
    var d = r && r.data;
    att.data = (d && d.ok === true) ? d : null;
    att.at = Date.now();
    att.stale = false;
    att.retrying = false;
    afterBoard();
  }, function(e){
    if (gen !== att.gen) return;
    att.flight = false;
    swallow('att/refresh', e); refreshFailed();
  });
}

// القراية وقعت: اللي معروض بيفضل، و«جرّب تاني» بيقول السبب
function refreshFailed(){
  if (att.retrying) { att.retrying = false; att.msg = 'النت واقع أو السيرفر مارَدّش — جرّب تاني.'; }
  if (sheetOpen()) renderSheet();
  kick();
}

function afterBoard(){
  var d = att.data;
  if (d && d.office === 'approved') beacon();
  if (sheetOpen()) renderSheet(); else maybeSheet();
  rerenderKpi();
  if (!attHolds()) kick();
}

// الورقة بتفتح لوحدها: لسه فيه حاجة يعملها · ماقفلهاش في الجلسة دي · التاب ظاهرة · مش مشغول
function maybeSheet(){
  var s = state();
  if (!attSheetAuto(s) || att.dismissed || tourActive) { att.want = false; return; }
  var busy = false;
  try { busy = !!(hooks.busy && hooks.busy()); } catch (e) { busy = false; }
  if (document.hidden || busy) { att.want = true; return; }
  att.want = false;
  openSheet();
}

// ───────────────────────── ورقة التسجيل ─────────────────────────

function greet(d){
  var c = cairo(nowMs()), hr = c ? c.hour : 9;
  return (hr < 12 ? 'صباح الخير' : 'مساء الخير') + ' يا ' + (d.name || '');
}

function weeksHtml(m){
  if (!m || !Array.isArray(m.blocks) || !m.since) return '';
  var h = '<div class="att-weeks">';
  m.blocks.forEach(function(b){
    var p = attBlockPill(b, m.week_bonus);
    h += '<div class="att-wk ' + p.cls + '" title="' + esc(p.tip) + '"><span class="att-wk-n">أسبوع ' + (Number(b.n) || '') + '</span><b class="att-wk-s">' + esc(p.text) + '</b></div>';
  });
  return h + '</div>';
}

function sheetBody(d, s){
  var ap = esc(d.approver || 'الأدمن'), h = '';
  if (s === 'checkin') {
    var c = cairo(nowMs());
    h += '<p class="att-p">سجّل حضورك أول ما توصل.</p>'
      + '<div class="att-clock">الساعة دلوقتي <b dir="ltr" id="att-clock">' + esc(attHm(c ? c.hm : '')) + '</b></div>'
      + (d.net === 'office' ? '<div class="att-pill g">انت على نت الشركة</div>'
                            : '<div class="att-pill a">مفيش جهاز في الشركة فاتح لسه — سجّل ووقتك هيتحفظ ويتأكد لوحده.</div>')
      + '<button type="button" class="att-go" data-att="checkin"' + (att.busy ? ' disabled' : '') + '>' + (att.busy ? 'بيتسجّل…' : 'سجّل حضوري') + '</button>'
      + '<p class="att-fine">الحضور بيتحسب من موبايلك ده بس، وانت على واي فاي الشركة.</p>'
      + '<p class="att-fine">موبايلك مش معاك أو فاصل؟ ' + ap + ' يسجل حضورك يدوي، وبيتكتب إنه يدوي.</p>';
  } else if (s === 'other_net') {
    h += '<div class="att-prob r"><b>افتح واي فاي الشركة</b><span>انت على داتا الموبايل أو نت تاني. الحضور بيتسجل من نت الشركة بس.</span></div>'
      + '<button type="button" class="att-go" data-att="retry"' + (att.retrying ? ' disabled' : '') + '>' + (att.retrying ? 'بنشوف…' : 'جرّب تاني') + '</button>'
      + '<p class="att-fine">موبايلك مش معاك أو فاصل؟ ' + ap + ' يسجل حضورك يدوي، وبيتكتب إنه يدوي.</p>';
  } else if (s === 'need_dev') {
    h += '<div class="att-prob a"><b>الموبايل ده مش معتمد</b><span>'
      + (d.is_admin ? 'اعتمده مرة واحدة وبعدها تسجّل منه.' : 'اطلب من ' + ap + ' يعتمد موبايلك، ودي بتتعمل مرة واحدة.') + '</span>'
      + (d.phone === 'other' ? '<span>انت معتمد موبايل تاني قبل كده — لو ده موبايلك الجديد اطلب اعتماده، والقديم هيتلغى بعد الاعتماد.</span>' : '') + '</div>'
      + '<button type="button" class="att-go" data-att="reqphone"' + (att.busy ? ' disabled' : '') + '>' + (att.busy ? 'بيتبعت…' : (d.is_admin ? 'اعتمد موبايلي ده' : 'اطلب اعتماد الموبايل ده')) + '</button>'
      + '<p class="att-fine">الحضور بيتحسب من موبايل واحد معتمد لكل موظف، وانت على واي فاي الشركة.</p>';
  } else if (s === 'pending_dev') {
    h += '<div class="att-prob b"><b>طلبك اتبعت ✅</b><span>مستني ' + ap + ' يعتمد موبايلك. بعد الاعتماد دوس «حدّث» وسجّل حضورك.</span></div>'
      + '<button type="button" class="att-go" data-att="retry"' + (att.retrying ? ' disabled' : '') + '>' + (att.retrying ? 'بنشوف…' : '↻ حدّث') + '</button>';
  } else if (s === 'done' || s === 'saved') {
    var day = d.day || {};
    if (s === 'saved') {
      h += '<div class="att-res a"><span>وقتك اتحفظ</span> <b dir="ltr">' + esc(attHm(day.hm)) + '</b></div>'
        + '<p class="att-p">مفيش جهاز في الشركة فاتح لسه. أول ما جهاز يفتح، حضورك يتأكد لوحده بنفس الوقت.</p>';
    } else {
      h += '<div class="att-res ' + (day.on_time ? 'g' : 'r') + '"><span>حضورك اتسجل</span> <b dir="ltr">' + esc(attHm(day.hm)) + '</b></div>'
        + '<p class="att-p">' + (day.on_time ? 'في الميعاد ✅' : 'متأخر ' + esc(attLateText(day.late_min)) + (day.source === 'manual' ? ' (يدوي)' : '')) + '</p>';
    }
    if (d.month && d.month.since) h += '<div class="att-mini"><div class="att-mini-t">المواعيد — الشهر ده</div>' + weeksHtml(d.month)
      + '<div class="att-fine">' + esc(attLatesLine(d.month)) + '</div></div>';
    h += '<button type="button" class="att-go" data-att="kpi">' + (hooks.openKpi ? 'شوف أرقامك' : 'تمام') + '</button>';
  }
  if (att.msg) h += '<div class="att-msg">' + esc(att.msg) + '</div>';
  return h;
}

function buildSheet(){
  if ($id('att-bd')) return;
  var bd = document.createElement('div');
  bd.className = 'att-bd';
  bd.id = 'att-bd';
  bd.innerHTML = '<section class="att-box" id="att-box" role="dialog" aria-modal="true" aria-labelledby="att-title" tabindex="-1"></section>';
  document.body.appendChild(bd);
  bd.addEventListener('click', function(e){
    var t = e.target;
    if (t === bd) { closeSheet(); return; }
    var b = t && t.closest ? t.closest('button') : null;
    if (b && b.getAttribute('data-att')) attAct(b.getAttribute('data-att'));
  });
  window.addEventListener('keydown', function(e){
    if (e.key !== 'Escape' || !sheetOpen()) return;
    var cm = $id('cmodal-backdrop');
    if (cm && cm.style.display !== 'none' && cm.style.display !== '') return;
    // stopImmediatePropagation: هاندلر شاشة الصبح على نفس الـwindow — لو اتسجّل بعدنا كان هيقفلها هي كمان بنفس الضغطة
    e.stopImmediatePropagation(); closeSheet();
  }, true);
}

function renderSheet(){
  var box = $id('att-box'), d = att.data;
  if (!box) return;
  var s = state();
  if (!d || s === 'none') { closeSheet(true); return; }
  box.innerHTML = '<div class="att-head"><h2 id="att-title">' + esc(greet(d)) + '</h2>'
    + '<button type="button" class="att-x" data-att="close" aria-label="قفل">✕</button></div>' + sheetBody(d, s);
}

function openSheet(){
  if (!att.data) return;
  buildSheet();
  att.msg = '';
  renderSheet();
  var bd = $id('att-bd'), box = $id('att-box');
  if (!bd || state() === 'none') return;
  bd.classList.add('open');
  try { box.focus({ preventScroll: true }); } catch (e) { swallow('att/focus', e); }
}

// quiet = قفل من الكود (تبديل حساب · مفيش حاجة تتعرض) — مش «الموظف قفلها»
function closeSheet(quiet){
  var bd = $id('att-bd'), was = !!(bd && bd.classList.contains('open'));
  if (bd) bd.classList.remove('open');
  att.want = false; att.force = false;
  if (!quiet && was) { att.dismissed = true; kick(); }
}

function tickClock(){
  var el = $id('att-clock');
  if (!el || !sheetOpen()) return;
  var c = cairo(nowMs());
  if (c) el.textContent = attHm(c.hm);
}

// ───────────────────────── الأفعال ─────────────────────────

var ERR = {
  disabled: 'تسجيل الحضور مقفول دلوقتي.',
  not_tracked: 'الحضور مش متفعّل على حسابك.',
  device: 'الموبايل ده مش معتمد.',
  too_many: 'طلبات كتير النهارده — كلّم الأدمن.',
  bad_token: 'حصلت مشكلة في تعريف الجهاز — حدّث الصفحة وجرّب تاني.',
  admin_only: 'الصلاحية دي للأدمن بس.'
};

function fail(res, r){
  var code = res && res.error;
  att.msg = code === 'too_early' ? 'التسجيل بيفتح الساعة ' + attHm(res.open || '06:00') + ' الصبح.'
          : (ERR[code] || (r && r.error ? 'النت واقع أو السيرفر مارَدّش — جرّب تاني.' : 'ماتسجّلش — جرّب تاني.'));
}

function doCheckin(){
  if (att.busy || !sb || !att.data) return;
  att.busy = true; att.msg = '';
  renderSheet();
  var uid = att.uid;
  sb.rpc('att_checkin', { p_token: token(false) }).then(function(r){
    att.busy = false;
    if (att.uid !== uid || !att.data) return;
    var res = r && r.data;
    if (r && r.error || !res) fail(null, r || { error: true });
    else if (res.ok === true) {
      att.data.day = { status: res.status, hm: res.hm, on_time: res.on_time === true, late_min: Number(res.late_min) || 0, source: 'phone' };
      att.stale = true;                // الشهر اتغيّر — القراية الجاية من السيرفر (مش `att.at = 0`: ده مرساة ساعة السيرفر كمان)
      attRefreshSoon();
    }
    else if (res.error === 'other_net') att.data.net = 'other';
    else if (res.error === 'device') { att.data.phone = 'none'; fail(res); }
    else fail(res);
    renderSheet(); rerenderKpi();
  }, function(e){
    att.busy = false; att.msg = 'النت واقع أو السيرفر مارَدّش — جرّب تاني.';
    swallow('att/checkin', e);
    if (att.uid === uid) renderSheet();
  });
}

// بعد التسجيل: قراية واحدة للّوحة (الشهر والأسابيع) من غير ما نمسح اللي اتعرض
function attRefreshSoon(){
  setTimeout(function(){ attRefresh(true); }, 600);
}

function doRequest(kind, again){
  if (att.busy && !again) return;
  if (!sb || !att.data) return;
  att.busy = true; att.msg = '';
  renderSheet(); mgRender();
  var uid = att.uid;
  sb.rpc('att_device_request', { p_kind: kind, p_token: token(true, !!again), p_label: attDeviceLabel(navigator.userAgent) }).then(function(r){
    if (att.uid !== uid || !att.data) { att.busy = false; return; }
    var res = r && r.data;
    // التوكن ده متسجّل بنوع تاني/لحد تاني/اتلغى = توكن جديد ومحاولة واحدة
    if (res && res.ok === false && res.error === 'token_used' && !again) { doRequest(kind, true); return; }
    att.busy = false;
    if (r && r.error || !res) fail(null, r || { error: true });
    else if (res.ok === true) {
      if (kind === 'phone') att.data.phone = res.status === 'approved' ? 'approved' : 'pending';
      else { att.data.office = res.status === 'approved' ? 'approved' : 'pending'; if (res.status === 'approved') beacon(); }
      if (mg.data) mgLoad();
    }
    else fail(res);
    if (kind === 'office' && att.msg) mg.err = att.msg;
    renderSheet(); rerenderKpi(); mgRender();
  }, function(e){
    att.busy = false; att.msg = 'النت واقع أو السيرفر مارَدّش — جرّب تاني.';
    swallow('att/request', e);
    if (att.uid === uid) { renderSheet(); mgRender(); }
  });
}

function doRetry(){
  if (att.busy || att.retrying) return;
  att.retrying = true; att.msg = '';
  renderSheet();
  attRefresh(true);          // الرد (نجاح أو فشل) بيشيل `retrying` ويرسم الورقة
}

// كل زرار عليه data-att (في الورقة · في شاشة الصبح · في نافذة الأدمن) بيعدّي من هنا
export function attAct(act){
  if (act === 'checkin') doCheckin();
  else if (act === 'retry') doRetry();
  else if (act === 'reqphone') doRequest('phone');
  else if (act === 'reqoffice') askOffice();
  else if (act === 'close') closeSheet();
  else if (act === 'open') { att.dismissed = false; openSheet(); }
  else if (act === 'manage') openManage();
  else if (act === 'kpi') {
    closeSheet(true); att.dismissed = true;
    if (hooks.openKpi) { try { hooks.openKpi(); } catch (e) { swallow('att/openKpi', e); } }
  }
}

function askOffice(){
  var d = att.data;
  if (!d || att.busy) return;
  showModal({
    icon: '💻',
    title: d.is_admin ? 'تعتمد الجهاز ده كجهاز شركة؟' : 'تطلب اعتماد الجهاز ده كجهاز شركة؟',
    sub: 'جهاز الشركة هو اللي بيعرّف السيستم «نت الشركة» طول ما سهل مفتوح عليه. اعتمد بس الأجهزة اللي بتفضل في الشركة — جهاز بيتفتح من البيت هيبوّظ تسجيل الحضور.',
    okLabel: d.is_admin ? 'اعتمده' : 'ابعت الطلب',
    onOk: function(){ doRequest('office'); }
  });
}

// ───────────────────────── إشارة جهاز الشركة ─────────────────────────

function beacon(){
  var d = att.data;
  if (!sb || !d || d.office !== 'approved' || tourActive || !att.uid) return;
  var now = Date.now(), last = 0, t = token(false);
  if (!t) return;
  try { last = parseInt(localStorage.getItem(BEACON_KEY) || '0', 10) || 0; } catch (e) { last = 0; }
  if (now - last < ATT_BEACON_GAP_MS) return;
  try { localStorage.setItem(BEACON_KEY, String(now)); } catch (e) { swallow('att/beaconKey', e); }
  var uid = att.uid;
  try {
    Promise.resolve(sb.rpc('att_beacon', { p_token: t })).then(function(r){
      var res = r && r.data;
      if (att.uid === uid && att.data && res && res.ok === false && res.error === 'not_office') att.data.office = 'none';
    }, function(e){ swallow('att/beacon', e); });
  } catch (e) { swallow('att/beacon', e); }
}

// ───────────────────────── القطع اللي شاشة الصبح بتعرضها ─────────────────────────

function canCheckHere(){
  var s = state();
  return attSheetAuto(s);
}

// سطر الحالة تحت العنوان
export function attKpiLine(){
  var ln = attDayLine(att.data, canCheckHere());
  if (!ln) return '';
  return '<div class="att-line ' + ln.cls + '"><span>' + esc(ln.text) + '</span>'
    + (ln.act ? '<button type="button" class="att-link" data-att="' + ln.act + '">' + esc(ln.actText) + '</button>' : '') + '</div>';
}

// كارت «المواعيد» في عمود الموظف
export function attKpiCard(){
  var d = att.data;
  if (!d || d.ok !== true || !d.tracked || !d.month) return '';
  var m = d.month, h = '<div class="kpi-card sub att-card"><div class="kpi-card-top"><span class="kpi-card-t">المواعيد</span>'
    + '<span class="kpi-card-s">الميعاد <b dir="ltr">' + esc(attHm(d.work && d.work.start)) + '</b> · سماح ' + minsAr(Number(d.work && d.work.grace) || 0) + '</span></div>';
  if (!m.since) return h + '<div class="kpi-fine">الحضور لسه مابدأش يتحسب.</div></div>';
  h += weeksHtml(m) + '<div class="kpi-line">' + esc(attLatesLine(m)) + '</div>'
    + '<div class="kpi-fine">كل أسبوع من غير ولا تأخير ولا غياب بدون إذن = ' + esc(egp(m.week_bonus)) + '. الإذن: استخدمت ' + (Number(m.excuses_used) || 0) + ' من ' + (Number(m.excuse_max) || 0) + ' الشهر ده.</div>';
  return h + '</div>';
}

// زرار الأدمن في فوتر شاشة الصبح
export function attKpiAdmin(){
  var d = att.data;
  if (!d || d.ok !== true || !d.is_admin) return '';
  var n = d.pend ? (Number(d.pend.devices) || 0) + (Number(d.pend.days) || 0) : 0;
  return '<button type="button" class="kpi-toggle att-mbtn" id="att-manage" data-att="manage">👥 الحضور' + (n ? ' <i class="att-badge">' + n + '</i>' : '') + '</button>';
}

// للموظف على كمبيوتر: طلب اعتماد الجهاز كجهاز شركة / حالته
export function attKpiFoot(){
  var d = att.data;
  if (!d || d.ok !== true || d.is_admin || !d.enabled || phoneLike()) return '';
  if (d.office === 'approved') return '<span class="att-off-ok" title="الجهاز ده بيعرّف السيستم «نت الشركة» طول ما سهل مفتوح عليه">💻 جهاز شركة معتمد</span>';
  if (d.office === 'pending') return '<span class="att-off-ok">💻 طلب اعتماد الجهاز مستني الأدمن</span>';
  return '<button type="button" class="att-link" data-att="reqoffice">💻 اطلب اعتماد الجهاز ده كجهاز شركة</button>';
}

// ───────────────────────── نافذة الأدمن ─────────────────────────

var ST_TXT = { ok: 'في الميعاد', excused: 'متأخر بإذن', late: 'متأخر', absent: 'غياب بدون إذن', off: 'إجازة أسبوعية', leave: 'إجازة بإذن',
               na: 'مش محسوب', next: 'لسه', due: 'لسه ماجاش', missing: 'ماسجّلش لحد دلوقتي' };

function mgOpen(){ var bd = $id('attm-bd'); return !!(bd && bd.classList.contains('open')); }

function buildManage(){
  if ($id('attm-bd')) return;
  var bd = document.createElement('div');
  bd.className = 'attm-bd';
  bd.id = 'attm-bd';
  bd.innerHTML = '<section class="attm-box" id="attm-box" role="dialog" aria-modal="true" aria-labelledby="attm-title" tabindex="-1"></section>';
  document.body.appendChild(bd);
  bd.addEventListener('click', function(e){
    var t = e.target;
    if (t === bd) { closeManage(); return; }
    var b = t && t.closest ? t.closest('[data-m]') : null;
    if (b) { mgAct(b.getAttribute('data-m'), b); return; }
    var a = t && t.closest ? t.closest('button[data-att]') : null;
    if (a) attAct(a.getAttribute('data-att'));
  });
  bd.addEventListener('change', function(e){
    var t = e.target;
    if (t && t.getAttribute && t.getAttribute('data-track')) mgConfig('tracked', t.getAttribute('data-track'), !!t.checked);
  });
  window.addEventListener('keydown', function(e){
    if (e.key !== 'Escape' || !mgOpen() || sheetOpen()) return;
    var cm = $id('cmodal-backdrop');
    if (cm && cm.style.display !== 'none' && cm.style.display !== '') return;
    e.stopImmediatePropagation(); closeManage();
  }, true);
}

function openManage(){
  var d = att.data;
  if (!d || !d.is_admin) return;
  buildManage();
  mg.err = ''; mg.form = null;
  var n = d.pend ? Number(d.pend.devices) || 0 : 0;
  mg.tab = n ? 'devices' : 'today';
  mgRender();
  $id('attm-bd').classList.add('open');
  try { $id('attm-box').focus({ preventScroll: true }); } catch (e) { swallow('att/mfocus', e); }
  mgLoad();
}

function closeManage(){
  var bd = $id('attm-bd');
  if (bd) bd.classList.remove('open');
  mg.form = null;
}

function mgLoad(){
  if (!sb || !att.data || !att.data.is_admin) return;
  mg.flight = true;
  var gen = ++mg.gen, uid = att.uid;
  mgRender();
  Promise.resolve(sb.rpc('att_manage', { p_month: mg.month })).then(function(r){
    if (gen !== mg.gen || uid !== att.uid) return;
    mg.flight = false;
    var res = r && r.data;
    if (r && r.error || !res || res.ok !== true) { mg.err = res && res.error === 'admin_only' ? ERR.admin_only : 'ماتحمّلش — جرّب تاني.'; mgRender(); return; }
    mg.data = res;
    // العدّاد على زرار «الحضور» من نفس الرد
    if (att.data) {
      att.data.enabled = res.enabled === true;
      att.data.pend = { devices: (res.devices || []).filter(function(x){ return x.status === 'pending'; }).length, days: (res.pending || []).length };
      rerenderKpi();
    }
    mgRender();
  }, function(e){
    if (gen !== mg.gen) return;
    mg.flight = false; mg.err = 'النت واقع أو السيرفر مارَدّش — جرّب تاني.';
    swallow('att/manage', e); mgRender();
  });
}

function mgCall(fn, args, after){
  if (mg.busy || !sb) return;
  mg.busy = true; mg.err = '';
  var uid = att.uid;
  Promise.resolve(sb.rpc(fn, args)).then(function(r){
    mg.busy = false;
    if (uid !== att.uid) return;
    var res = r && r.data;
    if (r && r.error || !res) { mg.err = 'ماتحفظش — جرّب تاني.'; mgRender(); return; }
    if (res.ok !== true) {
      mg.err = res.error === 'excuse_limit' ? 'الإذن ' + ordTimes(res.max) + ' في الشهر بس — الموظف ده استخدمهم.'
        : res.error === 'future' ? 'الوقت ده لسه ماجاش.' : res.error === 'bad_time' ? 'اكتب الوقت صح (مثلاً 11:05).'
        : res.error === 'no_row' ? 'مفيش حضور متسجّل يتعدّل.' : res.error === 'not_pending' ? 'الطلب ده اتبتّ فيه قبل كده.'
        : (ERR[res.error] || 'ماتحفظش — جرّب تاني.');
      // الطلب اتبتّ فيه من جهاز تاني / مفيش صف = اللي معروض قديم
      if (res.error === 'not_pending' || res.error === 'no_row' || res.error === 'not_found') mgLoad(); else mgRender();
      return;
    }
    if (after) after(res);
    mg.form = null;
    mgLoad();
  }, function(e){
    mg.busy = false; mg.err = 'النت واقع أو السيرفر مارَدّش — جرّب تاني.';
    swallow('att/' + fn, e); mgRender();
  });
}

function ordTimes(n){ n = Number(n) || 0; return n === 1 ? 'مرة' : n === 2 ? 'مرتين' : n + ' مرات'; }

function mgConfig(key, user, on){
  mgCall('att_config_set', { p_key: key, p_user: user || null, p_on: !!on }, function(){
    if (key === 'enabled' && att.data) { att.data.enabled = !!on; rerenderKpi(); }
  });
}

function mgAct(m, el){
  var p = String(m || '').split(':'), a = p[0], id = p[1] || '', day = p[2] || '';
  var D = mg.data || {};
  if (a === 'x') closeManage();
  else if (a === 'tab') { mg.tab = id; mg.form = null; mg.err = ''; mgRender(); }
  else if (a === 'reload') mgLoad();
  else if (a === 'month') { mg.month = Number(id) || 0; mgLoad(); }
  else if (a === 'approve') mgCall('att_device_decide', { p_id: id, p_action: 'approve' });
  else if (a === 'reject' || a === 'revoke') {
    showModal({
      icon: '🚫', title: a === 'reject' ? 'ترفض الطلب ده؟' : 'تلغي اعتماد الجهاز ده؟',
      sub: a === 'reject' ? 'الموظف هيقدر يطلب تاني.' : 'لو ده موبايل موظف مش هيعرف يسجّل حضوره منه لحد ما يتعتمد تاني. ولو جهاز شركة هيبطّل يعرّف السيستم «نت الشركة».',
      okLabel: a === 'reject' ? 'ارفض' : 'الغي الاعتماد',
      onOk: function(){ mgCall('att_device_decide', { p_id: id, p_action: a }); }
    });
  }
  else if (a === 'form') { mg.form = (mg.form && mg.form.u === id) ? null : { u: id, day: day || D.today }; mg.err = ''; mgRender();
    var inp = $id('attm-time'); if (inp) { try { inp.focus(); } catch (e) { swallow('att/tf', e); } } }
  else if (a === 'manual') {
    var ti = $id('attm-time'), no = $id('attm-note');
    mgCall('att_day_set', { p_user: id, p_day: day, p_action: 'manual', p_time: ti ? String(ti.value || '').slice(0, 5) : '', p_note: no ? no.value : null });
  }
  else if (a === 'confirm' || a === 'excuse' || a === 'unexcuse' || a === 'leave' || a === 'unleave')
    mgCall('att_day_set', { p_user: id, p_day: day, p_action: a, p_time: null, p_note: null });
  else if (a === 'dayreject') {
    showModal({
      icon: '✕', title: 'تلغي الحضور ده؟', sub: 'اليوم هيتحسب من غير حضور لحد ما يتسجّل تاني (من الموبايل أو يدوي).', okLabel: 'الغي الحضور',
      onOk: function(){ mgCall('att_day_set', { p_user: id, p_day: day, p_action: 'reject', p_time: null, p_note: null }); }
    });
  }
  else if (a === 'enable') {
    var on = id === '1';
    showModal({
      icon: on ? '👀' : '🔒',
      title: on ? 'تفتح تسجيل الحضور للفريق؟' : 'تقفل تسجيل الحضور على الفريق؟',
      sub: on ? 'كل موظف متابَع هيتطلب منه يسجّل حضوره من موبايله المعتمد أول ما يفتح سهل. الحساب بيبدأ من يوم الفتح.'
              : 'الموظفين مش هيشوفوا تسجيل الحضور ولا هيقدروا يسجّلوا. اللي اتسجّل بيفضل محفوظ.',
      okLabel: on ? 'افتحه' : 'اقفله',
      onOk: function(){ mgConfig('enabled', null, on); }
    });
  }
  else if (a === 'try') { closeManage(); att.force = true; att.dismissed = false; openSheet(); }
  if (el && el.blur && a !== 'form') { try { el.blur(); } catch (e) { swallow('att/blur', e); } }
}

function agoText(iso){
  var t = Date.parse(iso || '');
  if (!isFinite(t)) return '';
  var m = Math.max(0, Math.round((nowMs() - t) / 60000));
  if (m < 1) return 'دلوقتي';
  if (m < 60) return 'من ' + minsAr(m);
  var h = Math.round(m / 60);
  if (h < 24) return 'من ' + (h === 1 ? 'ساعة' : h === 2 ? 'ساعتين' : h <= 10 ? h + ' ساعات' : h + ' ساعة');
  var dd = Math.round(h / 24);
  return 'من ' + (dd === 1 ? 'يوم' : dd === 2 ? 'يومين' : dd <= 10 ? dd + ' أيام' : dd + ' يوم');
}

function rowState(r){
  var st = r.month && r.month.today, day = r.day, cls = 'n', txt = ST_TXT[st] || '—';
  if (day) {
    var hm = '<b dir="ltr">' + esc(attHm(day.hm)) + '</b>';
    cls = st === 'ok' ? 'g' : st === 'excused' ? 'a' : 'r';
    txt = hm + ' ' + (ST_TXT[st] || '');
    if (day.status === 'pending') { txt += ' · مستني تأكيد'; cls = 'a'; }
    if (day.source === 'manual') txt += ' · يدوي' + (day.by ? ' (' + esc(day.by) + ')' : '');
  } else if (st === 'missing' || st === 'absent') cls = 'r';
  else if (st === 'due') cls = 'a';
  return '<span class="attm-st ' + cls + '">' + txt + '</span>';
}

function formHtml(r, D){
  var c = cairo(nowMs());
  return '<div class="attm-form"><label>وقت الحضور <input type="time" id="attm-time" value="' + esc(c ? c.hm : '11:00') + '"></label>'
    + '<input type="text" id="attm-note" maxlength="120" placeholder="ملاحظة (اختياري) — مثلاً: موبايله فاصل">'
    + '<button type="button" class="attm-btn pri" data-m="manual:' + esc(r.id) + ':' + esc(D.today) + '">سجّل يدوي</button>'
    + '<button type="button" class="attm-btn" data-m="form:' + esc(r.id) + '">إلغاء</button></div>';
}

function tabToday(D){
  var net = D.net || {}, h = '';
  h += '<div class="attm-net ' + (net.fresh ? 'g' : 'n') + '">' + (net.fresh
      ? '🟢 نت الشركة معروف دلوقتي — آخر إشارة من جهاز شركة ' + esc(agoText(net.last)) + '.'
      : '⚪ مفيش جهاز شركة باعت إشارة دلوقتي' + (net.last ? ' (آخر إشارة ' + esc(agoText(net.last)) + ')' : '') + ' — اللي هيسجّل وقته هيتحفظ «مستني تأكيد».') + '</div>';
  var rows = D.rows || [];
  if (!rows.length) h += '<div class="attm-empty">مفيش موظفين متابَعين — اختارهم من «الإعدادات».</div>';
  rows.forEach(function(r){
    var u = esc(r.id), t = esc(D.today), day = r.day;
    h += '<div class="attm-row"><div class="attm-who"><b>' + esc(r.name) + '</b><span class="attm-ph ' + (r.phone === 'approved' ? 'g' : r.phone === 'pending' ? 'a' : 'n') + '">'
      + (r.phone === 'approved' ? '📱 موبايله معتمد' : r.phone === 'pending' ? '📱 مستني اعتماد' : '📱 مفيش موبايل معتمد') + '</span></div>'
      + '<div class="attm-mid">' + rowState(r) + (r.excuse ? '<span class="attm-tag">إذن</span>' : '') + (r.leave ? '<span class="attm-tag">إجازة</span>' : '') + '</div>'
      + '<div class="attm-acts">'
      + (day && day.status === 'pending' ? '<button type="button" class="attm-btn pri" data-m="confirm:' + u + ':' + t + '">✅ أكّد</button>' : '')
      + (!day ? '<button type="button" class="attm-btn" data-m="form:' + u + ':' + t + '">✍️ يدوي</button>' : '<button type="button" class="attm-btn dan" data-m="dayreject:' + u + ':' + t + '">الغي الحضور</button>')
      + '<button type="button" class="attm-btn" data-m="' + (r.excuse ? 'unexcuse' : 'excuse') + ':' + u + ':' + t + '">' + (r.excuse ? 'شيل الإذن' : 'إذن') + '</button>'
      + '<button type="button" class="attm-btn" data-m="' + (r.leave ? 'unleave' : 'leave') + ':' + u + ':' + t + '">' + (r.leave ? 'شيل الإجازة' : 'إجازة') + '</button>'
      + '</div>' + (mg.form && mg.form.u === r.id ? formHtml(r, D) : '') + '</div>';
  });
  var pend = (D.pending || []).filter(function(x){ return x.day !== D.today; });
  if (pend.length) {
    h += '<div class="attm-sec">مستني تأكيد من أيام فاتت</div>';
    pend.forEach(function(x){
      h += '<div class="attm-row"><div class="attm-who"><b>' + esc(x.name) + '</b><span class="attm-ph n">' + esc(x.day) + '</span></div>'
        + '<div class="attm-mid"><span class="attm-st a"><b dir="ltr">' + esc(attHm(x.hm)) + '</b> · ' + (x.seen ? 'نفس نت الشركة يومها' : 'النت ده ماتشافش كنت شركة يومها ⚠️') + '</span></div>'
        + '<div class="attm-acts"><button type="button" class="attm-btn pri" data-m="confirm:' + esc(x.user_id) + ':' + esc(x.day) + '">✅ أكّد</button>'
        + '<button type="button" class="attm-btn dan" data-m="dayreject:' + esc(x.user_id) + ':' + esc(x.day) + '">ارفض</button></div></div>';
    });
  }
  h += '<div class="attm-fine">الإذن: الموظف بلّغ قبل ميعاده بساعة — التأخير يومها مايضيّعش مكافأة الأسبوع (' + ordTimes(D.excuse_max) + ' في الشهر). الإجازة: يوم غياب بإذن مش محسوب.</div>';
  return h;
}

function tabDevices(D){
  var d = att.data || {}, h = '<div class="attm-this">';
  if (d.office === 'approved') h += '<span>💻 الجهاز اللي قدامك جهاز شركة معتمد — بيعرّف السيستم «نت الشركة» طول ما سهل مفتوح عليه.</span>';
  else if (!phoneLike()) h += '<span>💻 الجهاز اللي قدامك مش جهاز شركة.</span><button type="button" class="attm-btn pri" data-att="reqoffice">اعتمده كجهاز شركة</button>';
  h += '<button type="button" class="attm-btn" data-m="try">📱 جرّب تسجيل الحضور من الجهاز ده</button></div>';
  var list = D.devices || [];
  if (!list.length) h += '<div class="attm-empty">لسه مفيش أجهزة. كل موظف بيطلب اعتماد موبايله من موبايله، وجهاز الشركة بيتعتمد من عليه.</div>';
  list.forEach(function(x){
    var k = attUaKind(x.ua), odd = x.kind === 'phone' && k === 'desktop';
    h += '<div class="attm-row' + (x.status === 'pending' ? ' pend' : '') + '"><div class="attm-who"><b>' + (x.kind === 'phone' ? '📱 موبايل ' : '💻 جهاز شركة — طلبه ') + esc(x.name) + '</b>'
      + '<span class="attm-ph n">' + esc(attDeviceLabel(x.ua) || x.label || '') + ' · ' + esc(agoText(x.at)) + '</span></div>'
      + '<div class="attm-mid"><span class="attm-st ' + (x.status === 'pending' ? 'a' : 'g') + '">' + (x.status === 'pending' ? 'مستني اعتمادك' : 'معتمد') + '</span>'
      + (odd ? '<span class="attm-tag r">⚠️ ده كمبيوتر مش موبايل</span>' : '')
      + (x.on_net ? '<span class="attm-tag g">اتطلب من نت الشركة</span>' : '<span class="attm-tag">اتطلب من نت تاني</span>')
      + (x.status === 'approved' && x.kind === 'office' && x.seen ? '<span class="attm-tag">آخر إشارة ' + esc(agoText(x.seen)) + '</span>' : '') + '</div>'
      + '<div class="attm-acts">' + (x.status === 'pending'
        ? '<button type="button" class="attm-btn pri" data-m="approve:' + esc(x.id) + '">✅ اعتمد</button><button type="button" class="attm-btn dan" data-m="reject:' + esc(x.id) + '">ارفض</button>'
        : '<button type="button" class="attm-btn dan" data-m="revoke:' + esc(x.id) + '">الغي الاعتماد</button>') + '</div></div>';
  });
  h += '<div class="attm-fine">اعتمد موبايل الموظف وهو قدامك (موبايل واحد لكل موظف — اعتماد موبايل جديد بيلغي القديم). وأجهزة الشركة هي الأجهزة اللي بتفضل في الشركة بس.</div>';
  return h;
}

function tabMonth(D){
  var h = '<div class="attm-seg"><button type="button" class="attm-btn' + (mg.month === 0 ? ' on' : '') + '" data-m="month:0">الشهر ده</button>'
    + '<button type="button" class="attm-btn' + (mg.month === 1 ? ' on' : '') + '" data-m="month:1">الشهر اللي فات</button></div>';
  var rows = D.rows || [];
  if (!rows.length) h += '<div class="attm-empty">مفيش موظفين متابَعين.</div>';
  rows.forEach(function(r){
    var m = r.month || {};
    h += '<div class="attm-row col"><div class="attm-who"><b>' + esc(r.name) + '</b><span class="attm-ph n">'
      + (m.since ? 'في الميعاد ' + (Number(m.on_time) || 0) + ' · متأخر ' + (Number(m.lates) || 0) + ' · غياب ' + (Number(m.absences) || 0) + ' · إذن ' + (Number(m.excuses_used) || 0) + ' من ' + (Number(m.excuse_max) || 0)
                 : 'لسه مابدأش يتحسب') + '</span>'
      + (m.since ? '<span class="attm-earn">المستحق لحد دلوقتي: <b>' + esc(egp(m.earned)) + '</b></span>' : '') + '</div>';
    if (m.since) {
      h += weeksHtml(m) + '<div class="attm-days">';
      (m.days || []).forEach(function(x){
        h += '<i class="attm-d ' + esc(x.st) + '" title="' + esc('يوم ' + x.d + ' — ' + (ST_TXT[x.st] || '') + (x.hm ? ' ' + attHm(x.hm) : '')) + '">' + (Number(x.d) || '') + '</i>';
      });
      h += '</div>';
    }
    h += '</div>';
  });
  h += '<div class="attm-fine">الأسابيع: 1–7 · 8–14 · 15–21 · 22–آخر الشهر. أي تأخير أو غياب بدون إذن بيضيّع مكافأة أسبوعه بس. أول ' + (Number(D.free_lates) || 3) + ' تأخيرات من غير خصم، والخصم من ' + ordAr((Number(D.free_lates) || 3) + 1) + '.</div>';
  return h;
}

function tabSettings(D){
  var net = D.net || {}, w = D.work || {}, h = '';
  h += '<div class="attm-this"><span>' + (D.enabled ? '✅ تسجيل الحضور مفتوح للفريق' + (D.started_on ? ' — الحساب من ' + esc(D.started_on) : '') + '.'
      : '🔒 تسجيل الحضور مقفول على الفريق — انت بس اللي شايفه' + (D.started_on ? '' : ' (ومفيش يوم بيتحسب لحد ما يتفتح)') + '.') + '</span>'
    + '<button type="button" class="attm-btn pri" data-m="enable:' + (D.enabled ? '0' : '1') + '">' + (D.enabled ? 'اقفله' : 'افتحه للفريق') + '</button></div>';
  h += '<div class="attm-sec">مين بيتحسب عليه الحضور</div><div class="attm-users">';
  (D.users || []).forEach(function(u){
    h += '<label class="attm-user"><input type="checkbox" data-track="' + esc(u.id) + '"' + (u.tracked ? ' checked' : '') + (mg.busy ? ' disabled' : '') + '> ' + esc(u.name) + (u.admin ? ' <i>(أدمن)</i>' : '') + '</label>';
  });
  h += '</div><div class="attm-sec">القواعد</div><div class="attm-fine">الميعاد <b dir="ltr">' + esc(attHm(w.start)) + '</b> وسماح ' + minsAr(Number(w.grace) || 0)
    + ' · الأسبوع النضيف بـ' + esc(egp(D.week_bonus)) + ' · الإذن ' + ordTimes(D.excuse_max) + ' في الشهر · الجمعة إجازة للكل.</div>'
    + '<div class="attm-sec">فحص النت</div><div class="attm-fine">السيرفر شايف نت الجهاز اللي قدامك: <b dir="ltr">' + esc(net.ip || 'مش معروف') + '</b>'
    + (net.src ? ' <span dir="ltr">(' + esc(net.src) + ')</span>' : '') + ' — ' + (net.mine ? 'وده نت الشركة المعروف دلوقتي ✅' : net.fresh ? 'وده مش نت الشركة المعروف دلوقتي.' : 'ومفيش جهاز شركة باعت إشارة دلوقتي.')
    + ' عناوين نت الشركة النهارده: ' + (Number(net.ips_today) || 0) + '.</div>';
  return h;
}

function mgRender(){
  var box = $id('attm-box');
  if (!box) return;
  var D = mg.data, nd = D ? (D.devices || []).filter(function(x){ return x.status === 'pending'; }).length : 0;
  var keep = $id('attm-body'), sc = keep ? keep.scrollTop : 0;
  var tabs = [['today', 'النهارده'], ['devices', 'الأجهزة' + (nd ? ' (' + nd + ')' : '')], ['month', 'الشهر'], ['settings', 'الإعدادات']];
  var h = '<div class="attm-head"><h2 id="attm-title">👥 الحضور</h2><div class="attm-tabs">';
  tabs.forEach(function(t){ h += '<button type="button" class="attm-tab' + (mg.tab === t[0] ? ' on' : '') + '" data-m="tab:' + t[0] + '">' + esc(t[1]) + '</button>'; });
  h += '</div><button type="button" class="attm-btn" data-m="reload" title="تحديث">↻</button><button type="button" class="att-x" data-m="x" aria-label="قفل">✕</button></div>'
    + '<div class="attm-body" id="attm-body">';
  if (mg.err) h += '<div class="att-msg">' + esc(mg.err) + '</div>';
  if (!D) h += '<div class="attm-empty">' + (mg.flight ? 'بيتحمّل…' : 'مفيش بيانات.') + '</div>';
  else h += mg.tab === 'devices' ? tabDevices(D) : mg.tab === 'month' ? tabMonth(D) : mg.tab === 'settings' ? tabSettings(D) : tabToday(D);
  box.innerHTML = h + '</div>';
  var now = $id('attm-body');
  if (now) now.scrollTop = sc;
}

// ───────────────────────── التشغيل ─────────────────────────

// `kpi.js` بيسجّل: rerender (النافذة مفتوحة = ترسم تاني) · openKpi · kick (جرّب الفتح التلقائي) · busy (الموظف مشغول؟)
export function attBind(h){
  hooks.rerender = h && h.rerender || null;
  hooks.openKpi = h && h.openKpi || null;
  hooks.kick = h && h.kick || null;
  hooks.busy = h && h.busy || null;
}

function onShow(){
  if (document.hidden || att.off || !att.uid) return;
  if (att.want) maybeSheet();
  var d = att.data;
  if (!d) return;
  if (d.office === 'approved') beacon();
  var c = cairo(Date.now());
  // يوم جديد والتاب مفتوحة من إمبارح · أو مستني حاجة ورجع للتاب = قراية واحدة
  if ((c && d.today && c.day !== d.today && Date.now() - att.at > ATT_WAIT_TTL_MS) || (waiting() && Date.now() - att.at > ATT_WAIT_TTL_MS)) attRefresh(true);
}

export function initAtt(){
  document.addEventListener('visibilitychange', onShow);
  window.addEventListener('focus', onShow);
  // كل 15 ثانية (من غير شبكة): ساعة الورقة · والورقة اللي مستنية الموظف يخلّص اللي في إيده
  setInterval(function(){ tickClock(); if (att.want && !document.hidden) maybeSheet(); }, 15000);
  setInterval(function(){ if (att.data && att.data.office === 'approved') beacon(); }, ATT_BEACON_TICK_MS);
}

// للهارنس بس
export function attDebugState(){
  return { uid: att.uid, has: !!att.data, off: att.off, at: att.at, state: state(), open: sheetOpen(), want: att.want, dismissed: att.dismissed,
           manage: mgOpen(), tab: mg.tab, busy: att.busy, office: att.data ? att.data.office : null };
}
